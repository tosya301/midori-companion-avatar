"""Opt-in transport controls for the running Spotify desktop app on this Mac.

The AppleScript is fixed. Neither a user prompt, track ID nor a URL is ever
evaluated. A separate opt-in allows matching the currently playing song on LRCLIB.
"""
from __future__ import annotations

import hashlib
import http.client
import json
import re
import subprocess
import sys
import threading
import time

from spotify_lyrics import lookup_lyrics

_COMMANDS = {
    'play': ('播放', '继续', '继续播放', '恢复播放', 'play', 'resume'),
    'pause': ('暂停', '暂停播放', 'pause'),
    'next': ('下一首', '下首', '下一曲', '切歌', 'next'),
    'previous': ('上一首', '上首', '上一曲', 'previous', 'prev'),
    'status': ('播放状态', '当前状态', 'status'),
}
_ACTION = {word: action for action, words in _COMMANDS.items() for word in words}
_STATES = {'playing': '正在播放', 'paused': '已暂停', 'stopped': '未播放'}


def match_command(text):
    if not isinstance(text, str) or len(text) > 64:
        return None
    return _ACTION.get(text.strip().lower().rstrip('。！!').strip())


# If the app is closed, never wake it. Use explicit play/pause instead of a
# toggle. Observe the result once; a late or unclear result is never retried.
_SCRIPT = """
on run argv
    set op to item 1 of argv
    if application id "com.spotify.client" is not running then return "closed"
    with timeout of 3 seconds
        tell application id "com.spotify.client"
            set beforeState to player state as text
            if op is "status" then return beforeState
            set changedSong to (op is "next" or op is "previous")
            if changedSong then
                try
                    set oldID to id of current track
                on error
                    return "empty"
                end try
            end if
            if op is "play" and beforeState is not "playing" then play
            if op is "pause" and beforeState is "playing" then pause
            if op is "next" then next track
            if op is "previous" then previous track
            delay 0.22
            set afterState to player state as text
            if changedSong then
                if oldID is equal to (id of current track) then return "unconfirmed"
            end if
            if op is "play" and afterState is not "playing" then return "unconfirmed"
            if op is "pause" and afterState is "playing" then return "unconfirmed"
            return afterState
        end tell
    end timeout
end run
"""

def run_apple_event(action, authorize=False):
    if sys.platform != 'darwin':
        return 'unsupported'
    if action not in _COMMANDS:
        raise ValueError('Unknown playback action')
    try:
        if subprocess.run(['/usr/bin/pgrep', '-x', 'Spotify'], timeout=1,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode:
            return 'closed'
        script = _SCRIPT.replace('3 seconds', '45 seconds') if authorize else _SCRIPT
        p = subprocess.run(['/usr/bin/osascript', '-e', script, action], encoding='utf-8',
                           timeout=50 if authorize else 5, capture_output=True)
    except subprocess.TimeoutExpired:
        return 'timeout'
    except (OSError, UnicodeError):
        return 'error'
    if p.returncode:
        for code, status in [('-1743', 'denied'), ('-1744', 'denied'), ('-1712', 'timeout'),
                             ('-600', 'closed'), ('-10814', 'closed')]:
            if re.search(r'\(' + code + r'\)', p.stderr):
                return status
        return 'error'
    state = p.stdout.strip()
    return state if state in (*_STATES, 'unconfirmed', 'closed', 'empty') else 'error'


# Sample the position and its wall-clock timestamp in one process. A track
# can change between Apple Events, so reject a sample spanning two IDs.
_READ_PLAYER = """
function run() {
    const app = Application("com.spotify.client");
    if (!app.running()) return JSON.stringify({state:"closed"});
    const state = app.playerState();
    if (state !== "playing" && state !== "paused") return JSON.stringify({state:"stopped"});
    const t = app.currentTrack, id = t.id();
    if (!id) return JSON.stringify({state:"empty"});
    const title = t.name(), artist = t.artist(), album = t.album(), durationMs = t.duration();
    let artwork = "";
    try { artwork = t.artworkUrl() || ""; } catch (_) {}
    const position = app.playerPosition(), sampledAtMs = Date.now();
    if (id !== t.id() || state !== app.playerState()) return JSON.stringify({state:"changing"});
    return JSON.stringify({state, id, title, artist, album, durationMs, position, sampledAtMs, artwork});
}
"""


def desktop_sample():
    if sys.platform != 'darwin':
        return {'state': 'unsupported'}
    try:
        if subprocess.run(['/usr/bin/pgrep', '-x', 'Spotify'], timeout=1,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode:
            return {'state': 'closed'}
        result = subprocess.run(['/usr/bin/osascript', '-l', 'JavaScript', '-e', _READ_PLAYER],
                                capture_output=True, encoding='utf-8', timeout=3)
        if result.returncode:
            if '-1743' in result.stderr or '-1744' in result.stderr:
                return {'state': 'denied'}
            return {'state': 'empty' if '-1728' in result.stderr else 'error'}
        return json.loads(result.stdout)
    except subprocess.TimeoutExpired:
        return {'state': 'timeout'}
    except (OSError, ValueError):
        return {'state': 'error'}


def track_snapshot(sample):
    state = sample.get('state')
    if state not in ('playing', 'paused'):
        return state, None, None
    try:
        duration = int(sample['durationMs'])
        # Spotify for macOS reports track duration in ms and player position in seconds.
        position = round(float(sample['position']) * 1000)
        at = int(sample['sampledAtMs'])
        raw_id = str(sample['id'])
        title = str(sample.get('title') or '').strip()[:300]
        if not raw_id or not title or not 0 < duration <= 86400000 or at <= 0:
            return 'empty', None, None
    except (TypeError, KeyError, ValueError, OverflowError):
        return 'error', None, None
    # A local Spotify URI may contain a file name. Never return it to the page.
    key = hashlib.sha256(f'{raw_id}\0{duration}\0{title}'.encode()).hexdigest()[:24]
    track = {'id': key, 'type': 'track' if raw_id.startswith('spotify:track:') else 'other',
             'title': title, 'artist': str(sample.get('artist') or '').strip()[:300],
             'album': str(sample.get('album') or '').strip()[:300], 'durationMs': duration,
             'artworkUrl': ''}
    playback = {'isPlaying': state == 'playing', 'state': state,
                'positionMs': max(0, min(position, duration)), 'sampledAtMs': at}
    return state, track, playback


_ART_ID = re.compile(r'https://i\.scdn\.co/image/([a-f0-9]{40})')
_MAX_COVER = 4 * 1024 * 1024


def fetch_spotify_art(art_id):
    """Only a current player image ID can reach the fixed Spotify CDN path."""
    if not re.fullmatch('[a-f0-9]{40}', art_id):
        return None
    conn = http.client.HTTPSConnection('i.scdn.co', timeout=5)
    try:
        conn.request('GET', '/image/' + art_id, headers={'Accept': 'image/jpeg,image/png,image/webp'})
        with conn.getresponse() as response:
            if response.status != 200:
                return None
            data = response.read(_MAX_COVER + 1)
            if len(data) > _MAX_COVER:
                return None
            if data.startswith(b'\xff\xd8\xff'):
                return 'image/jpeg', data
            if data.startswith(b'\x89PNG\r\n\x1a\n'):
                return 'image/png', data
            if data.startswith(b'RIFF') and data[8:12] == b'WEBP':
                return 'image/webp', data
    except (OSError, http.client.HTTPException):
        return None
    finally:
        conn.close()


class SpotifyDesktop:
    def __init__(self, run=None, sample=None, provider=None):
        self.supported = sys.platform == 'darwin' or run is not None
        self._run = run or run_apple_event
        self._lock = threading.Lock()
        self._reader = threading.Lock()
        self._guard = threading.RLock()
        self._lookup = threading.Lock()
        self._sample_player = sample or (desktop_sample if run is None else lambda: {'state': 'empty'})
        self._provider = provider or lookup_lyrics
        self._generation = 0
        self._sample = None
        self._cache = {}
        self._backoff = 0
        self._online = False
        self._cover_online = False
        self._art_lock = threading.Lock()
        self._art_id = self._cover = None
        self.enabled = False
        self.state = 'disabled' if self.supported else 'unsupported'

    def restore(self, lyrics_online, cover_online=False):
        # Never launch the player, issue a command or grant a new permission.
        # The existing visible-page follower detects a late desktop startup.
        with self._guard:
            if self.supported:
                self.enabled = True
                self._online = lyrics_online is True
                self._cover_online = cover_online is True
                self.state = 'closed'

    def summary(self):
        with self._guard:
            return {'supported': self.supported, 'enabled': self.enabled, 'state': self.state,
                    'follow': True, 'lyrics_online': self._online, 'cover_online': self._cover_online}

    def now_playing(self):
        # Read-only subscribers share a short sample. Neither slow Apple Events
        # nor a lyric lookup may hold the command lock or delay disconnect.
        with self._reader:
            with self._guard:
                if not self.enabled:
                    return {'spotify': self.summary(), 'track': None, 'playback': None}
                if self._sample and time.monotonic() < self._expires:
                    return {**self._sample, 'spotify': self.summary()}
                generation = self._generation
            raw = self._sample_player()
            state, track, playback = track_snapshot(raw)
            art = _ART_ID.fullmatch(str(raw.get('artwork') or ''))
            with self._guard:
                if generation != self._generation:
                    return {'spotify': self.summary(), 'track': None, 'playback': None, 'retry': True}
                if state == 'changing':
                    self._sample = None
                    return {'spotify': self.summary(), 'track': None, 'playback': None, 'retry': True}
                self.state = state
                art_id = art[1] if art and track and track['type'] == 'track' and self._cover_online else None
                if self._art_id != art_id:
                    self._art_id, self._cover = art_id, None
                if art_id:
                    track['hasCover'] = True
                self._sample = {'track': track, 'playback': playback}
                self._expires = time.monotonic() + 0.65
                return {**self._sample, 'spotify': self.summary()}

    def set_cover(self, enabled):
        with self._guard:
            self._cover_online = bool(self.enabled and enabled)
            self._generation += 1
            self._sample = self._art_id = self._cover = None
            return self.summary()

    def _current_art(self, key):
        if self.enabled and self._cover_online and self._sample and self._art_id and key:
            track = self._sample['track']
            if (track and track['id'] == key and self._sample['playback']['isPlaying']
                    and time.monotonic() < self._expires + 4):
                return self._art_id
        return None

    def artwork(self, key):
        # One decoded-by-browser asset at a time. Do not hold the transport,
        # metadata or lyric locks during image I/O. Discard late responses.
        with self._art_lock:
            with self._guard:
                art_id = self._current_art(key)
                if not art_id:
                    return None
                if self._cover:
                    return self._cover
                generation = self._generation
            cover = fetch_spotify_art(art_id)
            with self._guard:
                if generation != self._generation or art_id != self._current_art(key):
                    return None
                self._cover = cover
                return cover

    def set_lyrics(self, enabled):
        with self._guard:
            self._online = bool(self.enabled and enabled)
            if not self._online:
                self._cache.clear()
            self._generation += 1
            return self.summary()

    def _current_song(self, key):
        if not (self.enabled and self._online and self._sample and key):
            return None
        track = self._sample['track']
        if (track and track['id'] == key and track['type'] == 'track'
                and self._sample['playback']['isPlaying'] and time.monotonic() < self._expires + 3):
            return track
        return None

    def lyrics(self, key):
        # Only look up the sampled song, never a client-provided title or URL.
        with self._lookup:
            with self._guard:
                track = self._current_song(key)
                if not track:
                    return {'status': 'changed' if self._online else 'disabled'}
                generation = self._generation
                cached = self._cache.get(key)
                if cached and cached[0] > time.monotonic():
                    return cached[1]
                if time.monotonic() < self._backoff:
                    return {'status': 'unavailable'}
            result, cooldown = self._provider(track)
            with self._guard:
                if cooldown:
                    self._backoff = time.monotonic() + cooldown
                if generation != self._generation or not self._current_song(key):
                    return {'status': 'changed'}
                ttl = {'ready': 3600, 'unavailable': 30}.get(result['status'], 300)
                self._cache[key] = time.monotonic() + ttl, result
                if len(self._cache) > 24:
                    self._cache.pop(next(iter(self._cache)))
                return result

    def request(self, action):
        if not self._lock.acquire(blocking=False):
            return {**self.summary(), 'state': 'busy'}
        try:
            if action == 'disconnect':
                state = 'disabled' if self.supported else 'unsupported'
            elif self.supported and (self.enabled or action == 'connect'):
                state = self._run('status' if action == 'connect' else action, action == 'connect')
            else:
                return self.summary()
            with self._guard:
                if action in ('connect', 'disconnect'):
                    self.enabled = action == 'connect' and state in _STATES
                    if not self.enabled:
                        self.set_lyrics(False)
                        self.set_cover(False)
                if action != 'status':
                    self._sample = None
                    self._generation += 1
                self.state = state
                return self.summary()
        finally:
            self._lock.release()

    def control(self, action):
        status = self.request(action)
        state = status['state']
        if state not in _STATES:
            return {'handled': True, 'confirmed': False, 'spotify': status}
        text = {'next': '已切到下一首', 'previous': '已切到上一首'}.get(action, _STATES[state])
        return {'handled': True, 'confirmed': True, 'spotify': status, 'message': 'Spotify · ' + text}
