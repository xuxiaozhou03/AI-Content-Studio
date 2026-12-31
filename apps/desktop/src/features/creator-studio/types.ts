export const STYLE_DIMENSIONS = [
  { id: "thinking", label: "观点与思考", description: "立场、独特判断、论证与反驳方式。" },
  { id: "narrative", label: "叙事与语言", description: "Hook、信息释放、转折、语气与表达密度。" },
  { id: "assets", label: "素材选择", description: "素材类型、人物/环境/细节及其叙事用途。" },
  { id: "visual", label: "画面与镜头语言", description: "景别、构图、运镜、光线、色彩与镜头时长。" },
  { id: "audio", label: "音频与声音设计", description: "旁白、音乐、音效、停顿与声画关系。" },
  { id: "editing", label: "整体剪辑与节奏", description: "切换频率、信息密度、快慢变化与视听协同。" },
] as const;

export type StyleDimensionId = (typeof STYLE_DIMENSIONS)[number]["id"];
export type CreatorSourceKind = "reference" | "practice";
export type EvidenceReviewStatus = "pending" | "accepted" | "rejected";

export interface CreatorAsset {
  id: string;
  kind: CreatorSourceKind;
  title: string;
  creator: string;
  fileName: string;
  rightsNote: string;
  importedAt: string;
  status: "metadata_only" | "ready_for_analysis";
}

export interface StyleEvidence {
  id: string;
  dimension: StyleDimensionId;
  summary: string;
  sourceAssetId: string;
  sourceExcerpt: string;
  confidence: number;
  applicability: string;
  reviewStatus: EvidenceReviewStatus;
  reviewNote?: string;
}

export interface StyleHypothesis {
  id: string;
  dimension: StyleDimensionId;
  statement: string;
  evidenceIds: string[];
  sourceAssetIds: string[];
  status: "candidate" | "stable";
}

export interface FeedbackEvent {
  id: string;
  evidenceId: string;
  decision: "accepted" | "rejected";
  reason: string;
  createdAt: string;
}

export interface CreatorStudioSnapshot {
  assets: CreatorAsset[];
  evidence: StyleEvidence[];
  hypotheses: StyleHypothesis[];
  feedback: FeedbackEvent[];
  version: number;
  versionHistory: { version: number; label: string; detail: string }[];
}

export interface NewCreatorAsset {
  kind: CreatorSourceKind;
  title: string;
  creator: string;
  fileName: string;
  rightsNote: string;
}

export interface CreatorStudioRepository {
  getSnapshot(): Promise<CreatorStudioSnapshot>;
  addAsset(asset: NewCreatorAsset): Promise<CreatorStudioSnapshot>;
  reviewEvidence(
    evidenceId: string,
    decision: "accepted" | "rejected",
    reason: string,
  ): Promise<CreatorStudioSnapshot>;
  promoteHypothesis(hypothesisId: string): Promise<CreatorStudioSnapshot>;
}
