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
  updateVisual(patch: Partial<VisualDirection>): Promise<VisualAudioSnapshot>;
  updateAudio(patch: Partial<AudioDirection>): Promise<VisualAudioSnapshot>;
  updateScene(
    sceneId: string,
    patch: Pick<SceneDirection, "visualTreatment" | "audioCue" | "timingNote">,
  ): Promise<VisualAudioSnapshot>;
  approveLayer(layer: DirectionLayer): Promise<VisualAudioSnapshot>;
}
