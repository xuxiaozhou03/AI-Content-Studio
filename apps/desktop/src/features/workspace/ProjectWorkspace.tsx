import { useEffect, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import {
  CheckCircle2,
  Clapperboard,
  Download,
  Eye,
  FileVideo,
  FolderOpen,
  type LucideIcon,
} from "lucide-react";
import { ScriptStudio } from "../script-studio/ScriptStudio";
import type {
  MediaUnderstandingAnalysis,
  MediaUnderstandingResponse,
  PreparedRenderJob,
  RenderExecutionResult,
  RenderPlan,
  OnlineVideoAsset,
  OnlineVideoAssetSearchResponse,
} from "@studio/contracts";
import { resolveShotComposition } from "../script-studio/model";
import type { ScriptDocument } from "../script-studio/model";
import {
  getAgentProviders,
  runAgent,
  searchOnlineVideoAssets,
  understandMediaFrames,
} from "../../services/runtime";
import {
  analyzeProjectMediaAudio,
  downloadAndImportOnlineVideo,
  analyzeProjectMediaQuality,
  detectProjectMediaScenes,
  saveProjectMediaShotUnderstanding,
  confirmProjectMediaShotUnderstanding,
  saveProjectMediaShotRecord,
  getMediaTranscriptionStatus,
  extractProjectMediaThumbnails,
  importProjectMedia,
  isMediaAudioAnalysisAvailable,
  isMediaQualityAnalysisAvailable,
  isMediaImportAvailable,
  isMediaProbeAvailable,
  isMediaSceneAnalysisAvailable,
  isMediaSceneThumbnailAvailable,
  listProjectMedia,
  listProjectMediaSceneThumbnails,
  sampleProjectMediaTemporalFrames,
  saveProjectMediaTemporalReview,
  confirmProjectMediaTemporalReview,
  probeProjectMedia,
  type MediaAssetSummary,
  type MediaProbeSummary,
  type MediaSceneThumbnailSummary,
  type MediaTranscriptionStatus,
  type MediaTranscriptionSummary,
  transcribeProjectMediaAudio,
  generateProjectVoiceover,
  prepareProjectRenderJob,
  executeProjectRenderJob,
  sampleProjectRenderOutputFrames,
  analyzeProjectRenderOutputAudio,
  type RenderOutputAudioAnalysis,
} from "../../services/mediaLibrary";
import type { AiSelectionContext, ProjectSummary, ProjectVersion, WorkspaceStage } from "./model";
import { applyShotMatchCandidate, buildShotMatchRequests, matchShotRequestsToMedia, recordShotMatchRejection, setShotSelectionLocked } from "./shotMatching";
import { buildMediaShotRanges, selectLongestMediaShotRanges, type MediaShotRange } from "./mediaShotRanges";
import { createShotDecisionProposal } from "./shotDecision";
import { buildEditSequencePlan } from "./editSequencePlan";
import { compileRenderPlan } from "./renderPlan";
import { parseNarrationReviewReport, type NarrationReviewReport } from "./renderReview";
import { applyReviewEditProposal, parseReviewEditProposal, type ReviewEditProposal } from "./renderEditProposals";

interface ProjectWorkspaceProps {
  project: ProjectSummary;
  stage: WorkspaceStage;
  scriptDocument: ScriptDocument | null;
  versions: ProjectVersion[];
  onBack: () => void;
  onStageChange: (stage: WorkspaceStage) => void;
  onScriptDocumentChange: (document: ScriptDocument | null, label?: string) => void;
  onRestoreVersion: (version: ProjectVersion) => void;
  onSelectionChange: (context: AiSelectionContext | null) => void;
}

const stages: {
  id: WorkspaceStage;
  label: string;
  detail: string;
  icon: LucideIcon;
}[] = [
  { id: "brief", label: "创作简报", detail: "明确主题与立场", icon: FileVideo },
  { id: "thesis", label: "观点", detail: "命题、论点与证据", icon: Clapperboard },
  { id: "narrative", label: "叙事设计", detail: "Beat 顺序与情绪", icon: Clapperboard },
  {
    id: "script",
    label: "镜头 / 脚本",
    detail: "Script · Visual · Audio · Subtitle",
    icon: Clapperboard,
  },
  { id: "preview", label: "合成预览", detail: "生成完整视频", icon: Eye },
  { id: "delivery", label: "交付", detail: "确认并导出", icon: Download },
];

function describeMediaTranscription(transcription: MediaTranscriptionSummary): string {
  const language = transcription.language ?? "语言未识别";
  return `${transcription.segments.length} 段 · ${language} · ${transcription.model}`;
}

function formatMediaDuration(durationMs: number | null | undefined): string {
  if (durationMs === null || durationMs === undefined) return "时长未知";
  const totalSeconds = Math.floor(durationMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
}

function describeMediaProbe(probe: MediaProbeSummary): string {
  const details = [formatMediaDuration(probe.durationMs)];
  if (probe.width && probe.height) details.push(`${probe.width} × ${probe.height}`);
  if (probe.frameRate) details.push(`${probe.frameRate.toFixed(2)} fps`);
  if (probe.videoCodec) details.push(probe.videoCodec.toUpperCase());
  if (probe.audioCodec) details.push(probe.audioCodec.toUpperCase());
  if (probe.sampleRate && probe.channels) {
    details.push(`${probe.sampleRate / 1000} kHz · ${probe.channels} 声道`);
  }
  return details.join(" · ");
}

function formatMediaSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const mediaKindLabels: Record<MediaAssetSummary["kind"], string> = {
  video: "视频",
  audio: "音频",
  image: "图片",
};

function describeReviewProposalBefore(
  proposal: ReviewEditProposal,
  assets: MediaAssetSummary[],
): string {
  if (proposal.field === "audio-mix") {
    try {
      const mix = JSON.parse(proposal.expectedBefore) as { gainDb?: number; fadeInMs?: number; fadeOutMs?: number };
      if (Number.isFinite(mix.gainDb) && Number.isFinite(mix.fadeInMs) && Number.isFinite(mix.fadeOutMs)) {
        return String(mix.gainDb) + " dB · 淡入 " + mix.fadeInMs + " ms · 淡出 " + mix.fadeOutMs + " ms";
      }
    } catch {
      // Fall back to the exact snapshot for diagnostics.
    }
    return proposal.expectedBefore;
  }
  if (proposal.field !== "visual-source") return proposal.expectedBefore;
  try {
    const source = JSON.parse(proposal.expectedBefore) as { kind?: string; mediaId?: string; searchIntent?: string };
    if (source.kind === "media" && source.mediaId) {
      return assets.find((asset) => asset.id === source.mediaId)?.name ?? source.mediaId;
    }
    if (source.kind === "unresolved") return source.searchIntent ?? "未匹配素材";
  } catch {
    // Preserve the original source payload when it cannot be decoded.
  }
  return proposal.expectedBefore;
}

export function ProjectWorkspace({
  project,
  stage,
  scriptDocument,
  versions,
  onBack,
  onStageChange,
  onScriptDocumentChange,
  onRestoreVersion,
  onSelectionChange,
}: ProjectWorkspaceProps) {
  const [assetLibraryOpen, setAssetLibraryOpen] = useState(false);
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [mediaAssets, setMediaAssets] = useState<MediaAssetSummary[]>([]);
  const [onlineSearchResultsByShot, setOnlineSearchResultsByShot] = useState<
    Record<string, OnlineVideoAssetSearchResponse>
  >({});
  const [onlineSearchingIds, setOnlineSearchingIds] = useState<string[]>([]);
  const [onlineDownloadingIds, setOnlineDownloadingIds] = useState<string[]>([]);
  const [onlineAssetAssessments, setOnlineAssetAssessments] = useState<Record<string, { score: number; verdict: string; reasons: string[]; gaps: string[] }>>({});
  const [mediaProbingIds, setMediaProbingIds] = useState<string[]>([]);
  const [sceneAnalyzingIds, setSceneAnalyzingIds] = useState<string[]>([]);
  const [audioAnalyzingIds, setAudioAnalyzingIds] = useState<string[]>([]);
  const [qualityAnalyzingIds, setQualityAnalyzingIds] = useState<string[]>([]);
  const [understandingIds, setUnderstandingIds] = useState<string[]>([]);
  const [shotUnderstandingIds, setShotUnderstandingIds] = useState<string[]>([]);
  const [understandingDrafts, setUnderstandingDrafts] = useState<Record<string, MediaUnderstandingAnalysis>>({});
  const [reviewSavingIds, setReviewSavingIds] = useState<string[]>([]);
  const [transcribingIds, setTranscribingIds] = useState<string[]>([]);
  const [transcriptionStatus, setTranscriptionStatus] = useState<MediaTranscriptionStatus | null>(
    null,
  );
  const [thumbnailLoadingIds, setThumbnailLoadingIds] = useState<string[]>([]);
  const [thumbnailGeneratingIds, setThumbnailGeneratingIds] = useState<string[]>([]);
  const [sceneThumbnailsByAsset, setSceneThumbnailsByAsset] = useState<
    Record<string, MediaSceneThumbnailSummary[]>
  >({});
  const [candidateThumbnailsByKey, setCandidateThumbnailsByKey] = useState<
    Record<string, MediaSceneThumbnailSummary[]>
  >({});
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaMessage, setMediaMessage] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [renderPreparing, setRenderPreparing] = useState(false);
  const [voiceoverGenerating, setVoiceoverGenerating] = useState(false);
  const [preparedRenderJob, setPreparedRenderJob] = useState<PreparedRenderJob | null>(null);
  const [preparedRenderPlan, setPreparedRenderPlan] = useState<RenderPlan | null>(null);
  const [preparedRenderDocument, setPreparedRenderDocument] = useState<ScriptDocument | null>(null);
  const [reviewEditProposals, setReviewEditProposals] = useState<Record<string, ReviewEditProposal>>({});
  const [reviewEditLoadingKeys, setReviewEditLoadingKeys] = useState<string[]>([]);
  const [reviewEditErrors, setReviewEditErrors] = useState<Record<string, string>>({});
  const [preparedRenderScript, setPreparedRenderScript] = useState<Array<{
    segment: string; shotId: string; shot: string; narration: string; audioDirection: string; subtitle: string;
  }>>([]);
  const [renderExecuting, setRenderExecuting] = useState(false);
  const [renderExecution, setRenderExecution] = useState<RenderExecutionResult | null>(null);
  const [renderPreviewError, setRenderPreviewError] = useState<string | null>(null);
  const [renderReviewRunning, setRenderReviewRunning] = useState(false);
  const [renderReview, setRenderReview] = useState<MediaUnderstandingResponse | null>(null);
  const [renderReviewFrames, setRenderReviewFrames] = useState<MediaSceneThumbnailSummary[]>([]);
  const [renderReviewError, setRenderReviewError] = useState<string | null>(null);
  const [renderAudioReviewRunning, setRenderAudioReviewRunning] = useState(false);
  const [renderAudioReview, setRenderAudioReview] = useState<RenderOutputAudioAnalysis | null>(null);
  const [renderAudioReviewError, setRenderAudioReviewError] = useState<string | null>(null);
  const [renderNarrationReviewRunning, setRenderNarrationReviewRunning] = useState(false);
  const [renderNarrationReview, setRenderNarrationReview] = useState<string | null>(null);
  const [renderNarrationReport, setRenderNarrationReport] = useState<NarrationReviewReport | null>(null);
  const [renderNarrationReviewError, setRenderNarrationReviewError] = useState<string | null>(null);
  const mediaOperationInProgress =
    voiceoverGenerating ||
    mediaLoading ||
    mediaProbingIds.length > 0 ||
    sceneAnalyzingIds.length > 0 ||
    audioAnalyzingIds.length > 0 ||
    qualityAnalyzingIds.length > 0 ||
    understandingIds.length > 0 ||
    shotUnderstandingIds.length > 0 ||
    transcribingIds.length > 0 ||
    thumbnailLoadingIds.length > 0 ||
    thumbnailGeneratingIds.length > 0 ||
    onlineSearchingIds.length > 0 ||
    onlineDownloadingIds.length > 0;
  const mediaAudioAnalysisAvailable = isMediaAudioAnalysisAvailable();
  const mediaQualityAnalysisAvailable = isMediaQualityAnalysisAvailable();
  const mediaImportAvailable = isMediaImportAvailable();
  const mediaProbeAvailable = isMediaProbeAvailable();
  const mediaSceneAnalysisAvailable = isMediaSceneAnalysisAvailable();
  const mediaSceneThumbnailAvailable = isMediaSceneThumbnailAvailable();
  const shotMatchResults = scriptDocument
    ? matchShotRequestsToMedia(buildShotMatchRequests(scriptDocument, mediaAssets), mediaAssets)
    : [];
  const shotDecisionProposals = new Map(
    shotMatchResults.map(({ request, candidates }) => [
      request.shotId,
      createShotDecisionProposal(request, candidates),
    ] as const),
  );
  const editSequencePlan = scriptDocument
    ? buildEditSequencePlan(scriptDocument, shotDecisionProposals)
    : null;
  const renderPlanCompilation = scriptDocument ? compileRenderPlan(scriptDocument) : null;
  const pendingVoiceoverCount = scriptDocument
    ? scriptDocument.segments.reduce((count, segment) => count + segment.shots.reduce((shotCount, shot) => {
        const composition = resolveShotComposition(shot, Math.max(1, Math.round(segment.durationSeconds * 1000)));
        return shotCount + composition.audio.filter((clip) =>
          clip.kind === "voiceover" &&
          clip.source.kind === "pending-generation" &&
          (clip.scriptLineIds ?? []).some((lineId) =>
            composition.script.some((line) => line.id === lineId && line.kind === "voiceover" && line.text.trim()),
          ),
        ).length;
      }, 0), 0)
    : 0;

  const renderPreviewUrl = renderExecution?.status === "completed"
    ? convertFileSrc(renderExecution.outputPath)
    : null;


  async function generatePendingVoiceovers() {
    if (!scriptDocument || voiceoverGenerating || pendingVoiceoverCount === 0) return;
    setVoiceoverGenerating(true);
    setMediaError(null);
    let generatedCount = 0;
    const failures: string[] = [];
    const nextDocument: ScriptDocument = {
      ...scriptDocument,
      segments: scriptDocument.segments.map((segment) => ({
        ...segment,
        shots: segment.shots.map((shot) => ({ ...shot })),
      })),
    };
    try {
      for (const segment of nextDocument.segments) {
        for (const shot of segment.shots) {
          const composition = resolveShotComposition(
            shot,
            Math.max(1, Math.round(segment.durationSeconds * 1000)),
          );
          let changed = false;
          for (const line of composition.script) {
            if (line.kind !== "voiceover" || !line.text.trim()) continue;
            const clip = composition.audio.find((item) =>
              item.kind === "voiceover" &&
              item.source.kind === "pending-generation" &&
              item.scriptLineIds?.includes(line.id),
            );
            if (!clip) continue;
            try {
              const asset = await generateProjectVoiceover(project.id, line.text, "marin");
              const durationMs = asset.probe?.durationMs;
              if (!durationMs || durationMs <= 0) {
                throw new Error("生成音频没有可用的时长探测结果。");
              }
              const startMs = line.startMs ?? clip.timelineStartMs;
              line.startMs = startMs;
              line.endMs = startMs + durationMs;
              // Only move a subtitle cue when it is an exact textual match for
              // this Script line. Split/condensed captions need explicit mapping.
              for (const cue of composition.subtitle) {
                if (cue.text.trim() === line.text.trim()) {
                  cue.startMs = startMs;
                  cue.endMs = startMs + durationMs;
                }
              }
              clip.timelineStartMs = startMs;
              clip.durationMs = durationMs;
              clip.source = {
                kind: "media",
                mediaId: asset.id,
                sourceStartMs: 0,
                sourceEndMs: durationMs,
              };
              composition.durationMs = Math.max(composition.durationMs, startMs + durationMs);
              generatedCount += 1;
              changed = true;
            } catch (error) {
              failures.push(`${shot.title}：${error instanceof Error ? error.message : "生成失败"}`);
            }
          }
          if (changed) shot.composition = composition;
        }
      }
      if (generatedCount > 0) {
        onScriptDocumentChange(nextDocument, "生成旁白并绑定真实音频素材");
        const assets = await listProjectMedia(project.id);
        setMediaAssets(assets);
      }
      setMediaMessage(
        generatedCount > 0
          ? `已生成并入库 ${generatedCount} 段旁白，时长已按音频探测结果回写到 Script/Audio。请重新检查时间线与字幕。`
          : "没有生成新的旁白音频。",
      );
      if (failures.length > 0) {
        setMediaError(`有 ${failures.length} 段旁白未生成：${failures.slice(0, 3).join("；")}`);
      }
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "旁白生成流程失败。");
    } finally {
      setVoiceoverGenerating(false);
    }
  }

  async function prepareRenderJob() {
    if (!scriptDocument || !renderPlanCompilation) return;
    if (!renderPlanCompilation.ok) {
      setMediaError("暂时不能准备渲染：" + renderPlanCompilation.issues.slice(0, 5).join("；"));
      return;
    }
    const scriptAudioSnapshot = scriptDocument.segments.flatMap((segment) =>
      segment.shots.map((shot) => ({
        segment: segment.title,
        shotId: shot.id,
        shot: shot.title,
        narration: shot.script,
        audioDirection: shot.audio,
        subtitle: shot.subtitle,
      })),
    );
    setRenderPreparing(true);
    try {
      const baseName = project.title
        .normalize("NFKD")
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48) || "video";
      const outputFileName = baseName + "-" + Date.now() + ".mp4";
      const job = await prepareProjectRenderJob(project.id, renderPlanCompilation.plan, outputFileName);
      setPreparedRenderJob(job);
      setPreparedRenderPlan(renderPlanCompilation.plan);
      setPreparedRenderDocument(scriptDocument);
      setPreparedRenderScript(scriptAudioSnapshot);
      setReviewEditProposals({});
      setReviewEditErrors({});
      setRenderExecution(null);
      setRenderPreviewError(null);
      setRenderReview(null);
      setRenderReviewError(null);
      setRenderAudioReview(null);
      setRenderAudioReviewError(null);
      setRenderNarrationReview(null);
      setRenderNarrationReport(null);
      setRenderNarrationReviewError(null);
      setMediaError(null);
      setMediaMessage("渲染任务已准备：" + job.jobId + "。当前只完成输入快照和校验，尚未生成视频。");
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "准备渲染任务失败。");
    } finally {
      setRenderPreparing(false);
    }
  }

  async function executeRenderJob() {
    if (!preparedRenderJob || renderExecuting || renderExecution) return;
    setRenderExecuting(true);
    try {
      const result = await executeProjectRenderJob(preparedRenderJob.jobId);
      setRenderExecution(result);
      setRenderPreviewError(null);
      if (result.status === "completed") {
        setMediaError(null);
        setMediaMessage("视频已生成：" + result.outputPath);
      } else {
        setMediaError(result.errorMessage || "FFmpeg 渲染失败。");
      }
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "执行渲染任务失败。");
    } finally {
      setRenderExecuting(false);
    }
  }
  async function reviewRenderedVideo() {
    if (!preparedRenderJob || renderExecution?.status !== "completed" || renderReviewRunning) return;
    setRenderReviewRunning(true);
    setRenderReviewError(null);
    setRenderReview(null);
    setRenderReviewFrames([]);
    try {
      const providers = await getAgentProviders();
      const provider = providers.providers.find((item) => item.executable)?.id;
      if (!provider) {
        throw new Error("没有可用的视觉理解模型。请先配置 OpenAI 或 Anthropic Provider。");
      }
      const frames = await sampleProjectRenderOutputFrames(preparedRenderJob.jobId, 8);
      setRenderReviewFrames(frames);
      const review = await understandMediaFrames({
        provider,
        context: [
          "[FINAL_RENDER_REVIEW]",
          "你正在审查刚刚渲染完成的最终视频，而不是原始素材。",
          "请从叙事连贯性、镜头内容与脚本意图的对应、画面构图、可见剪辑断点和整体视觉一致性角度给出审片观察。",
          "只能根据本次提供的成片抽样关键帧作判断。抽样帧并非连续视频，不得声称观察到帧间运动、精确剪辑点、音画同步或音频质量。",
          "将发现分为 confirmed（抽样帧直接支持）、possible（值得复核）和 unknown（证据不足）；不确定时明确说明。",
          "不要编造时间码范围；每条 evidence 应引用至少一个实际输入时间码。优先给出可执行的最小修改建议，不要直接修改项目。",
          "项目：" + project.title,
          "创作者档案 ID：" + project.creatorId,
          "脚本结构：" + (scriptDocument?.segments.map((segment) => segment.title + "：" + segment.shots.map((shot) => shot.title + " — " + shot.visual).join("；")).join("；").slice(0, 2_500) ?? "无可用脚本"),
          "输出视频时长：" + preparedRenderJob.durationMs + " ms",
        ].join("\n"),
        frames: frames.map((frame) => ({ timestampMs: frame.timestampMs, dataUrl: frame.dataUrl })),
      });
      if (!("analysis" in review)) {
        throw new Error(review.error?.message ?? "视觉模型未能完成成片审查。");
      }
      setRenderReview(review);
    } catch (error) {
      setRenderReviewError(error instanceof Error ? error.message : "自动审片失败。");
    } finally {
      setRenderReviewRunning(false);
    }
  }

  async function reviewRenderedAudio() {
    if (!preparedRenderJob || renderExecution?.status !== "completed" || renderAudioReviewRunning) return;
    setRenderAudioReviewRunning(true);
    setRenderAudioReviewError(null);
    setRenderAudioReview(null);
    try {
      const result = await analyzeProjectRenderOutputAudio(preparedRenderJob.jobId);
      setRenderAudioReview(result);
    } catch (error) {
      setRenderAudioReviewError(error instanceof Error ? error.message : "成片音频分析失败。");
    } finally {
      setRenderAudioReviewRunning(false);
    }
  }

  async function reviewRenderedNarration() {
    const transcript = renderAudioReview?.transcription;
    if (!preparedRenderJob || renderExecution?.status !== "completed" || !transcript || renderNarrationReviewRunning) return;
    setRenderNarrationReviewRunning(true);
    setRenderNarrationReviewError(null);
    setRenderNarrationReview(null);
    setRenderNarrationReport(null);
    try {
      const providers = await getAgentProviders();
      const provider = providers.providers.find((item) => item.executable)?.id;
      if (!provider) throw new Error("没有可用的文本 Agent，请先配置模型 Provider。");
      const scriptAudio = preparedRenderScript;
      const transcriptText = transcript.segments.slice(0, 400).map((item) => ({
        startMs: item.startMs,
        endMs: item.endMs,
        text: item.text,
      }));
      const result = await runAgent({
        provider,
        prompt: [
          "你是最终成片的旁白与声音脚本核对 Agent。请比较实际成片的本地 Whisper 转写与脚本中每个 Shot 的 narration/audio/subtitle。",
          "只做文本内容核对：找出可能漏读、错读、顺序异常、额外语句、字幕与旁白文本明显不一致的地方；每条问题必须引用转写中的真实 startMs/endMs。",
          "不要判断波形级音画同步、语气情绪、发音清晰度、背景音乐混音、音效品质或转写未覆盖的声音。Whisper 可能识别错误；把疑点标记为待人工试听，不要把转写当作绝对真值。",
          "按严格 JSON 输出：summary 字符串，findings 数组（severity: high/medium/low，startMs，endMs，issue，scriptReference，transcriptEvidence，suggestion），unmatchedScript 字符串数组，extraTranscript 字符串数组。startMs/endMs 必须是最终成片的绝对毫秒时间码，满足 0 <= startMs < endMs <= durationMs；不得用源素材时间码，不得估造脚本未提供的时间。renderTimeline 是这次真实渲染的 Shot 绝对时间区间；问题跨越多个 Shot 时保留完整时间范围。没有问题返回空数组。不要修改项目。",
        ].join("\n"),
        context: JSON.stringify({
          project: project.title,
          durationMs: preparedRenderJob.durationMs,
          transcriptionProvider: transcript.provider,
          transcriptionModel: transcript.model,
          scriptAudio,
          renderTimeline: preparedRenderPlan?.shots.map((shot) => ({
            ...shot,
            shotTitle: scriptAudio.find((item) => item.shotId === shot.shotId)?.shot ?? shot.shotId,
          })) ?? [],
          actualTranscript: transcriptText,
        }),
      });
      if (!("assistantMessage" in result)) {
        throw new Error(result.error?.message ?? "旁白与脚本核对失败。");
      }
      setRenderNarrationReview(result.assistantMessage);
      if (preparedRenderPlan) {
        setRenderNarrationReport(parseNarrationReviewReport(result.assistantMessage, preparedRenderPlan));
      }
    } catch (error) {
      setRenderNarrationReviewError(error instanceof Error ? error.message : "旁白与脚本核对失败。");
    } finally {
      setRenderNarrationReviewRunning(false);
    }
  }

  function findShotInDocument(document: ScriptDocument, shotId: string) {
    for (const segment of document.segments) {
      const shot = segment.shots.find((item) => item.id === shotId);
      if (shot) return { segment, shot };
    }
    return null;
  }

  function reviewProposalKey(findingId: string, shotId: string) {
    return findingId + ":" + shotId;
  }

  async function generateReviewEditProposal(
    finding: NonNullable<NarrationReviewReport>["findings"][number],
    shotId: string,
  ) {
    const key = reviewProposalKey(finding.id, shotId);
    if (!scriptDocument || !preparedRenderDocument || reviewEditLoadingKeys.includes(key)) return;
    setReviewEditLoadingKeys((current) => [...current, key]);
    setReviewEditErrors((current) => ({ ...current, [key]: "" }));
    try {
      const snapshot = findShotInDocument(preparedRenderDocument, shotId);
      const current = findShotInDocument(scriptDocument, shotId);
      if (!snapshot || !current || JSON.stringify(snapshot.shot) !== JSON.stringify(current.shot)) {
        throw new Error("该 Shot 在渲染后已被修改。请先重新渲染，再基于新成片生成提案，避免把旧问题应用到新脚本。");
      }
      const durationMs = Math.max(1, Math.round(snapshot.segment.durationSeconds * 1_000));
      const composition = resolveShotComposition(snapshot.shot, durationMs);
      const providers = await getAgentProviders();
      const provider = providers.providers.find((item) => item.executable)?.id;
      if (!provider) throw new Error("没有可用的文本 Agent，请先配置模型 Provider。");
      const result = await runAgent({
        provider,
        prompt: [
          "你是严谨的剪辑修改提案 Agent。针对一个已经映射到最终成片时间线的问题，只能提出一项最小修改；可修改 Script 文本、Subtitle 文本、替换一个 Visual 片段的源素材，或调整一个非语音 Audio 层的混音参数。",
          "只允许 field 为 script、subtitle、visual-source 或 audio-mix。audio-mix 只能调整 kind 为 music、ambience、sound-effect 的 Audio Clip 的 gainDb、fadeInMs、fadeOutMs，不得改变 source、时间线位置、时长、Audio 类型或其他轨道。gainDb 必须在 -60 到 12 dB，fadeInMs/fadeOutMs 必须是 0 到该 Clip.durationMs 的整数。expectedBefore 必须是目标 Clip 当前 {gainDb,fadeInMs,fadeOutMs} 对象按该键顺序 JSON.stringify 的完整字符串。audio-mix 输出 audioGainDb、audioFadeInMs、audioFadeOutMs。不得调整 voiceover/dialogue，避免改动人声录音。visual-source 只能替换目标 Visual Clip 的视频素材和源片段区间；不得改变 Clip 的时间线位置、时长、播放速度、裁切、其他 Visual、Audio、字幕或镜头顺序。不得生成多个改动。",
          "Script/Subtitle 的 itemId 必须从输入结构中原样选择；仅当 composition.subtitle 为空且 legacySubtitle 非空时，subtitle 可用 legacy。expectedBefore 必须逐字复制目标原文。visual-source 的 itemId 必须是 composition.visual[].id，expectedBefore 必须是该 Clip 当前 source 对象的 JSON 字符串；sourceMediaId 必须来自 availableVideoAssets，sourceStartMs/sourceEndMs 必须落在该素材时长内，且源区间长度不得短于 Clip.durationMs * playbackRate。visual-source 输出还需 sourceMediaId、sourceStartMs、sourceEndMs，proposedAfter 写清替换后的素材名称。不得改动时间线参数。",
          "若没有明确且安全的允许类型目标（Script、Subtitle、Visual 或 Audio），返回 {\"notApplicable\":true,\"reason\":\"...\"}。不得臆造新目标或把 Whisper 转写当作绝对真值。",
          "严格 JSON 输出字段：field、itemId、expectedBefore、proposedAfter、rationale；visual-source 另含 sourceMediaId、sourceStartMs、sourceEndMs；audio-mix 另含 audioGainDb、audioFadeInMs、audioFadeOutMs。无安全方案时返回包含 notApplicable=true 与 reason 的 JSON 对象。不要 Markdown，不要直接修改项目。",
        ].join("\n"),
        context: JSON.stringify({
          finding: {
            timecode: [finding.startMs, finding.endMs],
            severity: finding.severity,
            issue: finding.issue,
            transcriptEvidence: finding.transcriptEvidence,
            scriptReference: finding.scriptReference,
            suggestedDirection: finding.suggestion,
          },
          targetShot: {
            id: snapshot.shot.id,
            title: snapshot.shot.title,
            selectionLocked: snapshot.shot.selectionLocked === true,
            legacyScript: snapshot.shot.script,
            legacySubtitle: snapshot.shot.subtitle,
            composition,
          },
          availableVideoAssets: mediaAssets
            .filter((asset) => asset.kind === "video" && asset.availability === "available" && Number.isFinite(asset.probe?.durationMs))
            .slice(0, 40)
            .map((asset) => ({
              id: asset.id,
              name: asset.name,
              durationMs: asset.probe?.durationMs ?? null,
              source: asset.source ? {
                provider: asset.source.provider,
                creatorName: asset.source.creatorName,
                licenseName: asset.source.licenseName,
              } : null,
              shots: (asset.shots ?? []).slice(0, 8).map((item) => {
                const analysis = item.humanReview?.reviewedAnalysis ?? item.analysis;
                return {
                  startMs: item.startMs,
                  endMs: item.endMs,
                  humanReviewed: Boolean(item.humanReview),
                  shotSummary: analysis.shotSummary,
                  subjects: analysis.subjects.slice(0, 4),
                  actions: analysis.actions.slice(0, 4),
                  visualDetails: analysis.visualDetails.slice(0, 4),
                  evidence: analysis.evidence.slice(0, 3),
                };
              }),
              assetUnderstanding: asset.shotUnderstanding ? {
                humanReviewed: Boolean(asset.shotUnderstanding.humanReview),
                shotSummary: (asset.shotUnderstanding.humanReview?.reviewedAnalysis ?? asset.shotUnderstanding.analysis).shotSummary,
                subjects: (asset.shotUnderstanding.humanReview?.reviewedAnalysis ?? asset.shotUnderstanding.analysis).subjects.slice(0, 4),
                actions: (asset.shotUnderstanding.humanReview?.reviewedAnalysis ?? asset.shotUnderstanding.analysis).actions.slice(0, 4),
                visualDetails: (asset.shotUnderstanding.humanReview?.reviewedAnalysis ?? asset.shotUnderstanding.analysis).visualDetails.slice(0, 4),
              } : null,
            })),
        }),
      });
      if (!("assistantMessage" in result)) {
        throw new Error(result.error?.message ?? "生成修改提案失败。");
      }
      const proposal = parseReviewEditProposal(
        result.assistantMessage,
        finding.id,
        shotId,
        snapshot.shot,
        durationMs,
        mediaAssets
          .filter((asset) => asset.kind === "video" && asset.availability === "available")
          .map((asset) => ({ id: asset.id, name: asset.name, durationMs: asset.probe?.durationMs ?? null })),
      );
      if (!proposal) {
        let reason = "Agent 返回的修改目标、原文或结构未通过校验，未生成可应用提案。";
        try {
          const parsed = JSON.parse(result.assistantMessage);
          if (parsed && parsed.notApplicable === true && typeof parsed.reason === "string") reason = parsed.reason.slice(0, 300);
        } catch {
          // Keep the conservative validation message for malformed model output.
        }
        throw new Error(reason);
      }
      setReviewEditProposals((current) => ({ ...current, [key]: proposal }));
    } catch (error) {
      setReviewEditErrors((current) => ({
        ...current,
        [key]: error instanceof Error ? error.message : "生成修改提案失败。",
      }));
    } finally {
      setReviewEditLoadingKeys((current) => current.filter((item) => item !== key));
    }
  }

  function confirmReviewEditProposal(key: string) {
    const proposal = reviewEditProposals[key];
    if (!proposal || !scriptDocument || !preparedRenderDocument) return;
    const snapshot = findShotInDocument(preparedRenderDocument, proposal.shotId);
    const current = findShotInDocument(scriptDocument, proposal.shotId);
    if (!snapshot || !current || JSON.stringify(snapshot.shot) !== JSON.stringify(current.shot)) {
      setReviewEditErrors((errors) => ({ ...errors, [key]: "当前 Shot 已不同于渲染快照，提案已失效。请重新渲染后再生成新提案。" }));
      return;
    }
    const updated = applyReviewEditProposal(
      scriptDocument,
      proposal,
      mediaAssets
        .filter((asset) => asset.kind === "video" && asset.availability === "available")
        .map((asset) => ({ id: asset.id, name: asset.name, durationMs: asset.probe?.durationMs ?? null })),
    );
    if (!updated) {
      setReviewEditErrors((errors) => ({ ...errors, [key]: "提案原文与当前 Composition 不一致，拒绝覆盖创作者修改。" }));
      return;
    }
    onScriptDocumentChange(updated, "确认成片审查修改提案");
    setReviewEditProposals((currentProposals) => {
      const next = { ...currentProposals };
      delete next[key];
      return next;
    });
    setReviewEditErrors({});
    setReviewEditProposals({});
    setPreparedRenderJob(null);
    setPreparedRenderPlan(null);
    setPreparedRenderDocument(null);
    setPreparedRenderScript([]);
    setRenderExecution(null);
    setRenderPreviewError(null);
    setRenderReview(null);
    setRenderReviewFrames([]);
    setRenderReviewError(null);
    setRenderAudioReview(null);
    setRenderAudioReviewError(null);
    setRenderNarrationReview(null);
    setRenderNarrationReport(null);
    setRenderNarrationReviewError(null);
    setMediaMessage("已确认并保存最小剪辑修改提案。旧成片审查结果已失效，原版本保留在项目版本历史中；请重新准备并渲染，复核修改效果。");
  }

  async function loadShotCandidatePreview(
    candidate: Parameters<typeof applyShotMatchCandidate>[2],
  ) {
    const previewKey = `${candidate.assetId}:${candidate.shotId ?? "asset"}:${candidate.confirmedActionSegment?.segmentId ?? "shot"}`;
    if (candidateThumbnailsByKey[previewKey] || thumbnailLoadingIds.includes(previewKey)) return;
    setThumbnailLoadingIds((current) => [...current, previewKey]);
    try {
      const thumbnails = candidate.sourceStartMs !== undefined && candidate.sourceEndMs !== undefined
        ? await sampleProjectMediaTemporalFrames(
            project.id,
            candidate.assetId,
            candidate.sourceStartMs,
            candidate.sourceEndMs,
            Math.min(12, Math.max(4, Math.ceil((candidate.sourceEndMs - candidate.sourceStartMs) / 1_500))),
          )
        : await listProjectMediaSceneThumbnails(project.id, candidate.assetId);
      setCandidateThumbnailsByKey((current) => ({ ...current, [previewKey]: thumbnails }));
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "读取候选关键帧失败。");
    } finally {
      setThumbnailLoadingIds((current) => current.filter((id) => id !== previewKey));
    }
  }

  async function searchOnlineAssetsForShot(
    request: (typeof shotMatchResults)[number]["request"],
  ) {
    if (!request.intent.trim() || onlineSearchingIds.includes(request.shotId)) return;
    setOnlineSearchingIds((current) => [...current, request.shotId]);
    setMediaError(null);
    try {
      const baseQuery = request.intent.slice(0, 180);
      let orientation: "landscape" | "portrait" | "square" = "landscape";
      try {
        const providers = await getAgentProviders();
        const provider = providers.providers.find((item) => item.executable)?.id;
        if (provider) {
          const framing = await runAgent({
            provider,
            prompt: "根据镜头意图判断在线素材搜索所需的画面方向。仅当意图明确要求竖屏/9:16/手机竖拍时选 portrait；明确要求方形/1:1 时选 square；其他情况选 landscape。不要根据主体（如人物、手机）擅自推断方向。只返回 JSON：{\\"orientation\\":\\"landscape|portrait|square\\"}。",
            context: `镜头标题：${request.shotTitle}\n段落：${request.beatTitle}\n镜头意图：${request.intent.slice(0, 1600)}`,
          });
          if ("assistantMessage" in framing) {
            const normalized = framing.assistantMessage.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
            const parsed: unknown = JSON.parse(normalized);
            if (parsed && typeof parsed === "object") {
              const value = (parsed as Record<string, unknown>).orientation;
              if (value === "landscape" || value === "portrait" || value === "square") orientation = value;
            }
          }
        }
      } catch {
        // Keep the established landscape default when framing inference is unavailable.
      }
      let searchTerms = [request.shotTitle, request.beatTitle]
        .map((value) => value.trim())
        .filter((value) => value.length > 0 && value.length <= 180);
      const expandQueries = async (prompt: string, context: string, limit: number) => {
        const providers = await getAgentProviders();
        const provider = providers.providers.find((item) => item.executable)?.id;
        if (!provider) return [];
        const expansion = await runAgent({ provider, prompt, context });
        if (!("assistantMessage" in expansion)) return [];
        const normalized = expansion.assistantMessage.trim()
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/, "");
        const parsed: unknown = JSON.parse(normalized);
        if (!Array.isArray(parsed)) return [];
        return [...new Set(parsed.filter(
          (item): item is string => typeof item === "string" && item.trim().length > 0 && item.trim().length <= 180,
        ).map((item) => item.trim()))].slice(0, limit);
      };
      try {
        const expanded = await expandQueries(
          "请为这个视频镜头生成 3–5 组适合搜索真实视频素材网站的具体检索词。优先英文短语，可补充中文；保留脚本中明确的主体、动作、场景和镜头方式，不得编造人物身份、地点或事件。只返回 JSON 字符串数组，不要解释。",
          `镜头标题：${request.shotTitle}\n所属段落：${request.beatTitle}\n镜头意图：${request.intent.slice(0, 1600)}`,
          5,
        );
        if (expanded.length > 0) searchTerms = expanded;
      } catch {
        // Keep deterministic script-derived terms when the query-expansion model is unavailable.
      }
      let result = await searchOnlineVideoAssets({
        query: baseQuery,
        searchTerms,
        orientation,
        perPage: 6,
      });
      let searchPasses = 1;
      if (result.totalResults < 6) {
        try {
          const candidateEvidence = result.results.slice(0, 12).map((asset) => ({
            provider: asset.provider,
            title: asset.title,
            durationSeconds: asset.durationSeconds,
            width: asset.width,
            height: asset.height,
            searchQuery: asset.searchQuery,
          }));
          const refinedTerms = await expandQueries(
            "你是视频素材检索 Agent。根据原始镜头意图和第一轮真实搜索结果，提出最多 2 组不同角度的补充检索词，以弥补结果不足。不要重复已有查询，不得编造搜索结果或改变镜头事实。优先具体主体+动作+场景，必要时改用同义表达或镜头视角。只返回 JSON 字符串数组，不要解释。",
            `镜头意图：${request.intent.slice(0, 1600)}\n已搜索：${[baseQuery, ...searchTerms].join("；")}\n首轮结果：${JSON.stringify(candidateEvidence)}`,
            2,
          );
          const novelTerms = refinedTerms.filter((term) => ![baseQuery, ...searchTerms].some((existing) => existing.toLocaleLowerCase() === term.toLocaleLowerCase()));
          if (novelTerms.length > 0) {
            const followUp = await searchOnlineVideoAssets({
              query: baseQuery,
              searchTerms: novelTerms,
              orientation,
              perPage: 6,
            });
            const seen = new Set(result.results.map((asset) => `${asset.provider}:${asset.id}`));
            result = {
              ...result,
              queries: [...result.queries, ...novelTerms],
              results: [...result.results, ...followUp.results.filter((asset) => !seen.has(`${asset.provider}:${asset.id}`))],
              totalResults: result.results.length + followUp.results.filter((asset) => !seen.has(`${asset.provider}:${asset.id}`)).length,
            };
            searchPasses = 2;
          }
        } catch {
          // The first search results remain useful if refinement is unavailable.
        }
      }
      setOnlineSearchResultsByShot((current) => ({ ...current, [request.shotId]: result }));
      setMediaMessage(`Agent 按${orientation === "portrait" ? "竖屏" : orientation === "square" ? "方形" : "横屏"}方向完成 ${searchPasses} 轮检索，在 ${result.queries.length} 组搜索词中找到 ${result.totalResults} 个在线候选。候选尚未下载、分析或应用。`);
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "在线素材搜索失败。");
    } finally {
      setOnlineSearchingIds((current) => current.filter((id) => id !== request.shotId));
    }
  }
  async function downloadOnlineAssetForShot(
    asset: OnlineVideoAsset,
    request: (typeof shotMatchResults)[number]["request"],
  ) {
    const downloadId = `${asset.provider}:${asset.id}`;
    const assessmentKey = `${request.shotId}:${downloadId}`;
    if (!asset.downloadUrl || onlineDownloadingIds.includes(downloadId)) return;
    setOnlineDownloadingIds((current) => [...current, downloadId]);
    setMediaError(null);
    try {
      const imported = await downloadAndImportOnlineVideo(project.id, asset);
      setMediaAssets((current) => [imported, ...current.filter((item) => item.id !== imported.id)]);
      setMediaMessage(`已下载并加入素材库：${imported.name}。来源、作者和许可信息已随素材保存。`);
      try {
        const probed = await probeProjectMedia(project.id, imported.id);
        setMediaAssets((current) => current.map((item) => item.id === probed.id ? probed : item));
        const segmented = await detectProjectMediaScenes(project.id, imported.id);
        setMediaAssets((current) => current.map((item) => item.id === segmented.id ? segmented : item));
        setMediaMessage(`素材已入库并完成媒体探测与镜头切分：${segmented.name}。正在继续进行多模态镜头理解…`);
        await understandMedia(imported.id);
        // Build independent Shot evidence before judging this download against the script intent.
        // Analyze at most the 8 longest scene-detection ranges to bound model cost for long stock clips.
        const detectedRanges = buildMediaShotRanges(
          segmented.sceneAnalysis?.sceneChanges,
          segmented.probe?.durationMs,
        );
        const rangesForUnderstanding = selectLongestMediaShotRanges(detectedRanges, 8);
        for (const range of rangesForUnderstanding) {
          await understandShotRange(imported.id, range);
        }
        const analyzedAssets = await listProjectMedia(project.id);
        const analyzed = analyzedAssets.find((item) => item.id === imported.id);
        if (analyzed) setMediaAssets((current) => current.map((item) => item.id === analyzed.id ? analyzed : item));
        setMediaMessage(
          `下载素材已完成独立 Shot 理解：保存 ${analyzed?.shots?.length ?? 0} 个 Shot 记录；本次处理 ${rangesForUnderstanding.length}/${detectedRanges.length} 个场景候选${detectedRanges.length > rangesForUnderstanding.length ? "（优先最长区间，其余可在素材工作区继续分析）" : ""}。`,
        );
        const visualEvidence = analyzed?.shots?.length
          ? analyzed.shots.map((shot) => ({ startMs: shot.startMs, endMs: shot.endMs, analysis: shot.humanReview?.reviewedAnalysis ?? shot.analysis }))
          : analyzed?.shotUnderstanding?.analysis
            ? [{ startMs: 0, endMs: analyzed.probe?.durationMs ?? null, analysis: analyzed.shotUnderstanding.humanReview?.reviewedAnalysis ?? analyzed.shotUnderstanding.analysis }]
            : [];
        if (visualEvidence.length > 0) {
          try {
            const providers = await getAgentProviders();
            const provider = providers.providers.find((item) => item.executable)?.id;
            if (provider) {
              const assessment = await runAgent({
                provider,
                prompt: "你是严谨的视频素材剪辑评估 Agent。比较脚本镜头意图与已由多模态模型从真实视频帧提取的视觉证据。只根据提供的证据判断，不得推测未观察到的动作或场景。输出 JSON 对象：score(0-100整数)、verdict(强匹配/部分匹配/弱匹配/证据不足)、reasons(最多3条简短证据)、gaps(最多3条缺失或风险)。如果只是主题相似但动作不符，必须降低分数。不要把技术质量、标题关键词或许可状态当作视觉匹配证据。只返回 JSON，不要 Markdown。",
                context: `镜头标题：${request.shotTitle}\n段落：${request.beatTitle}\n脚本意图：${request.intent.slice(0, 1600)}\n素材来源：${asset.provider}\n已分析视觉证据：${JSON.stringify(visualEvidence).slice(0, 12000)}`,
              });
              if ("assistantMessage" in assessment) {
                const normalized = assessment.assistantMessage.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
                const parsed: unknown = JSON.parse(normalized);
                if (parsed && typeof parsed === "object") {
                  const value = parsed as Record<string, unknown>;
                  const score = typeof value.score === "number" && Number.isFinite(value.score) ? Math.max(0, Math.min(100, Math.round(value.score))) : null;
                  const verdict = typeof value.verdict === "string" ? value.verdict.slice(0, 40) : "证据不足";
                  const reasons = Array.isArray(value.reasons) ? value.reasons.filter((item): item is string => typeof item === "string").slice(0, 3) : [];
                  const gaps = Array.isArray(value.gaps) ? value.gaps.filter((item): item is string => typeof item === "string").slice(0, 3) : [];
                  if (score !== null) setOnlineAssetAssessments((current) => ({ ...current, [assessmentKey]: { score, verdict, reasons, gaps } }));
                }
              }
            }
          } catch {
            setMediaMessage(`素材已完成镜头理解：${imported.name}。意图匹配评估暂不可用，可稍后重试。`);
          }
        }
      } catch (analysisError) {
        setMediaMessage(`素材已安全下载并入库，但自动探测/镜头切分未完成：${analysisError instanceof Error ? analysisError.message : "未知错误"}。可在素材区重试分析。`);
      }
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "在线素材下载或入库失败。");
    } finally {
      setOnlineDownloadingIds((current) => current.filter((id) => id !== downloadId));
    }
  }
  function applyMediaCandidate(
    shotId: string,
    candidate: Parameters<typeof applyShotMatchCandidate>[2],
    anchorTimestampMs?: number | null,
  ) {
    if (!scriptDocument) return;
    const confirmedCandidate =
      anchorTimestampMs === null || anchorTimestampMs === undefined
        ? candidate
        : { ...candidate, frameTimestampsMs: [anchorTimestampMs] };
    const nextDocument = applyShotMatchCandidate(scriptDocument, shotId, confirmedCandidate);
    if (!nextDocument) {
      setMediaError("无法应用该候选：镜头没有可替换的 Visual 片段，或素材时间范围无效。");
      return;
    }
    onScriptDocumentChange(nextDocument, "确认镜头素材");
    setMediaError(null);
    setMediaMessage(`已将 ${candidate.assetName} 应用到镜头 Visual。脚本、音频和字幕保持不变；可在版本历史中恢复之前的选择。`);
  }

  function rejectMediaCandidate(
    shotId: string,
    candidate: Parameters<typeof recordShotMatchRejection>[2],
    reason: string,
  ) {
    if (!scriptDocument) return;
    const nextDocument = recordShotMatchRejection(scriptDocument, shotId, candidate, reason);
    if (!nextDocument) return;
    onScriptDocumentChange(nextDocument, "记录镜头候选反馈");
    setMediaMessage(`已记录「${candidate.assetName}」不适合该镜头：${reason}。`);
  }

  function toggleShotLock(shotId: string, locked: boolean) {
    if (!scriptDocument) return;
    const nextDocument = setShotSelectionLocked(scriptDocument, shotId, locked);
    if (!nextDocument) return;
    onScriptDocumentChange(nextDocument, locked ? "锁定镜头选择" : "解除镜头选择锁定");
    setMediaMessage(locked ? "已锁定当前镜头素材，暂停候选替换。" : "已解除锁定，可以重新比较和替换候选。");
  }

  function candidateFeedbackReason(shotId: string, mediaId: string): string | null {
    const shot = scriptDocument?.segments
      .flatMap((segment) => segment.shots)
      .find((item) => item.id === shotId);
    const feedback = shot?.matchFeedback?.filter(
      (item) => item.mediaId === mediaId && item.decision === "rejected",
    ).at(-1);
    return feedback?.reason ?? null;
  }

  function navigateToStage(nextStage: WorkspaceStage) {
    onStageChange(nextStage);
    onSelectionChange(null);
    document.getElementById(`project-stage-${nextStage}`)?.scrollIntoView?.({
      behavior: "smooth",
      block: "start",
    });
  }

  useEffect(() => {
    if (!assetLibraryOpen) return;

    let active = true;
    setMediaLoading(true);
    listProjectMedia(project.id)
      .then((assets) => {
        if (active) {
          setMediaAssets(assets);
          setMediaError(null);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setMediaError(error instanceof Error ? error.message : "读取项目素材失败。");
        }
      })
      .finally(() => {
        if (active) setMediaLoading(false);
      });

    return () => {
      active = false;
    };
  }, [assetLibraryOpen, project.id]);

  useEffect(() => {
    if (!assetLibraryOpen) return;

    let active = true;
    getMediaTranscriptionStatus()
      .then((status) => {
        if (active) setTranscriptionStatus(status);
      })
      .catch((error: unknown) => {
        if (active) {
          setTranscriptionStatus({
            available: false,
            message: error instanceof Error ? error.message : "无法读取本地转写状态。",
            model: null,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [assetLibraryOpen]);

  async function probeMedia(mediaId: string) {
    setMediaError(null);
    setMediaMessage(null);
    setMediaProbingIds((current) => (current.includes(mediaId) ? current : [...current, mediaId]));

    try {
      const updatedAsset = await probeProjectMedia(project.id, mediaId);
      setMediaAssets((current) =>
        current.map((asset) => (asset.id === mediaId ? updatedAsset : asset)),
      );
      setSceneThumbnailsByAsset((current) => {
        const next = { ...current };
        delete next[mediaId];
        return next;
      });
      setMediaMessage(`已解析 ${updatedAsset.name} 的媒体信息。`);
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "解析媒体信息失败。");
    } finally {
      setMediaProbingIds((current) => current.filter((id) => id !== mediaId));
    }
  }

  async function analyzeAudio(mediaId: string) {
    setMediaError(null);
    setMediaMessage(null);
    setAudioAnalyzingIds((current) =>
      current.includes(mediaId) ? current : [...current, mediaId],
    );

    try {
      const updatedAsset = await analyzeProjectMediaAudio(project.id, mediaId);
      setMediaAssets((current) =>
        current.map((asset) => (asset.id === mediaId ? updatedAsset : asset)),
      );
      setMediaMessage(
        `音频分析完成：检测到 ${updatedAsset.audioAnalysis?.silenceSegments.length ?? 0} 段静音。`,
      );
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "音频分析失败。");
    } finally {
      setAudioAnalyzingIds((current) => current.filter((id) => id !== mediaId));
    }
  }

  async function analyzeQuality(mediaId: string) {
    setMediaError(null);
    setMediaMessage(null);
    setQualityAnalyzingIds((current) =>
      current.includes(mediaId) ? current : [...current, mediaId],
    );

    try {
      const updatedAsset = await analyzeProjectMediaQuality(project.id, mediaId);
      setMediaAssets((current) =>
        current.map((asset) => (asset.id === mediaId ? updatedAsset : asset)),
      );
      setMediaMessage(
        `技术质量分析完成：黑帧 ${updatedAsset.qualityAnalysis?.blackSegments.length ?? 0} 段，冻结画面 ${updatedAsset.qualityAnalysis?.freezeSegments.length ?? 0} 段，曝光候选 ${updatedAsset.qualityAnalysis?.exposureWarnings.length ?? 0} 处。`,
      );
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "视频技术质量分析失败。");
    } finally {
      setQualityAnalyzingIds((current) => current.filter((id) => id !== mediaId));
    }
  }

  async function understandMedia(mediaId: string) {
    setMediaError(null);
    setMediaMessage(null);
    setUnderstandingIds((current) =>
      current.includes(mediaId) ? current : [...current, mediaId],
    );

    try {
      let asset = mediaAssets.find((item) => item.id === mediaId)
        ?? (await listProjectMedia(project.id)).find((item) => item.id === mediaId);
      if (!asset || asset.kind !== "video" || asset.availability !== "available") {
        throw new Error("请先选择一个可用的视频素材。");
      }
      if (!asset.probe?.hasVideo) {
        asset = await probeProjectMedia(project.id, mediaId);
        if (!asset.probe?.hasVideo) {
          throw new Error("素材尚未识别到视频流，无法进行镜头理解。");
        }
        setMediaAssets((current) =>
          current.map((item) => (item.id === mediaId ? asset! : item)),
        );
      }
      if (!asset.sceneAnalysis) {
        asset = await detectProjectMediaScenes(project.id, mediaId);
        setMediaAssets((current) =>
          current.map((item) => (item.id === mediaId ? asset! : item)),
        );
      }

      const durationMs = asset.probe?.durationMs;
      if (!durationMs || durationMs <= 6) {
        throw new Error("视频时长不足或未知，无法进行时间维度采样。");
      }
      // Sample inside the full source range rather than relying only on scene-cut thumbnails.
      const thumbnails = await sampleProjectMediaTemporalFrames(
        project.id,
        mediaId,
        0,
        durationMs,
        6,
      );

      const providers = await getAgentProviders();
      const provider = providers.providers.find((item) => item.executable)?.id;
      if (!provider) {
        throw new Error("尚未配置可用的模型 Provider。请先配置 API Key 并重启桌面应用。");
      }
      const frameStep = Math.max(1, Math.ceil(thumbnails.length / 6));
      const selectedFrames = thumbnails
        .filter((_, index) => index % frameStep === 0)
        .slice(0, 6);
      const result = await understandMediaFrames({
        provider,
        context: `项目：${project.title}。这些画面是从视频全时长范围均匀抽取的 6 张时间采样帧，不保证覆盖每个场景切点。请按时间顺序描述可见动作变化；证据不足时不要推断连续动作。`,
        frames: selectedFrames.map((frame) => ({
          timestampMs: frame.timestampMs,
          dataUrl: frame.dataUrl,
        })),
      });
      if ("error" in result) {
        throw new Error(result.error.message);
      }
      const updatedAsset = await saveProjectMediaShotUnderstanding(project.id, mediaId, result);
      setMediaAssets((current) =>
        current.map((item) => (item.id === mediaId ? updatedAsset : item)),
      );
      setMediaMessage(`镜头理解已保存：从素材时间轴均匀采样 ${result.frameTimestampsMs.length} 帧（${result.model}）。当前是时间采样，不等同于连续运动追踪。`);
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "镜头语义理解失败。");
    } finally {
      setUnderstandingIds((current) => current.filter((id) => id !== mediaId));
    }
  }

  async function understandShotRange(mediaId: string, range: MediaShotRange) {
    const shotId = `shot-${range.startMs}-${range.endMs}`;
    const operationId = `${mediaId}:${shotId}`;
    setMediaError(null);
    setMediaMessage(null);
    setShotUnderstandingIds((current) => current.includes(operationId) ? current : [...current, operationId]);
    try {
      const providers = await getAgentProviders();
      const provider = providers.providers.find((item) => item.executable)?.id;
      if (!provider) throw new Error("尚未配置可用的模型 Provider。请先配置 API Key 并重启桌面应用。");
      const frameCount = Math.min(12, Math.max(4, Math.ceil(range.durationMs / 1_500)));
      const frames = await sampleProjectMediaTemporalFrames(
        project.id, mediaId, range.startMs, range.endMs, frameCount,
      );
      const result = await understandMediaFrames({
        provider,
        context: `项目：${project.title}。当前只分析源视频中的 Shot ${range.index}，范围为 ${range.startMs}ms 至 ${range.endMs}ms。请按时间顺序比较本次 4–12 张采样帧，描述该区间内有画面证据支持的主体、动作变化、动作阶段、景别、运镜和叙事用途。区分不同采样时刻直接可见的变化与无法确认的连续过程；不要推断区间外的内容，不得编造精确动作边界；证据不足时明确标记 unknown。时间动作片段必须位于本次输入帧的最早与最晚时间戳之间，并引用真实输入帧作为证据。`,
        frames: frames.map((frame) => ({ timestampMs: frame.timestampMs, dataUrl: frame.dataUrl })),
      });
      if ("error" in result) throw new Error(result.error.message);
      const updatedAsset = await saveProjectMediaShotRecord(project.id, mediaId, {
        shotId,
        startMs: range.startMs,
        endMs: range.endMs,
        boundarySource: "scene-detection",
        result,
      });
      setMediaAssets((current) => current.map((item) => item.id === mediaId ? updatedAsset : item));
      setMediaMessage(`Shot ${range.index} 已独立保存理解结果（${result.frameTimestampsMs.length} 帧）。其他 Shot 的记录不会被覆盖。`);
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "Shot 独立理解失败。");
    } finally {
      setShotUnderstandingIds((current) => current.filter((id) => id !== operationId));
    }
  }

  async function loadTemporalSegmentPreview(
    mediaId: string,
    shotId: string,
    shotStartMs: number,
    shotEndMs: number,
    segment: { startMs: number; endMs: number },
    segmentIndex: number,
  ) {
    const startMs = Math.max(shotStartMs, segment.startMs);
    const endMs = Math.min(shotEndMs, segment.endMs);
    const previewKey = `${mediaId}:${shotId}:segment-${segmentIndex}`;
    if (endMs <= startMs) {
      setMediaError("动作片段范围无效，无法进行二次采样。");
      return;
    }
    if (candidateThumbnailsByKey[previewKey] || thumbnailLoadingIds.includes(previewKey)) return;
    setMediaError(null);
    setMediaMessage(null);
    setThumbnailLoadingIds((current) => [...current, previewKey]);
    try {
      const frameCount = Math.min(12, Math.max(4, Math.ceil((endMs - startMs) / 500)));
      const frames = await sampleProjectMediaTemporalFrames(
        project.id, mediaId, startMs, endMs, frameCount,
      );
      setCandidateThumbnailsByKey((current) => ({ ...current, [previewKey]: frames }));
      setMediaMessage(`动作片段二次采样完成：${frames.length} 帧，${formatMediaDuration(startMs)}–${formatMediaDuration(endMs)}。请逐帧确认动作是否真实发生及建议边界。`);
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "动作片段二次采样失败。");
    } finally {
      setThumbnailLoadingIds((current) => current.filter((id) => id !== previewKey));
    }
  }

  async function reviewTemporalSegment(
    mediaId: string,
    shotId: string,
    shotStartMs: number,
    shotEndMs: number,
    segment: { startMs: number; endMs: number; action: string; actionPhase: string },
    segmentIndex: number,
  ) {
    const startMs = Math.max(shotStartMs, segment.startMs);
    const endMs = Math.min(shotEndMs, segment.endMs);
    const operationId = `${mediaId}:${shotId}:review-${segmentIndex}`;
    if (endMs <= startMs) {
      setMediaError("动作候选范围无效，无法进行局部复核。");
      return;
    }
    setMediaError(null);
    setMediaMessage(null);
    setThumbnailLoadingIds((current) => current.includes(operationId) ? current : [...current, operationId]);
    try {
      const frameCount = Math.min(12, Math.max(4, Math.ceil((endMs - startMs) / 500)));
      const frames = await sampleProjectMediaTemporalFrames(project.id, mediaId, startMs, endMs, frameCount);
      const providers = await getAgentProviders();
      const provider = providers.providers.find((item) => item.executable)?.id;
      if (!provider) throw new Error("尚未配置可用的模型 Provider。");
      const result = await understandMediaFrames({
        provider,
        context: `[TEMPORAL_SEGMENT_REVIEW] 项目：${project.title}。Shot ${shotId} 中的原始候选动作：${segment.action}；原始阶段：${segment.actionPhase}；候选范围 ${startMs}ms 至 ${endMs}ms。请独立复核动作是否确实可见，尤其关注动作开始、发展、峰值和完成的可见证据。候选范围只是待验证假设，不得直接照抄；若不成立或证据不足，返回空 temporalSegments。仅引用本次密集采样帧作为证据。`,
        frames: frames.map((frame) => ({ timestampMs: frame.timestampMs, dataUrl: frame.dataUrl })),
      });
      if ("error" in result) throw new Error(result.error.message);
      const updatedAsset = await saveProjectMediaTemporalReview(project.id, mediaId, shotId, {
        reviewId: `review-${Date.now()}-${segmentIndex}`,
        segmentIndex,
        candidateStartMs: startMs,
        candidateEndMs: endMs,
        provider: result.provider,
        model: result.model,
        promptVersion: "temporal-review-v1",
        frameTimestampsMs: result.frameTimestampsMs,
        analysis: result.analysis,
      });
      setMediaAssets((current) => current.map((item) => item.id === mediaId ? updatedAsset : item));
      setCandidateThumbnailsByKey((current) => ({
        ...current,
        [`${mediaId}:${shotId}:segment-${segmentIndex}`]: frames,
      }));
      setMediaMessage(result.analysis.temporalSegments?.length
        ? "局部复核完成并已保存：模型认为该动作有进一步证据支持，仍需人工预览确认。"
        : "局部复核完成并已保存：当前密集采样帧不足以支持原动作候选，未生成确认片段。");
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "动作片段局部复核失败。");
    } finally {
      setThumbnailLoadingIds((current) => current.filter((id) => id !== operationId));
    }
  }

  async function confirmTemporalReviewSegment(
    mediaId: string,
    shotId: string,
    reviewId: string,
    verifiedSegmentIndex: number,
  ) {
    const operationId = `${mediaId}:${shotId}:confirm-${reviewId}-${verifiedSegmentIndex}`;
    setMediaError(null);
    setThumbnailLoadingIds((current) => current.includes(operationId) ? current : [...current, operationId]);
    try {
      const updatedAsset = await confirmProjectMediaTemporalReview(
        project.id, mediaId, shotId, reviewId, verifiedSegmentIndex,
      );
      setMediaAssets((current) => current.map((item) => item.id === mediaId ? updatedAsset : item));
      setMediaMessage("动作片段已人工确认，并作为独立片段资产保存在所属 Shot 中。");
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "人工确认动作片段失败。");
    } finally {
      setThumbnailLoadingIds((current) => current.filter((id) => id !== operationId));
    }
  }

  async function confirmShotRecord(mediaId: string, shotId: string) {
    const asset = mediaAssets.find((item) => item.id === mediaId);
    const shot = asset?.shots?.find((item) => item.shotId === shotId);
    if (!shot || shot.humanReview) return;
    setMediaError(null);
    try {
      const updatedAsset = await confirmProjectMediaShotRecord(
        project.id, mediaId, shotId, shot.analysis,
      );
      setMediaAssets((current) => current.map((item) => item.id === mediaId ? updatedAsset : item));
      setMediaMessage("该 Shot 的理解结果已人工确认；原始模型结果和来源信息均保留。");
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "确认 Shot 理解失败。");
    }
  }

  async function confirmShotUnderstanding(mediaId: string) {
    const asset = mediaAssets.find((item) => item.id === mediaId);
    if (!asset?.shotUnderstanding) return;
    const reviewedAnalysis =
      understandingDrafts[mediaId] ??
      asset.shotUnderstanding.humanReview?.reviewedAnalysis ??
      asset.shotUnderstanding.analysis;
    setMediaError(null);
    setMediaMessage(null);
    setReviewSavingIds((current) => (current.includes(mediaId) ? current : [...current, mediaId]));
    try {
      const updatedAsset = await confirmProjectMediaShotUnderstanding(
        project.id,
        mediaId,
        reviewedAnalysis,
      );
      setMediaAssets((current) =>
        current.map((item) => (item.id === mediaId ? updatedAsset : item)),
      );
      setUnderstandingDrafts((current) => {
        const next = { ...current };
        delete next[mediaId];
        return next;
      });
      setMediaMessage("人工确认已保存；模型原始理解与来源信息保持不变。");
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "保存人工确认失败。");
    } finally {
      setReviewSavingIds((current) => current.filter((id) => id !== mediaId));
    }
  }

  function updateUnderstandingDraft(
    mediaId: string,
    key: keyof MediaUnderstandingAnalysis,
    value: string,
  ) {
    const asset = mediaAssets.find((item) => item.id === mediaId);
    if (!asset?.shotUnderstanding) return;
    const base =
      understandingDrafts[mediaId] ??
      asset.shotUnderstanding.humanReview?.reviewedAnalysis ??
      asset.shotUnderstanding.analysis;
    const listField = key !== "shotSummary" && key !== "confidence";
    const parsed = value
      .split(/[，,、;；\n]/)
      .map((item) => item.trim())
      .filter(Boolean);
    setUnderstandingDrafts((current) => ({
      ...current,
      [mediaId]: {
        ...base,
        [key]: listField ? parsed : key === "confidence" ? Number(value) : value,
      } as MediaUnderstandingAnalysis,
    }));
  }

  async function transcribeAudio(mediaId: string) {
    setMediaError(null);
    setMediaMessage(null);
    setTranscribingIds((current) => (current.includes(mediaId) ? current : [...current, mediaId]));

    try {
      const updatedAsset = await transcribeProjectMediaAudio(project.id, mediaId);
      setMediaAssets((current) =>
        current.map((asset) => (asset.id === mediaId ? updatedAsset : asset)),
      );
      setMediaMessage(
        `语音转写完成：识别到 ${updatedAsset.transcription?.segments.length ?? 0} 段。`,
      );
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "本地语音转写失败。");
    } finally {
      setTranscribingIds((current) => current.filter((id) => id !== mediaId));
    }
  }

  async function analyzeScenes(mediaId: string) {
    setMediaError(null);
    setMediaMessage(null);
    setSceneAnalyzingIds((current) =>
      current.includes(mediaId) ? current : [...current, mediaId],
    );

    try {
      const updatedAsset = await detectProjectMediaScenes(project.id, mediaId);
      setMediaAssets((current) =>
        current.map((asset) => (asset.id === mediaId ? updatedAsset : asset)),
      );
      setSceneThumbnailsByAsset((current) => {
        const next = { ...current };
        delete next[mediaId];
        return next;
      });
      setMediaMessage(
        `镜头变化检测完成：${updatedAsset.sceneAnalysis?.sceneChanges.length ?? 0} 处。`,
      );
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "镜头变化检测失败。");
    } finally {
      setSceneAnalyzingIds((current) => current.filter((id) => id !== mediaId));
    }
  }

  async function loadSceneThumbnails(mediaId: string) {
    setMediaError(null);
    setThumbnailLoadingIds((current) =>
      current.includes(mediaId) ? current : [...current, mediaId],
    );

    try {
      const thumbnails = await listProjectMediaSceneThumbnails(project.id, mediaId);
      const expectedCount =
        mediaAssets
          .find((asset) => asset.id === mediaId)
          ?.sceneAnalysis?.sceneChanges.filter((scene) => scene.thumbnailFile).length ?? 0;
      const isIncomplete = thumbnails.length < expectedCount;
      setSceneThumbnailsByAsset((current) => ({
        ...current,
        [mediaId]: isIncomplete ? [] : thumbnails,
      }));
      if (isIncomplete) {
        setMediaAssets((current) =>
          current.map((asset) =>
            asset.id !== mediaId || !asset.sceneAnalysis
              ? asset
              : {
                  ...asset,
                  sceneAnalysis: {
                    ...asset.sceneAnalysis,
                    sceneChanges: asset.sceneAnalysis.sceneChanges.map((scene) => ({
                      ...scene,
                      thumbnailFile: null,
                    })),
                  },
                },
          ),
        );
        setMediaMessage("关键帧文件不完整或已丢失，请重新生成。");
      }
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "读取关键帧预览失败。");
    } finally {
      setThumbnailLoadingIds((current) => current.filter((id) => id !== mediaId));
    }
  }

  async function generateSceneThumbnails(mediaId: string) {
    setMediaError(null);
    setThumbnailGeneratingIds((current) =>
      current.includes(mediaId) ? current : [...current, mediaId],
    );

    try {
      const updatedAsset = await extractProjectMediaThumbnails(project.id, mediaId);
      setMediaAssets((current) =>
        current.map((asset) => (asset.id === mediaId ? updatedAsset : asset)),
      );
      const thumbnails = await listProjectMediaSceneThumbnails(project.id, mediaId);
      const expectedCount =
        updatedAsset.sceneAnalysis?.sceneChanges.filter((scene) => scene.thumbnailFile).length ?? 0;
      const isIncomplete = thumbnails.length < expectedCount;
      setSceneThumbnailsByAsset((current) => ({
        ...current,
        [mediaId]: isIncomplete ? [] : thumbnails,
      }));
      if (isIncomplete) {
        setMediaAssets((current) =>
          current.map((asset) =>
            asset.id !== mediaId || !asset.sceneAnalysis
              ? asset
              : {
                  ...asset,
                  sceneAnalysis: {
                    ...asset.sceneAnalysis,
                    sceneChanges: asset.sceneAnalysis.sceneChanges.map((scene) => ({
                      ...scene,
                      thumbnailFile: null,
                    })),
                  },
                },
          ),
        );
        setMediaMessage("关键帧文件不完整，已清除引用，请重新生成。");
      } else {
        setMediaMessage(`关键帧预览已生成：${thumbnails.length} 张。`);
      }
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "生成关键帧预览失败。");
    } finally {
      setThumbnailGeneratingIds((current) => current.filter((id) => id !== mediaId));
    }
  }

  async function importMedia() {
    setMediaLoading(true);
    setMediaError(null);
    setMediaMessage(null);

    try {
      const result = await importProjectMedia(project.id);
      setMediaAssets(result.assets);
      if (result.cancelled) {
        setMediaMessage("已取消导入。");
      } else {
        setMediaMessage(
          `导入完成：新增 ${result.importedCount} 项，跳过 ${result.skippedCount} 项。`,
        );
      }
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : "导入项目素材失败。");
    } finally {
      setMediaLoading(false);
    }
  }

  useEffect(() => {
    const sections = stages
      .map(({ id }) => document.getElementById(`project-stage-${id}`))
      .filter((section): section is HTMLElement => section !== null);

    if (!("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0];

        if (!visible) return;
        const current = stages.find(({ id }) => visible.target.id === `project-stage-${id}`);
        if (current) onStageChange(current.id);
      },
      { rootMargin: "-18% 0px -62% 0px", threshold: [0, 0.2, 0.5] },
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [onStageChange]);

  return (
    <section className="project-workspace">
      <header className="project-workspace-header">
        <button aria-label="返回项目" className="project-back-link" type="button" onClick={onBack}>
          ← 返回项目
        </button>
        <div className="project-workspace-heading">
          <div>
            <span className="studio-eyebrow">PROJECT · {project.creatorName}</span>
            <h1>{project.title}</h1>
            <p>{project.description}</p>
          </div>
          <div className="project-workspace-actions">
            <div className="project-workspace-state">
              <span>{project.status}</span>
              <strong>{project.progress}%</strong>
            </div>
            <button
              aria-expanded={assetLibraryOpen}
              className="project-asset-library-toggle"
              type="button"
              onClick={() => setAssetLibraryOpen((open) => !open)}
            >
              <FolderOpen size={15} />
              {assetLibraryOpen ? "收起素材库" : "项目素材库"}
            </button>
          </div>
        </div>
      </header>

      <div className="project-version-toolbar">
        <span>项目内容自动保存在本机</span>
        <button
          className="project-version-toggle"
          type="button"
          aria-expanded={versionHistoryOpen}
          onClick={() => setVersionHistoryOpen((open) => !open)}
        >
          版本历史 · {versions.length}
        </button>
      </div>

      {versionHistoryOpen && (
        <section className="project-version-history" aria-label="项目版本历史">
          <div className="project-version-history-heading">
            <div>
              <span className="studio-eyebrow">LOCAL VERSION HISTORY</span>
              <h2>项目版本</h2>
              <p>
                每次确认应用、撤销或恢复都会留下完整快照。恢复历史版本会新增一条记录，不会删除后续版本。
              </p>
            </div>
          </div>
          {versions.length === 0 ? (
            <div className="project-version-empty">
              尚无已应用的版本。确认第一条 Agent 修改建议后，会在这里留下版本快照。
            </div>
          ) : (
            <ol className="project-version-list">
              {[...versions].reverse().map((version) => (
                <li className="project-version-item" key={version.id}>
                  <div className="project-version-item-copy">
                    <strong>{version.label}</strong>
                    <time dateTime={version.createdAt}>
                      {new Date(version.createdAt).toLocaleString()}
                    </time>
                    <span>{version.document ? "包含完整创作内容" : "空白项目状态"}</span>
                  </div>
                  <button
                    className="studio-secondary-button"
                    type="button"
                    onClick={() => onRestoreVersion(version)}
                  >
                    恢复此版本
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      <nav className="project-stage-navbar" aria-label="项目流程导航">
        {stages.map(({ id, label, detail }, index) => (
          <button
            aria-current={stage === id ? "step" : undefined}
            className={stage === id ? "project-stage-nav-item active" : "project-stage-nav-item"}
            key={id}
            type="button"
            onClick={() => navigateToStage(id)}
          >
            <span className="project-stage-nav-number">0{index + 1}</span>
            <span className="project-stage-nav-copy">
              <strong>{label}</strong>
              <small>{detail}</small>
            </span>
          </button>
        ))}
      </nav>

      {assetLibraryOpen && (
        <section className="project-asset-library" aria-label="项目素材库">
          <div className="project-asset-library-heading">
            <div>
              <span className="studio-eyebrow">PROJECT MEDIA LIBRARY</span>
              <h2>项目素材库</h2>
              <p>集中管理项目素材；素材理解与匹配结果会回到对应镜头，不打断创作主线。</p>
            </div>
            <div className="project-asset-library-actions">
              <span className="project-asset-library-count">{mediaAssets.length} 项素材</span>
              <button
                className="studio-primary-button"
                type="button"
                disabled={!mediaImportAvailable || mediaOperationInProgress}
                onClick={importMedia}
              >
                {mediaLoading ? "处理中…" : "导入素材"}
              </button>
            </div>
          </div>
          {mediaError && (
            <p className="project-media-feedback error" role="alert">
              {mediaError}
            </p>
          )}
          {mediaMessage && (
            <p className="project-media-feedback" role="status">
              {mediaMessage}
            </p>
          )}
          {mediaAssets.length === 0 ? (
            <div className="project-asset-library-empty">
              <FolderOpen size={22} />
              <strong>{mediaLoading ? "正在读取素材目录…" : "素材库尚为空"}</strong>
              <span>
                {mediaImportAvailable
                  ? "导入视频、音频或图片后，这些素材可以被 Shot 的 Visual 与 Audio 引用。"
                  : "请在 macOS 桌面应用中导入本地视频、音频或图片。"}
              </span>
              <small>
                导入只登记原始文件引用，不复制或移动源文件；原文件被移动后会标记为缺失。
              </small>
            </div>
          ) : (
            <ul className="project-media-asset-list">
              {mediaAssets.map((asset) => (
                <li className="project-media-asset" key={asset.id}>
                  <div className="project-media-asset-main">
                    <strong>{asset.name}</strong>
                    <span>
                      {mediaKindLabels[asset.kind]} · {asset.extension.toUpperCase()} ·{" "}
                      {formatMediaSize(asset.sizeBytes)}
                    </span>
                    <small>
                      {asset.probe ? describeMediaProbe(asset.probe) : "媒体信息尚未解析"}
                    </small>
                    {asset.source && (
                      <div className="project-media-online-provenance">
                        <strong>在线素材来源 · {asset.source.provider.toUpperCase()}</strong>
                        <span>
                          <a href={asset.source.sourcePageUrl} target="_blank" rel="noreferrer">原始素材页面</a>
                          {asset.source.creatorName && (
                            <> · 作者：<a href={asset.source.creatorUrl ?? asset.source.sourcePageUrl} target="_blank" rel="noreferrer">{asset.source.creatorName}</a></>
                          )}
                          {" · "}
                          <a href={asset.source.licenseUrl} target="_blank" rel="noreferrer">{asset.source.licenseName}</a>
                        </span>
                        <small>搜索词：{asset.source.searchQuery} · 下载于 {new Date(asset.source.downloadedAtMs).toLocaleString()}</small>
                      </div>
                    )}
                    {asset.shotUnderstanding && (
                      <div className="project-media-audio-analysis">
                        <div className="project-media-audio-summary">
                          <strong>镜头语义理解</strong>
                          <span>{asset.shotUnderstanding.analysis.shotSummary}</span>
                          <small>
                            模型自评置信度（仅供参考） {Math.round(asset.shotUnderstanding.analysis.confidence * 100)}% ·
                            叙事用途 {asset.shotUnderstanding.analysis.narrativeRoles.join("、") || "待判断"}
                          </small>
                          <small>
                            {asset.shotUnderstanding.provider} · {asset.shotUnderstanding.model} ·
                            {asset.shotUnderstanding.promptVersion} ·
                            {asset.shotUnderstanding.frameTimestampsMs.length} 张关键帧 ·
                            {new Date(asset.shotUnderstanding.analyzedAtMs).toLocaleString()}
                          </small>
                        </div>
                        {asset.shotUnderstanding.analysis.shotLanguage && (
                          <small>
                            镜头语言：景别 {asset.shotUnderstanding.analysis.shotLanguage.shotScale} ·
                            运镜 {asset.shotUnderstanding.analysis.shotLanguage.cameraMovement} ·
                            动作阶段 {asset.shotUnderstanding.analysis.shotLanguage.actionPhase} ·
                            运动方向 {asset.shotUnderstanding.analysis.shotLanguage.motionDirection}
                          </small>
                        )}
                        {asset.shotUnderstanding.analysis.subjects.length > 0 && (
                          <small>主体：{asset.shotUnderstanding.analysis.subjects.join("、")}</small>
                        )}
                        {asset.shotUnderstanding.analysis.actions.length > 0 && (
                          <small>动作：{asset.shotUnderstanding.analysis.actions.join("、")}</small>
                        )}
                        {asset.shotUnderstanding.analysis.visualDetails.length > 0 && (
                          <small>画面：{asset.shotUnderstanding.analysis.visualDetails.join("、")}</small>
                        )}
                        {asset.shotUnderstanding.analysis.evidence.length > 0 && (
                          <small>模型证据：{asset.shotUnderstanding.analysis.evidence.join("；")}</small>
                        )}
                        {(asset.shotUnderstanding.analysis.temporalSegments?.length ?? 0) > 0 && (
                          <div className="project-media-temporal-segments">
                            <strong>动作片段候选（模型估计，需预览确认）</strong>
                            {asset.shotUnderstanding.analysis.temporalSegments?.map((segment, index) => (
                              <small key={`${segment.startMs}-${segment.endMs}-${index}`}>
                                {(segment.startMs / 1000).toFixed(2)}s–{(segment.endMs / 1000).toFixed(2)}s ·
                                {segment.action} · {segment.actionPhase} ·
                                置信度 {(segment.confidence * 100).toFixed(0)}% ·
                                证据帧 {segment.evidenceTimestampsMs.map((timestamp) => `${(timestamp / 1000).toFixed(2)}s`).join("、")}
                                {segment.whyUseful ? ` · ${segment.whyUseful}` : ""}
                              </small>
                            ))}
                          </div>
                        )}
                        <div className="project-media-shot-review">
                          <strong>
                            {asset.shotUnderstanding.humanReview ? "人工确认版本" : "人工校对"}
                          </strong>
                          <small>
                            模型原始结果保留不变。可修改摘要和标签后确认；叙事用途请使用 opening / evidence / emotion / transition / ending / atmosphere / unknown。
                          </small>
                          {(() => {
                            const draft =
                              understandingDrafts[asset.id] ??
                              asset.shotUnderstanding.humanReview?.reviewedAnalysis ??
                              asset.shotUnderstanding.analysis;
                            return (
                              <>
                                {draft.shotLanguage && (
                                  <small>
                                    镜头语言参考：{draft.shotLanguage.shotScale} ·
                                    {draft.shotLanguage.cameraMovement} ·
                                    {draft.shotLanguage.actionPhase} ·
                                    {draft.shotLanguage.motionDirection}
                                  </small>
                                )}
                                <label>
                                  镜头摘要
                                  <textarea
                                    value={draft.shotSummary}
                                    onChange={(event) =>
                                      updateUnderstandingDraft(asset.id, "shotSummary", event.target.value)
                                    }
                                    rows={2}
                                  />
                                </label>
                                <label>
                                  主体（用顿号或逗号分隔）
                                  <input
                                    value={draft.subjects.join("、")}
                                    onChange={(event) =>
                                      updateUnderstandingDraft(asset.id, "subjects", event.target.value)
                                    }
                                  />
                                </label>
                                <label>
                                  动作
                                  <input
                                    value={draft.actions.join("、")}
                                    onChange={(event) =>
                                      updateUnderstandingDraft(asset.id, "actions", event.target.value)
                                    }
                                  />
                                </label>
                                <label>
                                  画面细节
                                  <input
                                    value={draft.visualDetails.join("、")}
                                    onChange={(event) =>
                                      updateUnderstandingDraft(asset.id, "visualDetails", event.target.value)
                                    }
                                  />
                                </label>
                                <label>
                                  叙事用途
                                  <input
                                    value={draft.narrativeRoles.join("、")}
                                    onChange={(event) =>
                                      updateUnderstandingDraft(asset.id, "narrativeRoles", event.target.value)
                                    }
                                  />
                                </label>
                                <label>
                                  可见证据
                                  <input
                                    value={draft.evidence.join("、")}
                                    onChange={(event) =>
                                      updateUnderstandingDraft(asset.id, "evidence", event.target.value)
                                    }
                                  />
                                </label>
                              </>
                            );
                          })()}
                          <button
                            type="button"
                            className="button button-secondary"
                            disabled={reviewSavingIds.includes(asset.id)}
                            onClick={() => void confirmShotUnderstanding(asset.id)}
                          >
                            {reviewSavingIds.includes(asset.id)
                              ? "保存中…"
                              : asset.shotUnderstanding.humanReview
                                ? "更新人工确认"
                                : "确认这份镜头理解"}
                          </button>
                          {asset.shotUnderstanding.humanReview && (
                            <small>
                              最近确认：{new Date(asset.shotUnderstanding.humanReview.reviewedAtMs).toLocaleString()}
                            </small>
                          )}
                        </div>
                      </div>
                    )}
                    {asset.qualityAnalysis && (
                      <div className="project-media-audio-analysis">
                        <div className="project-media-audio-summary">
                          <strong>技术质量信号</strong>
                          <span>
                            黑帧 {asset.qualityAnalysis.blackSegments.length} 段 · 冻结画面{" "}
                            {asset.qualityAnalysis.freezeSegments.length} 段
                          </span>
                          <small>
                            黑帧阈值 {asset.qualityAnalysis.blackThreshold.toFixed(2)} · 冻结阈值{" "}
                            {asset.qualityAnalysis.freezeNoiseDb} dB /{" "}
                            {(asset.qualityAnalysis.freezeMinimumMs / 1000).toFixed(1)} 秒
                          </small>
                        </div>
                        {asset.qualityAnalysis.blackSegments.length > 0 && (
                          <small>
                            黑帧区间：{asset.qualityAnalysis.blackSegments
                              .slice(0, 6)
                              .map((segment) =>
                                `${formatMediaDuration(segment.startMs)}–${formatMediaDuration(segment.endMs)}`,
                              )
                              .join("、")}
                          </small>
                        )}
                        {asset.qualityAnalysis.freezeSegments.length > 0 && (
                          <small>
                            冻结区间：{asset.qualityAnalysis.freezeSegments
                              .slice(0, 6)
                              .map((segment) => `${formatMediaDuration(segment.startMs)}–${formatMediaDuration(segment.endMs)}`)
                              .join("、")}
                          </small>
                        )}
                        <small>
                          曝光抽样：偏暗 {asset.qualityAnalysis.exposureWarnings.filter((sample) => sample.issue === "underexposed").length} 处 · 偏亮{" "}
                          {asset.qualityAnalysis.exposureWarnings.filter((sample) => sample.issue === "overexposed").length} 处
                          （每 5 秒抽样）
                        </small>
                        {asset.qualityAnalysis.exposureWarnings.length > 0 && (
                          <small>
                            曝光异常：{asset.qualityAnalysis.exposureWarnings
                              .slice(0, 6)
                              .map((sample) => `${formatMediaDuration(sample.timestampMs)} ${sample.issue === "underexposed" ? "偏暗" : "偏亮"}（Y=${sample.lumaAverage.toFixed(0)}）`)
                              .join("、")}
                          </small>
                        )}
                      </div>
                    )}
                    {asset.probe?.hasAudio && (
                      <div className="project-media-audio-analysis">
                        <div className="project-media-audio-summary">
                          <strong>音频分析</strong>
                          {asset.audioAnalysis ? (
                            <span>
                              静音 {asset.audioAnalysis.silenceSegments.length} 段 · 平均{" "}
                              {asset.audioAnalysis.meanVolumeDb === null
                                ? "—"
                                : `${asset.audioAnalysis.meanVolumeDb.toFixed(1)} dBFS`}{" "}
                              · 峰值{" "}
                              {asset.audioAnalysis.maxVolumeDb === null
                                ? "—"
                                : `${asset.audioAnalysis.maxVolumeDb.toFixed(1)} dBFS`}
                            </span>
                          ) : (
                            <span>尚未分析</span>
                          )}
                        </div>
                        <button
                          className="project-media-probe-button"
                          type="button"
                          disabled={
                            !mediaAudioAnalysisAvailable ||
                            asset.availability !== "available" ||
                            mediaOperationInProgress
                          }
                          onClick={() => analyzeAudio(asset.id)}
                        >
                          {audioAnalyzingIds.includes(asset.id)
                            ? "分析中…"
                            : asset.audioAnalysis
                              ? "重新分析音频"
                              : "分析音频"}
                        </button>
                        {asset.audioAnalysis && asset.audioAnalysis.silenceSegments.length > 0 && (
                          <div className="project-media-audio-silence-times">
                            {asset.audioAnalysis.silenceSegments.map((segment, index) => (
                              <span key={`${asset.id}-silence-${index}`}>
                                {formatMediaDuration(segment.startMs)}–
                                {formatMediaDuration(segment.endMs)}
                              </span>
                            ))}
                          </div>
                        )}
                        {asset.audioAnalysis && (
                          <small>
                            静音阈值 {asset.audioAnalysis.silenceThresholdDb} dBFS，最短时长{" "}
                            {asset.audioAnalysis.minimumSilenceMs} ms
                          </small>
                        )}
                      </div>
                    )}
                    {asset.probe?.hasAudio && (
                      <div className="project-media-transcription">
                        <div className="project-media-transcription-heading">
                          <strong>语音转写</strong>
                          <span>
                            {asset.transcription
                              ? describeMediaTranscription(asset.transcription)
                              : transcriptionStatus?.available
                                ? `模型已就绪 · ${transcriptionStatus.model ?? "Whisper"}`
                                : (transcriptionStatus?.message ?? "正在检查本地转写环境…")}
                          </span>
                        </div>
                        <button
                          className="project-media-probe-button"
                          type="button"
                          disabled={
                            !transcriptionStatus?.available ||
                            asset.availability !== "available" ||
                            mediaOperationInProgress
                          }
                          onClick={() => transcribeAudio(asset.id)}
                        >
                          {transcribingIds.includes(asset.id)
                            ? "转写中…"
                            : asset.transcription
                              ? "重新转写"
                              : "生成转写"}
                        </button>
                        {asset.transcription && asset.transcription.segments.length > 0 && (
                          <div className="project-media-transcript-segments">
                            {asset.transcription.segments.slice(0, 100).map((segment, index) => (
                              <div key={`${asset.id}-transcript-${index}`}>
                                <time>
                                  {formatMediaDuration(segment.startMs)}–
                                  {formatMediaDuration(segment.endMs)}
                                </time>
                                <p>{segment.text}</p>
                              </div>
                            ))}
                            {asset.transcription.segments.length > 100 && (
                              <small>仅展示前 100 段，完整转写已保存在本地素材记录中。</small>
                            )}
                          </div>
                        )}
                        {asset.transcription && asset.transcription.segments.length === 0 && (
                          <small>未检测到可用语音片段。</small>
                        )}
                        {asset.transcription && (
                          <small>自动转写结果，建议核对专有名词与时间码。</small>
                        )}
                      </div>
                    )}
                    {asset.sceneAnalysis && (
                      <div className="project-media-scene-analysis">
                        <strong>镜头变化 · {asset.sceneAnalysis.sceneChanges.length} 处</strong>
                        {asset.sceneAnalysis.sceneChanges.length === 0 ? (
                          <span>未检测到明显画面切换</span>
                        ) : (
                          <>
                            <div className="project-media-scene-times">
                              {asset.sceneAnalysis.sceneChanges.map((scene, index) => (
                                <span key={`${asset.id}-scene-${index}`}>
                                  {formatMediaDuration(scene.timestampMs)}
                                </span>
                              ))}
                            </div>
                            <button
                              className="project-media-probe-button"
                              type="button"
                              disabled={
                                !mediaSceneThumbnailAvailable ||
                                (asset.availability !== "available" &&
                                  !asset.sceneAnalysis.sceneChanges.some(
                                    (scene) => scene.thumbnailFile,
                                  )) ||
                                mediaOperationInProgress
                              }
                              onClick={() => {
                                const hasThumbnails = asset.sceneAnalysis?.sceneChanges.some(
                                  (scene) => scene.thumbnailFile,
                                );
                                if (hasThumbnails) {
                                  void loadSceneThumbnails(asset.id);
                                } else {
                                  void generateSceneThumbnails(asset.id);
                                }
                              }}
                            >
                              {thumbnailLoadingIds.includes(asset.id)
                                ? "加载中…"
                                : thumbnailGeneratingIds.includes(asset.id)
                                  ? "生成中…"
                                  : asset.sceneAnalysis.sceneChanges.some(
                                        (scene) => scene.thumbnailFile,
                                      )
                                    ? "查看关键帧"
                                    : "生成关键帧缩略图"}
                            </button>
                            {(sceneThumbnailsByAsset[asset.id] ?? []).length > 0 && (
                              <div className="project-media-thumbnail-grid">
                                {(sceneThumbnailsByAsset[asset.id] ?? []).map(
                                  (thumbnail, index) => (
                                    <figure key={`${asset.id}-thumbnail-${thumbnail.timestampMs}`}>
                                      <img
                                        src={thumbnail.dataUrl}
                                        alt={`镜头变化画面 ${index + 1}`}
                                      />
                                      <figcaption>
                                        {formatMediaDuration(thumbnail.timestampMs)}
                                      </figcaption>
                                    </figure>
                                  ),
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                  {asset.kind === "video" && asset.sceneAnalysis && asset.probe?.durationMs && (
                    <div className="project-media-shot-ranges">
                      <strong>检测到的 Shot 区间 · {
                        buildMediaShotRanges(asset.sceneAnalysis.sceneChanges, asset.probe.durationMs).length
                      } 段</strong>
                      <div className="project-media-shot-range-list">
                        {buildMediaShotRanges(asset.sceneAnalysis.sceneChanges, asset.probe.durationMs)
                          .map((range) => {
                            const shotId = `shot-${range.startMs}-${range.endMs}`;
                            const storedShot = asset.shots?.find((shot) => shot.shotId === shotId);
                            const operationId = `${asset.id}:${shotId}`;
                            const isAnalyzing = shotUnderstandingIds.includes(operationId);
                            return (
                              <div className="project-media-shot-range-item" key={`${asset.id}-shot-${range.index}`}>
                                <span>
                                  Shot {String(range.index).padStart(2, "0")} ·
                                  {formatMediaDuration(range.startMs)}–{formatMediaDuration(range.endMs)} ·
                                  {formatMediaDuration(range.durationMs)}
                                </span>
                                <button
                                  className="project-media-probe-button"
                                  type="button"
                                  disabled={asset.availability !== "available" || isAnalyzing || mediaOperationInProgress}
                                  onClick={() => void understandShotRange(asset.id, range)}
                                >
                                  {isAnalyzing ? "分析中…" : storedShot ? "重新理解" : "理解此 Shot"}
                                </button>
                                {storedShot && (
                                  <>
                                    <small>
                                      {storedShot.humanReview ? "已人工确认" : "模型待审核"} · {storedShot.analysis.shotSummary}
                                    </small>
                                    {(storedShot.analysis.temporalSegments?.length ?? 0) > 0 && (
                                      <div className="project-media-shot-action-candidates">
                                        <strong>动作候选 · 二次密集采样复核</strong>
                                        {storedShot.analysis.temporalSegments?.map((segment, segmentIndex) => {
                                          const previewKey = `${asset.id}:${shotId}:segment-${segmentIndex}`;
                                          const frames = candidateThumbnailsByKey[previewKey] ?? [];
                                          const isLoading = thumbnailLoadingIds.includes(previewKey);
                                          return (
                                            <div className="project-media-shot-action-candidate" key={previewKey}>
                                              <small>
                                                {formatMediaDuration(segment.startMs)}–{formatMediaDuration(segment.endMs)} ·
                                                {segment.action} · {segment.actionPhase} ·
                                                置信度 {(segment.confidence * 100).toFixed(0)}%
                                              </small>
                                              <button
                                                className="project-media-probe-button"
                                                type="button"
                                                disabled={mediaOperationInProgress || isLoading}
                                                onClick={() => void loadTemporalSegmentPreview(
                                                  asset.id, shotId, storedShot.startMs, storedShot.endMs,
                                                  segment, segmentIndex,
                                                )}
                                              >
                                                {isLoading ? "采样中…" : frames.length > 0 ? "重新采样" : "密集复核此动作段"}
                                              </button>
                                              <button
                                                className="project-media-probe-button"
                                                type="button"
                                                disabled={mediaOperationInProgress}
                                                onClick={() => void reviewTemporalSegment(
                                                  asset.id, shotId, storedShot.startMs, storedShot.endMs,
                                                  segment, segmentIndex,
                                                )}
                                              >
                                                {thumbnailLoadingIds.includes(`${asset.id}:${shotId}:review-${segmentIndex}`)
                                                  ? "模型复核中…" : storedShot.temporalReviews?.some((review) => review.segmentIndex === segmentIndex)
                                                    ? "重新模型复核" : "模型复核并保存"}
                                              </button>
                                              {storedShot.temporalReviews?.filter((review) => review.segmentIndex === segmentIndex).map((review) => (
                                                <div className="project-media-temporal-review-result" key={review.reviewId}>
                                                  <strong>二阶段复核 · {review.analysis.temporalSegments?.length ? "有证据支持" : "证据不足"}</strong>
                                                  <small>{review.analysis.shotSummary}</small>
                                                  <small>复核置信度 {(review.analysis.confidence * 100).toFixed(0)}% · {review.frameTimestampsMs.length} 帧 · {review.model}</small>
                                                  {review.analysis.temporalSegments?.map((verified, verifiedIndex) => {
                                                    const confirmed = storedShot.confirmedActionSegments?.some((item) =>
                                                      item.sourceReviewId === review.reviewId && item.segmentIndex === verifiedIndex,
                                                    );
                                                    const confirmId = `${asset.id}:${shotId}:confirm-${review.reviewId}-${verifiedIndex}`;
                                                    return (
                                                      <div className="project-media-temporal-review-segment" key={verifiedIndex}>
                                                        <small>
                                                          复核范围 {formatMediaDuration(verified.startMs)}–{formatMediaDuration(verified.endMs)} ·
                                                          {verified.action} · {verified.actionPhase} ·
                                                          证据 {verified.evidenceTimestampsMs.map(formatMediaDuration).join("、")}
                                                        </small>
                                                        <button
                                                          className="project-media-probe-button"
                                                          type="button"
                                                          disabled={mediaOperationInProgress || confirmed}
                                                          onClick={() => void confirmTemporalReviewSegment(
                                                            asset.id, shotId, review.reviewId, verifiedIndex,
                                                          )}
                                                        >
                                                          {confirmed ? "已人工确认 · 已加入片段库" :
                                                            thumbnailLoadingIds.includes(confirmId) ? "保存确认中…" : "人工确认并加入片段库"}
                                                        </button>
                                                      </div>
                                                    );
                                                  })}
                                                </div>
                                              ))}
                                              {frames.length > 0 && (
                                                <div className="project-media-action-frame-grid">
                                                  {frames.map((frame) => (
                                                    <figure key={frame.timestampMs}>
                                                      <img src={frame.dataUrl} alt={`动作候选帧 ${formatMediaDuration(frame.timestampMs)}`} />
                                                      <figcaption>{formatMediaDuration(frame.timestampMs)}</figcaption>
                                                    </figure>
                                                  ))}
                                                </div>
                                              )}
                                              <small>模型给出的候选时间段，不是已确认的动作边界；密集采样仅用于复核，不会自动改写 Shot 或剪辑入出点。</small>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                    {!storedShot.humanReview && (
                                      <button
                                        className="project-media-probe-button"
                                        type="button"
                                        disabled={mediaOperationInProgress}
                                        onClick={() => void confirmShotRecord(asset.id, shotId)}
                                      >
                                        确认此 Shot
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            );
                          })}
                      </div>
                      <small>由场景变化时间码推导的候选边界，尚未逐段进行内容理解；切点需结合画面预览校正。</small>
                    </div>
                  )}
                  <div className="project-media-asset-meta">
                    <span className={asset.availability === "available" ? "available" : "missing"}>
                      {asset.availability === "available" ? "文件可用" : "文件缺失"}
                    </span>
                    <time dateTime={new Date(asset.importedAtMs).toISOString()}>
                      {new Date(asset.importedAtMs).toLocaleDateString()}
                    </time>
                    <button
                      className="project-media-probe-button"
                      type="button"
                      disabled={
                        !mediaProbeAvailable ||
                        asset.availability !== "available" ||
                        mediaOperationInProgress
                      }
                      onClick={() => probeMedia(asset.id)}
                    >
                      {mediaProbingIds.includes(asset.id)
                        ? "解析中…"
                        : asset.probe
                          ? "重新解析"
                          : "解析信息"}
                    </button>
                    {asset.kind === "video" && (
                      <button
                        className="project-media-probe-button"
                        type="button"
                        disabled={
                          !mediaSceneAnalysisAvailable ||
                          asset.availability !== "available" ||
                          !asset.probe?.hasVideo ||
                          mediaOperationInProgress
                        }
                        onClick={() => analyzeScenes(asset.id)}
                      >
                        {sceneAnalyzingIds.includes(asset.id)
                          ? "检测中…"
                          : asset.sceneAnalysis
                            ? "重新检测"
                            : "检测镜头变化"}
                      </button>
                    )}
                    {asset.kind === "video" && (
                      <button
                        className="project-media-probe-button"
                        type="button"
                        disabled={
                          !mediaQualityAnalysisAvailable ||
                          asset.availability !== "available" ||
                          !asset.probe?.hasVideo ||
                          mediaOperationInProgress
                        }
                        onClick={() => analyzeQuality(asset.id)}
                      >
                        {qualityAnalyzingIds.includes(asset.id)
                          ? "分析中…"
                          : asset.qualityAnalysis
                            ? "重新分析技术质量"
                            : "分析技术质量"}
                      </button>
                    )}
                    {asset.kind === "video" && (
                      <button
                        className="project-media-probe-button"
                        type="button"
                        disabled={asset.availability !== "available" || mediaOperationInProgress}
                        onClick={() => void understandMedia(asset.id)}
                      >
                        {understandingIds.includes(asset.id) ? "理解中…" : "理解镜头内容"}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="project-media-library-note">
            镜头理解会将最多 6 张关键帧发送到已配置的模型服务；结果是待审核的语义提示，不会自动修改脚本或选片。
            当前已支持本地素材登记、媒体信息解析、镜头变化检测、关键帧缩略图、音频信号分析和语音转写。
          </p>
          {scriptDocument && (
            <div className="project-media-match-results">
              {editSequencePlan && (
                <div className="project-media-audio-summary">
                  <strong>整段剪辑结构 · {editSequencePlan.compositionComplete ? "结构完整" : "仍有待处理项"}</strong>
                  <span>
                    {editSequencePlan.shots.length} 个 Shot · 总时长 {formatMediaDuration(editSequencePlan.durationMs)} ·
                    Script {editSequencePlan.script.length} 条 · Visual {editSequencePlan.visual.length} 段 ·
                    Audio {editSequencePlan.audio.length} 段 · Subtitle {editSequencePlan.subtitles.length} 条 ·
                    Transition {editSequencePlan.transitions.length} 个
                  </span>
                  <small>
                    时间线已按 Shot 顺序展开为四条制作维度；“结构完整”仅表示当前 Composition 没有待匹配源和已知结构阻断项，不代表素材路径、编码参数或最终渲染已验证。
                  </small>
                  {editSequencePlan.continuityReviews.map((review) => (
                    <small key={`continuity-review-${review.shotId}-${review.notes.join("|")}`}>
                      连续性审片 · {review.title}：{review.notes.join("；")}
                    </small>
                  ))}
                  {editSequencePlan.segmentTimingReviews.map((review) => (
                    <small key={`segment-timing-${review.segmentId}`}>
                      段落时长复核 · {review.title}：目标 {formatMediaDuration(review.targetDurationMs)}，当前 {formatMediaDuration(review.actualDurationMs)}，
                      {review.status === "over" ? "超出" : "不足"} {formatMediaDuration(Math.abs(review.deltaMs))}
                    </small>
                  ))}
                  {editSequencePlan.shots.map((shot) => (
                    <small key={shot.shotId}>
                      {shot.title} · {formatMediaDuration(shot.timelineStartMs)}–{formatMediaDuration(shot.timelineStartMs + shot.durationMs)} ·
                      {shot.sourceStatus === "resolved" ? "素材已绑定" : shot.sourceStatus === "pending" ? "画面待匹配" : "缺少画面"}
                      {shot.decisionStatus === "recommend" ? " · Agent 有建议" : shot.decisionStatus === "locked" ? " · 创作者已锁定" : ""}
                    </small>
                  ))}
                  {editSequencePlan.visualCoverageGaps.map((gap) => (
                    <div className="project-media-audio-summary" key={gap.id}>
                      <strong>补画面提案 · {gap.shotTitle}</strong>
                      <span>
                        {formatMediaDuration(gap.startMs)}–{formatMediaDuration(gap.endMs)} ·
                        缺口 {Math.round(gap.durationMs)} ms · 对应语音 {gap.speechClipId}
                      </span>
                      {gap.narrationText && <small>旁白上下文：{gap.narrationText}</small>}
                      <small>建议检索意图：{gap.searchIntent || gap.shotTitle}</small>
                      <small>候选来源：现有素材库、Pexels / Pixabay 在线素材。需要重新理解候选 Shot 并由创作者确认；当前不会自动替换镜头。</small>
                      {(() => {
                        const request = shotMatchResults.find((item) => item.request.shotId === gap.shotId)?.request;
                        return (
                          <button
                            type="button"
                            className="project-media-probe-button"
                            disabled={!request || onlineSearchingIds.includes(gap.shotId) || !gap.searchIntent.trim()}
                            onClick={() => request && void searchOnlineAssetsForShot({ ...request, intent: gap.searchIntent })}
                          >
                            {onlineSearchingIds.includes(gap.shotId) ? "正在按缺口搜索…" : "按这个缺口搜索在线视频"}
                          </button>
                        );
                      })()}
                    </div>
                  ))}
                  {editSequencePlan.warnings.slice(0, 8).map((warning) => (
                    <small key={warning}>待处理：{warning}</small>
                  ))}
                  {renderPlanCompilation && (
                    <>
                      <small>
                        Render Plan：{renderPlanCompilation.ok ? "已通过前端结构编译" : "存在阻断项"}
                      </small>
                      {!renderPlanCompilation.ok && renderPlanCompilation.issues.slice(0, 5).map((issue) => (
                        <small key={issue}>渲染阻断：{issue}</small>
                      ))}

                      {pendingVoiceoverCount > 0 && (
                        <button
                          className="project-media-probe-button"
                          type="button"
                          disabled={voiceoverGenerating || renderPreparing || renderExecuting || mediaOperationInProgress}
                          onClick={() => void generatePendingVoiceovers()}
                        >
                          {voiceoverGenerating ? "正在生成旁白…" : `生成并绑定 ${pendingVoiceoverCount} 段 AI 旁白`}
                        </button>
                        <small>通过 OpenAI Realtime API 生成并按 API 用量计费。声音为 AI 合成，不是真人录音；请逐段试听，并在最终发布时明确披露。</small>
                      )}
                      <button
                        className="project-media-probe-button"
                        type="button"
                        disabled={!renderPlanCompilation.ok || renderPreparing || renderExecuting || mediaOperationInProgress}
                        onClick={() => void prepareRenderJob()}
                      >
                        {renderPreparing ? "正在准备任务…" : "准备渲染任务"}
                      </button>
                    </>
                  )}
                  {preparedRenderJob && (
                    <small>
                      最近任务：{preparedRenderJob.jobId} · {formatMediaDuration(preparedRenderJob.durationMs)} ·
                      {preparedRenderJob.outputWidth}×{preparedRenderJob.outputHeight} · {preparedRenderJob.outputFrameRate.toFixed(2)} fps · {preparedRenderJob.ffmpegVersion} · 状态 {renderExecution ? "已执行" : preparedRenderJob.status}
                    </small>
                  )}
                  {!renderExecution && preparedRenderJob?.limitations.map((limitation) => <small key={limitation}>{limitation}</small>)}
                  {preparedRenderJob && !renderExecution && (
                    <button className="project-media-probe-button" type="button"
                      disabled={renderPreparing || renderExecuting || mediaOperationInProgress}
                      onClick={() => void executeRenderJob()}
                    >
                      {renderExecuting ? "正在生成视频…" : "开始渲染"}
                    </button>
                  )}
                  {renderExecution && (
                    <small>
                      渲染结果：{renderExecution.status === "completed" ? "已完成" : "失败"} ·
                      {renderExecution.outputSizeBytes ? formatMediaSize(renderExecution.outputSizeBytes) : "无有效输出"} ·
                      {renderExecution.outputPath}
                    </small>
                  )}
                  {renderExecution?.status === "completed" && renderPreviewUrl && (
                    <div className="project-media-render-preview">
                      <div className="project-media-render-preview-heading">
                        <strong>成片预览</strong>
                        <span>本地 MP4 · {preparedRenderJob?.outputWidth}×{preparedRenderJob?.outputHeight} · {preparedRenderJob?.outputFrameRate.toFixed(2)} fps</span>
                      </div>
                      {renderPreviewError ? (
                        <small role="alert">无法播放成片：{renderPreviewError}</small>
                      ) : (
                        <video
                          className="project-media-render-video"
                          controls
                          playsInline
                          preload="metadata"
                          src={renderPreviewUrl}
                          onError={() => setRenderPreviewError("媒体资源无法读取。请确认成片文件仍存在，并重新渲染。")}
                        />
                      )}
                      <small>请在此检查镜头衔接、画面构图、音量与声音连续性；预览播放不代表创作者已确认交付。</small>
                      <button
                        className="project-media-probe-button"
                        type="button"
                        onClick={() => onSelectionChange({
                          label: "成片预览反馈",
                          projectId: project.id,
                          projectTitle: project.title,
                          creatorId: project.creatorId,
                          stage: "delivery",
                          targetId: renderExecution.jobId,
                          text: [
                            "我正在预览本地渲染成片，请根据我接下来描述的问题协助修订。",
                            "渲染任务：" + renderExecution.jobId,
                            "规格：" + preparedRenderJob?.outputWidth + "×" + preparedRenderJob?.outputHeight + "，" + preparedRenderJob?.outputFrameRate.toFixed(2) + " fps",
                            "时长：" + formatMediaDuration(preparedRenderJob?.durationMs ?? 0),
                            ...(renderReview ? [
                              "自动视觉审查摘要：" + renderReview.analysis.shotSummary,
                              "视觉证据：" + renderReview.analysis.evidence.join("；"),
                              "可见细节与修改线索：" + renderReview.analysis.visualDetails.join("；"),
                              "审查模型：" + renderReview.provider + " / " + renderReview.model,
                            ] : ["尚未运行自动视觉审查。"]),
                            ...(renderAudioReview?.audioAnalysis ? [
                              "成片音频平均响度：" + renderAudioReview.audioAnalysis.meanVolumeDb + " dB",
                              "成片音频峰值：" + renderAudioReview.audioAnalysis.maxVolumeDb + " dB",
                              "成片静音区间：" + renderAudioReview.audioAnalysis.silenceSegments.map((item) => formatMediaDuration(item.startMs) + "–" + formatMediaDuration(item.endMs)).join("；"),
                            ] : []),
                            ...(renderAudioReview?.transcription ? [
                              "成片语音转写：" + renderAudioReview.transcription.segments.slice(0, 80).map((item) => formatMediaDuration(item.startMs) + " " + item.text).join("；"),
                            ] : []),
                            ...(renderNarrationReview ? ["旁白与脚本核对报告：" + renderNarrationReview.slice(0, 4_000)] : []),
                            "请先定位反馈对应的 Shot、Visual、Audio 或 Subtitle，再提出最小必要修改；未经我确认不要直接改写其他段落。不要声称你已经连续观看或听完整本地视频；视觉审查基于稀疏抽样帧，音频审查仅含电平/静音分析与可选本地转写。",
                          ].join("\n"),
                        })}
                      >
                        在底部对话中反馈成片
                      </button>
                      <button
                        className="primary-button compact"
                        type="button"
                        disabled={renderReviewRunning}
                        onClick={reviewRenderedVideo}
                      >
                        {renderReviewRunning ? "正在抽帧并审查…" : "自动审查成片"}
                      </button>
                      <button
                        className="project-media-probe-button"
                        type="button"
                        disabled={renderAudioReviewRunning}
                        onClick={reviewRenderedAudio}
                      >
                        {renderAudioReviewRunning ? "正在分析成片音频…" : "检查成片音频"}
                      </button>
                      {renderAudioReviewError && <small role="alert">{renderAudioReviewError}</small>}
                      {renderAudioReview && (
                        <div className="project-media-render-review">
                          <div className="project-media-render-preview-heading">
                            <strong>音频技术检查</strong>
                            <span>{renderAudioReview.hasAudio ? "检测到成片音轨" : "无音轨"}</span>
                          </div>
                          {renderAudioReview.hasAudio && renderAudioReview.audioAnalysis ? (
                            <>
                              <p>
                                平均响度 {renderAudioReview.audioAnalysis.meanVolumeDb === null ? "未知" : renderAudioReview.audioAnalysis.meanVolumeDb.toFixed(1) + " dB"}
                                {" · "}
                                峰值 {renderAudioReview.audioAnalysis.maxVolumeDb === null ? "未知" : renderAudioReview.audioAnalysis.maxVolumeDb.toFixed(1) + " dB"}
                              </p>
                              <div>
                                <strong>静音区间（阈值 {renderAudioReview.audioAnalysis.silenceThresholdDb} dB，最短 {renderAudioReview.audioAnalysis.minimumSilenceMs} ms）</strong>
                                {renderAudioReview.audioAnalysis.silenceSegments.length > 0 ? (
                                  <ul>
                                    {renderAudioReview.audioAnalysis.silenceSegments.map((segment, index) => (
                                      <li key={index}>{formatMediaDuration(segment.startMs)} – {formatMediaDuration(segment.endMs)}（{formatMediaDuration(segment.endMs - segment.startMs)}）</li>
                                    ))}
                                  </ul>
                                ) : <small>未检测到达到当前阈值的长静音区间。</small>}
                              </div>
                              {renderAudioReview.transcription && (
                                <div>
                                  <strong>成片语音转写 · {renderAudioReview.transcription.model} · {renderAudioReview.transcription.language ?? "语言未识别"}</strong>
                                  {renderAudioReview.transcription.segments.length > 0 ? (
                                    <ul>
                                      {renderAudioReview.transcription.segments.slice(0, 80).map((segment, index) => (
                                        <li key={index}>
                                          {formatMediaDuration(segment.startMs)} – {formatMediaDuration(segment.endMs)}：{segment.text}
                                        </li>
                                      ))}
                                    </ul>
                                  ) : <small>Whisper 未识别出可显示的语音片段。</small>}
                                </div>
                              )}
                              {renderAudioReview.transcriptionUnavailable && (
                                <small>语音转写未执行：{renderAudioReview.transcriptionUnavailable}</small>
                              )}
                              {renderAudioReview.transcription && (
                                <>
                                  <button
                                    className="project-media-probe-button"
                                    type="button"
                                    disabled={renderNarrationReviewRunning}
                                    onClick={reviewRenderedNarration}
                                  >
                                    {renderNarrationReviewRunning ? "正在核对旁白与脚本…" : "核对旁白与脚本"}
                                  </button>
                                  {renderNarrationReviewError && <small role="alert">{renderNarrationReviewError}</small>}
                                  {renderNarrationReview && (
                                    <div className="project-media-render-narration-review">
                                      <strong>旁白与脚本核对结果</strong>
                                      {renderNarrationReport ? (
                                        <>
                                          <p>{renderNarrationReport.summary || "核对完成。"}</p>
                                          {renderNarrationReport.findings.length > 0 ? (
                                            <div className="project-media-review-findings">
                                              {renderNarrationReport.findings.map((finding) => (
                                                <article key={finding.id} className="project-media-review-finding">
                                                  <div className="project-media-review-finding-heading">
                                                    <span>{finding.severity === "high" ? "高优先级" : finding.severity === "medium" ? "中优先级" : "待复核"}</span>
                                                    <strong>{formatMediaDuration(finding.startMs)} – {formatMediaDuration(finding.endMs)}</strong>
                                                    <small>{finding.relatedShotIds.map((id) => preparedRenderScript.find((shot) => shot.shotId === id)?.shot ?? id).join("、")}</small>
                                                  </div>
                                                  <p>{finding.issue}</p>
                                                  {finding.transcriptEvidence && <small>转写证据：{finding.transcriptEvidence}</small>}
                                                  {finding.scriptReference && <small>脚本引用：{finding.scriptReference}</small>}
                                                  <p>建议：{finding.suggestion}</p>
                                                  <button
                                                    className="project-media-probe-button"
                                                    type="button"
                                                    onClick={() => onSelectionChange({
                                                      label: "成片审查问题 · " + finding.relatedShotIds.join(" / "),
                                                      projectId: project.id,
                                                      projectTitle: project.title,
                                                      creatorId: project.creatorId,
                                                      stage: "script",
                                                      targetId: finding.primaryShotId ?? finding.relatedShotIds[0],
                                                      text: [
                                                        "这是一个待创作者确认的成片审查问题，不是已批准的修改。",
                                                        "时间码：" + formatMediaDuration(finding.startMs) + " – " + formatMediaDuration(finding.endMs),
                                                        "关联 Shot：" + finding.relatedShotIds.join("、"),
                                                        "问题：" + finding.issue,
                                                        "转写证据：" + finding.transcriptEvidence,
                                                        "脚本引用：" + finding.scriptReference,
                                                        "建议：" + finding.suggestion,
                                                        "请先核对渲染任务对应的 Composition，提出仅影响必要 Shot/Audio/Subtitle 的最小修改提案；不要直接写回项目，等待我确认。",
                                                      ].join("\n"),
                                                    })}
                                                  >
                                                    将问题带入底部对话
                                                  </button>
                                                  <div className="project-media-review-proposal-list">
                                                    {finding.relatedShotIds.map((shotId) => {
                                                      const key = reviewProposalKey(finding.id, shotId);
                                                      const proposal = reviewEditProposals[key];
                                                      const loading = reviewEditLoadingKeys.includes(key);
                                                      return (
                                                        <div className="project-media-review-proposal" key={shotId}>
                                                          <div className="project-media-review-proposal-heading">
                                                            <strong>针对 {preparedRenderScript.find((item) => item.shotId === shotId)?.shot ?? shotId}</strong>
                                                            <small>仅提出一项最小 Script / Subtitle / Visual / Audio 修改</small>
                                                          </div>
                                                          {proposal ? (
                                                            <>
                                                              <div className="project-media-review-proposal-diff">
                                                                <div><small>{proposal.field === "visual-source" ? "当前画面素材" : proposal.field === "audio-mix" ? "当前混音参数" : "修改前"}</small><p>{describeReviewProposalBefore(proposal, mediaAssets)}</p></div>
                                                                <div><small>{proposal.field === "visual-source" ? "替换为" : proposal.field === "audio-mix" ? "建议混音参数" : "建议修改后"}</small><p>{proposal.field === "visual-source" ? proposal.sourceMediaName : proposal.field === "audio-mix" ? proposal.proposedAfter + "（" + proposal.audioGainDb + " dB；淡入 " + proposal.audioFadeInMs + " ms；淡出 " + proposal.audioFadeOutMs + " ms）" : proposal.proposedAfter}</p></div>
                                                              </div>
                                                              {proposal.field === "audio-mix" && (
                                                                <small>仅调整混音参数：增益 {proposal.audioGainDb} dB · 淡入 {proposal.audioFadeInMs} ms · 淡出 {proposal.audioFadeOutMs} ms。不会替换音频源或移动时间线，也不会修改旁白/对白录音。</small>
                                                              )}
                                                              {proposal.field === "visual-source" && (
                                                                <>
                                                                  <small>目标素材：{proposal.sourceMediaName} · 源区间 {formatMediaDuration(proposal.sourceStartMs ?? 0)} – {formatMediaDuration(proposal.sourceEndMs ?? 0)}。只替换源素材，不改变时间线位置、镜头时长、裁切或播放速度。</small>
                                                                  {(() => {
                                                                    const asset = mediaAssets.find((item) => item.id === proposal.sourceMediaId);
                                                                    if (!asset) return <small>素材信息已不可用，请拒绝该提案并重新生成。</small>;
                                                                    const evidence = asset.shots?.slice(0, 3).map((item) => {
                                                                      const analysis = item.humanReview?.reviewedAnalysis ?? item.analysis;
                                                                      return analysis.shotSummary;
                                                                    }).filter(Boolean);
                                                                    const assetSummary = asset.shotUnderstanding
                                                                      ? (asset.shotUnderstanding.humanReview?.reviewedAnalysis ?? asset.shotUnderstanding.analysis).shotSummary
                                                                      : "";
                                                                    return (
                                                                      <>
                                                                        <small>素材理解：{evidence?.length ? evidence.join("；") : assetSummary || "尚无可用的镜头理解摘要"}。请在播放器中人工预览后再确认。</small>
                                                                        {asset.source ? (
                                                                          <small>来源：{asset.source.provider} · 作者：{asset.source.creatorName ?? "未提供"} · 许可：{asset.source.licenseName}。请在正式发布前核对具体使用条件。</small>
                                                                        ) : <small>来源：项目本地素材库。请确认该素材具备当前发布用途的使用权。</small>}
                                                                      </>
                                                                    );
                                                                  })()}
                                                                </>
                                                              )}
                                                              <small>理由：{proposal.rationale}</small>
                                                              <div className="project-media-review-proposal-actions">
                                                                <button type="button" onClick={() => confirmReviewEditProposal(key)}>确认并保存版本</button>
                                                                <button type="button" onClick={() => setReviewEditProposals((current) => {
                                                                  const next = { ...current }; delete next[key]; return next;
                                                                })}>拒绝提案</button>
                                                              </div>
                                                            </>
                                                          ) : (
                                                            <button
                                                              className="project-media-probe-button"
                                                              type="button"
                                                              disabled={loading}
                                                              onClick={() => generateReviewEditProposal(finding, shotId)}
                                                            >
                                                              {loading ? "正在生成最小修改提案…" : "生成该 Shot 的修改提案"}
                                                            </button>
                                                          )}
                                                          {reviewEditErrors[key] && <small role="alert">{reviewEditErrors[key]}</small>}
                                                        </div>
                                                      );
                                                    })}
                                                  </div>
                                                </article>
                                              ))}
                                            </div>
                                          ) : <small>没有可定位到时间线的旁白问题。</small>}
                                        </>
                                      ) : (
                                        <>
                                          <small>模型返回内容未能通过结构化时间码校验，暂不生成修改定位。以下保留原始报告供人工查看。</small>
                                          <pre>{renderNarrationReview}</pre>
                                        </>
                                      )}
                                    </div>
                                  )}
                                </>
                              )}
                            </>
                          ) : <p>{renderAudioReview.message ?? "本次成片没有配置音轨。"}</p>}
                          <small>这是 FFmpeg 音频电平与静音检测；若本机已配置 Whisper 模型，还会展示成片语音转写及时间码。转写不代表旁白内容与脚本的语义/情绪质量已自动判定，请结合播放器试听。</small>
                        </div>
                      )}
                      {renderReviewError && <small role="alert">{renderReviewError}</small>}
                      {renderReview && (
                        <div className="project-media-render-review">
                          <div className="project-media-render-preview-heading">
                            <strong>视觉审片报告</strong>
                            <span>{renderReview.provider} · {renderReview.model} · 置信度 {Math.round(renderReview.analysis.confidence * 100)}%</span>
                          </div>
                          <p>{renderReview.analysis.shotSummary}</p>
                          <div className="project-media-review-frames">
                            {renderReviewFrames.map((frame) => (
                              <figure key={frame.timestampMs}>
                                <img src={frame.dataUrl} alt={"成片 " + formatMediaDuration(frame.timestampMs)} />
                                <figcaption>{formatMediaDuration(frame.timestampMs)}</figcaption>
                              </figure>
                            ))}
                          </div>
                          {renderReview.analysis.evidence.length > 0 && (
                            <div>
                              <strong>观察证据</strong>
                              <ul>{renderReview.analysis.evidence.map((item, index) => <li key={index}>{item}</li>)}</ul>
                            </div>
                          )}
                          {renderReview.analysis.actions.length > 0 && (
                            <div>
                              <strong>可见动作</strong>
                              <ul>{renderReview.analysis.actions.map((item, index) => <li key={index}>{item}</li>)}</ul>
                            </div>
                          )}
                          <small>本报告基于 {renderReview.frameTimestampsMs.length} 张成片抽样帧；不能据此判断帧间运动、精确剪辑点、音画同步或声音质量。建议结合播放器逐段复核。</small>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              <div className="project-media-audio-summary">
                <strong>脚本镜头匹配</strong>
                <span>按每个 Shot 的 Visual 意图和所属 Beat，从本地已理解素材中召回候选。</span>
                <small>候选不会自动写入。确认后才会应用到 Visual；脚本、音频和字幕保持不变。</small>
              </div>
              {shotMatchResults.map(({ request, candidates }) => (
                <div className="project-media-match-shot" key={request.shotId}>
                  <strong>{request.beatTitle} · {request.shotTitle}</strong>
                  <small>{request.intent.slice(0, 180)}{request.intent.length > 180 ? "…" : ""}</small>
                  {request.currentMediaIds.length > 0 && (
                    <div className="project-media-match-current">
                      <small>当前 Visual：{request.currentMediaIds.map((id) => mediaAssets.find((asset) => asset.id === id)?.name ?? id).join("、")}</small>
                      <button
                        type="button"
                        className="project-media-match-lock"
                        onClick={() => toggleShotLock(request.shotId, !request.selectionLocked)}
                      >
                        {request.selectionLocked ? "解除锁定" : "锁定当前选择"}
                      </button>
                    </div>
                  )}
                  <div className="project-media-match-candidate">
                    <strong>Agent 剪辑建议 · {shotDecisionProposals.get(request.shotId)!.status === "recommend" ? "建议人工审核" : shotDecisionProposals.get(request.shotId)!.status === "locked" ? "尊重锁定" : "证据不足"}</strong>
                    <small>叙事功能：{shotDecisionProposals.get(request.shotId)!.continuityRole} · 置信参考 {Math.round(shotDecisionProposals.get(request.shotId)!.confidence * 100)}%（不是审美评分）</small>
                    {shotDecisionProposals.get(request.shotId)!.reasons.map((reason) => <small key={reason}>{reason}</small>)}
                    {shotDecisionProposals.get(request.shotId)!.continuityNotes.map((note) => (
                      <small key={`continuity-${note}`}>衔接：{note}</small>
                    ))}
                    {shotDecisionProposals.get(request.shotId)!.caveats.map((caveat) => <small key={caveat}>检查：{caveat}</small>)}
                    {shotDecisionProposals.get(request.shotId)!.sourceRangeMs && (
                      <small>建议源区间：{formatMediaDuration(shotDecisionProposals.get(request.shotId)!.sourceRangeMs!.startMs)}–{formatMediaDuration(shotDecisionProposals.get(request.shotId)!.sourceRangeMs!.endMs)}</small>
                    )}
                    <small>该建议不会自动写入项目，必须由创作者预览并确认。</small>
                  </div>
                  <div className="project-media-online-search">
                    <button
                      type="button"
                      className="project-media-probe-button"
                      disabled={onlineSearchingIds.includes(request.shotId) || !request.intent.trim()}
                      onClick={() => void searchOnlineAssetsForShot(request)}
                    >
                      {onlineSearchingIds.includes(request.shotId) ? "正在搜索在线素材…" : "从在线素材网站搜索"}
                    </button>
                    {onlineSearchResultsByShot[request.shotId] && (
                      <div className="project-media-online-results">
                        <div className="project-media-online-source">
                          <strong>
                            在线候选 · {onlineSearchResultsByShot[request.shotId].providerName} · {onlineSearchResultsByShot[request.shotId].totalResults} 个结果
                          </strong>
                          <span>
                            {onlineSearchResultsByShot[request.shotId].providers.map((provider) => (
                              <a
                                key={provider}
                                href={provider === "pexels" ? "https://www.pexels.com/" : "https://pixabay.com/"}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {provider === "pexels" ? "Pexels" : "Pixabay"}
                              </a>
                            ))}
                          </span>
                        </div>
                        {onlineSearchResultsByShot[request.shotId].queries.map((query) => (
                          <small key={query}>搜索词：{query}</small>
                        ))}
                        {onlineSearchResultsByShot[request.shotId].results.map((asset) => (
                          <div className="project-media-online-result" key={`${asset.provider}:${asset.id}`}>
                            {asset.previewImageUrl && (
                              <img src={asset.previewImageUrl} alt={asset.title} loading="lazy" />
                            )}
                            <div>
                              <strong>{asset.title}</strong>
                              <small>
                                {asset.durationSeconds ?? "时长未知"} 秒 · {asset.width ?? "?"}×{asset.height ?? "?"}
                              </small>
                              <small>{asset.creatorName ? <>作者：<a href={asset.creatorUrl ?? asset.pageUrl} target="_blank" rel="noreferrer">{asset.creatorName}</a></> : "作者未标注"}</small>
                              <small>搜索命中：{asset.searchQuery}</small>
                              <a href={asset.pageUrl} target="_blank" rel="noreferrer">查看原始素材与授权信息</a>
                              {onlineAssetAssessments[`${request.shotId}:${asset.provider}:${asset.id}`] && (
                                <div className="project-media-online-assessment">
                                  <strong>视觉理解后的意图匹配 · {onlineAssetAssessments[`${request.shotId}:${asset.provider}:${asset.id}`].score}/100 · {onlineAssetAssessments[`${request.shotId}:${asset.provider}:${asset.id}`].verdict}</strong>
                                  {onlineAssetAssessments[`${request.shotId}:${asset.provider}:${asset.id}`].reasons.map((reason, index) => <small key={`reason-${index}`}>证据：{reason}</small>)}
                                  {onlineAssetAssessments[`${request.shotId}:${asset.provider}:${asset.id}`].gaps.map((gap, index) => <small key={`gap-${index}`}>缺口：{gap}</small>)}
                                  <small>这是基于抽样帧理解结果的辅助判断，不是自动剪辑决定；请预览后再应用。</small>
                                </div>
                              )}
                              {asset.downloadUrl && (
                                <button
                                  type="button"
                                  className="project-media-probe-button"
                                  disabled={onlineDownloadingIds.includes(`${asset.provider}:${asset.id}`)}
                                  onClick={() => void downloadOnlineAssetForShot(asset, request)}
                                >
                                  {onlineDownloadingIds.includes(`${asset.provider}:${asset.id}`) ? "正在下载并入库…" : "下载、入库并理解镜头"}
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                        <small>
                          每条候选均附对应素材网站的许可页面。下载前请核对具体用途许可；下载后会保留来源、作者和许可记录。
                        </small>
                      </div>
                    )}
                  </div>
                  {request.selectionLocked ? (
                    <small>当前选择已锁定，候选替换已暂停。</small>
                  ) : candidates.length === 0 ? (
                    <small>暂无已完成语义理解的可用素材候选。先对素材执行“理解镜头内容”。</small>
                  ) : (
                    candidates.slice(0, 3).map((candidate) => (
                      <div className="project-media-match-candidate" key={`${candidate.assetId}:${candidate.shotId ?? "asset"}:${candidate.confirmedActionSegment?.segmentId ?? "shot"}`}>
                        <strong>{candidate.assetName}{candidate.confirmedActionSegment ? ` · 已确认动作：${candidate.confirmedActionSegment.action}` : candidate.shotId ? ` · Shot ${formatMediaDuration(candidate.sourceStartMs)}–${formatMediaDuration(candidate.sourceEndMs)}` : ""}</strong>
                        <span>综合匹配 {candidate.score}/100 · 时长适配 {candidate.durationFitScore}/100 · 关键帧 {candidate.frameTimestampsMs.map((timestamp) => formatMediaDuration(timestamp)).join("、")}</span>
                        <div className="project-media-editorial-assessment">
                          <strong>剪辑准备度参考 {candidate.editorialAssessment.readinessScore}/100</strong>
                          <small>
                            动作信息 {candidate.editorialAssessment.actionEvidence} ·
                            画面具体度 {candidate.editorialAssessment.visualSpecificity} ·
                            叙事用途 {candidate.editorialAssessment.narrativeUtility} ·
                            模型置信度 {candidate.editorialAssessment.evidenceConfidence} ·
                            技术完整度 {candidate.editorialAssessment.technicalIntegrity}
                          </small>
                          <small>{candidate.editorialAssessment.reasons.join("；")}</small>
                          <small>这是基于现有理解字段的规则化完整度参考，不代表审美评分或自动精彩度判断。</small>
                        </div>
                        <small>命中：{candidate.matchedSignals.join("、") || "暂无明确命中"}</small>
                        <small>{candidate.reasons.join("；")}</small>
                        {(candidate.temporalSegments?.length ?? 0) > 0 && (
                          <small>
                            可预览动作区间：{candidate.temporalSegments?.map((segment) =>
                              `${(segment.startMs / 1000).toFixed(2)}s–${(segment.endMs / 1000).toFixed(2)}s ${segment.action}`,
                            ).join("；")}
                          </small>
                        )}
                        {candidate.technicalWarnings.length > 0 && (
                          <small>技术检查：{candidate.technicalWarnings.join("；")}</small>
                        )}
                        <small>来源：{candidate.provenance.provider} · {candidate.provenance.model} · {candidate.provenance.promptVersion}</small>
                        <button
                          type="button"
                          className="project-media-match-preview"
                          disabled={thumbnailLoadingIds.includes(`${candidate.assetId}:${candidate.shotId ?? "asset"}:${candidate.confirmedActionSegment?.segmentId ?? "shot"}`)}
                          onClick={() => loadShotCandidatePreview(candidate)}
                        >
                          {thumbnailLoadingIds.includes(`${candidate.assetId}:${candidate.shotId ?? "asset"}`) ? "正在读取关键帧…" : "查看候选关键帧"}
                        </button>
                        {(candidateThumbnailsByKey[`${candidate.assetId}:${candidate.shotId ?? "asset"}:${candidate.confirmedActionSegment?.segmentId ?? "shot"}`] ?? [])
                          .map((thumbnail) => (
                            <img
                              key={thumbnail.timestampMs}
                              className="project-media-match-thumbnail"
                              src={thumbnail.dataUrl}
                              alt={`${candidate.assetName} · ${formatMediaDuration(thumbnail.timestampMs)}`}
                              loading="lazy"
                            />
                          ))}
                        {candidateFeedbackReason(request.shotId, candidate.assetId) && (
                          <small>上次反馈：不适合 · {candidateFeedbackReason(request.shotId, candidate.assetId)}</small>
                        )}
                        <button
                          type="button"
                          className="project-media-match-apply"
                          onClick={() =>
                            applyMediaCandidate(
                              request.shotId,
                              candidate,
                              candidate.confirmedActionSegment
                                ? candidate.frameTimestampsMs[0] ?? null
                                : shotDecisionProposals.get(request.shotId)!.candidate?.assetId === candidate.assetId
                                  ? shotDecisionProposals.get(request.shotId)!.anchorTimestampMs
                                  : null,
                            )
                          }
                        >
                          {candidate.confirmedActionSegment ? "应用此动作片段到 Visual" : request.currentMediaIds.length > 0 ? "替换 Visual" : "应用到 Visual"}
                        </button>
                        <div className="project-media-match-feedback">
                          <small>不适合：</small>
                          {["内容不符", "叙事用途不符", "画面质量不合适"].map((reason) => (
                            <button
                              key={reason}
                              type="button"
                              onClick={() => rejectMediaCandidate(request.shotId, candidate, reason)}
                            >
                              {reason}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="project-production-flow">
        <ScriptStudio
          initialDocument={scriptDocument}
          onDocumentChange={onScriptDocumentChange}
          onSelectionChange={(selection) =>
            onSelectionChange(
              selection
                ? {
                    ...selection,
                    projectId: project.id,
                    projectTitle: project.title,
                    creatorId: project.creatorId,
                  }
                : null,
            )
          }
        />

        <section
          className="project-production-stage"
          id="project-stage-preview"
          onMouseUp={() => onStageChange("preview")}
        >
          <div className="project-production-stage-heading">
            <span className="project-production-stage-number">05</span>
            <div>
              <span className="studio-eyebrow">VIDEO PREVIEW</span>
              <h2>合成预览</h2>
              <p>镜头与脚本确定后生成完整视频预览；这里不需要手动编辑传统时间线。</p>
            </div>
          </div>
          <div className="production-action-panel">
            <div className="production-action-icon">
              <Eye size={22} />
            </div>
            <div>
              <h3>检查完整视频效果</h3>
              <p>系统自动编排 Shot、Transition、画面、声音与字幕，生成可播放预览。</p>
            </div>
            <button className="studio-primary-button" type="button" disabled>
              生成视频预览
            </button>
            <small>预览渲染引擎尚未接入，当前不会伪造渲染结果。</small>
          </div>
        </section>

        <section
          className="project-production-stage"
          id="project-stage-delivery"
          onMouseUp={() => onStageChange("delivery")}
        >
          <div className="project-production-stage-heading">
            <span className="project-production-stage-number">06</span>
            <div>
              <span className="studio-eyebrow">FINAL DELIVERY</span>
              <h2>交付</h2>
              <p>预览确认通过后，选择输出规格并导出保存成片。</p>
            </div>
          </div>
          <div className="production-action-panel">
            <div className="production-action-icon">
              <Download size={22} />
            </div>
            <div>
              <h3>确认并保存成片</h3>
              <p>最终导出由本地媒体引擎执行，保留成片版本与项目来源记录。</p>
            </div>
            <button className="studio-primary-button" type="button" disabled>
              导出成片
            </button>
            <small>等待预览与 FFmpeg 导出能力接入。</small>
          </div>
        </section>
      </div>

      <div className="project-workspace-footer">
        <span>
          <CheckCircle2 size={13} /> 项目创作流程 · 六个阶段连续展示
        </span>
        <span>点击顶部流程导航可定位阶段；修改内容始终在原位置完成。</span>
      </div>
    </section>
  );
}
