import type {
  DirectionLayer,
  VisualAudioRepository,
  VisualAudioSnapshot,
} from "./types";

const initialSnapshot: VisualAudioSnapshot = {
  visual: {
    mood: "真实、克制、有观察感；避免过度广告化和刻意煽情。",
    palette: "自然中性色为主，保留环境本身的色彩，不统一套重滤镜。",
    lighting: "优先使用真实环境光；室内暗部保留必要细节。",
    composition: "解释观点时以稳定中近景为主，环境全景用于建立空间关系。",
    cameraMovement: "以固定机位和轻微跟随为主；运动必须有叙事目的。",
    shotRhythm: "论证段落保持完整，信息转折处再提高镜头切换密度。",
    visualRules: "画面必须补充信息或情绪，不使用无关空镜填时长。",
  },
  audio: {
    narrationTone: "自然、清晰、有判断力；像在解释一个自己认真想过的问题。",
    musicIntent: "音乐只建立情绪和段落层次，不替代旁白表达观点。",
    musicEnergy: "开场低到中能量，论证段落稳定，结尾适度收束。",
    soundEffects: "只保留有明确动作来源或空间信息的环境声与音效。",
    silenceStrategy: "关键判断前后保留短暂停顿；不以音乐填满所有空白。",
    mixPolicy: "旁白优先；音乐在语言出现时自动让位，避免过度压缩和响度堆叠。",
  },
  scenes: [
    {
      id: "direction-scene-01",
      sourceSegmentId: "segment-01",
      sourceSegmentTitle: "开场：空间多，为什么还是不好用？",
      visualTreatment: "空间全景建立外观，再切入人经过、短暂停留的中景，形成反差。",
      audioCue: "开场环境声先出现，旁白进入后音乐轻铺底，不做强情绪冲击。",
      timingNote: "开场约 8–12 秒；反差建立后留出短暂停顿。",
    },
    {
      id: "direction-scene-02",
      sourceSegmentId: "segment-02",
      sourceSegmentTitle: "观点：从“有没有”到“好不好用”",
      visualTreatment: "稳定中景观察不同人群使用同一空间，避免纯建筑空镜。",
      audioCue: "旁白清楚呈现核心判断，判断句前略留空，音乐降低存在感。",
      timingNote: "核心观点句完整呈现，不在关键词中间切镜。",
    },
    {
      id: "direction-scene-03",
      sourceSegmentId: "segment-03",
      sourceSegmentTitle: "论证：抵达、停留与使用边界",
      visualTreatment: "按抵达路径、停留行为、设施使用切换；画面需能验证旁白。",
      audioCue: "使用真实环境声提示空间变化；转入管理边界时音乐保持克制。",
      timingNote: "每个论据至少给出一个可辨认的视觉证据。",
    },
    {
      id: "direction-scene-04",
      sourceSegmentId: "segment-04",
      sourceSegmentTitle: "收束：把评价标准还给日常生活",
      visualTreatment: "回到自然发生的日常活动，以人物动作结束，不用宏大航拍收尾。",
      audioCue: "音乐逐渐收束，结尾保留自然环境声和短暂停顿。",
      timingNote: "结尾约 5 秒；最后一句后不要立即硬切。",
    },
  ],
  visualStatus: "draft",
  audioStatus: "draft",
  scenesStatus: "draft",
  version: 1,
  history: [
    {
      version: 1,
      label: "视听方向示例",
      detail: "根据示例脚本建立的视听方案；未关联真实素材或音乐资产。",
    },
  ],
};

function cloneSnapshot(snapshot: VisualAudioSnapshot): VisualAudioSnapshot {
  return structuredClone(snapshot);
}

export function createMockVisualAudioRepository(): VisualAudioRepository {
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
    async updateVisual(patch) {
      snapshot = {
        ...snapshot,
        visual: { ...snapshot.visual, ...patch },
        visualStatus: "draft",
        scenesStatus: "draft",
      };
      return cloneSnapshot(snapshot);
    },
    async updateAudio(patch) {
      snapshot = {
        ...snapshot,
        audio: { ...snapshot.audio, ...patch },
        audioStatus: "draft",
        scenesStatus: "draft",
      };
      return cloneSnapshot(snapshot);
    },
    async updateScene(sceneId, patch) {
      snapshot = {
        ...snapshot,
        scenes: snapshot.scenes.map((scene) =>
          scene.id === sceneId ? { ...scene, ...patch } : scene,
        ),
        scenesStatus: "draft",
      };
      return cloneSnapshot(snapshot);
    },
    async approveLayer(layer: DirectionLayer) {
      if (layer === "visual") {
        const values = Object.values(snapshot.visual);
        if (values.some((value) => !value.trim())) {
          throw new Error("请补齐全部视觉方向字段。");
        }
        snapshot = { ...snapshot, visualStatus: "approved" };
      } else if (layer === "audio") {
        const values = Object.values(snapshot.audio);
        if (values.some((value) => !value.trim())) {
          throw new Error("请补齐全部声音方向字段。");
        }
        snapshot = { ...snapshot, audioStatus: "approved" };
      } else {
        if (snapshot.visualStatus !== "approved" || snapshot.audioStatus !== "approved") {
          throw new Error("请先分别审核通过视觉方向和声音方向。");
        }
        if (
          snapshot.scenes.some(
            (scene) =>
              !scene.visualTreatment.trim() ||
              !scene.audioCue.trim() ||
              !scene.timingNote.trim(),
          )
        ) {
          throw new Error("请补齐每个场景的画面处理、声音提示和节奏说明。");
        }
        snapshot = { ...snapshot, scenesStatus: "approved" };
      }

      const label =
        layer === "visual"
          ? "视觉方向审核通过"
          : layer === "audio"
            ? "声音方向审核通过"
            : "场景视听映射审核通过";
      const detail =
        layer === "visual"
          ? snapshot.visual.mood
          : layer === "audio"
            ? snapshot.audio.narrationTone
            : snapshot.scenes.length + " 个场景已确认";
      recordVersion(label, detail);
      return cloneSnapshot(snapshot);
    },
  };
}

export const visualAudioRepository = createMockVisualAudioRepository();
