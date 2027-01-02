
import type { ScriptDocument } from "../script-studio/model";
import { buildEditSequencePlan } from "./editSequencePlan";

import type { RenderPlan } from "@studio/contracts";
export type { RenderPlan } from "@studio/contracts";

export type RenderPlanCompilation =
  | { ok: true; plan: RenderPlan }
  | { ok: false; issues: string[] };

function isFinitePositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/** Compile the versioned four-dimension Composition into an engine-neutral plan. */
export function compileRenderPlan(document: ScriptDocument): RenderPlanCompilation {
  const sequence = buildEditSequencePlan(document);
  const issues = [...sequence.warnings];
  const mediaIds = new Set<string>();
  const video: RenderPlanVideoClip[] = [];
  const audio: RenderPlanAudioClip[] = [];
  const script: RenderPlanScriptLine[] = sequence.script.map((line) => ({
    id: line.id, shotId: line.shotId, kind: line.kind, text: line.text,
    ...(line.speaker ? { speaker: line.speaker } : {}),
    ...(line.startMs !== undefined ? { startMs: line.startMs } : {}),
    ...(line.endMs !== undefined ? { endMs: line.endMs } : {}),
  }));
  const subtitles: RenderPlanSubtitle[] = [];

  for (const clip of [...sequence.visual].sort((left, right) => left.timelineStartMs - right.timelineStartMs)) {
    if (clip.source.kind !== "media") {
      issues.push(`Visual ${clip.id} 尚未绑定真实素材。`);
      continue;
    }
    if (clip.source.mediaKind === "image") {
      issues.push(`Visual ${clip.id} 使用静态图片；当前首版渲染输入仅支持视频。`);
      continue;
    }
    const { sourceStartMs, sourceEndMs } = clip.source;
    if (sourceStartMs === undefined || sourceEndMs === undefined ||
        !Number.isFinite(sourceStartMs) || !Number.isFinite(sourceEndMs) ||
        sourceStartMs < 0 || sourceEndMs <= sourceStartMs) {
      issues.push(`Visual ${clip.id} 缺少有效源时间范围。`);
      continue;
    }
    if (!isFinitePositive(clip.durationMs) || !isFinitePositive(clip.playbackRate)) {
      issues.push(`Visual ${clip.id} 的时长或播放速度无效。`);
      continue;
    }
    const expectedSourceSpan = clip.durationMs * clip.playbackRate;
    if (Math.abs((sourceEndMs - sourceStartMs) - expectedSourceSpan) > 2) {
      issues.push(`Visual ${clip.id} 的源时长与时间线时长/播放速度不一致。`);
      continue;
    }
    mediaIds.add(clip.source.mediaId);
    video.push({
      id: clip.id, shotId: clip.shotId, mediaId: clip.source.mediaId,
      sourceStartMs, sourceEndMs, timelineStartMs: clip.timelineStartMs,
      durationMs: clip.durationMs, playbackRate: clip.playbackRate, crop: { ...clip.crop },
    });
  }

  let videoCursorMs = 0;
  for (const clip of video) {
    if (Math.abs(clip.timelineStartMs - videoCursorMs) > 2) {
      issues.push(`Visual 轨道在 ${clip.id} 处存在空隙或重叠；首版渲染仅支持连续硬切。`);
    }
    videoCursorMs = clip.timelineStartMs + clip.durationMs;
  }
  if (video.length > 0 && Math.abs(videoCursorMs - sequence.durationMs) > 2) {
    issues.push("Visual 轨道覆盖时长与整段 Render Plan 时长不一致。");
  }

  for (const clip of sequence.audio) {
    if (clip.source.kind !== "media") {
      issues.push(`Audio ${clip.id} 尚未绑定真实音频素材。`);
      continue;
    }
    if (!Number.isFinite(clip.source.sourceStartMs) ||
        !Number.isFinite(clip.source.sourceEndMs) ||
        clip.source.sourceStartMs < 0 ||
        clip.source.sourceEndMs <= clip.source.sourceStartMs ||
        !isFinitePositive(clip.durationMs) ||
        !Number.isFinite(clip.gainDb) ||
        clip.gainDb < -60 || clip.gainDb > 12 ||
        !Number.isFinite(clip.fadeInMs) ||
        !Number.isFinite(clip.fadeOutMs) ||
        clip.fadeInMs < 0 || clip.fadeOutMs < 0 ||
        clip.fadeInMs + clip.fadeOutMs > clip.durationMs) {
      issues.push(`Audio ${clip.id} 的源时间、时间线或混音参数无效。`);
      continue;
    }
    if (Math.abs((clip.source.sourceEndMs - clip.source.sourceStartMs) - clip.durationMs) > 2) {
      issues.push(`Audio ${clip.id} 的源时长与时间线时长不一致。`);
      continue;
    }
    mediaIds.add(clip.source.mediaId);
    audio.push({
      id: clip.id, shotId: clip.shotId, mediaId: clip.source.mediaId, kind: clip.kind,
      sourceStartMs: clip.source.sourceStartMs, sourceEndMs: clip.source.sourceEndMs,
      timelineStartMs: clip.timelineStartMs, durationMs: clip.durationMs,
      gainDb: clip.gainDb, fadeInMs: clip.fadeInMs, fadeOutMs: clip.fadeOutMs,
      scriptLineIds: [...(clip.scriptLineIds ?? [])],
    });
  }

  // Turn an explicitly requested audio crossfade into a real overlap:
  // the incoming clip is pre-lapped by the transition duration, while the
  // outgoing clip fades out at the cut. FFmpeg's amix then blends both.
  const shotById = new Map(sequence.shots.map((shot) => [shot.shotId, shot]));
  for (const transition of sequence.transitions) {
    if (transition.audioType !== "crossfade") continue;
    const fadeMs = Math.round(transition.durationSeconds * 1000);
    const fromShot = shotById.get(transition.fromShotId);
    const toShot = shotById.get(transition.toShotId);
    if (!Number.isFinite(fadeMs) || fadeMs <= 0 || !fromShot || !toShot) {
      issues.push(`音频 Crossfade ${transition.id} 缺少有效时长或相邻镜头。`);
      continue;
    }
    const boundaryMs = fromShot.timelineStartMs + fromShot.durationMs;
    if (Math.abs(boundaryMs - toShot.timelineStartMs) > 2 || boundaryMs < fadeMs) {
      issues.push(`音频 Crossfade ${transition.id} 的时间线边界不足以安全预卷。`);
      continue;
    }
    // Spoken content is deliberately excluded: voiceover/dialogue must not be
    // pre-lapped or faded across a script boundary, which can repeat or truncate
    // words. Crossfade applies only to non-verbal beds and effects.
    const isSpoken = (kind: RenderPlanAudioClip["kind"]) =>
      kind === "voiceover" || kind === "dialogue";
    const outgoing = audio.filter((clip) =>
      !isSpoken(clip.kind) &&
      clip.shotId === transition.fromShotId &&
      Math.abs(clip.timelineStartMs + clip.durationMs - boundaryMs) <= 2,
    );
    const incoming = audio.filter((clip) =>
      !isSpoken(clip.kind) &&
      clip.shotId === transition.toShotId &&
      Math.abs(clip.timelineStartMs - toShot.timelineStartMs) <= 2,
    );
    // A transition may sit between two spoken lines with no music/effects.
    // In that case keep speech on its original timing and do not fail the plan.
    if (outgoing.length === 0 && incoming.length === 0) continue;
    const kinds = new Set([...outgoing, ...incoming].map((clip) => clip.kind));
    let paired = 0;
    for (const kind of kinds) {
      const fromClips = outgoing.filter((clip) => clip.kind === kind);
      const toClips = incoming.filter((clip) => clip.kind === kind);
      if (fromClips.length !== toClips.length) {
        issues.push(`音频 Crossfade ${transition.id} 的 ${kind} 轨道无法一一配对。`);
        continue;
      }
      for (let index = 0; index < fromClips.length; index += 1) {
        const outClip = fromClips[index]!;
        const inClip = toClips[index]!;
        if (inClip.sourceStartMs < fadeMs || inClip.durationMs + fadeMs <= 0) {
          issues.push(`音频 Crossfade ${transition.id} 的入场素材没有足够的前置源音频。`);
          continue;
        }
        outClip.fadeOutMs = Math.max(outClip.fadeOutMs, fadeMs);
        if (outClip.fadeInMs + outClip.fadeOutMs > outClip.durationMs) {
          issues.push(`音频 Crossfade ${transition.id} 的出场淡入与淡出时长冲突。`);
          continue;
        }
        inClip.sourceStartMs -= fadeMs;
        inClip.timelineStartMs -= fadeMs;
        inClip.durationMs += fadeMs;
        inClip.fadeInMs = Math.max(inClip.fadeInMs, fadeMs);
        if (inClip.fadeInMs + inClip.fadeOutMs > inClip.durationMs) {
          issues.push(`音频 Crossfade ${transition.id} 的入场淡入与淡出时长冲突。`);
          continue;
        }
        paired += 1;
      }
    }
    if (paired === 0) issues.push(`音频 Crossfade ${transition.id} 没有找到可衔接的相邻音频片段。`);
  }

  for (const cue of sequence.subtitles) {
    if (!cue.text.trim()) {
      issues.push(`Subtitle ${cue.id} 没有文本内容。`);
      continue;
    }
    if (!Number.isFinite(cue.startMs) || !Number.isFinite(cue.endMs) ||
        cue.startMs < 0 || cue.endMs <= cue.startMs ||
        cue.endMs > sequence.durationMs + 2) {
      issues.push(`Subtitle ${cue.id} 的时间范围超出成片时间线。`);
      continue;
    }
    subtitles.push({
      id: cue.id, shotId: cue.shotId, text: cue.text, kind: cue.kind,
      startMs: cue.startMs, endMs: cue.endMs, emphasis: cue.style.emphasis,
    });
  }

  for (const transition of sequence.transitions) {
    if (!["cut", "match-cut"].includes(transition.visualType) ||
        (transition.durationSeconds !== 0 && transition.audioType !== "crossfade")) {
      issues.push(`当前首版渲染仅支持硬切/Match Cut，转场 ${transition.id} 需要后续转场引擎。`);
    }
    if (transition.audioType === "crossfade" && transition.durationSeconds <= 0) {
      issues.push(`音频 Crossfade ${transition.id} 必须设置正数时长。`);
    }
  }
  const uniqueIssues = [...new Set(issues)];
  if (uniqueIssues.length > 0 || !sequence.compositionComplete) {
    return { ok: false, issues: uniqueIssues.length ? uniqueIssues : ["Composition 尚未完整。"] };
  }
  return {
    ok: true,
    plan: {
      schemaVersion: 1, compositionSchemaVersion: 2, durationMs: sequence.durationMs,
      mediaIds: [...mediaIds],
      shots: sequence.shots.map((shot) => ({
        shotId: shot.shotId, timelineStartMs: shot.timelineStartMs, durationMs: shot.durationMs,
      })),
      script, video, audio, subtitles,
      transitions: sequence.transitions.map((transition) => ({
        id: transition.id, fromShotId: transition.fromShotId, toShotId: transition.toShotId,
        visualType: transition.visualType, durationMs: Math.round(transition.durationSeconds * 1000),
        audioType: transition.audioType,
      })),
    },
  };
}
