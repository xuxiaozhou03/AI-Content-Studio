import { useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  AudioLines,
  Check,
  ChevronRight,
  CircleHelp,
  Clapperboard,
  FileAudio,
  FileImage,
  FileVideo,
  History,
  Lightbulb,
  Plus,
  Quote,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  Upload,
  X,
} from "lucide-react";

type SourceKind = "reference" | "practice";
type HypothesisState = "hypothesis" | "confirmed" | "rejected";
type DimensionId = "thinking" | "narrative" | "assets" | "visual" | "audio" | "editing";

interface WorkSource {
  id: string;
  title: string;
  creator: string;
  kind: SourceKind;
  format: string;
  note: string;
}

interface StyleHypothesis {
  id: string;
  dimension: DimensionId;
  title: string;
  statement: string;
  confidence: number;
  scope: string;
  sourceIds: string[];
  state: HypothesisState;
  feedback?: string;
}

const dimensions: Array<{ id: DimensionId; title: string; subtitle: string; icon: typeof Lightbulb }> = [
  { id: "thinking", title: "观点与思考", subtitle: "立场、判断、论证与反驳", icon: Lightbulb },
  { id: "narrative", title: "叙事与语言", subtitle: "Hook、信息释放、语气与表达密度", icon: Quote },
  { id: "assets", title: "素材选择", subtitle: "素材类型、叙事用途与取舍", icon: FileImage },
  { id: "visual", title: "画面与镜头", subtitle: "景别、构图、光线与镜头运动", icon: Clapperboard },
  { id: "audio", title: "声音设计", subtitle: "旁白、音乐、音效与留白", icon: AudioLines },
  { id: "editing", title: "剪辑与节奏", subtitle: "切换频率、信息密度与视听协同", icon: History },
];

const initialSources: WorkSource[] = [
  {
    id: "ref-01",
    title: "城市观察 · 参考样例",
    creator: "参考创作者 A",
    kind: "reference",
    format: "视频 · 08:24",
    note: "用于学习问题切入与论证组织，不代表个人偏好。",
  },
  {
    id: "ref-02",
    title: "产品拆解 · 参考样例",
    creator: "参考创作者 B",
    kind: "reference",
    format: "视频 · 06:12",
    note: "用于观察画面隐喻和声音节奏。",
  },
  {
    id: "own-01",
    title: "我的第一支作品",
    creator: "个人作品",
    kind: "practice",
    format: "视频 · 03:46",
    note: "个人实践样例，当前仅有人工整理的示例证据。",
  },
  {
    id: "own-02",
    title: "我的第二支作品",
    creator: "个人作品",
    kind: "practice",
    format: "脚本 · 1,280 字",
    note: "个人实践样例，尚未经过真实媒体分析。",
  },
];

const initialHypotheses: StyleHypothesis[] = [
  {
    id: "sty-01",
    dimension: "thinking",
    title: "倾向从常见现象中提出反直觉判断",
    statement: "先呈现一个熟悉的社会/生活现象，再指出被忽略的结构性原因，而不是直接给结论。",
    confidence: 78,
    scope: "观点型视频 · 开场与核心论点",
    sourceIds: ["own-01", "own-02"],
    state: "hypothesis",
  },
  {
    id: "sty-02",
    dimension: "narrative",
    title: "开场先抛出具体问题",
    statement: "用具体场景或问题建立观看动机，避免先用抽象概念铺陈。",
    confidence: 84,
    scope: "短视频 · 开场 15–25 秒",
    sourceIds: ["ref-01", "own-01"],
    state: "hypothesis",
  },
  {
    id: "sty-03",
    dimension: "assets",
    title: "观点段落优先使用真实场景",
    statement: "论证现实问题时，优先寻找人物行为、环境细节或真实记录，而非连续使用装饰性素材。",
    confidence: 66,
    scope: "观点论证段",
    sourceIds: ["own-01"],
    state: "hypothesis",
  },
  {
    id: "sty-04",
    dimension: "visual",
    title: "偏好克制的构图与自然光",
    statement: "人物或主体保持明确，背景不过度复杂；优先保留自然光和真实空间质感。",
    confidence: 61,
    scope: "人物/环境镜头",
    sourceIds: ["ref-02", "own-01"],
    state: "hypothesis",
  },
  {
    id: "sty-05",
    dimension: "audio",
    title: "旁白关键判断前保留停顿",
    statement: "在核心观点前留出短暂停顿，让信息落点更清晰；音乐不持续覆盖所有段落。",
    confidence: 72,
    scope: "旁白与音乐编排",
    sourceIds: ["own-01", "own-02"],
    state: "hypothesis",
  },
  {
    id: "sty-06",
    dimension: "editing",
    title: "信息转折处改变镜头节奏",
    statement: "解释段落保持稳定节奏，在反差、结论或情绪变化处通过镜头长度和声音留白形成强调。",
    confidence: 69,
    scope: "段落转折与收尾",
    sourceIds: ["own-01"],
    state: "hypothesis",
  },
];

const feedbackReasons = [
  "符合我的长期表达偏好",
  "只适用于当前项目",
  "判断不准确",
  "技术或素材限制",
  "版权 / 授权限制",
  "其他原因",
];

function StateLabel({ state }: { state: HypothesisState }) {
  const labels = {
    hypothesis: "待确认假设",
    confirmed: "已确认规则",
    rejected: "已拒绝",
  };
  return <span className={`identity-state ${state}`}>{labels[state]}</span>;
}

export function CreatorStudio({ onBack }: { onBack: () => void }) {
  const [sources, setSources] = useState(initialSources);
  const [hypotheses, setHypotheses] = useState(initialHypotheses);
  const [sourceKind, setSourceKind] = useState<SourceKind>("practice");
  const [dimension, setDimension] = useState<DimensionId>("thinking");
  const [selectedId, setSelectedId] = useState("sty-01");
  const [feedbackReason, setFeedbackReason] = useState(feedbackReasons[0]);
  const [editText, setEditText] = useState("");
  const [editing, setEditing] = useState(false);
  const [activity, setActivity] = useState<string[]>([]);
  const [version, setVersion] = useState(3);
  const fileInput = useRef<HTMLInputElement>(null);

  const selected = hypotheses.find((item) => item.id === selectedId) ?? hypotheses[0];
  const visibleHypotheses = useMemo(
    () => hypotheses.filter((item) => item.dimension === dimension),
    [hypotheses, dimension],
  );
  const visibleSources = sources.filter((item) => item.kind === sourceKind);
  const evidence = selected.sourceIds
    .map((id) => sources.find((source) => source.id === id))
    .filter((source): source is WorkSource => Boolean(source));

  function recordFeedback(message: string) {
    setActivity((current) => [message, ...current].slice(0, 5));
  }

  function updateState(state: HypothesisState) {
    if (!selected) return;
    setHypotheses((current) =>
      current.map((item) =>
        item.id === selected.id
          ? { ...item, state, feedback: feedbackReason }
          : item,
      ),
    );
    if (state === "confirmed") {
      setVersion((current) => current + 1);
      recordFeedback(`确认规则：${selected.title}`);
    } else {
      recordFeedback(`拒绝判断：${selected.title}（${feedbackReason}）`);
    }
  }

  function saveEdit() {
    if (!selected || !editText.trim()) return;
    setHypotheses((current) =>
      current.map((item) =>
        item.id === selected.id
          ? { ...item, statement: editText.trim(), state: "hypothesis", feedback: "用户修正，等待再次确认" }
          : item,
      ),
    );
    recordFeedback(`修正判断：${selected.title}`);
    setEditing(false);
  }

  function importFiles(files: FileList | null) {
    if (!files?.length) return;
    const added = Array.from(files).map((file, index) => ({
      id: `import-${Date.now()}-${index}`,
      title: file.name,
      creator: sourceKind === "reference" ? "导入的参考作品" : "我的作品",
      kind: sourceKind,
      format: file.type.startsWith("audio/") ? "音频文件" : file.type.startsWith("image/") ? "图片文件" : "本地文件",
      note: "已加入本次原型会话；文件内容尚未上传或分析。",
    }));
    setSources((current) => [...added, ...current]);
    recordFeedback(`导入 ${added.length} 个${sourceKind === "reference" ? "参考" : "个人"}作品文件`);
  }

  function setDimensionAndSelection(next: DimensionId) {
    setDimension(next);
    const nextItem = hypotheses.find((item) => item.dimension === next);
    if (nextItem) setSelectedId(nextItem.id);
    setEditing(false);
  }

  return (
    <section className="creator-studio">
      <div className="creator-heading">
        <div>
          <button className="back-link" type="button" onClick={onBack}>
            <ArrowLeft size={15} /> 返回工作台
          </button>
          <div className="eyebrow identity-eyebrow"><span className="eyebrow-line" /> CREATOR IDENTITY ENGINE</div>
          <h1>创作者档案</h1>
          <p>让系统理解你的表达方式，但每一条判断都由你掌控。</p>
        </div>
        <div className="profile-version">
          <span>当前档案版本</span>
          <strong>v1.{version}.0</strong>
          <small><ShieldCheck size={12} /> 本地草稿 · 示例数据</small>
        </div>
      </div>

      <div className="identity-notice">
        <Sparkles size={17} />
        <div>
          <strong>参考学习与个人实践，始终分开</strong>
          <p>参考作品只用于提取可借鉴的方法；个人规则必须来自你的作品、实际选择或明确确认。单次项目要求不会自动成为长期偏好。</p>
        </div>
      </div>

      <div className="identity-summary">
        <div><span>作品来源</span><strong>{sources.length}</strong><small>参考与个人作品</small></div>
        <div><span>风格维度</span><strong>06</strong><small>观点、叙事、素材、画面、声音、节奏</small></div>
        <div><span>待确认假设</span><strong>{hypotheses.filter((item) => item.state === "hypothesis").length}</strong><small>不会自动升级为规则</small></div>
        <div><span>已确认规则</span><strong>{hypotheses.filter((item) => item.state === "confirmed").length}</strong><small>由你确认后生效</small></div>
      </div>

      <div className="identity-section-title">
        <div><span className="eyebrow">01 / SOURCES</span><h2>作品来源</h2></div>
        <span className="identity-helper"><CircleHelp size={13} /> 来源决定风格判断的归属</span>
      </div>
      <div className="source-workspace">
        <div className="source-tabs">
          <button className={sourceKind === "practice" ? "selected" : ""} type="button" onClick={() => setSourceKind("practice")}>
            <span className="source-dot personal" /> 我的作品 <b>{sources.filter((item) => item.kind === "practice").length}</b>
          </button>
          <button className={sourceKind === "reference" ? "selected" : ""} type="button" onClick={() => setSourceKind("reference")}>
            <span className="source-dot reference" /> 参考作品 <b>{sources.filter((item) => item.kind === "reference").length}</b>
          </button>
          <button className="source-add" type="button" onClick={() => fileInput.current?.click()}>
            <Upload size={14} /> 导入作品
          </button>
          <input
            ref={fileInput}
            aria-label="选择作品文件"
            className="visually-hidden"
            type="file"
            multiple
            accept="video/*,audio/*,image/*,.pdf,.md,.txt,.doc,.docx"
            onChange={(event) => {
              importFiles(event.currentTarget.files);
              event.currentTarget.value = "";
            }}
          />
        </div>
        <div className="source-list">
          {visibleSources.map((source) => (
            <article className="source-item" key={source.id}>
              <div className={source.kind === "practice" ? "source-art personal-art" : "source-art reference-art"}>
                {source.format.startsWith("视频") ? <FileVideo size={19} /> : source.format.startsWith("音频") ? <FileAudio size={19} /> : <FileImage size={19} />}
              </div>
              <div className="source-info">
                <strong>{source.title}</strong>
                <span>{source.creator} · {source.format}</span>
                <small>{source.note}</small>
              </div>
              <span className={source.kind === "practice" ? "source-tag personal-tag" : "source-tag reference-tag"}>
                {source.kind === "practice" ? "实践学习" : "参考学习"}
              </span>
            </article>
          ))}
          {visibleSources.length === 0 && <p className="empty-state">还没有作品，导入文件后会显示在这里。</p>}
        </div>
        <p className="prototype-footnote">原型说明：导入操作目前只读取文件名和类型用于交互验证，不会上传、持久化或分析文件内容。</p>
      </div>

      <div className="identity-section-title dimension-title">
        <div><span className="eyebrow">02 / STYLE MAP</span><h2>六维风格地图</h2></div>
        <span className="identity-helper">选择维度，检查系统判断及其证据</span>
      </div>
      <div className="dimension-grid">
        {dimensions.map(({ id, title, subtitle, icon: Icon }) => {
          const count = hypotheses.filter((item) => item.dimension === id).length;
          return (
            <button className={dimension === id ? "dimension-card active" : "dimension-card"} key={id} type="button" onClick={() => setDimensionAndSelection(id)}>
              <span className="dimension-icon"><Icon size={17} /></span>
              <span className="dimension-copy"><strong>{title}</strong><small>{subtitle}</small></span>
              <span className="dimension-count">{count}</span>
              <ChevronRight size={14} />
            </button>
          );
        })}
      </div>

      <div className="identity-section-title review-title">
        <div><span className="eyebrow">03 / REVIEW & CONTROL</span><h2>判断审核</h2></div>
        <span className="identity-helper">假设 → 反馈 → 确认规则，不做自动升级</span>
      </div>
      <div className="review-layout">
        <div className="hypothesis-list">
          <div className="review-panel-heading"><strong>{dimensions.find((item) => item.id === dimension)?.title}</strong><span>{visibleHypotheses.length} 项判断</span></div>
          {visibleHypotheses.map((item) => (
            <button className={selectedId === item.id ? "hypothesis-row active" : "hypothesis-row"} key={item.id} type="button" onClick={() => { setSelectedId(item.id); setEditing(false); }}>
              <span className="hypothesis-row-copy"><strong>{item.title}</strong><small>{item.scope}</small></span>
              <StateLabel state={item.state} />
              <ChevronRight size={14} />
            </button>
          ))}
        </div>

        {selected && (
          <div className="hypothesis-detail">
            <div className="detail-topline"><span>风格判断 · {selected.id.toUpperCase()}</span><StateLabel state={selected.state} /></div>
            <h3>{selected.title}</h3>
            {editing ? (
              <div className="edit-hypothesis">
                <label htmlFor="hypothesis-edit">修正这条判断</label>
                <textarea id="hypothesis-edit" value={editText} onChange={(event) => setEditText(event.target.value)} rows={4} />
                <div className="edit-actions">
                  <button type="button" className="subtle-action" onClick={() => setEditing(false)}>取消</button>
                  <button type="button" className="confirm-action" onClick={saveEdit} disabled={!editText.trim()}>保存修正</button>
                </div>
              </div>
            ) : <p className="hypothesis-statement">{selected.statement}</p>}
            <div className="confidence-line"><span>判断置信度（示例）</span><strong>{selected.confidence}%</strong></div>
            <div className="confidence-track"><span style={{ width: `${selected.confidence}%` }} /></div>
            <div className="scope-line"><span>适用范围</span><strong>{selected.scope}</strong></div>
            <div className="evidence-heading"><strong>依据与来源</strong><span>{evidence.length} 条关联来源</span></div>
            {evidence.map((source) => (
              <div className="evidence-item" key={source.id}>
                <Quote size={14} />
                <div><strong>{source.title}</strong><p>{source.kind === "reference" ? "参考案例：仅作为方法观察，不写入个人稳定规则。" : "个人实践：可作为个人偏好假设的证据，仍需跨作品验证或本人确认。"}</p></div>
                <span>{source.kind === "reference" ? "REFERENCE" : "PRACTICE"}</span>
              </div>
            ))}
            <div className="feedback-control">
              <label htmlFor="feedback-reason">反馈原因</label>
              <select id="feedback-reason" value={feedbackReason} onChange={(event) => setFeedbackReason(event.target.value)}>
                {feedbackReasons.map((reason) => <option key={reason}>{reason}</option>)}
              </select>
              {feedbackReason === "只适用于当前项目" && (
                <p className="project-intent-note">这条反馈只记录为当前项目要求，不会更新长期 Creator Profile。</p>
              )}
            </div>
            <div className="review-actions">
              <button type="button" className="reject-action" onClick={() => updateState("rejected")}><ThumbsDown size={14} /> 拒绝判断</button>
              <button type="button" className="edit-action" onClick={() => { setEditText(selected.statement); setEditing(true); }}><Lightbulb size={14} /> 修改判断</button>
              <button type="button" className="confirm-action" onClick={() => updateState("confirmed")} disabled={selected.state === "confirmed" || feedbackReason === "只适用于当前项目"}><Check size={14} /> 确认规则</button>
            </div>
            {selected.feedback && <p className="last-feedback">最近反馈：{selected.feedback}</p>}
          </div>
        )}
      </div>

      <div className="identity-bottom-grid">
        <section className="identity-history">
          <div className="identity-section-title compact-title"><div><span className="eyebrow">04 / VERSION HISTORY</span><h2>档案变化</h2></div><History size={16} /></div>
          <div className="version-entry"><span className="version-marker current" /><div><strong>v1.{version}.0 · 当前草稿</strong><p>包含当前审核与确认结果；每次确认会产生新版本。</p></div><small>现在</small></div>
          <div className="version-entry"><span className="version-marker" /><div><strong>v1.2.0 · 初始实践样例</strong><p>建立六个维度的待验证假设。</p></div><small>示例</small></div>
          <div className="version-entry"><span className="version-marker" /><div><strong>v1.1.0 · 初始档案</strong><p>创建空白 Creator Profile。</p></div><small>示例</small></div>
        </section>
        <section className="identity-history activity-history">
          <div className="identity-section-title compact-title"><div><span className="eyebrow">05 / FEEDBACK LOG</span><h2>最近反馈</h2></div><History size={16} /></div>
          {activity.length ? activity.map((item, index) => <div className="activity-entry" key={`${item}-${index}`}><span><Check size={12} /></span>{item}</div>) : <p className="empty-state">完成确认、修改或拒绝后，反馈事件会显示在这里。</p>}
        </section>
      </div>
      <div className="identity-disclaimer"><ShieldCheck size={14} /> 当前为交互原型：风格判断、置信度和版本数据均为模拟样例，不代表真实 AI 分析结果。</div>
    </section>
  );
}
