from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
import uuid
from dataclasses import dataclass
from typing import Any

MAX_PROMPT_LENGTH = 8_000
MAX_CONTEXT_LENGTH = 16_000
REQUEST_TIMEOUT_SECONDS = 90
_AUTHENTICATED_PROVIDERS: set[str] = set()


class AgentError(Exception):
    def __init__(self, code: str, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


@dataclass(frozen=True)
class Provider:
    id: str
    name: str
    model: str
    authenticated: bool | None
    credential_configured: bool
    executable: bool
    capabilities: tuple[str, ...] = ("text-generation",)


def _authentication_status(
    provider_id: str, credential_configured: bool
) -> bool | None:
    if not credential_configured:
        return False
    return True if provider_id in _AUTHENTICATED_PROVIDERS else None


def list_providers() -> list[dict[str, Any]]:
    providers = (
        Provider(
            id="anthropic",
            name="Anthropic API",
            model=os.environ.get(
                "AI_CONTENT_STUDIO_ANTHROPIC_MODEL", "claude-sonnet-5-5"
            ),
            authenticated=_authentication_status(
                "anthropic", bool(os.environ.get("ANTHROPIC_API_KEY"))
            ),
            credential_configured=bool(os.environ.get("ANTHROPIC_API_KEY")),
            executable=bool(os.environ.get("ANTHROPIC_API_KEY")),
        ),
        Provider(
            id="openai",
            name="OpenAI API",
            model=os.environ.get("AI_CONTENT_STUDIO_OPENAI_MODEL", "gpt-6.2-sol"),
            authenticated=_authentication_status(
                "openai", bool(os.environ.get("OPENAI_API_KEY"))
            ),
            credential_configured=bool(os.environ.get("OPENAI_API_KEY")),
            executable=bool(os.environ.get("OPENAI_API_KEY")),
        ),
    )
    return [
        {
            "id": provider.id,
            "name": provider.name,
            "installed": True,
            "authenticated": provider.authenticated,
            "credentialConfigured": provider.credential_configured,
            "capabilities": list(provider.capabilities),
            "executable": provider.executable,
            "model": provider.model,
        }
        for provider in providers
    ]


def _validate_request(payload: Any) -> tuple[str, str, str]:
    if not isinstance(payload, dict):
        raise AgentError("invalid_request", "请求内容必须是 JSON 对象。")

    prompt = payload.get("prompt")
    if not isinstance(prompt, str) or not prompt.strip():
        raise AgentError("invalid_prompt", "请先输入创作目标或修改要求。")
    if len(prompt) > MAX_PROMPT_LENGTH:
        raise AgentError("prompt_too_long", "单次对话内容不能超过 8000 个字符。")

    context = payload.get("context", "")
    if context is None:
        context = ""
    if not isinstance(context, str):
        raise AgentError("invalid_context", "选中内容上下文必须是文本。")
    if len(context) > MAX_CONTEXT_LENGTH:
        raise AgentError("context_too_long", "选中内容不能超过 16000 个字符。")

    provider = payload.get("provider") or os.environ.get(
        "AI_CONTENT_STUDIO_PROVIDER", ""
    )
    if not isinstance(provider, str) or provider not in {"anthropic", "openai"}:
        raise AgentError(
            "provider_required",
            "请在本地 Runtime 中配置 Anthropic 或 OpenAI Provider。",
            409,
        )
    return provider, prompt.strip(), context


def _request_anthropic(prompt: str, context: str) -> tuple[str, str]:
    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        raise AgentError(
            "provider_not_configured",
            "Anthropic API Key 尚未配置。请设置 ANTHROPIC_API_KEY 后重启桌面应用。",
            409,
        )

    model = os.environ.get("AI_CONTENT_STUDIO_ANTHROPIC_MODEL", "claude-sonnet-5-5")
    user_content = prompt
    if context:
        user_content = "以下是当前项目与选中内容上下文，请将其作为创作背景：\n" + context + "\n\n用户请求：\n" + prompt

    body = json.dumps(
        {
            "model": model,
            "max_tokens": 2_048,
            "system": (
                "你是 AI Content Studio 的创作 Agent。帮助用户研究、构思和修改视频内容。"
                "严格区分事实、推断与待核验信息，不得伪造来源。当前接口只负责对话建议，"
                "不得声称已修改项目、检索本地素材或执行渲染。使用用户的语言回答。"
            ),
            "messages": [{"role": "user", "content": user_content}],
        }
    ).encode("utf-8")
    request = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=body,
        headers={
            "content-type": "application/json",
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(
            request, timeout=REQUEST_TIMEOUT_SECONDS
        ) as response:
            result = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        if error.code in {401, 403}:
            raise AgentError(
                "provider_auth_failed",
                "Anthropic Provider 认证失败，请检查 API Key。",
                401,
            ) from error
        if error.code == 429:
            raise AgentError(
                "provider_rate_limited",
                "Anthropic 请求频率受限，请稍后重试。",
                429,
            ) from error
        raise AgentError(
            "provider_request_failed",
            "Anthropic 服务暂时无法完成请求。",
            502,
        ) from error
    except (urllib.error.URLError, TimeoutError):
        raise AgentError(
            "provider_unreachable",
            "无法连接 Anthropic 服务，请检查网络后重试。",
            502,
        ) from None

    text = "\n".join(
        block.get("text", "")
        for block in result.get("content", [])
        if isinstance(block, dict) and block.get("type") == "text"
    ).strip()
    if not text:
        raise AgentError("empty_provider_response", "Anthropic 返回了空内容，请重试。", 502)
    return model, text


def _request_openai(prompt: str, context: str) -> tuple[str, str]:
    api_key = os.environ.get("OPENAI_API_KEY")
    if not api_key:
        raise AgentError(
            "provider_not_configured",
            "OpenAI API Key 尚未配置。请设置 OPENAI_API_KEY 后重启桌面应用。",
            409,
        )

    model = os.environ.get("AI_CONTENT_STUDIO_OPENAI_MODEL", "gpt-6.2-sol")
    user_content = prompt
    if context:
        user_content = "以下是当前项目与选中内容上下文，请将其作为创作背景：\n" + context + "\n\n用户请求：\n" + prompt

    body = json.dumps(
        {
            "model": model,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "你是 AI Content Studio 的创作 Agent。帮助用户研究、构思和修改视频内容。"
                        "严格区分事实、推断与待核验信息，不得伪造来源。当前接口只负责对话建议，"
                        "不得声称已修改项目、检索本地素材或执行渲染。使用用户的语言回答。"
                    ),
                },
                {"role": "user", "content": user_content},
            ],
        }
    ).encode("utf-8")
    request = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=body,
        headers={
            "content-type": "application/json",
            "authorization": "Bearer " + api_key,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(
            request, timeout=REQUEST_TIMEOUT_SECONDS
        ) as response:
            result = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        if error.code in {401, 403}:
            raise AgentError(
                "provider_auth_failed",
                "OpenAI Provider 认证失败，请检查 API Key。",
                401,
            ) from error
        if error.code == 429:
            raise AgentError(
                "provider_rate_limited",
                "OpenAI 请求频率受限，请稍后重试。",
                429,
            ) from error
        raise AgentError(
            "provider_request_failed",
            "OpenAI 服务暂时无法完成请求。",
            502,
        ) from error
    except (urllib.error.URLError, TimeoutError):
        raise AgentError(
            "provider_unreachable",
            "无法连接 OpenAI 服务，请检查网络后重试。",
            502,
        ) from None

    choices = result.get("choices", [])
    message = choices[0].get("message", {}) if choices else {}
    text = message.get("content", "") if isinstance(message, dict) else ""
    if not isinstance(text, str) or not text.strip():
        raise AgentError("empty_provider_response", "OpenAI 返回了空内容，请重试。", 502)
    return model, text.strip()


def run_agent(payload: Any) -> dict[str, Any]:
    provider, prompt, context = _validate_request(payload)
    request_id = str(uuid.uuid4())
    if provider == "anthropic":
        model, message = _request_anthropic(prompt, context)
    else:
        model, message = _request_openai(prompt, context)
    _AUTHENTICATED_PROVIDERS.add(provider)

    return {
        "requestId": request_id,
        "status": "completed",
        "provider": provider,
        "model": model,
        "assistantMessage": message,
        "applied": False,
    }
