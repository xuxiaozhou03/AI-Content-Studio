import { invoke, isTauri } from "@tauri-apps/api/core";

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
}

export interface MediaSceneAnalysisSummary {
  threshold: number;
  sceneChanges: MediaSceneChange[];
  analyzedAtMs: number;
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

export async function importProjectMedia(projectId: string): Promise<MediaImportResult> {
  if (!isMediaImportAvailable()) {
    throw new Error("本地素材导入当前仅支持 macOS 桌面应用。");
  }
  return invoke<MediaImportResult>("media_import_files", { projectId });
}
