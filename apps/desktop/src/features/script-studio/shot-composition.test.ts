import { describe, expect, it } from "vitest";
import {
  createShotCompositionPlan,
  getShotCompositionIssues,
  migrateShotComposition,
  type ShotComposition,
} from "./shot-composition";
import { resolveShotComposition } from "./model";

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
    expect(composition.durationMs).toBe(6500);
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

  it("supports multiple timed Visual clips and independent Subtitle cues in one Shot", () => {
    const composition = createShotCompositionPlan({
      shotId: "shot-multi",
      script: "",
      visualSearchIntent: "人物被消息打断",
      visualClips: [
        { searchIntent: "人物停下手中动作的中近景", timelineStartMs: 0, durationMs: 1800 },
        { searchIntent: "手机消息提示亮起的特写", timelineStartMs: 1800, durationMs: 2200 },
      ],
      audioDescription: "",
      audioLayers: [],
      subtitleText: "",
      subtitleCues: [
        { text: "你有没有发现？", kind: "dialogue", startMs: 0, endMs: 1800 },
        { text: "注意力正在被打断", kind: "emphasis", startMs: 1800, endMs: 4000 },
      ],
      durationMs: 4000,
    });

    expect(composition.script).toHaveLength(0);
    expect(composition.visual).toHaveLength(2);
    expect(composition.audio).toEqual([]);
    expect(composition.subtitle).toHaveLength(2);
    expect(getShotCompositionIssues(composition)).toEqual(
      expect.arrayContaining(["画面素材待匹配：人物停下手中动作的中近景"]),
    );
  });

  it("resolves legacy Shot text fields into the structured four-dimension model", () => {
    const composition = resolveShotComposition(
      {
        id: "legacy-shot",
        title: "旧镜头",
        shotRequest: "人物在桌前",
        script: "一段旧旁白。",
        visual: "人物在桌前的中景",
        audio: "",
        subtitle: "留意力被打断",
        assetRequest: "人物在桌前的中景",
      },
      4_000,
    );

    expect(composition.schemaVersion).toBe(2);
    expect(composition.durationMs).toBe(4_000);
    expect(composition.script[0]?.text).toBe("一段旧旁白。");
    expect(composition.visual[0]?.source).toMatchObject({
      kind: "unresolved",
      searchIntent: "人物在桌前的中景",
    });
    expect(composition.audio).toHaveLength(1);
    expect(composition.audio[0]).toMatchObject({
      kind: "voiceover",
      scriptLineIds: [composition.script[0]?.id],
    });
    expect(composition.subtitle[0]?.text).toBe("留意力被打断");
  });

  it("links generated voice and dialogue clips to their Script lines", () => {
    const composition = createShotCompositionPlan({
      shotId: "shot-spoken",
      script: "",
      scriptLines: [
        {
          kind: "voiceover",
          text: "先听旁白。",
          startMs: 0,
          endMs: 1800,
        },
        {
          kind: "dialogue",
          text: "人物回应。",
          speaker: "人物",
          startMs: 1800,
          endMs: 4000,
        },
      ],
      visualSearchIntent: "人物对话",
      audioDescription: "",
      audioLayers: [],
      subtitleText: "",
      durationMs: 4000,
    });

    expect(composition.audio).toHaveLength(2);
    expect(composition.audio[0]).toMatchObject({
      kind: "voiceover",
      scriptLineIds: [composition.script[0]?.id],
      timelineStartMs: 0,
      durationMs: 1800,
    });
    expect(composition.audio[1]).toMatchObject({
      kind: "dialogue",
      scriptLineIds: [composition.script[1]?.id],
      timelineStartMs: 1800,
      durationMs: 2200,
    });
    expect(getShotCompositionIssues(composition)).toEqual(
      expect.arrayContaining(["配音尚未生成", "台词音频尚未录制或生成"]),
    );
  });


  it("flags voice and dialogue audio that drift from their Script time ranges", () => {
    const composition = createShotCompositionPlan({
      shotId: "shot-audio-drift",
      script: "",
      scriptLines: [
        { kind: "voiceover", text: "一段旁白", startMs: 1_000, endMs: 3_000 },
      ],
      visualSearchIntent: "人物近景",
      audioDescription: "",
      audioLayers: [],
      subtitleText: "",
      durationMs: 5_000,
    });
    composition.audio[0]!.timelineStartMs = 0;

    expect(getShotCompositionIssues(composition)).toContain("声音片段时间与 Script 不同步");
  });

  it("supports still-image Visual sources without video source timestamps", () => {
    const composition = createShotCompositionPlan({
      shotId: "shot-image",
      script: "",
      visualSearchIntent: "产品静物图",
      audioDescription: "",
      subtitleText: "",
      durationMs: 5_000,
    });
    composition.visual[0]!.source = {
      kind: "media",
      mediaId: "image-asset-1",
      mediaKind: "image",
    };

    expect(getShotCompositionIssues(composition)).toEqual([]);
  });

  it("migrates saved version-one compositions without losing any dimension", () => {
    const legacy = {
      schemaVersion: 1 as const,
      script: [
        {
          id: "line-legacy",
          kind: "voiceover" as const,
          text: "旧旁白",
          startMs: 0,
          endMs: 4000,
        },
      ],
      visual: [
        {
          id: "visual-legacy",
          source: {
            kind: "media" as const,
            mediaId: "legacy-video",
            sourceStartMs: 0,
            sourceEndMs: 3500,
          },
          timelineStartMs: 500,
          durationMs: 3500,
          playbackRate: 1,
          crop: { x: 0, y: 0, width: 1, height: 1 },
        },
      ],
      audio: [
        {
          id: "audio-legacy",
          kind: "voiceover" as const,
          source: {
            kind: "pending-generation" as const,
            instruction: "旧配音",
          },
          timelineStartMs: 0,
          durationMs: 4000,
          gainDb: 0,
          fadeInMs: 0,
          fadeOutMs: 0,
        },
      ],
      subtitle: [],
    };
    const migrated = migrateShotComposition(legacy, 3000);

    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.durationMs).toBe(4000);
    expect(migrated.visual[0]?.source).toMatchObject({
      kind: "media",
      mediaId: "legacy-video",
      mediaKind: "video",
    });
    expect(migrated.audio[0]?.scriptLineIds).toEqual(["line-legacy"]);
    expect(migrated.subtitle).toEqual([]);
  });

  it("rejects clips and subtitles that extend beyond the Shot duration", () => {
    const composition = createShotCompositionPlan({
      shotId: "shot-overflow",
      script: "",
      visualSearchIntent: "桌面特写",
      visualClips: [
        { searchIntent: "桌面特写", timelineStartMs: 3000, durationMs: 2500 },
      ],
      audioDescription: "",
      subtitleText: "",
      subtitleCues: [{ text: "超出时长", startMs: 4500, endMs: 5200 }],
      durationMs: 5000,
    });

    expect(getShotCompositionIssues(composition)).toEqual(
      expect.arrayContaining(["画面片段时间或播放速度无效", "字幕时间范围无效"]),
    );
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
