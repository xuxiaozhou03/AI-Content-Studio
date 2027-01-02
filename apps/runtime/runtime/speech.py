from __future__ import annotations

import base64
import json
import os
import urllib.error
import urllib.request
from typing import Any

from .agent import AgentError

MAX_TEXT_LENGTH = 4_096
MAX_INSTRUCTIONS_LENGTH = 1_000
MAX_AUDIO_BYTES = 15 * 1024 * 1024
ALLOWED_VOICES = {
    "alloy", "ash", "ballad", "coral", "echo", "fable", "onyx",
    "nova", "sage", "shimmer", "verse", "marin", "cedar",
}


def generate_speech(payload: Any) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise AgentError("invalid_request", "语音生成请求必须是 JSON 对象。")
    text = payload.get("text")
    voice = payload.get("voice", "marin")
    instructions = payload.get("instructions", "")
    if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT_LENGTH:
        raise AgentError("invalid_text", "配音文本不能为空，且不能超过 4096 个字符。")
    if not isinstance(voice, str) or voice not in ALLOWED_VOICES:
        raise AgentError("invalid_voice", "所选语音不受支持。")
    if not isinstance(instructions, str) or len(instructions) > MAX_INSTRUCTIONS_LENGTH:
        raise AgentError("invalid_instructions", "语音风格说明不能超过 1000 个字符。")
    api_key = os.environ.get("OPENAI_API_KEY")
    if not api_key:
        raise AgentError("provider_not_configured", "OpenAI API Key 尚未配置。", 409)

    body = json.dumps({
        "model": os.environ.get("AI_CONTENT_STUDIO_TTS_MODEL", "gpt-4o-mini-tts"),
        "voice": voice,
        "input": text.strip(),
        "instructions": instructions.strip() or "Use natural, clear Mandarin Chinese narration. Keep a steady, conversational pace and pronounce the text faithfully.",
        "response_format": "mp3",
    }).encode("utf-8")
    request = urllib.request.Request(
        "https://api.openai.com/v1/audio/speech",
        data=body,
        headers={
            "content-type": "application/json",
            "authorization": "Bearer " + api_key,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            audio = response.read(MAX_AUDIO_BYTES + 1)
    except urllib.error.HTTPError as error:
        if error.code in {401, 403}:
            raise AgentError("provider_auth_failed", "OpenAI 语音服务认证失败，请检查 API Key。", 401) from error
        if error.code == 429:
            raise AgentError("provider_rate_limited", "OpenAI 语音请求频率受限，请稍后重试。", 429) from error
        raise AgentError("speech_generation_failed", "OpenAI 语音服务暂时无法完成请求。", 502) from error
    except (urllib.error.URLError, TimeoutError):
        raise AgentError("provider_unreachable", "无法连接 OpenAI 语音服务，请检查网络后重试。", 502) from None

    if not audio or len(audio) > MAX_AUDIO_BYTES:
        raise AgentError("invalid_audio_response", "语音服务返回的音频为空或超过 15 MB。", 502)
    return {
        "status": "completed",
        "provider": "openai",
        "model": os.environ.get("AI_CONTENT_STUDIO_TTS_MODEL", "gpt-4o-mini-tts"),
        "voice": voice,
        "format": "mp3",
        "audioBase64": base64.b64encode(audio).decode("ascii"),
        "sizeBytes": len(audio),
    }
