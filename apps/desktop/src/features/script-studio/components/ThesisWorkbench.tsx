import type { ThesisPlan } from "../model";

interface ThesisWorkbenchProps {
  plan: ThesisPlan;
  onChange: (plan: ThesisPlan) => void;
  onContinue: () => void;
  onSelect: (label: string, text: string) => void;
}

export function ThesisWorkbench({ plan, onChange, onContinue, onSelect }: ThesisWorkbenchProps) {
  function updateArgument(id: string, field: "claim" | "evidence" | "counterpoint", value: string) {
    onChange({
      ...plan,
      arguments: plan.arguments.map((argument) =>
        argument.id === id ? { ...argument, [field]: value } : argument,
      ),
    });
  }

  return (
    <section className="script-panel">
      <div className="script-panel-heading">
        <div>
          <span className="script-eyebrow">STAGE 01 / THESIS & ARGUMENT</span>
          <h2>先把观点讲清楚，再决定怎么讲</h2>
          <p>检查核心命题、论点、证据缺口和可能的反例。选中任一论点，可在底部对话中继续研究或修改。</p>
        </div>
        <span className="script-step-index">02</span>
      </div>

      <label className="script-field">
        <span>核心命题</span>
        <textarea
          rows={3}
          value={plan.mainThesis}
          onChange={(event) => onChange({ ...plan, mainThesis: event.target.value })}
        />
      </label>

      <div className="argument-list">
        {plan.arguments.map((argument, index) => (
          <article className="argument-card" key={argument.id}>
            <div className="argument-card-heading">
              <span>论点 0{index + 1}</span>
              <strong>{argument.title}</strong>
              <button className="ai-discuss-selection" type="button" onClick={() => onSelect(`论点 0${index + 1} · ${argument.title}`, `${argument.claim}\n证据需求：${argument.evidence}\n反方边界：${argument.counterpoint}`)}>与 Agent 讨论此论点</button>
            </div>
            <label className="script-field">
              <span>论点表达</span>
              <textarea
                rows={2}
                value={argument.claim}
                onChange={(event) => updateArgument(argument.id, "claim", event.target.value)}
              />
            </label>
            <div className="argument-support-grid">
              <label className="script-field">
                <span>证据 / 资料需求</span>
                <textarea
                  rows={2}
                  value={argument.evidence}
                  onChange={(event) => updateArgument(argument.id, "evidence", event.target.value)}
                />
              </label>
              <label className="script-field">
                <span>反例 / 边界</span>
                <textarea
                  rows={2}
                  value={argument.counterpoint}
                  onChange={(event) =>
                    updateArgument(argument.id, "counterpoint", event.target.value)
                  }
                />
              </label>
            </div>
            <span className="evidence-pending">资料核验状态：待 Research 阶段完成</span>
          </article>
        ))}
      </div>

      <div className="script-panel-footer">
        <p>当前输出是论证结构草稿，不代表事实已核验。</p>
        <button
          className="script-primary-action"
          type="button"
          onClick={onContinue}
          disabled={!plan.mainThesis.trim()}
        >
          设计叙事结构 <span>→</span>
        </button>
      </div>
    </section>
  );
}
