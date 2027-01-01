from __future__ import annotations

import base64
import json
import os
import unittest
from unittest.mock import patch

from runtime.agent import AgentError
from runtime.media_understanding import run_media_understanding


def valid_payload() -> dict[str, object]:
    image = base64.b64encode(b"fake-jpeg-bytes").decode("ascii")
    return {
        "provider": "openai",
        "context": "项目主题：城市生活",
        "frames": [{"timestampMs": 1250, "dataUrl": f"data:image/jpeg;base64,{image}"}],
    }


class MediaUnderstandingValidationTests(unittest.TestCase):
    def test_rejects_empty_frames(self) -> None:
        payload = valid_payload()
        payload["frames"] = []
        with self.assertRaises(AgentError) as raised:
            run_media_understanding(payload)
        self.assertEqual(raised.exception.code, "invalid_frames")

    def test_rejects_remote_image_urls(self) -> None:
        payload = valid_payload()
        payload["frames"] = [{"timestampMs": 0, "dataUrl": "https://example.com/frame.jpg"}]
        with self.assertRaises(AgentError) as raised:
            run_media_understanding(payload)
        self.assertEqual(raised.exception.code, "invalid_frame_image")

    def test_rejects_too_many_frames(self) -> None:
        payload = valid_payload()
        payload["frames"] = payload["frames"] * 7
        with self.assertRaises(AgentError) as raised:
            run_media_understanding(payload)
        self.assertEqual(raised.exception.code, "invalid_frames")


class MediaUnderstandingExecutionTests(unittest.TestCase):
    def test_sends_images_and_returns_structured_unapplied_analysis(self) -> None:
        analysis = {
            "shotSummary": "一名行人穿过街道。",
            "subjects": ["行人"],
            "actions": ["行走"],
            "visualDetails": ["街道", "自然光"],
            "narrativeRoles": ["atmosphere"],
            "confidence": 0.82,
            "evidence": ["画面中可见行人和道路。"],
            "shotLanguage": {
                "shotScale": "wide",
                "cameraMovement": "unknown",
                "actionPhase": "developing",
                "motionDirection": "left-to-right",
            },
        }

        class Response:
            def __enter__(self) -> Response:
                return self

            def __exit__(self, *_args: object) -> None:
                return None

            def read(self) -> bytes:
                payload = {"choices": [{"message": {"content": json.dumps(analysis, ensure_ascii=False)}}]}
                return json.dumps(payload).encode("utf-8")

        with patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}, clear=True):
            with patch(
                "runtime.media_understanding.urllib.request.urlopen",
                return_value=Response(),
            ) as urlopen:
                result = run_media_understanding(valid_payload())

        request = urlopen.call_args.args[0]
        body = json.loads(request.data.decode("utf-8"))
        user_content = body["messages"][1]["content"]
        self.assertTrue(any(item.get("type") == "image_url" for item in user_content))
        self.assertEqual(result["analysis"]["shotSummary"], analysis["shotSummary"])
        self.assertEqual(result["frameTimestampsMs"], [1250])
        self.assertFalse(result["applied"])

    def test_rejects_invalid_shot_language_enum(self) -> None:
        payload = valid_payload()
        analysis = {
            "shotSummary": "test", "subjects": [], "actions": [], "visualDetails": [],
            "narrativeRoles": ["unknown"], "confidence": 0.5, "evidence": [],
            "shotLanguage": {
                "shotScale": "cinematic", "cameraMovement": "unknown",
                "actionPhase": "unknown", "motionDirection": "unknown",
            },
        }

        class Response:
            def __enter__(self) -> Response:
                return self

            def __exit__(self, *_args: object) -> None:
                return None

            def read(self) -> bytes:
                body = {"choices": [{"message": {"content": json.dumps(analysis)}}]}
                return json.dumps(body).encode("utf-8")

        with patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}, clear=True):
            with patch(
                "runtime.media_understanding.urllib.request.urlopen",
                return_value=Response(),
            ):
                with self.assertRaises(AgentError) as raised:
                    run_media_understanding(payload)
        self.assertEqual(raised.exception.code, "invalid_shot_language")

    def test_rejects_invalid_narrative_role(self) -> None:
        payload = valid_payload()
        analysis = {
            "shotSummary": "test", "subjects": [], "actions": [], "visualDetails": [],
            "narrativeRoles": ["viral"], "confidence": 0.5, "evidence": [],
            "shotLanguage": {
                "shotScale": "unknown", "cameraMovement": "unknown",
                "actionPhase": "unknown", "motionDirection": "unknown",
            },
        }

        class Response:
            def __enter__(self) -> Response:
                return self

            def __exit__(self, *_args: object) -> None:
                return None

            def read(self) -> bytes:
                payload = {"choices": [{"message": {"content": json.dumps(analysis)}}]}
                return json.dumps(payload).encode("utf-8")

        with patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}, clear=True):
            with patch(
                "runtime.media_understanding.urllib.request.urlopen",
                return_value=Response(),
            ):
                with self.assertRaises(AgentError) as raised:
                    run_media_understanding(payload)
        self.assertEqual(raised.exception.code, "invalid_analysis_role")


if __name__ == "__main__":
    unittest.main()
