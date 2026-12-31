import type { CreativeBrief } from "../model";

interface BriefEditorProps {
  brief: CreativeBrief;
  onChange: (brief: CreativeBrief) => void;
  onGenerate: () => void;
}

function BriefFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="brief-fact">
      <span>{label}</span>
      <strong>{value || "等待与 Agent 讨论后整理"}</strong>
    </div>
  );
}

export function BriefEditor({ brief, onGenerate }: BriefEditorProps) {
  const hasBrief = Boolean(brief.topic || brief.viewpoint);

  return (
    <section className="script-panel ai-native-stage brief-stage">
      <div className="script-panel-heading">
        <div>
          <span className="script-eyebrow">01 / CREATIVE INTENT</span>
          <h2>先聊清楚，这支视频想表达什么</h2>
          <p>创作简报由你与 Agent 的讨论整理而来，不需要逐项填写。</p>
        </div>
        <span className="script-step-index">01</span>
      </div>
      <div className="brief-conversation-layout">
        <div className="brief-intent-card">
          <span className="stage-card-kicker">CREATIVE INTENT</span>
          <h3>{brief.title || brief.topic || "从一个想法开始"}</h3>
          <p>{brief.viewpoint || "你的核心观点会在讨论中逐渐清晰，Agent 负责追问、归纳和整理。"}</p>
        </div>
        <div className="brief-facts">
          <BriefFact label="讨论主题" value={brief.topic} />
          <BriefFact label="目标受众" value={brief.audience} />
          <BriefFact label="发布平台" value={brief.platform} />
          <BriefFact label="目标时长" value={brief.durationSeconds ? `约 ${brief.durationSeconds} 秒` : ""} />
        </div>
      </div>
      <div className="stage-ai-hint">
        <span className="stage-ai-hint-mark">✳</span>
        <div>
          <strong>{hasBrief ? "简报草案已整理" : "从底部对话开始创作"}</strong>
          <p>可以直接告诉 Agent 你的想法、补充背景，或让它继续追问；讨论结果再沉淀为这份简报。</p>
        </div>
        <span className="stage-ai-hint-shortcut">底部 AI 对话框 ↗</span>
      </div>
      <div className="script-panel-footer">
        <p>当前内容为本地原型示例；真实对话整理能力尚未接入。</p>
        <button className="script-primary-action" type="button" onClick={onGenerate}>
          查看观点结构草案 <span>→</span>
        </button>
      </div>
    </section>
  );
}
