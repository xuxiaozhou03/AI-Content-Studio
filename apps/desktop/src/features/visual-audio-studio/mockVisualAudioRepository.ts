import type { ScriptDocument } from "../script-studio/model";
import type {
  AudioDirection,
  DirectionLayer,
  SceneDirection,
  VisualAudioRepository,
  VisualAudioSnapshot,
  VisualDirection,
} from "./types";
import { createSceneDirection } from "./types";

const initialVisual: VisualDirection = {
  mood: "真实、克制、有观察感；避免过度广告化和刻意煽情。",
  palette: "自然中性色为主，保留环境本身的色彩，不统一套重滤镜。",
  lighting: "优先使用真实环境光；室内暗部保留必要细节。",
  composition: "解释观点时以稳定中近景为主，环境全景用于建立空间关系。",
  cameraMovement: "以固定机位和轻微跟随为主；运动必须有叙事目的。",
  shotRhythm: "论证段落保持完整，信息转折处再提高镜头切换密度。",
  visualRules: "画面必须补充信息或情绪，不使用无关空镜填时长。",
};

const initialAudio: AudioDirection = {
  narrationTone: "自然、清晰、有判断力；像在解释一个自己认真想过的问题。",
  musicIntent: "音乐只建立情绪和段落层次，不替代旁白表达观点。",
  musicEnergy: "开场低到中能量，论证段落稳定，结尾适度收束。",
  soundEffects: "只保留有明确动作来源或空间信息的环境声与音效。",
  silenceStrategy: "关键判断前后保留短暂停顿；不以音乐填满所有空白。",
  mixPolicy: "旁白优先；音乐在语言出现时自动让位，避免过度压缩和响度堆叠。",
};

function cloneSnapshot(snapshot: VisualAudioSnapshot): VisualAudioSnapshot {
  return structuredClone(snapshot);
}

function createInitialSnapshot(document: ScriptDocument | null): VisualAudioSnapshot {
  return {
    scriptTitle: document?.brief.title || null,
    scriptTopic: document?.brief.topic || null,
    visual: { ...initialVisual },
    audio: { ...initialAudio },
    scenes: document ? document.segments.map(createSceneDirection) : [],
    visualStatus: "draft",
    audioStatus: "draft",
    scenesStatus: "draft",
    version: 1,
    history: [
      {
        version: 1,
        label: document ? "视听方向草稿已建立" : "等待脚本",
        detail: document
          ? "根据当前脚本段落建立映射；素材与音频资产尚未接入。"
          : "请先在脚本与分镜中生成脚本，再建立段落级视听映射。",
      },
    ],
  };
}

export function createMockVisualAudioRepository(
  initialDocument: ScriptDocument | null = null,
): VisualAudioRepository {
  let snapshot = createInitialSnapshot(initialDocument);
  let currentDocument = initialDocument;

  function recordVersion(label: string, detail: string) {
    const nextVersion = snapshot.version + 1;
    snapshot = {
      ...snapshot,
      version: nextVersion,
      history: [{ version: nextVersion, label, detail }, ...snapshot.history],
    };
  }

  function mapUpdatedScenes(document: ScriptDocument | null): SceneDirection[] {
    if (!document) return [];

    return document.segments.map((segment) => {
      const existing = snapshot.scenes.find((scene) => scene.sourceSegmentId === segment.id);
      if (!existing) return createSceneDirection(segment);

      return {
        ...existing,
        sourceSegmentTitle: segment.title,
        narration: segment.narration,
        durationSeconds: segment.durationSeconds,
        shotRequest: segment.shotRequest,
      };
    });
  }

  return {
    async getSnapshot() {
      return cloneSnapshot(snapshot);
    },
    async setScriptDocument(document) {
      if (JSON.stringify(currentDocument) === JSON.stringify(document)) {
        return cloneSnapshot(snapshot);
      }

      currentDocument = document;
      snapshot = {
        ...snapshot,
        scriptTitle: document?.brief.title || null,
        scriptTopic: document?.brief.topic || null,
        scenes: mapUpdatedScenes(document),
        scenesStatus: "draft",
      };
      const detail = document
        ? document.segments.length + " 个脚本段落已同步；场景审核已重置。"
        : "上游脚本已清空，场景映射已失效。";
      recordVersion("脚本内容更新", detail);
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
        if (Object.values(snapshot.visual).some((value) => !value.trim())) {
          throw new Error("请补齐全部视觉方向字段。");
        }
        snapshot = { ...snapshot, visualStatus: "approved" };
      } else if (layer === "audio") {
        if (Object.values(snapshot.audio).some((value) => !value.trim())) {
          throw new Error("请补齐全部声音方向字段。");
        }
        snapshot = { ...snapshot, audioStatus: "approved" };
      } else {
        if (!snapshot.scenes.length) {
          throw new Error("请先完成脚本与分镜并生成脚本段落。");
        }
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
            : snapshot.scenes.length + " 个脚本段落已确认";
      recordVersion(label, detail);
      return cloneSnapshot(snapshot);
    },
  };
}
