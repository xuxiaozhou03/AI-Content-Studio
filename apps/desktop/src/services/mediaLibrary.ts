import { invoke, isTauri } from "@tauri-apps/api/core";
import type { MediaConfirmedActionSegment, MediaTemporalReview } from "@studio/contracts";
import type {
  MediaUnderstandingAnalysis,
  MediaUnderstandingResponse,
  PreparedRenderJob,
  RenderPlan,
  RenderExecutionResult,
} from "@studio/contracts";

export type MediaAssetKind = "video" | "audio" | "image";
export type MediaAvailability = "available" | "missing";

export interface MediaProbeSummary {
  durationMs: number | null;
  width: number | null;
  height: number | null;
  frameRate: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  sampleRate: number | null;
  channels: number | null;
  hasVideo: boolean;
  hasAudio: boolean;
  formatName: string | null;
  probedAtMs: number;
}

export interface MediaSceneChange {
  timestampMs: number;
  thumbnailFile?: string | null;
}

export interface MediaSceneThumbnailSummary {
  timestampMs: number;
  dataUrl: string;
}

export interface MediaSceneAnalysisSummary {
  threshold: number;
  sceneChanges: MediaSceneChange[];
  analyzedAtMs: number;
}

export interface MediaSilenceSegment {
  startMs: number;
  endMs: number;
}

export interface RenderOutputAudioAnalysis {
  hasAudio: boolean;
  message?: string;
  audioAnalysis?: MediaAudioAnalysisSummary;
  transcription?: MediaTranscriptionSummary;
  transcriptionUnavailable?: string;
}

export interface MediaAudioAnalysisSummary {
  silenceThresholdDb: number;
  minimumSilenceMs: number;
  silenceSegments: MediaSilenceSegment[];
  meanVolumeDb: number | null;
  maxVolumeDb: number | null;
  analyzedAtMs: number;
}

export interface MediaQualityInterval {
  startMs: number;
  endMs: number;
}

export interface MediaExposureWarning {
  timestampMs: number;
  lumaAverage: number;
  issue: "underexposed" | "overexposed";
}

export interface MediaQualityAnalysisSummary {
  analyzer: string;
  analyzerVersion: string;
  blackThreshold: number;
  blackMinimumMs: number;
  freezeNoiseDb: number;
  freezeMinimumMs: number;
  blackSegments: MediaQualityInterval[];
  freezeSegments: MediaQualityInterval[];
  underexposedLumaThreshold: number;
  overexposedLumaThreshold: number;
  exposureWarnings: MediaExposureWarning[];
  analyzedAtMs: number;
}

export interface MediaTranscriptionSegment {
  startMs: number;
  endMs: number;
  text: string;
}

export interface MediaTranscriptionSummary {
  provider: string;
  model: string;
  language: string | null;
  segments: MediaTranscriptionSegment[];
  transcribedAtMs: number;
}

export interface MediaTranscriptionStatus {
  available: boolean;
  message: string;
  model: string | null;
}

export interface MediaShotUnderstandingReview {
  reviewedAnalysis: MediaUnderstandingAnalysis;
  reviewedAtMs: number;
}

export interface MediaShotUnderstandingSummary {
  provider: "openai" | "anthropic";
  model: string;
  promptVersion: string;
  frameTimestampsMs: number[];
  analysis: MediaUnderstandingAnalysis;
  analyzedAtMs: number;
  humanReview?: MediaShotUnderstandingReview | null;
}

export interface MediaShotRecord {
  shotId: string;
  startMs: number;
  endMs: number;
  boundarySource: "scene-detection" | "manual";
  provider: "openai" | "anthropic";
  model: string;
  promptVersion: string;
  frameTimestampsMs: number[];
  analysis: MediaUnderstandingAnalysis;
  analyzedAtMs: number;
  humanReview?: MediaShotUnderstandingReview | null;
  temporalReviews?: MediaTemporalReview[];
  confirmedActionSegments?: MediaConfirmedActionSegment[];
}

export interface MediaAssetSummary {
  id: string;
  projectId: string;
  name: string;
  kind: MediaAssetKind;
  extension: string;
  sizeBytes: number;
  importedAtMs: number;
  availability: MediaAvailability;
  probe?: MediaProbeSummary | null;
  sceneAnalysis?: MediaSceneAnalysisSummary | null;
  audioAnalysis?: MediaAudioAnalysisSummary | null;
  transcription?: MediaTranscriptionSummary | null;
  qualityAnalysis?: MediaQualityAnalysisSummary | null;
  shotUnderstanding?: MediaShotUnderstandingSummary | null;
  shots?: MediaShotRecord[];
  source?: MediaAssetSource | null;
}

export interface MediaAssetSource {
  provider: "pexels" | "pixabay";
  providerAssetId: string;
  sourcePageUrl: string;
  creatorName?: string | null;
  creatorUrl?: string | null;
  licenseName: string;
  licenseUrl: string;
  searchQuery: string;
  downloadedAtMs: number;
}

export interface MediaImportResult {
  assets: MediaAssetSummary[];
  importedCount: number;
  skippedCount: number;
  cancelled: boolean;
}

export function isMediaImportAvailable(): boolean {
  return isTauri() && /Macintosh|Mac OS X/.test(navigator.userAgent);
}

export async function listProjectMedia(projectId: string): Promise<MediaAssetSummary[]> {
  if (!isTauri()) return [];
  return invoke<MediaAssetSummary[]>("media_list", { projectId });
}

export function isMediaProbeAvailable(): boolean {
  return isTauri();
}

export async function probeProjectMedia(
  projectId: string,
  mediaId: string,
): Promise<MediaAssetSummary> {
  if (!isMediaProbeAvailable()) {
    throw new Error("本地媒体信息解析仅在桌面应用中可用。");
  }
  return invoke<MediaAssetSummary>("media_probe", { projectId, mediaId });
}

export function isMediaSceneAnalysisAvailable(): boolean {
  return isTauri();
}

export async function detectProjectMediaScenes(
  projectId: string,
  mediaId: string,
): Promise<MediaAssetSummary> {
  if (!isMediaSceneAnalysisAvailable()) {
    throw new Error("本地镜头变化分析仅在桌面应用中可用。");
  }
  return invoke<MediaAssetSummary>("media_detect_scenes", { projectId, mediaId });
}

export function isMediaQualityAnalysisAvailable(): boolean {
  return isTauri();
}

export async function analyzeProjectMediaQuality(
  projectId: string,
  mediaId: string,
): Promise<MediaAssetSummary> {
  if (!isMediaQualityAnalysisAvailable()) {
    throw new Error("本地视频技术质量分析仅在桌面应用中可用。");
  }
  return invoke<MediaAssetSummary>("media_analyze_quality", { projectId, mediaId });
}

export async function saveProjectMediaShotUnderstanding(
  projectId: string,
  mediaId: string,
  result: MediaUnderstandingResponse,
): Promise<MediaAssetSummary> {
  if (!isTauri()) {
    throw new Error("镜头理解结果仅在桌面应用中可保存。");
  }
  return invoke<MediaAssetSummary>("media_save_shot_understanding", {
    projectId,
    mediaId,
    provider: result.provider,
    model: result.model,
    frameTimestampsMs: result.frameTimestampsMs,
    analysis: result.analysis,
  });
}

export async function saveProjectMediaShotRecord(
  projectId: string,
  mediaId: string,
  shot: {
    shotId: string;
    startMs: number;
    endMs: number;
    boundarySource: "scene-detection" | "manual";
    result: MediaUnderstandingResponse;
  },
): Promise<MediaAssetSummary> {
  if (!isTauri()) {
    throw new Error("Shot 理解结果仅在桌面应用中可保存。");
  }
  return invoke<MediaAssetSummary>("media_save_shot_record", {
    projectId,
    mediaId,
    shotId: shot.shotId,
    startMs: shot.startMs,
    endMs: shot.endMs,
    boundarySource: shot.boundarySource,
    provider: shot.result.provider,
    model: shot.result.model,
    frameTimestampsMs: shot.result.frameTimestampsMs,
    analysis: shot.result.analysis,
  });
}

export async function saveProjectMediaTemporalReview(
  projectId: string,
  mediaId: string,
  shotId: string,
  review: Omit<MediaTemporalReview, "reviewId" | "analyzedAtMs">,
): Promise<MediaAssetSummary> {
  if (!isTauri()) throw new Error("动作片段复核仅在桌面应用中可保存。");
  return invoke<MediaAssetSummary>("media_save_temporal_review", {
    projectId, mediaId, shotId, review,
  });
}

export async function confirmProjectMediaTemporalReview(
  projectId: string,
  mediaId: string,
  shotId: string,
  reviewId: string,
  verifiedSegmentIndex: number,
): Promise<MediaAssetSummary> {
  if (!isTauri()) throw new Error("动作片段人工确认仅在桌面应用中可保存。");
  return invoke<MediaAssetSummary>("media_confirm_temporal_review", {
    projectId, mediaId, shotId, reviewId, verifiedSegmentIndex,
  });
}

export async function confirmProjectMediaShotRecord(
  projectId: string,
  mediaId: string,
  shotId: string,
  reviewedAnalysis: MediaUnderstandingAnalysis,
): Promise<MediaAssetSummary> {
  if (!isTauri()) {
    throw new Error("Shot 人工确认仅在桌面应用中可保存。");
  }
  return invoke<MediaAssetSummary>("media_confirm_shot_record", {
    projectId,
    mediaId,
    shotId,
    reviewedAnalysis,
  });
}

export async function confirmProjectMediaShotUnderstanding(
  projectId: string,
  mediaId: string,
  reviewedAnalysis: MediaUnderstandingAnalysis,
): Promise<MediaAssetSummary> {
  if (!isTauri()) {
    throw new Error("人工确认镜头理解结果仅在桌面应用中可保存。");
  }
  return invoke<MediaAssetSummary>("media_confirm_shot_understanding", {
    projectId,
    mediaId,
    reviewedAnalysis,
  });
}

export function isMediaAudioAnalysisAvailable(): boolean {
  return isTauri();
}

export async function analyzeProjectMediaAudio(
  projectId: string,
  mediaId: string,
): Promise<MediaAssetSummary> {
  if (!isMediaAudioAnalysisAvailable()) {
    throw new Error("本地音频分析仅在桌面应用中可用。");
  }
  return invoke<MediaAssetSummary>("media_analyze_audio", { projectId, mediaId });
}

export async function getMediaTranscriptionStatus(): Promise<MediaTranscriptionStatus> {
  if (!isTauri()) {
    return {
      available: false,
      message: "本地语音转写仅在桌面应用中可用。",
      model: null,
    };
  }
  return invoke<MediaTranscriptionStatus>("media_transcription_status");
}

export async function transcribeProjectMediaAudio(
  projectId: string,
  mediaId: string,
): Promise<MediaAssetSummary> {
  if (!isTauri()) {
    throw new Error("本地语音转写仅在桌面应用中可用。");
  }
  return invoke<MediaAssetSummary>("media_transcribe_audio", { projectId, mediaId });
}

export function isMediaSceneThumbnailAvailable(): boolean {
  return isTauri();
}

export async function extractProjectMediaThumbnails(
  projectId: string,
  mediaId: string,
): Promise<MediaAssetSummary> {
  if (!isMediaSceneThumbnailAvailable()) {
    throw new Error("本地关键帧提取仅在桌面应用中可用。");
  }
  return invoke<MediaAssetSummary>("media_extract_scene_thumbnails", {
    projectId,
    mediaId,
  });
}

export async function sampleProjectMediaTemporalFrames(
  projectId: string,
  mediaId: string,
  startMs: number,
  endMs: number,
  frameCount = 6,
): Promise<MediaSceneThumbnailSummary[]> {
  if (!isTauri()) {
    throw new Error("视频时间采样仅在桌面应用中可用。");
  }
  return invoke<MediaSceneThumbnailSummary[]>("media_sample_temporal_frames", {
    projectId,
    mediaId,
    startMs,
    endMs,
    frameCount,
  });
}

export async function listProjectMediaSceneThumbnails(
  projectId: string,
  mediaId: string,
): Promise<MediaSceneThumbnailSummary[]> {
  if (!isMediaSceneThumbnailAvailable()) {
    throw new Error("本地关键帧预览仅在桌面应用中可用。");
  }
  return invoke<MediaSceneThumbnailSummary[]>("media_scene_thumbnails", {
    projectId,
    mediaId,
  });
}

export async function importProjectMedia(projectId: string): Promise<MediaImportResult> {
  if (!isMediaImportAvailable()) {
    throw new Error("本地素材导入当前仅支持 macOS 桌面应用。");
  }
  return invoke<MediaImportResult>("media_import_files", { projectId });
}



export async function downloadAndImportOnlineVideo(
  projectId: string,
  asset: {
    id: string;
    provider: "pexels" | "pixabay";
    downloadUrl: string | null;
    pageUrl: string;
    creatorName: string | null;
    creatorUrl: string | null;
    licenseName: string;
    licenseUrl: string;
    searchQuery: string;
  },
): Promise<MediaAssetSummary> {
  if (!isTauri()) {
    throw new Error("在线素材下载与入库仅在桌面应用中可用。");
  }
  if (!asset.downloadUrl) {
    throw new Error("该候选没有可用的 MP4 下载文件。");
  }
  return invoke<MediaAssetSummary>("runtime_download_and_import_online_video", {
    request: {
      projectId,
      provider: asset.provider,
      providerAssetId: asset.id,
      downloadUrl: asset.downloadUrl,
      sourcePageUrl: asset.pageUrl,
      creatorName: asset.creatorName,
      creatorUrl: asset.creatorUrl,
      licenseName: asset.licenseName,
      licenseUrl: asset.licenseUrl,
      searchQuery: asset.searchQuery,
    },
  });
}


export async function generateProjectVoiceover(
  projectId: string,
  text: string,
  voice = "marin",
  instructions = "Read the supplied text aloud exactly as written. Do not add, omit, or paraphrase words. Use natural, clear Mandarin Chinese narration with a steady, conversational pace.",
): Promise<MediaAssetSummary> {
  if (!isTauri()) {
    throw new Error("AI 旁白生成仅在桌面应用中可用。");
  }
  return invoke<MediaAssetSummary>("runtime_generate_speech", {
    request: { projectId, text, voice, instructions },
  });
}


export async function prepareProjectRenderJob(
  projectId: string,
  renderPlan: RenderPlan,
  outputFileName: string,
): Promise<PreparedRenderJob> {
  if (!isTauri()) {
    throw new Error("渲染任务准备仅在桌面应用中可用。");
  }
  return invoke<PreparedRenderJob>("render_prepare_job", {
    request: { projectId, renderPlan, outputFileName },
  });
}

export async function analyzeProjectRenderOutputAudio(
  jobId: string,
): Promise<RenderOutputAudioAnalysis> {
  if (!isTauri()) {
    throw new Error("成片音频审查仅在桌面应用中可用。");
  }
  return invoke<RenderOutputAudioAnalysis>("render_analyze_output_audio", { jobId });
}

export async function sampleProjectRenderOutputFrames(
  jobId: string,
  frameCount = 8,
): Promise<MediaSceneThumbnailSummary[]> {
  if (!isTauri()) {
    throw new Error("成片抽帧仅在桌面应用中可用。");
  }
  return invoke<MediaSceneThumbnailSummary[]>("render_sample_output_frames", {
    jobId,
    frameCount,
  });
}

export async function executeProjectRenderJob(jobId: string): Promise<RenderExecutionResult> {
  if (!isTauri()) {
    throw new Error("渲染执行仅在桌面应用中可用。");
  }
  return invoke<RenderExecutionResult>("render_execute_job", { jobId });
}
