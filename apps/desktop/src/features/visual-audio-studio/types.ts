import type { ScriptDocument, ScriptSegment } from "../script-studio/model";

export type DirectionLayer = "visual" | "audio" | "scenes";
export type DirectionReviewStatus = "draft" | "approved";

export interface VisualDirection {
  mood: string;
  palette: string;
  lighting: string;
  composition: string;
  cameraMovement: string;
  shotRhythm: string;
  visualRules: string;
}

export interface AudioDirection {
  narrationTone: string;
  musicIntent: string;
  musicEnergy: string;
  soundEffects: string;
  silenceStrategy: string;
  mixPolicy: string;
}

export interface SceneDirection {
  id: string;
  sourceSegmentId: string;
  sourceSegmentTitle: string;
  narration: string;
  durationSeconds: number;
  shotRequest: string;
  visualTreatment: string;
  audioCue: string;
  timingNote: string;
}

export interface DirectionHistoryEntry {
  version: number;
  label: string;
  detail: string;
}

export interface VisualAudioSnapshot {
  scriptTitle: string | null;
  scriptTopic: string | null;
  visual: VisualDirection;
  audio: AudioDirection;
  scenes: SceneDirection[];
  visualStatus: DirectionReviewStatus;
  audioStatus: DirectionReviewStatus;
  scenesStatus: DirectionReviewStatus;
  version: number;
  history: DirectionHistoryEntry[];
}

export interface VisualAudioRepository {
  getSnapshot(): Promise<VisualAudioSnapshot>;
  setScriptDocument(document: ScriptDocument | null): Promise<VisualAudioSnapshot>;
  updateVisual(patch: Partial<VisualDirection>): Promise<VisualAudioSnapshot>;
  updateAudio(patch: Partial<AudioDirection>): Promise<VisualAudioSnapshot>;
  updateScene(
    sceneId: string,
    patch: Pick<SceneDirection, "visualTreatment" | "audioCue" | "timingNote">,
  ): Promise<VisualAudioSnapshot>;
  approveLayer(layer: DirectionLayer): Promise<VisualAudioSnapshot>;
}

export function createSceneDirection(segment: ScriptSegment): SceneDirection {
  return {
    id: "direction-" + segment.id,
    sourceSegmentId: segment.id,
    sourceSegmentTitle: segment.title,
    narration: segment.narration,
    durationSeconds: segment.durationSeconds,
    shotRequest: segment.shotRequest,
    visualTreatment:
      "围绕镜头需求规划画面：" + segment.shotRequest + " 待选择并核验真实素材。",
    audioCue:
      "旁白：" + segment.narration + " 音乐与环境声需服务本段表达，当前尚未绑定音频资产。",
    timingNote:
      "脚本预估时长 " + segment.durationSeconds +
      " 秒；需根据实际素材和旁白录制重新校准。",
  };
}
