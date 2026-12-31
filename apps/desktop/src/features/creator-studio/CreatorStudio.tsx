import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownToLine,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  FileVideo,
  Fingerprint,
  History,
  Layers3,
  Plus,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Upload,
  X,
} from "lucide-react";
import { creatorStudioRepository } from "./mockCreatorStudioRepository";
import type { CreatorStudioRepository } from "./types";
import {
  STYLE_DIMENSIONS,
  type CreatorSourceKind,
  type CreatorStudioSnapshot,
  type StyleEvidence,
} from "./types";

const dimensionLabel = (id: string) =>
  STYLE_DIMENSIONS.find((dimension) => dimension.id === id)?.label ?? id;

function SourceTag({ kind }: { kind: CreatorSourceKind }) {
  return (
    <span className={kind === "reference" ? "source-tag reference" : "source-tag practice"}>
      {kind === "reference" ? "参考学习" : "个人实践"}
    </span>
  );
}

function StatusTag({ status }: { status: StyleEvidence["reviewStatus"] }) {
  const label = status === "accepted" ? "已采纳" : status === "rejected" ? "已拒绝" : "待审核";
  return <span className={`review-tag ${status}`}>{label}</span>;
}

export function CreatorStudio({
  repository = creatorStudioRepository,
}: {
  repository?: CreatorStudioRepository;
}) {
  const [snapshot, setSnapshot] = useState<CreatorStudioSnapshot | null>(null);
  const [selectedEvidenceId, setSelectedEvidenceId] = useState("evidence-04");
  const [filter, setFilter] = useState<"all" | CreatorSourceKind>("all");
  const [showImport, setShowImport] = useState(false);
  const [sourceKind, setSourceKind] = useState<CreatorSourceKind>("practice");
  const [title, setTitle] = useState("");
  const [creator, setCreator] = useState("");
  const [rightsNote, setRightsNote] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [reviewReason, setReviewReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void repository.getSnapshot().then(setSnapshot);
  }, [repository]);

  const selectedEvidence = snapshot?.evidence.find((item) => item.id === selectedEvidenceId);
  const selectedAsset = snapshot?.assets.find(
    (asset) => asset.id === selectedEvidence?.sourceAssetId,
  );
  const visibleEvidence = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.evidence.filter((evidence) => {
      const asset = snapshot.assets.find((item) => item.id === evidence.sourceAssetId);
      return filter === "all" || asset?.kind === filter;
    });
  }, [filter, snapshot]);

  function updateFilter(nextFilter: "all" | CreatorSourceKind) {
    setFilter(nextFilter);
    const nextEvidence = snapshot?.evidence.find((evidence) => {
      if (nextFilter === "all") return true;
      const asset = snapshot.assets.find((item) => item.id === evidence.sourceAssetId);
      return asset?.kind === nextFilter;
    });
    if (nextEvidence) {
      setSelectedEvidenceId(nextEvidence.id);
      setReviewReason(nextEvidence.reviewNote ?? "");
    }
  }

  async function submitImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !selectedFile || !rightsNote.trim()) {
      setError("请填写作品名称、选择文件并说明来源或授权范围。");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const next = await repository.addAsset({
        kind: sourceKind,
        title: title.trim(),
        creator: creator.trim() || (sourceKind === "practice" ? "我自己的作品" : "未填写"),
        fileName: selectedFile.name,
        rightsNote: rightsNote.trim(),
      });
      setSnapshot(next);
      setShowImport(false);
      setTitle("");
      setCreator("");
      setRightsNote("");
      setSelectedFile(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "导入记录创建失败。");
    } finally {
      setBusy(false);
    }
  }

  async function review(decision: "accepted" | "rejected") {
    if (!selectedEvidence) return;
    setBusy(true);
    setError("");
    try {
      const next = await repository.reviewEvidence(
        selectedEvidence.id,
        decision,
        reviewReason,
      );
      setSnapshot(next);
      setReviewReason("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "审核操作失败。");
    } finally {
      setBusy(false);
    }
  }

  async function promote(hypothesisId: string) {
    setBusy(true);
    setError("");
    try {
      setSnapshot(await repository.promoteHypothesis(hypothesisId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "确认规则失败。");
    } finally {
      setBusy(false);
    }
  }

  if (!snapshot) {
    return <div className="creator-loading">正在载入创作者档案…</div>;
  }

  const acceptedCount = snapshot.evidence.filter((item) => item.reviewStatus === "accepted").length;
  const pendingCount = snapshot.evidence.filter(
    (item) => item.reviewStatus === "pending",
  ).length;
  const referenceAssetCount = snapshot.assets.filter(
    (item) => item.kind === "reference",
  ).length;
  const practiceAssetCount = snapshot.assets.filter(
    (item) => item.kind === "practice",
  ).length;

  return (
    <div className="creator-studio">
      <header className="creator-header">
        <div>
          <div className="creator-eyebrow"><Fingerprint size={14} /> CREATOR IDENTITY ENGINE</div>
          <h1>创作者档案</h1>
          <p>让系统理解你的表达方式，但每一项判断都由你审核和决定。</p>
        </div>
        <button
          className="creator-primary-button"
          type="button"
          onClick={() => setShowImport(true)}
        >
          <Plus size={16} /> 导入作品
        </button>
      </header>

      <div className="creator-notice">
        <CircleHelp size={17} />
        <div>
          <strong>参考学习与个人实践分开管理</strong>
          <p>参考作品只提取可借鉴的方法；个人稳定风格必须来自你自己的作品和明确确认。当前显示的是可交互示例数据。</p>
        </div>
      </div>

      <section className="creator-metrics" aria-label="档案概况">
        <div className="creator-metric">
          <span>已导入作品</span>
          <strong>{snapshot.assets.length}</strong>
          <small>
            {referenceAssetCount} 份参考 · {practiceAssetCount} 份个人
          </small>
        </div>
        <div className="creator-metric">
          <span>待审核证据</span>
          <strong>{pendingCount}</strong>
          <small>需要你的判断</small>
        </div>
        <div className="creator-metric">
          <span>已采纳证据</span>
          <strong>{acceptedCount}</strong>
          <small>仍需结合跨作品验证</small>
        </div>
        <div className="creator-metric">
          <span>档案版本</span>
          <strong>v{snapshot.version}</strong>
          <small>稳定规则确认后才升级</small>
        </div>
      </section>

      <section className="creator-section asset-library-section">
        <div className="creator-section-heading">
          <div>
            <span className="creator-kicker">SOURCE LIBRARY</span>
            <h2>作品来源库</h2>
          </div>
          <span className="creator-subtle">原始作品只读 · 来源和授权可追溯</span>
        </div>
        <div className="asset-library-grid">
          {snapshot.assets.map((asset) => (
            <article className="asset-library-card" key={asset.id}>
              <div className="asset-library-card-top">
                <FileVideo size={16} />
                <SourceTag kind={asset.kind} />
              </div>
              <strong>{asset.title}</strong>
              <span>{asset.creator} · {asset.fileName}</span>
              <p>{asset.rightsNote}</p>
              <small>{asset.status === "metadata_only" ? "待解析 · 仅保存元数据" : "示例分析数据已关联"}</small>
            </article>
          ))}
        </div>
      </section>

      <section className="creator-section">
        <div className="creator-section-heading">
          <div>
            <span className="creator-kicker">STYLE DIMENSIONS</span>
            <h2>六维表达画像</h2>
          </div>
          <span className="creator-subtle">证据驱动 · 可追溯 · 可修正</span>
        </div>
        <div className="dimension-grid">
          {STYLE_DIMENSIONS.map((dimension) => {
            const count = snapshot.evidence.filter(
              (item) => item.dimension === dimension.id,
            ).length;
            const accepted = snapshot.evidence.filter(
              (item) => item.dimension === dimension.id && item.reviewStatus === "accepted",
            ).length;
            return (
              <article className="dimension-card" key={dimension.id}>
                <div className="dimension-card-top">
                  <span>{dimension.label}</span>
                  <span>{String(count).padStart(2, "0")}</span>
                </div>
                <p>{dimension.description}</p>
                <div className="dimension-progress">
                  <span
                    style={{
                      width: `${count ? (accepted / count) * 100 : 0}%`,
                    }}
                  />
                </div>
                <small>{accepted} / {count} 项证据已采纳</small>
              </article>
            );
          })}
        </div>
      </section>

      <div className="creator-content-grid">
        <section className="creator-panel evidence-panel">
          <div className="creator-section-heading compact">
            <div>
              <span className="creator-kicker">TRACEABLE SIGNALS</span>
              <h2>风格证据</h2>
            </div>
            <div className="creator-filter" role="group" aria-label="证据来源筛选">
              <button
                type="button"
                className={filter === "all" ? "selected" : ""}
                onClick={() => updateFilter("all")}
              >
                全部
              </button>
              <button
                type="button"
                className={filter === "reference" ? "selected" : ""}
                onClick={() => updateFilter("reference")}
              >
                参考
              </button>
              <button
                type="button"
                className={filter === "practice" ? "selected" : ""}
                onClick={() => updateFilter("practice")}
              >
                个人
              </button>
            </div>
          </div>
          <div className="evidence-list">
            {visibleEvidence.map((evidence) => {
              const asset = snapshot.assets.find((item) => item.id === evidence.sourceAssetId);
              return (
                <button
                  type="button"
                  className={
                    selectedEvidenceId === evidence.id
                      ? "evidence-item selected"
                      : "evidence-item"
                  }
                  key={evidence.id}
                  onClick={() => {
                    setSelectedEvidenceId(evidence.id);
                    setReviewReason(evidence.reviewNote ?? "");
                    setError("");
                  }}
                >
                  <div className="evidence-item-top">
                    <span>{dimensionLabel(evidence.dimension)}</span>
                    <StatusTag status={evidence.reviewStatus} />
                  </div>
                  <strong>{evidence.summary}</strong>
                  <div className="evidence-item-bottom">
                    <SourceTag kind={asset?.kind ?? "practice"} />
                    <span>置信度 {Math.round(evidence.confidence * 100)}%</span>
                    <ChevronRight size={14} />
                  </div>
                </button>
              );
            })}
            {visibleEvidence.length === 0 && <p className="creator-empty">当前来源暂无证据。</p>}
          </div>
        </section>

        <section className="creator-panel evidence-detail">
          <div className="creator-section-heading compact">
            <div>
              <span className="creator-kicker">EVIDENCE REVIEW</span>
              <h2>证据审核</h2>
            </div>
            <ShieldCheck size={18} />
          </div>
          {selectedEvidence && selectedAsset ? (
            <>
              <div className="detail-title-row">
                <h3>{selectedEvidence.summary}</h3>
                <StatusTag status={selectedEvidence.reviewStatus} />
              </div>
              <div className="detail-source">
                <SourceTag kind={selectedAsset.kind} />
                <span>{selectedAsset.title}</span>
                <span>·</span>
                <span>{selectedAsset.fileName}</span>
              </div>
              <div className="detail-block">
                <label>来源片段 / 分析依据</label>
                <p>“{selectedEvidence.sourceExcerpt}”</p>
              </div>
              <div className="detail-block">
                <label>适用范围与限制</label>
                <p>{selectedEvidence.applicability}</p>
              </div>
              <div className="detail-confidence">
                <span>模型置信度</span>
                <strong>{Math.round(selectedEvidence.confidence * 100)}%</strong>
              </div>
              <label className="review-reason-label" htmlFor="review-reason">审核原因（必填，形成反馈记录）</label>
              <textarea
                id="review-reason"
                value={reviewReason}
                onChange={(event) => setReviewReason(event.target.value)}
                placeholder="例如：判断准确，但只适用于观点型视频；或这是项目限制，不代表长期偏好。"
                rows={3}
              />
              {selectedAsset.kind === "reference" && (
                <p className="reference-boundary">参考作品的采纳只会进入参考方法库，不会写入你的个人风格规则。</p>
              )}
              <div className="review-actions">
                <button
                  type="button"
                  className="reject-button"
                  disabled={
                    busy ||
                    selectedEvidence.reviewStatus === "rejected" ||
                    !reviewReason.trim()
                  }
                  onClick={() => void review("rejected")}
                >
                  <ThumbsDown size={14} /> 拒绝判断
                </button>
                <button
                  type="button"
                  className="accept-button"
                  disabled={
                    busy ||
                    selectedEvidence.reviewStatus === "accepted" ||
                    !reviewReason.trim()
                  }
                  onClick={() => void review("accepted")}
                >
                  <ThumbsUp size={14} />
                  {selectedAsset.kind === "reference"
                    ? "采纳为参考方法"
                    : "记录为个人偏好候选"}
                </button>
              </div>
            </>
          ) : (
            <p className="creator-empty">选择一项证据以查看依据和审核选项。</p>
          )}
          {error && <p className="creator-error" role="alert">{error}</p>}
        </section>
      </div>

      <div className="creator-bottom-grid">
        <section className="creator-panel hypotheses-panel">
          <div className="creator-section-heading compact">
            <div>
              <span className="creator-kicker">EVOLVING PROFILE</span>
              <h2>个人风格假设</h2>
            </div>
            <Sparkles size={18} />
          </div>
          {snapshot.hypotheses.map((hypothesis) => (
            <div className="hypothesis-item" key={hypothesis.id}>
              <div className="hypothesis-copy">
                <span>
                  {dimensionLabel(hypothesis.dimension)} ·{" "}
                  {hypothesis.status === "stable" ? "稳定规则" : "待验证假设"}
                </span>
                <strong>{hypothesis.statement}</strong>
                <small>
                  {hypothesis.sourceAssetIds.length} 份个人作品 ·{" "}
                  {hypothesis.evidenceIds.length} 项证据
                </small>
              </div>
              {hypothesis.status === "stable" ? (
                <span className="stable-label"><Check size={13} /> 已确认</span>
              ) : (
                <button
                  type="button"
                  className="promote-button"
                  disabled={busy || hypothesis.sourceAssetIds.length < 2}
                  title={hypothesis.sourceAssetIds.length < 2 ? "至少需要两份不同个人作品的证据" : "确认并创建新版本"}
                  onClick={() => void promote(hypothesis.id)}
                >
                  确认为稳定规则
                </button>
              )}
            </div>
          ))}
          <p className="hypothesis-note">单次修改只记录反馈；至少来自两份不同个人作品的证据，且经你明确确认后，才升级为稳定规则。</p>
        </section>

        <section className="creator-panel history-panel">
          <div className="creator-section-heading compact">
            <div>
              <span className="creator-kicker">VERSION CONTROL</span>
              <h2>档案版本</h2>
            </div>
            <History size={18} />
          </div>
          {snapshot.versionHistory.map((entry) => (
            <div className="version-item" key={entry.version}>
              <div className="version-marker"><Clock3 size={13} /></div>
              <div>
                <strong>v{entry.version} · {entry.label}</strong>
                <p>{entry.detail}</p>
              </div>
            </div>
          ))}
        </section>
      </div>

      {showImport && (
        <div className="creator-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowImport(false);
        }}>
          <form className="creator-import-modal" onSubmit={(event) => void submitImport(event)}>
            <div className="modal-heading">
              <div>
                <span className="creator-kicker">ADD CREATOR WORK</span>
                <h2>导入作品</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="关闭"
                onClick={() => setShowImport(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="source-choice" role="group" aria-label="作品来源">
              <button
                type="button"
                className={sourceKind === "practice" ? "selected" : ""}
                onClick={() => setSourceKind("practice")}
              >
                <Fingerprint size={16} /> 我的作品
              </button>
              <button
                type="button"
                className={sourceKind === "reference" ? "selected" : ""}
                onClick={() => setSourceKind("reference")}
              >
                <Layers3 size={16} /> 参考作品
              </button>
            </div>
            <label>
              作品名称
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="例如：我的第一支观点视频"
              />
            </label>
            <label>
              {sourceKind === "practice" ? "创作者" : "参考创作者"}
              <input
                value={creator}
                onChange={(event) => setCreator(event.target.value)}
                placeholder={
                  sourceKind === "practice" ? "默认：我自己的作品" : "填写作者或频道名称"
                }
              />
            </label>
            <label className="file-picker">
              <Upload size={17} />
              <span>{selectedFile ? selectedFile.name : "选择本地视频文件"}</span>
              <input
                type="file"
                accept="video/*"
                onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
              />
            </label>
            <label>
              来源与授权范围
              <textarea
                value={rightsNote}
                onChange={(event) => setRightsNote(event.target.value)}
                rows={2}
                placeholder="说明作品来源、分析许可及是否允许后续使用。"
              />
            </label>
            <p className="import-disclaimer">
              <ArrowDownToLine size={14} />
              当前原型仅保存导入元数据，不会上传文件或执行媒体分析；参考作品的分析许可不等于二次使用许可。
            </p>
            {error && <p className="creator-error" role="alert">{error}</p>}
            <div className="modal-actions">
              <button
                type="button"
                className="modal-cancel"
                onClick={() => setShowImport(false)}
              >
                取消
              </button>
              <button
                type="submit"
                className="creator-primary-button"
                disabled={busy}
              >
                <FileVideo size={15} />
                创建导入记录
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
