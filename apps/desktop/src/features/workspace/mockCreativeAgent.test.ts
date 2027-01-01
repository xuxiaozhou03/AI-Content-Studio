import { describe, expect, it } from "vitest";
import {
  createNarrativePlan,
  createScriptSegments,
  createThesisPlan,
  initialBrief,
  initialProjectDirection,
  type ScriptDocument,
} from "../script-studio/model";
import { createMockCreativeSuggestion } from "./mockCreativeAgent";

function createDocument(): ScriptDocument {
  const brief = {
    ...initialBrief,
    title: "为什么越忙，越难专注？",
    topic: "为什么越忙，越难专注？",
    viewpoint: "忙碌不等于有效产出。",
  };
  const thesis = createThesisPlan(brief);
  const beats = createNarrativePlan(brief, thesis);

  return {
    brief,
    thesis,
    beats,
    direction: initialProjectDirection,
    segments: createScriptSegments(beats, brief),
  };
}

describe("mock creative suggestion builder", () => {
  it("returns a thesis proposal without mutating the current document", () => {
    const current = createDocument();
    const previousThesis = current.thesis.mainThesis;
    const suggestion = createMockCreativeSuggestion(
      current,
      {
        label: "观点阶段",
        text: "",
        projectTitle: current.brief.title,
        stage: "thesis",
      },
      "完善核心命题",
    );

    expect(suggestion.source).toBe("mock");
    expect(suggestion.proposedDocument.thesis.mainThesis).toContain("越忙越难专注");
    expect(suggestion.proposedDocument.thesis.arguments).toHaveLength(3);
    expect(suggestion.changes[0]?.after).toContain("3 个待核验论点");
    expect(current.thesis.mainThesis).toBe(previousThesis);
  });

  it("changes only the selected Shot and keeps other Shots intact", () => {
    const current = createDocument();
    const secondShot = {
      ...current.segments[1]!.shots[0]!,
      script: "第二个 Shot 的原始脚本",
    };
    current.segments[1]!.shots[0] = secondShot;
    const suggestion = createMockCreativeSuggestion(
      current,
      {
        label: `主镜头 · ${current.segments[0]!.title}`,
        targetId: secondShot.id,
        text: "",
        projectTitle: current.brief.title,
        stage: "script",
      },
      "优化开场镜头",
    );

    expect(suggestion.changes).toHaveLength(5);
    expect(suggestion.proposedDocument.segments[0]!.shots[0]!.visual).not.toContain("消息提示");
    expect(suggestion.proposedDocument.segments[1]!.shots[0]!.visual).toContain("消息提示");
    expect(suggestion.proposedDocument.segments[1]!.shots[0]!.script).not.toBe(
      "第二个 Shot 的原始脚本",
    );
    expect(suggestion.proposedDocument.segments[1]!.shots[0]!.composition).toMatchObject({
      schemaVersion: 2,
      durationMs: 30_000,
      visual: [
        { source: { kind: "unresolved" }, timelineStartMs: 0 },
        { source: { kind: "unresolved" }, timelineStartMs: 16_500 },
      ],
      audio: [
        {
          kind: "voiceover",
          source: { kind: "pending-generation" },
          scriptLineIds: [expect.any(String)],
        },
        {
          kind: "voiceover",
          source: { kind: "pending-generation" },
          scriptLineIds: [expect.any(String)],
        },
        { kind: "sound-effect", source: { kind: "unresolved" }, scriptLineIds: [] },
        { kind: "music", source: { kind: "unresolved" }, scriptLineIds: [] },
      ],
      subtitle: [
        { text: "忙了一整天", kind: "emphasis" },
        { text: "重要的事却没推进？", kind: "dialogue" },
      ],
    });
    expect(suggestion.proposedDocument.segments[1]!.shots[0]!.composition?.visual).toHaveLength(2);
    expect(current.segments[1]!.shots[0]!.visual).not.toContain("消息提示");
  });

  it("upgrades legacy Shot fields to a structured composition without mutating the source", () => {
    const current = createDocument();
    const legacyShot = current.segments[0]!.shots[0]!;
    legacyShot.script = "保留旧脚本内容。";
    legacyShot.visual = "保留旧画面意图";
    delete legacyShot.composition;

    const suggestion = createMockCreativeSuggestion(
      current,
      {
        label: "观点阶段",
        text: "",
        projectTitle: current.brief.title,
        stage: "thesis",
      },
      "完善观点",
    );

    const upgradedShot = suggestion.proposedDocument.segments[0]!.shots[0]!;
    expect(upgradedShot.composition?.schemaVersion).toBe(2);
    expect(upgradedShot.composition?.script[0]?.text).toBe("保留旧脚本内容。");
    expect(upgradedShot.composition?.visual[0]?.source).toMatchObject({
      kind: "unresolved",
      searchIntent: "保留旧画面意图",
    });
    expect(current.segments[0]!.shots[0]!.composition).toBeUndefined();
  });


  it("deep-clones nested Shot composition before preparing a proposal", () => {
    const current = createDocument();
    const originalShot = current.segments[0]!.shots[0]!;
    const originalComposition = originalShot.composition!;
    const originalVisual = originalComposition.visual[0]!;

    const suggestion = createMockCreativeSuggestion(
      current,
      {
        label: "观点阶段",
        text: "",
        projectTitle: current.brief.title,
        stage: "thesis",
      },
      "完善观点",
    );
    const proposedShot = suggestion.proposedDocument.segments[0]!.shots[0]!;

    expect(proposedShot.composition).not.toBe(originalComposition);
    expect(proposedShot.composition?.visual[0]).not.toBe(originalVisual);
    expect(proposedShot.composition?.visual[0]?.crop).not.toBe(originalVisual.crop);
  });

  it("does not fall back to another Shot when an explicit target id is missing", () => {
    const current = createDocument();
    const suggestion = createMockCreativeSuggestion(
      current,
      {
        label: "主镜头",
        text: "",
        projectTitle: current.brief.title,
        stage: "script",
        targetId: "shot-that-no-longer-exists",
      },
      "修改已删除的镜头",
    );

    expect(suggestion.canApply).toBe(false);
    expect(suggestion.changes).toEqual([]);
    expect(suggestion.proposedDocument).toEqual(current);
  });

  it("creates narrative beats as a typed proposal", () => {
    const suggestion = createMockCreativeSuggestion(
      null,
      {
        label: "叙事设计",
        text: "",
        projectTitle: "为什么越忙，越难专注？",
        stage: "narrative",
      },
      "调整叙事节奏",
    );

    expect(suggestion.stage).toBe("narrative");
    expect(suggestion.proposedDocument.beats).toHaveLength(4);
    expect(suggestion.changes[0]?.after).toContain("Hook");
  });
});
