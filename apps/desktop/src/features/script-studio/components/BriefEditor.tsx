import type { CreativeBrief } from "../model";

interface BriefEditorProps {
  brief: CreativeBrief;
}

function BriefValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="brief-review-item">
      <span>{label}</span>
      <strong>{value.trim() || "等待与 Agent 讨论后整理"}</strong>
    </div>
  );
}

export function BriefEditor({ brief }: BriefEditorProps) {
  return (
    <section className="script-panel brief-conversation-panel">
      <div className="script-panel-heading">
        <div>
          <span className="script-eyebrow">CREATIVE BRIEF / CONVERSATION FIRST</span>
          <h2>先聊清楚想做什么</h2>
          <p>
            不需要填写简报。直接在底部对话框描述想法，Agent
            通过追问理解目标，再把讨论整理成创作简报供你确认。
          </p>
        </div>
        <span className="script-step-index">01</span>
      </div>

      <div className="brief-review-layout">
        <div className="brief-review-primary">
          <span className="brief-review-kicker">CREATIVE INTENT</span>
          <h3>{brief.title.trim() || "等待形成创作主题"}</h3>
          <p>{brief.topic.trim() || "主题、问题与切入角度将在讨论后整理于此。"}</p>
          <div className="brief-review-viewpoint">
            <span>创作者的核心观点</span>
            <strong>
              {brief.viewpoint.trim() || "Agent 会通过对话帮助澄清观点，不会擅自替你决定立场。"}
            </strong>
          </div>
        </div>

        <div className="brief-review-details">
          <BriefValue label="目标受众" value={brief.audience} />
          <BriefValue label="发布平台" value={brief.platform} />
          <BriefValue
            label="目标时长"
            value={brief.durationSeconds ? `${brief.durationSeconds} 秒` : ""}
          />
        </div>
      </div>

      <div className="brief-conversation-hint">
        <span className="brief-conversation-indicator" />
        <div>
          <strong>从底部 AI 对话框开始</strong>
          <p>可以先随意描述一个想法，不必一次说完整。主题、受众、平台和时长都由讨论逐步明确。</p>
        </div>
      </div>
    </section>
  );
}
