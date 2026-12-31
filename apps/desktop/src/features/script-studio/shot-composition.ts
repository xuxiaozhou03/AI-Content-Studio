export const SHOT_COMPOSITION_SCHEMA_VERSION = 1 as const;

export type ScriptLineKind = "voiceover" | "dialogue";

export interface ShotScriptLine {
  id: string;
  kind: ScriptLineKind;
  text: string;
  speaker?: string;
  startMs?: number;
  endMs?: number;
}

export type VisualSource =
  | {
      kind: "unresolved";
      searchIntent: string;
    }
  | {
      kind: "media";
      mediaId: string;
      sourceStartMs: number;
      sourceEndMs: number;
    };

export interface VisualClip {
  id: string;
  source: VisualSource;
  timelineStartMs: number;
  durationMs: number;
  playbackRate: number;
  crop: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export type AudioClipKind = "voiceover" | "music" | "ambience" | "sound-effect";

export type AudioSource =
  | {
      kind: "pending-generation";
      instruction: string;
    }
  | {
      kind: "unresolved";
      searchIntent: string;
    }
  | {
      kind: "media";
      mediaId: string;
      sourceStartMs: number;
      sourceEndMs: number;
    };

export interface AudioClip {
  id: string;
  kind: AudioClipKind;
  source: AudioSource;
  timelineStartMs: number;
  durationMs: number;
  gainDb: number;
  fadeInMs: number;
  fadeOutMs: number;
}

export type SubtitleKind = "dialogue" | "emphasis" | "title" | "annotation";

export interface SubtitleCue {
  id: string;
  text: string;
  kind: SubtitleKind;
  startMs: number;
  endMs: number;
  style: {
    emphasis: boolean;
  };
}

export interface ShotComposition {
  schemaVersion: typeof SHOT_COMPOSITION_SCHEMA_VERSION;
  script: ShotScriptLine[];
  visual: VisualClip[];
  audio: AudioClip[];
  subtitle: SubtitleCue[];
}

export interface AudioLayerPlan {
  kind: Exclude<AudioClipKind, "voiceover">;
  searchIntent: string;
}

export interface ShotCompositionPlanInput {
  shotId: string;
  script: string;
  visualSearchIntent: string;
  audioDescription: string;
  audioLayers?: AudioLayerPlan[];
  subtitleText: string;
  durationMs: number;
}

export function createShotCompositionPlan({
  shotId,
  script,
  visualSearchIntent,
  audioDescription,
  audioLayers,
  subtitleText,
  durationMs,
}: ShotCompositionPlanInput): ShotComposition {
  const safeDurationMs = Math.max(1, Math.round(durationMs));
  const audio: AudioClip[] = [];

  if (script.trim()) {
    audio.push({
      id: `${shotId}-voiceover`,
      kind: "voiceover",
      source: {
        kind: "pending-generation",
        instruction: "根据对应 Script 旁白生成配音；当前尚未生成音频文件。",
      },
      timelineStartMs: 0,
      durationMs: safeDurationMs,
      gainDb: 0,
      fadeInMs: 0,
      fadeOutMs: 0,
    });
  }

  const layers =
    audioLayers ??
    (audioDescription.trim()
      ? [{ kind: "sound-effect" as const, searchIntent: audioDescription }]
      : []);

  layers.forEach((layer, index) => {
    const isMusic = layer.kind === "music";
    audio.push({
      id: `${shotId}-audio-${index + 1}`,
      kind: layer.kind,
      source: {
        kind: "unresolved",
        searchIntent: layer.searchIntent,
      },
      timelineStartMs: 0,
      durationMs: safeDurationMs,
      gainDb: isMusic ? -20 : -8,
      fadeInMs: isMusic ? 800 : 120,
      fadeOutMs: isMusic ? 1000 : 240,
    });
  });

  return {
    schemaVersion: SHOT_COMPOSITION_SCHEMA_VERSION,
    script: script.trim()
      ? [
          {
            id: `${shotId}-line-01`,
            kind: "voiceover",
            text: script.trim(),
            startMs: 0,
            endMs: safeDurationMs,
          },
        ]
      : [],
    visual: [
      {
        id: `${shotId}-visual-01`,
        source: {
          kind: "unresolved",
          searchIntent: visualSearchIntent,
        },
        timelineStartMs: 0,
        durationMs: safeDurationMs,
        playbackRate: 1,
        crop: { x: 0, y: 0, width: 1, height: 1 },
      },
    ],
    audio,
    subtitle: subtitleText.trim()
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
      : [],
  };
}

export function getShotCompositionIssues(composition: ShotComposition): string[] {
  const issues: string[] = [];

  if (composition.visual.length === 0) {
    issues.push("缺少画面片段");
  }

  for (const line of composition.script) {
    if (
      line.startMs !== undefined &&
      line.endMs !== undefined &&
      (line.startMs < 0 || line.endMs <= line.startMs)
    ) {
      issues.push("脚本时间范围无效");
    }
  }

  for (const clip of composition.visual) {
    if (clip.source.kind === "unresolved") {
      issues.push(`画面素材待匹配：${clip.source.searchIntent}`);
    }
    if (clip.timelineStartMs < 0 || clip.durationMs <= 0 || clip.playbackRate <= 0) {
      issues.push("画面片段时间或播放速度无效");
    }
    if (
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
      (clip.source.sourceStartMs < 0 ||
        clip.source.sourceEndMs <= clip.source.sourceStartMs)
    ) {
      issues.push("画面素材源时间范围无效");
    }
  }

  for (const clip of composition.audio) {
    if (clip.source.kind !== "media") {
      issues.push(
        clip.source.kind === "pending-generation"
          ? "配音尚未生成"
          : `声音素材待匹配：${clip.source.searchIntent}`,
      );
    }
    if (clip.timelineStartMs < 0 || clip.durationMs <= 0) {
      issues.push("声音片段时间无效");
    }
    if (
      clip.source.kind === "media" &&
      (clip.source.sourceStartMs < 0 ||
        clip.source.sourceEndMs <= clip.source.sourceStartMs)
    ) {
      issues.push("声音素材源时间范围无效");
    }
  }

  for (const cue of composition.subtitle) {
    if (cue.startMs < 0 || cue.endMs <= cue.startMs) {
      issues.push("字幕时间范围无效");
    }
  }

  return issues;
}
