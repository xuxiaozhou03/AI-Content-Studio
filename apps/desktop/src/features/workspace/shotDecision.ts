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

/**
 * Turns retrieval evidence into a reviewable edit proposal.
 * This deliberately does not claim aesthetic quality and never mutates a Shot.
 */
export function createShotDecisionProposal(
  request: ShotMatchRequest,
  candidates: ShotMatchCandidate[],
): ShotDecisionProposal {
  const continuityRole = inferContinuityRole(request);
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
      caveats: ["请重新解析素材信息。"],
      requiresHumanConfirmation: true,
    };
  }
  const sourceDurationMs = Math.floor(candidate.sourceDurationMs);
  const usableDurationMs = Math.min(durationMs, sourceDurationMs);
  const sortedFrames = candidate.frameTimestampsMs
    .filter((timestamp) => Number.isFinite(timestamp) && timestamp >= 0 && timestamp <= sourceDurationMs)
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
      reasons: ["候选素材缺少有效时长或有效关键帧时间码。"],
      caveats: ["请重新解析素材并检查关键帧数据。"],
      requiresHumanConfirmation: true,
    };
  }

  const maximumStartMs = Math.max(0, sourceDurationMs - usableDurationMs);
  const startMs = Math.max(0, Math.min(maximumStartMs, Math.round(anchorTimestampMs - usableDurationMs / 2)));
  const endMs = startMs + usableDurationMs;
  const hasTechnicalRisk = candidate.technicalWarnings.length > 0;
  const confidence = Math.min(hasTechnicalRisk ? 0.55 : 0.85, Math.max(0.1, candidate.score / 100));
  const reasons = [
    `检索语义参考 ${candidate.score}/100，命中：${candidate.matchedSignals.join("、") || "尚无明确语义命中"}。`,
    `建议承担「${continuityRole}」叙事功能，关键帧锚点为 ${anchorTimestampMs}ms。`,
    `建议源区间 ${startMs}–${endMs}ms，时长 ${usableDurationMs}ms。`,
  ];
  const caveats = [...candidate.technicalWarnings];
  if (candidate.missingSignals.length > 0) {
    caveats.push(`仍缺少需求线索：${candidate.missingSignals.slice(0, 5).join("、")}`);
  }
  if (usableDurationMs < durationMs) {
    caveats.push("素材短于目标时长，建议缩短镜头或寻找更长素材；不会自动拉伸。");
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
    caveats,
    requiresHumanConfirmation: true,
  };
}
