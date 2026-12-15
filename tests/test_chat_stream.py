"""Real HTTP transports, synthetic replies. No model, user config or credentials needed."""
import contextlib
import http.client
import http.server
import json
from pathlib import Path
import socket
import sys
import tempfile
import threading
import unittest
import urllib.parse

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
from pi_agent import PiAgent, model_state


class Fixture(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        self.server.gets.append(self.path)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'{"default_model":"local","loaded_models":["local"]}')

    def do_POST(self):
        request = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        self.server.calls.append((request, self.headers))
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream; charset=UTF-8')
        self.end_headers()

        def send(name, **payload):
            raw = json.dumps(payload, ensure_ascii=False)
            self.wfile.write(f'event: {name}\r\ndata: {raw}\r\n\r\n'.encode())

        try:
            send('thinking', content='private-fake')
            send('tool.result', content='private-tool')
            send('assistant.delta', content='你好', reasoning_content='not-a-reply')
            if self.path == '/wait':
                self.server.release.wait(timeout=2)
            if self.path == '/truncated':
                self.wfile.write(b'event: assistant.completed\ndata: {"content":"oops"}')
                return
            if self.path == '/invalid':
                send('assistant.delta', content='<thi')
                send('assistant.delta', content='nk>fake-secret</think>')
                return
            if self.path == '/error':
                send('error', message='private-fake')
                return
            if self.path == '/cancel':
                self.connection.settimeout(2)
                if not self.connection.recv(1):
                    self.server.disconnected.set()
                return
            if self.path == '/mismatch':
                send('assistant.completed', content='unrelated')
                return
            send('assistant.delta', content='，世界。')
            send('assistant.completed', content='你好，世界。', session_id='continued')
        except OSError:
            pass


def frame(stream):
    fields = {}
    while True:
        raw = stream.readline()
        if not raw:
            raise EOFError()
        if raw == b'\n':
            return fields['event'], json.loads(fields['data'])
        name, value = raw.decode().rstrip().split(': ', 1)
        fields[name] = value


class ChatTests(unittest.TestCase):
    def setUp(self):
        stack = contextlib.ExitStack()
        self.addCleanup(stack.close)
        self.fixture = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Fixture)
        self.fixture.calls, self.fixture.gets = [], []
        self.fixture.release, self.fixture.disconnected = threading.Event(), threading.Event()
        self.url = f'http://127.0.0.1:{self.fixture.server_port}'
        self.config = server.Config(chat_url=self.url + '/wait')
        self.web = server.make_server(stack.enter_context(tempfile.TemporaryDirectory()), 0, self.config)
        for httpd in (self.fixture, self.web):
            threading.Thread(target=httpd.serve_forever, args=(.02,), daemon=True).start()
            stack.callback(httpd.server_close)
            stack.callback(httpd.shutdown)
        stack.callback(self.fixture.release.set)

    def fetch(self, route, body=None, authenticated=True):
        port = self.web.server_port
        c = http.client.HTTPConnection('127.0.0.1', port, timeout=3)
        self.addCleanup(c.close)
        if body is None:
            c.request('GET', route)
        else:
            headers = {'Content-Type': 'application/json'}
            if authenticated:
                headers.update({'Origin': f'http://127.0.0.1:{port}', 'X-Midori-Action': 'public-ui'})
            c.request('POST', route, json.dumps(body), headers)
        return c.getresponse()

    def submit(self, **args):
        return self.fetch('/api/chat/stream', {'text': '隔离测试', 'request_id': 'test', **args})

    def test_public_delta_before_completion_no_hidden_fields(self):
        r = self.submit()
        self.assertEqual(frame(r)[0], 'session.ready')
        self.assertEqual(frame(r), ('assistant.delta', {'content': '你好', 'request_id': 'test'}))
        self.assertFalse(self.fixture.release.is_set())
        self.fixture.release.set()
        self.assertEqual(frame(r)[1]['content'], '，世界。')
        self.assertEqual(frame(r)[1]['session_id'], 'continued')
        self.assertEqual(frame(r), ('assistant.completed', {'content': '你好，世界。', 'request_id': 'test'}))
        self.assertFalse(r.read())
        self.assertEqual(self.submit().status, 409)
        self.assertEqual(len(self.fixture.calls), 1)
        request, headers = self.fixture.calls[0]
        self.assertNotIn('Authorization', headers)
        self.assertEqual(set(request), {'text', 'context', 'session_id', 'request_id'})

    def test_bad_frame_never_completes_or_calls_tts(self):
        self.config.tts_provider, self.config.tts_url = 'local', self.url + '/tts'
        for mode in ['truncated', 'invalid', 'error', 'mismatch']:
            self.config.chat_url = self.url + '/' + mode
            data = self.submit(request_id=mode, voice=True).read().decode()
            self.assertIn('event: error', data)
            for forbidden in ['<thi', 'fake-secret', 'private-', 'unrelated', 'assistant.completed', 'voice.']:
                self.assertNotIn(forbidden, data)
        self.assertEqual(len(self.fixture.calls), 4)

    def test_cancel_closes_upstream(self):
        self.config.chat_url = self.url + '/cancel'
        stream = self.submit()
        frame(stream)
        self.assertEqual(frame(stream)[0], 'assistant.delta')
        res = self.fetch('/api/chat/cancel', {'request_id': 'test'})
        self.assertTrue(json.loads(res.read())['cancelled'])
        self.assertEqual(frame(stream)[0], 'request.cancelled')
        self.assertFalse(stream.read())
        self.assertTrue(self.fixture.disconnected.wait(timeout=1))

    def test_checks_do_not_send_prompts_or_leak_endpoint(self):
        self.config.tts_provider, self.config.tts_url = 'local', self.url + '/tts'
        data = self.fetch('/api/connections').read()
        self.assertEqual(json.loads(data)['chat']['state'], 'reachable')
        self.assertNotIn(self.url.encode(), data)
        self.assertFalse(self.fixture.calls or self.fixture.gets)
        with socket.socket() as dead:
            dead.bind(('127.0.0.1', 0))
            self.config.chat_url = 'http://127.0.0.1:%d/' % dead.getsockname()[1]
            self.assertEqual(json.loads(self.fetch('/api/connections').read())['chat']['state'], 'offline')
        for action in ('prepare', 'release'):
            self.assertEqual(self.fetch('/api/chat/' + action, {}, authenticated=False).status, 401)
            self.assertEqual(self.fetch('/api/chat/' + action, {}).status, 409)
        self.assertEqual(self.fetch('/pi_worker.mjs').status, 404)
        self.assertEqual(self.fetch('/pi_agent.py').status, 404)

    def test_model_presence_is_independent_from_pi(self):
        self.assertEqual(model_state(self.fixture.server_port, 'local'), 'ready')
        self.assertEqual(model_state(self.fixture.server_port, 'other'), 'mismatch')
        self.assertEqual(self.fixture.gets, ['/api/status', '/api/status'])
        self.assertEqual(json.loads(self.fetch('/api/connections').read())['chat'], {'state': 'reachable'})
        self.assertFalse(self.fixture.calls)
        with self.assertRaises(ValueError):
            PiAgent('../private', port=self.fixture.server_port)

    def test_empty_unknown_and_private_fields_are_not_text(self):
        out = []
        reply = server.PublicReply(out.append)
        for text in ('', None, '<think>private', '<tool_call>hidden', 'x' * 20001):
            with self.assertRaises(server.APIError):
                reply.complete(text)
        self.assertEqual(out, [])


if __name__ == '__main__':
    unittest.main()
