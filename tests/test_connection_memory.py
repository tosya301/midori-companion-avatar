"""No installed agents, desktop automation, keychain or online services needed."""
from contextlib import ExitStack
import http.client
import json
import os
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch, Mock

import server
from spotify_desktop import SpotifyDesktop


class Vault:
    def __init__(self):
        self.items = {}

    def get_password(self, service, account):
        return self.items.get((service, account))

    def set_password(self, service, account, value):
        self.items[service, account] = value

    def delete_password(self, service, account):
        del self.items[service, account]


class MemoryTests(unittest.TestCase):
    def setUp(self):
        stack = ExitStack()
        self.addCleanup(stack.close)
        stack.enter_context(patch.dict(os.environ, {'MIDORI_DISABLE_MEMORY': '0'}))
        self.root = Path(stack.enter_context(tempfile.TemporaryDirectory()))
        self.vault = Vault()
        make = server.ConnectionMemory
        stack.enter_context(patch.object(server, 'ConnectionMemory', lambda root: make(root, lambda: self.vault)))
        stack.enter_context(patch.object(server.Vox, 'configured', return_value=None))
        self.player = Mock(return_value='paused')
        stack.enter_context(patch.object(server, 'SpotifyDesktop', lambda: SpotifyDesktop(self.player)))
        self.probe = stack.enter_context(patch.object(server, 'port_probe', return_value={'state': 'reachable'}))
        self.handshake = stack.enter_context(patch.object(server.Gateway, 'check'))
        self.instance = None
        self.start()
        stack.callback(self.stop)

    def stop(self):
        if self.instance:
            self.instance.shutdown()
            self.instance.server_close()
            self.instance = None

    def start(self, cfg=None, **options):
        self.stop()
        self.instance = server.make_server(self.root, 0, cfg or server.Config(), **options)
        self.rt = self.instance.runtime
        self.path = self.rt.memory.path
        self.origin = f'http://127.0.0.1:{self.instance.server_port}'
        threading.Thread(target=self.instance.serve_forever, args=(.01,), daemon=True).start()

    def send(self, path, body=None, status=200, headers=None):
        c = http.client.HTTPConnection('127.0.0.1', self.instance.server_port, timeout=3)
        try:
            if headers is None:
                headers = {'Origin': self.origin, 'X-Midori-Action': 'public-ui'}
            c.request('GET' if body is None else 'POST', path, json.dumps(body) if body is not None else None,
                      {'Content-Type': 'application/json', **headers})
            with c.getresponse() as res:
                self.assertEqual(res.status, status)
                return json.loads(res.read())
        finally:
            c.close()

    def prefs(self, action, source='system', enabled=False, ref=None, **extra):
        return self.send('/api/preferences', {'action': action, 'epoch': self.rt.epoch, **extra,
                         'voice': {'source': source, 'enabled': enabled, 'ref': ref}})

    def test_opt_in_origin_epoch_and_static_file_boundaries(self):
        self.assertFalse(self.send('/api/capabilities')['memory']['enabled'])
        self.send('/api/connections', {'kind': 'http', 'url': 'http://localhost:9100/chat'})
        self.assertFalse(self.path.exists())
        self.start()
        self.assertFalse(self.rt.config.has_chat())
        token = {'Authorization': 'Bearer ' + self.rt.token}
        self.send('/api/preferences', {'action': 'read'}, 403, headers=token)
        self.send('/api/preferences', {'action': 'read'}, 403, headers={'Origin': 'http://localhost:1'})
        self.send('/api/preferences', {'action': 'enable', 'epoch': 'stale'}, 409)
        self.send('/api/preferences', {'action': 'enable', 'epoch': self.rt.epoch,
                  'voice': {'source': 'qwen', 'enabled': True, 'ref': 'expired'}}, 409)
        self.assertFalse(self.path.exists())
        self.prefs('enable', key='discard-me', history=['discard-me'])
        self.assertNotIn('discard-me', self.path.read_text())
        self.send('/.local/connections-v1.json', status=404)
        if os.name == 'posix':
            self.assertEqual(self.path.stat().st_mode & 0o777, 0o600)
        self.prefs('forget')
        self.assertFalse(self.path.exists())

    def test_new_bindings_successful_switch_only_and_explicit_disconnect(self):
        self.prefs('enable')
        self.send('/api/connections', {'kind': 'http', 'url': 'http://localhost:9100/chat'})
        binding = self.rt.config.binding
        self.probe.return_value = {'state': 'offline'}
        self.send('/api/connections', {'kind': 'http', 'url': 'http://localhost:9123/chat', 'replace': binding}, 422)
        self.probe.return_value = {'state': 'reachable'}
        self.start()
        self.assertEqual(self.rt.config.chat_url, 'http://127.0.0.1:9100/chat')
        self.assertNotEqual(binding, self.rt.config.binding)
        self.send('/api/connections', {'kind': 'none', 'binding': self.rt.config.binding})
        launcher = Mock()
        self.start(startup_agent=launcher)
        launcher.assert_not_called()
        self.assertFalse(self.rt.config.has_chat())

    def test_offline_then_retry_no_chat_and_fixed_cli_wins(self):
        self.prefs('enable')
        self.send('/api/connections', {'kind': 'http', 'url': 'http://localhost:9100/chat'})
        self.start(server.Config(chat_url='http://127.0.0.1:9990/other'))
        self.assertTrue(self.rt.fixed_chat)
        self.assertIn('9990', self.rt.config.chat_url)
        self.probe.return_value = {'state': 'offline'}
        self.start()
        self.assertEqual(self.rt.memory.issues['agent'], 'offline')
        self.probe.return_value = {'state': 'reachable'}
        self.prefs('retry')
        self.assertIn('9100', self.rt.config.chat_url)
        self.assertFalse(self.rt.chats)
        self.assertFalse(self.rt.memory.issues)

    def test_startup_profile_reference_and_vox_disabled_survive(self):
        voice = Mock(auto_read=True)
        launcher = Mock(return_value={'kind': 'hermes', 'url': 'http://localhost:8642/p/example/v1',
                                      'key': 'fake-example-only'})
        self.start(startup_agent=launcher, vox=voice)
        self.prefs('enable', 'voxcpm2', False)
        self.assertEqual(json.loads(self.path.read_text())['agent'], {'kind': 'launcher'})
        self.start(startup_agent=launcher, vox=voice)
        self.assertEqual(self.rt.config.gateway.profile, 'example')
        self.assertEqual(self.prefs('read')['voice'], {'source':'voxcpm2', 'enabled':False})
        self.assertFalse(self.vault.items)
        self.start()
        self.assertFalse(self.rt.config.has_chat())
        self.assertFalse(self.prefs('read')['voice']['enabled'])
        self.assertEqual(self.rt.memory.issues, {'agent':'check', 'voice':'unavailable'})

    def test_private_credentials_in_vault_only_and_fresh_handles(self):
        dummy = 'test-only-placeholder'
        self.rt.connect({'kind': 'hermes', 'url': 'http://127.0.0.1:8642/p/demo/v1', 'key': dummy})
        ref = self.send('/api/voice/configure', {'provider': 'qwen', 'workspace': 'ws-example',
            'voice_id': 'example-voice', 'model': 'qwen-audio-3.1-tts-flash', 'key': dummy, 'consent': True})['ref']
        self.prefs('enable', 'qwen', True, ref)
        self.assertEqual(len(self.vault.items), 2)
        self.start()
        self.assertTrue(self.rt.config.gateway.auth)
        self.assertEqual(self.rt.config.gateway.profile, 'demo')
        voice = self.prefs('read')['voice']
        self.assertNotEqual(ref, voice['ref'])
        self.assertEqual(self.rt.voices[voice['ref']].key, dummy)
        for sensitive in (dummy, 'ws-example', 'example-voice', ref, '/p/demo/'):
            self.assertNotIn(sensitive, self.path.read_text() + str(self.send('/api/capabilities')) + str(voice))
        self.send('/api/voice/forget', {'ref': voice['ref']})
        self.assertEqual(len(self.vault.items), 1)
        self.prefs('forget')
        self.assertFalse(self.vault.items)
        self.assertTrue(self.rt.config.has_chat())
        self.start()
        self.assertFalse(self.rt.config.has_chat())

    def test_missing_vault_does_not_store_key_or_retry_without_auth(self):
        self.vault = None
        self.prefs('enable')
        self.rt.connect({'kind': 'hermes', 'url': 'http://127.0.0.1:8642/v1', 'key': 'fake-example-only'})
        self.assertNotIn('fake-example-only', self.path.read_text())
        self.start(startup_agent=Mock(side_effect=AssertionError('no fallback')))
        self.assertFalse(self.rt.config.has_chat())
        self.handshake.assert_called_once()
        self.assertEqual(self.rt.memory.issues['agent'], 'vault')

    def test_music_requires_two_opt_ins_then_disconnect_clears_both(self):
        self.prefs('enable')
        self.send('/api/spotify/connect', {'enabled': True})
        self.start()
        self.assertTrue(self.rt.spotify.enabled)
        self.assertFalse(self.rt.spotify.summary()['lyrics_online'])
        self.send('/api/spotify/cover', {'enabled': True}, 403, {'Authorization': 'Bearer ' + self.rt.token})
        self.send('/api/spotify/cover', {'enabled': True})
        self.send('/api/spotify/lyrics', {'enabled': True})
        self.player.reset_mock()
        self.start()
        self.player.assert_not_called()
        self.assertTrue(self.rt.spotify.summary()['cover_online'])
        self.assertTrue(self.rt.spotify.summary()['lyrics_online'])
        self.assertIsNone(self.rt.spotify._sample)
        self.send('/api/spotify/lyrics', {'enabled': False})
        self.start()
        self.assertFalse(self.rt.spotify.summary()['lyrics_online'])
        self.send('/api/spotify/connect', {'enabled': False})
        self.start()
        self.assertFalse(self.rt.spotify.enabled)
        self.assertFalse(self.rt.spotify.summary()['cover_online'])
        self.assertFalse(self.rt.spotify.summary()['lyrics_online'])

    def test_damaged_config_or_symlink_does_not_grant_permissions(self):
        self.prefs('enable')
        self.path.write_text('{"version":1,"music":{"enabled":"true","lyrics_online":true}}')
        self.start()
        self.assertFalse(self.rt.spotify.enabled)
        self.path.write_text('broken')
        self.start()
        self.assertEqual(self.rt.memory.issues['storage'], 'unreadable')
        if os.name == 'posix':
            outside = self.root/'untouched'
            outside.write_text('intact')
            self.path.unlink()
            self.path.symlink_to(outside)
            self.start()
            self.assertEqual(self.prefs('enable')['memory']['issues']['storage'], 'write')
            self.assertEqual(outside.read_text(), 'intact')

    def test_pi_model_is_pinned_and_recreated_without_old_session(self):
        with patch.object(server, 'PiAgent') as pi:
            pi.return_value.model = 'example-model'
            pi.return_value.probe.return_value = {'model': 'ready'}
            self.prefs('enable')
            self.rt.connect({'kind': 'pi'})
            self.start()
            pi.assert_called_with('example-model', host=None)
            self.assertEqual(self.rt.config.mode(), 'pi')
            self.assertFalse(self.rt.chats)
