
import { describe, expect, it } from "vitest";
import type { ScriptDocument, ScriptShot } from "../script-studio/model";
import { createShotCompositionPlan } from "../script-studio/shot-composition";
import { compileRenderPlan } from "./renderPlan";

function resolvedShot(): ScriptShot {
  const composition = createShotCompositionPlan({
    shotId: "shot-1", script: "旁白", visualSearchIntent: "城市街道",
    audioDescription: "", subtitleText: "字幕", durationMs: 4000,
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
    expect(result.plan.subtitles[0]?.text).toBe("字幕");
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
});
