import type {
  ScriptProjectSnapshot,
  ScriptRepository,
  ScriptStage,
} from "./types";

const initialSnapshot: ScriptProjectSnapshot = {
  brief: {
    title: "示例项目 · 城市公共空间",
    topic: "为什么有些城市公共空间看起来很多，却不一定真正好用？",
    audience: "关注城市生活与公共议题的普通观众",
    targetDuration: "约 90 秒",
    creatorIntent: "不做城市宣传，讨论公共空间是否真正服务于日常生活。",
    constraints: [
      "观点必须区分事实与个人判断",
      "避免把单个案例推广成普遍结论",
      "镜头需求要服务论证，不只列关键词",
    ],
  },
  thesis: {
    coreThesis: "公共空间的价值不在于数量和外观，而在于普通人能否自然、平等、持续地使用它。",
    audiencePromise: "用日常使用场景拆解公共空间“建成”与“好用”之间的差别。",
    arguments: [
      {
        id: "argument-01",
        role: "claim",
        label: "核心判断",
        content: "公共空间的评价标准应从“有没有”转向“是否真正可用”。",
      },
      {
        id: "argument-02",
        role: "support",
        label: "论据方向",
        content: "观察不同人群是否能方便抵达、停留、活动，以及使用是否受到隐性限制。",
      },
      {
        id: "argument-03",
        role: "counterpoint",
        label: "反方与边界",
        content: "空间设计和管理存在成本、安全与维护约束，不能只用单一场景下结论。",
      },
    ],
    status: "draft",
  },
  narrative: {
    beats: [
      {
        id: "beat-01",
        title: "开场反差",
        function: "Hook",
        purpose: "用“空间很多但不好用”的反差建立问题，而不是先讲概念。",
        transition: "从城市空间的外观切到普通人的实际使用体验。",
        emotionalIntent: "好奇、轻微质疑",
      },
      {
        id: "beat-02",
        title: "建立判断",
        function: "Thesis",
        purpose: "明确提出公共空间应以真实使用体验衡量。",
        transition: "从核心判断进入可观察的使用条件。",
        emotionalIntent: "清晰、笃定",
      },
      {
        id: "beat-03",
        title: "拆解论据",
        function: "Argument",
        purpose: "从抵达、停留和不同人群使用三个角度解释“好用”。",
        transition: "先呈现使用障碍，再补充管理和维护的现实约束。",
        emotionalIntent: "理性、逐步深入",
      },
      {
        id: "beat-04",
        title: "收束观点",
        function: "Payoff",
        purpose: "回到评价标准，给观众一个可迁移的观察问题。",
        transition: "由具体场景回到公共空间的价值判断。",
        emotionalIntent: "开放、留有思考",
      },
    ],
    status: "draft",
  },
  segments: [
    {
      id: "segment-01",
      beatId: "beat-01",
      title: "开场：空间多，为什么还是不好用？",
      narration: "一座城市可以有很多广场、公园和步行街。但你有没有发现，有些空间看起来很漂亮，真正走进去，却不知道能做什么、能待多久。",
      shotRequest: {
        narrativePurpose: "建立“看起来丰富”与“实际使用受限”的反差。",
        visualIntent: "先给空间全景，再切到人在空间边缘经过、短暂停留的中景。",
        mustShow: "真实公共空间及普通人的自然活动，不使用摆拍人群。",
      },
      version: 1,
      draftOptions: [
        "一座城市可以修很多广场、公园和步行街。但一个更值得问的问题是：这些空间，真的被人们用起来了吗？",
        "有些公共空间远看很漂亮，走近之后却让人不知道该怎么停留。问题可能不在数量，而在它是否真的为人服务。",
      ],
    },
    {
      id: "segment-02",
      beatId: "beat-02",
      title: "观点：从“有没有”到“好不好用”",
      narration: "所以，公共空间的价值，不应该只看建了多少、拍出来多好看，更应该看普通人能不能自然、平等地使用它。",
      shotRequest: {
        narrativePurpose: "清晰说出核心命题，为后续论证建立判断标准。",
        visualIntent: "使用连续、稳定的中景，呈现不同年龄和行动状态的人使用同一空间。",
        mustShow: "可观察的使用行为；避免仅用建筑空镜替代论据。",
      },
      version: 1,
      draftOptions: [
        "判断一个公共空间有没有价值，关键不是它有多上镜，而是普通人能不能方便地抵达、停下来，并且愿意再来。",
        "比起空间建成时有多热闹，更重要的是日常生活里，人们能不能不费力地使用它。",
      ],
    },
    {
      id: "segment-03",
      beatId: "beat-03",
      title: "论证：抵达、停留与使用边界",
      narration: "你可以观察三个细节：人能不能方便抵达，到了之后有没有理由停留，以及不同年龄、不同需求的人是不是都能使用。与此同时，安全、维护和管理也是真实存在的约束。",
      shotRequest: {
        narrativePurpose: "把抽象判断拆成可观察、可验证的三个问题，并承认现实边界。",
        visualIntent: "按抵达路径、停留行为、设施使用切换镜头，最后补充维护场景。",
        mustShow: "路径连续性、实际停留行为、设施可达性；需要真实素材核验。",
      },
      version: 1,
      draftOptions: [
        "先看能不能到，再看能不能待，最后看谁能用。把这三个问题放进日常场景里，空间的真实体验就会清楚很多。",
        "判断空间是否好用，可以从抵达、停留和使用门槛三个方面观察。但也要把安全、维护和管理成本放进讨论。",
      ],
    },
    {
      id: "segment-04",
      beatId: "beat-04",
      title: "收束：把评价标准还给日常生活",
      narration: "下次经过一个新建的公共空间，不妨先别急着评价它好不好看。看看人们能不能自在地使用它，也许更接近它真正的价值。",
      shotRequest: {
        narrativePurpose: "把观点转化为观众可复用的观察方法，而不是口号式总结。",
        visualIntent: "回到自然发生的日常活动，以具体人物动作结束。",
        mustShow: "普通人的真实使用场景，结尾留出短暂停顿。",
      },
      version: 1,
      draftOptions: [
        "一个公共空间真正的完成，不是剪彩的那一天，而是它开始自然地融入普通人的生活。",
        "空间好不好，不妨交给每天经过、停留和使用它的人来回答。",
      ],
    },
  ],
  scriptStatus: "draft",
  version: 1,
  history: [
    {
      version: 1,
      label: "示例草稿",
      detail: "示例简报、观点、叙事与脚本；事实研究和真实素材核验尚未执行。",
    },
  ],
};

function cloneSnapshot(snapshot: ScriptProjectSnapshot): ScriptProjectSnapshot {
  return structuredClone(snapshot);
}

export function createMockScriptRepository(): ScriptRepository {
  let snapshot = cloneSnapshot(initialSnapshot);

  function recordVersion(label: string, detail: string) {
    snapshot = {
      ...snapshot,
      version: snapshot.version + 1,
      history: [
        { version: snapshot.version + 1, label, detail },
        ...snapshot.history,
      ],
    };
  }

  return {
    async getSnapshot() {
      return cloneSnapshot(snapshot);
    },
    async updateThesis(coreThesis, audiencePromise) {
      snapshot = {
        ...snapshot,
        thesis: { ...snapshot.thesis, coreThesis, audiencePromise, status: "draft" },
        narrative: { ...snapshot.narrative, status: "draft" },
        scriptStatus: "draft",
      };
      return cloneSnapshot(snapshot);
    },
    async updateArgument(argumentId, content) {
      snapshot = {
        ...snapshot,
        thesis: {
          ...snapshot.thesis,
          status: "draft",
          arguments: snapshot.thesis.arguments.map((argument) =>
            argument.id === argumentId ? { ...argument, content } : argument,
          ),
        },
        narrative: { ...snapshot.narrative, status: "draft" },
        scriptStatus: "draft",
      };
      return cloneSnapshot(snapshot);
    },
    async updateBeat(beatId, patch) {
      snapshot = {
        ...snapshot,
        narrative: {
          ...snapshot.narrative,
          status: "draft",
          beats: snapshot.narrative.beats.map((beat) =>
            beat.id === beatId ? { ...beat, ...patch } : beat,
          ),
        },
        scriptStatus: "draft",
      };
      return cloneSnapshot(snapshot);
    },
    async updateSegment(segmentId, patch) {
      snapshot = {
        ...snapshot,
        scriptStatus: "draft",
        segments: snapshot.segments.map((segment) =>
          segment.id === segmentId ? { ...segment, ...patch } : segment,
        ),
      };
      return cloneSnapshot(snapshot);
    },
    async approveStage(stage: ScriptStage) {
      if (
        stage === "thesis" &&
        (!snapshot.thesis.coreThesis.trim() || !snapshot.thesis.audiencePromise.trim())
      ) {
        throw new Error("请先填写核心观点和观众价值。");
      }
      if (stage === "narrative" && snapshot.thesis.status !== "approved") {
        throw new Error("请先审核通过观点与论证阶段。");
      }
      if (
        stage === "narrative" &&
        snapshot.narrative.beats.some(
          (beat) =>
            !beat.purpose.trim() ||
            !beat.transition.trim() ||
            !beat.emotionalIntent.trim(),
        )
      ) {
        throw new Error("请补齐每个 Beat 的叙事目的、段落衔接和情绪意图。");
      }
      if (stage === "script" && snapshot.narrative.status !== "approved") {
        throw new Error("请先审核通过叙事设计阶段。");
      }
      if (
        stage === "script" &&
        snapshot.segments.some(
          (segment) =>
            !segment.narration.trim() ||
            !segment.shotRequest.narrativePurpose.trim() ||
            !segment.shotRequest.visualIntent.trim() ||
            !segment.shotRequest.mustShow.trim(),
        )
      ) {
        throw new Error("请补齐每个脚本段落的旁白和镜头需求。");
      }

      if (stage === "thesis") {
        snapshot = { ...snapshot, thesis: { ...snapshot.thesis, status: "approved" } };
      } else if (stage === "narrative") {
        snapshot = { ...snapshot, narrative: { ...snapshot.narrative, status: "approved" } };
      } else {
        snapshot = { ...snapshot, scriptStatus: "approved" };
      }
      recordVersion(
        stage === "thesis"
          ? "观点与论证审核通过"
          : stage === "narrative"
            ? "叙事设计审核通过"
            : "脚本与镜头需求审核通过",
        stage === "thesis"
          ? snapshot.thesis.coreThesis
          : stage === "narrative"
            ? snapshot.narrative.beats.length + " 个 Beat 已确认"
            : snapshot.segments.length + " 个脚本段落已确认",
      );
      return cloneSnapshot(snapshot);
    },
    async rerunSegment(segmentId) {
      const segment = snapshot.segments.find((item) => item.id === segmentId);
      if (!segment) throw new Error("找不到需要重跑的脚本段落。");
      if (snapshot.narrative.status !== "approved") {
        throw new Error("请先审核通过叙事设计阶段。");
      }
      if (segment.draftOptions.length === 0) {
        throw new Error("当前段落没有可用的示例草稿版本。");
      }
      const currentIndex = segment.draftOptions.indexOf(segment.narration);
      const nextIndex = (currentIndex + 1) % segment.draftOptions.length;
      const nextNarration = segment.draftOptions[nextIndex];
      snapshot = {
        ...snapshot,
        scriptStatus: "draft",
        segments: snapshot.segments.map((item) =>
          item.id === segmentId
            ? { ...item, narration: nextNarration, version: item.version + 1 }
            : item,
        ),
      };
      recordVersion(
        "局部重跑脚本段落",
        segment.title + " · 段落版本 v" + (segment.version + 1),
      );
      return cloneSnapshot(snapshot);
    },
  };
}

export const scriptRepository = createMockScriptRepository();
