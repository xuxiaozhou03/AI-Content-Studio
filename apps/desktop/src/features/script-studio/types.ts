export type ScriptStage = "thesis" | "narrative" | "script";
export type StageReviewStatus = "draft" | "approved";

export interface CreativeBrief {
  title: string;
  topic: string;
  audience: string;
  targetDuration: string;
  creatorIntent: string;
  constraints: string[];
}

export interface ArgumentNode {
  id: string;
  role: "claim" | "support" | "counterpoint";
  label: string;
  content: string;
}

export interface ThesisDocument {
  coreThesis: string;
  audiencePromise: string;
  arguments: ArgumentNode[];
  status: StageReviewStatus;
}

export interface NarrativeBeat {
  id: string;
  title: string;
  function: string;
  purpose: string;
  transition: string;
  emotionalIntent: string;
}

export interface NarrativePlan {
  beats: NarrativeBeat[];
  status: StageReviewStatus;
}

export interface ShotRequest {
  narrativePurpose: string;
  visualIntent: string;
  mustShow: string;
}

export interface ScriptSegment {
  id: string;
  beatId: string;
  title: string;
  narration: string;
  shotRequest: ShotRequest;
  version: number;
  draftOptions: string[];
}

export interface ScriptHistoryEntry {
  version: number;
  label: string;
  detail: string;
}

export interface ScriptProjectSnapshot {
  brief: CreativeBrief;
  thesis: ThesisDocument;
  narrative: NarrativePlan;
  segments: ScriptSegment[];
  scriptStatus: StageReviewStatus;
  version: number;
  history: ScriptHistoryEntry[];
}

export interface ScriptRepository {
  getSnapshot(): Promise<ScriptProjectSnapshot>;
  updateThesis(coreThesis: string, audiencePromise: string): Promise<ScriptProjectSnapshot>;
  updateArgument(argumentId: string, content: string): Promise<ScriptProjectSnapshot>;
  updateBeat(
    beatId: string,
    patch: Pick<NarrativeBeat, "purpose" | "transition" | "emotionalIntent">,
  ): Promise<ScriptProjectSnapshot>;
  updateSegment(
    segmentId: string,
    patch: Pick<ScriptSegment, "narration" | "shotRequest">,
  ): Promise<ScriptProjectSnapshot>;
  approveStage(stage: ScriptStage): Promise<ScriptProjectSnapshot>;
  rerunSegment(segmentId: string): Promise<ScriptProjectSnapshot>;
}
