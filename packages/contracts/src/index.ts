export const CONTRACT_VERSION = "1.0.0" as const;
export interface RuntimeHealth {
  status: "ok";
  service: "ai-content-studio-runtime";
  version: string;
  contractVersion: typeof CONTRACT_VERSION;
  platform: string;
  architecture: string;
  processId: number;
}
export interface RuntimeStatus {
  state: "stopped" | "starting" | "running" | "error" | "unavailable";
  message: string;
  health?: RuntimeHealth;
}
export interface RuntimeCommandResult {
  success: boolean;
  status: RuntimeStatus;
}
export function isRuntimeHealth(value: unknown): value is RuntimeHealth {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    v.status === "ok" &&
    v.service === "ai-content-studio-runtime" &&
    typeof v.version === "string" &&
    v.contractVersion === CONTRACT_VERSION &&
    typeof v.platform === "string" &&
    typeof v.architecture === "string" &&
    typeof v.processId === "number"
  );
}

export type AgentProviderId = "anthropic" | "openai";

export interface AgentProvider {
  id: AgentProviderId;
  name: string;
  installed: boolean;
  authenticated: boolean | null;
  credentialConfigured: boolean;
  capabilities: string[];
  executable: boolean;
  model: string;
}

export interface AgentProvidersResponse {
  providers: AgentProvider[];
}

export interface AgentRunRequest {
  provider: AgentProviderId;
  prompt: string;
  context: string;
}

export interface AgentRunResponse {
  requestId: string;
  status: "completed";
  provider: AgentProviderId;
  model: string;
  assistantMessage: string;
  applied: false;
}

export interface AgentRuntimeError {
  error: {
    code: string;
    message: string;
  };
}



export type OnlineAssetOrientation = "landscape" | "portrait" | "square";

export interface OnlineVideoAsset {
  id: string;
  provider: "pexels" | "pixabay";
  title: string;
  pageUrl: string;
  previewImageUrl: string | null;
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  creatorName: string | null;
  creatorUrl: string | null;
  downloadUrl: string | null;
  downloadWidth: number | null;
  downloadHeight: number | null;
  licenseName: string;
  licenseUrl: string;
  attributionRequiredByStudio: true;
  searchQuery: string;
}

export interface OnlineVideoAssetSearchRequest {
  query: string;
  searchTerms: string[];
  orientation: OnlineAssetOrientation;
  perPage: number;
}

export interface OnlineVideoAssetSearchResponse {
  provider: "multi";
  providerName: string;
  providers: Array<"pexels" | "pixabay">;
  providerUrl: string;
  licenseUrl: string;
  queries: string[];
  results: OnlineVideoAsset[];
  totalResults: number;
  downloaded: false;
  notice: string;
}

export interface MediaFrameInput {
  timestampMs: number;
  dataUrl: string;
}

export interface MediaUnderstandingRequest {
  provider: AgentProviderId;
  context: string;
  frames: MediaFrameInput[];
}

export type MediaNarrativeRole =
  | "opening"
  | "evidence"
  | "emotion"
  | "transition"
  | "ending"
  | "atmosphere"
  | "unknown";

export type MediaShotScale = "extreme-wide" | "wide" | "medium" | "close-up" | "extreme-close-up" | "unknown";
export type MediaCameraMovement = "static" | "push-in" | "pull-out" | "pan" | "tilt" | "tracking" | "handheld" | "zoom" | "unknown";
export type MediaActionPhase = "start" | "developing" | "peak" | "complete" | "static" | "unknown";
export type MediaMotionDirection = "left-to-right" | "right-to-left" | "toward-camera" | "away-camera" | "vertical" | "circular" | "mixed" | "unknown";

export interface MediaShotLanguage {
  shotScale: MediaShotScale;
  cameraMovement: MediaCameraMovement;
  actionPhase: MediaActionPhase;
  motionDirection: MediaMotionDirection;
}

export interface MediaTemporalSegment {
  startMs: number;
  endMs: number;
  action: string;
  actionPhase: MediaActionPhase;
  confidence: number;
  evidenceTimestampsMs: number[];
  whyUseful: string;
}

export interface MediaUnderstandingAnalysis {
  shotSummary: string;
  subjects: string[];
  actions: string[];
  visualDetails: string[];
  narrativeRoles: MediaNarrativeRole[];
  confidence: number;
  evidence: string[];
  /** Optional to keep previously persisted analyses readable. */
  shotLanguage?: MediaShotLanguage;
  /** Model-estimated ranges anchored to supplied keyframes; not motion tracking. */
  temporalSegments?: MediaTemporalSegment[];
}

export interface MediaConfirmedActionSegment {
  segmentId: string;
  sourceReviewId: string;
  segmentIndex: number;
  startMs: number;
  endMs: number;
  action: string;
  actionPhase: MediaActionPhase;
  confidence: number;
  evidenceTimestampsMs: number[];
  confirmedAtMs: number;
}

export interface MediaTemporalReview {
  reviewId: string;
  segmentIndex: number;
  candidateStartMs: number;
  candidateEndMs: number;
  provider: AgentProviderId;
  model: string;
  promptVersion: string;
  frameTimestampsMs: number[];
  analysis: MediaUnderstandingAnalysis;
  analyzedAtMs: number;
}

export interface MediaUnderstandingResponse {
  requestId: string;
  status: "completed";
  provider: AgentProviderId;
  model: string;
  frameTimestampsMs: number[];
  analysis: MediaUnderstandingAnalysis;
  applied: false;
}


export const SHOT_COMPOSITION_SCHEMA_VERSION = 2 as const;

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
      mediaKind?: "video" | "image";
      sourceStartMs?: number;
      sourceEndMs?: number;
    };

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface VisualClip {
  id: string;
  source: VisualSource;
  timelineStartMs: number;
  durationMs: number;
  playbackRate: number;
  crop: CropRect;
}

export type AudioClipKind = "voiceover" | "dialogue" | "music" | "ambience" | "sound-effect";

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
  /** Script line IDs that this voice or dialogue recording represents. */
  scriptLineIds?: string[];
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

export interface ShotCompositionDimensions {
  script: ShotScriptLine[];
  visual: VisualClip[];
  audio: AudioClip[];
  subtitle: SubtitleCue[];
}

/** Previous saved shape; upgraded in memory when a Shot is read. */
export interface LegacyShotCompositionV1 extends ShotCompositionDimensions {
  schemaVersion: 1;
}

export interface ShotComposition extends ShotCompositionDimensions {
  schemaVersion: typeof SHOT_COMPOSITION_SCHEMA_VERSION;
  durationMs: number;
}

export type StoredShotComposition = ShotComposition | LegacyShotCompositionV1;


export interface RenderPlanVideoClip {
  id: string;
  shotId: string;
  mediaId: string;
  sourceStartMs: number;
  sourceEndMs: number;
  timelineStartMs: number;
  durationMs: number;
  playbackRate: number;
  crop: CropRect;
}

export interface RenderPlanAudioClip {
  id: string;
  shotId: string;
  mediaId: string;
  kind: AudioClipKind;
  sourceStartMs: number;
  sourceEndMs: number;
  timelineStartMs: number;
  durationMs: number;
  gainDb: number;
  fadeInMs: number;
  fadeOutMs: number;
  scriptLineIds: string[];
}

export interface RenderPlanScriptLine extends ShotScriptLine {
  shotId: string;
}

export interface RenderPlanSubtitle {
  id: string;
  shotId: string;
  text: string;
  kind: SubtitleKind;
  startMs: number;
  endMs: number;
  emphasis: boolean;
}

export interface RenderPlanTransition {
  id: string;
  fromShotId: string;
  toShotId: string;
  visualType: "cut" | "dissolve" | "fade" | "match-cut";
  durationMs: number;
  audioType: "continuous" | "crossfade" | "hard-cut" | "silence";
}

/** Engine-neutral, absolute-time render input shared by the frontend and desktop host. */
export interface RenderPlan {
  schemaVersion: 1;
  compositionSchemaVersion: typeof SHOT_COMPOSITION_SCHEMA_VERSION;
  durationMs: number;
  mediaIds: string[];
  shots: Array<{ shotId: string; timelineStartMs: number; durationMs: number }>;
  script: RenderPlanScriptLine[];
  video: RenderPlanVideoClip[];
  audio: RenderPlanAudioClip[];
  subtitles: RenderPlanSubtitle[];
  transitions: RenderPlanTransition[];
}

export interface PreparedRenderInput {
  mediaId: string;
  name: string;
  durationMs: number | null;
  kind: "video" | "audio";
}

export interface PreparedRenderJob {
  schemaVersion: 1;
  jobId: string;
  projectId: string;
  status: "prepared";
  createdAtMs: number;
  ffmpegVersion: string;
  outputPath: string;
  durationMs: number;
  outputWidth: number;
  outputHeight: number;
  outputFrameRate: number;
  inputs: PreparedRenderInput[];
  limitations: string[];
}

export interface RenderExecutionResult {
  jobId: string;
  status: "completed" | "failed";
  outputPath: string;
  outputSizeBytes: number | null;
  errorMessage: string | null;
}
