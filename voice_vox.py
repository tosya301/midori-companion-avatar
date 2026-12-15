"""Optional offline VoxCPM2. The host selects paths at startup, never via HTTP."""
from __future__ import annotations

from contextlib import closing, suppress
import io
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
import threading
import wave

RATE = 48000
LIMIT = 8 * 1024 * 1024
PCM_PACKET = 19200  # Up to 200 ms of mono, signed 16-bit little-endian samples.
WAV_HEADER = 44
IDLE = 120


class Vox:
    @classmethod
    def configured(cls):
        python, model = os.getenv('MIDORI_VOX_PYTHON'), os.getenv('MIDORI_VOX_MODEL')
        reference = os.getenv('MIDORI_VOX_REFERENCE', '')
        device = os.getenv('MIDORI_VOX_DEVICE', 'cpu')
        if not python or not model or not all(Path(s).is_absolute() for s in [python, model]):
            return None
        if not Path(python).is_file() or not os.access(python, os.X_OK):
            return None
        if not all((Path(model) / f).is_file() for f in ('config.json', 'audiovae.pth', 'model.safetensors')):
            return None
        if reference and not (Path(reference).is_absolute() and reference.lower().endswith('.wav') and Path(reference).is_file()):
            return None
        if not re.fullmatch(r'cpu|mps|cuda(?::\d+)?', device):
            return None
        return cls(python, model, device, reference)

    def __init__(self, python, model, device, reference):
        self.command = [python, '-I', '-B', '-u', str(Path(__file__).resolve()), model, device, reference, '--pcm']
        self.lock = threading.Lock()
        self.child = self.idle = None

    def _release(self):
        if self.idle:
            self.idle.cancel()
            self.idle = None
        child, self.child = self.child, None
        if child:
            if child.poll() is None:
                child.kill()
            child.wait(timeout=5)
            with suppress(BrokenPipeError):
                child.stdin.close()
            child.stdout.close()

    def close(self):
        child = self.child
        if child and child.poll() is None:
            child.kill()
        with self.lock:
            self._release()

    def synthesize(self, text):
        return self.synthesize_stream(text, lambda _: None)

    def synthesize_stream(self, text, on_pcm):
        """Deliver PCM as generated. Only a successful end frame commits a WAV."""
        if not callable(on_pcm):
            raise TypeError('on_pcm must be callable')
        if not self.lock.acquire(blocking=False):
            raise BlockingIOError()
        try:
            if self.idle:
                self.idle.cancel()
                self.idle = None
            with closing(self._packets(text)) as packets:
                data = _make_wav(packets, on_pcm)

            def expire():
                with self.lock:
                    if self.idle is timer:
                        self._release()
            self.idle = timer = threading.Timer(IDLE, expire)
            timer.daemon = True
            timer.start()
            return data
        except BaseException:
            # An interrupted response leaves unread frames. Never reuse its pipe.
            with suppress(OSError, subprocess.SubprocessError):
                self._release()
            raise
        finally:
            self.lock.release()

    def _packets(self, text):
        try:
            if not self.child or self.child.poll() is not None:
                self._release()
                env = {k: os.environ[k] for k in ('HOME', 'PATH', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR', 'LANG') if k in os.environ}
                env.update(HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1', MODELSCOPE_OFFLINE='1',
                           HF_HUB_DISABLE_TELEMETRY='1', TOKENIZERS_PARALLELISM='false')
                self.child = subprocess.Popen(self.command, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                              stderr=subprocess.DEVNULL, env=env)
            child = self.child
            watchdog = threading.Timer(90, child.kill)
            watchdog.daemon = True
            watchdog.start()
            try:
                child.stdin.write(json.dumps(text, ensure_ascii=False).encode() + b'\n')
                child.stdin.flush()
                total = WAV_HEADER
                audible = False
                while True:
                    length, = struct.unpack('!I', child.stdout.read(4))
                    if length == 0:
                        if not audible:
                            raise ValueError()
                        return
                    total += length
                    if length % 2 or length > PCM_PACKET or total > LIMIT:
                        raise ValueError()
                    packet = child.stdout.read(length)
                    if len(packet) != length:
                        raise ValueError()
                    audible = audible or any(packet)
                    yield packet
            finally:
                watchdog.cancel()
        except (OSError, ValueError, struct.error, subprocess.SubprocessError):
            raise ValueError('Local speech unavailable') from None


def _segments(text):
    # A short first phrase reduces prompt processing before the first packet.
    text = text.strip()
    if len(text) > 35:
        cuts = [m.end() for m in re.finditer(r'[。！？；!?，,、]|\s+', text[:30]) if m.end() >= 12]
        cut = cuts[-1] if cuts else 30
        yield text[:cut].strip()
        text = text[cut:].strip()
    for part in re.findall(r'.{1,140}(?:[。！？；!?]|$)|.{1,140}', text, re.S):
        if part.strip():
            yield part.strip()


def _make_wav(packets, on_pcm):
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as wav:
        wav.setparams((1, 2, RATE, 0, 'NONE', 'NONE'))
        for pcm in packets:
            wav.writeframesraw(pcm)
            # Keep the consumer outside the transport's error translation.
            on_pcm(pcm)
    return buf.getvalue()


def _send_response(output, chunks):
    """A uint32 network-order length and PCM per packet. Zero ends a valid turn."""
    for pcm in chunks:
        for offset in range(0, len(pcm), PCM_PACKET):
            packet = pcm[offset:offset + PCM_PACKET]
            output.write(struct.pack('!I', len(packet)))
            output.write(packet)
            output.flush()
    output.write(struct.pack('!I', 0))
    output.flush()


def run_worker(model, device, reference, mode=None):
    # Keep libraries' diagnostics off the protocol stream.
    output = os.fdopen(os.dup(sys.stdout.fileno()), 'wb')
    os.dup2(sys.stderr.fileno(), sys.stdout.fileno())
    sys.stdout = sys.stderr

    def offline(event, args):
        if event == 'subprocess.Popen' and args[1] == ['ffmpeg', '-version']:
            return
        if event == 'subprocess.Popen' and args[1] in (['lscpu'], ['uname', '-p']):
            raise OSError('Optional CPU probe unavailable')
        if event in ('socket.connect', 'socket.bind', 'socket.sendto', 'socket.getaddrinfo',
                     'socket.gethostbyname', 'socket.gethostbyaddr', 'subprocess.Popen', 'os.system'):
            raise RuntimeError('Offline speech only')
    sys.addaudithook(offline)
    if not Path(model).is_absolute() or not Path(model).is_dir():
        raise ValueError()
    if reference:
        with wave.open(reference, 'rb') as wav:
            if not 0 < wav.getnframes() <= wav.getframerate() * 60 or wav.getnchannels() not in (1, 2):
                raise ValueError()
    import numpy as np
    from voxcpm import VoxCPM
    engine = VoxCPM.from_pretrained(model, load_denoiser=False, optimize=False, local_files_only=True, device=device)
    if engine.tts_model.sample_rate != RATE:
        raise ValueError()

    def generate(text):
        total = WAV_HEADER
        for part in _segments(text):
            samples = engine.generate_streaming(text=part, reference_wav_path=reference or None,
                cfg_value=2.0, inference_timesteps=10, normalize=False, denoise=False, retry_badcase=False)
            audible = False
            for chunk in samples:
                values = np.asarray(chunk).reshape(-1)
                total += values.size * 2
                if total > LIMIT or not np.all(np.isfinite(values)):
                    raise ValueError()
                pcm = np.rint(values * 32768).clip(-32768, 32767).astype('<i2')
                audible = audible or bool(pcm.any())
                yield pcm.tobytes()
            if not audible:
                raise ValueError()

    for line in sys.stdin.buffer:
        text = json.loads(line)
        if not isinstance(text, str) or not 0 < len(text) <= 20000 or not text.strip():
            raise ValueError()
        if mode == '--pcm':
            _send_response(output, generate(text))
        else:
            # A still-running pre-stream server can start a new worker after an update.
            data = _make_wav(generate(text), lambda _: None)
            output.write(struct.pack('!I', len(data)))
            output.write(data)
            output.flush()


if __name__ == '__main__':
    run_worker(*sys.argv[1:])
