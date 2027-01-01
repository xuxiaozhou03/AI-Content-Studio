import type { MediaAssetSummary, MediaShotRecord } from "../../services/mediaLibrary";
type ConfirmedActionSegment = NonNullable<MediaShotRecord["confirmedActionSegments"]>[number];
import { resolveShotComposition, type ScriptDocument, type ScriptShot } from "../script-studio/model";

export interface ShotMatchRequest {
  shotId: string;
  shotTitle: string;
  beatId: string;
  beatTitle: string;
  intent: string;
  desiredDurationMs: number | null;
  currentMediaIds: string[];
  selectionLocked: boolean;
  previousShotTitle: string | null;
  nextShotTitle: string | null;
  previousMediaIds: string[];
  nextMediaIds: string[];
  previousTransitionType: string | null;
  nextTransitionType: string | null;
  previousShotLanguage?: NonNullable<MediaAssetSummary["shotUnderstanding"]>["analysis"]["shotLanguage"];
  nextShotLanguage?: NonNullable<MediaAssetSummary["shotUnderstanding"]>["analysis"]["shotLanguage"];
}

export interface ShotEditorialAssessment {
  /** Rule-based completeness indicators, not an aesthetic or "精彩度" score. */
  readinessScore: number;
  actionEvidence: number;
  visualSpecificity: number;
  narrativeUtility: number;
  evidenceConfidence: number;
  technicalIntegrity: number;
  reasons: string[];
}

export interface ShotMatchCandidate {
  assetId: string;
  assetName: string;
  sourceDurationMs: number;
  shotId?: string;
  sourceStartMs?: number;
  sourceEndMs?: number;
  score: number;
  durationFitScore: number;
  matchedSignals: string[];
  missingSignals: string[];
  reasons: string[];
  frameTimestampsMs: number[];
  provenance: {
    provider: string;
    model: string;
    promptVersion: string;
    analyzedAtMs: number;
  };
  technicalWarnings: string[];
  editorialAssessment: ShotEditorialAssessment;
  shotLanguage?: NonNullable<MediaAssetSummary["shotUnderstanding"]>["analysis"]["shotLanguage"];
  temporalSegments?: NonNullable<MediaAssetSummary["shotUnderstanding"]>["analysis"]["temporalSegments"];
  confirmedActionSegment?: Pick<ConfirmedActionSegment, "segmentId" | "action" | "actionPhase" | "confidence" | "confirmedAtMs">;
}

export interface ShotMatchResult {
  request: ShotMatchRequest;
  candidates: ShotMatchCandidate[];
}

const stopWords = new Set([
  "一个", "一些", "这个", "那个", "可以", "需要", "通过", "进行", "以及", "或者",
  "镜头", "画面", "素材", "视频", "内容", "表现", "体现", "寻找", "优先", "避免",
  "能够", "应该", "真实", "具体", "明确", "不同", "相关", "用于", "作为",
]);

function compact(value: string): string {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function terms(value: string): Set<string> {
  const normalized = value.toLocaleLowerCase();
  const result = new Set<string>();
  const chunks = normalized.match(/[a-z0-9]+|[\u3400-\u9fff]+/g) ?? [];

  for (const chunk of chunks) {
    if (/^[a-z0-9]+$/.test(chunk)) {
      if (chunk.length > 1 && !stopWords.has(chunk)) result.add(chunk);
      continue;
    }
    if (chunk.length >= 2 && !stopWords.has(chunk)) result.add(chunk);
    for (let index = 0; index < chunk.length - 1; index += 1) {
      const pair = chunk.slice(index, index + 2);
      if (!stopWords.has(pair) && !/[的了和在与及是有用对从到并而把被]/.test(pair)) result.add(pair);
    }
  }
  return result;
}

function getShotIntent(shot: ScriptShot): string {
  const unresolved = shot.composition?.visual
    .filter((clip) => clip.source.kind === "unresolved")
    .map((clip) => (clip.source.kind === "unresolved" ? clip.source.searchIntent : ""));
  return [
    shot.visual,
    shot.assetRequest,
    shot.shotRequest,
    ...(unresolved ?? []),
  ]
    .filter(Boolean)
    .join("。");
}

export function buildShotMatchRequests(
  document: ScriptDocument,
  assets: MediaAssetSummary[] = [],
): ShotMatchRequest[] {
  const assetById = new Map(assets.map((asset) => [asset.id, asset]));
  const languageForShot = (shot: ScriptShot | undefined) => {
    const mediaId = mediaIdsForShot(shot)[0];
    const asset = mediaId ? assetById.get(mediaId) : undefined;
    return asset ? effectiveShotAnalysis(asset)?.shotLanguage : undefined;
  };
  const beats = new Map(document.beats.map((beat) => [beat.id, beat]));
  const orderedShots = document.segments.flatMap((segment) =>
    segment.shots.map((shot) => ({ segment, shot })),
  );
  const mediaIdsForShot = (shot: ScriptShot | undefined): string[] =>
    shot?.composition?.visual.flatMap((clip) =>
      clip.source.kind === "media" ? [clip.source.mediaId] : [],
    ) ?? [];

  return orderedShots.map(({ segment, shot }, index) => {
    const previousShot = orderedShots[index - 1]?.shot;
    const nextShot = orderedShots[index + 1]?.shot;
    const beat = beats.get(segment.beatId);
    const visualClips = shot.composition?.visual ?? [];
    const targetVisualClip =
      visualClips.find((clip) => clip.source.kind === "unresolved") ??
      visualClips.find((clip) => clip.source.kind === "media");
    const desiredSourceDurationMs = targetVisualClip
      ? Math.round(targetVisualClip.durationMs * targetVisualClip.playbackRate)
      : Math.round(segment.durationSeconds * 1000);
    const previousTransition = previousShot
      ? document.transitions?.find(
          (transition) =>
            transition.fromShotId === previousShot.id && transition.toShotId === shot.id,
        )
      : undefined;
    const nextTransition = nextShot
      ? document.transitions?.find(
          (transition) =>
            transition.fromShotId === shot.id && transition.toShotId === nextShot.id,
        )
      : undefined;

    return {
      shotId: shot.id,
      shotTitle: shot.title,
      beatId: segment.beatId,
      beatTitle: beat?.title ?? segment.title,
      intent: [
        getShotIntent(shot),
        beat?.purpose ?? "",
        beat?.emotion ?? "",
        beat?.shotRequest ?? "",
      ].filter(Boolean).join("。"),
      desiredDurationMs: desiredSourceDurationMs,
      currentMediaIds: mediaIdsForShot(shot),
      selectionLocked: shot.selectionLocked ?? false,
      previousShotTitle: previousShot?.title ?? null,
      nextShotTitle: nextShot?.title ?? null,
      previousMediaIds: mediaIdsForShot(previousShot),
      nextMediaIds: mediaIdsForShot(nextShot),
      previousTransitionType: previousTransition?.visualType ?? null,
      nextTransitionType: nextTransition?.visualType ?? null,
      previousShotLanguage: languageForShot(previousShot),
      nextShotLanguage: languageForShot(nextShot),
    };
  });
}

function inferNarrativeRoles(request: ShotMatchRequest): Set<string> {
  const text = compact(`${request.beatTitle}${request.intent}`);
  const roles = new Set<string>();
  const includes = (patterns: string[]) => patterns.some((pattern) => text.includes(pattern));
  if (includes(["hook", "开场", "引出", "问题", "好奇", "悬念"])) roles.add("opening");
  if (includes(["证据", "数据", "案例", "论证", "支撑", "事实"])) roles.add("evidence");
  if (includes(["情绪", "共鸣", "人物", "感受", "情感"])) roles.add("emotion");
  if (includes(["转折", "过渡", "变化", "对照", "反差"])) roles.add("transition");
  if (includes(["收束", "结尾", "结束", "回应", "余韵", "总结"])) roles.add("ending");
  if (includes(["环境", "氛围", "空间", "建立场景", "背景"])) roles.add("atmosphere");
  return roles;
}

function effectiveShotAnalysis(asset: MediaAssetSummary) {
  const understanding = asset.shotUnderstanding;
  if (!understanding) return null;
  // A creator-confirmed correction is the retrieval source of truth.
  // Keep the original model analysis untouched for provenance and audit.
  return understanding.humanReview?.reviewedAnalysis ?? understanding.analysis;
}

function candidateText(asset: MediaAssetSummary, confirmedActionSegment?: ConfirmedActionSegment): string {
  const analysis = effectiveShotAnalysis(asset);
  if (!analysis) return "";
  return [
    analysis.shotSummary,
    ...analysis.subjects,
    ...analysis.actions,
    ...analysis.visualDetails,
    ...analysis.evidence,
    ...(confirmedActionSegment ? [confirmedActionSegment.action, confirmedActionSegment.actionPhase] : []),
  ].join("。");
}

function technicalWarnings(asset: MediaAssetSummary, shotRecord?: MediaShotRecord): string[] {
  const warnings: string[] = [];
  if (asset.availability !== "available") warnings.push("原始素材当前不可用");
  const overlapsShot = (interval: { startMs: number; endMs: number }) =>
    !shotRecord || (interval.startMs < shotRecord.endMs && interval.endMs > shotRecord.startMs);
  const blackSegments = asset.qualityAnalysis?.blackSegments.filter(overlapsShot) ?? [];
  const freezeSegments = asset.qualityAnalysis?.freezeSegments.filter(overlapsShot) ?? [];
  const exposureWarnings = asset.qualityAnalysis?.exposureWarnings.filter((warning) =>
    !shotRecord || (warning.timestampMs >= shotRecord.startMs && warning.timestampMs < shotRecord.endMs),
  ) ?? [];
  if (blackSegments.length) warnings.push(`该 Shot 范围内检测到 ${blackSegments.length} 处黑帧区间`);
  if (freezeSegments.length) warnings.push(`该 Shot 范围内检测到 ${freezeSegments.length} 处冻结画面`);
  if (exposureWarnings.length) warnings.push(`该 Shot 范围内存在 ${exposureWarnings.length} 处曝光异常抽样`);
  return warnings;
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function assessEditorialReadiness(
  asset: MediaAssetSummary,
  shotRecord: MediaShotRecord | undefined,
  temporalSegments: NonNullable<MediaAssetSummary["shotUnderstanding"]>["analysis"]["temporalSegments"],
  technicalWarningCount: number,
  confirmedActionSegment?: ConfirmedActionSegment,
): ShotEditorialAssessment {
  const analysis = effectiveShotAnalysis(asset);
  if (!analysis) {
    return {
      readinessScore: 0,
      actionEvidence: 0,
      visualSpecificity: 0,
      narrativeUtility: 0,
      evidenceConfidence: 0,
      technicalIntegrity: 0,
      reasons: ["缺少镜头理解结果，无法评估剪辑准备度"],
    };
  }

  const actionPhaseKnown = analysis.shotLanguage?.actionPhase
    ? analysis.shotLanguage.actionPhase !== "unknown"
    : false;
  const actionEvidence = clampScore(
    (analysis.actions.length > 0 ? 50 : 0)
    + Math.min(2, temporalSegments?.length ?? 0) * 15
    + (actionPhaseKnown ? 20 : 0)
    + (confirmedActionSegment ? 20 : 0),
  );
  const visualSpecificity = clampScore(
    Math.min(40, analysis.subjects.length * 20)
    + Math.min(40, analysis.visualDetails.length * 10)
    + (analysis.shotSummary.trim().length >= 12 ? 20 : 0),
  );
  const narrativeUtility = clampScore(Math.min(100, analysis.narrativeRoles.length * 35));
  const evidenceConfidence = clampScore(analysis.confidence * 100);
  const technicalIntegrity = clampScore(100 - technicalWarningCount * 25);
  const readinessScore = clampScore(
    actionEvidence * 0.25
    + visualSpecificity * 0.2
    + narrativeUtility * 0.2
    + evidenceConfidence * 0.15
    + technicalIntegrity * 0.2,
  );
  const reasons: string[] = [];
  reasons.push(actionEvidence >= 70 ? "动作信息较完整" : actionEvidence > 0 ? "有动作线索，但动作过程证据有限" : "缺少明确动作描述");
  reasons.push(visualSpecificity >= 70 ? "主体与画面细节较具体" : "主体或画面细节仍需补充");
  reasons.push(narrativeUtility > 0 ? `已标注 ${analysis.narrativeRoles.length} 类叙事用途` : "尚未明确叙事用途");
  if (technicalWarningCount > 0) reasons.push(`存在 ${technicalWarningCount} 项技术风险提示`);
  if (shotRecord?.humanReview) reasons.push("理解结果已人工确认");
  else reasons.push("理解结果尚未人工确认");
  if (confirmedActionSegment) reasons.push("动作区间已通过二阶段模型复核并由创作者确认");
  return {
    readinessScore,
    actionEvidence,
    visualSpecificity,
    narrativeUtility,
    evidenceConfidence,
    technicalIntegrity,
    reasons,
  };
}

function scoreCandidate(
  request: ShotMatchRequest,
  asset: MediaAssetSummary,
  shotRecord?: MediaShotRecord,
  confirmedActionSegment?: ConfirmedActionSegment,
): ShotMatchCandidate | null {
  const understanding = asset.shotUnderstanding;
  if (
    !understanding ||
    asset.availability !== "available" ||
    asset.kind !== "video" ||
    !asset.probe?.durationMs ||
    asset.probe.durationMs <= 0
  ) return null;

  const requestTerms = terms(request.intent);
  const sourceText = candidateText(asset, confirmedActionSegment);
  const candidateTerms = terms(sourceText);
  const matchedTerms = [...requestTerms].filter((term) => candidateTerms.has(term));
  const coverage = requestTerms.size ? matchedTerms.length / requestTerms.size : 0;
  const exactPhrase = request.intent.trim().length > 0 && compact(sourceText).includes(compact(request.intent));
  const requestRoles = inferNarrativeRoles(request);
  const candidateRoles = new Set(
    effectiveShotAnalysis(asset)?.narrativeRoles ?? [],
  );
  const matchedRoles = [...requestRoles].filter((role) => candidateRoles.has(role));
  const roleCoverage = requestRoles.size ? matchedRoles.length / requestRoles.size : 0;
  const candidateStartMs = confirmedActionSegment?.startMs ?? shotRecord?.startMs ?? 0;
  const candidateEndMs = confirmedActionSegment?.endMs ?? shotRecord?.endMs ?? asset.probe.durationMs;
  const availableDurationMs = Math.max(0, candidateEndMs - candidateStartMs);
  // A source range shorter than the requested timeline duration cannot fill the clip
  // without looping or inventing frames. Longer ranges remain fully usable because
  // the editor can trim them during composition.
  const durationFitScore = request.desiredDurationMs && request.desiredDurationMs > 0
    ? clampScore((availableDurationMs / request.desiredDurationMs) * 100)
    : 100;
  const score = Math.min(100, Math.round(
    coverage * 65 + roleCoverage * 15 + durationFitScore * 15 + (exactPhrase ? 5 : 0),
  ));
  const missingSignals = [...requestTerms]
    .filter((term) => !candidateTerms.has(term))
    .slice(0, 6);
  const temporalSegments = effectiveShotAnalysis(asset)?.temporalSegments ?? [];
  const reasons: string[] = [];
  if (matchedTerms.length) reasons.push(`语义命中：${matchedTerms.slice(0, 6).join("、")}`);
  if (matchedRoles.length) reasons.push(`叙事用途匹配：${matchedRoles.join("、")}`);
  if (exactPhrase) reasons.push("素材描述覆盖了完整镜头意图");
  reasons.push(`时长适配 ${durationFitScore}/100（可用 ${(availableDurationMs / 1000).toFixed(2)}s / 目标 ${request.desiredDurationMs ? (request.desiredDurationMs / 1000).toFixed(2) + "s" : "未指定"}）`);
  if (!reasons.length) reasons.push("当前只有较弱的文本或叙事线索，需要人工判断");
  if (confirmedActionSegment) reasons.push(`已人工确认动作片段：${confirmedActionSegment.action}（${confirmedActionSegment.actionPhase}，置信度 ${(confirmedActionSegment.confidence * 100).toFixed(0)}%）`);
  if (temporalSegments.length) {
    const bestRange = [...temporalSegments].sort((left, right) => right.confidence - left.confidence)[0]!;
    reasons.push(`存在动作片段候选：${(bestRange.startMs / 1000).toFixed(2)}s–${(bestRange.endMs / 1000).toFixed(2)}s（需预览确认）`);
  }
  if (missingSignals.length) reasons.push(`未覆盖的需求线索：${missingSignals.join("、")}`);

  const warnings = technicalWarnings(asset, shotRecord);
  const editorialAssessment = assessEditorialReadiness(
    asset,
    shotRecord,
    temporalSegments,
    warnings.length,
    confirmedActionSegment,
  );

  return {
    assetId: asset.id,
    assetName: asset.name,
    sourceDurationMs: asset.probe.durationMs,
    ...(shotRecord ? {
      shotId: shotRecord.shotId,
      sourceStartMs: confirmedActionSegment?.startMs ?? shotRecord.startMs,
      sourceEndMs: confirmedActionSegment?.endMs ?? shotRecord.endMs,
    } : {}),
    score,
    durationFitScore,
    matchedSignals: [...matchedTerms.slice(0, 8), ...matchedRoles.map((role) => `叙事:${role}`)],
    missingSignals,
    reasons,
    frameTimestampsMs: confirmedActionSegment?.evidenceTimestampsMs ?? understanding.frameTimestampsMs,
    provenance: {
      provider: understanding.provider,
      model: understanding.model,
      promptVersion: understanding.promptVersion,
      analyzedAtMs: understanding.analyzedAtMs,
    },
    technicalWarnings: warnings,
    editorialAssessment,
    ...(effectiveShotAnalysis(asset)?.shotLanguage ? { shotLanguage: effectiveShotAnalysis(asset)!.shotLanguage } : {}),
    ...(temporalSegments.length ? { temporalSegments } : {}),
    ...(confirmedActionSegment ? { confirmedActionSegment: {
      segmentId: confirmedActionSegment.segmentId,
      action: confirmedActionSegment.action,
      actionPhase: confirmedActionSegment.actionPhase,
      confidence: confirmedActionSegment.confidence,
      confirmedAtMs: confirmedActionSegment.confirmedAtMs,
    } } : {}),
  };
}

/**
 * Explainable first-pass retrieval over locally persisted shot descriptions.
 * The score is a retrieval aid, not an aesthetic quality or automatic edit decision.
 */
export function matchShotRequestsToMedia(
  requests: ShotMatchRequest[],
  assets: MediaAssetSummary[],
): ShotMatchResult[] {
  return requests.map((request) => ({
    request,
    // Existing sources are context, not replacement candidates. A creator can
    // still explicitly keep the current clip; retrieval should surface alternatives.
    candidates: (request.selectionLocked
      ? []
      : assets.filter((asset) => !request.currentMediaIds.includes(asset.id)))
      .flatMap((asset) => {
        const shotRecords = asset.shots ?? [];
        if (!shotRecords.length) return [scoreCandidate(request, asset)];
        return shotRecords.flatMap((shotRecord) => {
          const shotAsset: MediaAssetSummary = {
            ...asset,
            shotUnderstanding: {
              provider: shotRecord.provider,
              model: shotRecord.model,
              promptVersion: shotRecord.promptVersion,
              frameTimestampsMs: shotRecord.frameTimestampsMs,
              analysis: shotRecord.analysis,
              analyzedAtMs: shotRecord.analyzedAtMs,
              humanReview: shotRecord.humanReview,
            },
          };
          const baseCandidate = scoreCandidate(request, shotAsset, shotRecord);
          const actionCandidates = (shotRecord.confirmedActionSegments ?? [])
            .filter((segment) =>
              segment.startMs >= shotRecord.startMs
              && segment.endMs <= shotRecord.endMs
              && segment.endMs > segment.startMs
              && segment.evidenceTimestampsMs.length >= 2,
            )
            .map((segment) => scoreCandidate(request, shotAsset, shotRecord, segment));
          return [baseCandidate, ...actionCandidates];
        });
      })
      .filter((candidate): candidate is ShotMatchCandidate => candidate !== null)
      .sort((left, right) => right.score - left.score || left.assetName.localeCompare(right.assetName))
      .slice(0, 5),
  }));
}


/**
 * Apply one explicitly confirmed candidate to the first unresolved Visual clip.
 * Existing resolved clips, Script, Audio and Subtitle are preserved.
 */
export function applyShotMatchCandidate(
  document: ScriptDocument,
  shotId: string,
  candidate: ShotMatchCandidate,
): ScriptDocument | null {
  let applied = false;
  const nextDocument: ScriptDocument = {
    ...document,
    segments: document.segments.map((segment) => ({
      ...segment,
      shots: segment.shots.map((shot) => {
        if (shot.id !== shotId || applied) return shot;
        const composition = resolveShotComposition(
          shot,
          Math.max(1, Math.round(segment.durationSeconds * 1000)),
        );
        if (shot.selectionLocked) return shot;
        const unresolvedIndex = composition.visual.findIndex((clip) => clip.source.kind === "unresolved");
        const targetIndex = unresolvedIndex >= 0
          ? unresolvedIndex
          : composition.visual.findIndex((clip) => clip.source.kind === "media");
        if (targetIndex < 0) return shot;
        const target = composition.visual[targetIndex];
        if (!target || !Number.isFinite(target.playbackRate) || target.playbackRate <= 0) return shot;
        const desiredDuration = Math.max(1, Math.round(target.durationMs * target.playbackRate));
        if (!Number.isFinite(desiredDuration) || desiredDuration <= 0 || !Number.isFinite(candidate.sourceDurationMs)) return shot;
        const availableStartMs = candidate.sourceStartMs ?? 0;
        const availableEndMs = candidate.sourceEndMs ?? candidate.sourceDurationMs;
        const availableDurationMs = Math.max(0, availableEndMs - availableStartMs);
        const sourceSpanMs = Math.min(desiredDuration, availableDurationMs);
        if (!Number.isFinite(sourceSpanMs) || sourceSpanMs <= 0) return shot;
        const anchor = candidate.frameTimestampsMs[0] ?? availableStartMs;
        const maximumStartMs = Math.max(availableStartMs, availableEndMs - sourceSpanMs);
        const sourceStartMs = Math.max(
          availableStartMs,
          Math.min(maximumStartMs, Math.round(anchor - sourceSpanMs / 2)),
        );
        const sourceEndMs = sourceStartMs + sourceSpanMs;
        const visual = composition.visual.slice();
        visual[targetIndex] = {
          ...target,
          durationMs: Math.max(1, Math.round(sourceSpanMs / target.playbackRate)),
          source: {
            kind: "media",
            mediaId: candidate.assetId,
            sourceStartMs,
            sourceEndMs,
          },
        };
        applied = true;
        return {
          ...shot,
          composition: { ...composition, visual },
          matchFeedback: [
            ...(shot.matchFeedback ?? []),
            {
              mediaId: candidate.assetId,
              decision: "accepted",
              reason: "创作者确认应用到 Visual",
              score: candidate.score,
              matchedSignals: candidate.matchedSignals,
              recordedAtMs: Date.now(),
            },
          ],
        };
      }),
    })),
  };
  return applied ? nextDocument : null;
}


export function recordShotMatchRejection(
  document: ScriptDocument,
  shotId: string,
  candidate: ShotMatchCandidate,
  reason: string,
): ScriptDocument | null {
  let recorded = false;
  const nextDocument: ScriptDocument = {
    ...document,
    segments: document.segments.map((segment) => ({
      ...segment,
      shots: segment.shots.map((shot) => {
        if (shot.id !== shotId || recorded || shot.selectionLocked) return shot;
        recorded = true;
        return {
          ...shot,
          matchFeedback: [
            ...(shot.matchFeedback ?? []),
            {
              mediaId: candidate.assetId,
              decision: "rejected",
              reason,
              score: candidate.score,
              matchedSignals: candidate.matchedSignals,
              recordedAtMs: Date.now(),
            },
          ],
        };
      }),
    })),
  };
  return recorded ? nextDocument : null;
}

export function setShotSelectionLocked(
  document: ScriptDocument,
  shotId: string,
  locked: boolean,
): ScriptDocument | null {
  let updated = false;
  const nextDocument: ScriptDocument = {
    ...document,
    segments: document.segments.map((segment) => ({
      ...segment,
      shots: segment.shots.map((shot) => {
        if (shot.id !== shotId || updated) return shot;
        updated = true;
        return { ...shot, selectionLocked: locked };
      }),
    })),
  };
  return updated ? nextDocument : null;
}
