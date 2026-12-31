import type { NarrativeBeat } from "../model";

interface NarrativeWorkbenchProps {
  beats: NarrativeBeat[];
  onChange: (beats: NarrativeBeat[]) => void;
  onContinue: () => void;
  onBack: () => void;
}

export function NarrativeWorkbench({
  beats,
  onChange,
  onContinue,
  onBack,
}: NarrativeWorkbenchProps) {
  function updateBeat<Field extends keyof NarrativeBeat>(
    id: string,
    field: Field,
    value: NarrativeBeat[Field],
  ) {
    onChange(
      beats.map((beat) => (beat.id === id ? { ...beat, [field]: value } : beat)),
    );
  }

  return (
    <section className="script-panel">
      <div className="script-panel-heading">
        <div>
          <span className="script-eyebrow">STAGE 02 / NARRATIVE PLAN</span>
          <h2>把论证组织成有推进感的故事</h2>
          <p>每个 Beat 都要有明确目的，并为镜头选择提供上下文。</p>
        </div>
        <span className="script-step-index">03</span>
      </div>

      <div className="beat-list">
        {beats.map((beat, index) => (
          <article className="beat-card" key={beat.id}>
            <div className="beat-index">0{index + 1}</div>
            <div className="beat-content">
              <label className="script-field">
                <span>段落名称</span>
                <input
                  value={beat.title}
                  onChange={(event) => updateBeat(beat.id, "title", event.target.value)}
                />
              </label>
              <label className="script-field">
                <span>叙事目的</span>
                <textarea
                  rows={2}
                  value={beat.purpose}
                  onChange={(event) => updateBeat(beat.id, "purpose", event.target.value)}
                />
              </label>
              <div className="beat-meta-grid">
                <label className="script-field">
                  <span>情绪目标</span>
                  <input
                    value={beat.emotion}
                    onChange={(event) => updateBeat(beat.id, "emotion", event.target.value)}
                  />
                </label>
                <label className="script-field">
                  <span>预估时长（秒）</span>
                  <input
                    type="number"
                    min={3}
                    value={beat.durationSeconds}
                    onChange={(event) =>
                      updateBeat(beat.id, "durationSeconds", Number(event.target.value) || 3)
                    }
                  />
                </label>
              </div>
              <label className="script-field">
                <span>镜头需求 / Shot Request</span>
                <textarea
                  rows={2}
                  value={beat.shotRequest}
                  onChange={(event) => updateBeat(beat.id, "shotRequest", event.target.value)}
                />
              </label>
            </div>
          </article>
        ))}
      </div>

      <div className="script-panel-footer">
        <button className="script-secondary-action" type="button" onClick={onBack}>
          返回观点结构
        </button>
        <button className="script-primary-action" type="button" onClick={onContinue}>
          生成脚本与镜头需求 <span>→</span>
        </button>
      </div>
    </section>
  );
}
