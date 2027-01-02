import { describe, expect, it } from "vitest";
import type { ScriptDocument, ScriptShot } from "../script-studio/model";
import { createShotCompositionPlan } from "../script-studio/shot-composition";
import { buildEditSequencePlan } from "./editSequencePlan";

function shot(id: string, durationMs: number, resolved = false): ScriptShot {
  const composition = createShotCompositionPlan({
    shotId: id,
    script: `旁白 ${id}`,
    visualSearchIntent: `寻找 ${id} 画面`,
    audioDescription: "环境声",
    subtitleText: `字幕 ${id}`,
    durationMs,
  });
  if (resolved) {
    composition.visual[0]!.source = {
      kind: "media",
      mediaId: `media-${id}`,
      sourceStartMs: 1_000,
      sourceEndMs: 1_000 + durationMs,
    };
    composition.audio.forEach((clip, index) => {
      clip.source = {
        kind: "media",
        mediaId: `audio-${id}-${index}`,
        sourceStartMs: 0,
        sourceEndMs: durationMs,
      };
    });
  }
  return {
    id,
    title: `镜头 ${id}`,
    shotRequest: "",
    script: `旁白 ${id}`,
    visual: "",
    audio: "",
    subtitle: "",
    assetRequest: "",
    composition,
  };
}

function documentWith(shots: ScriptShot[]): ScriptDocument {
  return {
    brief: {
      title: "测试",
      topic: "剪辑",
      viewpoint: "镜头服务叙事",
      audience: "观众",
      platform: "短视频",
      durationSeconds: 20,
    },
    thesis: { mainThesis: "镜头服务叙事", arguments: [] },
    beats: [],
    direction: {
      visualStyle: "真实",
      narrativeStructure: "递进",
      soundStyle: "自然",
      productionRules: "保持来源",
    },
    segments: [{
      id: "segment-1",
      beatId: "beat-1",
      title: "段落",
      narration: "",
      durationSeconds: 20,
      shotRequest: "",
      shots,
    }],
    transitions: [{
      id: "transition-1",
      fromShotId: shots[0]!.id,
      toShotId: shots[1]!.id,
      visualType: "cut",
      durationSeconds: 0,
      audioType: "continuous",
      note: "动作延续",
    }],
  };
}

describe("multi-track edit sequence plan", () => {
  it("flattens ordered Shots into one absolute timeline and preserves all four dimensions", () => {
    const document = documentWith([shot("one", 3_000, true), shot("two", 2_000, true)]);
    const plan = buildEditSequencePlan(document);

    expect(plan.durationMs).toBe(5_000);
    expect(plan.shots.map((item) => item.timelineStartMs)).toEqual([0, 3_000]);
    expect(plan.script.map((line) => line.startMs)).toEqual([0, 3_000]);
    expect(plan.script.map((line) => line.endMs)).toEqual([3_000, 5_000]);
    expect(plan.visual.map((clip) => clip.timelineStartMs)).toEqual([0, 3_000]);
    expect(plan.audio.map((clip) => clip.timelineStartMs)).toEqual([0, 3_000]);
    expect(plan.subtitles.map((cue) => cue.startMs)).toEqual([0, 3_000]);
    expect(plan.transitions).toEqual(document.transitions);
    expect(plan.compositionComplete).toBe(true);
  });

  it("marks unresolved visual and audio sources as pending instead of pretending render-ready", () => {
    const plan = buildEditSequencePlan(documentWith([shot("one", 3_000)]));
    expect(plan.shots[0]!.sourceStatus).toBe("pending");
    expect(plan.compositionComplete).toBe(false);
    expect(plan.warnings.join(" ")).toContain("Visual 待匹配");
    expect(plan.warnings.join(" ")).toContain("Audio 配音待生成");
  });

  it("blocks invalid timeline and transition references", () => {
    const document = documentWith([shot("one", 3_000, true), shot("two", 2_000, true)]);
    document.transitions![0]!.toShotId = "missing-shot";
    document.transitions!.push({
      ...document.transitions![0]!,
      id: "transition-duplicate",
    });
    document.segments[0]!.shots[0]!.composition!.visual[0]!.durationMs = -1;
    const plan = buildEditSequencePlan(document);
    expect(plan.compositionComplete).toBe(false);
    expect(plan.warnings.join(" ")).toContain("Visual 时间或播放速度无效");
    expect(plan.warnings.join(" ")).toContain("不存在的镜头");
    expect(plan.warnings.join(" ")).toContain("重复转场");
  });

  it("does not mark a Shot with no Visual clips as render-ready", () => {
    const document = documentWith([shot("one", 3_000, true)]);
    document.segments[0]!.shots[0]!.composition!.visual = [];
    const plan = buildEditSequencePlan(document);
    expect(plan.shots[0]!.sourceStatus).toBe("empty");
    expect(plan.compositionComplete).toBe(false);
    expect(plan.warnings.join(" ")).toContain("缺少 Visual");
  });


  it("surfaces adjacent reuse of an overlapping source interval without blocking the edit", () => {
    const document = documentWith([shot("one", 3_000, true), shot("two", 2_000, true)]);
    const first = document.segments[0]!.shots[0]!.composition!.visual[0]!;
    const second = document.segments[0]!.shots[1]!.composition!.visual[0]!;
    if (first.source.kind !== "media" || second.source.kind !== "media") throw new Error("fixture must be resolved");
    second.source.mediaId = first.source.mediaId;
    second.source.sourceStartMs = first.source.sourceStartMs + 500;
    second.source.sourceEndMs = first.source.sourceEndMs - 500;
    const plan = buildEditSequencePlan(document);
    expect(plan.continuityReviews.some((review) => review.shotId === "two" && review.notes.some((note) => note.includes("重叠源区间")))).toBe(true);
    expect(plan.compositionComplete).toBe(true);
  });


  it("reports segment timing budget drift without blocking rendering", () => {
    const document = documentWith([shot("one", 3_000, true)]);
    document.segments[0]!.durationSeconds = 5;
    const plan = buildEditSequencePlan(document);
    expect(plan.segmentTimingReviews).toEqual([expect.objectContaining({
      segmentId: "segment-1",
      targetDurationMs: 5_000,
      actualDurationMs: 3_000,
      deltaMs: -2_000,
      status: "under",
    })]);
    expect(plan.compositionComplete).toBe(true);
  });

  it("does not report timing drift within the half-second tolerance", () => {
    const document = documentWith([shot("one", 3_000, true)]);
    document.segments[0]!.durationSeconds = 3.4;
    expect(buildEditSequencePlan(document).segmentTimingReviews).toEqual([]);
  });

  it("warns when generated speech outlasts visual coverage", () => {
    const item = shot("speech-longer", 3_000, true);
    const composition = item.composition!;
    const spoken = composition.audio.find((clip) => clip.kind === "voiceover")!;
    spoken.durationMs = 4_200;
    if (spoken.source.kind === "media") spoken.source.sourceEndMs = 4_200;
    composition.script[0]!.endMs = 4_200;
    composition.durationMs = 4_200;
    const plan = buildEditSequencePlan(documentWith([item]));
    expect(plan.warnings.join(" ")).toContain("3000–4200 ms 缺少画面覆盖");
  });

  it("identifies an uncovered gap between two visual clips under continuous speech", () => {
    const item = shot("visual-gap", 3_000, true);
    const composition = item.composition!;
    composition.visual[0]!.durationMs = 1_000;
    composition.visual.push({
      ...composition.visual[0]!,
      id: "visual-second",
      timelineStartMs: 1_500,
      durationMs: 1_500,
    });
    const spoken = composition.audio.find((clip) => clip.kind === "voiceover")!;
    spoken.durationMs = 3_000;
    if (spoken.source.kind === "media") spoken.source.sourceEndMs = 3_000;
    composition.script[0]!.endMs = 3_000;
    composition.durationMs = 3_000;
    const plan = buildEditSequencePlan(documentWith([item]));
    expect(plan.warnings.join(" ")).toContain("1000–1500 ms 缺少画面覆盖");
  });

  it("creates a structured fill proposal with narration context for an uncovered speech tail", () => {
    const item = shot("gap-proposal", 3_000, true);
    const composition = item.composition!;
    const spoken = composition.audio.find((clip) => clip.kind === "voiceover")!;
    spoken.durationMs = 4_200;
    if (spoken.source.kind === "media") spoken.source.sourceEndMs = 4_200;
    composition.script[0]!.startMs = 0;
    composition.script[0]!.endMs = 4_200;
    composition.durationMs = 4_200;
    const plan = buildEditSequencePlan(documentWith([item]));
    expect(plan.compositionComplete).toBe(false);
    expect(plan.visualCoverageGaps).toEqual([expect.objectContaining({
      shotId: "gap-proposal",
      speechClipId: spoken.id,
      startMs: 3_000,
      endMs: 4_200,
      durationMs: 1_200,
      narrationText: composition.script[0]!.text,
      searchIntent: expect.stringContaining(composition.script[0]!.text),
      sourceOptions: ["existing-library", "online-stock"],
      requiresHumanConfirmation: true,
    })]);
  });

  it("does not propose a fill when multiple adjacent Visual clips jointly cover speech", () => {
    const item = shot("joint-coverage", 3_000, true);
    const composition = item.composition!;
    const first = composition.visual[0]!;
    first.durationMs = 1_000;
    composition.visual.push({
      ...first,
      id: "visual-second",
      timelineStartMs: 1_000,
      durationMs: 2_000,
    });
    const plan = buildEditSequencePlan(documentWith([item]));
    expect(plan.visualCoverageGaps).toEqual([]);
  });

  it("identifies speech that starts before the first visual clip", () => {
    const item = shot("late-visual", 3_000, true);
    const composition = item.composition!;
    composition.visual[0]!.timelineStartMs = 500;
    const plan = buildEditSequencePlan(documentWith([item]));
    expect(plan.warnings.join(" ")).toContain("0–500 ms 缺少画面覆盖");
  });

  it("warns when an exact-match subtitle cue drifts from its script line", () => {
    const item = shot("subtitle-drift", 3_000, true);
    const composition = item.composition!;
    composition.script[0]!.startMs = 0;
    composition.script[0]!.endMs = 2_400;
    composition.subtitle[0]!.startMs = 0;
    composition.subtitle[0]!.endMs = 1_800;
    composition.subtitle[0]!.text = composition.script[0]!.text;
    const plan = buildEditSequencePlan(documentWith([item]));
    expect(plan.warnings.join(" ")).toContain("与对应 Script 语句");
  });

  it("does not mutate the source ScriptDocument", () => {
    const document = documentWith([shot("one", 3_000, true)]);
    const original = structuredClone(document);
    buildEditSequencePlan(document);
    expect(document).toEqual(original);
  });
});
