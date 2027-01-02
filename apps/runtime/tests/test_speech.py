from __future__ import annotations

import base64
import io
import os
import unittest
import wave
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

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
            generate_speech({"text": "你好", "voice": "nova"})
        with self.assertRaises(AgentError):
            generate_speech({"text": "你好", "voice": "marin", "instructions": []})

    @patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"})
    @patch("runtime.speech.OpenAI")
    def test_collects_realtime_pcm_and_wraps_valid_wav(self, openai_mock) -> None:
        pcm = b"\x01\x00" * 2400
        connection = MagicMock()
        connection.recv.side_effect = [
            SimpleNamespace(type="response.output_audio.delta", delta=base64.b64encode(pcm).decode("ascii")),
            SimpleNamespace(type="response.done", response=SimpleNamespace(status="completed")),
        ]
        openai_mock.return_value.realtime.connect.return_value.__enter__.return_value = connection

        result = generate_speech({"text": "你好，欢迎来到 AI 内容工作室。", "voice": "marin"})
        audio = base64.b64decode(result["audioBase64"])

        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["provider"], "openai")
        self.assertEqual(result["model"], "gpt-realtime-2.1-mini")
        self.assertEqual(result["format"], "wav")
        self.assertEqual(result["voice"], "marin")
        self.assertEqual(result["sizeBytes"], len(audio))
        with wave.open(io.BytesIO(audio), "rb") as generated:
            self.assertEqual(generated.getnchannels(), 1)
            self.assertEqual(generated.getsampwidth(), 2)
            self.assertEqual(generated.getframerate(), 24000)
            self.assertEqual(generated.readframes(generated.getnframes()), pcm)
        response = connection.response.create.call_args.kwargs["response"]
        self.assertEqual(response["audio"]["output"]["voice"], "marin")
        self.assertEqual(response["output_modalities"], ["audio"])


if __name__ == "__main__":
    unittest.main()
