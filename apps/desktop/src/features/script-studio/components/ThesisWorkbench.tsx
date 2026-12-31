import type { ThesisPlan } from "../model";

interface ThesisWorkbenchProps {
  plan: ThesisPlan;
  onChange: (plan: ThesisPlan) => void;
  onContinue: () => void;
  onSelect: (label: string, text: string) => void;
}

export function ThesisWorkbench({ plan, onChange, onContinue, onSelect }: ThesisWorkbenchProps) {
  void onChange;

  return (
    <section className="script-panel">
      <div className="script-panel-heading">
        <div>
          <span className="script-eyebrow">STAGE 02 / THESIS & ARGUMENT</span>
          <h2>先把观点讲清楚，再决定怎么讲</h2>
          <p>浏览核心命题、论点、证据缺口和反方边界。选中内容后，在底部对话中继续研究或修改。</p>
        </div>
        <span className="script-step-index">02</span>
      </div>

      <article className="thesis-main-card">
        <span>核心命题</span>
        <p>{plan.mainThesis || "等待 Agent 根据创作简报与讨论整理核心命题。"}</p>
        <button
          className="ai-discuss-selection"
          type="button"
          onClick={() => onSelect("核心命题", plan.mainThesis)}
        >
          与 Agent 讨论核心命题
        </button>
      </article>

      <div className="argument-list">
        {plan.arguments.map((argument, index) => (
          <article className="argument-card" key={argument.id}>
            <div className="argument-card-heading">
              <span>论点 0{index + 1}</span>
              <strong>{argument.title}</strong>
              <button
                className="ai-discuss-selection"
                type="button"
                onClick={() =>
                  onSelect(
                    `论点 0${index + 1} · ${argument.title}`,
                    `${argument.claim}\n证据需求：${argument.evidence}\n反方边界：${argument.counterpoint}`,
                  )
                }
              >
                与 Agent 讨论此论点
              </button>
            </div>
            <div className="thesis-review-block">
              <span>论点表达</span>
              <p>{argument.claim}</p>
            </div>
            <div className="argument-support-grid">
              <div className="thesis-review-block">
                <span>证据 / 资料需求</span>
                <p>{argument.evidence}</p>
              </div>
              <div className="thesis-review-block">
                <span>反例 / 边界</span>
                <p>{argument.counterpoint}</p>
              </div>
            </div>
            <span className="evidence-pending">资料核验状态：待 Research 阶段完成</span>
          </article>
        ))}
      </div>

      <div className="script-panel-footer">
        <p>这是供审核的论证结构，不代表事实已核验。修改请通过底部 AI 对话完成。</p>
        <button
          className="script-primary-action"
          type="button"
          onClick={onContinue}
          disabled={!plan.mainThesis.trim()}
        >
          继续讨论叙事方向 <span>→</span>
        </button>
      </div>
    </section>
  );
}
