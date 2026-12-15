"""Loopback Agent gateways and the optional, terminal-only pairing helper."""
from __future__ import annotations

import argparse
import collections
import getpass
import hmac
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import threading
import urllib.parse

HERMES = 'http://127.0.0.1:8642/v1'


class LinkError(Exception):
    """Only stable error codes may cross the public boundary."""


def endpoint(url, gateway=False):
    if not isinstance(url, str) or len(url) > 512:
        raise LinkError('agent_address')
    match = re.fullmatch(r'http://(127\.0\.0\.1|localhost|\[::1\])(?::([1-9][0-9]{0,4}))?(/[a-zA-Z0-9._~/-]*)?', url)
    if not match or int(match[2] or 80) > 65535:
        raise LinkError('agent_address')
    host = '127.0.0.1' if match[1] == 'localhost' else match[1]
    path = match[3] or ''
    if any(part in ('.', '..') for part in path.split('/')):
        raise LinkError('agent_address')
    if gateway:
        if path.rstrip('/') not in ('', '/v1', '/v1/chat/completions'):
            raise LinkError('agent_address')
        path = '/v1/chat/completions'
    return f'http://{host}:{match[2] or 80}{path}'


class ChatHistory:
    """Keep only delivered public turns, bounded independently of the SDK."""
    def __init__(self):
        self.history = collections.OrderedDict()
        self.history_lock = threading.Lock()

    @staticmethod
    def _key(body):
        return body['session_id'], json.dumps(body['context'], sort_keys=True)

    def turns(self, body):
        with self.history_lock:
            return list(self.history.get(self._key(body), []))

    def commit(self, body, text):
        with self.history_lock:
            key = self._key(body)
            turns = self.history.pop(key, [])
            turns.append((body['text'], text))
            while len(turns) > 16 or sum(len(a) + len(b) for a, b in turns) > 40000:
                turns.pop(0)
            self.history[key] = turns
            while len(self.history) > 32:
                self.history.popitem(last=False)


class Gateway(ChatHistory):
    def __init__(self, kind, url, model='', key=''):
        super().__init__()
        self.kind = kind
        # A shared Hermes listener can serve several different identities.
        # Pin every request (including probes) to the same explicit profile.
        self.profile = self.prefix = ''
        if kind == 'hermes':
            target = urllib.parse.urlsplit(endpoint(url))
            match = re.fullmatch(r'/p/([a-z0-9][a-z0-9_-]{0,63})/v1(?:/chat/completions)?/?', target.path)
            if match:
                self.profile = match[1]
                self.prefix = '/p/' + self.profile
        self.url = (f'http://{target.netloc}{self.prefix}/v1/chat/completions'
                    if self.prefix else endpoint(url, gateway=True))
        if not isinstance(model, str) or not re.fullmatch(r'[a-zA-Z0-9_.:/-]{0,160}', model):
            raise LinkError('agent_model')
        if kind == 'compatible' and not model:
            raise LinkError('agent_model')
        if not isinstance(key, str) or not re.fullmatch(r'[!-~]{0,4096}', key):
            raise LinkError('agent_auth')
        self.model = model
        self.auth = {'Authorization': 'Bearer ' + key} if key else {}
        self.salt = secrets.token_bytes(32)

    def _get(self, path, headers):
        target = urllib.parse.urlsplit(self.url)
        conn = http.client.HTTPConnection(target.hostname, target.port, timeout=1.5)
        try:
            conn.request('GET', path, headers=headers)
            with conn.getresponse() as res:
                if res.status in (401, 403):
                    raise LinkError('agent_auth')
                if res.status != 200:
                    raise LinkError('agent_protocol')
                data = json.loads(res.read(262145))
                if not isinstance(data, dict):
                    raise LinkError('agent_protocol')
                return data
        except (OSError, http.client.HTTPException):
            raise LinkError('agent_offline') from None
        except (ValueError, RecursionError):
            raise LinkError('agent_protocol') from None
        finally:
            conn.close()

    def check(self):
        if self.kind == 'hermes':
            health = self._get(self.prefix + '/health', {})
            if health.get('platform') != 'hermes-agent' or health.get('status') != 'ok':
                raise LinkError('agent_protocol')
        models = self._get(self.prefix + '/v1/models', self.auth).get('data')
        if not isinstance(models, list):
            raise LinkError('agent_protocol')
        names = [row['id'] for row in models if isinstance(row, dict) and isinstance(row.get('id'), str)]
        if not names or self.model and self.model not in names:
            raise LinkError('agent_model')

    def probe(self):
        try:
            self.check()
            return {'state': 'reachable'}
        except LinkError as exc:
            return {'state': str(exc)}

    def request(self, body):
        headers = dict(self.auth)
        messages = []
        if self.kind == 'hermes' and self.auth:
            # Never allow a browser-supplied ID to open a pre-existing Hermes session.
            tag = json.dumps(self._key(body)).encode()
            headers['X-Hermes-Session-Id'] = 'midori-' + hmac.digest(self.salt, tag, 'sha256').hex()[:32]
            headers['Idempotency-Key'] = hmac.digest(self.salt, body['request_id'].encode(), 'sha256').hex()
        else:
            for user, answer in self.turns(body):
                messages.extend([{'role': 'user', 'content': user}, {'role': 'assistant', 'content': answer}])
        messages.append({'role': 'user', 'content': body['text']})
        payload = {'messages': messages, 'stream': True}
        if self.model:
            payload['model'] = self.model
        return payload, headers

    def commit(self, body, text):
        if self.kind != 'hermes' or not self.auth:
            super().commit(body, text)


def _submit(conn, token, body):
    conn.request('POST', '/api/connections', json.dumps(body).encode(),
                 {'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'})
    with conn.getresponse() as res:
        result = json.loads(res.read(4096))
        if res.status != 200 or result.get('ok') is not True:
            raise LinkError(result.get('code'))


def _check_legacy_target(body, chat):
    """For already running, pre-switch runtimes only. Never disconnect to probe."""
    if body['kind'] in ('hermes', 'compatible'):
        Gateway(body['kind'], body['url'], body.get('model', ''), body.get('key', '')).check()
    elif body['kind'] == 'http':
        import socket
        dest = urllib.parse.urlsplit(endpoint(body['url']))
        try:
            with socket.create_connection((dest.hostname, dest.port), timeout=.5):
                pass
        except OSError:
            raise LinkError('agent_offline') from None
    elif body['kind'] == 'pi':
        from pi_agent import PiAgent, PiError
        pi = None
        try:
            pi = PiAgent()
            pi.wait_ready()
            state = pi.probe()['model']
            if state != 'ready' and not (chat.get('managed_pi') and state in ('offline', 'loading')):
                raise LinkError('model_offline')
        except (ValueError, PiError, OSError):
            raise LinkError('pi_unavailable') from None
        finally:
            if pi:
                pi.close()
    else:
        raise LinkError('agent_protocol')


def pair(port, body, token):
    """Verify the Avatar instance before handing a gateway credential to it."""
    conn = http.client.HTTPConnection('127.0.0.1', port, timeout=15)
    try:
        nonce = secrets.token_hex(24)
        conn.request('GET', '/health', headers={'X-Midori-Challenge': nonce})
        with conn.getresponse() as res:
            health = json.loads(res.read(4096))
        expected = hmac.digest(token.encode(), ('midori-link:' + nonce).encode(), 'sha256').hex()
        if not isinstance(health, dict) or not hmac.compare_digest(str(health.get('proof')), expected):
            raise LinkError('avatar_mismatch')
        if body.get('replace'):
            conn.request('GET', '/api/capabilities')
            with conn.getresponse() as res:
                chat = json.loads(res.read(16384)).get('chat', {})
            if not chat.get('editable') or chat.get('binding') != body['replace']:
                raise LinkError('connection_locked')
            if 'replace' not in chat:
                # The old runtime can only do a guarded disconnect then a fresh
                # bind. It checks the binding again and refuses an active turn.
                _check_legacy_target(body, chat)
                _submit(conn, token, {'kind': 'none', 'binding': body['replace']})
                body = {k: v for k, v in body.items() if k != 'replace'}
        _submit(conn, token, body)
    finally:
        conn.close()


def main():
    parser = argparse.ArgumentParser(description='Connect a running Midori Avatar to a local Agent. No chat is sent.')
    parser.add_argument('--port', type=int, default=5178, help='Midori Avatar port')
    parser.add_argument('--kind', choices=('hermes', 'compatible', 'http', 'pi'), default='hermes')
    parser.add_argument('--url', help='Loopback URL, default for Hermes is ' + HERMES)
    parser.add_argument('--model', default='', help='Required for compatible gateways')
    parser.add_argument('--replace', metavar='BINDING', help='Replace only this active, editable connection after validation')
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--ask-key', action='store_true', help='Prompt privately for the local gateway key')
    group.add_argument('--use-hermes-key', action='store_true', help='Use API_SERVER_KEY from this process environment')
    args = parser.parse_args()
    if not 0 < args.port < 65536 or (args.use_hermes_key and args.kind != 'hermes'):
        parser.error('Check port and gateway type')
    body = {'kind': args.kind, 'model': args.model}
    if args.replace is not None:
        if not re.fullmatch(r'[0-9a-f]{24}', args.replace):
            parser.error('Copy the latest switch command from Midori Avatar')
        body['replace'] = args.replace
    try:
        if args.kind != 'pi':
            url = args.url or (HERMES if args.kind == 'hermes' else '')
            body['url'] = endpoint(url, gateway=args.kind != 'http')
        if args.ask_key or args.use_hermes_key:
            if args.kind not in ('hermes', 'compatible'):
                parser.error('Only a gateway accepts a key')
            if args.ask_key:
                import sys
                if not sys.stdin.isatty():
                    parser.error('--ask-key requires an interactive terminal')
                if args.kind == 'hermes':
                    print('请查看运行网关的 Hermes 配置。默认通常在 ~/.hermes/.env。只复制 API_SERVER_KEY 等号右侧的值。', flush=True)
                label = 'Hermes 的 API_SERVER_KEY' if args.kind == 'hermes' else '本机网关密钥'
                key = getpass.getpass(f'请输入 {label}（输入时隐藏，粘贴后按回车） ')
            else:
                key = os.environ.get('API_SERVER_KEY')
            if not key:
                raise LinkError('agent_auth')
            body['key'] = key
        token = os.environ.get('MIDORI_API_TOKEN') or (Path(__file__).resolve().parent / '.local/api-token').read_text().strip()
        pair(args.port, body, token)
    except LinkError as exc:
        hints = {'agent_auth': ('请核对当前 Hermes 网关的 API_SERVER_KEY。只输入密钥值。'
                                 if args.kind == 'hermes' else '请检查本机网关密钥。'), 'agent_address': '请检查回环地址。',
                 'agent_model': '请核对模型名。', 'agent_protocol': '请检查网关类型、端口与接口。',
                 'agent_offline': '本机接口没有响应。', 'avatar_mismatch': '请确认打开的是启动当前网页的奶绿文件夹，并核对 --port 与网页端口。',
                 'connection_locked': '请回到奶绿核对当前连接，重新选择目标并复制最新命令。由启动参数指定的连接需重启后更改。',
                 'model_offline': '请确认 oMLX 已就绪。', 'pi_unavailable': '请先检查本机 Pi。',
                 'busy': '当前正在对话或连接，请稍后重试。'}
        parser.exit(1, hints.get(str(exc), '连接未完成，请在奶绿的连接设置中检查。') + '\n')
    except (OSError, ValueError, AttributeError, EOFError, http.client.HTTPException):
        parser.exit(1, '请确认已在本项目中启动奶绿，且端口正确。\n')
    print('接口检测通过，未发送聊天。回到奶绿点「开始对话」，发一句话确认能收到完整回复。')


if __name__ == '__main__':
    main()
