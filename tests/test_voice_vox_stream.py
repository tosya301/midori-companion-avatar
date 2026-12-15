"""Exercise both Vox pipe formats in isolated processes, without a model or network."""
import io
from pathlib import Path
import struct
import subprocess
import sys
import unittest
from unittest import mock
import wave

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import voice_vox as vox

# A tiny deterministic engine exercises the real worker loop, including flushing.
# The gated model cannot finish until the client has seen its first PCM packet.
ENGINE = r'''
import os, struct, sys, threading
from types import SimpleNamespace
sys.path.insert(0, sys.argv[1])
import voice_vox

class Samples:
    def __init__(self, pcm):
        self.pcm = pcm
        self.size = len(pcm) // 2
    def reshape(self, *_): return self
    def __mul__(self, value): return self
    def clip(self, *_): return self
    def astype(self, fmt):
        assert fmt == '<i2'
        return self
    def tobytes(self): return self.pcm
    def any(self): return any(self.pcm)

class Engine:
    tts_model = SimpleNamespace(sample_rate=48000)
    @classmethod
    def from_pretrained(cls, model, **kw):
        assert model == sys.argv[1]
        assert kw == dict(load_denoiser=False, optimize=False, local_files_only=True, device='cpu')
        return cls()
    def generate_streaming(self, text, **kw):
        assert kw == dict(reference_wav_path=None, cfg_value=2.0, inference_timesteps=10,
                          normalize=False, denoise=False, retry_badcase=False)
        if text == 'gated':
            timer = threading.Timer(4, os._exit, [8])
            timer.daemon = True
            timer.start()
            yield Samples(b'\x02\x01')
            assert sys.stdin.buffer.readline() == b'next\n'
            timer.cancel()
        if text == 'silent':
            yield Samples(b'\x00\x00')
            return
        yield Samples(b'\xff\xfe' * 9601)

sys.modules['voxcpm'] = SimpleNamespace(VoxCPM=Engine)
sys.modules['numpy'] = SimpleNamespace(asarray=lambda x:x, rint=lambda x:x,
                                      isfinite=lambda x:True, all=bool)
voice_vox.run_worker(*sys.argv[1:])
'''


def read_pcm(blob):
    with wave.open(io.BytesIO(blob), 'rb') as wav:
        assert (wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) == (48000, 1, 2)
        return wav.readframes(wav.getnframes())


class VoxStreamTests(unittest.TestCase):
    def setUp(self):
        self.voice = vox.Vox(sys.executable, str(ROOT), 'cpu', '')
        self.assertEqual(self.voice.command[-1], '--pcm')
        self.voice.command[4:5] = ['-c', ENGINE]
        self.addCleanup(self.voice.close)

    def test_flush_packet_bounds_complete_wav_and_worker_reuse(self):
        packets = []

        def accept(packet):
            packets.append(packet)
            if len(packets) == 1:
                with self.assertRaises(BlockingIOError):
                    self.voice.synthesize('busy')
                self.voice.child.stdin.write(b'next\n')
                self.voice.child.stdin.flush()

        result = self.voice.synthesize_stream('gated', accept)
        self.assertEqual([len(p) for p in packets], [2, 19200, 2])
        self.assertEqual(read_pcm(result), b''.join(packets))
        child = self.voice.child
        self.assertEqual(read_pcm(self.voice.synthesize('ordinary')), b'\xff\xfe' * 9601)
        self.assertIs(self.voice.child, child)

    def test_running_legacy_server_still_receives_one_length_prefixed_wav(self):
        legacy = self.voice.command[:-1]
        data = subprocess.run(legacy, input=b'"ordinary"\n', capture_output=True, timeout=6, check=True).stdout
        self.assertEqual(struct.unpack('!I', data[:4])[0], len(data) - 4)
        self.assertEqual(read_pcm(data[4:]), b'\xff\xfe' * 9601)

    def test_callback_failure_escapes_unchanged_and_discards_worker(self):
        for error in (BrokenPipeError(), ValueError(), RuntimeError(), KeyboardInterrupt()):
            with self.subTest(error=type(error)):
                old = []

                def cancel(packet):
                    old.append(self.voice.child)
                    raise error

                with self.assertRaises(type(error)) as caught:
                    self.voice.synthesize_stream('gated', cancel)
                self.assertIs(caught.exception, error)
                self.assertIsNotNone(old[0].poll())
                self.assertIsNone(self.voice.child)
                self.assertFalse(self.voice.lock.locked())
        self.assertEqual(read_pcm(self.voice.synthesize('ordinary')), b'\xff\xfe' * 9601)

    def test_size_guard_counts_the_header_and_rejects_silence(self):
        with mock.patch.object(vox, 'LIMIT', 44 + 19200):
            packets = []
            with self.assertRaisesRegex(ValueError, 'Local speech unavailable'):
                self.voice.synthesize_stream('ordinary', packets.append)
            self.assertEqual([len(p) for p in packets], [19200])
        with self.assertRaises(ValueError):
            self.voice.synthesize('silent')

    def test_rejects_missing_end_invalid_size_truncation_and_empty_stream(self):
        for size, data in [(2, b'xx'), (1, b'x'), (19202, b''), (2, b'x'), (0, b'')]:
            with self.subTest(size=size, payload=data):
                raw = struct.pack('!I', size) + data
                self.voice.command = [sys.executable, '-IB', '-c',
                                      f'import sys; sys.stdin.buffer.readline(); sys.stdout.buffer.write({raw!r})']
                with self.assertRaisesRegex(ValueError, 'Local speech unavailable'):
                    self.voice.synthesize('ordinary')
                self.assertIsNone(self.voice.child)

    def test_short_first_phrase_preserves_the_rest(self):
        phrase = '请先读这一句短一些的开头，'
        text = phrase + '然后接着往下读。' * 26
        parts = list(vox._segments(text))
        self.assertLessEqual(len(parts[0]), 30)
        self.assertTrue(parts[0].endswith(('。', '，')))
        self.assertEqual(''.join(parts), text)


if __name__ == '__main__':
    unittest.main()
