from __future__ import annotations

import json
import os
import unittest
from unittest.mock import patch

from runtime.agent import AgentError, list_providers, run_agent


class FakeResponse:
    def __init__(self, payload: dict[str, object]) -> None:
        self.payload = payload

    def __enter__(self) -> FakeResponse:
        return self

    def __exit__(self, *_args: object) -> None:
        return None

    def read(self) -> bytes:
        return json.dumps(self.payload).encode("utf-8")


class ProviderRegistryTests(unittest.TestCase):
    def test_reports_api_adapters_without_exposing_credentials(self) -> None:
        with patch.dict(os.environ, {"OPENAI_API_KEY": "secret-value"}, clear=True):
            with patch("runtime.agent._AUTHENTICATED_PROVIDERS", set()):
                providers = list_providers()

        self.assertEqual(
            [provider["id"] for provider in providers], ["anthropic", "openai"]
        )
        self.assertFalse(providers[0]["authenticated"])
        self.assertIsNone(providers[1]["authenticated"])
        self.assertFalse(providers[0]["credentialConfigured"])
        self.assertTrue(providers[1]["credentialConfigured"])
        self.assertTrue(providers[1]["executable"])
        self.assertNotIn("secret-value", json.dumps(providers))

    def test_requires_prompt(self) -> None:
        with self.assertRaises(AgentError) as raised:
            run_agent({"provider": "openai", "prompt": " "})

        self.assertEqual(raised.exception.code, "invalid_prompt")

    def test_rejects_oversized_context(self) -> None:
        with self.assertRaises(AgentError) as raised:
            run_agent(
                {
                    "provider": "openai",
                    "prompt": "review this",
                    "context": "x" * 16_001,
                }
            )

        self.assertEqual(raised.exception.code, "context_too_long")

    def test_requires_an_explicit_supported_provider(self) -> None:
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(AgentError) as raised:
                run_agent({"prompt": "help me"})

        self.assertEqual(raised.exception.code, "provider_required")


class AgentExecutionTests(unittest.TestCase):
    def test_executes_openai_request_and_returns_unapplied_suggestion(self) -> None:
        response = FakeResponse(
            {"choices": [{"message": {"content": "建议先明确核心观点。"}}]}
        )
        with patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}, clear=True):
            with patch(
                "runtime.agent.urllib.request.urlopen", return_value=response
            ) as urlopen:
                result = run_agent(
                    {
                        "provider": "openai",
                        "prompt": "帮我梳理视频观点",
                        "context": "主题：注意力",
                    }
                )

        request = urlopen.call_args.args[0]
        request_body = json.loads(request.data.decode("utf-8"))
        self.assertEqual(request.full_url, "https://api.openai.com/v1/chat/completions")
        self.assertEqual(request.headers["Authorization"], "Bearer test-key")
        self.assertIn("主题：注意力", request_body["messages"][1]["content"])
        self.assertEqual(result["assistantMessage"], "建议先明确核心观点。")
        self.assertFalse(result["applied"])
        self.assertEqual(result["status"], "completed")

    def test_executes_anthropic_request(self) -> None:
        response = FakeResponse(
            {"content": [{"type": "text", "text": "先核对证据。"}]}
        )
        with patch.dict(os.environ, {"ANTHROPIC_API_KEY": "test-key"}, clear=True):
            with patch(
                "runtime.agent.urllib.request.urlopen", return_value=response
            ) as urlopen:
                result = run_agent(
                    {"provider": "anthropic", "prompt": "检查论据", "context": ""}
                )

        request = urlopen.call_args.args[0]
        self.assertEqual(request.full_url, "https://api.anthropic.com/v1/messages")
        self.assertEqual(request.headers["X-api-key"], "test-key")
        self.assertEqual(result["assistantMessage"], "先核对证据。")

    def test_marks_provider_authenticated_after_a_successful_request(self) -> None:
        response = FakeResponse(
            {"choices": [{"message": {"content": "已完成验证。"}}]}
        )
        with patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}, clear=True):
            with patch("runtime.agent._AUTHENTICATED_PROVIDERS", set()):
                with patch(
                    "runtime.agent.urllib.request.urlopen", return_value=response
                ):
                    run_agent({"provider": "openai", "prompt": "验证连接"})

                provider = next(
                    item for item in list_providers() if item["id"] == "openai"
                )

        self.assertTrue(provider["authenticated"])

    def test_does_not_call_provider_without_credentials(self) -> None:
        with patch.dict(os.environ, {}, clear=True):
            with patch("runtime.agent.urllib.request.urlopen") as urlopen:
                with self.assertRaises(AgentError) as raised:
                    run_agent({"provider": "openai", "prompt": "hello"})

        self.assertEqual(raised.exception.code, "provider_not_configured")
        urlopen.assert_not_called()


if __name__ == "__main__":
    unittest.main()
