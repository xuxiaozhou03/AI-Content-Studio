import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectWorkspace } from "./ProjectWorkspace";

const {
  analyzeProjectMediaAudio,
  analyzeProjectMediaQuality,
  detectProjectMediaScenes,
  extractProjectMediaThumbnails,
  getMediaTranscriptionStatus,
  importProjectMedia,
  isMediaAudioAnalysisAvailable,
  isMediaQualityAnalysisAvailable,
  isMediaImportAvailable,
  isMediaProbeAvailable,
  isMediaSceneAnalysisAvailable,
  isMediaSceneThumbnailAvailable,
  listProjectMedia,
  listProjectMediaSceneThumbnails,
  probeProjectMedia,
  transcribeProjectMediaAudio,
  saveProjectMediaShotUnderstanding,
  confirmProjectMediaShotUnderstanding,
  getAgentProviders,
  understandMediaFrames,
} = vi.hoisted(() => ({
  analyzeProjectMediaAudio: vi.fn(),
  analyzeProjectMediaQuality: vi.fn(),
  importProjectMedia: vi.fn(),
  isMediaAudioAnalysisAvailable: vi.fn(() => false),
  isMediaQualityAnalysisAvailable: vi.fn(() => false),
  isMediaImportAvailable: vi.fn(() => false),
  isMediaProbeAvailable: vi.fn(() => false),
  isMediaSceneAnalysisAvailable: vi.fn(() => false),
  isMediaSceneThumbnailAvailable: vi.fn(() => false),
  listProjectMedia: vi.fn(),
  listProjectMediaSceneThumbnails: vi.fn(),
  extractProjectMediaThumbnails: vi.fn(),
  detectProjectMediaScenes: vi.fn(),
  getMediaTranscriptionStatus: vi.fn(),
  transcribeProjectMediaAudio: vi.fn(),
  saveProjectMediaShotUnderstanding: vi.fn(),
  confirmProjectMediaShotUnderstanding: vi.fn(),
  probeProjectMedia: vi.fn(),
  getAgentProviders: vi.fn(),
  understandMediaFrames: vi.fn(),
}));

vi.mock("../../services/runtime", () => ({
  getAgentProviders,
  understandMediaFrames,
}));

vi.mock("../../services/mediaLibrary", () => ({
  analyzeProjectMediaAudio,
  analyzeProjectMediaQuality,
  isMediaAudioAnalysisAvailable,
  isMediaQualityAnalysisAvailable,
  importProjectMedia,
  isMediaImportAvailable,
  isMediaProbeAvailable,
  isMediaSceneAnalysisAvailable,
  isMediaSceneThumbnailAvailable,
  listProjectMedia,
  listProjectMediaSceneThumbnails,
  probeProjectMedia,
  extractProjectMediaThumbnails,
  detectProjectMediaScenes,
  getMediaTranscriptionStatus,
  transcribeProjectMediaAudio,
  saveProjectMediaShotUnderstanding,
  confirmProjectMediaShotUnderstanding,
}));

const project = {
  id: "project-media-test",
  title: "本地素材测试",
  description: "验证项目素材目录",
  creatorId: "creator-a",
  creatorName: "创作者 A",
  status: "创作中" as const,
  progress: 20,
  updatedAt: "刚刚更新",
  accent: "violet" as const,
};

const mediaAsset = {
  id: "media-1",
  projectId: project.id,
  name: "interview.mov",
  kind: "video" as const,
  extension: "mov",
  sizeBytes: 1_048_576,
  importedAtMs: 1_800_000_000_000,
  availability: "available" as const,
};

function renderWorkspace() {
  return render(
    <ProjectWorkspace
      project={project}
      stage="brief"
      scriptDocument={null}
      versions={[]}
      onBack={vi.fn()}
      onStageChange={vi.fn()}
      onScriptDocumentChange={vi.fn()}
      onRestoreVersion={vi.fn()}
      onSelectionChange={vi.fn()}
    />,
  );
}

describe("ProjectWorkspace media library", () => {
  beforeEach(() => {
    analyzeProjectMediaAudio.mockReset();
    analyzeProjectMediaQuality.mockReset();
    getMediaTranscriptionStatus.mockReset().mockResolvedValue({
      available: false,
      message: "本地转写未配置",
      model: null,
    });
    transcribeProjectMediaAudio.mockReset();
    importProjectMedia.mockReset();
    listProjectMedia.mockReset().mockResolvedValue([]);
    isMediaAudioAnalysisAvailable.mockReturnValue(false);
    isMediaQualityAnalysisAvailable.mockReturnValue(false);
    isMediaImportAvailable.mockReturnValue(false);
    isMediaProbeAvailable.mockReturnValue(false);
    isMediaSceneAnalysisAvailable.mockReturnValue(false);
    isMediaSceneThumbnailAvailable.mockReturnValue(false);
    listProjectMediaSceneThumbnails.mockReset();
    extractProjectMediaThumbnails.mockReset();
    probeProjectMedia.mockReset();
    detectProjectMediaScenes.mockReset();
    getAgentProviders.mockReset();
    understandMediaFrames.mockReset();
    saveProjectMediaShotUnderstanding.mockReset();
    confirmProjectMediaShotUnderstanding.mockReset();
  });


  it("sends representative keyframes for structured shot understanding", async () => {
    isMediaImportAvailable.mockReturnValue(true);
    importProjectMedia.mockResolvedValue({
      assets: [mediaAsset],
      importedCount: 1,
      skippedCount: 0,
      cancelled: false,
    });
    listProjectMedia.mockResolvedValue([]);
    probeProjectMedia.mockResolvedValue({
      ...mediaAsset,
      probe: {
        durationMs: 8_000,
        width: 1920,
        height: 1080,
        frameRate: 30,
        videoCodec: "h264",
        audioCodec: null,
        sampleRate: null,
        channels: null,
        hasVideo: true,
        hasAudio: false,
        formatName: "mov",
        probedAtMs: 1_800_000_000_000,
      },
    });
    detectProjectMediaScenes.mockResolvedValue({
      ...mediaAsset,
      sceneAnalysis: {
        threshold: 0.35,
        sceneChanges: [
          { timestampMs: 1_000, thumbnailFile: "frame-1.jpg" },
          { timestampMs: 5_000, thumbnailFile: "frame-2.jpg" },
        ],
        analyzedAtMs: 1_800_000_000_000,
      },
    });
    extractProjectMediaThumbnails.mockResolvedValue({
      ...mediaAsset,
      sceneAnalysis: {
        threshold: 0.35,
        sceneChanges: [{ timestampMs: 1_000, thumbnailFile: "frame-1.jpg" }],
        analyzedAtMs: 1_800_000_000_000,
      },
    });
    listProjectMediaSceneThumbnails
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { timestampMs: 1_000, dataUrl: "data:image/jpeg;base64,ZmFrZTE=" },
        { timestampMs: 5_000, dataUrl: "data:image/jpeg;base64,ZmFrZTI=" },
      ]);
    getAgentProviders.mockResolvedValue({
      providers: [{ id: "openai", executable: true }],
    });
    saveProjectMediaShotUnderstanding.mockResolvedValue({
      ...mediaAsset,
      shotUnderstanding: {
        provider: "openai",
        model: "vision-model",
        promptVersion: "shot-understanding-v1",
        frameTimestampsMs: [1_000, 5_000],
        analyzedAtMs: 1_800_000_000_100,
        analysis: {
          shotSummary: "一名行人穿过街道。",
          subjects: ["行人"],
          actions: ["行走"],
          visualDetails: ["街道"],
          narrativeRoles: ["atmosphere"],
          confidence: 0.8,
          evidence: ["画面中可见行人。"],
        },
      },
    });
    understandMediaFrames.mockResolvedValue({
      requestId: "request-1",
      status: "completed",
      provider: "openai",
      model: "vision-model",
      frameTimestampsMs: [1_000, 5_000],
      applied: false,
      analysis: {
        shotSummary: "一名行人穿过街道。",
        subjects: ["行人"],
        actions: ["行走"],
        visualDetails: ["街道"],
        narrativeRoles: ["atmosphere"],
        confidence: 0.8,
        evidence: ["画面中可见行人。"],
      },
    });

    renderWorkspace();
    fireEvent.click(screen.getByRole("button", { name: "项目素材库" }));
    fireEvent.click(await screen.findByRole("button", { name: "导入素材" }));
    fireEvent.click(await screen.findByRole("button", { name: "理解镜头内容" }));

    expect(await screen.findByText("一名行人穿过街道。")).toBeInTheDocument();
    expect(saveProjectMediaShotUnderstanding).toHaveBeenCalledWith(
      project.id,
      mediaAsset.id,
      expect.objectContaining({ model: "vision-model" }),
    );
    expect(understandMediaFrames).toHaveBeenCalledWith({
      provider: "openai",
      context: expect.stringContaining(project.title),
      frames: [
        { timestampMs: 1_000, dataUrl: "data:image/jpeg;base64,ZmFrZTE=" },
        { timestampMs: 5_000, dataUrl: "data:image/jpeg;base64,ZmFrZTI=" },
      ],
    });

    confirmProjectMediaShotUnderstanding.mockResolvedValue({
      ...mediaAsset,
      shotUnderstanding: {
        provider: "openai",
        model: "vision-model",
        promptVersion: "shot-understanding-v1",
        frameTimestampsMs: [1_000, 5_000],
        analyzedAtMs: 1_800_000_000_100,
        analysis: {
          shotSummary: "一名行人穿过街道。",
          subjects: ["行人"],
          actions: ["行走"],
          visualDetails: ["街道"],
          narrativeRoles: ["atmosphere"],
          confidence: 0.8,
          evidence: ["画面中可见行人。"],
        },
        humanReview: {
          reviewedAnalysis: {
            shotSummary: "人工确认：行人穿过街道。",
            subjects: ["行人"],
            actions: ["穿过街道"],
            visualDetails: ["街道"],
            narrativeRoles: ["evidence"],
            confidence: 0.8,
            evidence: ["画面中可见行人。"],
          },
          reviewedAtMs: 1_800_000_000_200,
        },
      },
    });
    fireEvent.change(screen.getByLabelText("镜头摘要"), {
      target: { value: "人工确认：行人穿过街道。" },
    });
    fireEvent.click(screen.getByRole("button", { name: "确认这份镜头理解" }));
    expect(confirmProjectMediaShotUnderstanding).toHaveBeenCalledWith(
      project.id,
      mediaAsset.id,
      expect.objectContaining({ shotSummary: "人工确认：行人穿过街道。" }),
    );
    expect(await screen.findByText("人工确认版本")).toBeInTheDocument();
  });

  it("keeps local file import disabled in browser preview mode", async () => {
    renderWorkspace();

    fireEvent.click(screen.getByRole("button", { name: "项目素材库" }));

    expect(await screen.findByText("素材库尚为空")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "导入素材" })).toBeDisabled();
    expect(screen.getByText(/请在 macOS 桌面应用中导入/)).toBeInTheDocument();
  });

  it("shows project assets returned by the native import flow", async () => {
    isMediaImportAvailable.mockReturnValue(true);
    isMediaAudioAnalysisAvailable.mockReturnValue(true);
    getMediaTranscriptionStatus.mockResolvedValue({
      available: true,
      message: "本地语音转写已就绪。",
      model: "ggml-small.bin",
    });
    isMediaProbeAvailable.mockReturnValue(true);
    isMediaSceneAnalysisAvailable.mockReturnValue(true);
    isMediaSceneThumbnailAvailable.mockReturnValue(true);
    importProjectMedia.mockResolvedValue({
      assets: [mediaAsset],
      importedCount: 1,
      skippedCount: 0,
      cancelled: false,
    });
    listProjectMedia.mockResolvedValue([]);

    renderWorkspace();
    fireEvent.click(screen.getByRole("button", { name: "项目素材库" }));

    expect(await screen.findByText("素材库尚为空")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "导入素材" }));

    expect(await screen.findByText("interview.mov")).toBeInTheDocument();
    expect(screen.getByText("导入完成：新增 1 项，跳过 0 项。")).toBeInTheDocument();
    expect(screen.getByText("文件可用")).toBeInTheDocument();
    expect(importProjectMedia).toHaveBeenCalledWith(project.id);

    probeProjectMedia.mockResolvedValue({
      ...mediaAsset,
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
    });
    fireEvent.click(screen.getByRole("button", { name: "解析信息" }));

    expect(await screen.findByText(/00:00:12 · 1920 × 1080 · 29.97 fps/)).toBeInTheDocument();
    expect(screen.getByText("已解析 interview.mov 的媒体信息。")).toBeInTheDocument();
    expect(probeProjectMedia).toHaveBeenCalledWith(project.id, mediaAsset.id);

    analyzeProjectMediaAudio.mockResolvedValue({
      ...mediaAsset,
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
      audioAnalysis: {
        silenceThresholdDb: -45,
        minimumSilenceMs: 500,
        silenceSegments: [{ startMs: 1_000, endMs: 2_500 }],
        meanVolumeDb: -22.4,
        maxVolumeDb: -1.8,
        analyzedAtMs: 1_800_000_001_000,
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "分析音频" }));

    expect(await screen.findByText(/静音 1 段/)).toBeInTheDocument();
    expect(screen.getByText(/00:00:01–\s*00:00:02/)).toBeInTheDocument();
    expect(screen.getByText("音频分析完成：检测到 1 段静音。")).toBeInTheDocument();
    expect(analyzeProjectMediaAudio).toHaveBeenCalledWith(project.id, mediaAsset.id);

    transcribeProjectMediaAudio.mockResolvedValue({
      ...mediaAsset,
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
      transcription: {
        provider: "whisper.cpp",
        model: "ggml-small.bin",
        language: "zh",
        segments: [
          { startMs: 1_200, endMs: 2_800, text: "这是一段本地语音转写。" },
          { startMs: 3_000, endMs: 4_200, text: "每段都带有时间码。" },
        ],
        transcribedAtMs: 1_800_000_002_000,
      },
    });
    fireEvent.click(await screen.findByRole("button", { name: "生成转写" }));

    expect(await screen.findByText("这是一段本地语音转写。")).toBeInTheDocument();
    expect(screen.getByText("每段都带有时间码。")).toBeInTheDocument();
    expect(screen.getByText("语音转写完成：识别到 2 段。")).toBeInTheDocument();
    expect(transcribeProjectMediaAudio).toHaveBeenCalledWith(project.id, mediaAsset.id);

    detectProjectMediaScenes.mockResolvedValue({
      ...mediaAsset,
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
    });
    fireEvent.click(screen.getByRole("button", { name: "检测镜头变化" }));

    expect(await screen.findByText("镜头变化 · 2 处")).toBeInTheDocument();
    expect(screen.getByText("00:00:02")).toBeInTheDocument();
    expect(screen.getByText("00:00:08")).toBeInTheDocument();
    expect(screen.getByText("镜头变化检测完成：2 处。")).toBeInTheDocument();
    expect(detectProjectMediaScenes).toHaveBeenCalledWith(project.id, mediaAsset.id);

    extractProjectMediaThumbnails.mockResolvedValue({
      ...mediaAsset,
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
        sceneChanges: [
          { timestampMs: 2_400, thumbnailFile: "frame-01.jpg" },
          { timestampMs: 8_100, thumbnailFile: "frame-02.jpg" },
        ],
        analyzedAtMs: 1_800_000_001_000,
      },
    });
    listProjectMediaSceneThumbnails.mockResolvedValue([
      { timestampMs: 2_400, dataUrl: "data:image/jpeg;base64,AA==" },
      { timestampMs: 8_100, dataUrl: "data:image/jpeg;base64,BB==" },
    ]);
    fireEvent.click(screen.getByRole("button", { name: "生成关键帧缩略图" }));

    expect(await screen.findByAltText("镜头变化画面 1")).toBeInTheDocument();
    expect(screen.getByAltText("镜头变化画面 2")).toHaveAttribute(
      "src",
      "data:image/jpeg;base64,BB==",
    );
    expect(screen.getByRole("button", { name: "查看关键帧" })).toBeInTheDocument();
    expect(screen.getByText("关键帧预览已生成：2 张。")).toBeInTheDocument();
    expect(extractProjectMediaThumbnails).toHaveBeenCalledWith(project.id, mediaAsset.id);
    expect(listProjectMediaSceneThumbnails).toHaveBeenCalledWith(project.id, mediaAsset.id);

    listProjectMediaSceneThumbnails.mockResolvedValueOnce([
      { timestampMs: 2_400, dataUrl: "data:image/jpeg;base64,AA==" },
    ]);
    fireEvent.click(screen.getByRole("button", { name: "查看关键帧" }));

    expect(await screen.findByText("关键帧文件不完整或已丢失，请重新生成。")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "生成关键帧缩略图" })).toBeInTheDocument();
  });
});
