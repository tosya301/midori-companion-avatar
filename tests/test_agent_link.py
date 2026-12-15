"""Pairing controls. Only synthetic local data, no installed Agent required."""
from contextlib import ExitStack
import http.client
import io
import time
import json
from pathlib import Path
import secrets
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import agent_link
import server


class LinkTests(unittest.TestCase):
    def setup_server(self, cfg=None):
        stack = ExitStack()
        self.addCleanup(stack.close)
        instance = server.make_server(stack.enter_context(tempfile.TemporaryDirectory()), 0, cfg or server.Config())
        threading.Thread(target=instance.serve_forever, args=(.02,), daemon=True).start()
        stack.callback(instance.server_close)
        stack.callback(instance.shutdown)
        self.port = instance.server_port
        self.origin = f'http://127.0.0.1:{self.port}'
        return instance.runtime

    def post(self, body, **headers):
        c = http.client.HTTPConnection('127.0.0.1', self.port, timeout=2)
        try:
            c.request('POST', '/api/connections', json.dumps(body),
                      {'Content-Type': 'application/json', 'Origin': self.origin, 'X-Midori-Action': 'public-ui', **headers})
            with c.getresponse() as r:
                return r.status, json.load(r)
        finally:
            c.close()

    def test_strict_endpoints(self):
        for url in ('file:///chat', 'http://1', 'http://127.0.0.2', 'http://[::1]@host', 'http://localhost:0',
                    'https://localhost', 'http://localhost:65536', 'http://localhost/a?x', 'http://127.0.0.1#x',
                    'http://127.0.0.1/%2f', 'http://localhost/../query', 'http://localhost/\n', 'http://localhost\\x'):
            with self.subTest(url=url), self.assertRaises(agent_link.LinkError):
                agent_link.endpoint(url)
        with self.assertRaises(agent_link.LinkError):
            agent_link.endpoint('http://localhost:8000/private', gateway=True)
        self.assertEqual(agent_link.endpoint('http://localhost:8000/chat'), 'http://127.0.0.1:8000/chat')
        self.assertEqual(agent_link.endpoint('http://[::1]:8642/v1/', True), 'http://[::1]:8642/v1/chat/completions')

    def test_named_hermes_profile_is_used_for_every_request(self):
        gateway = agent_link.Gateway('hermes','http://localhost:8642/p/test-voice_1/v1/',key='fixture-key')
        self.assertEqual(gateway.url,'http://127.0.0.1:8642/p/test-voice_1/v1/chat/completions')
        with patch.object(gateway, '_get', side_effect=[
                {'status':'ok', 'platform':'hermes-agent'}, {'data':[{'id':'test-voice_1'}]}]) as call:
            gateway.check()
            self.assertEqual([c.args[0] for c in call.call_args_list],
                             ['/p/test-voice_1/health','/p/test-voice_1/v1/models'])
            self.assertEqual(call.call_args_list[0].args[1], {})
            self.assertEqual(call.call_args_list[1].args[1], gateway.auth)
        with patch.object(gateway,'_get',side_effect=agent_link.LinkError('agent_auth')) as call:
            self.assertEqual(gateway.probe(),{'state':'agent_auth'})
            self.assertEqual(call.call_count,1)
        for path in ('/p/../v1', '/p/test/v1/not-chat', '/p/a/b/v1','/p/x.y/v1','/p/a/v1?key=bad'):
            with self.assertRaises(agent_link.LinkError):
                agent_link.Gateway('hermes','http://localhost:8642'+path)
        with self.assertRaises(agent_link.LinkError):
            agent_link.Gateway('compatible','http://localhost:8642/p/test/v1',model='test')

    def test_wrong_avatar_token_is_rejected_before_pairing(self):
        rt = self.setup_server()
        with patch.object(rt, 'connect') as connect, self.assertRaisesRegex(agent_link.LinkError, 'avatar_mismatch'):
            agent_link.pair(self.port, {'kind': 'hermes', 'key': 'synthetic'}, secrets.token_hex(32))
        connect.assert_not_called()

    def test_ui_forbidden_key_and_wrong_origin(self):
        self.setup_server()
        self.assertEqual(self.post({'kind': 'hermes', 'key': 'synthetic'})[0], 403)
        self.assertEqual(self.post({'kind': 'http', 'url': self.origin}, Origin='http://localhost:1')[0], 403)
        self.assertEqual(self.post({'kind': 'http', 'url': 'http://localhost:0'})[1]['code'], 'agent_address')

    def test_cli_pinned_and_in_progress_cannot_be_replaced(self):
        rt = self.setup_server(server.Config(chat_url='http://127.0.0.1:7000/chat'))
        self.assertEqual(self.post({'kind': 'none'})[1]['code'], 'connection_locked')
        self.assertTrue(rt.config.has_chat())
        rt = self.setup_server()
        rt.chats['pending'] = {'done': False, 'cancel': threading.Event()}
        self.assertEqual(self.post({'kind': 'http', 'url': self.origin})[1]['code'], 'busy')
        self.assertFalse(rt.config.has_chat())

    def test_bind_disconnect_requires_matching_binding(self):
        rt = self.setup_server()
        self.assertEqual(self.post({'kind': 'http', 'url': self.origin})[0], 200)
        first = rt.config.binding
        self.assertEqual(self.post({'kind': 'none', 'binding': 'old'})[0], 409)
        self.assertEqual(self.post({'kind': 'hermes'})[0], 409)
        self.assertEqual(rt.config.binding, first)
        self.assertEqual(self.post({'kind': 'none', 'binding': first})[0], 200)
        self.assertFalse(rt.config.has_chat())
        self.assertEqual(self.post({'kind': 'http', 'url': self.origin})[0], 200)
        self.assertNotEqual(first, rt.config.binding)

    def test_replace_only_active_binding_after_success(self):
        rt = self.setup_server()
        body = {'kind': 'http', 'url': self.origin + '/one'}
        self.assertEqual(self.post(body)[0], 200)
        first = rt.config
        swap = {'kind': 'http', 'url': self.origin + '/two', 'replace': first.binding}
        with patch('server.port_probe', return_value={'state': 'offline'}):
            self.assertEqual(self.post(swap)[1]['code'], 'agent_offline')
        self.assertIs(rt.config, first)
        with patch.object(agent_link.Gateway, 'check', side_effect=agent_link.LinkError('agent_auth')):
            self.assertEqual(self.post({**swap, 'kind': 'hermes', 'url': self.origin})[1]['code'], 'agent_auth')
        self.assertIs(rt.config, first)
        self.assertEqual(self.post(swap)[0], 200)
        self.assertNotEqual(rt.config.binding, first.binding)
        self.assertEqual(rt.config.chat_url, self.origin + '/two')
        self.assertEqual(self.post(swap)[0], 409)
        with self.assertRaisesRegex(agent_link.LinkError, 'connection_locked'):
            agent_link.pair(self.port, swap, rt.token)
        self.assertEqual(self.post({'kind': 'none', 'binding': rt.config.binding})[0], 200)
        self.assertEqual(self.post(swap)[0], 409)

    def test_replace_rechecks_busy_after_probe(self):
        rt = self.setup_server()
        body = {'kind': 'http', 'url': self.origin}
        self.assertEqual(self.post(body)[0], 200)
        first = rt.config
        def chat_started(url):
            rt.chats['turn'] = {'done': False, 'cancel': threading.Event()}
            return {'state': 'reachable'}
        with patch('server.port_probe', side_effect=chat_started):
            self.assertEqual(self.post({**body, 'replace': first.binding})[1]['code'], 'busy')
        self.assertIs(rt.config, first)

    def test_hermes_identification_before_auth_and_scoped_sessions(self):
        gateway = agent_link.Gateway('hermes', agent_link.HERMES, key=secrets.token_hex(16))
        with patch.object(gateway, '_get', return_value={'status': 'ok'}) as get:
            with self.assertRaisesRegex(agent_link.LinkError, 'agent_protocol'):
                gateway.check()
            get.assert_called_once_with('/health', {})
        body = {'text': 'hello', 'session_id': 'existing', 'request_id': 'one', 'context': ''}
        tag = gateway.request(body)[1]['X-Hermes-Session-Id']
        self.assertNotIn('existing', tag)
        self.assertNotEqual(tag, gateway.request({**body, 'context': 'other'})[1]['X-Hermes-Session-Id'])

    def test_history_bounded_and_separate(self):
        history = agent_link.ChatHistory()
        body = {'text': 'test', 'context': {}, 'session_id': '0'}
        for n in range(20):
            history.commit(body, str(n))
        self.assertEqual(len(history.turns(body)), 16)
        self.assertEqual(history.turns({**body, 'context': 'other'}), [])
        for n in range(35):
            history.commit({**body, 'session_id': str(n)}, 'reply')
        self.assertEqual(history.turns(body), [])

    def test_hermes_rejects_fallback_before_streaming_diagnostics(self):
        def frame(text, reason=None, **extra):
            choice = {'delta': {'content': text}, 'finish_reason': reason}
            return 'data: ' + json.dumps({'choices': [choice], **extra}) + '\n\n'
        def read(data, emitted):
            source = io.BytesIO((data + 'data: [DONE]\n\n').encode())
            return server.read_gateway_sse(source, server.PublicReply(emitted.append),
                                           threading.Event(), time.monotonic() + 1, hermes=True)
        for text, expected in [('OpenAI Codex: token_revoked', 'codex_auth'),
                               ('401 AuthenticationError', 'model_auth'),
                               ('agent failed', 'model_failure')]:
            emitted = []
            data = frame('private-diagnostic') + frame('', 'error', error={'message': text + ' private-data'})
            with self.assertRaises(server.APIError) as raised:
                read(data, emitted)
            self.assertEqual(raised.exception.code, expected)
            self.assertNotIn('private', raised.exception.message)
            self.assertEqual(emitted, [])
        self.assertEqual(read(frame('401 is a number') + frame('', 'stop'), []), '401 is a number')
        emitted = []
        self.assertEqual(read(frame('a') + frame('b') + frame('', 'stop'), emitted), 'ab')
        self.assertEqual(emitted, ['a', 'b'])

    def test_finish_and_role_validation(self):
        for msg in ({'role': 'tool', 'content': 'x'}, {'role': 'assistant', 'tool_calls': [1]}, {'content': 'x'}):
            with self.assertRaises(server.APIError):
                server.public_choice({'choices': [{'message': msg, 'finish_reason': 'stop'}]}, False)
