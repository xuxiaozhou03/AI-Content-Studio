import { resolveShotComposition, type ScriptDocument, type ScriptShot, type ShotTransition } from "../script-studio/model";
import { getShotCompositionIssues } from "../script-studio/shot-composition";
import type {
  AudioClip,
  ShotComposition,
  ShotScriptLine,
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

export interface PlannedScriptLine extends ShotScriptLine {
  shotId: string;
  startMs?: number;
  endMs?: number;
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
  continuityReviews: Array<{ shotId: string; title: string; notes: string[] }>;
  segmentTimingReviews: Array<{
    segmentId: string;
    title: string;
    targetDurationMs: number;
    actualDurationMs: number;
    deltaMs: number;
    status: "under" | "over";
  }>;
  durationMs: number;
  shots: PlannedShot[];
  script: PlannedScriptLine[];
  visual: PlannedVisualClip[];
  audio: PlannedAudioClip[];
  subtitles: PlannedSubtitleCue[];
  transitions: ShotTransition[];
  warnings: string[];
  visualCoverageGaps: Array<{
    id: string;
    shotId: string;
    shotTitle: string;
    speechClipId: string;
    startMs: number;
    endMs: number;
    durationMs: number;
    narrationText: string;
    searchIntent: string;
    sourceOptions: Array<"existing-library" | "online-stock">;
    requiresHumanConfirmation: true;
  }>;
  compositionComplete: boolean;
}

function compositionDuration(composition: ShotComposition): number {
  const ends = [
    composition.durationMs,
    ...composition.visual.map((clip) => clip.timelineStartMs + clip.durationMs),
    ...composition.audio.map((clip) => clip.timelineStartMs + clip.durationMs),
    ...composition.subtitle.map((cue) => cue.endMs),
    ...composition.script.map((line) => line.endMs ?? 0),
  ];
  return Math.max(0, ...ends.filter(Number.isFinite));
}

function inspectComposition(shot: ScriptShot, composition: ShotComposition): string[] {
  const warnings: string[] = getShotCompositionIssues(composition);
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
    if (
      !Number.isFinite(clip.crop.x) ||
      !Number.isFinite(clip.crop.y) ||
      !Number.isFinite(clip.crop.width) ||
      !Number.isFinite(clip.crop.height) ||
      clip.crop.x < 0 ||
      clip.crop.y < 0 ||
      clip.crop.width <= 0 ||
      clip.crop.height <= 0 ||
      clip.crop.x + clip.crop.width > 1 ||
      clip.crop.y + clip.crop.height > 1
    ) {
      warnings.push("Visual 裁切范围无效");
    }
  }
  for (const clip of composition.audio) {
    if (clip.source.kind === "pending-generation") {
      warnings.push("Audio 配音待生成");
    } else if (clip.source.kind === "unresolved") {
      warnings.push(`Audio 待匹配：${clip.source.searchIntent}`);
    } else if (
      !Number.isFinite(clip.source.sourceStartMs) ||
      !Number.isFinite(clip.source.sourceEndMs) ||
      clip.source.sourceStartMs < 0 ||
      clip.source.sourceEndMs <= clip.source.sourceStartMs
    ) {
      warnings.push("Audio 源时间范围无效");
    }
    if (
      !Number.isFinite(clip.timelineStartMs) ||
      !Number.isFinite(clip.durationMs) ||
      clip.timelineStartMs < 0 ||
      clip.durationMs <= 0
    ) {
      warnings.push("Audio 时间范围无效");
    }
  }
  for (const cue of composition.subtitle) {
    if (
      !Number.isFinite(cue.startMs) ||
      !Number.isFinite(cue.endMs) ||
      cue.startMs < 0 ||
      cue.endMs <= cue.startMs
    ) warnings.push("Subtitle 时间范围无效");
  }
  for (const line of composition.script) {
    if (
      (line.startMs !== undefined && (!Number.isFinite(line.startMs) || line.startMs < 0)) ||
      (line.endMs !== undefined && (!Number.isFinite(line.endMs) || line.endMs < 0)) ||
      (line.startMs !== undefined && line.endMs !== undefined && line.endMs <= line.startMs)
    ) warnings.push("Script 时间范围无效");
  }

  // Compare spoken intervals against the union of actual visual intervals.
  // Looking only at the final visual end misses holes between clips and delayed openings.
  // Never silently stretch footage or allow spoken content to play over black.
  const visualIntervals = composition.visual
    .map((clip) => ({
      startMs: clip.timelineStartMs,
      endMs: clip.timelineStartMs + clip.durationMs,
    }))
    .filter((range) => Number.isFinite(range.startMs) && Number.isFinite(range.endMs) && range.endMs > range.startMs)
    .sort((left, right) => left.startMs - right.startMs);
  for (const clip of composition.audio) {
    if (clip.kind !== "voiceover" && clip.kind !== "dialogue") continue;
    const speechStartMs = clip.timelineStartMs;
    const speechEndMs = speechStartMs + clip.durationMs;
    if (!Number.isFinite(speechStartMs) || !Number.isFinite(speechEndMs) || speechEndMs <= speechStartMs) continue;
    let coveredUntilMs = speechStartMs;
    const uncovered: Array<{ startMs: number; endMs: number }> = [];
    for (const visualRange of visualIntervals) {
      if (visualRange.endMs <= coveredUntilMs + 2) continue;
      if (visualRange.startMs > coveredUntilMs + 2) {
        uncovered.push({
          startMs: coveredUntilMs,
          endMs: Math.min(speechEndMs, visualRange.startMs),
        });
      }
      coveredUntilMs = Math.max(coveredUntilMs, visualRange.endMs);
      if (coveredUntilMs >= speechEndMs - 2) break;
    }
    if (coveredUntilMs < speechEndMs - 2) {
      uncovered.push({ startMs: coveredUntilMs, endMs: speechEndMs });
    }
    for (const gap of uncovered) {
      if (gap.endMs <= gap.startMs + 2) continue;
      warnings.push(`语音片段「${clip.id}」在 ${Math.round(gap.startMs)}–${Math.round(gap.endMs)} ms 缺少画面覆盖；需要补充/延长 Visual 或调整旁白，不能直接渲染。`);
    }
  }

  // When a subtitle cue exactly represents a script line, their timing must agree.
  // Split/condensed subtitles are not guessed because the model has no cue-to-line map.
  for (const line of composition.script) {
    if (line.startMs === undefined || line.endMs === undefined) continue;
    const cue = composition.subtitle.find((item) =>
      item.text.trim() === line.text.trim(),
    );
    if (!cue) continue;
    if (Math.abs(cue.startMs - line.startMs) > 2 || Math.abs(cue.endMs - line.endMs) > 2) {
      warnings.push(`字幕「${cue.id}」与对应 Script 语句「${line.id}」时间不一致；请同步字幕时间。`);
    }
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
function findVisualCoverageGaps(
  shot: ScriptShot,
  composition: ShotComposition,
): EditSequencePlan["visualCoverageGaps"] {
  const visualIntervals = composition.visual
    .map((clip) => ({ startMs: clip.timelineStartMs, endMs: clip.timelineStartMs + clip.durationMs }))
    .filter((range) => Number.isFinite(range.startMs) && Number.isFinite(range.endMs) && range.endMs > range.startMs)
    .sort((left, right) => left.startMs - right.startMs);
  const gaps: EditSequencePlan["visualCoverageGaps"] = [];
  for (const clip of composition.audio) {
    if (clip.kind !== "voiceover" && clip.kind !== "dialogue") continue;
    const speechStartMs = clip.timelineStartMs;
    const speechEndMs = speechStartMs + clip.durationMs;
    if (!Number.isFinite(speechStartMs) || !Number.isFinite(speechEndMs) || speechEndMs <= speechStartMs) continue;
    let coveredUntilMs = speechStartMs;
    const uncovered: Array<{ startMs: number; endMs: number }> = [];
    for (const range of visualIntervals) {
      if (range.endMs <= coveredUntilMs + 2) continue;
      if (range.startMs > coveredUntilMs + 2) {
        uncovered.push({ startMs: coveredUntilMs, endMs: Math.min(speechEndMs, range.startMs) });
      }
      coveredUntilMs = Math.max(coveredUntilMs, range.endMs);
      if (coveredUntilMs >= speechEndMs - 2) break;
    }
    if (coveredUntilMs < speechEndMs - 2) uncovered.push({ startMs: coveredUntilMs, endMs: speechEndMs });
    for (const gap of uncovered) {
      if (gap.endMs <= gap.startMs + 2) continue;
      const narrationText = composition.script
        .filter((line) => line.kind === clip.kind &&
          (line.startMs ?? 0) < gap.endMs && (line.endMs ?? 0) > gap.startMs)
        .map((line) => line.text.trim())
        .filter(Boolean)
        .join(" ");
      const intentParts = [shot.visual, narrationText, shot.shotRequest, shot.assetRequest]
        .map((value) => value.trim())
        .filter(Boolean);
      gaps.push({
        id: `${shot.id}:${clip.id}:${Math.round(gap.startMs)}-${Math.round(gap.endMs)}`,
        shotId: shot.id,
        shotTitle: shot.title,
        speechClipId: clip.id,
        startMs: gap.startMs,
        endMs: gap.endMs,
        durationMs: gap.endMs - gap.startMs,
        narrationText,
        searchIntent: [...new Set(intentParts)].join("；"),
        sourceOptions: ["existing-library", "online-stock"],
        requiresHumanConfirmation: true,
      });
    }
  }
  return gaps;
}

export function buildEditSequencePlan(
  document: ScriptDocument,
  proposals: ReadonlyMap<string, ShotDecisionProposal> = new Map(),
): EditSequencePlan {
  const shots: PlannedShot[] = [];
  const script: PlannedScriptLine[] = [];
  const visual: PlannedVisualClip[] = [];
  const audio: PlannedAudioClip[] = [];
  const subtitles: PlannedSubtitleCue[] = [];
  const warnings: string[] = [];
  const visualCoverageGaps: EditSequencePlan["visualCoverageGaps"] = [];
  const continuityReviews: EditSequencePlan["continuityReviews"] = [];
  const segmentTimingReviews: EditSequencePlan["segmentTimingReviews"] = [];
  let cursorMs = 0;

  for (const segment of document.segments) {
    const segmentStartMs = cursorMs;
    for (const shot of segment.shots) {
      const composition = shot.composition
        ? resolveShotComposition(shot, Math.max(1, Math.round(segment.durationSeconds * 1000)))
        : undefined;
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
      const shotCoverageGaps = findVisualCoverageGaps(shot, composition);
      const proposal = proposals.get(shot.id);
      if (proposal?.continuityNotes.length) continuityReviews.push({ shotId: shot.id, title: shot.title, notes: proposal.continuityNotes });
      if (durationMs <= 0) shotWarnings.push("镜头没有有效时间长度");
      const hasUnresolvedVisual = composition.visual.some((clip) => clip.source.kind === "unresolved");
      const sourceStatus = composition.visual.length === 0
        ? "empty"
        : hasUnresolvedVisual
          ? "pending"
          : "resolved";
      const timelineStartMs = cursorMs;
      visualCoverageGaps.push(...shotCoverageGaps.map((gap) => ({
        ...gap,
        startMs: timelineStartMs + gap.startMs,
        endMs: timelineStartMs + gap.endMs,
      })));

      for (const line of composition.script) {
        script.push({
          ...line,
          shotId: shot.id,
          ...(line.startMs !== undefined ? { startMs: timelineStartMs + line.startMs } : {}),
          ...(line.endMs !== undefined ? { endMs: timelineStartMs + line.endMs } : {}),
        });
      }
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
    const targetDurationMs = Number.isFinite(segment.durationSeconds) && segment.durationSeconds > 0
      ? Math.round(segment.durationSeconds * 1000)
      : 0;
    const actualDurationMs = cursorMs - segmentStartMs;
    // Ignore sub-half-second rounding noise; keep timing reviews informational,
    // separate from structural render blockers.
    const deltaMs = actualDurationMs - targetDurationMs;
    if (targetDurationMs > 0 && Math.abs(deltaMs) > 500) {
      segmentTimingReviews.push({
        segmentId: segment.id,
        title: segment.title,
        targetDurationMs,
        actualDurationMs,
        deltaMs,
        status: deltaMs > 0 ? "over" : "under",
      });
    }
  }

  // Review actual adjacent Composition source reuse. Repetition may be intentional,
  // so this remains an editorial note and never blocks rendering.
  const orderedCompositionShots = document.segments.flatMap((segment) => segment.shots);
  for (let index = 1; index < orderedCompositionShots.length; index += 1) {
    const previous = orderedCompositionShots[index - 1]!;
    const current = orderedCompositionShots[index]!;
    const previousVisuals = previous.composition?.visual ?? [];
    const currentVisuals = current.composition?.visual ?? [];
    const notes = currentVisuals.flatMap((currentClip) => {
      if (currentClip.source.kind !== "media") return [];
      return previousVisuals
        .filter((previousClip) => previousClip.source.kind === "media" &&
          previousClip.source.mediaId === currentClip.source.mediaId &&
          Math.max(previousClip.source.sourceStartMs, currentClip.source.sourceStartMs) <
            Math.min(previousClip.source.sourceEndMs, currentClip.source.sourceEndMs))
        .map(() => `与前镜头「${previous.title}」复用了同一素材的重叠源区间（${currentClip.source.mediaId}）；请确认是否为有意重复、回放或节奏设计。`);
    });
    if (notes.length) continuityReviews.push({ shotId: current.id, title: current.title, notes: [...new Set(notes)] });
  }

  const transitions = document.transitions ?? [];
  const orderedShotIds = shots.map((shot) => shot.shotId);
  const shotPositions = new Map(orderedShotIds.map((shotId, index) => [shotId, index]));
  const shotIds = new Set(orderedShotIds);
  const seenTransitions = new Set<string>();
  for (const transition of transitions) {
    if (!shotIds.has(transition.fromShotId) || !shotIds.has(transition.toShotId)) {
      warnings.push(`转场「${transition.id}」引用了不存在的镜头。`);
    } else if (
      shotPositions.get(transition.toShotId)! - shotPositions.get(transition.fromShotId)! !== 1
    ) {
      warnings.push(`转场「${transition.id}」不是相邻镜头之间的衔接。`);
    }
    const pairKey = `${transition.fromShotId}->${transition.toShotId}`;
    if (seenTransitions.has(pairKey)) warnings.push(`镜头对 ${pairKey} 存在重复转场。`);
    seenTransitions.add(pairKey);
    if (!Number.isFinite(transition.durationSeconds) || transition.durationSeconds < 0) {
      warnings.push(`转场「${transition.id}」时长无效。`);
    }
  }

  const hasPendingVisual = shots.some((shot) => shot.sourceStatus !== "resolved");
  const hasPendingAudio = audio.some((clip) => clip.source.kind !== "media");
  const hasStructuralErrors = warnings.some((warning) =>
    warning.includes("无效") ||
    warning.includes("缺少 Visual") ||
    warning.includes("没有有效时间长度") ||
    warning.includes("缺少结构化 Composition") ||
    warning.includes("不存在的镜头") ||
    warning.includes("不是相邻镜头") ||
    warning.includes("重复转场"),
  );

  return {
    schemaVersion: 1,
    continuityReviews,
    segmentTimingReviews,
    durationMs: cursorMs,
    shots,
    script,
    visual,
    audio,
    subtitles,
    transitions,
    warnings: [...new Set(warnings)],
    visualCoverageGaps,
    compositionComplete: shots.length > 0 && !hasPendingVisual && !hasPendingAudio && !hasStructuralErrors,
  };
}
