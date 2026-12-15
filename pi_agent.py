"""Opt-in Pi chat. Only the stdio child and its temporary state belong to us."""
from __future__ import annotations

import http.client
import json
import os
from pathlib import Path
import queue
import re
import shutil
import subprocess
import tempfile
import threading
import time


from agent_link import ChatHistory


class PiError(Exception):
    pass


def local_model(port=8080):
    """Only take a unique ID from a matching loopback entry. Never evaluate secrets."""
    try:
        entries = json.loads((Path.home() / '.pi/agent/models.json').read_text())['providers']
        models = [model['id'] for provider in entries.values()
                  if provider.get('api') == 'openai-completions'
                  and provider.get('baseUrl') == f'http://127.0.0.1:{port}/v1'
                  for model in provider.get('models', [])]
        if len(models) == 1:
            return models[0]
    except (AttributeError, OSError, ValueError, KeyError, TypeError):
        pass
    raise ValueError('Specify --pi-model with a single local model ID')


def model_state(port, model):
    http_client = http.client.HTTPConnection('127.0.0.1', port, timeout=0.6)
    try:
        http_client.request('GET', '/api/status')
        with http_client.getresponse() as response:
            if response.status != 200:
                return 'wrong_service'
            state = json.loads(response.read(65537))
        if not isinstance(state, dict) or not isinstance(state.get('loaded_models'), list):
            return 'wrong_service'
        if state.get('default_model') != model:
            return 'mismatch'
        return 'ready' if model in state['loaded_models'] else 'loading'
    except ConnectionRefusedError:
        return 'offline'
    except (OSError, http.client.HTTPException, ValueError, RecursionError):
        return 'unavailable'
    finally:
        http_client.close()


class Worker:
    def __init__(self, node, entry, port, model):
        self.tmp = tempfile.TemporaryDirectory(prefix='midori-pi-')
        self.events = queue.SimpleQueue()
        env = {'PATH': os.environ.get('PATH', ''), 'HOME': self.tmp.name, 'TMPDIR': self.tmp.name,
               'PI_CODING_AGENT_DIR': self.tmp.name, 'PI_OFFLINE': '1', 'PI_SKIP_VERSION_CHECK': '1'}
        self.child = subprocess.Popen([node, Path(__file__).with_name('pi_worker.mjs'), entry, str(port), model],
                                      cwd=self.tmp.name, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                      stderr=subprocess.DEVNULL)
        threading.Thread(target=self._listen, daemon=True).start()

    def _listen(self):
        try:
            for line in self.child.stdout:
                if len(line) > 256000:
                    break
                event = json.loads(line)
                if not isinstance(event, dict):
                    break
                self.events.put(event)
        except (ValueError, OSError):
            pass
        finally:
            self.events.put({'type': 'exit'})

    def send(self, kind, **kw):
        self.child.stdin.write(json.dumps({'type': kind, **kw}, ensure_ascii=False).encode() + b'\n')
        self.child.stdin.flush()

    def close(self):
        if self.child.poll() is None:
            self.child.terminate()
            try:
                self.child.wait(timeout=2)
            except subprocess.TimeoutExpired:
                self.child.kill()
                self.child.wait()
        self.child.stdout.close()
        try:
            self.child.stdin.close()
        except OSError:
            pass
        self.tmp.cleanup()


class PiAgent(ChatHistory):
    def __init__(self, model=None, port=8080, host=None):
        if not 0 < port < 65536:
            raise ValueError('Invalid oMLX port')
        self.port, self.model = port, model or local_model(port)
        if not isinstance(self.model, str) or not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9._-]{0,159}', self.model):
            raise ValueError('Invalid local model ID')
        self.node = shutil.which('node')
        pi = shutil.which('pi')
        self.entry = next((parent / 'dist/index.js' for parent in Path(pi).resolve().parents
                           if parent.name == 'pi-coding-agent' and (parent / 'dist/index.js').is_file()), None) if pi else None
        if not self.node or not self.entry:
            raise ValueError('Install Node and the Pi coding agent npm package first')
        self.host = host  # Optional, supplied only by a local launcher at startup.
        if host and getattr(host, 'model', self.model) != self.model:
            raise ValueError('Model host does not match the selected model ID')
        self.worker = None
        self.lock = threading.Lock()
        super().__init__()
        self.closed = False
        self.state = 'starting'
        self._start_async()

    def _drop(self):
        self.state = 'offline'
        if self.worker:
            self.worker.close()
            self.worker = None

    def _ready(self):
        if self.closed:
            raise PiError('pi_unavailable')
        if self.worker and self.worker.child.poll() is None:
            return
        self._drop()
        self.state = 'starting'
        try:
            self.worker = Worker(self.node, self.entry, self.port, self.model)
            if self.worker.events.get(timeout=8).get('type') != 'ready':
                raise PiError('pi_unavailable')
            self.state = 'ready'
        except (OSError, PiError, queue.Empty):
            self._drop()
            raise PiError('pi_unavailable') from None

    def _start_async(self):
        def warm():
            with self.lock:
                try:
                    self._ready()
                except PiError:
                    pass
        threading.Thread(target=warm, daemon=True).start()

    def _model(self):
        state = model_state(self.port, self.model)
        if self.host and self.host.running() and state in ('offline', 'unavailable'):
            return 'loading'
        return state

    def probe(self):
        # Ping the actual SDK worker. Do not send a prompt or load weights.
        if self.lock.acquire(blocking=False):
            try:
                if self.worker:
                    self.worker.send('ping')
                    if self.worker.events.get(timeout=0.5).get('type') != 'ready':
                        self._drop()
            except (queue.Empty, OSError):
                self._drop()
            finally:
                self.lock.release()
        return {'state': self.state, 'model': self._model(), 'managed': bool(self.host),
                'owned': bool(self.host and self.host.running())}

    def prepare(self):
        self._start_async()
        if self.host and self._model() == 'offline':
            self.host.start()

    def close(self):
        self.closed = True
        with self.lock:
            self._drop()
            self.history.clear()

    def wait_ready(self):
        with self.lock:
            if self.state == 'starting':
                self._ready()
            if self.state != 'ready':
                raise PiError('pi_unavailable')

    def chat(self, body, emit, cancel, status):
        if not self.lock.acquire(timeout=0.25):
            raise PiError('busy')
        if self.host:
            self.host.use(1)
        try:
            self._ready()
            self.state = 'busy'
            model = self._model()
            if model == 'offline' and self.host:
                self.host.start()
                model = 'loading'
            if model == 'loading':
                status('loading')
                while not cancel.wait(0.25) and not self.closed:
                    model = self._model()
                    if model != 'loading':
                        break
                status('waiting')
            if model != 'ready':
                raise PiError('model_mismatch' if model in ('mismatch', 'wrong_service') else 'model_offline')
            if cancel.is_set() or self.closed:
                raise PiError('cancelled')
            worker = self.worker
            history = self.turns(body)
            worker.send('chat', text=body['text'], history=history)
            drained = False
            try:
                while not cancel.is_set() and not self.closed:
                    try:
                        event = worker.events.get(timeout=0.035)
                    except queue.Empty:
                        continue
                    if event['type'] == 'delta':
                        emit(event['text'])
                    elif event['type'] == 'complete':
                        drained = True
                        return event['text'], body['session_id']
                    elif event['type'] == 'failed':
                        drained = True
                        raise PiError('pi_failed')
                    else:
                        raise PiError('pi_unavailable')
                raise PiError('cancelled')
            finally:
                if not drained:
                    self._abort(worker)
        except (OSError, KeyError):
            self._drop()
            raise PiError('pi_unavailable') from None
        finally:
            if self.worker:
                self.state = 'ready'
            if self.host:
                self.host.use(-1)
            self.lock.release()

    def _abort(self, worker):
        worker.send('abort')
        until = time.monotonic() + 1.2
        while time.monotonic() < until:
            try:
                event = worker.events.get(timeout=0.05)
            except queue.Empty:
                continue
            if event['type'] in ('failed', 'complete'):
                return
            if event['type'] == 'exit':
                break
        self._drop()
