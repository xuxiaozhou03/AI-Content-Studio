
import { describe, expect, it } from "vitest";
import type { ScriptDocument, ScriptShot } from "../script-studio/model";
import { createShotCompositionPlan } from "../script-studio/shot-composition";
import { compileRenderPlan } from "./renderPlan";

function resolvedShot(): ScriptShot {
  const composition = createShotCompositionPlan({
    shotId: "shot-1", script: "旁白", visualSearchIntent: "城市街道",
    audioDescription: "", subtitleText: "", durationMs: 4000,
  });
  composition.visual[0]!.source = {
    kind: "media", mediaId: "video-1", mediaKind: "video",
    sourceStartMs: 1000, sourceEndMs: 5000,
  };
  composition.audio[0]!.source = {
    kind: "media", mediaId: "voice-1", sourceStartMs: 0, sourceEndMs: 4000,
  };
  return {
    id: "shot-1", title: "主镜头", shotRequest: "", script: "旁白",
    visual: "", audio: "", subtitle: "", assetRequest: "", composition,
  };
}
function documentWith(shot: ScriptShot): ScriptDocument {
  return {
    brief: { title: "测试", topic: "测试", viewpoint: "观点", audience: "观众", platform: "短视频", durationSeconds: 4 },
    thesis: { mainThesis: "观点", arguments: [] }, beats: [],
    direction: { visualStyle: "真实", narrativeStructure: "递进", soundStyle: "自然", productionRules: "保留来源" },
    segments: [{
      id: "segment-1", beatId: "beat-1", title: "段落", narration: "",
      durationSeconds: 4, shotRequest: "", shots: [shot],
    }],
  };
}

describe("Composition to engine-neutral render plan", () => {
  it("compiles resolved four-track composition with absolute time and media references", () => {
    const result = compileRenderPlan(documentWith(resolvedShot()));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.plan.compositionSchemaVersion).toBe(2);
    expect(result.plan.mediaIds).toEqual(["video-1", "voice-1"]);
    expect(result.plan.video[0]).toMatchObject({
      mediaId: "video-1", sourceStartMs: 1000, sourceEndMs: 5000,
      durationMs: 4000, playbackRate: 1,
    });
    expect(result.plan.audio[0]).toMatchObject({
      mediaId: "voice-1", kind: "voiceover", durationMs: 4000,
    });
    expect(result.plan.subtitles).toEqual([]);
  });
  it("blocks unresolved sources instead of emitting a partial plan", () => {
    const shot = resolvedShot();
    shot.composition!.visual[0]!.source = { kind: "unresolved", searchIntent: "待找素材" };
    const result = compileRenderPlan(documentWith(shot));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.join(" ")).toContain("Visual 待匹配");
    expect(result.issues.join(" ")).toContain("尚未绑定真实素材");
  });
  it("rejects source spans that disagree with playback-rate timing", () => {
    const shot = resolvedShot();
    if (shot.composition!.visual[0]!.source.kind === "media") {
      shot.composition!.visual[0]!.source.sourceEndMs = 4500;
    }
    const result = compileRenderPlan(documentWith(shot));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.join(" ")).toContain("源时长与时间线时长/播放速度不一致");
  });

  it("compiles audio crossfade as a real pre-lapped overlap across adjacent Shots", () => {
    const first = resolvedShot();
    first.id = "shot-1";
    first.composition!.audio[0]!.kind = "music";
    first.composition!.audio[0]!.scriptLineIds = [];
    first.composition!.audio[0]!.source = {
      kind: "media", mediaId: "music-1", sourceStartMs: 0, sourceEndMs: 4000,
    };
    const second = resolvedShot();
    second.id = "shot-2";
    second.composition!.audio[0]!.kind = "music";
    second.composition!.audio[0]!.scriptLineIds = [];
    second.composition!.audio[0]!.source = {
      kind: "media", mediaId: "music-2", sourceStartMs: 1000, sourceEndMs: 5000,
    };
    const document = documentWith(first);
    document.segments[0]!.shots.push(second);
    document.segments[0]!.durationSeconds = 8;
    document.transitions = [{
      id: "audio-crossfade",
      fromShotId: "shot-1",
      toShotId: "shot-2",
      visualType: "cut",
      durationSeconds: 0.5,
      audioType: "crossfade",
      note: "旁白柔和衔接",
    }];
    const result = compileRenderPlan(document);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.plan.audio[0]).toMatchObject({ timelineStartMs: 0, durationMs: 4000, fadeOutMs: 500 });
    expect(result.plan.audio[1]).toMatchObject({
      timelineStartMs: 3500, sourceStartMs: 500, sourceEndMs: 5000,
      durationMs: 4500, fadeInMs: 500,
    });
    expect(result.plan.transitions[0]).toMatchObject({ durationMs: 500, audioType: "crossfade" });
  });

  it("keeps voiceover and dialogue timing intact while crossfading music", () => {
    const first = resolvedShot();
    first.id = "shot-1";
    const second = resolvedShot();
    second.id = "shot-2";
    first.composition!.audio.push({
      id: "music-out", kind: "music",
      source: { kind: "media", mediaId: "music-1", sourceStartMs: 0, sourceEndMs: 4000 },
      scriptLineIds: [], timelineStartMs: 0, durationMs: 4000,
      gainDb: -20, fadeInMs: 0, fadeOutMs: 0,
    });
    second.composition!.audio.push({
      id: "music-in", kind: "music",
      source: { kind: "media", mediaId: "music-2", sourceStartMs: 1000, sourceEndMs: 5000 },
      scriptLineIds: [], timelineStartMs: 0, durationMs: 4000,
      gainDb: -20, fadeInMs: 0, fadeOutMs: 0,
    });
    const document = documentWith(first);
    document.segments[0]!.shots.push(second);
    document.segments[0]!.durationSeconds = 8;
    document.transitions = [{
      id: "audio-crossfade", fromShotId: "shot-1", toShotId: "shot-2",
      visualType: "cut", durationSeconds: 0.5, audioType: "crossfade",
      note: "音乐柔和衔接",
    }];
    const result = compileRenderPlan(document);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const spoken = result.plan.audio.filter((clip) => clip.kind === "voiceover");
    expect(spoken).toHaveLength(2);
    expect(spoken[0]).toMatchObject({ timelineStartMs: 0, durationMs: 4000, fadeOutMs: 0 });
    expect(spoken[1]).toMatchObject({ timelineStartMs: 4000, sourceStartMs: 0, durationMs: 4000, fadeInMs: 0 });
    const music = result.plan.audio.filter((clip) => clip.kind === "music");
    expect(music[0]).toMatchObject({ timelineStartMs: 0, durationMs: 4000, fadeOutMs: 500 });
    expect(music[1]).toMatchObject({ timelineStartMs: 3500, sourceStartMs: 500, durationMs: 4500, fadeInMs: 500 });
  });

  it("rejects crossfade when the incoming source has no pre-roll audio", () => {
    const first = resolvedShot();
    first.id = "shot-1";
    const second = resolvedShot();
    second.id = "shot-2";
    first.composition!.audio[0]!.kind = "music";
    first.composition!.audio[0]!.scriptLineIds = [];
    second.composition!.audio[0]!.kind = "music";
    second.composition!.audio[0]!.scriptLineIds = [];
    second.composition!.audio[0]!.source = {
      kind: "media", mediaId: "music-2", sourceStartMs: 0, sourceEndMs: 4000,
    };
    const document = documentWith(first);
    document.segments[0]!.shots.push(second);
    document.segments[0]!.durationSeconds = 8;
    document.transitions = [{
      id: "audio-crossfade",
      fromShotId: "shot-1",
      toShotId: "shot-2",
      visualType: "cut",
      durationSeconds: 0.5,
      audioType: "crossfade",
      note: "旁白柔和衔接",
    }];
    const result = compileRenderPlan(document);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.join(" ")).toContain("没有足够的前置源音频");
  });

  it("compiles subtitle cues with absolute timeline timestamps", () => {
    const shot = resolvedShot();
    shot.composition!.subtitle.push({
      id: "subtitle-extra", text: "字幕需要保留", kind: "dialogue",
      startMs: 500, endMs: 1500, style: { emphasis: false },
    });
    const result = compileRenderPlan(documentWith(shot));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.plan.subtitles).toEqual([{
      id: "subtitle-extra", shotId: "shot-1", text: "字幕需要保留",
      kind: "dialogue", startMs: 500, endMs: 1500, emphasis: false,
    }]);
  });

  it("rejects subtitle cues that extend beyond the final video duration", () => {
    const shot = resolvedShot();
    shot.composition!.subtitle.push({
      id: "subtitle-overrun", text: "超出成片", kind: "narration",
      startMs: 3500, endMs: 4500, style: { emphasis: false },
    });
    const result = compileRenderPlan(documentWith(shot));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.join(" ")).toContain("时间范围超出成片时间线");
  });

  it("rejects audio gain outside the supported mixing range", () => {
    for (const gainDb of [-61, 13]) {
      const shot = resolvedShot();
      shot.composition!.audio[0]!.gainDb = gainDb;
      const result = compileRenderPlan(documentWith(shot));
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.issues.join(" ")).toContain("混音参数无效");
    }
  });

  it("blocks visual timeline gaps instead of silently inserting black frames", () => {
    const shot = resolvedShot();
    shot.composition!.visual[0]!.timelineStartMs = 500;
    const result = compileRenderPlan(documentWith(shot));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.join(" ")).toContain("存在空隙或重叠");
  });
});
