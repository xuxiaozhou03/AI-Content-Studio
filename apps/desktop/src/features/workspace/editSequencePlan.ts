import type { ScriptDocument, ScriptShot, ShotTransition } from "../script-studio/model";
import type {
  AudioClip,
  ShotComposition,
  SubtitleCue,
  VisualClip,
} from "../script-studio/shot-composition";
import type { ShotDecisionProposal } from "./shotDecision";

export interface PlannedVisualClip extends Omit<VisualClip, "timelineStartMs"> {
  shotId: string;
  timelineStartMs: number;
}

export interface PlannedAudioClip extends Omit<AudioClip, "timelineStartMs"> {
  shotId: string;
  timelineStartMs: number;
}

export interface PlannedSubtitleCue extends SubtitleCue {
  shotId: string;
  startMs: number;
  endMs: number;
}

export interface PlannedShot {
  shotId: string;
  title: string;
  beatId: string;
  timelineStartMs: number;
  durationMs: number;
  sourceStatus: "resolved" | "pending" | "empty";
  visualClipCount: number;
  audioClipCount: number;
  subtitleCueCount: number;
  decisionStatus: ShotDecisionProposal["status"] | "not-reviewed";
  warnings: string[];
}

export interface EditSequencePlan {
  schemaVersion: 1;
  durationMs: number;
  shots: PlannedShot[];
  visual: PlannedVisualClip[];
  audio: PlannedAudioClip[];
  subtitles: PlannedSubtitleCue[];
  transitions: ShotTransition[];
  warnings: string[];
  readyForRender: boolean;
}

function compositionDuration(composition: ShotComposition): number {
  const ends = [
    ...composition.visual.map((clip) => clip.timelineStartMs + clip.durationMs),
    ...composition.audio.map((clip) => clip.timelineStartMs + clip.durationMs),
    ...composition.subtitle.map((cue) => cue.endMs),
    ...composition.script.map((line) => line.endMs ?? 0),
  ];
  return Math.max(0, ...ends);
}

function inspectComposition(shot: ScriptShot, composition: ShotComposition): string[] {
  const warnings: string[] = [];
  if (composition.visual.length === 0) warnings.push("缺少 Visual 片段");
  for (const clip of composition.visual) {
    if (clip.source.kind === "unresolved") {
      warnings.push(`Visual 待匹配：${clip.source.searchIntent}`);
    } else if (
      !Number.isFinite(clip.source.sourceStartMs) ||
      !Number.isFinite(clip.source.sourceEndMs) ||
      clip.source.sourceStartMs < 0 ||
      clip.source.sourceEndMs <= clip.source.sourceStartMs
    ) {
      warnings.push("Visual 源时间范围无效");
    }
    if (
      !Number.isFinite(clip.timelineStartMs) ||
      !Number.isFinite(clip.durationMs) ||
      !Number.isFinite(clip.playbackRate) ||
      clip.timelineStartMs < 0 ||
      clip.durationMs <= 0 ||
      clip.playbackRate <= 0
    ) {
      warnings.push("Visual 时间或播放速度无效");
    }
  }
  for (const clip of composition.audio) {
    if (clip.source.kind === "pending-generation") {
      warnings.push("Audio 配音待生成");
    } else if (clip.source.kind === "unresolved") {
      warnings.push(`Audio 待匹配：${clip.source.searchIntent}`);
    } else if (
      clip.source.sourceStartMs < 0 ||
      clip.source.sourceEndMs <= clip.source.sourceStartMs
    ) {
      warnings.push("Audio 源时间范围无效");
    }
  }
  for (const cue of composition.subtitle) {
    if (cue.startMs < 0 || cue.endMs <= cue.startMs) warnings.push("Subtitle 时间范围无效");
  }
  if (!shot.script.trim() && composition.script.length === 0) {
    warnings.push("没有 Script 旁白或对白内容");
  }
  return [...new Set(warnings)];
}

/**
 * Builds a normalized, read-only multi-track timeline projection.
 * It preserves the four composition dimensions and transition metadata;
 * it does not invent transition overlap semantics or mutate the source document.
 */
export function buildEditSequencePlan(
  document: ScriptDocument,
  proposals: ReadonlyMap<string, ShotDecisionProposal> = new Map(),
): EditSequencePlan {
  const shots: PlannedShot[] = [];
  const visual: PlannedVisualClip[] = [];
  const audio: PlannedAudioClip[] = [];
  const subtitles: PlannedSubtitleCue[] = [];
  const warnings: string[] = [];
  let cursorMs = 0;

  for (const segment of document.segments) {
    for (const shot of segment.shots) {
      const composition = shot.composition;
      if (!composition) {
        const warning = `镜头「${shot.title}」缺少结构化 Composition，无法安全生成时间线。`;
        warnings.push(warning);
        shots.push({
          shotId: shot.id,
          title: shot.title,
          beatId: segment.beatId,
          timelineStartMs: cursorMs,
          durationMs: 0,
          sourceStatus: "empty",
          visualClipCount: 0,
          audioClipCount: 0,
          subtitleCueCount: 0,
          decisionStatus: proposals.get(shot.id)?.status ?? "not-reviewed",
          warnings: [warning],
        });
        continue;
      }

      const durationMs = compositionDuration(composition);
      const shotWarnings = inspectComposition(shot, composition);
      if (durationMs <= 0) shotWarnings.push("镜头没有有效时间长度");
      const hasUnresolvedVisual = composition.visual.some((clip) => clip.source.kind === "unresolved");
      const sourceStatus = composition.visual.length === 0
        ? "empty"
        : hasUnresolvedVisual
          ? "pending"
          : "resolved";
      const timelineStartMs = cursorMs;

      for (const clip of composition.visual) {
        visual.push({
          ...clip,
          shotId: shot.id,
          timelineStartMs: timelineStartMs + clip.timelineStartMs,
        });
      }
      for (const clip of composition.audio) {
        audio.push({
          ...clip,
          shotId: shot.id,
          timelineStartMs: timelineStartMs + clip.timelineStartMs,
        });
      }
      for (const cue of composition.subtitle) {
        subtitles.push({
          ...cue,
          shotId: shot.id,
          startMs: timelineStartMs + cue.startMs,
          endMs: timelineStartMs + cue.endMs,
        });
      }

      shots.push({
        shotId: shot.id,
        title: shot.title,
        beatId: segment.beatId,
        timelineStartMs,
        durationMs,
        sourceStatus,
        visualClipCount: composition.visual.length,
        audioClipCount: composition.audio.length,
        subtitleCueCount: composition.subtitle.length,
        decisionStatus: proposals.get(shot.id)?.status ?? "not-reviewed",
        warnings: shotWarnings,
      });
      warnings.push(...shotWarnings.map((warning) => `镜头「${shot.title}」：${warning}`));
      cursorMs += durationMs;
    }
  }

  const transitions = document.transitions ?? [];
  const shotIds = new Set(shots.map((shot) => shot.shotId));
  for (const transition of transitions) {
    if (!shotIds.has(transition.fromShotId) || !shotIds.has(transition.toShotId)) {
      warnings.push(`转场「${transition.id}」引用了不存在的镜头。`);
    }
    if (!Number.isFinite(transition.durationSeconds) || transition.durationSeconds < 0) {
      warnings.push(`转场「${transition.id}」时长无效。`);
    }
  }

  const hasPendingVisual = visual.some((clip) => clip.source.kind === "unresolved");
  const hasPendingAudio = audio.some((clip) => clip.source.kind !== "media");
  const hasStructuralErrors = warnings.some((warning) =>
    warning.includes("无效") || warning.includes("缺少结构化 Composition") || warning.includes("不存在的镜头"),
  );

  return {
    schemaVersion: 1,
    durationMs: cursorMs,
    shots,
    visual,
    audio,
    subtitles,
    transitions,
    warnings: [...new Set(warnings)],
    readyForRender: shots.length > 0 && !hasPendingVisual && !hasPendingAudio && !hasStructuralErrors,
  };
}
