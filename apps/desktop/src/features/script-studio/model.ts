import {
  createShotCompositionPlan,
  migrateShotComposition,
  type ShotComposition,
  type StoredShotComposition,
} from "./shot-composition";

export type ScriptStage = "brief" | "thesis" | "narrative" | "script";

export interface CreativeBrief {
  title: string;
  topic: string;
  viewpoint: string;
  audience: string;
  platform: string;
  durationSeconds: number;
}

export interface ThesisArgument {
  id: string;
  title: string;
  claim: string;
  evidence: string;
  counterpoint: string;
}

export interface ThesisPlan {
  mainThesis: string;
  arguments: ThesisArgument[];
}

export interface NarrativeBeat {
  id: string;
  title: string;
  purpose: string;
  emotion: string;
  durationSeconds: number;
  shotRequest: string;
}

export type ShotMatchFeedbackDecision = "accepted" | "rejected";

export interface ShotMatchFeedback {
  mediaId: string;
  decision: ShotMatchFeedbackDecision;
  reason: string;
  score: number;
  matchedSignals: string[];
  recordedAtMs: number;
}

export interface ScriptShot {
  id: string;
  title: string;
  shotRequest: string;
  script: string;
  visual: string;
  audio: string;
  subtitle: string;
  assetRequest: string;
  /** Structured production data; legacy text fields remain readable for older saved projects. */
  composition?: StoredShotComposition;
  /** Creator-confirmed retrieval feedback; retained with the script document. */
  matchFeedback?: ShotMatchFeedback[];
  /** Prevent accidental replacement of a confirmed Visual source. */
  selectionLocked?: boolean;
}

/** Resolve legacy saved compositions into the current versioned contract. */
export function resolveShotComposition(shot: ScriptShot, durationMs: number): ShotComposition {
  if (shot.composition) {
    return migrateShotComposition(shot.composition, durationMs);
  }
  return createShotCompositionPlan({
    shotId: shot.id,
    script: shot.script ?? "",
    visualSearchIntent: shot.visual || shot.assetRequest || shot.shotRequest || "待补充画面意图",
    audioDescription: shot.audio ?? "",
    subtitleText: shot.subtitle ?? "",
    durationMs,
  });
}


export type VisualTransitionType = "cut" | "dissolve" | "fade" | "match-cut";
export type AudioTransitionType = "continuous" | "crossfade" | "hard-cut" | "silence";

export interface ShotTransition {
  id: string;
  fromShotId: string;
  toShotId: string;
  visualType: VisualTransitionType;
  durationSeconds: number;
  audioType: AudioTransitionType;
  note: string;
}

export interface ScriptSegment {
  id: string;
  beatId: string;
  title: string;
  /** Aggregate projection retained for existing scene-analysis adapters; Shot.script is authoritative. */
  narration: string;
  durationSeconds: number;
  shotRequest: string;
  shots: ScriptShot[];
}

export interface ProjectDirection {
  visualStyle: string;
  narrativeStructure: string;
  soundStyle: string;
  productionRules: string;
}

export const initialProjectDirection: ProjectDirection = {
  visualStyle: "真实、克制、有观察感；优先自然光和真实环境，镜头运动必须服务叙事。",
  narrativeStructure: "Hook 建立问题，论点逐层推进，在关键判断处形成转折，最后回应开场并交代边界。",
  soundStyle: "旁白优先；音乐建立情绪但不替代表达，音效有明确来源，关键判断处允许留白。",
  productionRules: "统一画幅与字幕规范；镜头节奏服务信息密度；保留素材来源与生成版本记录。",
};

export interface ScriptDocument {
  brief: CreativeBrief;
  thesis: ThesisPlan;
  beats: NarrativeBeat[];
  direction: ProjectDirection;
  segments: ScriptSegment[];
  transitions?: ShotTransition[];
}

export const initialBrief: CreativeBrief = {
  title: "",
  topic: "",
  viewpoint: "",
  audience: "",
  platform: "抖音 / 视频号",
  durationSeconds: 120,
};

export function createThesisPlan(brief: CreativeBrief): ThesisPlan {
  return {
    mainThesis: brief.viewpoint.trim(),
    arguments: [
      {
        id: "argument-context",
        title: "现象与问题",
        claim: `围绕「${brief.topic}」，先呈现受众熟悉的具体处境，再明确真正需要解释的问题。`,
        evidence: "待补充真实案例、数据或一手观察；当前不包含已核验事实。",
        counterpoint: "需要检查：是否存在不同人群、场景或条件下的反例？",
      },
      {
        id: "argument-cause",
        title: "结构性原因",
        claim: brief.viewpoint.trim(),
        evidence: "待 Research 阶段搜集来源并核验，不能把观点本身当作证据。",
        counterpoint: "需要区分相关性与因果关系，避免单一原因解释复杂现象。",
      },
      {
        id: "argument-implication",
        title: "影响与回应",
        claim: "解释这一判断对目标受众意味着什么，并给出有边界的结论。",
        evidence: "待补充可追溯的资料、案例或创作者自己的实践观察。",
        counterpoint: "说明观点成立的条件，以及它不适用的情况。",
      },
    ],
  };
}

export function createNarrativePlan(brief: CreativeBrief, thesis: ThesisPlan): NarrativeBeat[] {
  const segmentDuration = Math.max(8, Math.round(brief.durationSeconds / 4));

  return [
    {
      id: "beat-hook",
      title: "Hook：具体问题",
      purpose: `用一个可感知的场景引出「${brief.topic}」，让${brief.audience.trim() || "目标受众"}建立观看动机。`,
      emotion: "好奇 / 共鸣",
      durationSeconds: segmentDuration,
      shotRequest: "寻找能体现具体处境的人物或环境镜头；避免用无关的装饰性空镜。",
    },
    {
      id: "beat-context",
      title: "铺垫：现象与背景",
      purpose: "说明问题如何出现，补足理解核心观点所需的背景。",
      emotion: "理解 / 代入",
      durationSeconds: segmentDuration,
      shotRequest: "优先寻找有明确行为和环境信息的镜头，并为事实留出来源标注位置。",
    },
    {
      id: "beat-turn",
      title: "转折：核心判断",
      purpose: `从表面现象转向核心判断：「${thesis.mainThesis}」。`,
      emotion: "反差 / 思考",
      durationSeconds: segmentDuration,
      shotRequest: "寻找能够支撑论证的具体细节、对照画面或可视化证据，不预设素材已经存在。",
    },
    {
      id: "beat-close",
      title: "收束：意义与边界",
      purpose: "回应开场问题，解释观点的意义，并交代适用边界。",
      emotion: "清晰 / 余韵",
      durationSeconds: segmentDuration,
      shotRequest: "选择能自然收束主题的画面；允许留白，不强制使用总结性素材。",
    },
  ];
}

export function createScriptSegments(
  beats: NarrativeBeat[],
  brief: CreativeBrief,
): ScriptSegment[] {
  const narrationTemplates = [
    `你有没有认真想过，${brief.topic}？我们每天都能遇到它，却很少停下来问一句：问题到底出在哪里？`,
    "先把熟悉的现象放在眼前。看起来，每个人都能给出一个简单解释，但这些解释未必触及真正的原因。",
    `我想提出一个不同的判断：${brief.viewpoint}。接下来要做的，不是重复这个结论，而是把它拆开，看看证据是否支持它。`,
    "所以，结论不应该比证据走得更远。看清问题成立的条件，也看见它的边界，才是这段讨论真正想留下的东西。",
  ];

  return beats.map((beat, index) => {
    const narration = narrationTemplates[index] ?? "";

    return {
      id: `script-${beat.id}`,
      beatId: beat.id,
      title: beat.title,
      narration,
      durationSeconds: beat.durationSeconds,
      shotRequest: beat.shotRequest,
      shots: [
        {
          id: `shot-${beat.id}-01`,
          title: "主镜头",
          shotRequest: beat.shotRequest,
          script: narration,
          visual: "明确主体、动作和环境关系；景别与运镜要服务本段叙事，不用无关空镜填充。",
          audio: "旁白优先；根据画面动作补充必要环境声或音效，音乐为本段情绪留出空间。",
          subtitle: "",
          assetRequest: beat.shotRequest,
          composition: createShotCompositionPlan({
            shotId: `shot-${beat.id}-01`,
            script: narration,
            visualSearchIntent: beat.shotRequest,
            audioDescription: "",
            subtitleText: "",
            durationMs: beat.durationSeconds * 1000,
          }),
        },
      ],
    };
  });
}

export function createDefaultTransitions(segments: ScriptSegment[]): ShotTransition[] {
  const shots = segments.flatMap((segment) => segment.shots);

  return shots.slice(0, -1).flatMap((shot, index) => {
    const nextShot = shots[index + 1];
    if (!nextShot) return [];

    return [
      {
        id: `transition-${shot.id}-${nextShot.id}`,
        fromShotId: shot.id,
        toShotId: nextShot.id,
        visualType: "cut" as const,
        durationSeconds: 0,
        audioType: "continuous" as const,
        note: "根据前后镜头的叙事关系决定是否需要更明显的衔接。",
      },
    ];
  });
}
