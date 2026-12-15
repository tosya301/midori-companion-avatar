#!/usr/bin/env python3
"""Standalone, loopback-only Midori public runtime (Python 3.10+; stdlib only)."""
from __future__ import annotations

import argparse
import base64
import binascii
import collections
import dataclasses
import datetime as dt
import hashlib
import hmac
import http.client
import http.server
import io
import json
import math
import mimetypes
import os
from pathlib import Path
import queue
import re
import secrets
import socket
import stat
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import wave

from connection_memory import ConnectionMemory
from agent_link import Gateway, LinkError, endpoint
from pi_agent import PiAgent, PiError
from voice_cloud import CloudVoice, CloudError
from voice_vox import Vox
from spotify_desktop import SpotifyDesktop, match_command

MAX_AUDIO = 8 * 1024 * 1024
MAX_BODY = 12 * 1024 * 1024
MAX_TEXT = 20000
MEDIA_BYTES = 64 * 1024 * 1024
MEDIA_TTL = 1800
MEDIA_LIMIT = 128
HISTORY_LIMIT = 256
HISTORY_TTL = 900
IDEMPOTENCY_LIMIT = 512
IDEMPOTENCY_TTL = 3600
PROVIDER_TIMEOUT = 15
PROVIDER_DEADLINE = 30
WEB_MIME = {'mjs': 'text/javascript', 'js': 'text/javascript', 'css': 'text/css'}
MIME = {'wav': 'audio/wav', 'mp3': 'audio/mpeg', 'ogg': 'audio/ogg', 'm4a': 'audio/mp4'}
STATIC_FILES = {'index.html', 'app.js', 'styles.css', 'spotify-lyrics-stage.js',
                'public-api.js', 'audio/demo-tone.wav', 'source/folia-source.zip',
                'audio/local-audition/nai-nai-ina.ogg', 'lyrics-stage/licenses/folia-AGPL-3.0.txt',
                'audio/test-voice-human-01.wav', 'audio/test-voice-human-02.wav', 'audio/test-voice-human-03.mp3', 'audio/samples.json',
                'moon.js', 'moon-renderer.js', 'help.html', 'favicon.ico'}
STATIC_DIRS = {'assets', 'moon', 'lyrics-stage', 'help'}
STATIC_EXTENSIONS = {'.html', '.css', '.js', '.mjs', '.json', '.png', '.jpg', '.jpeg',
                     '.webp', '.gif', '.svg', '.ico', '.avif', '.woff', '.woff2', '.ttf',
                     '.otf', '.wav', '.mp3', '.ogg', '.m4a', '.mp4', '.webm', '.glb', '.gltf', '.bin'}
BLOCKED_PARTS = {'config', 'config.json', 'source', 'docs', 'server.py', 'node_modules', '__pycache__'}


class APIError(Exception):
    def __init__(self, status, message, code='invalid_request'):
        super().__init__(message)
        self.status, self.message, self.code = status, message, code


def text_value(value, name='text', limit=MAX_TEXT, required=True):
    if not isinstance(value, str) or len(value) > limit or (required and not value.strip()):
        raise APIError(400, f'{name} must be a {"nonempty " if required else ""}string up to {limit} characters')
    try:
        value.encode('utf-8')
    except UnicodeError:
        raise APIError(400, f'{name} must contain valid Unicode') from None
    return value.strip()


def request_id(body):
    value = body.get('request_id', str(uuid.uuid4()))
    if not isinstance(value, str) or not re.fullmatch(r'[A-Za-z0-9_.:-]{1,128}', value):
        raise APIError(400, 'request_id must be 1..128 ASCII letters, digits, _, ., :, or -')
    return value


def audio_format(data, expected=None):
    """Validate container signatures, not codecs or speech content."""
    if not data or len(data) > MAX_AUDIO:
        raise APIError(400, 'Audio must contain 1..8388608 bytes')
    found = None
    if len(data) >= 44 and data[:4] == b'RIFF' and data[8:12] == b'WAVE':
        try:
            with wave.open(io.BytesIO(data), 'rb') as wav:
                size = wav.getnframes() * wav.getnchannels() * wav.getsampwidth()
                if not (0 < size <= MAX_AUDIO and 1 <= wav.getnchannels() <= 8 and 8000 <= wav.getframerate() <= 192000):
                    raise ValueError('Unsupported WAV geometry')
                if len(wav.readframes(wav.getnframes())) != size:
                    raise ValueError('Truncated WAV')
            found = 'wav'
        except (wave.Error, EOFError, ValueError):
            raise APIError(400, 'Invalid or unsupported PCM WAV container')
    elif len(data) >= 10 and data[:3] == b'ID3' and data[3] in (2, 3, 4) and all(x < 128 for x in data[6:10]):
        tag_size = sum(data[6 + i] << (7 * (3 - i)) for i in range(4))
        if 10 + tag_size < len(data):
            found = 'mp3'
    elif len(data) >= 4 and data[0] == 255 and data[1] & 0xE0 == 0xE0 and data[1] & 6 and data[1] & 24 != 8 and data[2] >> 4 not in (0, 15) and data[2] & 12 != 12:
        found = 'mp3'
    elif len(data) >= 28 and data[:5] == b'OggS\x00':
        segments = data[26]
        if segments and len(data) >= 27 + segments + sum(data[27:27 + segments]):
            found = 'ogg'
    elif len(data) >= 24 and data[4:8] == b'ftyp':
        box_size = int.from_bytes(data[:4], 'big')
        if 16 <= box_size <= len(data) and any(brand in data[8:box_size] for brand in (b'M4A ', b'isom', b'mp41', b'mp42')):
            found = 'm4a'
    if found is None or expected is not None and found != expected:
        raise APIError(400, 'Audio signature does not match wav, mp3, ogg, or m4a format')
    return found


def local_endpoint(value, name):
    if not value:
        return ''
    if any(ch.isspace() or ord(ch) < 32 for ch in value) or '\\' in value:
        raise ValueError(f'{name} must be a trusted loopback URL')
    parsed = urllib.parse.urlsplit(value)
    if (parsed.scheme != 'http' or parsed.hostname not in ('127.0.0.1', 'localhost', '::1')
            or parsed.username is not None or parsed.password is not None or parsed.fragment):
        raise ValueError(f'{name} must be a trusted loopback http URL without credentials or fragment')
    try:
        if parsed.port == 0:
            raise ValueError
    except ValueError:
        raise ValueError(f'{name} has an invalid port') from None
    # Pin localhost to IPv4 loopback: do not depend on DNS or proxy configuration.
    if parsed.hostname == 'localhost':
        value = urllib.parse.urlunsplit(parsed._replace(netloc='127.0.0.1' + (f':{parsed.port}' if parsed.port else '')))
    return value


@dataclasses.dataclass
class Config:
    tts_provider: str = 'none'
    tts_url: str = ''
    chat_url: str = ''
    fish_api_key: str = dataclasses.field(default='', repr=False)
    fish_reference_id: str = dataclasses.field(default='', repr=False)
    chat_voice: bool = False
    pi: object | None = dataclasses.field(default=None, repr=False)

    pi_host: object | None = dataclasses.field(default=None, repr=False)
    gateway: Gateway | None = dataclasses.field(default=None, repr=False)
    binding: str = ''

    def mode(self):
        return self.gateway.kind if self.gateway else 'pi' if self.pi else 'http' if self.chat_url else 'none'

    def probe(self):
        if self.gateway:
            return self.gateway.probe()
        return self.pi.probe() if self.pi else port_probe(self.chat_url)

    def __post_init__(self):
        if self.tts_provider not in ('none', 'local', 'fish'):
            raise ValueError('MIDORI_TTS_PROVIDER must be none, local, or fish')
        self.tts_url = local_endpoint(self.tts_url, 'MIDORI_TTS_URL')
        self.chat_url = local_endpoint(self.chat_url, 'MIDORI_CHAT_URL')
        if self.pi and self.chat_url:
            raise ValueError('Select either Pi or MIDORI_CHAT_URL')

    @classmethod
    def from_env(cls):
        return cls(tts_provider=os.environ.get('MIDORI_TTS_PROVIDER', 'none'),
                   tts_url=os.environ.get('MIDORI_TTS_URL', ''),
                   chat_url=os.environ.get('MIDORI_CHAT_URL', ''),
                   chat_voice=os.environ.get('MIDORI_CHAT_VOICE') == '1',
                   fish_api_key=os.environ.get('FISH_API_KEY', ''),
                   fish_reference_id=os.environ.get('FISH_REFERENCE_ID', ''))

    def has_chat(self):
        return self.mode() != 'none'

    def ui_voice_enabled(self):
        return self.chat_voice and self.has_chat() and self.tts_ready()

    def tts_ready(self):
        return (self.tts_provider == 'local' and bool(self.tts_url)
                or self.tts_provider == 'fish' and bool(self.fish_api_key and self.fish_reference_id))


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        fp.close()
        raise APIError(502, 'Provider redirects are refused', 'provider_redirect')


def provider_post(url, body, headers=None, limit=MAX_AUDIO, *, expected_types=()):
    """Only allow validated loopback targets or provider-owned fixed HTTPS endpoints."""
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method='POST',
                                 headers={'Content-Type': 'application/json', **(headers or {})})
    started = time.monotonic()
    try:
        with opener.open(req, timeout=PROVIDER_TIMEOUT) as response:
            if expected_types and (response.status != 200 or response.headers.get_content_type() not in expected_types):
                raise APIError(502, 'Unexpected voice protocol', 'voice_response')
            output = bytearray()
            while len(output) <= limit:
                if time.monotonic() - started > PROVIDER_DEADLINE:
                    raise APIError(504, 'Provider deadline exceeded', 'provider_timeout')
                chunk = response.read1(min(65536, limit + 1 - len(output)))
                if not chunk:
                    if response.length:
                        raise APIError(502, 'Incomplete provider response', 'provider_response')
                    return bytes(output)
                output.extend(chunk)
            raise APIError(502, 'Provider response exceeds size limit', 'provider_response')
    except APIError:
        raise
    except urllib.error.HTTPError as exc:
        exc.close()
        if expected_types:
            code = {401: 'voice_auth', 402: 'voice_credit', 403: 'voice_auth', 429: 'voice_limit'}.get(exc.code, 'voice_response')
            raise APIError(502, 'Online speech request failed', code) from None
        raise APIError(502, 'Configured provider request failed; no automatic retry or fallback', 'provider_failure') from None
    except TimeoutError:
        raise APIError(504, 'Provider timed out; no automatic retry', 'provider_timeout') from None
    except (http.client.HTTPException, OSError, ValueError):
        # Never reflect provider error bodies, URLs, keys, or HTTP headers.
        raise APIError(502, 'Configured provider request failed; no automatic retry or fallback', 'provider_failure') from None


VOICE_SAMPLE = '你好，我是奶绿。现在可以听到我的声音吗？'
DEVICE_VOICE = sys.platform == 'darwin' and os.access('/usr/bin/say', os.X_OK)


def speech_text(text):
    # Keep the screen transcript intact. Avoid reading code, links and speech commands.
    text = re.sub(r'```[\s\S]*?(?:```|$)', ' ', text)
    text = re.sub(r'!?\[([^\]\n]*)\]\(https?://[^\s)]*\)', r'\1', text)
    text = re.sub(r'https?://[^\s，。！？、）]+', ' ', text)
    return re.sub(r'[\s`*#]+', ' ', text.replace('[[', ' ').replace(']]', ' ')).strip()


def device_speech(text):
    # Fixed local executable and stdin only. Never interpolate a shell command.
    try:
        with tempfile.TemporaryDirectory(prefix='midori-speech-') as tmp:
            output = Path(tmp) / 'voice.wav'
            subprocess.run(['/usr/bin/say', '-v', 'Tingting', '-o', str(output),
                            '--file-format=WAVE', '--data-format=LEI16@22050'],
                           input=text.encode(), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                           check=True, timeout=PROVIDER_DEADLINE)
            with output.open('rb') as audio:
                return audio.read(MAX_AUDIO + 1)
    except (OSError, subprocess.SubprocessError):
        raise APIError(502, 'Check the installed local system voice', 'voice_device') from None


def voice_post(url, payload, headers, limit):
    mime = ('text/event-stream',) if 'X-DashScope-SSE' in headers else (
        'audio/pcm', 'audio/x-pcm', 'application/octet-stream')
    return provider_post(url, payload, headers, limit, expected_types=mime)


def port_probe(url):
    """A TCP handshake only. Never call chat, TTS or a cloud endpoint here."""
    if not url:
        return None
    target = urllib.parse.urlsplit(url)
    try:
        with socket.create_connection((target.hostname, target.port or 80), timeout=0.45):
            return {'state': 'reachable'}
    except OSError:
        return {'state': 'offline'}


def bad_reply():
    return APIError(502, 'Invalid or incomplete public reply', 'provider_response')


# Do not emit a partial tag before we know whether it opens a private block.
_PRIVATE = re.compile(r'<\s*/?\s*(?:think(?:ing)?|analysis|reasoning|tool(?:_?(?:call|result|response))?|'
                      r'function(?:_?call)?|system|assistant|scratchpad|redacted_thinking)(?:\s|/?>|$)|<\|', re.I)


class PublicReply:
    """Only explicit public text is accepted. Never stream arbitrary provider events."""
    def __init__(self, emit):
        self.emit = emit
        self.pieces = []
        self.length = 0
        self.pending = ''

    def delta(self, content):
        if not isinstance(content, str) or self.length + len(content) > MAX_TEXT:
            raise bad_reply()
        content.encode('utf-8')
        self.length += len(content)
        self.pieces.append(content)
        chunk = self.pending + content
        if _PRIVATE.search(chunk):
            raise bad_reply()
        start = chunk.rfind('<')
        hold = start >= 0 and '>' not in chunk[start:]
        self.pending = chunk[start:] if hold else ''
        public = chunk[:start] if hold else chunk
        if public:
            self.emit(public)

    def complete(self, text):
        if not isinstance(text, str) or _PRIVATE.search(text):
            raise bad_reply()
        final = text_value(text)
        if self.pieces and ''.join(self.pieces).strip() != final:
            raise bad_reply()
        return final


def sse_frames(response, cancel, deadline):
    """Bound complete frames, UTF-8 bytes and time. EOF is never a completion."""
    left, event, data = 2_000_000, '', []
    while not cancel.is_set():
        if time.monotonic() >= deadline:
            raise APIError(504, 'Chat deadline exceeded', 'provider_timeout')
        line = response.readline(min(256001, left + 1))
        left -= len(line)
        if left < 0 or not line.endswith(b'\n') or len(line) > 256000:
            raise bad_reply()
        line = line.decode('utf-8').rstrip('\r\n')
        if line:
            name, _, value = line.partition(':')
            if name == 'event':
                event = value.strip()
            elif name == 'data':
                data.append(value.lstrip(' '))
            continue
        if event == 'error':
            raise APIError(502, 'Local adapter reported an error', 'provider_failure')
        if data:
            yield event, '\n'.join(data)
        event, data = '', []
    raise APIError(409, 'Cancelled', 'cancelled')


def read_chat_sse(response, reply, cancel, deadline):
    for event, data in sse_frames(response, cancel, deadline):
        if event in ('assistant.delta', 'assistant.completed'):
            payload = json.loads(data)
            if not isinstance(payload, dict):
                raise bad_reply()
            if event == 'assistant.completed':
                return payload.get('content'), payload.get('session_id')
            reply.delta(payload.get('content'))
    raise bad_reply()


def gateway_failure(payload):
    """Classify the gateway's *upstream* failure without reflecting diagnostic text."""
    error = payload.get('error')
    fields = [error] if isinstance(error, str) else []
    if isinstance(error, dict):
        fields.extend(error.get(k) for k in ('code', 'type', 'message', 'status'))
    extra = payload.get('hermes')
    if isinstance(extra, dict):
        fields.extend(extra.get(k) for k in ('error_code', 'error'))
    detail = ' '.join(str(value)[:4096] for value in fields if isinstance(value, (str, int)))
    if re.search(r'\b(?:401|unauthorized|authentication_?error|token_(?:expired|revoked|invalidated)|'
                 r'invalid_(?:grant|token|api_key))\b', detail, re.I):
        code = 'codex_auth' if re.search(r'\bcodex\b', detail, re.I) else 'model_auth'
        return APIError(502, 'Model provider rejected authentication', code)
    return APIError(502, 'Agent could not complete the model request', 'model_failure')


def public_choice(payload, streaming):
    if not isinstance(payload, dict):
        raise bad_reply()
    if payload.get('error'):
        raise gateway_failure(payload)
    choices = payload.get('choices')
    if streaming and choices == [] and 'usage' in payload:
        return '', False
    if not isinstance(choices, list) or len(choices) != 1 or not isinstance(choices[0], dict):
        raise bad_reply()
    choice = choices[0]
    part = choice.get('delta' if streaming else 'message')
    if (choice.get('index', 0) != 0 or not isinstance(part, dict) or part.get('role', 'assistant' if streaming else '') != 'assistant'
            or part.get('tool_calls') or part.get('function_call') or part.get('refusal')):
        raise bad_reply()
    finish = choice.get('finish_reason')
    if finish == 'error':
        raise gateway_failure(payload)
    if finish != 'stop' and not (streaming and finish is None):
        raise bad_reply()
    text = part.get('content')
    if text is not None and not isinstance(text, str):
        raise bad_reply()
    return text or '', finish == 'stop'


def read_gateway_sse(response, reply, cancel, deadline, *, hermes=False):
    # Hermes may put an entire provider diagnostic in a single fallback delta
    # immediately before finish_reason=error. Hold just that first fragment until
    # another content fragment arrives, or a successful stream is confirmed.
    first = None
    stopped = False
    for event, data in sse_frames(response, cancel, deadline):
        if 'approval' in event:
            raise APIError(409, 'Review the request in your Agent', 'agent_approval')
        if event not in ('', 'message'):
            continue  # Never expose tool progress, reasoning or gateway metadata.
        if data == '[DONE]':
            if not stopped:
                raise bad_reply()
            if first is not None:
                reply.delta(first)
            return ''.join(reply.pieces)
        text, stop = public_choice(json.loads(data), True)
        if stopped and (text or stop):
            raise bad_reply()
        if text:
            if hermes and first is None and not reply.pieces:
                if len(text) > MAX_TEXT:
                    raise bad_reply()
                first = text
            else:
                if first is not None:
                    reply.delta(first)
                    first = None
                reply.delta(text)
        stopped |= stop
    raise bad_reply()


def chat_http(url, body, reply, cancel, deadline, interrupt, gateway=None):
    target = urllib.parse.urlsplit(url)
    conn = http.client.HTTPConnection(target.hostname, target.port or 80, timeout=90 if gateway else PROVIDER_TIMEOUT)
    try:
        conn.connect()
        # A connection-close response detaches conn.sock, so keep the actual socket.
        interrupt.append(conn.sock)
        if cancel.is_set():
            raise APIError(409, 'Cancelled', 'cancelled')
        payload, headers = gateway.request(body) if gateway else (body, {})
        headers.update({'Content-Type': 'application/json',
                        'Accept': 'text/event-stream' if gateway else 'application/json, text/event-stream'})
        conn.request('POST', urllib.parse.urlunsplit(('', '', target.path or '/', target.query, '')),
                     json.dumps(payload).encode(), headers)
        with conn.getresponse() as response:
            if 300 <= response.status < 400:
                raise APIError(502, 'Provider redirects are refused', 'provider_redirect')
            if gateway and response.status in (401, 403):
                raise APIError(502, 'Check gateway authentication', 'agent_auth')
            if response.status == 429:
                raise APIError(429, 'Adapter busy', 'busy')
            if not 200 <= response.status < 300:
                if gateway and response.headers.get_content_type() == 'application/json':
                    try:
                        failure = json.loads(response.read(65537))
                    except (ValueError, RecursionError):
                        failure = None
                    if isinstance(failure, dict) and failure.get('error'):
                        raise gateway_failure(failure)
                raise APIError(502, 'Local adapter failed', 'provider_failure')
            if response.headers.get_content_type() == 'text/event-stream':
                if gateway:
                    return read_gateway_sse(response, reply, cancel, deadline, hermes=gateway.kind == 'hermes'), body['session_id']
                text, sid = read_chat_sse(response, reply, cancel, deadline)
                return text, body['session_id'] if sid is None else sid
            raw = response.read(256001)
            if len(raw) > 256000 or response.length:
                raise bad_reply()
            payload = json.loads(raw)
            if not isinstance(payload, dict):
                raise bad_reply()
            if gateway:
                return public_choice(payload, False)[0], body['session_id']
            return payload.get('text'), payload.get('session_id', body['session_id'])
    except TimeoutError:
        raise APIError(504, 'Chat adapter timed out', 'provider_timeout') from None
    except (OSError, http.client.HTTPException):
        raise APIError(502, 'Local chat connection failed', 'provider_failure') from None
    finally:
        conn.close()


def load_token(root):
    if 'MIDORI_API_TOKEN' in os.environ:
        token = os.environ['MIDORI_API_TOKEN']
        if not re.fullmatch(r'[A-Za-z0-9_-]{32,128}', token):
            raise ValueError('MIDORI_API_TOKEN must be 32..128 ASCII letters, digits, _ or -')
        return token  # Explicit environment token is never copied to disk.
    folder = root / '.local'
    if folder.is_symlink():
        raise ValueError('.local must not be a symlink')
    folder.mkdir(mode=0o700, exist_ok=True)
    token_path = folder / 'api-token'
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, 'O_NOFOLLOW', 0)
    token = secrets.token_urlsafe(32)
    try:
        fd = os.open(token_path, flags, 0o600)
    except FileExistsError:
        if token_path.is_symlink():
            raise ValueError('api-token must not be a symlink')
        fd = os.open(token_path, os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | getattr(os, 'O_NONBLOCK', 0))
        with os.fdopen(fd, 'r') as stream:
            info = os.fstat(stream.fileno())
            if not stat.S_ISREG(info.st_mode) or info.st_size > 256:
                raise ValueError('Invalid token file')
            token = stream.read().strip()
        if not re.fullmatch(r'[A-Za-z0-9_-]{32,128}', token):
            raise ValueError('Invalid token file; remove it explicitly to generate a new token')
    else:
        with os.fdopen(fd, 'w') as stream:
            stream.write(token + '\n')
    return token


def idle_lyrics():
    return {'ok': True, 'connection': 'disabled', 'track': None,
            'playback': {'isPlaying': False, 'state': 'idle', 'positionMs': 0, 'sampledAtMs': 0},
            'lyrics': {'status': 'idle', 'source': 'public', 'lines': []}}


def normalized_lyrics(body):
    if body.get('track') is None:
        return idle_lyrics()
    track, playback, lyrics = (body.get(k) for k in ('track', 'playback', 'lyrics'))
    if not all(isinstance(x, dict) for x in (track, playback, lyrics)):
        raise APIError(400, 'track, playback, and lyrics must be objects')

    def number(obj, key, maximum):
        value = obj.get(key, 0)
        if isinstance(value, bool) or not isinstance(value, (int, float)) or isinstance(value, float) and not math.isfinite(value):
            raise APIError(400, f'{key} must be a finite number')
        return int(max(0, min(value, maximum)))

    normalized = {key: text_value(track.get(key, ''), key, 500, False) for key in ('id', 'title', 'artist', 'album')}
    normalized['durationMs'] = number(track, 'durationMs', 86400000)
    cover = text_value(track.get('artworkUrl', track.get('coverUrl', '')), 'artworkUrl', 2048, False)
    if cover:
        try:
            parsed = urllib.parse.urlsplit(cover)
            parsed.port  # Validate even though the runtime never fetches artwork.
            local = (cover.startswith('/assets/') and not parsed.query and not parsed.fragment
                     and '%' not in cover and '\\' not in cover
                     and all(part not in ('.', '..') for part in parsed.path.split('/')))
            remote = (parsed.scheme == 'https' and bool(parsed.hostname)
                      and parsed.username is None and parsed.password is None and '\\' not in cover)
            if not (local or remote) or any(ord(char) < 33 for char in cover):
                raise ValueError('Invalid artwork URL')
        except ValueError:
            raise APIError(400, 'artworkUrl must be HTTPS without credentials or a local /assets/ path') from None
    normalized.update(artworkUrl=cover, type='track')
    if not isinstance(playback.get('isPlaying', False), bool):
        raise APIError(400, 'isPlaying must be boolean')
    playing = playback.get('isPlaying', False)
    lines = lyrics.get('lines', [])
    if not isinstance(lines, list) or len(lines) > 2000 or any(not isinstance(line, dict) for line in lines):
        raise APIError(400, 'lyrics.lines must be a list of at most 2000 objects')

    def normalize_line(line):
        start = number(line, 'timeMs', 86400000)
        result = {'timeMs': start, 'text': text_value(line.get('text', ''), 'line text', 1000, False)}
        if 'endMs' in line:
            result['endMs'] = number(line, 'endMs', 86400000)
            if result['endMs'] <= start:
                raise APIError(400, 'Lyric endMs must follow timeMs')
        words = line.get('words', [])
        if not isinstance(words, list) or len(words) > 1000:
            raise APIError(400, 'Lyric words must be a list of at most 1000 objects')
        if words:
            result['words'] = []
            previous = start
            for word in words:
                if not isinstance(word, dict) or 'timeMs' not in word or 'endMs' not in word:
                    raise APIError(400, 'Each lyric word needs timeMs and endMs')
                begin, end = number(word, 'timeMs', 86400000), number(word, 'endMs', 86400000)
                if begin < previous or end <= begin or end > result.get('endMs', 86400000):
                    raise APIError(400, 'Lyric word times must be ordered within the line')
                # Preserve spaces between words, including separate space tokens.
                value = word.get('text')
                if not isinstance(value, str) or not 1 <= len(value) <= 1000:
                    raise APIError(400, 'Lyric word text must contain 1..1000 characters')
                result['words'].append({'text': value, 'timeMs': begin, 'endMs': end})
                previous = end
            if ''.join(word['text'] for word in result['words']).strip() != result['text']:
                raise APIError(400, 'Joined words must match the lyric line')
        return result

    lines = [normalize_line(line) for line in lines]
    if sum(len(line.get('words', ())) for line in lines) > 20000:
        raise APIError(400, 'Total lyrics words exceeds 20000')
    if sum(len(line['text']) for line in lines) > 200000:
        raise APIError(400, 'Total lyrics text exceeds 200000 characters')
    lines.sort(key=lambda line: line['timeMs'])
    return {'ok': True, 'connection': 'connected', 'track': normalized,
            'playback': {'isPlaying': playing, 'state': 'playing' if playing else 'paused',
                         'positionMs': number(playback, 'positionMs', normalized['durationMs'] or 86400000),
                         'sampledAtMs': number(playback, 'sampledAtMs', 100000000000000)},
            'lyrics': {'status': 'ready' if lines else 'empty', 'source': 'public', 'lines': lines}}


class Runtime:
    def __init__(self, root, config):
        self.root, self.config = Path(root).resolve(), config
        self.token = load_token(self.root)
        self.fixed_chat = config.has_chat()
        self.memory = ConnectionMemory(self.root)
        self.preference_lock = threading.RLock()
        self.saved_voice = self.pending_agent = self.startup_agent = None
        self.startup_binding = None
        self.linking = threading.Lock()
        self.cv = threading.Condition(threading.RLock())
        self.epoch, self.sequence, self.stop_generation = secrets.token_hex(8), 0, 0
        self.events = collections.deque(maxlen=HISTORY_LIMIT)
        self.media = collections.OrderedDict()
        self.voices = collections.OrderedDict()
        self.vox = Vox.configured()
        self.vox_streams = {}  # Only active, same-origin PCM jobs keyed by request ID.
        self.idempotency = collections.OrderedDict()
        self.chats = collections.OrderedDict()
        self.lyrics = idle_lyrics()
        self.lyrics_revision = 0
        self.lyrics_received_ms = 0
        self.spotify = SpotifyDesktop()
        self.providers = threading.BoundedSemaphore(8)
        self.streams = threading.BoundedSemaphore(16)
        self.subscribers = 0
        self.closed = False

    def agent_choice(self):
        cfg = self.config
        if cfg.binding and cfg.binding == self.startup_binding:
            return {'kind': 'launcher'}
        choice = {'kind': cfg.mode()}
        if cfg.gateway:
            choice.update(url=cfg.gateway.url, model=cfg.gateway.model,
                          key=cfg.gateway.auth.get('Authorization', '').removeprefix('Bearer '))
        elif cfg.chat_url:
            choice['url'] = cfg.chat_url
        elif cfg.pi:
            choice['model'] = getattr(cfg.pi, 'model', '')
        return choice

    def music_choice(self):
        info = self.spotify.summary()
        return {k: info[k] for k in ('enabled', 'lyrics_online', 'cover_online')}

    def voice_choice(self, value):
        if not isinstance(value, dict) or type(value.get('enabled')) is not bool:
            raise APIError(400, 'Select a voice in this page')
        source, ref = value.get('source'), value.get('ref', '')
        choice = {'source': source, 'enabled': value['enabled']}
        if source == 'system' or (source == 'voxcpm2' and self.vox):
            return choice
        if source == 'startup' and self.config.tts_ready():
            return {**choice, 'provider': self.config.tts_provider}
        with self.cv:
            option = self.voices.get(ref) if isinstance(ref, str) else None
        if source == 'local' and isinstance(option, str):
            return {**choice, 'url': option}
        if isinstance(option, CloudVoice) and option.provider == source:
            return {**choice, **dataclasses.asdict(option)}
        raise APIError(409, 'Choose a voice service again', 'voice_expired')

    def set_preferences(self, body):
        if self.memory.disabled:
            raise APIError(403, 'Connection memory disabled', 'forbidden')
        action = body.get('action')
        with self.preference_lock:
            if action == 'read':
                return {'ok': True, 'voice': self.saved_voice, 'memory': self.memory.summary()}
            if body.get('epoch') != self.epoch:
                raise APIError(409, 'Refresh connection status', 'voice_expired')
            if action == 'forget':
                self.memory.save(enable=False)
                if not self.memory.data:
                    self.saved_voice = None
                    self.pending_agent = None
            elif action in ('enable', 'voice'):
                if action == 'voice' and not self.memory.data:
                    raise APIError(409, 'Connection memory is off')
                voice = self.voice_choice(body.get('voice'))
                changes = {'voice': voice}
                if action == 'enable':
                    changes['music'] = self.music_choice()
                    if not self.fixed_chat and not self.pending_agent:
                        changes['agent'] = self.agent_choice()
                self.memory.save(enable=True, **changes)
                if 'storage' not in self.memory.issues:
                    self.saved_voice = {k: body['voice'][k] for k in ('source', 'enabled')}
                    if voice['source'] in ('fish', 'qwen', 'local'):
                        self.saved_voice['ref'] = body['voice']['ref']
            elif action == 'retry':
                if self.pending_agent:
                    self.try_saved_agent(self.pending_agent)
            else:
                raise APIError(400, 'Invalid connection preference')
            result = self.memory.summary()
        if action != 'voice':
            self.publish('connection', {'memory': result['enabled']})
        return {'ok': True, 'memory': result}

    def restore_voice(self):
        if 'voice' not in self.memory.data:
            return
        # A missing credential must never activate a different (possibly paid) provider.
        self.saved_voice = {'source': 'system', 'enabled': False}
        voice = self.memory.read('voice')
        if voice is None:
            return
        source = voice.get('source')
        try:
            if type(voice.get('enabled')) is not bool:
                raise ValueError()
            saved = {'source': source, 'enabled': voice['enabled']}
            if source in ('local', 'fish', 'qwen'):
                if source == 'local':
                    # A local service may come up after Avatar. Validate the URL now;
                    # the first user-initiated request will use the usual timeout.
                    option = endpoint(voice.get('url'))
                else:
                    option = CloudVoice(source, voice.get('model'), voice.get('voice_id'),
                                        voice.get('workspace'), voice.get('key'))
                saved['ref'] = secrets.token_hex(24)
                self.voices[saved['ref']] = option
            elif source == 'startup':
                if not self.config.tts_ready() or voice.get('provider') != self.config.tts_provider:
                    raise ValueError()
            elif source != 'system' and not (source == 'voxcpm2' and self.vox):
                raise ValueError()
            self.saved_voice = saved
        except (ValueError, LinkError, CloudError):
            self.memory.problem('voice', 'unavailable')

    def restore_connections(self, startup_agent=None):
        self.startup_agent = startup_agent
        self.restore_voice()
        music = self.memory.read('music') or {}
        if music.get('enabled') is True:
            self.spotify.restore(music.get('lyrics_online') is True, music.get('cover_online') is True)
        if self.fixed_chat:
            return
        choice = self.memory.read('agent')
        if choice is None and 'agent' not in self.memory.data and startup_agent:
            choice = {'kind': 'launcher'}
        if not choice or choice.get('kind') == 'none':
            return
        self.pending_agent = choice
        self.try_saved_agent(choice)
        if self.pending_agent and self.memory.issues.get('agent') == 'offline':
            threading.Thread(target=self.retry_saved_agent, args=(choice,), daemon=True).start()

    def retry_saved_agent(self, choice):
        # Only retry a read-only handshake. No chat, clicks or TTS requests.
        delay = 2
        while True:
            with self.cv:
                if self.cv.wait_for(lambda: self.closed or self.pending_agent is not choice, delay):
                    return
            if self.memory.issues.get('agent') != 'offline':
                return
            self.try_saved_agent(choice)
            delay = min(delay * 2, 60)

    def try_saved_agent(self, choice):
        if self.closed or self.pending_agent is not choice:
            return
        try:
            if choice.get('kind') == 'launcher':
                if not self.startup_agent:
                    raise ValueError()
                body = self.startup_agent()
            else:
                body = {k: choice[k] for k in ('kind', 'url', 'key', 'model') if k in choice}
            self.connect(body, restoring=choice)
        except (APIError, LinkError, ValueError, OSError) as exc:
            reason = exc.code if isinstance(exc, APIError) else str(exc)
            if self.pending_agent is choice and reason != 'busy':
                self.memory.problem('agent', 'offline' if reason in ('agent_offline', 'model_offline')
                                    else 'check')

    def connect(self, body, *, restoring=None):
        """Validate the candidate while keeping the current connection available."""
        if not self.linking.acquire(blocking=False):
            raise APIError(409, 'Another connection is pending', 'busy')
        pi = None
        try:
            cfg = self.config
            kind = body.get('kind')
            if restoring is not None and self.pending_agent is not restoring:
                raise APIError(409, 'Connection changed', 'connection_locked')
            # A new pairing must not overwrite a connection. Replacing one requires
            # the exact binding shown when the user opened the switcher.
            expected = body.get('binding') if kind == 'none' else body.get('replace', '')
            if self.fixed_chat or expected != cfg.binding:
                raise APIError(409, 'Check the current connection before changing it', 'connection_locked')
            with self.cv:
                if any(not record['done'] for record in self.chats.values()):
                    raise APIError(409, 'Wait for the current chat to finish', 'busy')
            url, gateway = '', None
            if kind in ('hermes', 'compatible'):
                gateway = Gateway(kind, body.get('url'), body.get('model', ''), body.get('key', ''))
                gateway.check()
                url = gateway.url
            elif kind == 'http':
                url = endpoint(body.get('url'))
                if port_probe(url)['state'] != 'reachable':
                    raise LinkError('agent_offline')
            elif kind == 'pi':
                try:
                    if restoring and restoring.get('model'):
                        pi = PiAgent(restoring['model'], host=cfg.pi_host)
                    else:
                        pi = PiAgent(host=cfg.pi_host)
                    pi.wait_ready()
                except (ValueError, PiError, OSError):
                    raise LinkError('pi_unavailable') from None
                state = pi.probe()['model']
                if state != 'ready' and not (pi.host and state in ('offline', 'loading')):
                    raise LinkError('model_mismatch' if state in ('mismatch', 'wrong_service') else 'model_offline')
            elif kind != 'none' or not cfg.binding:
                raise LinkError('agent_protocol')
            with self.cv:
                if self.closed or any(not record['done'] for record in self.chats.values()):
                    raise APIError(409, 'Wait for the current chat to finish', 'busy')
                if restoring is not None and self.pending_agent is not restoring:
                    raise APIError(409, 'Connection changed', 'connection_locked')
                self.config = dataclasses.replace(cfg, pi=pi, chat_url=url, gateway=gateway,
                                                  chat_voice=False, binding=secrets.token_hex(12) if kind != 'none' else '')
                pi = None
                self.pending_agent = None
                self.startup_binding = self.config.binding if restoring and restoring.get('kind') == 'launcher' else None
            with self.preference_lock:
                self.memory.problem('agent', None)
                if restoring is None and self.memory.data:
                    self.memory.save(agent=self.agent_choice())
            self.publish('connection', {'mode': kind})
            if cfg.pi:
                cfg.pi.close()
        except LinkError as exc:
            raise APIError(422, 'Check the local Agent connection', str(exc)) from None
        finally:
            if pi:
                pi.close()
            self.linking.release()

    def cursor(self, sequence=None):
        return f'{self.epoch}:{self.sequence if sequence is None else sequence}'

    def prune(self):
        now = time.monotonic()
        while self.events and now - self.events[0][3] > HISTORY_TTL:
            self.events.popleft()
        while self.media and (sum(len(item[0]) for item in self.media.values()) > MEDIA_BYTES or now - next(iter(self.media.values()))[2] > MEDIA_TTL or len(self.media) > MEDIA_LIMIT):
            self.media.popitem(last=False)
        for key, value in list(self.idempotency.items()):
            if value['done'] and now - value['time'] > IDEMPOTENCY_TTL:
                del self.idempotency[key]
        for key, value in list(self.chats.items()):
            if value['done'] and now - value['time'] > IDEMPOTENCY_TTL:
                del self.chats[key]

    def publish(self, kind, data):
        with self.cv:
            self.prune()
            self.sequence += 1
            data = {**data, 'event_id': self.cursor()}
            self.events.append((self.sequence, kind, data, time.monotonic()))
            self.cv.notify_all()
            return data

    def once(self, endpoint, body, action):
        rid = request_id(body)
        digest = hashlib.sha256(json.dumps(body, sort_keys=True, separators=(',', ':'), ensure_ascii=True).encode()).hexdigest()
        with self.cv:
            self.prune()
            previous = self.idempotency.get(rid)
            if previous:
                if previous['digest'] != digest or previous['endpoint'] != endpoint:
                    raise APIError(409, 'request_id was already used with a different request', 'idempotency_conflict')
                if not previous['done']:
                    raise APIError(409, 'request_id is still in progress; do not submit a new ID', 'in_progress')
                if previous.get('error'):
                    error = previous['error']
                    raise APIError(error.status, error.message, error.code)
                return previous['result']
            while len(self.idempotency) >= IDEMPOTENCY_LIMIT:
                completed = next((key for key, value in self.idempotency.items() if value['done']), None)
                if completed is None:
                    raise APIError(429, 'Too many pending requests')
                del self.idempotency[completed]
            record = {'digest': digest, 'endpoint': endpoint, 'done': False, 'time': time.monotonic()}
            self.idempotency[rid] = record
        try:
            result = {**action(), 'request_id': rid}
            with self.cv:
                record.update(done=True, result=result)
            return result
        except APIError as exc:
            with self.cv:
                # Never retain request bodies/handlers via exception tracebacks,
                # or grow a shared traceback every time a failure is replayed.
                record.update(done=True, error=APIError(exc.status, exc.message, exc.code))
            raise
        except Exception:
            with self.cv:
                record.update(done=True, error=APIError(500, 'Internal runtime error', 'internal_error'))
            raise

    def voice_option(self, body):
        """Validate a UI choice without sending text or contacting an online provider."""
        if not isinstance(body, dict):
            raise APIError(400, 'Invalid voice option')
        kind = body.get('provider')
        if kind == 'local':
            try:
                url = endpoint(body.get('url'))
            except LinkError:
                raise APIError(400, 'Use a loopback voice endpoint', 'voice_address') from None
            if port_probe(url)['state'] != 'reachable':
                raise APIError(422, 'Local speech service unavailable', 'voice_offline')
            return url
        if kind not in ('fish', 'qwen') or body.get('consent') is not True:
            raise APIError(400, 'Confirm the online voice service first', 'voice_consent')
        try:
            return CloudVoice(kind, body.get('model'), body.get('voice_id'), body.get('workspace', ''), body.get('key'))
        except CloudError as exc:
            raise APIError(400, 'Invalid voice settings', exc.code) from None

    def configure_voice(self, body):
        option = self.voice_option(body)
        with self.cv:
            # Only opaque, tab-scoped handles go back to the page. No key readback.
            ref = secrets.token_hex(24)
            self.voices[ref] = option
            while len(self.voices) > 32:
                self.voices.popitem(last=False)
        return {'ok': True, 'ref': ref}

    def selected_voice(self, body, *, preview=False):
        ref = text_value(body.get('ref', ''), 'ref', 64, False)
        if preview and 'settings' in body:
            option = self.voice_option(body['settings'])
        elif ref == 'voxcpm2' and self.vox:
            option = 'voxcpm2'
        elif ref == 'system' and DEVICE_VOICE:
            option = 'system'
        elif ref == 'startup' and self.config.tts_ready():
            option = 'startup'
        else:
            with self.cv:
                option = self.voices.get(ref)
                if option is None:
                    raise APIError(409, 'Choose a voice service again', 'voice_expired')
                self.voices.move_to_end(ref)
        cloud = isinstance(option, CloudVoice) or (option == 'startup' and self.config.tts_provider == 'fish')
        if cloud and body.get('consent') is not True:
            raise APIError(400, 'Online synthesis requires opt-in', 'voice_consent')
        return option

    def voice_render(self, body, on_pcm=None):
        """One fixed sample or one verified, completed reply. No global audio event."""
        preview = body.get('sample') is True
        option = self.selected_voice(body, preview=preview)
        with self.cv:
            generation = self.stop_generation
            if preview:
                text = VOICE_SAMPLE
            else:
                reply_id = text_value(body.get('reply_to'), 'reply_to', 128)
                text = text_value(body.get('text'))
                record = self.chats.get(reply_id, {})
                proof = (hashlib.sha256(text.encode()).digest(), generation, self.config.binding)
                if record.get('speakable') != proof:
                    raise APIError(409, 'No matching unread reply', 'voice_unavailable')
                del record['speakable']  # Even if a provider times out, never submit twice.
                text = speech_text(text)
                if not text:
                    raise APIError(422, 'No readable words', 'voice_empty')
        return self.synthesize_voice(option, text, generation, on_pcm)

    def stream_vox(self, text, generation, on_pcm):
        # No replay URL until the WAV matches precisely what the page heard.
        emitted = hashlib.sha256()
        size = 0

        def forward(raw):
            nonlocal size
            with self.cv:
                if self.closed or generation != self.stop_generation:
                    raise APIError(409, 'Voice stopped', 'stopped')
            if not isinstance(raw, bytes) or not 0 < len(raw) <= 19200 or len(raw) % 2:
                raise ValueError('Invalid PCM')
            size += len(raw)
            if size > MAX_AUDIO:
                raise ValueError('Audio too long')
            emitted.update(raw)
            on_pcm(raw)

        data = self.vox.synthesize_stream(text, forward)
        if not size or len(data) > MAX_AUDIO:
            raise ValueError('Invalid stream length')
        try:
            with wave.open(io.BytesIO(data), 'rb') as reader:
                if (reader.getparams()[:3] != (1, 2, 48000) or reader.getnframes() * 2 != size
                        or hashlib.sha256(reader.readframes(size // 2)).digest() != emitted.digest()):
                    raise ValueError('Incomplete stream')
        except (wave.Error, EOFError) as exc:
            raise ValueError('Invalid WAV') from exc
        return data

    def synthesize_voice(self, option, text, generation, on_pcm=None):
        if option == 'startup':
            data, fmt = self.tts(text)
        else:
            if not self.providers.acquire(blocking=False):
                raise APIError(429, 'Voice service busy', 'busy')
            try:
                if option == 'system':
                    data = device_speech(text)
                elif option == 'voxcpm2':
                    try:
                        data = (self.stream_vox(text, generation, on_pcm) if on_pcm
                                else self.vox.synthesize(text))
                    except BlockingIOError:
                        raise APIError(409, 'Local voice is busy', 'busy') from None
                    except ValueError:
                        raise APIError(502, 'Check local voice installation', 'voice_vox') from None
                elif isinstance(option, CloudVoice):
                    data = option.synthesize(text, voice_post, MAX_AUDIO)
                else:
                    data = provider_post(option, {'text': text})
                fmt = audio_format(data)
            except CloudError as exc:
                raise APIError(502, 'Check the voice service and model', exc.code) from None
            finally:
                self.providers.release()
        with self.cv:
            if self.closed or generation != self.stop_generation:
                raise APIError(409, 'Stopped before playback', 'stopped')
            return {'ok': True, 'audio_url': self.store_audio(data, fmt)}

    def store_audio(self, data, fmt):
        name = uuid.uuid4().hex + '.' + fmt
        self.media[name] = (data, MIME[fmt], time.monotonic())
        self.prune()
        return '/media/' + name

    def tts(self, text):
        cfg = self.config
        if not cfg.tts_ready():
            raise APIError(503, 'Speech provider is not configured. Set MIDORI_TTS_PROVIDER=local with MIDORI_TTS_URL, or explicitly select fish with FISH_API_KEY and FISH_REFERENCE_ID. Agents may POST /api/audio instead.', 'tts_not_configured')
        if not self.providers.acquire(blocking=False):
            raise APIError(429, 'Provider concurrency limit reached')
        try:
            if cfg.tts_provider == 'fish':
                data = provider_post('https://api.fish.audio/v1/tts',
                                     {'text': text, 'reference_id': cfg.fish_reference_id, 'format': 'mp3'},
                                     {'Authorization': 'Bearer ' + cfg.fish_api_key, 'model': 's2.1-pro'})
                return data, audio_format(data, 'mp3')
            data = provider_post(cfg.tts_url, {'text': text})
            return data, audio_format(data)
        finally:
            self.providers.release()

    def speech(self, data, fmt, text, generation, audio_kind='speech'):
        with self.cv:
            if generation != self.stop_generation:
                raise APIError(409, 'Speech was stopped before publication', 'stopped')
            return self.publish('speech', {'audio_url': self.store_audio(data, fmt), 'text': text,
                                          'created_at': dt.datetime.now(dt.timezone.utc).isoformat(),
                                          'source': 'public-api', 'audio_kind': audio_kind, 'emotion': 'neutral', 'visual_state': ''})

    def action(self, path, body):
        if path == '/api/message':
            return {'ok': True, **self.publish('message', {'text': text_value(body.get('text'))})}
        if path == '/api/stop':
            with self.cv:
                self.stop_generation += 1
                self.events.clear()  # Never replay queued audio from before a stop.
                return {'ok': True, **self.publish('stop', {'reason': 'requested'})}
        text = text_value(body.get('text', ''), required=path == '/api/speak')
        with self.cv:
            generation = self.stop_generation
        if path == '/api/audio':
            audio_kind = body.get('audio_kind', 'unknown')
            if audio_kind not in ('speech', 'test', 'music', 'unknown'):
                raise APIError(400, 'audio_kind must be speech, test, music, or unknown')
            fmt = body.get('format')
            if not isinstance(fmt, str) or fmt not in MIME:
                raise APIError(400, 'format must be wav, mp3, ogg, or m4a')
            encoded = body.get('audio_base64')
            if not isinstance(encoded, str) or len(encoded) > (MAX_AUDIO + 2) // 3 * 4:
                raise APIError(400, 'audio_base64 is missing or too large')
            try:
                data = base64.b64decode(encoded, validate=True)
            except (ValueError, binascii.Error):
                raise APIError(400, 'audio_base64 must be strict base64') from None
            audio_format(data, fmt)
        else:
            data, fmt = self.tts(text)
            audio_kind = 'speech'
        return {'ok': True, **self.speech(data, fmt, text, generation, audio_kind)}


class PublicServer(http.server.ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, address, runtime):
        if address[0] != '127.0.0.1':
            raise ValueError('Public runtime only binds 127.0.0.1')
        self.runtime = runtime
        self.connections = threading.BoundedSemaphore(64)
        super().__init__(address, Handler)

    def process_request(self, request, client_address):
        if not self.connections.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except Exception:
            self.connections.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.connections.release()

    def server_close(self):
        with self.runtime.cv:
            self.runtime.closed = True
            for record in self.runtime.chats.values():
                record['cancel'].set()
            self.runtime.cv.notify_all()
        if self.runtime.vox:
            self.runtime.vox.close()
        self.runtime.voices.clear()
        if self.runtime.config.pi:
            self.runtime.config.pi.close()
        super().server_close()


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    disable_nagle_algorithm = True
    server_version = 'MidoriPublic/1'
    sys_version = ''

    @property
    def runtime(self):
        return self.server.runtime

    def setup(self):
        super().setup()
        self.connection.settimeout(10)

    def handle_one_request(self):
        try:
            super().handle_one_request()
        except ConnectionResetError:
            # A tab can reset an idle HTTP/1.1 socket before the next request line.
            self.close_connection = True

    def log_message(self, *args):
        pass  # No URL, body, Authorization, or provider secret logging.

    def security(self, write=False):
        port = self.server.server_port
        hosts = self.headers.get_all('Host', [])
        if len(hosts) != 1 or hosts[0] not in (f'127.0.0.1:{port}', f'localhost:{port}'):
            raise APIError(403, 'Untrusted Host', 'forbidden')
        origins = self.headers.get_all('Origin', [])
        if len(origins) > 1 or origins and origins[0] != 'http://' + hosts[0]:
            raise APIError(403, 'Origin must exactly match this server', 'forbidden')
        if self.headers.get('Sec-Fetch-Site') == 'cross-site':
            raise APIError(403, 'Cross-site requests are not permitted', 'forbidden')
        if write:
            authorization = self.headers.get_all('Authorization', [])
            token_ok = len(authorization) == 1 and hmac.compare_digest(authorization[0].encode(), ('Bearer ' + self.runtime.token).encode())
            ui_ok = bool(origins) and self.headers.get_all('X-Midori-Action', []) == ['public-ui']
            if not (token_ok or ui_ok):
                raise APIError(401, 'Use Bearer token authentication or the same-origin public UI', 'unauthorized')

    def headers_out(self, status, content_type, length=None, extra=None):
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.send_header('X-Frame-Options', 'SAMEORIGIN')
        if length is not None:
            self.send_header('Content-Length', str(length))
        for key, value in (extra or {}).items():
            self.send_header(key, str(value))
        self.end_headers()

    def json_out(self, status, value, extra=None):
        data = json.dumps(value, ensure_ascii=False, allow_nan=False).encode()
        self.headers_out(status, 'application/json; charset=utf-8', len(data), extra)
        if self.command != 'HEAD':
            self.wfile.write(data)

    def error_out(self, exc):
        self.close_connection = True
        try:
            self.json_out(exc.status, {'ok': False, 'error': exc.message, 'code': exc.code})
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            # A cancelled narration may disconnect before the stop response.
            return

    def route_path(self):
        try:
            parsed = urllib.parse.urlsplit(self.path)
        except ValueError:
            raise APIError(400, 'Invalid request path') from None
        if parsed.scheme or parsed.netloc:
            raise APIError(400, 'Only origin-form request paths are accepted')
        return parsed.path

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        try:
            self.security()
            path = self.route_path()
            if path == '/health':
                health = {'ok': True, 'runtime': 'midori-public', 'version': 1}
                nonce = self.headers.get('X-Midori-Challenge', '')
                if re.fullmatch('[a-f0-9]{48}', nonce):
                    health['proof'] = hmac.digest(self.runtime.token.encode(), ('midori-link:' + nonce).encode(), 'sha256').hex()
                return self.json_out(200, health)
            if path.startswith('/api/requests/'):
                authorization = self.headers.get_all('Authorization', [])
                if len(authorization) != 1 or not hmac.compare_digest(authorization[0].encode(), ('Bearer ' + self.runtime.token).encode()):
                    raise APIError(401, 'Request status requires agent Bearer authentication', 'unauthorized')
                rid = request_id({'request_id': path[len('/api/requests/'):]})
                with self.runtime.cv:
                    self.runtime.prune()
                    record = self.runtime.idempotency.get(rid)
                    if record is None:
                        raise APIError(404, 'Request unknown or evicted; this does not prove it was never executed', 'unknown_request')
                    error = record.get('error')
                    result = record.get('result', {})
                    status = {'ok': True, 'request_id': rid,
                              'status': 'in_progress' if not record['done'] else 'failed' if error else 'completed',
                              'event_id': result.get('event_id'),
                              'http_status': error.status if error else 200 if record['done'] else None,
                              'code': error.code if error else None}
                return self.json_out(200, status)
            if path == '/api/connections':
                cfg = self.runtime.config
                if not self.runtime.providers.acquire(blocking=False):
                    raise APIError(429, 'Busy checking connections', 'busy')
                try:
                    chat = cfg.probe()
                    tts = port_probe(cfg.tts_url) if cfg.tts_provider == 'local' else None
                    return self.json_out(200, {'ok': True, 'runtime': 'midori-public',
                                               'chat': chat, 'tts': tts})
                finally:
                    self.runtime.providers.release()
            if path == '/api/capabilities':
                cfg = self.runtime.config
                spotify = self.runtime.spotify.summary()
                with self.runtime.cv:
                    subscribers = self.runtime.subscribers
                return self.json_out(200, {'ok': True, 'runtime': 'midori-public', 'events': True,
                                          'message': True, 'audio': True, 'stop': True, 'lyrics': True,
                                          'memory': self.runtime.memory.summary(),
                                          'launcher': bool(self.runtime.startup_agent),
                                          'event_subscribers': subscribers, 'lyrics_words': True,
                                          'tts': {'provider': cfg.tts_provider, 'configured': bool(cfg.tts_ready()),
                                                  'panel': self.runtime.epoch, 'device': DEVICE_VOICE, 'quick_setup': True,
                                                  'voxcpm2': bool(self.runtime.vox),
                                                  'vox_label': getattr(self.runtime.vox, 'label', ''),
                                                  'vox_stream': callable(getattr(self.runtime.vox, 'synthesize_stream', None)),
                                                  'vox_cancel': callable(getattr(self.runtime.vox, 'synthesize_stream', None)),
                                                  'vox_auto': bool(getattr(self.runtime.vox, 'auto_read', False))},
                                          'chat': {'configured': cfg.has_chat(), 'ui_voice': cfg.ui_voice_enabled(),
                                                   'mode': cfg.mode(), 'binding': cfg.binding,
                                                   'profile': getattr(cfg.gateway, 'profile', ''),
                                                   'editable': not self.runtime.fixed_chat, 'managed_pi': bool(cfg.pi_host),
                                                   'replace': not self.runtime.fixed_chat, 'model_errors': True,
                                                   'probe': True, 'stream': True},
                                          'blender': False, 'lyrics_events': True,
                                          'spotify_control': spotify['enabled'], 'spotify_desktop': spotify,
                                          'limits': {'audio_bytes': MAX_AUDIO, 'body_bytes': MAX_BODY,
                                                     'media_entries': MEDIA_LIMIT, 'media_ttl_seconds': MEDIA_TTL,
                                                     'event_history': HISTORY_LIMIT, 'idempotency_entries': IDEMPOTENCY_LIMIT}})
            if path in ('/api/spotify/now-playing', '/api/spotify/lyrics', '/api/spotify/cover'):
                if (self.command != 'GET' or self.headers.get_all('X-Midori-Action', []) != ['public-ui']
                        or self.headers.get('Sec-Fetch-Site', 'same-origin') != 'same-origin'):
                    raise APIError(403, 'Use the local player panel', 'forbidden')
                spotify = self.runtime.spotify
                if path == '/api/spotify/cover':
                    cover = spotify.artwork(self.headers.get('X-Midori-Track'))
                    if not cover:
                        return self.headers_out(204, 'application/octet-stream', 0)
                    kind, data = cover
                    self.headers_out(200, kind, len(data))
                    return self.wfile.write(data)
                data = (spotify.now_playing() if path.endswith('/now-playing')
                        else spotify.lyrics(self.headers.get('X-Midori-Track')))
                return self.json_out(200, {'ok': True, **data})
            if path == '/api/spotify/status':
                return self.json_out(200, {'ok': True, 'spotify': self.runtime.spotify.request('status')})
            if path in ('/api/lyrics/state', '/api/spotify/lyrics-state'):
                with self.runtime.cv:
                    state = self.runtime.lyrics
                    received = str(self.runtime.lyrics_received_ms)
                    etag = f'"{self.runtime.epoch}-lyrics-{self.runtime.lyrics_revision}"'
                validators = self.headers.get_all('If-None-Match', [])
                if any(tag.strip().removeprefix('W/') in ('*', etag)
                       for value in validators for tag in value.split(',')):
                    return self.headers_out(304, 'application/json; charset=utf-8', extra={'ETag': etag})
                return self.json_out(200, state, extra={'ETag': etag, 'X-Midori-Received-Ms': received})
            if path == '/events':
                if self.command == 'HEAD':
                    return self.headers_out(200, 'text/event-stream', 0)
                return self.events_out()
            return self.static_out(path)
        except APIError as exc:
            self.error_out(exc)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True

    def body_json(self):
        if self.headers.get_all('Transfer-Encoding') or self.headers.get_all('Content-Encoding'):
            raise APIError(400, 'Encoded or chunked request bodies are not supported')
        types = self.headers.get_all('Content-Type', [])
        if len(types) != 1 or types[0].split(';')[0].strip().lower() != 'application/json':
            raise APIError(415, 'Content-Type must be application/json')
        lengths = self.headers.get_all('Content-Length', [])
        if len(lengths) != 1 or not re.fullmatch(r'[0-9]{1,12}', lengths[0]):
            raise APIError(411, 'A single Content-Length is required')
        length = int(lengths[0])
        if length > MAX_BODY:
            raise APIError(413, 'JSON body exceeds 12 MiB')
        try:
            raw = self.rfile.read(length)
            if len(raw) != length:
                raise APIError(400, 'Incomplete request body')
            def pairs(items):
                obj = {}
                for key, value in items:
                    if key in obj:
                        raise ValueError('duplicate key')
                    obj[key] = value
                return obj
            body = json.loads(raw.decode('utf-8'), object_pairs_hook=pairs, parse_constant=lambda _: (_ for _ in ()).throw(ValueError('nonfinite')))
            # Reject escaped lone surrogates and overflow floats before publishing.
            json.dumps(body, ensure_ascii=False, allow_nan=False).encode('utf-8')
        except (ValueError, UnicodeError, RecursionError):
            raise APIError(400, 'Body must be valid UTF-8 JSON without duplicate keys or nonfinite numbers') from None
        if not isinstance(body, dict):
            raise APIError(400, 'JSON body must be an object')
        return body

    def do_POST(self):
        try:
            self.security(write=True)
            path, body = self.route_path(), self.body_json()
            if path in ('/api/message', '/api/audio', '/api/speak', '/api/stop'):
                return self.json_out(200, self.runtime.once(path, body, lambda: self.runtime.action(path, body)))
            if path == '/api/lyrics/state':
                state = normalized_lyrics(body)
                with self.runtime.cv:
                    self.runtime.lyrics = state
                    self.runtime.lyrics_revision += 1
                    self.runtime.lyrics_received_ms = time.time_ns() // 1_000_000
                    self.runtime.cv.notify_all()
                return self.json_out(200, state)
            if path == '/api/preferences':
                if 'Origin' not in self.headers or 'Authorization' in self.headers:
                    raise APIError(403, 'Only the local UI may manage preferences', 'forbidden')
                rt = self.runtime
                if body.get('action') == 'read':
                    return self.json_out(200, rt.set_preferences(body))
                return self.json_out(200, rt.once(path, body, lambda: rt.set_preferences(body)))
            if path in ('/api/spotify/connect', '/api/spotify/lyrics', '/api/spotify/cover'):
                if 'Origin' not in self.headers or 'Authorization' in self.headers:
                    raise APIError(403, 'Use the local connection panel to enable controls', 'forbidden')
                if not isinstance(body.get('enabled'), bool):
                    raise APIError(400, 'enabled must be a boolean')
                rt = self.runtime

                def configure_spotify():
                    if path.endswith('/cover'):
                        status = rt.spotify.set_cover(body['enabled'])
                    elif path.endswith('/lyrics'):
                        status = rt.spotify.set_lyrics(body['enabled'])
                    else:
                        status = rt.spotify.request('connect' if body['enabled'] else 'disconnect')
                    if status['state'] != 'busy':
                        with rt.preference_lock:
                            if status['enabled'] or not body['enabled']:
                                rt.memory.save(music=rt.music_choice())
                        rt.publish('connection', {'spotify': status})
                    return {'ok': True, 'spotify': status}

                return self.json_out(200, rt.once(path, body, configure_spotify))
            if path == '/api/spotify/quick-control':
                action = match_command(body.get('text'))
                if not action:
                    return self.json_out(200, {'ok': True, 'handled': False})
                if not body.get('request_id'):
                    raise APIError(400, 'A unique request_id is required')
                rt = self.runtime
                return self.json_out(200, rt.once(path, body, lambda: {'ok': True, **rt.spotify.control(action)}))
            if path == '/api/apps/blender/launch':
                raise APIError(501, 'Machine application launch is disabled in the public runtime', 'disabled')
            if path in ('/api/voice/configure', '/api/voice/forget', '/api/voice/render', '/api/voice/cancel'):
                if 'Origin' not in self.headers or 'Authorization' in self.headers:
                    raise APIError(403, 'Only the same-origin voice panel can use this action', 'forbidden')
                rt = self.runtime
                if path == '/api/voice/cancel':
                    rid = text_value(body.get('request_id'), 'request_id', 128)
                    with rt.cv:
                        job = rt.vox_streams.get(rid)
                        if job is not None:
                            job.set()
                    return self.json_out(200, {'ok': True, 'cancelled': job is not None})
                if path == '/api/voice/configure':
                    return self.json_out(200, rt.configure_voice(body))
                if path == '/api/voice/forget':
                    ref = text_value(body.get('ref'), 'ref', 64)
                    with rt.preference_lock:
                        if rt.saved_voice and rt.saved_voice.get('ref') == ref:
                            rt.saved_voice = {'source': 'system', 'enabled': False}
                            rt.memory.save(voice=rt.saved_voice)
                        with rt.cv:
                            rt.voices.pop(ref, None)
                    return self.json_out(200, {'ok': True})
                if 'request_id' not in body:
                    raise APIError(400, 'A voice request_id is required')
                if (body.get('stream') is True and body.get('ref') == 'voxcpm2' and 'settings' not in body
                        and callable(getattr(rt.vox, 'synthesize_stream', None))):
                    return self.voice_stream_out(path, body)
                return self.json_out(200, rt.once(path, body, lambda: rt.voice_render(body)))
            if path == '/api/connections':
                if 'key' in body and ('Origin' in self.headers or 'Authorization' not in self.headers):
                    raise APIError(403, 'Gateway credentials require the local helper', 'forbidden')
                self.runtime.connect(body)
                return self.json_out(200, {'ok': True})
            if path == '/api/chat/release':
                pi = self.runtime.config.pi
                if not pi or not pi.host or not pi.host.running() or not pi.host.stop():
                    raise APIError(409, 'No idle managed model', 'busy')
                return self.json_out(200, {'ok': True})
            if path == '/api/chat/prepare':
                pi = self.runtime.config.pi
                if not pi:
                    raise APIError(409, 'Pi mode is not enabled', 'chat_not_configured')
                pi.prepare()
                return self.json_out(202, {'ok': True})
            if path == '/api/chat/cancel':
                rid = request_id(body)
                with self.runtime.cv:
                    record = self.runtime.chats.get(rid)
                    cancelled = bool(record and not record['done'])
                    if cancelled:
                        record['cancel'].set()
                return self.json_out(200, {'ok': True, 'request_id': rid, 'cancelled': cancelled})
            if path == '/api/chat/stream':
                return self.chat_out(body)
            raise APIError(404, 'Unknown API route', 'not_found')
        except APIError as exc:
            self.error_out(exc)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except Exception:
            self.error_out(APIError(500, 'Internal runtime error', 'internal_error'))

    def sse(self, kind, data, event_id=None):
        output = (f'id: {event_id}\n' if event_id is not None else '')
        output += f'event: {kind}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n'
        self.wfile.write(output.encode())
        self.wfile.flush()

    def events_out(self):
        rt = self.runtime
        if not rt.streams.acquire(blocking=False):
            raise APIError(429, 'Too many event streams')
        with rt.cv:
            rt.subscribers += 1
        try:
            supplied = self.headers.get('Last-Event-ID') or urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query).get('last_event_id', [''])[0]
            with rt.cv:
                rt.prune()
                cursor = rt.sequence
                # Lyrics are replaceable snapshots. Do not evict chat or speech
                # replay entries or advance their Last-Event-ID on a seek.
                lyrics_seen = -1 if rt.lyrics.get('track') else rt.lyrics_revision
                gap = False
                if supplied:
                    match = re.fullmatch(re.escape(rt.epoch) + r':([0-9]{1,16})', supplied)
                    sequence = int(match[1]) if match else -1
                    floor = rt.events[0][0] - 1 if rt.events else rt.sequence
                    if floor <= sequence <= rt.sequence:
                        cursor = sequence
                    elif match and sequence < floor and rt.events and rt.events[0][1] == 'stop':
                        # Replay the stop barrier, never speech preceding it.
                        cursor, gap = floor, True
                    else:
                        gap = True
            self.close_connection = True
            self.headers_out(200, 'text/event-stream; charset=utf-8', extra={'Connection': 'close', 'X-Accel-Buffering': 'no'})
            self.wfile.write(b'retry: 600\n')
            self.sse('bridge', {'ok': not gap, 'type': 'gap' if gap else 'connected',
                                'message': 'Cursor expired; skipped historical audio' if gap else 'Public event bridge connected'}, rt.cursor(cursor))
            while not rt.closed:
                with rt.cv:
                    rt.prune()
                    floor = rt.events[0][0] - 1 if rt.events else rt.sequence
                    if cursor < floor:
                        if rt.events and rt.events[0][1] == 'stop':
                            cursor = floor
                            pending = list(rt.events)
                        else:
                            cursor = rt.sequence
                            pending = []
                        gap = True
                    else:
                        pending = [event for event in rt.events if event[0] > cursor]
                        gap = False
                    changed = lyrics_seen != rt.lyrics_revision
                    lyrics_seen = rt.lyrics_revision
                    if not pending and not gap and not changed:
                        if rt.cv.wait(timeout=2):
                            continue
                if changed:
                    self.sse('lyrics', {'revision': lyrics_seen})
                if gap:
                    self.sse('bridge', {'ok': False, 'type': 'gap', 'message': 'Replay window exceeded; skipped historical audio'}, rt.cursor(cursor))
                for sequence, kind, data, _ in pending:
                    # Replay history can outlive its media under memory pressure.
                    if kind == 'speech':
                        with rt.cv:
                            retained = rt.events and sequence >= rt.events[0][0]
                            available = data['audio_url'].removeprefix('/media/') in rt.media
                        if not retained:
                            break  # Re-evaluate the cursor and any stop barrier.
                        if not available:
                            self.sse('bridge', {'ok': False, 'type': 'media_expired',
                                                'message': 'Audio expired; skipped one item'}, rt.cursor(sequence))
                            cursor = sequence
                            continue
                    self.sse(kind, data, rt.cursor(sequence))
                    cursor = sequence
                if not pending and not gap and not changed:
                    self.wfile.write(b': keepalive\n\n')
                    self.wfile.flush()
        finally:
            with rt.cv:
                rt.subscribers -= 1
            rt.streams.release()

    def voice_stream_out(self, path, body):
        # The first PCM block commits the response. Before then normal JSON
        # errors (and cached successes) work just like the original endpoint.
        rt = self.runtime
        frames = sequence = 0
        started = False

        def send(packet):
            self.wfile.write(json.dumps(packet, separators=(',', ':')).encode() + b'\n')
            self.wfile.flush()

        cancelled = threading.Event()

        def forward(raw):
            nonlocal started, sequence, frames
            if cancelled.is_set():
                raise APIError(409, 'Voice superseded', 'stopped')
            if not started:
                started = self.close_connection = True
                self.headers_out(200, 'application/x-ndjson', extra={'Connection': 'close', 'X-Accel-Buffering': 'no'})
            send({'type': 'pcm', 'sequence': sequence, 'data': base64.b64encode(raw).decode('ascii')})
            sequence += 1
            frames += len(raw) // 2

        def render():
            rid = body['request_id']
            with rt.cv:
                rt.vox_streams[rid] = cancelled
            try:
                return rt.voice_render(body, forward)
            finally:
                with rt.cv:
                    del rt.vox_streams[rid]

        try:
            result = rt.once(path, body, render)
        except (ConnectionError, TimeoutError):
            self.close_connection = True
            return
        except Exception as exc:
            if not started:
                raise
            send({'type': 'error', 'code': exc.code if isinstance(exc, APIError) else 'voice_vox'})
            return
        if not started:
            return self.json_out(200, result)
        send({'type': 'done', 'frames': frames, **result})

    def chat_out(self, body):
        rt = self.runtime
        cfg = rt.config
        if not cfg.has_chat():
            raise APIError(503, 'No chat adapter configured. Set MIDORI_CHAT_URL or connect your agent using AGENT_INTEGRATION.md and POST /api/message or /api/audio.', 'chat_not_configured')
        text = text_value(body.get('text'))
        context = body.get('context', '')
        if not isinstance(context, (str, dict, list)) or len(json.dumps(context)) > 32000:
            raise APIError(400, 'context must be a string/object/list bounded to 32000 JSON characters')
        session = text_value(body.get('session_id', ''), 'session_id', 128, False) or str(uuid.uuid4())
        rid = request_id(body)
        if 'voice' in body and not isinstance(body['voice'], bool):
            raise APIError(400, 'voice must be boolean')
        with rt.cv:
            if cfg is not rt.config or (self.headers.get('Origin') and body.get('binding', '') != cfg.binding):
                raise APIError(409, 'Check the current connection before sending', 'connection_changed')
            rt.prune()
            if rid in rt.chats:
                raise APIError(409, 'Chat request_id already submitted; no automatic resubmission', 'duplicate_request')
            while len(rt.chats) >= 128:
                finished = next((key for key, value in rt.chats.items() if value['done']), None)
                if finished is None:
                    raise APIError(429, 'Too many pending chats')
                del rt.chats[finished]
            if not rt.providers.acquire(blocking=False):
                raise APIError(429, 'Provider concurrency limit reached')
            record = {'cancel': threading.Event(), 'done': False, 'time': time.monotonic()}
            rt.chats[rid] = record
            generation = rt.stop_generation
        cancel = record['cancel']
        events = queue.SimpleQueue()
        interrupt = []
        deadline = time.monotonic() + (110 if cfg.pi or cfg.gateway else PROVIDER_DEADLINE)
        payload = {'text': text, 'context': context, 'session_id': session, 'request_id': rid}

        def adapter():
            reply = PublicReply(lambda chunk: events.put(('assistant.delta', {'content': chunk})))
            try:
                if cfg.pi:
                    value, sid = cfg.pi.chat(payload, reply.delta, cancel,
                                                lambda state: events.put(('agent.status', {'state': state})))
                else:
                    value, sid = chat_http(cfg.chat_url, payload, reply, cancel, deadline, interrupt, cfg.gateway)
                result = {'text': reply.complete(value), 'session_id': text_value(sid, 'session_id', 128)}
                events.put(('complete', result))
            except PiError as exc:
                events.put(('error', APIError(503, 'Local Pi could not finish this reply', str(exc))))
            except APIError as exc:
                events.put(('error', exc))
            except (ValueError, UnicodeError, RecursionError):
                events.put(('error', bad_reply()))
            except Exception:
                events.put(('error', APIError(502, 'Local agent unavailable', 'provider_failure')))
            finally:
                rt.providers.release()

        self.close_connection = True
        launched = False
        try:
            self.headers_out(200, 'text/event-stream; charset=utf-8', extra={'Connection': 'close', 'X-Accel-Buffering': 'no'})
            self.sse('session.ready', {'session_id': session, 'request_id': rid, 'mode': cfg.mode()})
            threading.Thread(target=adapter, daemon=True).start()
            launched = True
            heartbeat = time.monotonic() + 2
            while True:
                try:
                    kind, data = events.get(timeout=0.04)
                except queue.Empty:
                    kind, data = '', None
                if cancel.is_set() or rt.closed:
                    self.sse('request.cancelled', {'request_id': rid})
                    return
                if time.monotonic() > deadline:
                    kind, data = 'error', APIError(504, 'Chat deadline exceeded', 'provider_timeout')
                if kind == 'error':
                    self.sse('error', {'error': data.message, 'message': data.message, 'code': data.code, 'request_id': rid})
                    return
                if kind == 'complete':
                    result = data
                    break
                if kind:
                    self.sse(kind, {**data, 'request_id': rid})
                elif time.monotonic() > heartbeat:
                    self.wfile.write(b': keepalive\n\n')
                    heartbeat = time.monotonic() + 2
            if result['session_id'] != session:
                self.sse('session.ready', {'session_id': result['session_id'], 'request_id': rid})
            # A UI-managed voice request follows completion in a separate, cancellable POST.
            # Store only a digest, never the transcript, and never allow double narration.
            if (body.get('voice') is False and self.headers.get('Origin') and 'Authorization' not in self.headers):
                with rt.cv:
                    record['speakable'] = (hashlib.sha256(result['text'].strip().encode()).digest(),
                                           generation, cfg.binding)
            self.sse('assistant.completed', {'content': result['text'], 'request_id': rid})
            if cfg.pi or cfg.gateway:
                (cfg.pi or cfg.gateway).commit(payload, result['text'])
            # Only the opted-in local UI inherits the operator's voice preference.
            # A Bearer client must explicitly request speech, even on that host.
            ui = (self.headers.get('Origin') and 'Authorization' not in self.headers
                  and self.headers.get('X-Midori-Action') == 'public-ui')
            if body.get('voice', ui and rt.config.ui_voice_enabled()):
                try:
                    # A stop while waiting for chat must also prevent a new paid TTS call.
                    with rt.cv:
                        if record['cancel'].is_set() or rt.closed:
                            return
                        if generation != rt.stop_generation:
                            raise APIError(409, 'Speech was stopped before synthesis', 'stopped')
                    data, fmt = rt.tts(result['text'])
                    with rt.cv:
                        if record['cancel'].is_set() or rt.closed:
                            return
                        speech = rt.speech(data, fmt, result['text'], generation)
                        record['done'] = True
                    self.sse('voice.queued', {'event_id': speech['event_id'], 'request_id': rid})
                except APIError as exc:
                    self.sse('voice.error', {'error': exc.message, 'message': exc.message, 'code': exc.code, 'request_id': rid})
        finally:
            with rt.cv:
                record['done'] = True
                record['cancel'].set()
            if not launched:
                rt.providers.release()
            for sock in interrupt:
                try:
                    sock.shutdown(socket.SHUT_RDWR)
                except OSError:
                    pass
            # HTTP close is the final EOF; no invented assistant reply on errors.

    def static_out(self, raw_path):
        try:
            path = urllib.parse.unquote(raw_path, errors='strict')
        except (UnicodeError, ValueError):
            raise APIError(404, 'Not found', 'not_found')
        if '\\' in path or '\x00' in path or '%' in path:
            raise APIError(404, 'Not found', 'not_found')
        parts = path.lstrip('/').split('/')
        source_archive = path == '/source/folia-source.zip'
        if any(part in ('.', '..') or part.startswith('.') or part.lower().startswith('config.') or '.config.' in part.lower()
               or part.lower() in BLOCKED_PARTS and not (source_archive and part == 'source') for part in parts):
            raise APIError(404, 'Not found', 'not_found')
        if path.startswith('/media/'):
            name = path[7:]
            if not re.fullmatch(r'[0-9a-f]{32}\.(wav|mp3|ogg|m4a)', name):
                raise APIError(404, 'Not found', 'not_found')
            with self.runtime.cv:
                self.runtime.prune()
                media = self.runtime.media.get(name)
            if not media:
                raise APIError(404, 'Media expired or not found', 'not_found')
            data, content_type, _ = media
            return self.file_out(io.BytesIO(data), len(data), content_type)
        relative = path.lstrip('/') or 'index.html'
        if relative in ('help', 'help/', 'lyrics-stage/', 'moon/'):
            relative = relative.rstrip('/') + '/index.html'
        target = Path(relative)
        avatar_module = target.parts[:2] == ('src', 'avatar') and target.suffix.lower() in {'.js', '.mjs', '.css'}
        if not avatar_module and relative not in STATIC_FILES and (target.parts[0] not in STATIC_DIRS or target.suffix.lower() not in STATIC_EXTENSIONS):
            raise APIError(404, 'Not found', 'not_found')
        current = self.runtime.root
        for part in target.parts:
            current = current / part
            if current.is_symlink():
                raise APIError(404, 'Not found', 'not_found')
        try:
            current.resolve().relative_to(self.runtime.root)
            fd = os.open(current, os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | getattr(os, 'O_NONBLOCK', 0))
            with os.fdopen(fd, 'rb') as stream:
                info = os.fstat(stream.fileno())
                if not stat.S_ISREG(info.st_mode):
                    raise APIError(404, 'Not found', 'not_found')
                suffix = target.suffix[1:].lower()
                content_type = WEB_MIME.get(suffix) or MIME.get(suffix) or mimetypes.guess_type(str(target))[0]
                return self.file_out(stream, info.st_size, content_type or 'application/octet-stream')
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            # A reload can cancel a texture response after headers were sent.
            # Let do_GET close that socket without attempting a second response.
            raise
        except (OSError, ValueError):
            raise APIError(404, 'Not found', 'not_found') from None

    def file_out(self, stream, size, content_type):
        with stream:
            start, end, status = 0, size - 1, 200
            extra = {'Accept-Ranges': 'bytes'}
            requested = self.headers.get('Range')
            if requested:
                match = re.fullmatch(r'bytes=([0-9]{0,16})-([0-9]{0,16})', requested)
                valid = bool(match and any(match.groups()) and size)
                if valid:
                    a, b = match.groups()
                    if a:
                        start, end = int(a), min(int(b) if b else size - 1, size - 1)
                    else:
                        count = int(b)
                        start, end = max(0, size - count), size - 1
                        valid = count > 0
                    valid = valid and 0 <= start <= end < size
                if not valid:
                    self.headers_out(416, content_type, 0, {'Content-Range': f'bytes */{size}'})
                    return
                status = 206
                extra['Content-Range'] = f'bytes {start}-{end}/{size}'
            length = max(0, end - start + 1)
            self.headers_out(status, content_type, length, extra)
            if self.command == 'HEAD':
                return
            stream.seek(start)
            while length:
                chunk = stream.read(min(length, 65536))
                if not chunk:
                    break
                self.wfile.write(chunk)
                length -= len(chunk)


def make_server(root=None, port=5178, config=None, host='127.0.0.1', *, startup_agent=None, vox=None):
    if host != '127.0.0.1':
        raise ValueError('Public runtime only binds 127.0.0.1')
    server = PublicServer((host, port), Runtime(root or Path(__file__).resolve().parent, config or Config.from_env()))
    try:
        if vox is not None:
            server.runtime.vox = vox
        server.runtime.restore_connections(startup_agent)
    except Exception:
        server.server_close()
        raise
    return server


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=5178)
    parser.add_argument('--host', choices=['127.0.0.1'], default='127.0.0.1')
    parser.add_argument('--pi', action='store_true', help='Use installed Pi with a local oMLX model')
    parser.add_argument('--pi-model', help='Exact local oMLX model ID for --pi')
    parser.add_argument('--pi-port', type=int, default=8080, help='Loopback oMLX port for --pi')
    args = parser.parse_args()
    try:
        cfg = Config.from_env()
        if args.pi:
            if cfg.chat_url:
                raise ValueError('Unset MIDORI_CHAT_URL before using --pi')
            cfg.pi = PiAgent(args.pi_model, args.pi_port)
        server = make_server(port=args.port, host=args.host, config=cfg)
    except (ValueError, OSError) as exc:
        parser.exit(2, f'Runtime startup failed: {exc}\n')
    token_source = 'MIDORI_API_TOKEN environment' if 'MIDORI_API_TOKEN' in os.environ else '.local/api-token'
    print(f'Midori public runtime: http://127.0.0.1:{server.server_port} (API token from {token_source}; never served)', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
