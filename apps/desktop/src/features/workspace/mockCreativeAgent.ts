import {
  createNarrativePlan,
  createScriptSegments,
  createThesisPlan,
  initialBrief,
  initialProjectDirection,
  resolveShotComposition,
  type ScriptDocument,
  type ScriptStage,
} from "../script-studio/model";
import { createShotCompositionPlan } from "../script-studio/shot-composition";
import type { AiSelectionContext } from "./model";

export interface MockCreativeChange {
  id: string;
  label: string;
  before: string;
  after: string;
}

export interface MockCreativeSuggestion {
  id: string;
  stage: ScriptStage;
  title: string;
  summary: string;
  changes: MockCreativeChange[];
  beforeDocument: ScriptDocument | null;
  proposedDocument: ScriptDocument;
  source: "mock";
  canApply: boolean;
}

function createBaseDocument(context: AiSelectionContext): ScriptDocument {
  const topic = context.projectTitle ?? "新的视频创作主题";
  const brief = {
    ...initialBrief,
    title: topic,
    topic,
    viewpoint: "忙碌不等于有效产出；持续切换任务会消耗注意力，让真正重要的工作更难完成。",
    audience: "关注效率、工作与自我成长的年轻职场人",
    platform: "抖音 / 视频号",
    durationSeconds: 120,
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

function describeStage(stage: ScriptStage): string {
  return {
    brief: "创作简报",
    thesis: "观点结构",
    narrative: "叙事设计",
    script: "镜头 / 脚本",
  }[stage];
}

export function createMockCreativeSuggestion(
  currentDocument: ScriptDocument | null,
  context: AiSelectionContext,
  prompt: string,
): MockCreativeSuggestion {
  const stage: ScriptStage =
    context.stage === "thesis" ||
    context.stage === "narrative" ||
    context.stage === "script" ||
    context.stage === "brief"
      ? context.stage
      : "brief";
  const base = currentDocument ?? createBaseDocument(context);
  const document: ScriptDocument = {
    ...base,
    brief: { ...base.brief },
    thesis: { ...base.thesis, arguments: base.thesis.arguments.map((item) => ({ ...item })) },
    beats: base.beats.map((item) => ({ ...item })),
    direction: { ...base.direction },
    segments: base.segments.map((segment) => {
      const shotDurationMs = Math.max(
        1,
        Math.round((segment.durationSeconds * 1000) / Math.max(1, segment.shots.length)),
      );
      return {
        ...segment,
        shots: segment.shots.map((shot) => ({
          ...shot,
          composition: resolveShotComposition(shot, shotDurationMs),
        })),
      };
    }),
  };
  const changes: MockCreativeChange[] = [];
  let canApply = true;

  if (stage === "brief") {
    const topic = context.projectTitle ?? (document.brief.topic || "新的创作主题");
    const nextViewpoint =
      "真正的问题不只是事情太多，而是注意力不断被切换，导致重要任务无法获得连续投入。";
    changes.push(
      {
        id: "brief-topic",
        label: "主题",
        before: document.brief.topic || "尚未确定",
        after: topic,
      },
      {
        id: "brief-viewpoint",
        label: "核心观点",
        before: document.brief.viewpoint || "尚未确定",
        after: nextViewpoint,
      },
    );
    document.brief = {
      ...document.brief,
      title: topic,
      topic,
      viewpoint: nextViewpoint,
      audience: document.brief.audience || "关注效率与工作方式的年轻职场人",
    };
  } else if (stage === "thesis") {
    const mainThesis = "越忙越难专注，不只是时间不够，而是频繁切换任务让注意力无法持续投入。";
    const nextPlan = createThesisPlan({
      ...document.brief,
      viewpoint: mainThesis,
      topic: document.brief.topic || context.projectTitle || "注意力与忙碌",
    });
    nextPlan.mainThesis = mainThesis;
    nextPlan.arguments = [
      {
        id: "mock-argument-context",
        title: "忙碌感从哪里来",
        claim: "日程被会议、消息和临时任务填满，容易制造持续推进的忙碌感。",
        evidence: "Mock 证据需求：后续需要补充时间使用调查或真实工作案例，不代表已核验事实。",
        counterpoint: "不同行业与岗位的任务结构不同，不能把所有忙碌都归因于任务切换。",
      },
      {
        id: "mock-argument-cause",
        title: "注意力为何被切碎",
        claim: "频繁切换任务会产生重新进入上下文的成本，压缩深度思考的连续时间。",
        evidence: "Mock 证据需求：需要寻找注意力恢复、任务切换成本相关研究并核验原始来源。",
        counterpoint: "某些工作本身要求快速响应，任务切换并非在所有情境下都能避免。",
      },
      {
        id: "mock-argument-response",
        title: "如何重新获得专注",
        claim: "减少非必要切换，为重要任务预留连续时间，比单纯延长工作时长更值得尝试。",
        evidence: "Mock 证据需求：需要补充可复现的实践案例或干预研究。",
        counterpoint: "方法效果取决于工作自主权、团队协作方式与任务性质。",
      },
    ];
    changes.push({
      id: "thesis-main",
      label: "核心命题与论点",
      before: document.thesis.mainThesis || "尚未形成",
      after: mainThesis + "（包含 3 个待核验论点）",
    });
    document.thesis = nextPlan;
  } else if (stage === "narrative") {
    const beats = createNarrativePlan(document.brief, document.thesis).map((beat, index) => ({
      ...beat,
      title:
        [
          "Hook：越忙，为什么越做不完？",
          "铺垫：一天被切成多少碎片",
          "转折：真正消耗的是切换成本",
          "收束：给重要任务留出连续时间",
        ][index] ?? beat.title,
    }));
    changes.push({
      id: "narrative-beats",
      label: "叙事结构",
      before: document.beats.length
        ? document.beats.map((beat) => beat.title).join(" → ")
        : "尚未形成",
      after: beats.map((beat) => beat.title).join(" → "),
    });
    document.beats = beats;
  } else {
    const segments = document.segments.length
      ? document.segments.map((segment) => ({
          ...segment,
          shots: segment.shots.map((shot) => ({ ...shot })),
        }))
      : createScriptSegments(document.beats, document.brief);
    const targetSegment = context.targetId
      ? segments.find((segment) => segment.shots.some((shot) => shot.id === context.targetId))
      : (segments.find((segment) => context.label.includes(segment.title)) ?? segments[0]);
    const targetShot = context.targetId
      ? targetSegment?.shots.find((shot) => shot.id === context.targetId)
      : (targetSegment?.shots.find((shot) => context.label.includes(shot.title)) ??
        targetSegment?.shots[0]);
    if (context.targetId && !targetShot) canApply = false;

    if (targetShot) {
      const nextValues = {
        script:
          "你有没有发现，有时候一天从早忙到晚，真正重要的事情却一件也没推进？问题可能不是时间太少，而是注意力一直在被打断。",
        visual:
          "桌面近景：消息提示不断亮起，人物在多个窗口间切换；镜头缓慢推近，突出注意力被打断的状态。",
        audio: "近距离键盘声与消息提示音逐渐叠加；旁白进入后压低提示音，音乐保持克制。",
        subtitle: "忙了一整天，重要的事却没推进？",
      };
      changes.push(
        {
          id: "shot-script",
          label: "Script · 脚本 / 旁白",
          before: targetShot.script || "尚未提供",
          after: nextValues.script,
        },
        {
          id: "shot-visual",
          label: "Visual · 镜头画面",
          before: targetShot.visual || "尚未提供",
          after: nextValues.visual,
        },
        {
          id: "shot-audio",
          label: "Audio · 声音设计",
          before: targetShot.audio || "留空",
          after: nextValues.audio,
        },
        {
          id: "shot-subtitle",
          label: "Subtitle · 字幕 / 屏幕文字",
          before: targetShot.subtitle || "留空",
          after: nextValues.subtitle,
        },
      );
      Object.assign(targetShot, nextValues);
      targetShot.assetRequest = nextValues.visual;
      const previousComposition = targetShot.composition;
      const durationMs = Math.max(
        1,
        Math.round(
          ((targetSegment?.durationSeconds ?? 8) * 1000) /
            Math.max(1, targetSegment?.shots.length ?? 1),
        ),
      );
      const firstBeatEndMs = Math.round(durationMs * 0.55);
      const composition = createShotCompositionPlan({
        shotId: targetShot.id,
        script: nextValues.script,
        scriptLines: [
          {
            kind: "voiceover",
            text: "你有没有发现，有时候一天从早忙到晚，",
            startMs: 0,
            endMs: firstBeatEndMs,
          },
          {
            kind: "voiceover",
            text: "真正重要的事情却一件也没推进？",
            startMs: firstBeatEndMs,
            endMs: durationMs,
          },
        ],
        visualSearchIntent: nextValues.visual,
        visualClips: [
          {
            searchIntent: "消息提示亮起，人物停下手中动作的中近景。",
            timelineStartMs: 0,
            durationMs: firstBeatEndMs,
          },
          {
            searchIntent: "桌面多个窗口快速切换，突出注意力被打断的特写。",
            timelineStartMs: firstBeatEndMs,
            durationMs: durationMs - firstBeatEndMs,
          },
        ],
        audioDescription: "",
        audioLayers: [
          {
            kind: "sound-effect",
            searchIntent: "近距离键盘声与消息提示音逐渐叠加。",
            timelineStartMs: 0,
            durationMs: durationMs,
            gainDb: -8,
            fadeInMs: 120,
            fadeOutMs: 240,
          },
          {
            kind: "music",
            searchIntent: "克制的背景音乐，旁白进入后降低音量。",
            timelineStartMs: 0,
            durationMs: durationMs,
            gainDb: -20,
            fadeInMs: 800,
            fadeOutMs: 1000,
          },
        ],
        subtitleText: nextValues.subtitle,
        subtitleCues: [
          {
            text: "忙了一整天",
            kind: "emphasis",
            startMs: 0,
            endMs: firstBeatEndMs,
            style: { emphasis: true },
          },
          {
            text: "重要的事却没推进？",
            kind: "dialogue",
            startMs: firstBeatEndMs,
            endMs: durationMs,
          },
        ],
        durationMs,
      });
      changes.push({
        id: "shot-composition",
        label: "Shot Composition · 结构化制作计划",
        before: previousComposition
          ? [
              `画面 ${previousComposition.visual.length} 段`,
              `声音 ${previousComposition.audio.length} 段`,
              `字幕 ${previousComposition.subtitle.length} 条`,
            ].join(" · ")
          : "尚未建立结构化制作计划",
        after: [
          `画面 ${composition.visual.length} 段（待素材匹配）`,
          `声音 ${composition.audio.length} 段（配音待生成 / 音效与音乐待匹配）`,
          `字幕 ${composition.subtitle.length} 条`,
        ].join(" · "),
      });
      targetShot.composition = composition;
      targetShot.script = composition.script.map((line) => line.text).join("\n");
      targetShot.visual = composition.visual
        .map((clip) =>
          clip.source.kind === "media" ? clip.source.mediaId : clip.source.searchIntent,
        )
        .join("\n");
      targetShot.audio = composition.audio
        .filter((clip) => clip.kind !== "voiceover" && clip.kind !== "dialogue")
        .map((clip) =>
          clip.source.kind === "media" ? clip.source.mediaId : clip.source.searchIntent,
        )
        .join("\n");
      targetShot.subtitle = composition.subtitle.map((cue) => cue.text).join("\n");
      targetShot.assetRequest = targetShot.visual;
      if (targetSegment) {
        targetSegment.narration = targetSegment.shots.map((shot) => shot.script).join("\n");
      }
    }
    document.segments = segments;
  }

  return {
    id:
      globalThis.crypto?.randomUUID?.() ??
      `mock-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    stage,
    title: `Mock Agent · ${describeStage(stage)}修改建议`,
    summary: canApply
      ? `根据“${prompt}”生成一份本地模拟方案。内容仅用于验证审核与应用流程，不包含真实研究或素材分析。`
      : "所选 Shot 已不存在，未修改其他镜头。请重新选择目标 Shot 后再提出修改。",
    changes,
    beforeDocument: currentDocument,
    proposedDocument: document,
    source: "mock",
    canApply,
  };
}
