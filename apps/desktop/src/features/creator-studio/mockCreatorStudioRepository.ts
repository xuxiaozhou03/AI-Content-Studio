import type {
  CreatorAsset,
  CreatorStudioRepository,
  CreatorStudioSnapshot,
  NewCreatorAsset,
  StyleEvidence,
} from "./types";

const initialAssets: CreatorAsset[] = [
  {
    id: "asset-reference-01",
    kind: "reference",
    title: "叙事节奏参考样例",
    creator: "参考创作者 A",
    fileName: "reference-story.mp4",
    rightsNote: "仅用于方法分析；不代表获得二次使用授权。",
    importedAt: "2026-12-20",
    status: "ready_for_analysis",
  },
  {
    id: "asset-practice-01",
    kind: "practice",
    title: "个人作品：城市观察",
    creator: "我自己的作品",
    fileName: "city-observation.mp4",
    rightsNote: "个人原创；可用于个人风格分析。",
    importedAt: "2026-12-22",
    status: "ready_for_analysis",
  },
  {
    id: "asset-practice-02",
    kind: "practice",
    title: "个人作品：消费话题",
    creator: "我自己的作品",
    fileName: "consumer-topic.mp4",
    rightsNote: "个人原创；可用于个人风格分析。",
    importedAt: "2026-12-26",
    status: "ready_for_analysis",
  },
];

const initialEvidence: StyleEvidence[] = [
  {
    id: "evidence-01",
    dimension: "thinking",
    summary: "先给出明确判断，再用具体案例拆解原因。",
    sourceAssetId: "asset-practice-01",
    sourceExcerpt: "开场先提出判断，随后用一个可观察的城市现象支撑观点。",
    confidence: 0.86,
    applicability: "观点型视频；需要有可核验的案例支撑。",
    reviewStatus: "accepted",
    reviewNote: "符合我希望的观点表达方式。",
  },
  {
    id: "evidence-02",
    dimension: "narrative",
    summary: "开场直接提出反常识问题，减少背景铺垫。",
    sourceAssetId: "asset-reference-01",
    sourceExcerpt: "参考样例以一个与常识预期相反的问题开启叙事。",
    confidence: 0.91,
    applicability: "可作为叙事方法参考，不自动成为个人风格规则。",
    reviewStatus: "pending",
  },
  {
    id: "evidence-03",
    dimension: "素材选择",
    summary: "抽象观点优先搭配真实环境和行为细节。",
    sourceAssetId: "asset-practice-02",
    sourceExcerpt: "解释消费行为时，使用真实门店、商品和人物动作作为视觉证据。",
    confidence: 0.82,
    applicability: "观点需要具象化时；素材必须与论点相关。",
    reviewStatus: "accepted",
    reviewNote: "保留这个方向，但不要为了画面感牺牲事实准确性。",
  },
  {
    id: "evidence-04",
    dimension: "visual",
    summary: "偏好稳定构图和中近景，少用无叙事目的的炫技运镜。",
    sourceAssetId: "asset-practice-01",
    sourceExcerpt: "关键解释段落主要使用稳定中近景和有信息量的环境镜头。",
    confidence: 0.78,
    applicability: "解释性段落；情绪段落可另行调整。",
    reviewStatus: "pending",
  },
  {
    id: "evidence-05",
    dimension: "audio",
    summary: "旁白关键判断前保留短暂停顿。",
    sourceAssetId: "asset-practice-02",
    sourceExcerpt: "关键结论前出现明显停顿，为观点强调留出空间。",
    confidence: 0.73,
    applicability: "观点转折和结论句；不应机械套用到每句话。",
    reviewStatus: "pending",
  },
  {
    id: "evidence-06",
    dimension: "editing",
    summary: "论证段落保持相对完整，信息转折处再加快切换。",
    sourceAssetId: "asset-reference-01",
    sourceExcerpt: "参考作品在论证中保持镜头稳定，在信息转折处提高切换密度。",
    confidence: 0.88,
    applicability: "作为节奏设计参考，需结合个人作品验证。",
    reviewStatus: "pending",
  },
  {
    id: "evidence-07",
    dimension: "thinking",
    summary: "另一个个人作品也先亮出判断，再展开原因分析。",
    sourceAssetId: "asset-practice-02",
    sourceExcerpt: "作品开头提出对消费现象的判断，之后再逐层解释形成原因。",
    confidence: 0.79,
    applicability: "观点型内容；需结合选题和受众判断是否适用。",
    reviewStatus: "pending",
  },
];

let generatedId = 0;

function nextId(prefix: string): string {
  generatedId += 1;
  return `${prefix}-${generatedId}`;
}

const initialSnapshot: CreatorStudioSnapshot = {
  assets: initialAssets,
  evidence: initialEvidence,
  hypotheses: [
    {
      id: "hypothesis-01",
      dimension: "thinking",
      statement: "观点型内容倾向于先给判断，再用具体案例建立论证。",
      evidenceIds: ["evidence-01"],
      sourceAssetIds: ["asset-practice-01"],
      status: "candidate",
    },
    {
      id: "hypothesis-02",
      dimension: "素材选择",
      statement: "倾向用真实环境与行为细节把抽象观点具象化。",
      evidenceIds: ["evidence-03"],
      sourceAssetIds: ["asset-practice-02"],
      status: "candidate",
    },
  ],
  feedback: [],
  version: 1,
  versionHistory: [
    { version: 1, label: "初始示例档案", detail: "由示例作品与待审核证据构成；不是实际用户分析结果。" },
  ],
};

function cloneSnapshot(snapshot: CreatorStudioSnapshot): CreatorStudioSnapshot {
  return structuredClone(snapshot);
}

export function createMockCreatorStudioRepository(): CreatorStudioRepository {
  let snapshot = cloneSnapshot(initialSnapshot);
  return {
    async getSnapshot() {
      return cloneSnapshot(snapshot);
    },
    async addAsset(input: NewCreatorAsset) {
      const asset: CreatorAsset = {
        ...input,
        id: nextId("creator-event"),
        importedAt: new Date().toISOString().slice(0, 10),
        status: "metadata_only",
      };
      snapshot = { ...snapshot, assets: [asset, ...snapshot.assets] };
      return cloneSnapshot(snapshot);
    },
    async reviewEvidence(evidenceId, decision, reason) {
      const evidence = snapshot.evidence.find((item) => item.id === evidenceId);
      if (!evidence) throw new Error("找不到对应的风格证据。");
      const sourceAsset = snapshot.assets.find((asset) => asset.id === evidence.sourceAssetId);
      if (!sourceAsset) throw new Error("证据引用的来源作品不存在。");
      if (!reason.trim()) throw new Error("请填写审核原因，便于追溯这次判断。");

      snapshot = {
        ...snapshot,
        evidence: snapshot.evidence.map((item) =>
          item.id === evidenceId
            ? { ...item, reviewStatus: decision, reviewNote: reason.trim() }
            : item,
        ),
        feedback: [
          {
            id: nextId("creator-event"),
            evidenceId,
            decision,
            reason: reason.trim(),
            createdAt: new Date().toISOString(),
          },
          ...snapshot.feedback,
        ],
      };

      if (decision === "accepted" && sourceAsset.kind === "practice") {
        const existing = snapshot.hypotheses.find(
          (item) => item.dimension === evidence.dimension && item.status === "candidate",
        );
        if (existing) {
          snapshot = {
            ...snapshot,
            hypotheses: snapshot.hypotheses.map((item) =>
              item.id === existing.id
                ? {
                    ...item,
                    evidenceIds: [...new Set([...item.evidenceIds, evidence.id])],
                    sourceAssetIds: [...new Set([...item.sourceAssetIds, sourceAsset.id])],
                  }
                : item,
            ),
          };
        } else {
          snapshot = {
            ...snapshot,
            hypotheses: [
              {
                id: nextId("creator-event"),
                dimension: evidence.dimension,
                statement: evidence.summary,
                evidenceIds: [evidence.id],
                sourceAssetIds: [sourceAsset.id],
                status: "candidate",
              },
              ...snapshot.hypotheses,
            ],
          };
        }
      }

      if (decision === "rejected") {
        const candidateIds = new Set(
          snapshot.hypotheses
            .filter((item) => item.dimension === evidence.dimension && item.status === "candidate")
            .map((item) => item.id),
        );
        snapshot = {
          ...snapshot,
          hypotheses: snapshot.hypotheses.flatMap((item) => {
            if (!candidateIds.has(item.id)) return [item];
            const acceptedEvidence = item.evidenceIds.filter((id) =>
              snapshot.evidence.some(
                (candidate) =>
                  candidate.id === id && candidate.reviewStatus === "accepted",
              ),
            );
            if (acceptedEvidence.length === 0) return [];
            const sourceAssetIds = acceptedEvidence
              .map(
                (id) => snapshot.evidence.find((candidate) => candidate.id === id)?.sourceAssetId,
              )
              .filter((id): id is string => Boolean(id));
            const remainingEvidence = snapshot.evidence.find(
              (candidate) => candidate.id === acceptedEvidence[0],
            );
            return [
              {
                ...item,
                statement: remainingEvidence?.summary ?? item.statement,
                evidenceIds: acceptedEvidence,
                sourceAssetIds: [...new Set(sourceAssetIds)],
              },
            ];
          }),
        };
      }

      return cloneSnapshot(snapshot);
    },
    async promoteHypothesis(hypothesisId) {
      const hypothesis = snapshot.hypotheses.find((item) => item.id === hypothesisId);
      if (!hypothesis) throw new Error("找不到对应的风格假设。");
      const supportingEvidence = hypothesis.evidenceIds.flatMap((id) => {
        const evidence = snapshot.evidence.find((item) => item.id === id);
        return evidence ? [evidence] : [];
      });
      const supportingAssets = supportingEvidence.flatMap((item) => {
        const asset = snapshot.assets.find((candidate) => candidate.id === item.sourceAssetId);
        return asset ? [asset] : [];
      });
      const distinctPracticeAssets = new Set(
        supportingAssets.filter((asset) => asset.kind === "practice").map((asset) => asset.id),
      );
      if (
        distinctPracticeAssets.size < 2 ||
        supportingEvidence.length !== hypothesis.evidenceIds.length ||
        supportingAssets.length !== supportingEvidence.length ||
        supportingEvidence.some((item) => item.reviewStatus !== "accepted") ||
        supportingAssets.some((asset) => asset.kind !== "practice")
      ) {
        throw new Error("至少需要来自两份不同个人作品、且均已采纳的证据，才能确认稳定规则。");
      }
      snapshot = {
        ...snapshot,
        hypotheses: snapshot.hypotheses.map((item) =>
          item.id === hypothesisId ? { ...item, status: "stable" } : item,
        ),
        version: snapshot.version + 1,
        versionHistory: [
          {
            version: snapshot.version + 1,
            label: "确认个人风格规则",
            detail: hypothesis.statement,
          },
          ...snapshot.versionHistory,
        ],
      };
      return cloneSnapshot(snapshot);
    },
  };
}

export const creatorStudioRepository = createMockCreatorStudioRepository();
