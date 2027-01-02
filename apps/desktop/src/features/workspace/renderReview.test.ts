import { describe, expect, it } from "vitest";
import type { RenderPlan } from "@studio/contracts";
import { parseNarrationReviewReport } from "./renderReview";

const plan: RenderPlan = {
  schemaVersion: 1,
  compositionSchemaVersion: 2,
  durationMs: 10_000,
  mediaIds: [],
  shots: [
    { shotId: "shot-a", timelineStartMs: 0, durationMs: 4_000 },
    { shotId: "shot-b", timelineStartMs: 4_000, durationMs: 6_000 },
  ],
  script: [], video: [], audio: [], subtitles: [], transitions: [],
};

describe("final render narration review mapping", () => {
  it("maps an in-range finding to the shot occupying its absolute timeline", () => {
    const report = parseNarrationReviewReport(JSON.stringify({
      summary: "一处疑似漏读",
      findings: [{
        severity: "high", startMs: 5_000, endMs: 5_800,
        issue: "旁白疑似漏读", scriptReference: "Shot B",
        transcriptEvidence: "实际转写片段", suggestion: "复听并补录",
      }],
    }), plan);
    expect(report?.findings[0]).toMatchObject({
      primaryShotId: "shot-b", relatedShotIds: ["shot-b"],
      startMs: 5_000, endMs: 5_800, severity: "high",
    });
  });

  it("links cross-shot findings to both shots without choosing a false single owner", () => {
    const report = parseNarrationReviewReport(JSON.stringify({
      findings: [{
        severity: "medium", startMs: 3_800, endMs: 4_200,
        issue: "跨镜头语句", suggestion: "人工检查切点",
      }],
    }), plan);
    expect(report?.findings[0]?.relatedShotIds).toEqual(["shot-a", "shot-b"]);
    expect(report?.findings[0]?.primaryShotId).toBeNull();
  });

  it("drops malformed and out-of-render-range timecodes", () => {
    const report = parseNarrationReviewReport(JSON.stringify({
      findings: [
        { startMs: -1, endMs: 100, issue: "负时间码", suggestion: "修复" },
        { startMs: 9_900, endMs: 10_100, issue: "越界", suggestion: "修复" },
        { startMs: 500, endMs: 400, issue: "反向", suggestion: "修复" },
      ],
    }), plan);
    expect(report?.findings).toEqual([]);
  });

  it("rejects non-JSON model output rather than guessing edit locations", () => {
    expect(parseNarrationReviewReport("模型认为有一处问题", plan)).toBeNull();
  });
});
