from __future__ import annotations

import base64
import json
import os
import re
import urllib.error
import urllib.request
import uuid
from typing import Any

from .agent import AgentError, _AUTHENTICATED_PROVIDERS, REQUEST_TIMEOUT_SECONDS

MAX_FRAMES = 12
MAX_FRAME_BYTES = 500_000
MAX_CONTEXT_LENGTH = 5_000
ROLES = {"opening", "evidence", "emotion", "transition", "ending", "atmosphere", "unknown"}
SHOT_SCALES = {"extreme-wide", "wide", "medium", "close-up", "extreme-close-up", "unknown"}
CAMERA_MOVEMENTS = {"static", "push-in", "pull-out", "pan", "tilt", "tracking", "handheld", "zoom", "unknown"}
ACTION_PHASES = {"start", "developing", "peak", "complete", "static", "unknown"}
MOTION_DIRECTIONS = {"left-to-right", "right-to-left", "toward-camera", "away-camera", "vertical", "circular", "mixed", "unknown"}


def _validate(payload: Any) -> tuple[str, str, list[dict[str, Any]]]:
    if not isinstance(payload, dict):
        raise AgentError("invalid_request", "镜头理解请求必须是 JSON 对象。")
    provider = payload.get("provider") or os.environ.get("AI_CONTENT_STUDIO_PROVIDER", "")
    if not isinstance(provider, str) or provider not in {"anthropic", "openai"}:
        raise AgentError("provider_required", "请先配置 Anthropic 或 OpenAI Provider。", 409)
    context = payload.get("context", "")
    if not isinstance(context, str) or len(context) > MAX_CONTEXT_LENGTH:
        raise AgentError("invalid_context", "镜头理解上下文无效或过长。")
    frames = payload.get("frames")
    if not isinstance(frames, list) or not 1 <= len(frames) <= MAX_FRAMES:
        raise AgentError("invalid_frames", "镜头理解需要提供 1 到 12 张关键帧。")
    validated = []
    for frame in frames:
        if not isinstance(frame, dict):
            raise AgentError("invalid_frame", "关键帧数据结构无效。")
        timestamp, data_url = frame.get("timestampMs"), frame.get("dataUrl")
        if not isinstance(timestamp, int) or isinstance(timestamp, bool) or timestamp < 0:
            raise AgentError("invalid_frame_timestamp", "关键帧时间码无效。")
        if not isinstance(data_url, str) or len(data_url) > 1_100_000:
            raise AgentError("invalid_frame_image", "关键帧图像缺失或过大。")
        match = re.fullmatch(r"data:(image/jpeg|image/png);base64,([A-Za-z0-9+/=]+)", data_url)
        if not match:
            raise AgentError("invalid_frame_image", "关键帧仅支持 JPEG 或 PNG Base64 图片。")
        try:
            image = base64.b64decode(match.group(2), validate=True)
        except (ValueError, base64.binascii.Error):
            raise AgentError("invalid_frame_image", "关键帧图片编码无效。") from None
        if not image or len(image) > MAX_FRAME_BYTES:
            raise AgentError("invalid_frame_image", "单张关键帧不能超过 750 KB。")
        validated.append({
            "timestampMs": timestamp,
            "mediaType": match.group(1),
            "imageData": match.group(2),
        })
    timestamps = [frame["timestampMs"] for frame in validated]
    if timestamps != sorted(set(timestamps)):
        raise AgentError("invalid_frame_timestamp", "关键帧时间码必须严格递增且不能重复。")
    return provider, context.strip(), validated


def _system_instruction(context: str) -> str:
    if context.startswith("[FINAL_RENDER_REVIEW]"):
        context = context.removeprefix("[FINAL_RENDER_REVIEW]").strip()
        return (
            "你正在执行最终渲染成片的视觉审查。输入帧来自已经导出的最终视频，按时间码排序，但只是稀疏抽样。"
            "请结合项目脚本上下文，检查可见画面是否大体对应镜头意图、叙事顺序是否存在明显错配、构图与视觉连续性是否有值得人工复核的问题。"
            "严格区分证据等级：evidence 每条以 [confirmed]、[possible] 或 [unknown] 开头，并引用实际输入时间码。"
            "[confirmed] 仅用于单张或多张抽样帧直接证明的事实；[possible] 用于合理但仍需播放确认的疑点；[unknown] 用于当前抽样无法判断的事项。"
            "不得根据稀疏静帧断言帧间运动、精确剪辑点、节奏、音画同步、声音质量、转场是否流畅或未提供的字幕内容。"
            "不得虚构时间范围、镜头编号或帧间动作；不要把抽样帧当作连续视频观看。"
            "shotSummary 给出总体审查结论；subjects/actions/visualDetails 只记录可见内容；narrativeRoles 可标注叙事用途；"
            "confidence 表示视觉观察把握；shotLanguage 不确定时使用 unknown；temporalSegments 必须为空数组。"
            "在 visualDetails 或 evidence 中给出可执行但不自动应用的最小修改建议，并指出建议所依据的时间码。"
            "输出与标准镜头理解相同的 JSON 字段结构。项目与脚本上下文：" + context
        )
    if context.startswith("[TEMPORAL_SEGMENT_REVIEW]"):
        context = context.removeprefix("[TEMPORAL_SEGMENT_REVIEW]").strip()
        return (
            "你正在执行视频动作片段的二阶段局部复核。只依据本次输入的 4–12 张按时间排序的密集采样帧，"
            "独立判断原候选动作是否确实可见、动作阶段变化是否有证据、哪些帧支持判断。"
            "不要把候选时间范围当作事实；若动作不成立或证据不足，temporalSegments 必须返回空数组。"
            "若成立，只输出有直接画面证据支持的宽松时间范围，startMs/endMs 必须位于输入首末帧之间，"
            "evidenceTimestampsMs 必须引用本次输入帧且位于区间内；禁止推断未采样帧中的动作细节或毫秒级边界。"
            "shotSummary 简述复核结论，actions 只写可见动作，evidence 说明支持或不支持的画面证据，"
            "confidence 表示本次复核把握。输出与标准镜头理解相同的 JSON 字段结构，"
            "shotLanguage 不确定时使用 unknown，temporalSegments 最多 8 项。项目上下文：" + context
        )
    return (
        "你是视频素材理解分析器。按最多 12 张关键帧的时间码顺序分析，只依据可见证据，"
        "区分事实与推断，不猜测人物身份、地点或画外事实。只返回 JSON 对象，字段为 "
        "shotSummary(字符串)、subjects(字符串数组)、actions(字符串数组)、"
        "visualDetails(字符串数组)、narrativeRoles(字符串数组，只能使用 "
        "opening/evidence/emotion/transition/ending/atmosphere/unknown)、"
        "confidence(0到1数字)、evidence(字符串数组)、shotLanguage(对象，包含 shotScale、cameraMovement、actionPhase、motionDirection 四个字段)、temporalSegments(数组，最多8项，每项包含 startMs、endMs、action、actionPhase、confidence、evidenceTimestampsMs、whyUseful)。shotScale 只能是 extreme-wide/wide/medium/close-up/extreme-close-up/unknown；cameraMovement 只能是 static/push-in/pull-out/pan/tilt/tracking/handheld/zoom/unknown；actionPhase 只能是 start/developing/peak/complete/static/unknown。temporalSegments 仅在至少两张不同时间码关键帧支持时给出；每段必须位于首末关键帧时间码之间，evidenceTimestampsMs 必须引用输入的关键帧时间码且落在该段内；证据不足、只有单帧时返回空数组。时间范围是基于稀疏关键帧的模型估计，不是逐帧检测或光流追踪，不要伪造毫秒级精度；不得仅凭相邻采样帧臆造未观测到的连续动作或精确动作边界。"
        + (" 项目上下文：" + context if context else "")
    )


def _call_openai(context: str, frames: list[dict[str, Any]]) -> tuple[str, str]:
    key = os.environ.get("OPENAI_API_KEY")
    if not key:
        raise AgentError("provider_not_configured", "OpenAI API Key 尚未配置。", 409)
    model = os.environ.get("AI_CONTENT_STUDIO_OPENAI_MODEL", "gpt-6.2-sol")
    content: list[dict[str, Any]] = [{"type": "text", "text": _system_instruction(context)}]
    for frame in frames:
        content.extend([
            {"type": "text", "text": f"关键帧时间码：{frame['timestampMs']} ms"},
            {"type": "image_url", "image_url": {
                "url": f"data:{frame['mediaType']};base64,{frame['imageData']}", "detail": "low"
            }},
        ])
    body = json.dumps({
        "model": model,
        "messages": [
            {"role": "system", "content": "只根据输入关键帧做谨慎的镜头分析。"},
            {"role": "user", "content": content},
        ],
    }).encode("utf-8")
    request = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions", data=body,
        headers={"content-type": "application/json", "authorization": "Bearer " + key},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
            result = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        if error.code in {401, 403}:
            raise AgentError("provider_auth_failed", "OpenAI Provider 认证失败。", 401) from error
        if error.code == 429:
            raise AgentError("provider_rate_limited", "OpenAI 请求频率受限，请稍后重试。", 429) from error
        raise AgentError("provider_request_failed", "OpenAI 镜头理解请求失败。", 502) from error
    except (urllib.error.URLError, TimeoutError):
        raise AgentError("provider_unreachable", "无法连接 OpenAI 服务。", 502) from None
    choices = result.get("choices", [])
    message = choices[0].get("message", {}) if choices else {}
    text = message.get("content", "") if isinstance(message, dict) else ""
    if not isinstance(text, str) or not text.strip():
        raise AgentError("empty_provider_response", "模型没有返回镜头理解结果。", 502)
    return model, text.strip()


def _call_anthropic(context: str, frames: list[dict[str, Any]]) -> tuple[str, str]:
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        raise AgentError("provider_not_configured", "Anthropic API Key 尚未配置。", 409)
    model = os.environ.get("AI_CONTENT_STUDIO_ANTHROPIC_MODEL", "claude-sonnet-5-5")
    content: list[dict[str, Any]] = [{"type": "text", "text": _system_instruction(context)}]
    for frame in frames:
        content.extend([
            {"type": "text", "text": f"关键帧时间码：{frame['timestampMs']} ms"},
            {"type": "image", "source": {
                "type": "base64", "media_type": frame["mediaType"], "data": frame["imageData"]
            }},
        ])
    body = json.dumps({
        "model": model, "max_tokens": 1200, "temperature": 0.1,
        "messages": [{"role": "user", "content": content}],
    }).encode("utf-8")
    request = urllib.request.Request(
        "https://api.anthropic.com/v1/messages", data=body,
        headers={
            "content-type": "application/json",
            "x-api-key": key,
            "anthropic-version": "2023-06-01",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
            result = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        if error.code in {401, 403}:
            raise AgentError("provider_auth_failed", "Anthropic Provider 认证失败。", 401) from error
        if error.code == 429:
            raise AgentError("provider_rate_limited", "Anthropic 请求频率受限，请稍后重试。", 429) from error
        raise AgentError("provider_request_failed", "Anthropic 镜头理解请求失败。", 502) from error
    except (urllib.error.URLError, TimeoutError):
        raise AgentError("provider_unreachable", "无法连接 Anthropic 服务。", 502) from None
    text = "\n".join(
        block.get("text", "") for block in result.get("content", [])
        if isinstance(block, dict) and block.get("type") == "text"
    ).strip()
    if not text:
        raise AgentError("empty_provider_response", "模型没有返回镜头理解结果。", 502)
    return model, text


def run_media_understanding(payload: Any) -> dict[str, Any]:
    provider, context, frames = _validate(payload)
    if provider == "openai":
        model, raw = _call_openai(context, frames)
    else:
        model, raw = _call_anthropic(context, frames)
    normalized = raw.strip()
    if normalized.startswith("```"):
        normalized = normalized.removeprefix("```json").removeprefix("```")
        normalized = normalized.removesuffix("```").strip()
    try:
        analysis = json.loads(normalized)
    except json.JSONDecodeError:
        raise AgentError("invalid_analysis_json", "模型返回的镜头理解结果不是有效 JSON。", 502) from None
    required = (
        "shotSummary",
        "subjects",
        "actions",
        "visualDetails",
        "narrativeRoles",
        "confidence",
        "evidence",
        "shotLanguage",
        "temporalSegments",
    )
    if not isinstance(analysis, dict) or any(key not in analysis for key in required):
        raise AgentError("incomplete_analysis", "镜头理解结果缺少必要字段。", 502)
    string_lists = ("subjects", "actions", "visualDetails", "narrativeRoles", "evidence")
    if (
        not isinstance(analysis["shotSummary"], str)
        or len(analysis["shotSummary"]) > 1_200
        or any(
            not isinstance(analysis[key], list)
            or len(analysis[key]) > 12
            or not all(isinstance(item, str) and len(item) <= 300 for item in analysis[key])
            for key in string_lists
        )
    ):
        raise AgentError("invalid_analysis_shape", "镜头理解结果字段类型无效。", 502)
    if any(role not in ROLES for role in analysis["narrativeRoles"]):
        raise AgentError("invalid_analysis_role", "镜头理解包含未知叙事用途标签。", 502)
    language = analysis["shotLanguage"]
    if (
        not isinstance(language, dict)
        or set(language) != {"shotScale", "cameraMovement", "actionPhase", "motionDirection"}
        or language.get("shotScale") not in SHOT_SCALES
        or language.get("cameraMovement") not in CAMERA_MOVEMENTS
        or language.get("actionPhase") not in ACTION_PHASES
        or language.get("motionDirection") not in MOTION_DIRECTIONS
    ):
        raise AgentError("invalid_shot_language", "镜头语言字段缺失或包含未知枚举值。", 502)
    temporal_segments = analysis["temporalSegments"]
    frame_timestamps = [frame["timestampMs"] for frame in frames]
    if not isinstance(temporal_segments, list) or len(temporal_segments) > 8:
        raise AgentError("invalid_temporal_segments", "动作片段列表无效或超过数量限制。")
    for segment in temporal_segments:
        if not isinstance(segment, dict) or set(segment) != {
            "startMs", "endMs", "action", "actionPhase", "confidence",
            "evidenceTimestampsMs", "whyUseful",
        }:
            raise AgentError("invalid_temporal_segment", "动作片段字段结构无效。")
        start_ms, end_ms = segment["startMs"], segment["endMs"]
        evidence_times = segment["evidenceTimestampsMs"]
        segment_confidence = segment["confidence"]
        if (
            not isinstance(start_ms, int) or isinstance(start_ms, bool)
            or not isinstance(end_ms, int) or isinstance(end_ms, bool)
            or len(frame_timestamps) < 2
            or start_ms < frame_timestamps[0] or end_ms > frame_timestamps[-1]
            or end_ms <= start_ms
            or not isinstance(segment["action"], str) or not segment["action"].strip()
            or len(segment["action"]) > 200
            or not isinstance(segment["actionPhase"], str)
            or segment["actionPhase"] not in ACTION_PHASES
            or not isinstance(segment_confidence, (int, float))
            or isinstance(segment_confidence, bool)
            or not 0 <= segment_confidence <= 1
            or not isinstance(evidence_times, list) or not 1 <= len(evidence_times) <= MAX_FRAMES
            or any(
                not isinstance(timestamp, int) or isinstance(timestamp, bool)
                or timestamp not in frame_timestamps or not start_ms <= timestamp <= end_ms
                for timestamp in evidence_times
            )
            or len(set(evidence_times)) != len(evidence_times)
            or not isinstance(segment["whyUseful"], str)
            or not segment["whyUseful"].strip() or len(segment["whyUseful"]) > 240
        ):
            raise AgentError("invalid_temporal_segment", "动作片段时间范围、证据帧或字段值无效。")
    confidence = analysis["confidence"]
    if (
        not isinstance(confidence, (int, float))
        or isinstance(confidence, bool)
        or not 0 <= confidence <= 1
    ):
        raise AgentError("invalid_analysis_confidence", "镜头理解置信度无效。", 502)
    _AUTHENTICATED_PROVIDERS.add(provider)
    return {
        "requestId": str(uuid.uuid4()), "status": "completed", "provider": provider,
        "model": model, "frameTimestampsMs": [frame["timestampMs"] for frame in frames],
        "analysis": analysis, "applied": False,
    }
