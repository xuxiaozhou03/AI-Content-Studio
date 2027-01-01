import {
  SHOT_COMPOSITION_SCHEMA_VERSION,
  type AudioClip,
  type AudioClipKind,
  type CropRect,
  type ScriptLineKind,
  type ShotComposition,
  type ShotCompositionDimensions,
  type ShotScriptLine,
  type StoredShotComposition,
  type SubtitleCue,
  type SubtitleKind,
  type VisualClip,
} from "@studio/contracts";

export { SHOT_COMPOSITION_SCHEMA_VERSION } from "@studio/contracts";
export type {
  AudioClip,
  AudioClipKind,
  AudioSource,
  CropRect,
  LegacyShotCompositionV1,
  ScriptLineKind,
  ShotComposition,
  ShotCompositionDimensions,
  ShotScriptLine,
  StoredShotComposition,
  SubtitleCue,
  SubtitleKind,
  VisualClip,
  VisualSource,
} from "@studio/contracts";

export interface ScriptLinePlan {
  id?: string;
  kind: ScriptLineKind;
  text: string;
  speaker?: string;
  startMs?: number;
  endMs?: number;
}

export interface VisualClipPlan {
  id?: string;
  searchIntent: string;
  timelineStartMs?: number;
  durationMs?: number;
  playbackRate?: number;
  crop?: CropRect;
}

export interface AudioLayerPlan {
  kind: Exclude<AudioClipKind, "voiceover" | "dialogue">;
  searchIntent: string;
  timelineStartMs?: number;
  durationMs?: number;
  gainDb?: number;
  fadeInMs?: number;
  fadeOutMs?: number;
}

export interface SubtitleCuePlan {
  id?: string;
  text: string;
  kind?: SubtitleKind;
  startMs: number;
  endMs: number;
  style?: {
    emphasis: boolean;
  };
}

export interface ShotCompositionPlanInput {
  shotId: string;
  script: string;
  visualSearchIntent: string;
  audioDescription: string;
  audioLayers?: AudioLayerPlan[];
  subtitleText: string;
  durationMs: number;
  scriptLines?: ScriptLinePlan[];
  visualClips?: VisualClipPlan[];
  subtitleCues?: SubtitleCuePlan[];
}

function safeDuration(value: number): number {
  return Number.isFinite(value) ? Math.max(1, Math.round(value)) : 1;
}

export function createShotCompositionPlan({
  shotId,
  script,
  visualSearchIntent,
  audioDescription,
  audioLayers,
  subtitleText,
  durationMs,
  scriptLines,
  visualClips,
  subtitleCues,
}: ShotCompositionPlanInput): ShotComposition {
  const safeDurationMs = safeDuration(durationMs);
  const normalizedScript = script.trim();
  const scriptItems: ShotScriptLine[] =
    scriptLines?.map((line, index) => ({
      id: line.id ?? `${shotId}-line-${String(index + 1).padStart(2, "0")}`,
      kind: line.kind,
      text: line.text.trim(),
      ...(line.speaker ? { speaker: line.speaker } : {}),
      ...(line.startMs !== undefined ? { startMs: line.startMs } : {}),
      ...(line.endMs !== undefined ? { endMs: line.endMs } : {}),
    })) ??
    (normalizedScript
      ? [
          {
            id: `${shotId}-line-01`,
            kind: "voiceover",
            text: normalizedScript,
            startMs: 0,
            endMs: safeDurationMs,
          },
        ]
      : []);

  const visualPlans =
    visualClips?.length
      ? visualClips
      : [
          {
            searchIntent: visualSearchIntent,
            timelineStartMs: 0,
            durationMs: safeDurationMs,
          },
        ];
  const visual: VisualClip[] = visualPlans.map((clip, index) => ({
    id: clip.id ?? `${shotId}-visual-${String(index + 1).padStart(2, "0")}`,
    source: {
      kind: "unresolved",
      searchIntent: clip.searchIntent,
    },
    timelineStartMs: Math.max(0, Math.round(clip.timelineStartMs ?? 0)),
    durationMs: safeDuration(clip.durationMs ?? safeDurationMs),
    playbackRate:
      clip.playbackRate !== undefined && Number.isFinite(clip.playbackRate)
        ? clip.playbackRate
        : 1,
    crop: clip.crop ? { ...clip.crop } : { x: 0, y: 0, width: 1, height: 1 },
  }));

  const audio: AudioClip[] = [];
  scriptItems.forEach((line, index) => {
    const timelineStartMs = line.startMs ?? 0;
    const clipDurationMs =
      line.endMs !== undefined
        ? line.endMs - timelineStartMs
        : safeDurationMs - timelineStartMs;
    audio.push({
      id: `${shotId}-${line.kind}-${String(index + 1).padStart(2, "0")}`,
      kind: line.kind,
      source: {
        kind: "pending-generation",
        instruction:
          line.kind === "voiceover"
            ? "根据对应 Script 旁白生成配音；当前尚未生成音频文件。"
            : "根据对应 Script 台词录制或生成角色声音；当前尚未关联音频文件。",
      },
      scriptLineIds: [line.id],
      timelineStartMs,
      durationMs: safeDuration(clipDurationMs),
      gainDb: 0,
      fadeInMs: 0,
      fadeOutMs: 0,
    });
  });

  const layers =
    audioLayers ??
    (audioDescription.trim()
      ? [{ kind: "sound-effect" as const, searchIntent: audioDescription }]
      : []);

  layers.forEach((layer, index) => {
    const isMusic = layer.kind === "music";
    const timelineStartMs = Math.max(0, Math.round(layer.timelineStartMs ?? 0));
    const clipDurationMs = safeDuration(layer.durationMs ?? safeDurationMs - timelineStartMs);
    audio.push({
      id: `${shotId}-audio-${String(index + 1).padStart(2, "0")}`,
      kind: layer.kind,
      source: {
        kind: "unresolved",
        searchIntent: layer.searchIntent,
      },
      scriptLineIds: [],
      timelineStartMs,
      durationMs: clipDurationMs,
      gainDb: layer.gainDb ?? (isMusic ? -20 : -8),
      fadeInMs: Math.max(0, layer.fadeInMs ?? (isMusic ? 800 : 120)),
      fadeOutMs: Math.max(0, layer.fadeOutMs ?? (isMusic ? 1000 : 240)),
    });
  });

  const subtitle: SubtitleCue[] =
    subtitleCues?.map((cue, index) => ({
      id: cue.id ?? `${shotId}-subtitle-${String(index + 1).padStart(2, "0")}`,
      text: cue.text.trim(),
      kind: cue.kind ?? "dialogue",
      startMs: cue.startMs,
      endMs: cue.endMs,
      style: cue.style ? { ...cue.style } : { emphasis: false },
    })) ??
    (subtitleText.trim()
      ? [
          {
            id: `${shotId}-subtitle-01`,
            text: subtitleText.trim(),
            kind: "dialogue",
            startMs: 0,
            endMs: safeDurationMs,
            style: { emphasis: false },
          },
        ]
      : []);

  return {
    schemaVersion: SHOT_COMPOSITION_SCHEMA_VERSION,
    durationMs: safeDurationMs,
    script: scriptItems,
    visual,
    audio,
    subtitle,
  };
}

function cloneCompositionDimensions(
  composition: ShotCompositionDimensions,
): ShotCompositionDimensions {
  return {
    script: composition.script.map((line) => ({ ...line })),
    visual: composition.visual.map((clip) => ({
      ...clip,
      source: { ...clip.source },
      crop: { ...clip.crop },
    })),
    audio: composition.audio.map((clip) => ({
      ...clip,
      source: { ...clip.source },
      ...(clip.scriptLineIds ? { scriptLineIds: [...clip.scriptLineIds] } : {}),
    })),
    subtitle: composition.subtitle.map((cue) => ({
      ...cue,
      style: { ...cue.style },
    })),
  };
}

export function migrateShotComposition(
  composition: StoredShotComposition,
  fallbackDurationMs: number,
): ShotComposition {
  const dimensions = cloneCompositionDimensions(composition);
  dimensions.visual = dimensions.visual.map((clip) => ({
    ...clip,
    source:
      clip.source.kind === "media"
        ? { ...clip.source, mediaKind: clip.source.mediaKind ?? "video" }
        : clip.source,
  }));
  dimensions.audio = dimensions.audio.map((clip) => ({
    ...clip,
    scriptLineIds:
      clip.scriptLineIds ??
      (clip.kind === "voiceover" || clip.kind === "dialogue"
        ? dimensions.script.filter((line) => line.kind === clip.kind).map((line) => line.id)
        : []),
  }));
  if (composition.schemaVersion === SHOT_COMPOSITION_SCHEMA_VERSION) {
    return {
      ...dimensions,
      schemaVersion: SHOT_COMPOSITION_SCHEMA_VERSION,
      durationMs: safeDuration(composition.durationMs ?? fallbackDurationMs),
    };
  }

  const latestEnd = Math.max(
    0,
    ...composition.script.map((line) => line.endMs ?? 0),
    ...composition.visual.map((clip) => clip.timelineStartMs + clip.durationMs),
    ...composition.audio.map((clip) => clip.timelineStartMs + clip.durationMs),
    ...composition.subtitle.map((cue) => cue.endMs),
  );

  return {
    ...dimensions,
    schemaVersion: SHOT_COMPOSITION_SCHEMA_VERSION,
    durationMs: safeDuration(Math.max(fallbackDurationMs, latestEnd)),
  };
}

function isWithinDuration(startMs: number, durationMs: number, shotDurationMs: number): boolean {
  return (
    Number.isFinite(startMs) &&
    Number.isFinite(durationMs) &&
    startMs >= 0 &&
    durationMs > 0 &&
    startMs + durationMs <= shotDurationMs
  );
}

export function getShotCompositionIssues(composition: ShotComposition): string[] {
  const issues: string[] = [];
  const durationMs = composition.durationMs;

  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    issues.push("Shot 总时长无效");
  }
  if (composition.visual.length === 0) {
    issues.push("缺少画面片段");
  }

  for (const line of composition.script) {
    const hasStart = line.startMs !== undefined;
    const hasEnd = line.endMs !== undefined;
    if (hasStart !== hasEnd) {
      issues.push("脚本时间范围不完整");
    } else if (
      hasStart &&
      hasEnd &&
      (!isWithinDuration(line.startMs!, line.endMs! - line.startMs!, durationMs) ||
        line.endMs! <= line.startMs!)
    ) {
      issues.push("脚本时间范围无效");
    }
  }

  for (const clip of composition.visual) {
    if (clip.source.kind === "unresolved") {
      issues.push(`画面素材待匹配：${clip.source.searchIntent}`);
    }
    if (
      !isWithinDuration(clip.timelineStartMs, clip.durationMs, durationMs) ||
      !Number.isFinite(clip.playbackRate) ||
      clip.playbackRate <= 0
    ) {
      issues.push("画面片段时间或播放速度无效");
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
      issues.push("画面裁切范围无效");
    }
    if (
      clip.source.kind === "media" &&
      clip.source.mediaKind !== "image" &&
      (clip.source.sourceStartMs === undefined ||
        clip.source.sourceEndMs === undefined ||
        !Number.isFinite(clip.source.sourceStartMs) ||
        !Number.isFinite(clip.source.sourceEndMs) ||
        clip.source.sourceStartMs < 0 ||
        clip.source.sourceEndMs <= clip.source.sourceStartMs)
    ) {
      issues.push("画面素材源时间范围无效");
    }
  }

  const linkedScriptLineIds = new Set(
    composition.audio.flatMap((clip) => clip.scriptLineIds ?? []),
  );
  for (const line of composition.script) {
    if (
      (line.kind === "voiceover" || line.kind === "dialogue") &&
      !linkedScriptLineIds.has(line.id)
    ) {
      issues.push("Script 语音片段缺少对应 Audio");
    }
  }

  for (const clip of composition.audio) {
    if (
      (clip.kind === "voiceover" || clip.kind === "dialogue") &&
      (!clip.scriptLineIds?.length ||
        clip.scriptLineIds.some(
          (lineId) =>
            !composition.script.some(
              (line) => line.id === lineId && line.kind === clip.kind,
            ),
        ))
    ) {
      issues.push("声音片段未关联对应 Script");
    }
    const linkedLines = composition.script.filter((line) =>
      clip.scriptLineIds?.includes(line.id),
    );
    if (
      linkedLines.length === 1 &&
      linkedLines[0]!.startMs !== undefined &&
      linkedLines[0]!.endMs !== undefined &&
      (clip.timelineStartMs !== linkedLines[0]!.startMs ||
        clip.durationMs !== linkedLines[0]!.endMs! - linkedLines[0]!.startMs!)
    ) {
      issues.push("声音片段时间与 Script 不同步");
    }
    if (clip.source.kind !== "media") {
      issues.push(
        clip.source.kind === "pending-generation"
          ? clip.kind === "dialogue"
            ? "台词音频尚未录制或生成"
            : "配音尚未生成"
          : `声音素材待匹配：${clip.source.searchIntent}`,
      );
    }
    if (
      !isWithinDuration(clip.timelineStartMs, clip.durationMs, durationMs) ||
      !Number.isFinite(clip.gainDb) ||
      clip.gainDb < -60 ||
      clip.gainDb > 12 ||
      !Number.isFinite(clip.fadeInMs) ||
      !Number.isFinite(clip.fadeOutMs) ||
      clip.fadeInMs < 0 ||
      clip.fadeOutMs < 0 ||
      clip.fadeInMs + clip.fadeOutMs > clip.durationMs
    ) {
      issues.push("声音片段时间或音量参数无效");
    }
    if (
      clip.source.kind === "media" &&
      (!Number.isFinite(clip.source.sourceStartMs) ||
        !Number.isFinite(clip.source.sourceEndMs) ||
        clip.source.sourceStartMs < 0 ||
        clip.source.sourceEndMs <= clip.source.sourceStartMs)
    ) {
      issues.push("声音素材源时间范围无效");
    }
  }

  for (const cue of composition.subtitle) {
    if (!isWithinDuration(cue.startMs, cue.endMs - cue.startMs, durationMs)) {
      issues.push("字幕时间范围无效");
    }
  }

  return issues;
}
