import type { ThesisPlan } from "../model";

interface ThesisWorkbenchProps {
  plan: ThesisPlan;
  onChange: (plan: ThesisPlan) => void;
  onContinue: () => void;
}

export function ThesisWorkbench({ plan, onContinue }: ThesisWorkbenchProps) {
  return (
    <section className="script-panel ai-native-stage thesis-stage">
      <div className="script-panel-heading">
        <div>
          <span className="script-eyebrow">02 / THESIS & EVIDENCE</span>
          <h2>观点要站得住，也要经得起追问</h2>
          <p>先看核心命题，再横向比较每条论点的表达、证据和边界。</p>
        </div>
        <span className="script-step-index">02</span>
      </div>
      <div className="thesis-main-card">
        <span className="stage-card-kicker">CORE THESIS</span>
        <p>{plan.mainThesis || "核心命题将在与 Agent 的讨论中形成。"}</p>
      </div>
      <div className="argument-board">
        {plan.arguments.map((argument, index) => (
          <article className="argument-board-card" key={argument.id}>
            <div className="argument-card-heading">
              <span>论点 {String(index + 1).padStart(2, "0")}</span>
              <strong>{argument.title}</strong>
            </div>
            <div className="argument-board-claim">{argument.claim}</div>
            <div className="argument-board-detail">
              <div>
                <span>证据与资料</span>
                <p>{argument.evidence}</p>
              </div>
              <div>
                <span>反例与边界</span>
                <p>{argument.counterpoint}</p>
              </div>
            </div>
            <small className="evidence-pending">证据状态 · 待研究核验</small>
          </article>
        ))}
      </div>
      <div className="stage-ai-hint">
        <span className="stage-ai-hint-mark">✳</span>
        <div>
          <strong>想调整某条论点？</strong>
          <p>选中论点内容，再在底部告诉 Agent：补强证据、换一种表达，或检查反方观点。</p>
        </div>
        <span className="stage-ai-hint-shortcut">选中内容 + 对话 ↗</span>
      </div>
      <div className="script-panel-footer">
        <p>证据目前是待研究的占位内容，不代表已完成事实核验。</p>
        <button className="script-primary-action" type="button" onClick={onContinue}>
          查看叙事设计草案 <span>→</span>
        </button>
      </div>
    </section>
  );
}
