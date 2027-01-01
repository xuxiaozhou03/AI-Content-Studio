import { describe, expect, it } from "vitest";
import type { ShotMatchCandidate, ShotMatchRequest } from "./shotMatching";
import { createShotDecisionProposal } from "./shotDecision";

const request: ShotMatchRequest = {
  shotId: "shot-hook",
  shotTitle: "街道上的行人",
  beatId: "beat-hook",
  beatTitle: "Hook：开场问题",
  intent: "用人物穿过街道的行为建立好奇",
  desiredDurationMs: 5_000,
  currentMediaIds: [],
  selectionLocked: false,
  previousShotTitle: null,
  nextShotTitle: null,
  previousMediaIds: [],
  nextMediaIds: [],
  previousTransitionType: null,
  nextTransitionType: null,
};

function candidate(overrides: Partial<ShotMatchCandidate> = {}): ShotMatchCandidate {
  return {
    assetId: "media-1",
    assetName: "street.mov",
    sourceDurationMs: 12_000,
    score: 78,
    durationFitScore: 100,
    matchedSignals: ["行人", "穿过街道"],
    missingSignals: ["斑马线"],
    reasons: ["语义命中：行人、穿过街道"],
    frameTimestampsMs: [1_000, 3_000, 8_000],
    provenance: {
      provider: "openai",
      model: "vision-model",
      promptVersion: "shot-understanding-v1",
      analyzedAtMs: 1_800_000_000_000,
    },
    technicalWarnings: [],
    ...overrides,
  };
}

describe("Agent shot decision proposals", () => {
  it("proposes a narrative role, representative frame and bounded source range without auto-applying", () => {
    const proposal = createShotDecisionProposal(request, [candidate()]);
    expect(proposal).toMatchObject({
      shotId: "shot-hook",
      status: "recommend",
      continuityRole: "opening",
      anchorTimestampMs: 3_000,
      sourceRangeMs: { startMs: 500, endMs: 5_500 },
      requiresHumanConfirmation: true,
    });
    expect(proposal.reasons.join(" ")).toContain("叙事功能");
    expect(proposal.caveats.join(" ")).toContain("检索分数不代表审美质量");
  });

  it("includes observable cinematography signals in the proposal rationale", () => {
    const proposal = createShotDecisionProposal(request, [
      candidate({
        shotLanguage: {
          shotScale: "wide",
          cameraMovement: "tracking",
          actionPhase: "developing",
          motionDirection: "left-to-right",
        },
      }),
    ]);
    expect(proposal.reasons.join(" ")).toContain("tracking");
    expect(proposal.reasons.join(" ")).toContain("left-to-right");
  });

  it("flags a motion-direction discontinuity against the previous shot", () => {
    const proposal = createShotDecisionProposal(
      { ...request, previousShotLanguage: {
        shotScale: "wide",
        cameraMovement: "tracking",
        actionPhase: "developing",
        motionDirection: "left-to-right",
      } },
      [candidate({
        shotLanguage: {
          shotScale: "wide",
          cameraMovement: "tracking",
          actionPhase: "developing",
          motionDirection: "right-to-left",
        },
      })],
    );
    expect(proposal.continuityNotes.join(" ")).toContain("有意反向剪辑");
  });

  it("clamps the suggested range when the anchor is near the end of the source", () => {
    const proposal = createShotDecisionProposal(request, [
      candidate({ frameTimestampsMs: [11_500] }),
    ]);
    expect(proposal.sourceRangeMs).toEqual({ startMs: 7_000, endMs: 12_000 });
  });


  it("keeps the proposed source range inside the retrieved Shot interval", () => {
    const proposal = createShotDecisionProposal(request, [
      candidate({
        sourceStartMs: 4_000,
        sourceEndMs: 8_000,
        frameTimestampsMs: [5_000, 7_000],
      }),
    ]);
    expect(proposal.sourceRangeMs).toEqual({ startMs: 4_000, endMs: 8_000 });
    expect(proposal.anchorTimestampMs).toBe(7_000);
  });

  it("does not expand a confirmed action segment into neighboring footage", () => {
    const proposal = createShotDecisionProposal(request, [
      candidate({
        sourceStartMs: 5_500,
        sourceEndMs: 7_000,
        frameTimestampsMs: [6_000, 6_500],
      }),
    ]);
    expect(proposal.sourceRangeMs).toEqual({ startMs: 5_500, endMs: 7_000 });
    expect(proposal.caveats.join(" ")).toContain("不会越界扩展到相邻画面");
  });

  it("does not use keyframes outside the selected Shot interval", () => {
    const proposal = createShotDecisionProposal(request, [
      candidate({
        sourceStartMs: 4_000,
        sourceEndMs: 8_000,
        frameTimestampsMs: [1_000, 3_000],
      }),
    ]);
    expect(proposal.status).toBe("insufficient-evidence");
    expect(proposal.sourceRangeMs).toBeNull();
  });

  it("flags a camera movement discontinuity with adjacent shots", () => {
    const proposal = createShotDecisionProposal(
      { ...request, previousShotLanguage: {
        shotScale: "wide",
        cameraMovement: "static",
        actionPhase: "developing",
        motionDirection: "unknown",
      } },
      [candidate({
        shotLanguage: {
          shotScale: "medium",
          cameraMovement: "tracking",
          actionPhase: "developing",
          motionDirection: "unknown",
        },
      })],
    );
    expect(proposal.continuityNotes.join(" ")).toContain("候选运镜");
    expect(proposal.continuityNotes.join(" ")).toContain("候选景别");
  });

  it("marks low-relevance candidates as insufficient evidence", () => {
    const proposal = createShotDecisionProposal(request, [candidate({ score: 12 })]);
    expect(proposal.status).toBe("insufficient-evidence");
    expect(proposal.candidate?.assetId).toBe("media-1");
  });

  it("caps confidence and surfaces technical risks separately", () => {
    const proposal = createShotDecisionProposal(request, [
      candidate({ technicalWarnings: ["检测到黑帧区间，使用前需检查"] }),
    ]);
    expect(proposal.confidence).toBeLessThanOrEqual(0.55);
    expect(proposal.caveats).toContain("检测到黑帧区间，使用前需检查");
  });

  it("does not propose replacement when the creator locked the current selection", () => {
    const proposal = createShotDecisionProposal(
      { ...request, selectionLocked: true },
      [candidate()],
    );
    expect(proposal.status).toBe("locked");
    expect(proposal.candidate).toBeNull();
    expect(proposal.sourceRangeMs).toBeNull();
  });

  it("does not invent a source range when no usable keyframes exist", () => {
    const proposal = createShotDecisionProposal(request, [
      candidate({ frameTimestampsMs: [] }),
    ]);
    expect(proposal.status).toBe("insufficient-evidence");
    expect(proposal.sourceRangeMs).toBeNull();
  });

  it("surfaces adjacent-shot and transition continuity context", () => {
    const proposal = createShotDecisionProposal(
      {
        ...request,
        previousShotTitle: "建立环境",
        nextShotTitle: "人物反应",
        previousMediaIds: ["media-1"],
        nextMediaIds: [],
        previousTransitionType: "match-cut",
        nextTransitionType: "cut",
      },
      [candidate()],
    );
    expect(proposal.continuityNotes.join(" ")).toContain("建立环境");
    expect(proposal.continuityNotes.join(" ")).toContain("Match Cut");
    expect(proposal.caveats.join(" ")).toContain("复用同一素材");
  });

  it("rejects invalid media duration instead of calculating a source range", () => {
    const proposal = createShotDecisionProposal(request, [
      candidate({ sourceDurationMs: Number.NaN }),
    ]);
    expect(proposal.status).toBe("insufficient-evidence");
    expect(proposal.sourceRangeMs).toBeNull();
  });
});
