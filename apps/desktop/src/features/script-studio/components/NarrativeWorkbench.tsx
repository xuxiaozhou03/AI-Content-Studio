import type { NarrativeBeat } from "../model";

interface NarrativeWorkbenchProps {
  beats: NarrativeBeat[];
  onChange: (beats: NarrativeBeat[]) => void;
  onContinue: () => void;
  onBack: () => void;
  onSelect: (label: string, text: string) => void;
}

export function NarrativeWorkbench({
  beats,
  onChange,
  onContinue,
  onBack,
  onSelect,
}: NarrativeWorkbenchProps) {
  void onChange;

  return (
    <section className="script-panel">
      <div className="script-panel-heading">
        <div>
          <span className="script-eyebrow">STAGE 03 / NARRATIVE PLAN</span>
          <h2>把论证组织成有推进感的故事</h2>
          <p>浏览叙事顺序、情绪变化与镜头意图。选中某段后，可在底部对话中调整节奏和叙事推进。</p>
        </div>
        <span className="script-step-index">03</span>
      </div>

      <div className="beat-list">
        {beats.map((beat, index) => (
          <article className="beat-card beat-review-card" key={beat.id}>
            <div className="beat-index">0{index + 1}</div>
            <div className="beat-content">
              <span className="beat-review-label">叙事段落</span>
              <h3>{beat.title}</h3>
              <div className="thesis-review-block">
                <span>叙事目的</span>
                <p>{beat.purpose}</p>
              </div>
              <div className="beat-review-meta">
                <span>情绪目标：{beat.emotion}</span>
                <span>预估时长：{beat.durationSeconds} 秒</span>
              </div>
              <div className="thesis-review-block">
                <span>镜头意图</span>
                <p>{beat.shotRequest}</p>
              </div>
              <button
                className="ai-discuss-selection"
                type="button"
                onClick={() =>
                  onSelect(
                    `Beat 0${index + 1} · ${beat.title}`,
                    `${beat.purpose}\n情绪目标：${beat.emotion}\n镜头需求：${beat.shotRequest}`,
                  )
                }
              >
                与 Agent 讨论此段
              </button>
            </div>
          </article>
        ))}
      </div>

      <div className="script-panel-footer">
        <button className="script-secondary-action" type="button" onClick={onBack}>
          返回观点结构
        </button>
        <button className="script-primary-action" type="button" onClick={onContinue}>
          继续讨论镜头表达 <span>→</span>
        </button>
      </div>
    </section>
  );
}
