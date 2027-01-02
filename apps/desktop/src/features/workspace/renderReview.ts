import type { RenderPlan } from "@studio/contracts";

export type NarrationFindingSeverity = "high" | "medium" | "low";

export interface NarrationReviewFinding {
  id: string;
  severity: NarrationFindingSeverity;
  startMs: number;
  endMs: number;
  issue: string;
  scriptReference: string;
  transcriptEvidence: string;
  suggestion: string;
  relatedShotIds: string[];
  primaryShotId: string | null;
}

export interface NarrationReviewReport {
  summary: string;
  findings: NarrationReviewFinding[];
  unmatchedScript: string[];
  extraTranscript: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Parse model output conservatively; invalid or out-of-range findings never become edit targets. */
export function parseNarrationReviewReport(
  raw: string,
  plan: RenderPlan,
): NarrationReviewReport | null {
  const normalized = raw.trim().replace(/^\u0060{3}(?:json)?\s*/i, "").replace(/\s*\u0060{3}$/, "");
  let value: unknown;
  try {
    value = JSON.parse(normalized);
  } catch {
    return null;
  }
  if (!isRecord(value) || !Array.isArray(value.findings)) return null;

  const findings: NarrationReviewFinding[] = [];
  value.findings.forEach((item, index) => {
    if (!isRecord(item)) return;
    const startMs = item.startMs;
    const endMs = item.endMs;
    if (typeof startMs !== "number" || typeof endMs !== "number" ||
        !Number.isFinite(startMs) || !Number.isFinite(endMs) ||
        startMs < 0 || endMs <= startMs || endMs > plan.durationMs) return;
    const issue = text(item.issue).slice(0, 600);
    const suggestion = text(item.suggestion).slice(0, 1_000);
    if (!issue || !suggestion) return;
    const overlapping = plan.shots
      .filter((shot) => startMs < shot.timelineStartMs + shot.durationMs && endMs > shot.timelineStartMs)
      .map((shot) => shot.shotId);
    if (overlapping.length === 0) return;
    const severity: NarrationFindingSeverity =
      item.severity === "high" || item.severity === "medium" ? item.severity : "low";
    findings.push({
      id: `narration-${index}-${Math.round(startMs)}-${Math.round(endMs)}`,
      severity,
      startMs,
      endMs,
      issue,
      scriptReference: text(item.scriptReference).slice(0, 300),
      transcriptEvidence: text(item.transcriptEvidence).slice(0, 800),
      suggestion,
      relatedShotIds: overlapping,
      primaryShotId: overlapping.length === 1 ? overlapping[0]! : null,
    });
  });

  return {
    summary: text(value.summary),
    findings,
    unmatchedScript: Array.isArray(value.unmatchedScript)
      ? value.unmatchedScript.filter((item): item is string => typeof item === "string").slice(0, 40).map((item) => item.slice(0, 500))
      : [],
    extraTranscript: Array.isArray(value.extraTranscript)
      ? value.extraTranscript.filter((item): item is string => typeof item === "string").slice(0, 40).map((item) => item.slice(0, 500))
      : [],
  };
}
