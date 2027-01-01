import type { ShotMatchCandidate, ShotMatchRequest } from "./shotMatching";

export type ShotDecisionStatus = "recommend" | "insufficient-evidence" | "locked";

export interface ShotDecisionProposal {
  shotId: string;
  status: ShotDecisionStatus;
  continuityRole: "opening" | "evidence" | "emotion" | "transition" | "ending" | "atmosphere" | "general";
  candidate: ShotMatchCandidate | null;
  confidence: number;
  sourceRangeMs: { startMs: number; endMs: number } | null;
  anchorTimestampMs: number | null;
  reasons: string[];
  continuityNotes: string[];
  caveats: string[];
  requiresHumanConfirmation: true;
}

function inferContinuityRole(request: ShotMatchRequest): ShotDecisionProposal["continuityRole"] {
  const text = `${request.beatTitle} ${request.intent}`.toLocaleLowerCase();
  if (["hook", "开场", "引出", "悬念", "问题"].some((term) => text.includes(term))) return "opening";
  if (["证据", "数据", "案例", "论证", "事实"].some((term) => text.includes(term))) return "evidence";
  if (["情绪", "共鸣", "人物", "感受"].some((term) => text.includes(term))) return "emotion";
  if (["转折", "过渡", "变化", "对照", "反差"].some((term) => text.includes(term))) return "transition";
  if (["结尾", "收束", "回应", "总结", "余韵"].some((term) => text.includes(term))) return "ending";
  if (["环境", "氛围", "空间", "背景"].some((term) => text.includes(term))) return "atmosphere";
  return "general";
}

function buildContinuityNotes(
  request: ShotMatchRequest,
  candidate: ShotMatchCandidate | null,
): string[] {
  const notes: string[] = [];
  if (request.previousShotTitle) {
    notes.push(
      `前接镜头「${request.previousShotTitle}」${request.previousTransitionType ? `通过 ${request.previousTransitionType} 衔接` : "尚未指定转场"}。`,
    );
  } else {
    notes.push("该镜头位于当前序列开头，没有前序镜头。");
  }
  if (request.nextShotTitle) {
    notes.push(
      `后接镜头「${request.nextShotTitle}」${request.nextTransitionType ? `通过 ${request.nextTransitionType} 衔接` : "尚未指定转场"}。`,
    );
  } else {
    notes.push("该镜头位于当前序列末尾，没有后续镜头。");
  }
  if (candidate && request.previousMediaIds.includes(candidate.assetId)) {
    notes.push("候选与前一镜头复用同一素材，需确认重复使用是否服务于叙事。");
  }
  if (candidate && request.nextMediaIds.includes(candidate.assetId)) {
    notes.push("候选与后一镜头复用同一素材，需确认是否需要不同景别或时间区间。");
  }
  const candidateLanguage = candidate?.shotLanguage;
  const candidateDirection = candidateLanguage?.motionDirection;
  const previousDirection = request.previousShotLanguage?.motionDirection;
  const nextDirection = request.nextShotLanguage?.motionDirection;
  if (
    candidateDirection && previousDirection &&
    candidateDirection !== "unknown" && previousDirection !== "unknown" &&
    candidateDirection !== previousDirection
  ) {
    notes.push(`候选运动方向（${candidateDirection}）与前镜头（${previousDirection}）不同，需确认是否为有意反向剪辑。`);
  }
  if (
    candidateDirection && nextDirection &&
    candidateDirection !== "unknown" && nextDirection !== "unknown" &&
    candidateDirection !== nextDirection
  ) {
    notes.push(`候选运动方向（${candidateDirection}）与后镜头（${nextDirection}）不同，需预览动作衔接。`);
  }
  const candidateScale = candidateLanguage?.shotScale;
  const previousScale = request.previousShotLanguage?.shotScale;
  const nextScale = request.nextShotLanguage?.shotScale;
  const knownScale = (value?: string) => Boolean(value && value !== "unknown");
  if (knownScale(candidateScale) && knownScale(previousScale) && candidateScale !== previousScale) {
    notes.push(`候选景别（${candidateScale}）与前镜头（${previousScale}）不同；可能形成景别跳变，需预览确认是否有意建立节奏。`);
  } else if (knownScale(candidateScale) && candidateScale === previousScale) {
    notes.push(`候选与前镜头均为 ${candidateScale} 景别，注意避免连续画面缺乏视觉变化。`);
  }
  if (knownScale(candidateScale) && knownScale(nextScale) && candidateScale !== nextScale) {
    notes.push(`候选景别（${candidateScale}）与后镜头（${nextScale}）不同，需检查景别变化是否自然。`);
  }
  const candidateMovement = candidateLanguage?.cameraMovement;
  const previousMovement = request.previousShotLanguage?.cameraMovement;
  const nextMovement = request.nextShotLanguage?.cameraMovement;
  if (candidateMovement && candidateMovement !== "unknown" && previousMovement && previousMovement !== "unknown" && candidateMovement !== previousMovement) {
    notes.push(`候选运镜（${candidateMovement}）与前镜头（${previousMovement}）不同，需确认运动衔接或有意的节奏变化。`);
  }
  if (candidateMovement && candidateMovement !== "unknown" && nextMovement && nextMovement !== "unknown" && candidateMovement !== nextMovement) {
    notes.push(`候选运镜（${candidateMovement}）与后镜头（${nextMovement}）不同，需预览确认动作衔接。`);
  }
  if (
    (request.previousTransitionType === "match-cut" || request.nextTransitionType === "match-cut") &&
    (!candidateDirection || candidateDirection === "unknown" ||
      (request.previousTransitionType === "match-cut" && (!previousDirection || previousDirection === "unknown")) ||
      (request.nextTransitionType === "match-cut" && (!nextDirection || nextDirection === "unknown")))
  ) {
    notes.push("相邻转场要求 Match Cut，但运动方向证据不足；需人工核对主体位置、运动方向或形状关系。");
  } else if (request.previousTransitionType === "match-cut" || request.nextTransitionType === "match-cut") {
    notes.push("相邻转场要求 Match Cut，预览时需核对主体位置、运动方向或形状关系。");
  }
  return notes;
}

/**
 * Turns retrieval evidence into a reviewable edit proposal.
 * This deliberately does not claim aesthetic quality and never mutates a Shot.
 */
export function createShotDecisionProposal(
  request: ShotMatchRequest,
  candidates: ShotMatchCandidate[],
): ShotDecisionProposal {
  const continuityRole = inferContinuityRole(request);
  const continuityNotes = buildContinuityNotes(request, null);
  if (request.selectionLocked) {
    return {
      shotId: request.shotId,
      status: "locked",
      continuityRole,
      candidate: null,
      confidence: 0,
      sourceRangeMs: null,
      anchorTimestampMs: null,
      reasons: ["当前 Visual 选择已由创作者锁定，Agent 不提出替换。"],
      continuityNotes,
      caveats: [],
      requiresHumanConfirmation: true,
    };
  }

  const candidate = candidates[0] ?? null;
  if (!candidate || candidate.frameTimestampsMs.length === 0) {
    return {
      shotId: request.shotId,
      status: "insufficient-evidence",
      continuityRole,
      candidate,
      confidence: 0,
      sourceRangeMs: null,
      anchorTimestampMs: null,
      reasons: ["缺少可用关键帧或已理解素材，暂不生成剪辑决策。"],
      continuityNotes,
      caveats: ["需要先完成素材理解，或补充符合该 Shot 意图的素材。"],
      requiresHumanConfirmation: true,
    };
  }

  const durationMs = Math.max(1, Math.round(request.desiredDurationMs ?? 3_000));
  if (!Number.isFinite(candidate.sourceDurationMs) || candidate.sourceDurationMs <= 0) {
    return {
      shotId: request.shotId,
      status: "insufficient-evidence",
      continuityRole,
      candidate,
      confidence: 0,
      sourceRangeMs: null,
      anchorTimestampMs: null,
      reasons: ["候选素材时长无效，无法安全规划源区间。"],
      continuityNotes,
      caveats: ["请重新解析素材信息。"],
      requiresHumanConfirmation: true,
    };
  }
  const sourceDurationMs = Math.floor(candidate.sourceDurationMs);
  const availableStartMs = Math.max(0, Math.min(sourceDurationMs, Math.floor(candidate.sourceStartMs ?? 0)));
  const availableEndMs = Math.max(availableStartMs, Math.min(sourceDurationMs, Math.floor(candidate.sourceEndMs ?? sourceDurationMs)));
  const availableDurationMs = availableEndMs - availableStartMs;
  const usableDurationMs = Math.min(durationMs, availableDurationMs);
  const sortedFrames = candidate.frameTimestampsMs
    .filter((timestamp) => Number.isFinite(timestamp) && timestamp >= availableStartMs && timestamp <= availableEndMs)
    .slice()
    .sort((left, right) => left - right);
  const anchorTimestampMs = sortedFrames[Math.floor(sortedFrames.length / 2)] ?? null;
  if (usableDurationMs <= 0 || anchorTimestampMs === null) {
    return {
      shotId: request.shotId,
      status: "insufficient-evidence",
      continuityRole,
      candidate,
      confidence: 0,
      sourceRangeMs: null,
      anchorTimestampMs: null,
      reasons: ["候选 Shot/动作片段范围内缺少有效关键帧或可用时长。"],
      continuityNotes,
      caveats: ["不会退回整段素材范围；请重新分析该 Shot 或动作片段。"],
      requiresHumanConfirmation: true,
    };
  }

  const maximumStartMs = Math.max(availableStartMs, availableEndMs - usableDurationMs);
  const startMs = availableDurationMs <= durationMs
    ? availableStartMs
    : Math.max(availableStartMs, Math.min(maximumStartMs, Math.round(anchorTimestampMs - usableDurationMs / 2)));
  const endMs = Math.min(availableEndMs, startMs + usableDurationMs);
  const hasTechnicalRisk = candidate.technicalWarnings.length > 0;
  const confidence = Math.min(hasTechnicalRisk ? 0.55 : 0.85, Math.max(0.1, candidate.score / 100));
  const language = candidate.shotLanguage;
  const languageSummary = language
    ? `景别 ${language.shotScale}、运镜 ${language.cameraMovement}、动作阶段 ${language.actionPhase}、运动方向 ${language.motionDirection}`
    : "尚无结构化镜头语言证据";
  const reasons = [
    `检索语义参考 ${candidate.score}/100，命中：${candidate.matchedSignals.join("、") || "尚无明确语义命中"}。`,
    `镜头语言参考：${languageSummary}。`,
    `建议承担「${continuityRole}」叙事功能，关键帧锚点为 ${anchorTimestampMs}ms。`,
    `建议源区间 ${startMs}–${endMs}ms，时长 ${usableDurationMs}ms。`,
  ];
  const continuityNotes = buildContinuityNotes(request, candidate);
  const caveats = [...candidate.technicalWarnings];
  caveats.push(...continuityNotes.filter((note) => note.includes("复用同一素材")));
  if (candidate.missingSignals.length > 0) {
    caveats.push(`仍缺少需求线索：${candidate.missingSignals.slice(0, 5).join("、")}`);
  }
  if (usableDurationMs < durationMs) {
    caveats.push("当前候选 Shot/动作片段短于目标时长，建议缩短镜头或寻找更长素材；不会自动拉伸，也不会越界扩展到相邻画面。");
  }
  caveats.push("检索分数不代表审美质量；需预览动作完整性、情绪表达和与前后镜头的衔接。");

  return {
    shotId: request.shotId,
    status: candidate.score >= 25 ? "recommend" : "insufficient-evidence",
    continuityRole,
    candidate,
    confidence,
    sourceRangeMs: { startMs, endMs },
    anchorTimestampMs,
    reasons,
    continuityNotes,
    caveats,
    requiresHumanConfirmation: true,
  };
}
