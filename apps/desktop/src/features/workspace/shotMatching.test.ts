import { describe, expect, it } from "vitest";
import type { MediaAssetSummary } from "../../services/mediaLibrary";
import type { ScriptDocument } from "../script-studio/model";
import { applyShotMatchCandidate, buildShotMatchRequests, matchShotRequestsToMedia, recordShotMatchRejection, setShotSelectionLocked } from "./shotMatching";

const document: ScriptDocument = {
  brief: {
    title: "城市观察",
    topic: "城市生活",
    viewpoint: "具体的人物行动比抽象空镜更能说明问题",
    audience: "普通观众",
    platform: "短视频",
    durationSeconds: 30,
  },
  thesis: { mainThesis: "人物行动", arguments: [] },
  beats: [{
    id: "beat-hook",
    title: "Hook：开场问题",
    purpose: "用街道上行人的具体处境建立好奇和共鸣",
    emotion: "好奇 / 共鸣",
    durationSeconds: 10,
    shotRequest: "寻找行人穿过街道的真实行为镜头",
  }],
  direction: {
    visualStyle: "真实自然光",
    narrativeStructure: "先建立问题",
    soundStyle: "环境声",
    productionRules: "保留来源",
  },
  segments: [{
    id: "segment-1",
    beatId: "beat-hook",
    title: "开场",
    narration: "每天都有行人穿过街道。",
    durationSeconds: 10,
    shotRequest: "行人穿过街道",
    shots: [{
      id: "shot-1",
      title: "街道行人",
      shotRequest: "行人穿过街道",
      script: "每天都有行人穿过街道。",
      visual: "街道上的行人正在行走",
      audio: "",
      subtitle: "",
      assetRequest: "行人穿过街道",
      composition: {
        schemaVersion: 1,
        script: [],
        visual: [{
          id: "visual-1",
          source: { kind: "unresolved", searchIntent: "行人穿过街道" },
          timelineStartMs: 0,
          durationMs: 5000,
          playbackRate: 1,
          crop: { x: 0, y: 0, width: 1, height: 1 },
        }],
        audio: [],
        subtitle: [],
      },
    }],
  }],
};

function asset(overrides: Partial<MediaAssetSummary> = {}): MediaAssetSummary {
  return {
    id: "media-1",
    projectId: "project-1",
    name: "street.mov",
    kind: "video",
    extension: "mov",
    sizeBytes: 1000,
    importedAtMs: 1_800_000_000_000,
    availability: "available",
    probe: {
      durationMs: 12_000,
      width: 1920,
      height: 1080,
      frameRate: 30,
      videoCodec: "h264",
      audioCodec: null,
      sampleRate: null,
      channels: null,
      hasVideo: true,
      hasAudio: true,
      formatName: "mov",
      probedAtMs: 1_800_000_000_000,
    },
    shotUnderstanding: {
      provider: "openai",
      model: "vision-model",
      promptVersion: "shot-understanding-v1",
      frameTimestampsMs: [1000, 3000],
      analyzedAtMs: 1_800_000_000_000,
      analysis: {
        shotSummary: "一名行人在城市街道上穿过马路。",
        subjects: ["行人", "城市街道"],
        actions: ["穿过马路", "行走"],
        visualDetails: ["斑马线", "自然光"],
        narrativeRoles: ["opening", "atmosphere"],
        confidence: 0.82,
        evidence: ["画面中可见行人和斑马线。"],
      },
    },
    ...overrides,
  };
}

describe("script-to-media shot retrieval", () => {
  it("derives a request from the Shot visual intent and its NarrativeBeat", () => {
    const request = buildShotMatchRequests(document)[0]!;
    expect(request.shotId).toBe("shot-1");
    expect(request.beatId).toBe("beat-hook");
    expect(request.intent).toContain("行人穿过街道");
    expect(request.desiredDurationMs).toBe(5000);
  });

  it("retrieves independent Shot records with bounded source ranges", () => {
    const media = asset({
      shotUnderstanding: null,
      shots: [{
        shotId: "shot-4000-8000",
        startMs: 4_000,
        endMs: 8_000,
        boundarySource: "scene-detection",
        provider: "openai",
        model: "vision-model",
        promptVersion: "shot-understanding-v3",
        frameTimestampsMs: [5_000, 7_000],
        analyzedAtMs: 1_800_000_000_000,
        analysis: {
          shotSummary: "一名行人在斑马线上穿过街道。",
          subjects: ["行人", "斑马线"],
          actions: ["穿过街道"],
          visualDetails: ["城市街道"],
          narrativeRoles: ["opening"],
          confidence: 0.9,
          evidence: ["采样帧中可见行人穿越斑马线。"],
        },
      }],
    });
    const request = buildShotMatchRequests(document)[0]!;
    const candidate = matchShotRequestsToMedia([request], [media])[0]!.candidates[0]!;
    expect(candidate.shotId).toBe("shot-4000-8000");
    expect(candidate.sourceStartMs).toBe(4_000);
    expect(candidate.sourceEndMs).toBe(8_000);
    expect(candidate.durationFitScore).toBe(80);
    expect(candidate.editorialAssessment.readinessScore).toBeGreaterThan(0);
    expect(candidate.editorialAssessment.actionEvidence).toBeGreaterThan(0);
    expect(candidate.editorialAssessment.visualSpecificity).toBeGreaterThan(0);
    expect(candidate.editorialAssessment.reasons.join("；")).toContain("尚未人工确认");

    const applied = applyShotMatchCandidate(document, request.shotId, candidate)!;
    const visual = applied.segments[0]!.shots[0]!.composition!.visual[0]!;
    expect(visual.source).toMatchObject({
      kind: "media",
      mediaId: media.id,
      sourceStartMs: 4_000,
      sourceEndMs: 8_000,
    });
  });

  it("surfaces human-confirmed action segments as independently applicable candidates", () => {
    const media = asset({
      shotUnderstanding: null,
      shots: [{
        shotId: "shot-4000-8000",
        startMs: 4_000,
        endMs: 8_000,
        boundarySource: "scene-detection",
        provider: "openai",
        model: "vision-model",
        promptVersion: "shot-understanding-v4",
        frameTimestampsMs: [5_000, 7_000],
        analyzedAtMs: 1_800_000_000_000,
        analysis: {
          shotSummary: "一名行人在街道边等待。",
          subjects: ["行人", "街道"],
          actions: ["等待"],
          visualDetails: ["斑马线"],
          narrativeRoles: ["opening"],
          confidence: 0.88,
          evidence: ["画面中可见行人站在斑马线旁。"],
        },
        confirmedActionSegments: [{
          segmentId: "review-1-0",
          sourceReviewId: "review-1",
          segmentIndex: 0,
          startMs: 5_500,
          endMs: 7_000,
          action: "行人穿过街道",
          actionPhase: "peak",
          confidence: 0.95,
          evidenceTimestampsMs: [6_000, 6_500],
          confirmedAtMs: 1_800_000_000_500,
        }],
      }],
    });
    const request = buildShotMatchRequests(document)[0]!;
    const candidates = matchShotRequestsToMedia([request], [media])[0]!.candidates;
    const actionCandidate = candidates.find((candidate) => candidate.confirmedActionSegment?.segmentId === "review-1-0");
    expect(actionCandidate).toBeDefined();
    expect(actionCandidate!.sourceStartMs).toBe(5_500);
    expect(actionCandidate!.sourceEndMs).toBe(7_000);
    expect(actionCandidate!.durationFitScore).toBe(30);
    expect(actionCandidate!.frameTimestampsMs).toEqual([6_000, 6_500]);
    expect(actionCandidate!.reasons.join("；")).toContain("已人工确认动作片段");
    expect(actionCandidate!.editorialAssessment.reasons.join("；")).toContain("动作区间已通过");
    const applied = applyShotMatchCandidate(document, request.shotId, actionCandidate!)!;
    expect(applied.segments[0]!.shots[0]!.composition!.visual[0]!.source).toMatchObject({
      kind: "media",
      mediaId: media.id,
      sourceStartMs: 5_500,
      sourceEndMs: 7_000,
    });
  });


  it("penalizes candidates too short to fill the requested timeline duration", () => {
    const media = asset({
      shotUnderstanding: null,
      shots: [{
        shotId: "short-shot",
        startMs: 0,
        endMs: 2_000,
        boundarySource: "scene-detection",
        provider: "openai",
        model: "vision-model",
        promptVersion: "shot-understanding-v4",
        frameTimestampsMs: [500, 1500],
        analyzedAtMs: 1_800_000_000_000,
        analysis: {
          shotSummary: "一名行人在斑马线上穿过街道。",
          subjects: ["行人", "斑马线"],
          actions: ["穿过街道"],
          visualDetails: ["城市街道"],
          narrativeRoles: ["opening"],
          confidence: 0.95,
          evidence: ["画面中可见行人穿过街道。"],
        },
      }],
    });
    const request = buildShotMatchRequests(document)[0]!;
    const candidate = matchShotRequestsToMedia([request], [media])[0]!.candidates[0]!;
    expect(candidate.durationFitScore).toBe(40);
    expect(candidate.reasons.join("；")).toContain("时长适配 40/100");
  });

  it("keeps editorial readiness separate from semantic retrieval score", () => {
    const media = asset();
    const request = buildShotMatchRequests(document)[0]!;
    const candidate = matchShotRequestsToMedia([request], [media])[0]!.candidates[0]!;
    expect(candidate.score).toBeGreaterThanOrEqual(0);
    expect(candidate.score).toBeLessThanOrEqual(100);
    expect(candidate.editorialAssessment.readinessScore).toBeGreaterThanOrEqual(0);
    expect(candidate.editorialAssessment.readinessScore).toBeLessThanOrEqual(100);
    expect(candidate.editorialAssessment).toHaveProperty("technicalIntegrity");
    expect(candidate.editorialAssessment.reasons.join("；")).not.toContain("精彩");
  });

  it("keeps evidence-backed temporal ranges on retrieval candidates", () => {
    const media = asset();
    media.shotUnderstanding!.analysis.temporalSegments = [{
      startMs: 1000,
      endMs: 3000,
      action: "行人穿过斑马线",
      actionPhase: "peak",
      confidence: 0.84,
      evidenceTimestampsMs: [1000, 3000],
      whyUseful: "动作完整，适合承接开场旁白。",
    }];
    const request = buildShotMatchRequests(document)[0]!;
    const candidate = matchShotRequestsToMedia([request], [media])[0]!.candidates[0]!;
    expect(candidate.temporalSegments?.[0]?.startMs).toBe(1000);
    expect(candidate.reasons.join("；")).toContain("存在动作片段候选");
  });

  it("plans the source duration for the first unresolved Visual clip, including playback rate", () => {
    const multi = structuredClone(document);
    multi.segments[0]!.shots[0]!.composition!.visual.push({
      id: "visual-2",
      source: { kind: "unresolved", searchIntent: "手机消息特写" },
      timelineStartMs: 5000,
      durationMs: 2000,
      playbackRate: 1,
      crop: { x: 0, y: 0, width: 1, height: 1 },
    });
    multi.segments[0]!.shots[0]!.composition!.visual[0]!.playbackRate = 1.5;
    expect(buildShotMatchRequests(multi)[0]!.desiredDurationMs).toBe(7_500);
  });

  it("keeps resolved Visual shots in the review flow and excludes their current asset", () => {
    const resolved = structuredClone(document);
    resolved.segments[0]!.shots[0]!.composition!.visual[0]!.source = {
      kind: "media",
      mediaId: "media-existing",
      sourceStartMs: 0,
      sourceEndMs: 5000,
    };
    const request = buildShotMatchRequests(resolved)[0]!;
    expect(request.currentMediaIds).toEqual(["media-existing"]);
    expect(matchShotRequestsToMedia([request], [asset({ id: "media-existing" }), asset({ id: "alternative" })])[0]!.candidates.map((item) => item.assetId)).toEqual(["alternative"]);
  });

  it("derives adjacent Shot and Transition context in sequence order", () => {
    const withNeighbor = structuredClone(document);
    const firstShot = withNeighbor.segments[0]!.shots[0]!;
    firstShot.composition!.visual[0]!.source = {
      kind: "media",
      mediaId: "media-previous",
      sourceStartMs: 0,
      sourceEndMs: 5_000,
    };
    const nextShot = structuredClone(firstShot);
    nextShot.id = "shot-2";
    nextShot.title = "行人细节";
    nextShot.composition!.visual[0]!.source = {
      kind: "unresolved",
      searchIntent: "行人脚步特写",
    };
    withNeighbor.segments.push({
      ...withNeighbor.segments[0]!,
      id: "segment-2",
      title: "细节",
      shots: [nextShot],
    });
    withNeighbor.transitions = [{
      id: "transition-1",
      fromShotId: firstShot.id,
      toShotId: nextShot.id,
      visualType: "match-cut",
      durationSeconds: 0.3,
      audioType: "continuous",
      note: "动作方向保持一致",
    }];

    const previousAsset = asset({
      id: "media-previous",
      shotUnderstanding: {
        provider: "openai",
        model: "vision-model",
        promptVersion: "shot-understanding-v2",
        frameTimestampsMs: [1000, 3000],
        analyzedAtMs: 1_800_000_000_000,
        analysis: {
          shotSummary: "街道上的人物。",
          subjects: ["行人"],
          actions: ["行走"],
          visualDetails: ["街道"],
          narrativeRoles: ["opening"],
          confidence: 0.8,
          evidence: ["可见人物。"],
          shotLanguage: {
            shotScale: "wide",
            cameraMovement: "tracking",
            actionPhase: "developing",
            motionDirection: "left-to-right",
          },
        },
      },
    });
    const request = buildShotMatchRequests(withNeighbor, [previousAsset])[1]!;
    expect(request.previousShotTitle).toBe("街道行人");
    expect(request.previousMediaIds).toEqual(["media-previous"]);
    expect(request.previousTransitionType).toBe("match-cut");
    expect(request.previousShotLanguage?.motionDirection).toBe("left-to-right");
  });

  it("ranks semantically relevant analyzed footage and explains the match", () => {
    const results = matchShotRequestsToMedia(buildShotMatchRequests(document), [
      asset(),
      asset({
        id: "media-2",
        name: "empty-room.mov",
        shotUnderstanding: {
          provider: "anthropic",
          model: "vision-model",
          promptVersion: "shot-understanding-v1",
          frameTimestampsMs: [2000],
          analyzedAtMs: 1_800_000_000_000,
          analysis: {
            shotSummary: "室内空房间，没有人物活动。",
            subjects: ["房间"],
            actions: ["静止"],
            visualDetails: ["墙壁", "窗户"],
            narrativeRoles: ["atmosphere"],
            confidence: 0.9,
            evidence: ["画面中没有人物。"],
          },
        },
      }),
    ]);

    expect(results[0]!.candidates[0]!.assetId).toBe("media-1");
    expect(results[0]!.candidates[0]!.matchedSignals.length).toBeGreaterThan(0);
    expect(results[0]!.candidates[0]!.reasons.join(" ")).toContain("语义命中");
    expect(results[0]!.candidates[0]!.provenance.model).toBe("vision-model");
  });

  it("uses creator-reviewed shot semantics for retrieval while retaining model provenance", () => {
    const corrected = asset({
      shotUnderstanding: {
        provider: "openai",
        model: "vision-model",
        promptVersion: "shot-understanding-v1",
        frameTimestampsMs: [1000, 3000],
        analyzedAtMs: 1_800_000_000_000,
        analysis: {
          shotSummary: "空荡的室内房间。",
          subjects: ["房间"],
          actions: ["静止"],
          visualDetails: ["墙壁", "窗户"],
          narrativeRoles: ["atmosphere"],
          confidence: 0.82,
          evidence: ["模型原始结果：空房间。"],
        },
        humanReview: {
          reviewedAnalysis: {
            shotSummary: "一名行人在城市街道上穿过马路。",
            subjects: ["行人", "城市街道"],
            actions: ["穿过马路", "行走"],
            visualDetails: ["斑马线", "自然光"],
            narrativeRoles: ["opening", "atmosphere"],
            confidence: 0.82,
            evidence: ["人工确认：画面中可见行人和斑马线。"],
          },
          reviewedAtMs: 1_800_000_000_200,
        },
      },
    });

    const [result] = matchShotRequestsToMedia(buildShotMatchRequests(document), [corrected]);
    expect(result!.candidates[0]!.score).toBeGreaterThan(0);
    expect(result!.candidates[0]!.reasons.join(" ")).toContain("行人");
    expect(result!.candidates[0]!.provenance).toMatchObject({
      provider: "openai",
      model: "vision-model",
      promptVersion: "shot-understanding-v1",
    });
  });

  it("applies an explicitly selected candidate to Visual without changing Script, Audio or Subtitle", () => {
    const request = buildShotMatchRequests(document)[0]!;
    const candidate = matchShotRequestsToMedia([request], [asset()])[0]!.candidates[0]!;
    const updated = applyShotMatchCandidate(document, "shot-1", candidate);
    expect(updated).not.toBeNull();
    const originalShot = document.segments[0]!.shots[0]!;
    const updatedShot = updated!.segments[0]!.shots[0]!;
    expect(updatedShot.composition!.visual[0]!.source).toMatchObject({
      kind: "media",
      mediaId: "media-1",
      sourceStartMs: 0,
      sourceEndMs: 5000,
    });
    expect(updatedShot.composition!.script).toEqual(originalShot.composition!.script);
    expect(updatedShot.composition!.audio).toEqual(originalShot.composition!.audio);
    expect(updatedShot.composition!.subtitle).toEqual(originalShot.composition!.subtitle);
    expect(updatedShot.matchFeedback?.at(-1)).toMatchObject({
      mediaId: "media-1",
      decision: "accepted",
      reason: "创作者确认应用到 Visual",
    });
  });

  it("replaces an existing Visual source only after an explicit new selection", () => {
    const resolved = structuredClone(document);
    resolved.segments[0]!.shots[0]!.composition!.visual[0]!.source = {
      kind: "media",
      mediaId: "media-old",
      sourceStartMs: 0,
      sourceEndMs: 5000,
    };
    const request = buildShotMatchRequests(resolved)[0]!;
    const candidate = matchShotRequestsToMedia([request], [asset({ id: "media-new" })])[0]!.candidates[0]!;
    const updated = applyShotMatchCandidate(resolved, "shot-1", candidate);
    expect(updated?.segments[0]!.shots[0]!.composition!.visual[0]!.source).toMatchObject({
      kind: "media",
      mediaId: "media-new",
    });
  });

  it("clamps source trimming near the end of a candidate without exceeding media duration", () => {
    const request = buildShotMatchRequests(document)[0]!;
    const candidate = matchShotRequestsToMedia([request], [asset()])[0]!.candidates[0]!;
    const updated = applyShotMatchCandidate(document, "shot-1", {
      ...candidate,
      frameTimestampsMs: [11_000],
    });
    expect(updated?.segments[0]!.shots[0]!.composition!.visual[0]!.source).toMatchObject({
      kind: "media",
      mediaId: "media-1",
      sourceStartMs: 7_000,
      sourceEndMs: 12_000,
    });
  });

  it("does not apply a candidate when the confirmed Visual selection is locked", () => {
    const request = buildShotMatchRequests(document)[0]!;
    const candidate = matchShotRequestsToMedia([request], [asset()])[0]!.candidates[0]!;
    const resolved = structuredClone(document);
    resolved.segments[0]!.shots[0]!.composition!.visual[0]!.source = {
      kind: "media",
      mediaId: "already-selected",
      sourceStartMs: 0,
      sourceEndMs: 5000,
    };
    resolved.segments[0]!.shots[0]!.selectionLocked = true;
    expect(applyShotMatchCandidate(resolved, "shot-1", candidate)).toBeNull();
  });

  it("records explicit rejection reasons on the script shot", () => {
    const request = buildShotMatchRequests(document)[0]!;
    const candidate = matchShotRequestsToMedia([request], [asset()])[0]!.candidates[0]!;
    const updated = recordShotMatchRejection(document, "shot-1", candidate, "叙事用途不符");
    expect(updated?.segments[0]!.shots[0]!.matchFeedback?.at(-1)).toMatchObject({
      mediaId: "media-1",
      decision: "rejected",
      reason: "叙事用途不符",
    });
    expect(document.segments[0]!.shots[0]!.matchFeedback).toBeUndefined();
  });

  it("locks and unlocks confirmed selection decisions", () => {
    const locked = setShotSelectionLocked(document, "shot-1", true);
    expect(locked?.segments[0]!.shots[0]!.selectionLocked).toBe(true);
    const request = buildShotMatchRequests(locked!)[0]!;
    expect(request.selectionLocked).toBe(true);
    expect(matchShotRequestsToMedia([request], [asset()])[0]!.candidates).toEqual([]);
    const unlocked = setShotSelectionLocked(locked!, "shot-1", false);
    expect(unlocked?.segments[0]!.shots[0]!.selectionLocked).toBe(false);
  });

  it("does not treat unavailable or unanalyzed assets as candidates", () => {
    const results = matchShotRequestsToMedia(buildShotMatchRequests(document), [
      asset({ id: "missing", availability: "missing" }),
      asset({ id: "unread", shotUnderstanding: null }),
    ]);
    expect(results[0]!.candidates).toEqual([]);
  });

  it("keeps technical warnings separate from semantic relevance", () => {
    const result = matchShotRequestsToMedia(buildShotMatchRequests(document), [
      asset({
        qualityAnalysis: {
          analyzer: "ffmpeg",
          analyzerVersion: "7",
          blackThreshold: 0.1,
          blackMinimumMs: 100,
          freezeNoiseDb: -50,
          freezeMinimumMs: 2000,
          blackSegments: [{ startMs: 0, endMs: 300 }],
          freezeSegments: [],
          underexposedLumaThreshold: 35,
          overexposedLumaThreshold: 220,
          exposureWarnings: [],
          analyzedAtMs: 1_800_000_000_000,
        },
      }),
    ])[0]!.candidates[0]!;

    expect(result.score).toBeGreaterThan(0);
    expect(result.technicalWarnings).toContain("检测到黑帧区间，使用前需检查");
  });
});
