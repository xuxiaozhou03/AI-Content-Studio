import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  analyzeProjectMediaAudio,
  detectProjectMediaScenes,
  extractProjectMediaThumbnails,
  getMediaTranscriptionStatus,
  importProjectMedia,
  isMediaAudioAnalysisAvailable,
  isMediaImportAvailable,
  isMediaProbeAvailable,
  isMediaSceneAnalysisAvailable,
  isMediaSceneThumbnailAvailable,
  listProjectMedia,
  listProjectMediaSceneThumbnails,
  probeProjectMedia,
  transcribeProjectMediaAudio,
} from "./mediaLibrary";

const { invoke, isTauri } = vi.hoisted(() => ({
  invoke: vi.fn(),
  isTauri: vi.fn(() => false),
}));

vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri }));

describe("local media library service", () => {
  beforeEach(() => {
    invoke.mockReset();
    isTauri.mockReturnValue(false);
    Object.defineProperty(window.navigator, "userAgent", {
      configurable: true,
      value: "Macintosh",
    });
  });

  it("keeps browser preview read-only and reports import as unavailable", async () => {
    await expect(getMediaTranscriptionStatus()).resolves.toMatchObject({
      available: false,
      message: "本地语音转写仅在桌面应用中可用。",
    });
    await expect(transcribeProjectMediaAudio("project-1", "media-1")).rejects.toThrow(
      "本地语音转写仅在桌面应用中可用",
    );
    expect(isMediaImportAvailable()).toBe(false);
    expect(isMediaAudioAnalysisAvailable()).toBe(false);
    await expect(analyzeProjectMediaAudio("project-1", "media-1")).rejects.toThrow(
      "本地音频分析仅在桌面应用中可用",
    );
    await expect(listProjectMedia("project-1")).resolves.toEqual([]);
    await expect(importProjectMedia("project-1")).rejects.toThrow(
      "本地素材导入当前仅支持 macOS 桌面应用",
    );
    expect(isMediaProbeAvailable()).toBe(false);
    expect(isMediaSceneAnalysisAvailable()).toBe(false);
    expect(isMediaSceneThumbnailAvailable()).toBe(false);
    await expect(probeProjectMedia("project-1", "media-1")).rejects.toThrow(
      "本地媒体信息解析仅在桌面应用中可用",
    );
    await expect(detectProjectMediaScenes("project-1", "media-1")).rejects.toThrow(
      "本地镜头变化分析仅在桌面应用中可用",
    );
    await expect(extractProjectMediaThumbnails("project-1", "media-1")).rejects.toThrow(
      "本地关键帧提取仅在桌面应用中可用",
    );
    await expect(listProjectMediaSceneThumbnails("project-1", "media-1")).rejects.toThrow(
      "本地关键帧预览仅在桌面应用中可用",
    );
    expect(invoke).not.toHaveBeenCalled();
  });

  it("lists project-scoped assets through the Tauri host", async () => {
    isTauri.mockReturnValue(true);
    invoke.mockResolvedValueOnce([
      {
        id: "media-1",
        projectId: "project-1",
        name: "interview.mov",
        kind: "video",
        extension: "mov",
        sizeBytes: 1_024,
        importedAtMs: 1_800_000_000_000,
        availability: "available",
      },
    ]);

    await expect(listProjectMedia("project-1")).resolves.toMatchObject([
      { id: "media-1", name: "interview.mov", availability: "available" },
    ]);
    expect(invoke).toHaveBeenCalledWith("media_list", { projectId: "project-1" });
  });

  it("probes one project asset through the native ffprobe command", async () => {
    isTauri.mockReturnValue(true);
    const asset = {
      id: "media-3",
      projectId: "project-1",
      name: "interview.mov",
      kind: "video" as const,
      extension: "mov",
      sizeBytes: 4_096,
      importedAtMs: 1_800_000_000_000,
      availability: "available" as const,
      probe: {
        durationMs: 12_500,
        width: 1920,
        height: 1080,
        frameRate: 29.97,
        videoCodec: "h264",
        audioCodec: "aac",
        sampleRate: 48_000,
        channels: 2,
        hasVideo: true,
        hasAudio: true,
        formatName: "mov,mp4,m4a,3gp,3g2,mj2",
        probedAtMs: 1_800_000_000_500,
      },
    };
    invoke.mockResolvedValueOnce(asset);

    expect(isMediaProbeAvailable()).toBe(true);
    await expect(probeProjectMedia("project-1", "media-3")).resolves.toEqual(asset);
    expect(invoke).toHaveBeenCalledWith("media_probe", {
      projectId: "project-1",
      mediaId: "media-3",
    });
  });

  it("detects scene boundaries for one registered project video", async () => {
    isTauri.mockReturnValue(true);
    const asset = {
      id: "media-4",
      projectId: "project-1",
      name: "interview.mov",
      kind: "video" as const,
      extension: "mov",
      sizeBytes: 4_096,
      importedAtMs: 1_800_000_000_000,
      availability: "available" as const,
      probe: {
        durationMs: 12_500,
        width: 1920,
        height: 1080,
        frameRate: 29.97,
        videoCodec: "h264",
        audioCodec: "aac",
        sampleRate: 48_000,
        channels: 2,
        hasVideo: true,
        hasAudio: true,
        formatName: "mov",
        probedAtMs: 1_800_000_000_500,
      },
      sceneAnalysis: {
        threshold: 0.35,
        sceneChanges: [{ timestampMs: 2_400 }, { timestampMs: 8_100 }],
        analyzedAtMs: 1_800_000_001_000,
      },
    };
    invoke.mockResolvedValueOnce(asset);

    expect(isMediaSceneAnalysisAvailable()).toBe(true);
    await expect(detectProjectMediaScenes("project-1", "media-4")).resolves.toEqual(asset);
    expect(invoke).toHaveBeenCalledWith("media_detect_scenes", {
      projectId: "project-1",
      mediaId: "media-4",
    });
  });


  it("checks Whisper readiness and transcribes a project audio asset", async () => {
    isTauri.mockReturnValue(true);
    const status = {
      available: true,
      message: "本地语音转写已就绪。",
      model: "ggml-small.bin",
    };
    const asset = {
      id: "media-audio-2",
      projectId: "project-1",
      name: "voiceover.wav",
      kind: "audio" as const,
      extension: "wav",
      sizeBytes: 8_192,
      importedAtMs: 1_800_000_000_000,
      availability: "available" as const,
      transcription: {
        provider: "whisper.cpp",
        model: "ggml-small.bin",
        language: "zh",
        segments: [
          { startMs: 1_200, endMs: 2_800, text: "这是一段本地语音转写。" },
        ],
        transcribedAtMs: 1_800_000_001_000,
      },
    };
    invoke.mockResolvedValueOnce(status).mockResolvedValueOnce(asset);

    await expect(getMediaTranscriptionStatus()).resolves.toEqual(status);
    await expect(transcribeProjectMediaAudio("project-1", "media-audio-2")).resolves.toEqual(asset);
    expect(invoke).toHaveBeenNthCalledWith(1, "media_transcription_status");
    expect(invoke).toHaveBeenNthCalledWith(2, "media_transcribe_audio", {
      projectId: "project-1",
      mediaId: "media-audio-2",
    });
  });

  it("analyzes local audio through the native media command", async () => {
    isTauri.mockReturnValue(true);
    const asset = {
      id: "media-audio-1",
      projectId: "project-1",
      name: "voiceover.wav",
      kind: "audio" as const,
      extension: "wav",
      sizeBytes: 8_192,
      importedAtMs: 1_800_000_000_000,
      availability: "available" as const,
      probe: {
        durationMs: 10_000,
        width: null,
        height: null,
        frameRate: null,
        videoCodec: null,
        audioCodec: "pcm_s16le",
        sampleRate: 48_000,
        channels: 2,
        hasVideo: false,
        hasAudio: true,
        formatName: "wav",
        probedAtMs: 1_800_000_000_500,
      },
      audioAnalysis: {
        silenceThresholdDb: -45,
        minimumSilenceMs: 500,
        silenceSegments: [{ startMs: 1_000, endMs: 2_500 }],
        meanVolumeDb: -22.4,
        maxVolumeDb: -1.8,
        analyzedAtMs: 1_800_000_001_000,
      },
    };
    invoke.mockResolvedValueOnce(asset);

    expect(isMediaAudioAnalysisAvailable()).toBe(true);
    await expect(analyzeProjectMediaAudio("project-1", "media-audio-1")).resolves.toEqual(asset);
    expect(invoke).toHaveBeenCalledWith("media_analyze_audio", {
      projectId: "project-1",
      mediaId: "media-audio-1",
    });
  });

  it("extracts and retrieves local scene thumbnails through the Tauri host", async () => {
    isTauri.mockReturnValue(true);
    const asset = {
      id: "media-5",
      projectId: "project-1",
      name: "interview.mov",
      kind: "video" as const,
      extension: "mov",
      sizeBytes: 4_096,
      importedAtMs: 1_800_000_000_000,
      availability: "available" as const,
      probe: null,
      sceneAnalysis: {
        threshold: 0.35,
        sceneChanges: [
          { timestampMs: 2_400, thumbnailFile: "frame-01.jpg" },
          { timestampMs: 8_100, thumbnailFile: "frame-02.jpg" },
        ],
        analyzedAtMs: 1_800_000_001_000,
      },
    };
    invoke.mockResolvedValueOnce(asset).mockResolvedValueOnce([
      { timestampMs: 2_400, dataUrl: "data:image/jpeg;base64,AA==" },
      { timestampMs: 8_100, dataUrl: "data:image/jpeg;base64,BB==" },
    ]);

    expect(isMediaSceneThumbnailAvailable()).toBe(true);
    await expect(extractProjectMediaThumbnails("project-1", "media-5")).resolves.toEqual(asset);
    await expect(listProjectMediaSceneThumbnails("project-1", "media-5")).resolves.toHaveLength(2);
    expect(invoke).toHaveBeenNthCalledWith(1, "media_extract_scene_thumbnails", {
      projectId: "project-1",
      mediaId: "media-5",
    });
    expect(invoke).toHaveBeenNthCalledWith(2, "media_scene_thumbnails", {
      projectId: "project-1",
      mediaId: "media-5",
    });
  });

  it("returns import counts and the refreshed project asset list", async () => {
    isTauri.mockReturnValue(true);
    const result = {
      assets: [
        {
          id: "media-2",
          projectId: "project-1",
          name: "room-tone.wav",
          kind: "audio",
          extension: "wav",
          sizeBytes: 2_048,
          importedAtMs: 1_800_000_000_000,
          availability: "available",
        },
      ],
      importedCount: 1,
      skippedCount: 1,
      cancelled: false,
    };
    invoke.mockResolvedValueOnce(result);

    await expect(importProjectMedia("project-1")).resolves.toEqual(result);
    expect(invoke).toHaveBeenCalledWith("media_import_files", { projectId: "project-1" });
  });
});
