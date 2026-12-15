"""Synthetic artwork and player, with no account, network or desktop control."""
import time
import unittest
from unittest.mock import patch, Mock

import spotify_desktop as spotify


class CoverTests(unittest.TestCase):
    def setUp(self):
        self.sample = {'id':'spotify:track:fixture', 'title':'Example', 'state':'playing',
                       'position':2.5, 'sampledAtMs':1000, 'durationMs':123000,
                       'artwork':'https://i.scdn.co/image/'+'a'*40}
        self.player = spotify.SpotifyDesktop(Mock(return_value='playing'), lambda:self.sample)
        self.player.request('connect')
        self.fetch = patch.object(spotify, 'fetch_spotify_art', return_value=('image/jpeg', b'demo'))
        self.mock = self.fetch.start()
        self.addCleanup(self.fetch.stop)

    def test_permission_current_song_and_cache(self):
        track = self.player.now_playing()['track']
        self.assertNotIn('hasCover',track)
        self.assertIsNone(self.player.artwork(track['id']))
        self.player.set_cover(True)
        self.assertTrue(self.player.now_playing()['track']['hasCover'])
        self.assertNotIn('scdn',str(self.player.now_playing()))
        self.assertIsNone(self.player.artwork('other'))
        self.mock.assert_not_called()
        for _ in range(2):
            self.assertEqual(self.player.artwork(track['id']), ('image/jpeg', b'demo'))
        self.mock.assert_called_once_with('a'*40)
        self.player.request('disconnect')
        self.assertFalse(self.player.summary()['cover_online'])
        self.assertIsNone(self.player.artwork(track['id']))
        self.assertIsNone(self.player._cover)

    def test_stale_and_unavailable_artwork(self):
        self.player.set_cover(True)
        track = self.player.now_playing()['track']
        def change(art):
            self.sample['id'] = 'spotify:track:second'
            self.sample['artwork'] = ''
            self.player._expires = time.monotonic()-1
            self.player.now_playing()
            return 'image/jpeg', b'old cover'
        self.mock.side_effect = change
        self.assertIsNone(self.player.artwork(track['id']))
        self.assertIsNone(self.player._cover)
        self.assertNotIn('hasCover',self.player.now_playing()['track'])

    def test_only_current_desktop_image_pattern_is_accepted(self):
        for url in ('', 'https://invalid.example/image/'+'1'*40, self.sample['artwork']+'?extra=1'):
            self.player.set_cover(True)
            self.sample['artwork']=url
            track = self.player.now_playing()['track']
            self.assertNotIn('hasCover',track)
            self.assertIsNone(self.player.artwork(track['id']))
        self.mock.assert_not_called()
