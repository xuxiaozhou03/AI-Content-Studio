import { describe, expect, it } from "vitest";
import {
  createShotCompositionPlan,
  getShotCompositionIssues,
  migrateShotComposition,
  type ShotComposition,
  type LegacyShotCompositionV1,
} from "./shot-composition";


  it("migrates a saved v1 composition into the current v2 contract", () => {
    const legacy: LegacyShotCompositionV1 = {
      schemaVersion: 1,
      script: [],
      visual: [{
        id: "visual-legacy",
        source: { kind: "media", mediaId: "video-legacy", sourceStartMs: 0, sourceEndMs: 3000 },
        timelineStartMs: 0,
        durationMs: 3000,
        playbackRate: 1,
        crop: { x: 0, y: 0, width: 1, height: 1 },
      }],
      audio: [],
      subtitle: [],
    };
    const migrated = migrateShotComposition(legacy, 2500);
    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.durationMs).toBe(3000);
    expect(migrated.visual[0]?.source).toMatchObject({ kind: "media", mediaKind: "video" });
  });

describe("Shot composition", () => {
  it("creates timed visual, voiceover, sound and subtitle instructions without inventing media", () => {
    const composition = createShotCompositionPlan({
      shotId: "shot-hook",
      script: "旁白内容",
      visualSearchIntent: "人物在桌前被消息打断",
      audioDescription: "键盘声与消息提示音",
      subtitleText: "重要的事却没推进？",
      durationMs: 6500,
    });

    expect(composition.schemaVersion).toBe(2);
    expect(composition.script[0]).toMatchObject({
      kind: "voiceover",
      text: "旁白内容",
    });
    expect(composition.visual[0]).toMatchObject({
      durationMs: 6500,
      source: {
        kind: "unresolved",
        searchIntent: "人物在桌前被消息打断",
      },
    });
    expect(composition.audio).toHaveLength(2);
    expect(composition.subtitle[0]).toMatchObject({
      text: "重要的事却没推进？",
      startMs: 0,
      endMs: 6500,
    });
    expect(getShotCompositionIssues(composition)).toEqual(expect.arrayContaining(["配音尚未生成"]));
  });

  it("allows an intentionally empty Audio and Subtitle dimension", () => {
    const composition = createShotCompositionPlan({
      shotId: "shot-silent",
      script: "",
      visualSearchIntent: "一段安静的城市远景",
      audioDescription: "",
      subtitleText: "",
      durationMs: 4000,
    });

    expect(composition.audio).toEqual([]);
    expect(composition.subtitle).toEqual([]);
    expect(getShotCompositionIssues(composition)).toHaveLength(1);
  });

  it("rejects invalid timing and crop geometry", () => {
    const composition = createShotCompositionPlan({
      shotId: "shot-invalid",
      script: "旁白",
      visualSearchIntent: "近景",
      audioDescription: "",
      subtitleText: "字幕",
      durationMs: 3000,
    });
    composition.visual[0]!.crop = { x: 0.8, y: 0, width: 0.4, height: 1 };
    composition.subtitle[0]!.endMs = 0;

    expect(getShotCompositionIssues(composition)).toEqual(
      expect.arrayContaining(["画面裁切范围无效", "字幕时间范围无效"]),
    );
  });

  it("rejects audio gain outside the supported mixing range", () => {
    const composition = createShotCompositionPlan({
      shotId: "shot-gain",
      script: "",
      visualSearchIntent: "城市街景",
      audioDescription: "背景音乐",
      subtitleText: "",
      durationMs: 4000,
    });
    composition.audio[0]!.source = {
      kind: "media", mediaId: "music-1", sourceStartMs: 0, sourceEndMs: 4000,
    };
    composition.audio[0]!.gainDb = 13;

    expect(getShotCompositionIssues(composition)).toContain("声音片段时间或音量参数无效");
  });

  it("reports no blocking issues when all visual and audio sources are resolved", () => {
    const composition: ShotComposition = {
      schemaVersion: 2,
      durationMs: 5000,
      script: [],
      visual: [
        {
          id: "visual-1",
          source: {
            kind: "media",
            mediaId: "media-1",
            sourceStartMs: 1000,
            sourceEndMs: 6000,
          },
          timelineStartMs: 0,
          durationMs: 5000,
          playbackRate: 1,
          crop: { x: 0, y: 0, width: 1, height: 1 },
        },
      ],
      audio: [
        {
          id: "audio-1",
          kind: "ambience",
          source: {
            kind: "media",
            mediaId: "media-2",
            sourceStartMs: 0,
            sourceEndMs: 5000,
          },
          timelineStartMs: 0,
          durationMs: 5000,
          gainDb: -8,
          fadeInMs: 200,
          fadeOutMs: 200,
        },
      ],
      subtitle: [],
    };

    expect(getShotCompositionIssues(composition)).toEqual([]);
  });
});
