from __future__ import annotations

import base64
import io
import os
import wave
from typing import Any

from openai import OpenAI

from .agent import AgentError

MAX_TEXT_LENGTH = 4_096
MAX_INSTRUCTIONS_LENGTH = 1_000
MAX_AUDIO_BYTES = 15 * 1024 * 1024
ALLOWED_VOICES = {
    "alloy", "ash", "ballad", "coral", "echo", "sage",
    "shimmer", "verse", "marin", "cedar",
}
MODEL = "gpt-realtime-2.1-mini"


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
    if not os.environ.get("OPENAI_API_KEY"):
        raise AgentError("provider_not_configured", "OpenAI API Key 尚未配置。", 409)

    prompt = instructions.strip() or (
        "Read the supplied Mandarin Chinese text aloud exactly as written. "
        "Use a natural, clear, conversational delivery with a steady pace. "
        "Do not add, omit, or paraphrase words."
    )
    pcm = bytearray()
    try:
        client = OpenAI()
        with client.realtime.connect(model=MODEL) as connection:
            connection.response.create(
                response={
                    "output_modalities": ["audio"],
                    "audio": {"output": {"format": {"type": "audio/pcm", "rate": 24000}}},
                    "voice": voice,
                    "instructions": prompt,
                    "input": [{
                        "type": "message",
                        "role": "user",
                        "content": [{"type": "input_text", "text": text.strip()}],
                    }],
                }
            )
            while True:
                event = connection.recv()
                if event.type == "response.output_audio.delta":
                    pcm.extend(base64.b64decode(event.delta, validate=True))
                    if len(pcm) > MAX_AUDIO_BYTES - 44:
                        raise AgentError("audio_too_large", "生成的配音超过 15 MB 限制。", 502)
                elif event.type == "error":
                    message = getattr(getattr(event, "error", None), "message", None)
                    raise AgentError(
                        "speech_generation_failed",
                        message if isinstance(message, str) and message else "Realtime 语音生成失败。",
                        502,
                    )
                elif event.type == "response.done":
                    if event.response.status != "completed":
                        raise AgentError("speech_generation_failed", "Realtime 语音生成未正常完成。", 502)
                    break
    except AgentError:
        raise
    except Exception:
        raise AgentError(
            "speech_provider_unreachable",
            "无法完成 OpenAI Realtime 语音生成，请检查网络、SDK 依赖和 API 权限。",
            502,
        ) from None

    if not pcm or len(pcm) % 2:
        raise AgentError("invalid_audio_response", "Realtime 未返回完整的 PCM 音频。", 502)

    wav_buffer = io.BytesIO()
    with wave.open(wav_buffer, "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(24000)
        output.writeframes(pcm)
    audio = wav_buffer.getvalue()
    if len(audio) > MAX_AUDIO_BYTES:
        raise AgentError("audio_too_large", "生成的配音超过 15 MB 限制。", 502)

    return {
        "status": "completed",
        "provider": "openai",
        "model": MODEL,
        "voice": voice,
        "format": "wav",
        "audioBase64": base64.b64encode(audio).decode("ascii"),
        "sizeBytes": len(audio),
        "sampleRate": 24000,
        "channels": 1,
    }
