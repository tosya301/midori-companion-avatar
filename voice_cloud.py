"""Fish and Qwen (Beijing) speech codecs. The caller owns HTTPS and aborts."""

import base64
from collections.abc import Callable, Iterator
from dataclasses import dataclass, field
import io
import json
import re
import struct

FISH_MODELS = ("s3-pro-free", "s3-pro", "drama-3")
QWEN_MODEL = "qwen-audio-3.1-tts-flash"
_FISH_URL = "https://api.fish.audio/v1/tts"
_QWEN_URL = "https://{}.cn-beijing.maas.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer"
_RATE = 44100
_WAV_HEADER = struct.Struct("<4sI4s4sIHHIIHH4sI")
_MAX_PCM = min(32 * 1024**2 - _WAV_HEADER.size, _RATE * 2 * 600)
_MAX_WIRE = 100 * 1024**2
_MAX_EVENT = 4 * 1024**2
Post = Callable[[str, dict, dict, int], bytes]


class CloudError(Exception):
    """Only a fixed local code is exposed, never upstream error text."""

    def __init__(self, code: str = "voice_response"):
        self.code = code
        super().__init__(code)


def _events(raw: bytes) -> Iterator[str]:
    # Universal newlines support LF, CRLF and CR without splitting on Unicode
    # separators inside JSON strings. Never dispatch an unterminated last event.
    with io.TextIOWrapper(io.BytesIO(raw), encoding="utf-8-sig", newline=None) as stream:
        fields = []
        size = 0
        while line := stream.readline(_MAX_EVENT + 2):
            size += len(line) - 1
            if not line.endswith("\n") or size > _MAX_EVENT:
                raise CloudError()
            if line == "\n":
                if fields:
                    yield "\n".join(fields)
                fields.clear()
                size = 0
                continue
            name, _, value = line[:-1].partition(":")
            if name == "event" and value.strip().lower() == "error":
                raise CloudError()
            if name == "data":
                fields.append(value.removeprefix(" "))
        if size:
            raise CloudError()


def _invalid_constant(_value: str) -> None:
    # JSON.parse in the desktop client rejects nonfinite numbers.
    raise CloudError()


def _qwen_pcm(raw: bytes, limit: int) -> bytearray:
    pcm = bytearray()
    finished = done = False
    for data in _events(raw):
        if data == "[DONE]" and finished and not done:
            done = True
            continue
        if finished:
            raise CloudError()
        event = json.loads(data, parse_constant=_invalid_constant)
        if not isinstance(event, dict) or any(
            event.get(k) not in (None, "", False) for k in ("code", "error")
        ):
            raise CloudError()
        output = event.get("output")
        if not isinstance(output, dict):
            raise CloudError()
        kind = output.get("type")
        if "type" in output and kind not in ("sentence-begin", "sentence-synthesis", "sentence-end"):
            raise CloudError()
        reason = output.get("finish_reason")
        if reason not in (None, "null", "stop"):
            raise CloudError()
        finished = reason == "stop"
        audio = output.get("audio")
        if audio is not None and not isinstance(audio, dict):
            raise CloudError()
        encoded = (audio or {}).get("data", "")
        if not isinstance(encoded, str) or (not encoded and kind == "sentence-synthesis"):
            raise CloudError()
        if encoded:
            if kind != "sentence-synthesis" and not finished:
                raise CloudError()
            remaining = limit - len(pcm)
            if len(encoded) % 4 or len(encoded) > 4 * ((remaining + 2) // 3):
                raise CloudError()
            chunk = base64.b64decode(encoded, validate=True)
            if len(chunk) > remaining or base64.b64encode(chunk).decode("ascii") != encoded:
                raise CloudError()
            # A single PCM16 sample can straddle two events.
            pcm.extend(chunk)
    if not finished:
        raise CloudError()
    return pcm


def _wav(pcm: bytes | bytearray, limit: int) -> bytes:
    n = len(pcm)
    if not n or n > limit or n % 2:
        raise CloudError()
    # Raw PCM has no magic number. Reject common wrong containers and text
    # errors even if they were served with a successful HTTP status.
    prefix = bytes(pcm[:512])
    if prefix.startswith((b"RIFF", b"OggS", b"fLaC", b"ID3")):
        raise CloudError()
    sample = prefix.removeprefix(b"\xef\xbb\xbf").lstrip().lower()
    if sample.startswith((b'{"', b"[{", b"<!doctype", b"<html", b"<?xml", b"data:", b"error:")):
        raise CloudError()
    if re.fullmatch(rb"[\t\r\n -~]+", sample) and (
        sample.startswith((b"{", b"[")) or re.search(rb"[a-z]{3}", sample)
    ):
        raise CloudError()
    header = _WAV_HEADER.pack(b"RIFF", n + 36, b"WAVE", b"fmt ", 16, 1, 1,
                              _RATE, _RATE * 2, 2, 16, b"data", n)
    return header + pcm


@dataclass(frozen=True, slots=True)
class CloudVoice:
    provider: str
    model: str
    voice_id: str = field(repr=False)
    workspace: str = field(repr=False)
    key: str = field(repr=False)

    def __post_init__(self) -> None:
        if type(self.provider) is not str or self.provider not in ("fish", "qwen"):
            raise CloudError("voice_model")
        fish = self.provider == "fish"
        if type(self.model) is not str or self.model not in (FISH_MODELS if fish else (QWEN_MODEL,)):
            raise CloudError("voice_model")
        pattern = r"(?:[a-f0-9]{32})?" if fish else r"[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}"
        if type(self.voice_id) is not str or not re.fullmatch(pattern, self.voice_id):
            raise CloudError("voice_id")
        workspace = "" if fish else r"(?:ws-[a-z0-9]{1,60}|llm-[a-z0-9]{1,59})"
        if type(self.workspace) is not str or not re.fullmatch(workspace, self.workspace):
            raise CloudError("voice_workspace")
        if (type(self.key) is not str or re.search(r"[\r\n\0]", self.key)
                or not re.fullmatch(r"[!-~]{1,512}", self.key.strip())):
            raise CloudError("voice_key")

    def synthesize(self, text: str, post: Post, max_audio: int) -> bytes:
        """POST once, validate the complete response, return mono PCM16LE WAV."""
        if type(max_audio) is not int or max_audio < _WAV_HEADER.size + 2:
            raise CloudError()
        if (type(text) is not str or len(text) > 20_000 or not text.strip()
                or re.search(r"[\ud800-\udfff]", text) or len(text.encode("utf-16-le")) > 40_000):
            raise CloudError()
        limit = min(max_audio - _WAV_HEADER.size, _MAX_PCM)
        headers = {"Authorization": "Bearer " + self.key.strip(), "Content-Type": "application/json"}
        speech = {"text": text, "format": "pcm", "sample_rate": _RATE}
        if self.provider == "fish":
            url = _FISH_URL
            headers["model"] = self.model
            payload = {**speech, "latency": "normal"}
            if self.voice_id:
                payload["reference_id"] = self.voice_id
            wire_limit = limit
        else:
            url = _QWEN_URL.format(self.workspace)
            headers["X-DashScope-SSE"] = "enable"
            payload = {"model": self.model, "input": {**speech, "voice": self.voice_id}}
            wire_limit = _MAX_WIRE

        # Network errors belong to the caller. Do not translate or retry them.
        raw = post(url, payload, headers, wire_limit)
        if not isinstance(raw, bytes) or not raw or len(raw) > wire_limit:
            raise CloudError()
        try:
            pcm = raw if self.provider == "fish" else _qwen_pcm(raw, limit)
            return _wav(pcm, limit)
        except (ValueError, RecursionError):
            # Avoid retaining the JSON/base64/Unicode exception as __context__.
            pass
        raise CloudError()
