"""Per-installation connection choices. No chat, media or bearer tokens here."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import stat
import sys
import tempfile
import threading


def native_vault():
    # Use a specific OS backend. Never fall through to an installed file backend.
    if sys.platform == 'darwin':
        from keyring.backends.macOS import Keyring
    elif sys.platform == 'win32':
        from keyring.backends.Windows import WinVaultKeyring as Keyring
    else:
        from keyring.backends.SecretService import Keyring
    return Keyring()


class ConnectionMemory:
    """Local choices are opt-in. Sealed items include their target, not just a key."""

    def __init__(self, root, vault=native_vault):
        self.path = Path(root).resolve() / '.local' / 'connections-v1.json'
        self.service = 'Midori Avatar ' + hashlib.sha256(os.fsencode(self.path)).hexdigest()[:24]
        self.vault = vault
        self.lock = threading.RLock()
        self.issues = {}
        self.data = {}
        self.disabled = os.environ.get('MIDORI_DISABLE_MEMORY') == '1'
        if self.disabled:
            return
        try:
            self._check_dir()
            fd = os.open(self.path, os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | getattr(os, 'O_NONBLOCK', 0))
            with os.fdopen(fd, 'rb') as stream:
                meta = os.fstat(fd)
                if not stat.S_ISREG(meta.st_mode) or meta.st_size > 16384:
                    raise ValueError()
                if os.name == 'posix' and (meta.st_uid != os.getuid() or meta.st_mode & 0o077):
                    raise ValueError()
                data = json.loads(stream.read(16385))
            if (not isinstance(data, dict) or data.get('version') != 1
                    or not set(data) <= {'version', 'agent', 'voice', 'music'}
                    or any(not isinstance(v, dict) for k, v in data.items() if k != 'version')):
                raise ValueError()
            self.data = data
        except FileNotFoundError:
            pass
        except (OSError, ValueError, RecursionError):
            self.issues['storage'] = 'unreadable'

    def _check_dir(self):
        if self.path.parent.is_symlink() or self.path.is_symlink():
            raise ValueError()

    def summary(self):
        with self.lock:
            return None if self.disabled else {'enabled': bool(self.data), 'issues': dict(self.issues)}

    def problem(self, slot, reason):
        with self.lock:
            if reason:
                self.issues[slot] = reason
            else:
                self.issues.pop(slot, None)

    @staticmethod
    def _account(slot, record):
        handle = record.get('vault')
        if isinstance(handle, str) and re.fullmatch('[a-f0-9]{32}', handle):
            return slot + '-' + handle
        return None

    def read(self, slot):
        with self.lock:
            record = self.data.get(slot)
            if not record or 'vault' not in record and 'temporary' not in record:
                return record
            account = self._account(slot, record)
            if account:
                try:
                    doc = json.loads(self.vault().get_password(self.service, account))
                    if isinstance(doc, dict) and isinstance(doc.get('key'), str) and doc['key']:
                        return doc
                except Exception:
                    pass
            self.issues[slot] = 'vault'
            return None

    def _write(self, data):
        self._check_dir()
        if not data:
            self.path.unlink(missing_ok=True)
            return
        self.path.parent.mkdir(mode=0o700, exist_ok=True)
        temp = None
        try:
            with tempfile.NamedTemporaryFile(dir=self.path.parent, mode='w', encoding='utf-8', delete=False) as out:
                temp = Path(out.name)
                json.dump(data, out, ensure_ascii=True, separators=(',', ':'))
                out.flush()
                os.fsync(out.fileno())
            os.replace(temp, self.path)
        finally:
            if temp:
                temp.unlink(missing_ok=True)

    def _drop(self, slot, record):
        account = self._account(slot, record)
        if account:
            try:
                self.vault().delete_password(self.service, account)
            except Exception:
                self.issues['cleanup'] = 'vault'

    def save(self, *, enable=None, **updates):
        """Only explicit activation can create preferences. Replace before retiring old keys."""
        with self.lock:
            if self.disabled or not self.data and enable is None:
                return
            old = self.data
            new = {**old, 'version': 1} if enable is not False else {}
            pending = {}
            for slot, item in updates.items():
                assert slot in ('agent', 'voice', 'music') and enable is not False
                record = dict(item)
                if record.pop('key', ''):
                    record = {'vault': secrets.token_hex(16)}
                    try:
                        account = self._account(slot, record)
                        self.vault().set_password(self.service, account, json.dumps(item, separators=(',', ':')))
                    except Exception:
                        # Do not restore the previous provider or silently drop authentication.
                        record = {'temporary': True}
                        pending[slot] = 'vault'
                new[slot] = record
            try:
                if old != new or 'storage' in self.issues:
                    self._write(new)
            except (OSError, ValueError):
                for slot in updates:
                    self._drop(slot, new[slot])
                self.issues['storage'] = 'write'
                return
            self.data = new
            self.issues.pop('storage', None)
            for slot in ('voice', 'agent', 'music'):
                if enable is False or slot in updates:
                    self.issues.pop(slot, None)
                    if slot in old and old[slot] != new.get(slot):
                        self._drop(slot, old[slot])
            self.issues.update(pending)
