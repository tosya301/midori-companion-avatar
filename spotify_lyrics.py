"""Optional LRCLIB matching for the current song. No Spotify Web API or account."""
from __future__ import annotations

import http.client
import json
import unicodedata
from urllib.parse import urlencode


def _normalized(value):
    if not isinstance(value, str):
        return ''
    return ' '.join(unicodedata.normalize('NFKC', value).casefold().split())


def _matching(record, track):
    if not isinstance(record, dict):
        return False
    duration = record.get('duration')
    return (isinstance(duration, (int, float))
            and abs(duration * 1000 - track['durationMs']) <= 2000
            and _normalized(record.get('trackName')) == _normalized(track['title'])
            and _normalized(record.get('artistName')) == _normalized(track['artist']))


def _choose(records, track):
    matches = [row for row in records if _matching(row, track)]
    album = _normalized(track['album'])
    exact = [row for row in matches if album and _normalized(row.get('albumName')) == album]
    # Multiple albums with identical timing are fine. Don't guess between editions.
    options = exact or matches
    if not options:
        return {'status': 'not-found'}
    first = options[0]
    if any(row.get(k) != first.get(k) for row in options[1:] for k in ('instrumental', 'syncedLyrics')):
        return {'status': 'not-found'}
    if first.get('instrumental') is True:
        return {'status': 'instrumental'}
    lrc = first.get('syncedLyrics')
    if isinstance(lrc, str) and 0 < len(lrc) <= 200000:
        return {'status': 'ready', 'lrc': lrc}
    return {'status': 'untimed' if first.get('plainLyrics') else 'not-found'}


def _fetch(method, parameters):
    # Fixed HTTPS destination, no redirects, credentials, cookies or browser state.
    client = http.client.HTTPSConnection('lrclib.net', timeout=4)
    try:
        client.request('GET', '/api/' + method + '?' + urlencode(parameters),
                       headers={'User-Agent': 'MidoriCompanionAvatar/1.0', 'Accept': 'application/json'})
        response = client.getresponse()
        if response.status == 404:
            return [], 0
        if response.status == 429:
            delay = response.getheader('Retry-After') or ''
            return None, int(delay) + 1 if delay.isdigit() and len(delay) < 10 else 90
        if response.status != 200:
            return None, 15
        data = response.read(1024 * 1024 + 1)
        if len(data) > 1024 * 1024:
            return [], 0
        records = json.loads(data)
        return records if isinstance(records, list) else [records], 0
    finally:
        client.close()


def lookup_lyrics(track):
    if (track['type'] != 'track' or not track['artist'] or not 1000 <= track['durationMs'] <= 3600000):
        return {'status': 'not-found'}, 0
    keys = {'track_name': track['title'], 'artist_name': track['artist']}
    params = {**keys, 'duration': round(track['durationMs'] / 1000)}
    if track['album']:
        params['album_name'] = track['album']
    try:
        rows, cooldown = _fetch('get', params)
        if rows is None:
            return {'status': 'unavailable'}, cooldown
        match = _choose(rows, track)
        if match['status'] == 'not-found':
            rows, cooldown = _fetch('search', keys)
            if rows is None:
                return {'status': 'unavailable'}, cooldown
            match = _choose(rows, track)
        return match, 0
    except (OSError, http.client.HTTPException, ValueError, RecursionError):
        return {'status': 'unavailable'}, 15
