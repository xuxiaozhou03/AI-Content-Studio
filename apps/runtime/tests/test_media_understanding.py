from __future__ import annotations

import base64
import json
import os
import unittest
from unittest.mock import patch

from runtime.agent import AgentError
from runtime.media_understanding import _system_instruction, _validate, run_media_understanding


def valid_payload() -> dict[str, object]:
    image = base64.b64encode(b"fake-jpeg-bytes").decode("ascii")
    return {
        "provider": "openai",
        "context": "项目主题：城市生活",
        "frames": [{"timestampMs": 1250, "dataUrl": f"data:image/jpeg;base64,{image}"}],
    }


class MediaUnderstandingValidationTests(unittest.TestCase):
    def test_temporal_review_prompt_does_not_treat_candidate_as_fact(self) -> None:
        prompt = _system_instruction(
            "[TEMPORAL_SEGMENT_REVIEW] candidate: 1000ms-3000ms"
        )
        self.assertIn("候选时间范围当作事实", prompt)
        self.assertIn("temporalSegments 必须返回空数组", prompt)
        self.assertIn("evidenceTimestampsMs 必须引用本次输入帧", prompt)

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
        payload["frames"] = payload["frames"] * 13
        with self.assertRaises(AgentError) as raised:
            run_media_understanding(payload)
        self.assertEqual(raised.exception.code, "invalid_frames")

    def test_accepts_twelve_ordered_frames(self) -> None:
        payload = valid_payload()
        frame = payload["frames"][0]
        payload["frames"] = [
            {"timestampMs": index * 500, "dataUrl": frame["dataUrl"]}
            for index in range(1, 13)
        ]
        provider, _context, frames = _validate(payload)
        self.assertEqual(provider, "openai")
        self.assertEqual(len(frames), 12)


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
            "temporalSegments": [],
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
            "temporalSegments": [],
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

    def test_accepts_temporal_segment_with_matching_keyframe_evidence(self) -> None:
        payload = valid_payload()
        image = payload["frames"][0]["dataUrl"]
        payload["frames"] = [
            {"timestampMs": 1000, "dataUrl": image},
            {"timestampMs": 2000, "dataUrl": image},
        ]
        analysis = {
            "shotSummary": "人物起身并走向门口。",
            "subjects": ["人物"], "actions": ["起身", "行走"],
            "visualDetails": [], "narrativeRoles": ["transition"],
            "confidence": 0.8, "evidence": ["两帧可见人物姿态变化。"],
            "shotLanguage": {
                "shotScale": "medium", "cameraMovement": "unknown",
                "actionPhase": "developing", "motionDirection": "unknown",
            },
            "temporalSegments": [{
                "startMs": 1000, "endMs": 2000, "action": "人物从坐姿起身",
                "actionPhase": "developing", "confidence": 0.76,
                "evidenceTimestampsMs": [1000, 2000], "whyUseful": "动作变化可作为转场衔接。",
            }],
        }

        class Response:
            def __enter__(self) -> Response:
                return self
            def __exit__(self, *_args: object) -> None:
                return None
            def read(self) -> bytes:
                body = {"choices": [{"message": {"content": json.dumps(analysis, ensure_ascii=False)}}]}
                return json.dumps(body).encode("utf-8")

        with patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}, clear=True):
            with patch("runtime.media_understanding.urllib.request.urlopen", return_value=Response()):
                result = run_media_understanding(payload)
        self.assertEqual(result["analysis"]["temporalSegments"][0]["startMs"], 1000)

    def test_rejects_temporal_segment_with_unprovided_evidence_timestamp(self) -> None:
        payload = valid_payload()
        image = payload["frames"][0]["dataUrl"]
        payload["frames"] = [
            {"timestampMs": 1000, "dataUrl": image},
            {"timestampMs": 2000, "dataUrl": image},
        ]
        analysis = {
            "shotSummary": "人物移动。", "subjects": [], "actions": [],
            "visualDetails": [], "narrativeRoles": ["unknown"],
            "confidence": 0.5, "evidence": [],
            "shotLanguage": {
                "shotScale": "unknown", "cameraMovement": "unknown",
                "actionPhase": "unknown", "motionDirection": "unknown",
            },
            "temporalSegments": [{
                "startMs": 1000, "endMs": 2000, "action": "人物移动",
                "actionPhase": "developing", "confidence": 0.5,
                "evidenceTimestampsMs": [1500], "whyUseful": "动作衔接",
            }],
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
            with patch("runtime.media_understanding.urllib.request.urlopen", return_value=Response()):
                with self.assertRaises(AgentError) as raised:
                    run_media_understanding(payload)
        self.assertEqual(raised.exception.code, "invalid_temporal_segment")

    def test_final_render_review_prompt_limits_claims_to_sampled_frames(self) -> None:
        from runtime.media_understanding import _system_instruction

        prompt = _system_instruction(
            "[FINAL_RENDER_REVIEW]脚本：开场是人物走进办公室。"
        )
        self.assertIn("最终渲染成片", prompt)
        self.assertIn("[confirmed]", prompt)
        self.assertIn("[possible]", prompt)
        self.assertIn("temporalSegments 必须为空数组", prompt)
        self.assertIn("不得", prompt)

    def test_rejects_invalid_narrative_role(self) -> None:
        payload = valid_payload()
        analysis = {
            "shotSummary": "test", "subjects": [], "actions": [], "visualDetails": [],
            "narrativeRoles": ["viral"], "confidence": 0.5, "evidence": [],
            "shotLanguage": {
                "shotScale": "unknown", "cameraMovement": "unknown",
                "actionPhase": "unknown", "motionDirection": "unknown",
            },
            "temporalSegments": [],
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
