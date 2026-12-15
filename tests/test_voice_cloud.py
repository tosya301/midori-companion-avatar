"""In-memory fixtures for voice_cloud. No network, files or provider credentials."""

import base64
import io
import json
import unittest
from unittest.mock import Mock, patch
import wave

from voice_cloud import CloudError, CloudVoice

FISH = ("fish", "s3-pro-free", "a0" * 16, "", " example-only ")
QWEN = ("qwen", "qwen-audio-3.1-tts-flash", "Mock:voice-1.2_x", "ws-test34", "example-only")
TEXT = "可展示的回复。"
PCM = b"\x00\x10\xff\xff\x00\x80\xff\x7f"
MAX_AUDIO = len(PCM) + 44


def frame(**output):
    return b"data: " + json.dumps({"output": output}).encode() + b"\n\n"


def chunk(data):
    return frame(type="sentence-synthesis", audio={"data": base64.b64encode(data).decode()})


STOP = frame(type="sentence-end", finish_reason="stop")
DONE = b"data: [DONE]\n\n"


class VoiceTests(unittest.TestCase):
    def assert_wav(self, data):
        self.assertIs(type(data), bytes)
        self.assertEqual(len(data), MAX_AUDIO)
        self.assertEqual(int.from_bytes(data[4:8], "little"), len(data) - 8)
        self.assertEqual(int.from_bytes(data[40:44], "little"), len(PCM))
        with wave.open(io.BytesIO(data)) as audio:
            self.assertEqual(audio.getparams()[:5], (1, 2, 44100, len(PCM) // 2, "NONE"))
            self.assertEqual(audio.readframes(audio.getnframes()), PCM)

    def reject(self, config, body, max_audio=MAX_AUDIO):
        post = Mock(return_value=body)
        with self.assertRaises(CloudError) as caught:
            CloudVoice(*config).synthesize(TEXT, post, max_audio)
        post.assert_called_once()
        self.assertEqual(caught.exception.code, "voice_response")
        self.assertEqual(str(caught.exception), "voice_response")
        self.assertIsNone(caught.exception.__context__)

    def test_fish_exact_request_and_wav(self):
        for model in ("s3-pro-free", "s3-pro", "drama-3"):
            voice = CloudVoice("fish", model, *FISH[2:])
            self.assertEqual((voice.provider, voice.model), ("fish", model))
            post = Mock(return_value=PCM)
            self.assert_wav(voice.synthesize(TEXT, post, MAX_AUDIO))
            post.assert_called_once_with(
                "https://api.fish.audio/v1/tts",
                {"text": TEXT, "reference_id": FISH[2], "format": "pcm", "sample_rate": 44100,
                 "latency": "normal"},
                {"Authorization": "Bearer example-only", "Content-Type": "application/json", "model": model},
                len(PCM))

    def test_key_only_fish_and_default_workspace_qwen(self):
        post = Mock(return_value=PCM)
        self.assert_wav(CloudVoice(*FISH[:2], "", "", FISH[4]).synthesize(TEXT, post, MAX_AUDIO))
        self.assertNotIn("reference_id", post.call_args.args[1])
        post = Mock(return_value=chunk(PCM) + STOP)
        self.assert_wav(CloudVoice(*QWEN[:3], "llm-abc123", QWEN[4]).synthesize(TEXT, post, MAX_AUDIO))
        self.assertTrue(post.call_args.args[0].startswith("https://llm-abc123.cn-beijing.maas.aliyuncs.com/"))
        with self.assertRaisesRegex(CloudError, "voice_id"):
            CloudVoice(*QWEN[:2], "", *QWEN[3:])
        for invalid in ("llm-", "llm-" + "x"*60, "llm-a.b", "llm-A", "llm-x/"):
            with self.assertRaisesRegex(CloudError, "voice_workspace"):
                CloudVoice(*QWEN[:3], invalid, QWEN[4])

    def test_qwen_exact_request_and_wav(self):
        raw = (b"\xef\xbb\xbf: heartbeat\n\nid: 1\nevent: result\ndata: {\ndata: "
               b'\"output\": {\"type\": \"sentence-begin\", \"finish_reason\": \"null\"}}\n\n'
               + chunk(PCM[:1]) + chunk(PCM[1:]) + STOP + DONE)
        for newline in (b"\r\n", b"\n", b"\r"):
            post = Mock(return_value=raw.replace(b"\n", newline))
            self.assert_wav(CloudVoice(*QWEN).synthesize(TEXT, post, MAX_AUDIO))
            post.assert_called_once_with(
                "https://ws-test34.cn-beijing.maas.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer",
                {"model": QWEN[1], "input": {"text": TEXT, "voice": QWEN[2],
                                             "format": "pcm", "sample_rate": 44100}},
                {"Authorization": "Bearer example-only", "Content-Type": "application/json",
                 "X-DashScope-SSE": "enable"},
                100 * 1024**2)

    def test_qwen_multiple_sentences_and_stop_carrying_audio(self):
        data = chunk(PCM[:4]) + frame(type="sentence-end", finish_reason=None)
        data += frame(type="sentence-begin") + frame(finish_reason="stop",
                                                      audio={"data": base64.b64encode(PCM[4:]).decode()})
        self.assert_wav(CloudVoice(*QWEN).synthesize(TEXT, Mock(return_value=data), MAX_AUDIO))

    def test_configuration_and_redaction(self):
        for cfg in (FISH, QWEN):
            voice = CloudVoice(*cfg)
            for sensitive in (cfg[2], cfg[3], cfg[4].strip()):
                if sensitive:
                    self.assertNotIn(sensitive, repr(voice))
            for i, code, values in (
                (0, "voice_model", ["other", None, []]),
                (1, "voice_model", [None, "", "s2.1-pro", [], "S3-PRO", QWEN[1] if cfg == FISH else FISH[1]]),
                (2, "voice_id", ["bad/name", None, "a" * 257, "_x", cfg[2] + "\n"]),
                (3, "voice_workspace", ["https://example.invalid", None, "ws-a.foo", "ws-a\r\n", "ws-" + "a" * 61]),
                (4, "voice_key", ["", None, "key\r", "a\nb", "x" * 513, "a b", "x\x00", "中文", "   "]),
            ):
                for value in values:
                    bad = list(cfg)
                    bad[i] = value
                    with self.assertRaises(CloudError) as result:
                        CloudVoice(*bad)
                    self.assertEqual(result.exception.code, code)
                    self.assertEqual(str(result.exception), code)
        for bad_id in ("A" * 32, "a" * 31, "g" * 32):
            with self.assertRaisesRegex(CloudError, "voice_id"):
                CloudVoice(*FISH[:2], bad_id, *FISH[3:])
        for cfg, workspace in ((FISH, "ws-test"), (QWEN, ""), (QWEN, "ws-ABC")):
            with self.assertRaisesRegex(CloudError, "voice_workspace"):
                CloudVoice(*cfg[:3], workspace, cfg[4])

    def test_no_call_on_invalid_input(self):
        for text, cap in (("", 8192), ("\t ", 8192), (None, 8192), ("a" * 20001, 8192),
                          ("😀" * 10001, 8192), ("\ud800", 8192), (TEXT, 45), (TEXT, None)):
            post = Mock()
            with self.assertRaisesRegex(CloudError, "voice_response"):
                CloudVoice(*QWEN).synthesize(text, post, cap)
            post.assert_not_called()

    def test_invalid_raw_response(self):
        for data in (None, "text", b"", b"\0", b"{}", b"[]", b'{"error":42}', b"Error message!",
                     b"\xef\xbb\xbf<html>", b"RIFF\0\0\0\0WAVE", b"OggS", b"ID3\0"):
            self.reject(FISH, data, 1024)
        self.reject(FISH, PCM, MAX_AUDIO - 1)
        self.reject(QWEN, chunk(PCM) + STOP, MAX_AUDIO - 1)
        self.reject(QWEN, chunk(PCM[:-1]) + STOP)

    def test_qwen_requires_whole_stream(self):
        audio = chunk(PCM)
        for data in (None, b"", audio, STOP, audio + DONE, audio + STOP[:-1],
                     audio + STOP + DONE[:-1], audio + STOP + b"data: no",
                     audio + STOP + DONE + audio, audio + STOP + STOP,
                     audio + STOP + DONE + DONE, b"\xff\xfe" + audio + STOP,
                     b"event:error\n\n" + audio + STOP, audio + b"event: error\n\n",
                     audio + STOP + b"event: error\ndata: {\n\n",
                     audio + b'data: {"error":"private"}\n\n' + STOP,
                     audio + b'data: {"error":{},"output":{}}\n\n' + STOP,
                     audio + b'data: {"usage":NaN,"output":{}}\n\n' + STOP,
                     audio + b'data: {"code":"Error","output":{}}\n\n' + STOP,
                     b"data: {private}\n\n", b"data: []\n\n", b'data: {"output":[]}\n\n',
                     b"data: " + b"[" * 8000 + b"]" * 8000 + b"\n\n",
                     audio + frame(finish_reason="length"), audio + frame(type="other") + STOP,
                     audio + frame(type="sentence-synthesis", audio={}) + STOP,
                     audio + frame(type="sentence-begin", audio={"data": "AAA="}) + STOP):
            self.reject(QWEN, data)

    def test_invalid_base64(self):
        for invalid in ("!", "AAAA!", "AA*=", "====", "AB==", "AA==AA==", 5, None, {}, [], "中文中文"):
            self.reject(QWEN, frame(type="sentence-synthesis", audio={"data": invalid}) + STOP)

    def test_boundaries_even_with_misbehaving_transport(self):
        data = chunk(PCM) + STOP
        with patch("voice_cloud._MAX_WIRE", len(data) - 1):
            self.reject(QWEN, data)
        with patch("voice_cloud._MAX_EVENT", 100):
            self.reject(QWEN, b":" + b"a" * 100 + b"\n\n" + data)
            self.reject(QWEN, b":a\n" * 51 + b"\n" + data)
        with patch("voice_cloud._MAX_PCM", len(PCM) - 2):
            self.reject(QWEN, data)
            self.reject(FISH, PCM)

    def test_post_error_is_not_caught_or_retried(self):
        for cfg in (FISH, QWEN):
            reason = ValueError("transport error")
            post = Mock(side_effect=reason)
            with self.assertRaises(ValueError) as caught:
                CloudVoice(*cfg).synthesize(TEXT, post, MAX_AUDIO)
            post.assert_called_once()
            self.assertIs(caught.exception, reason)


if __name__ == "__main__":
    unittest.main()
