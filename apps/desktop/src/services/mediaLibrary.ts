import { invoke, isTauri } from "@tauri-apps/api/core";

export type MediaAssetKind = "video" | "audio" | "image";
export type MediaAvailability = "available" | "missing";

export interface MediaAssetSummary {
  id: string;
  projectId: string;
  name: string;
  kind: MediaAssetKind;
  extension: string;
  sizeBytes: number;
  importedAtMs: number;
  availability: MediaAvailability;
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

export async function importProjectMedia(projectId: string): Promise<MediaImportResult> {
  if (!isTauri()) {
    throw new Error("本地素材导入仅在桌面应用中可用。");
  }
  return invoke<MediaImportResult>("media_import_files", { projectId });
}
