from __future__ import annotations

import base64
import io
import os
import unittest
from unittest.mock import patch

from runtime.agent import AgentError
from runtime.speech import generate_speech


class SpeechGenerationTests(unittest.TestCase):
    def test_rejects_empty_or_oversized_text(self) -> None:
        with self.assertRaises(AgentError):
            generate_speech({"text": " ", "voice": "marin"})
        with self.assertRaises(AgentError):
            generate_speech({"text": "x" * 4097, "voice": "marin"})

    def test_rejects_unknown_voice_and_non_string_instructions(self) -> None:
        with self.assertRaises(AgentError):
            generate_speech({"text": "你好", "voice": "unknown"})
        with self.assertRaises(AgentError):
            generate_speech({"text": "你好", "voice": "marin", "instructions": []})

    @patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"})
    @patch("runtime.speech.urllib.request.urlopen")
    def test_returns_bounded_mp3_as_base64(self, urlopen_mock) -> None:
        audio = b"ID3" + b"\x00" * 256
        response = io.BytesIO(audio)
        response.__enter__ = lambda: response
        response.__exit__ = lambda *_args: None
        urlopen_mock.return_value = response

        result = generate_speech({"text": "你好，欢迎来到 AI 内容工作室。", "voice": "marin"})

        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["provider"], "openai")
        self.assertEqual(result["voice"], "marin")
        self.assertEqual(base64.b64decode(result["audioBase64"]), audio)
        self.assertEqual(result["sizeBytes"], len(audio))
        request = urlopen_mock.call_args.args[0]
        self.assertEqual(request.full_url, "https://api.openai.com/v1/audio/speech")


if __name__ == "__main__":
    unittest.main()
