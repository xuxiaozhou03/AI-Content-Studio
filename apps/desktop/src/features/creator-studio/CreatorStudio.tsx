import { useState } from "react";
import { ArrowLeft, CircleHelp, ShieldCheck, Sparkles } from "lucide-react";
import {
  getImportedFileFormat,
  initialHypotheses,
  initialSources,
  type DimensionId,
  type HypothesisState,
  type SourceKind,
} from "./model";
import { CreatorHistory } from "./components/CreatorHistory";
import { HypothesisReview } from "./components/HypothesisReview";
import { SourceLibrary } from "./components/SourceLibrary";
import { StyleMap } from "./components/StyleMap";

interface CreatorStudioProps {
  onBack: () => void;
  creatorName?: string;
}

export function CreatorStudio({ onBack, creatorName = "我的创作者档案" }: CreatorStudioProps) {
  const [sources, setSources] = useState(initialSources);
  const [hypotheses, setHypotheses] = useState(initialHypotheses);
  const [sourceKind, setSourceKind] = useState<SourceKind>("practice");
  const [dimension, setDimension] = useState<DimensionId>("thinking");
  const [selectedId, setSelectedId] = useState("sty-01");
  const [feedbackReason, setFeedbackReason] = useState("符合我的长期表达偏好");
  const [activity, setActivity] = useState<string[]>([]);
  const [version, setVersion] = useState(3);

  const selected = hypotheses.find((item) => item.id === selectedId) ?? hypotheses[0];
  const pendingCount = hypotheses.filter((item) => item.state === "hypothesis").length;
  const confirmedCount = hypotheses.filter((item) => item.state === "confirmed").length;

  function recordFeedback(message: string) {
    setActivity((current) => [message, ...current].slice(0, 5));
  }

  function updateHypothesisState(state: HypothesisState, reason: string) {
    if (!selected) return;

    setHypotheses((current) =>
      current.map((item) =>
        item.id === selected.id ? { ...item, state, feedback: reason } : item,
      ),
    );

    if (state === "confirmed") {
      setVersion((current) => current + 1);
      recordFeedback(`确认规则：${selected.title}`);
      return;
    }

    recordFeedback(`拒绝判断：${selected.title}（${reason}）`);
  }

  function recordProjectFeedback(reason: string) {
    if (!selected) return;
    recordFeedback(`项目反馈：${selected.title}（${reason}）`);
  }

  function saveHypothesisEdit(statement: string) {
    if (!selected || !statement.trim()) return;

    setHypotheses((current) =>
      current.map((item) =>
        item.id === selected.id
          ? {
              ...item,
              statement,
              state: "hypothesis",
              feedback: "用户修正，等待再次确认",
            }
          : item,
      ),
    );
    recordFeedback(`修正判断：${selected.title}`);
  }

  function importFiles(files: FileList | null, kind: SourceKind) {
    if (!files?.length) return;

    const added = Array.from(files).map((file, index) => ({
      id: `import-${Date.now()}-${index}`,
      title: file.name,
      creator: kind === "reference" ? "导入的参考作品" : creatorName,
      kind,
      format: getImportedFileFormat(file),
      note: "已加入本次原型会话；文件内容尚未上传或分析。",
    }));
    setSources((current) => [...added, ...current]);
    recordFeedback(`导入 ${added.length} 个${kind === "reference" ? "参考" : "个人"}作品文件`);
  }

  function selectDimension(next: DimensionId) {
    setDimension(next);
    const nextHypothesis = hypotheses.find((item) => item.dimension === next);
    if (nextHypothesis) setSelectedId(nextHypothesis.id);
  }

  return (
    <section className="creator-studio">
      <div className="creator-heading">
        <div>
          <button className="back-link" type="button" onClick={onBack}>
            <ArrowLeft size={15} /> 返回工作台
          </button>
          <div className="eyebrow identity-eyebrow">
            <span className="eyebrow-line" /> CREATOR IDENTITY ENGINE
          </div>
          <h1>{creatorName} · 创作者档案</h1>
          <p>让系统理解你的表达方式，但每一条判断都由你掌控。</p>
        </div>
        <div className="profile-version">
          <span>当前档案版本</span>
          <strong>v1.{version}.0</strong>
          <small>
            <ShieldCheck size={12} /> 本地草稿 · 示例数据
          </small>
        </div>
      </div>

      <div className="identity-notice">
        <Sparkles size={17} />
        <div>
          <strong>参考学习与个人实践，始终分开</strong>
          <p>
            参考作品只用于提取可借鉴的方法；个人规则必须来自你的作品、实际选择或明确确认。
            单次项目要求不会自动成为长期偏好。
          </p>
        </div>
      </div>

      <div className="identity-summary">
        <div>
          <span>作品来源</span>
          <strong>{sources.length}</strong>
          <small>参考与个人作品</small>
        </div>
        <div>
          <span>风格维度</span>
          <strong>06</strong>
          <small>观点、叙事、素材、画面、声音、节奏</small>
        </div>
        <div>
          <span>待确认假设</span>
          <strong>{pendingCount}</strong>
          <small>不会自动升级为规则</small>
        </div>
        <div>
          <span>已确认规则</span>
          <strong>{confirmedCount}</strong>
          <small>由你确认后生效</small>
        </div>
      </div>

      <div className="identity-section-title">
        <div>
          <span className="eyebrow">01 / SOURCES</span>
          <h2>作品来源</h2>
        </div>
        <span className="identity-helper">
          <CircleHelp size={13} /> 来源决定风格判断的归属
        </span>
      </div>
      <SourceLibrary
        sources={sources}
        sourceKind={sourceKind}
        onSourceKindChange={setSourceKind}
        onImportFiles={importFiles}
      />

      <div className="identity-section-title dimension-title">
        <div>
          <span className="eyebrow">02 / STYLE MAP</span>
          <h2>六维风格地图</h2>
        </div>
        <span className="identity-helper">选择维度，检查系统判断及其证据</span>
      </div>
      <StyleMap dimension={dimension} hypotheses={hypotheses} onSelectDimension={selectDimension} />

      <div className="identity-section-title review-title">
        <div>
          <span className="eyebrow">03 / REVIEW & CONTROL</span>
          <h2>判断审核</h2>
        </div>
        <span className="identity-helper">假设 → 反馈 → 确认规则，不做自动升级</span>
      </div>
      <HypothesisReview
        dimension={dimension}
        hypotheses={hypotheses}
        sources={sources}
        selectedId={selected?.id ?? ""}
        feedbackReason={feedbackReason}
        onSelectHypothesis={setSelectedId}
        onFeedbackReasonChange={setFeedbackReason}
        onUpdateState={updateHypothesisState}
        onRecordProjectFeedback={recordProjectFeedback}
        onSaveEdit={saveHypothesisEdit}
      />

      <CreatorHistory version={version} activity={activity} />

      <div className="identity-disclaimer">
        <ShieldCheck size={14} />
        当前为交互原型：风格判断、置信度和版本数据均为模拟样例，不代表真实 AI 分析结果。
      </div>
    </section>
  );
}
