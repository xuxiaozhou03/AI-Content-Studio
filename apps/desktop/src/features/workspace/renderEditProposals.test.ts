import { describe, expect, it } from "vitest";
import { resolveShotComposition } from "../script-studio/model";
import type { ScriptDocument } from "../script-studio/model";
import { applyReviewEditProposal, parseReviewEditProposal } from "./renderEditProposals";

const document: ScriptDocument = {
  brief: { title: "测试", topic: "测试", viewpoint: "观点", audience: "观众", platform: "短视频", durationSeconds: 10 },
  thesis: { mainThesis: "观点", arguments: [] },
  beats: [],
  direction: { visualStyle: "", narrativeStructure: "", soundStyle: "", productionRules: "" },
  segments: [{
    id: "segment-1", beatId: "beat-1", title: "开场", narration: "旧旁白",
    durationSeconds: 5, shotRequest: "人物行动",
    shots: [{
      id: "shot-1", title: "开场镜头", shotRequest: "人物行动",
      script: "旧旁白", visual: "街道", audio: "", subtitle: "旧字幕", assetRequest: "街道",
      composition: {
        schemaVersion: 2, durationMs: 5_000,
        script: [{ id: "line-1", kind: "voiceover", text: "旧旁白", startMs: 0, endMs: 5_000 }],
        visual: [{
          id: "visual-1", source: { kind: "media", mediaId: "media-1", sourceStartMs: 0, sourceEndMs: 5_000 },
          timelineStartMs: 0, durationMs: 5_000, playbackRate: 1,
          crop: { x: 0, y: 0, width: 1, height: 1 },
        }],
        audio: [{
          id: "audio-1", kind: "voiceover",
          source: { kind: "pending-generation", instruction: "根据旁白生成配音" },
          scriptLineIds: ["line-1"], timelineStartMs: 0, durationMs: 5_000,
          gainDb: 0, fadeInMs: 0, fadeOutMs: 0,
        }],
        subtitle: [{ id: "cue-1", text: "旧字幕", kind: "dialogue", startMs: 0, endMs: 5_000, style: { emphasis: false } }],
      },
    }],
  }],
};

describe("creator-confirmed render review edits", () => {
  it("parses a proposal only when its expected-before matches the targeted script line", () => {
    const proposal = parseReviewEditProposal(JSON.stringify({
      field: "script", itemId: "line-1", expectedBefore: "旧旁白",
      proposedAfter: "更准确的旁白", rationale: "修正漏读内容",
    }), "finding-1", "shot-1", document.segments[0]!.shots[0]!, 5_000);
    expect(proposal).toMatchObject({
      field: "script", itemId: "line-1", expectedBefore: "旧旁白",
      proposedAfter: "更准确的旁白",
    });
  });

  it("rejects unknown targets and malformed model output", () => {
    const shot = document.segments[0]!.shots[0]!;
    expect(parseReviewEditProposal(JSON.stringify({
      field: "script", itemId: "missing", expectedBefore: "旧旁白",
      proposedAfter: "新旁白", rationale: "原因",
    }), "finding-1", "shot-1", shot, 5_000)).toBeNull();
    expect(parseReviewEditProposal("模型建议改一下", "finding-1", "shot-1", shot, 5_000)).toBeNull();
  });

  it("applies a script proposal to both the structured line and legacy projection", () => {
    const shot = document.segments[0]!.shots[0]!;
    const proposal = parseReviewEditProposal(JSON.stringify({
      field: "script", itemId: "line-1", expectedBefore: "旧旁白",
      proposedAfter: "修正后的旁白", rationale: "与成片表达保持一致",
    }), "finding-script", "shot-1", shot, 5_000)!;
    const updated = applyReviewEditProposal(document, proposal)!;
    const updatedShot = updated.segments[0]!.shots[0]!;
    expect(updatedShot.script).toBe("修正后的旁白");
    expect(updatedShot.composition?.script[0]?.text).toBe("修正后的旁白");
    expect(updated.segments[0]?.narration).toBe("修正后的旁白");
    expect(updatedShot.composition?.audio[0]?.scriptLineIds).toEqual(["line-1"]);
  });

  it("applies a subtitle proposal without changing visual or audio clips", () => {
    const shot = document.segments[0]!.shots[0]!;
    const proposal = parseReviewEditProposal(JSON.stringify({
      field: "subtitle", itemId: "cue-1", expectedBefore: "旧字幕",
      proposedAfter: "修正后的字幕", rationale: "与实际旁白保持一致",
    }), "finding-2", "shot-1", shot, 5_000)!;
    const updated = applyReviewEditProposal(document, proposal)!;
    const updatedShot = updated.segments[0]!.shots[0]!;
    expect(updatedShot.subtitle).toBe("修正后的字幕");
    expect(updatedShot.composition?.subtitle[0]?.text).toBe("修正后的字幕");
    expect(updatedShot.composition?.visual).toEqual(shot.composition?.visual);
    expect(updatedShot.composition?.audio).toEqual(shot.composition?.audio);
  });

  it("supports legacy subtitle text only when no structured subtitle cues exist", () => {
    const shot = {
      ...document.segments[0]!.shots[0]!,
      subtitle: "旧版字幕",
      composition: { ...document.segments[0]!.shots[0]!.composition!, subtitle: [] },
    };
    const proposal = parseReviewEditProposal(JSON.stringify({
      field: "subtitle", itemId: "legacy", expectedBefore: "旧版字幕",
      proposedAfter: "更新后的字幕", rationale: "修正识别差异",
    }), "finding-legacy", "shot-1", shot, 5_000)!;
    const updated = applyReviewEditProposal({
      ...document,
      segments: [{ ...document.segments[0]!, shots: [shot] }],
    }, proposal)!;
    expect(updated.segments[0]?.shots[0]?.subtitle).toBe("更新后的字幕");
    expect(updated.segments[0]?.shots[0]?.composition?.subtitle).toEqual([]);
  });

  it("proposes an existing video source replacement without changing clip geometry", () => {
    const shot = document.segments[0]!.shots[0]!;
    const source = resolveShotComposition(shot, 5_000).visual[0]!.source;
    const assets = [{ id: "media-2", name: "城市夜景.mp4", durationMs: 12_000 }];
    const proposal = parseReviewEditProposal(JSON.stringify({
      field: "visual-source",
      itemId: "visual-1",
      expectedBefore: JSON.stringify(source),
      proposedAfter: "城市夜景.mp4（00:00–00:05）",
      rationale: "更贴合该镜头的夜间城市叙事",
      sourceMediaId: "media-2",
      sourceStartMs: 0,
      sourceEndMs: 5_000,
    }), "finding-visual", "shot-1", shot, 5_000, assets)!;
    const updated = applyReviewEditProposal(document, proposal, assets)!;
    const updatedShot = updated.segments[0]!.shots[0]!;
    expect(updatedShot.composition!.visual[0]!.source).toMatchObject({
      kind: "media", mediaId: "media-2", sourceStartMs: 0, sourceEndMs: 5_000,
    });
    expect(updatedShot.composition!.visual[0]!.timelineStartMs).toBe(0);
    expect(updatedShot.composition!.visual[0]!.durationMs).toBe(5_000);
    expect(updatedShot.composition!.visual[0]!.crop).toEqual(shot.composition!.visual[0]!.crop);
    expect(updatedShot.visual).toBe(shot.visual);
    expect(updatedShot.assetRequest).toBe(shot.assetRequest);
    expect(updatedShot.composition!.audio).toEqual(shot.composition!.audio);
  });

  it("rejects a visual proposal if the original clip source changed before confirmation", () => {
    const shot = document.segments[0]!.shots[0]!;
    const source = shot.composition!.visual[0]!.source;
    const assets = [{ id: "media-2", name: "城市夜景.mp4", durationMs: 12_000 }];
    const proposal = parseReviewEditProposal(JSON.stringify({
      field: "visual-source", itemId: "visual-1", expectedBefore: JSON.stringify(source),
      proposedAfter: "城市夜景.mp4", rationale: "更符合镜头意图",
      sourceMediaId: "media-2", sourceStartMs: 0, sourceEndMs: 5_000,
    }), "finding-visual-stale", "shot-1", shot, 5_000, assets)!;
    const changed: ScriptDocument = {
      ...document,
      segments: document.segments.map((segment) => ({
        ...segment,
        shots: segment.shots.map((item) => item.id === "shot-1"
          ? { ...item, composition: { ...item.composition!, visual: item.composition!.visual.map((clip) => ({ ...clip, source: { kind: "media" as const, mediaId: "media-3", mediaKind: "video" as const, sourceStartMs: 0, sourceEndMs: 5_000 } })) } }
          : item),
      })),
    };
    expect(applyReviewEditProposal(changed, proposal, assets)).toBeNull();
  });

  it("rejects visual replacement when the asset is unavailable, too short, or the shot is locked", () => {
    const shot = document.segments[0]!.shots[0]!;
    const source = shot.composition!.visual[0]!.source;
    const raw = JSON.stringify({
      field: "visual-source", itemId: "visual-1", expectedBefore: JSON.stringify(source),
      proposedAfter: "新素材", rationale: "理由", sourceMediaId: "media-2",
      sourceStartMs: 0, sourceEndMs: 5_000,
    });
    const validAsset = [{ id: "media-2", name: "新素材.mp4", durationMs: 5_000 }];
    expect(parseReviewEditProposal(raw, "finding-visual", "shot-1", shot, 5_000, [])).toBeNull();
    expect(parseReviewEditProposal(raw, "finding-visual", "shot-1", shot, 5_000, [
      { id: "media-2", name: "新素材.mp4", durationMs: 4_000 },
    ])).toBeNull();
    expect(parseReviewEditProposal(raw, "finding-visual", "shot-1", { ...shot, selectionLocked: true }, 5_000, validAsset)).toBeNull();
  });

  it("rejects script changes that would leave confirmed voiceover media out of sync", () => {
    const shot = document.segments[0]!.shots[0]!;
    const withRecordedVoice = {
      ...shot,
      composition: {
        ...shot.composition!,
        audio: shot.composition!.audio.map((clip) => ({
          ...clip,
          source: { kind: "media" as const, mediaId: "voice-1", sourceStartMs: 0, sourceEndMs: 5_000 },
        })),
      },
    };
    expect(parseReviewEditProposal(JSON.stringify({
      field: "script", itemId: "line-1", expectedBefore: "旧旁白",
      proposedAfter: "新旁白", rationale: "修正漏读",
    }), "finding-voice", "shot-1", withRecordedVoice, 5_000)).toBeNull();
  });

  it("refuses stale proposals after the creator has changed the same line", () => {
    const shot = document.segments[0]!.shots[0]!;
    const proposal = parseReviewEditProposal(JSON.stringify({
      field: "script", itemId: "line-1", expectedBefore: "旧旁白",
      proposedAfter: "Agent 修改", rationale: "修正识别差异",
    }), "finding-3", "shot-1", shot, 5_000)!;
    const changed: ScriptDocument = {
      ...document,
      segments: document.segments.map((segment) => ({
        ...segment,
        shots: segment.shots.map((item) => item.id === "shot-1"
          ? { ...item, composition: { ...item.composition!, script: item.composition!.script.map((line) => ({ ...line, text: "创作者新版本" })) } }
          : item),
      })),
    };
    expect(applyReviewEditProposal(changed, proposal)).toBeNull();
  });

  it("proposes a bounded music mix change without changing its source or timeline", () => {
    const shot = document.segments[0]!.shots[0]!;
    const music = {
      id: "music-1", kind: "music" as const,
      source: { kind: "media" as const, mediaId: "music-media", sourceStartMs: 1_000, sourceEndMs: 5_000 },
      scriptLineIds: [], timelineStartMs: 500, durationMs: 4_000,
      gainDb: -18, fadeInMs: 500, fadeOutMs: 700,
    };
    const withMusic = {
      ...shot,
      composition: { ...shot.composition!, audio: [...shot.composition!.audio, music] },
    };
    const before = JSON.stringify({ gainDb: -18, fadeInMs: 500, fadeOutMs: 700 });
    const proposal = parseReviewEditProposal(JSON.stringify({
      field: "audio-mix", itemId: "music-1", expectedBefore: before,
      proposedAfter: "背景音乐降低并延长淡入", rationale: "为旁白留出空间",
      audioGainDb: -24, audioFadeInMs: 900, audioFadeOutMs: 700,
    }), "finding-audio", "shot-1", withMusic, 5_000)!;
    expect(proposal).toMatchObject({ field: "audio-mix", audioGainDb: -24, audioFadeInMs: 900, audioFadeOutMs: 700 });
    const updated = applyReviewEditProposal({
      ...document,
      segments: [{ ...document.segments[0]!, shots: [withMusic] }],
    }, proposal)!;
    const updatedShot = updated.segments[0]!.shots[0]!;
    expect(updatedShot.composition!.audio[1]).toMatchObject({
      source: music.source, timelineStartMs: 500, durationMs: 4_000,
      gainDb: -24, fadeInMs: 900, fadeOutMs: 700,
    });
    expect(updatedShot.composition!.audio[0]).toEqual(withMusic.composition!.audio[0]);
    expect(updatedShot.composition!.visual).toEqual(withMusic.composition!.visual);
  });

  it("rejects voice tracks, out-of-range mix values, and stale audio settings", () => {
    const shot = document.segments[0]!.shots[0]!;
    const music = {
      id: "music-1", kind: "music" as const,
      source: { kind: "unresolved" as const, searchIntent: "背景音乐" },
      timelineStartMs: 0, durationMs: 5_000, gainDb: -18, fadeInMs: 0, fadeOutMs: 0,
    };
    const withMusic = { ...shot, composition: { ...shot.composition!, audio: [...shot.composition!.audio, music] } };
    const makeRaw = (itemId: string, gain: number) => JSON.stringify({
      field: "audio-mix", itemId,
      expectedBefore: JSON.stringify({ gainDb: -18, fadeInMs: 0, fadeOutMs: 0 }),
      proposedAfter: "调整混音", rationale: "原因",
      audioGainDb: gain, audioFadeInMs: 0, audioFadeOutMs: 0,
    });
    expect(parseReviewEditProposal(makeRaw("music-1", 13), "f", "shot-1", withMusic, 5_000)).toBeNull();
    expect(parseReviewEditProposal(makeRaw("audio-1", -20), "f", "shot-1", withMusic, 5_000)).toBeNull();
    const proposal = parseReviewEditProposal(makeRaw("music-1", -24), "f", "shot-1", withMusic, 5_000)!;
    const changed = {
      ...document,
      segments: [{ ...document.segments[0]!, shots: [{
        ...withMusic,
        composition: { ...withMusic.composition!, audio: withMusic.composition!.audio.map((clip) =>
          clip.id === "music-1" ? { ...clip, gainDb: -12 } : clip,
        ) },
      }] }],
    };
    expect(applyReviewEditProposal(changed, proposal)).toBeNull();
  });

});