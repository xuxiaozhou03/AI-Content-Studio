import type { ScriptSegment } from "../model";

interface ScriptWorkbenchProps {
  segments: ScriptSegment[];
  onChange: (segments: ScriptSegment[]) => void;
  onBack: () => void;
}

export function ScriptWorkbench({ segments, onChange, onBack }: ScriptWorkbenchProps) {
  function updateSegment<Field extends "narration" | "shotRequest" | "durationSeconds">(
    id: string,
    field: Field,
    value: ScriptSegment[Field],
  ) {
    onChange(
      segments.map((segment) =>
        segment.id === id ? { ...segment, [field]: value } : segment,
      ),
    );
  }

  const totalSeconds = segments.reduce((total, segment) => total + segment.durationSeconds, 0);

  return (
    <section className="script-panel">
      <div className="script-panel-heading">
        <div>
          <span className="script-eyebrow">STAGE 03 / SCRIPT & STORYBOARD</span>
          <h2>让每段旁白都有对应的画面任务</h2>
          <p>脚本、段落目的和 Shot Request 关联在一起，后续可交给素材与剪辑 Agent。</p>
        </div>
        <span className="script-step-index">04</span>
      </div>

      <div className="script-output-summary">
        <div>
          <span>脚本段落</span>
          <strong>{segments.length}</strong>
        </div>
        <div>
          <span>预估时长</span>
          <strong>{Math.round(totalSeconds)} 秒</strong>
        </div>
        <div>
          <span>镜头需求</span>
          <strong>{segments.length} 项</strong>
        </div>
      </div>

      <div className="script-segment-list">
        {segments.map((segment, index) => (
          <article className="script-segment" key={segment.id}>
            <div className="script-segment-heading">
              <span>段落 0{index + 1}</span>
              <strong>{segment.title}</strong>
              <small>{segment.durationSeconds} 秒</small>
            </div>
            <label className="script-field">
              <span>旁白草稿</span>
              <textarea
                rows={3}
                value={segment.narration}
                onChange={(event) =>
                  updateSegment(segment.id, "narration", event.target.value)
                }
              />
            </label>
            <label className="script-field">
              <span>镜头需求 / Shot Request</span>
              <textarea
                rows={2}
                value={segment.shotRequest}
                onChange={(event) =>
                  updateSegment(segment.id, "shotRequest", event.target.value)
                }
              />
            </label>
            <label className="script-field duration-field">
              <span>预估时长（秒）</span>
              <input
                type="number"
                min={3}
                value={segment.durationSeconds}
                onChange={(event) =>
                  updateSegment(segment.id, "durationSeconds", Number(event.target.value) || 3)
                }
              />
            </label>
          </article>
        ))}
      </div>

      <div className="script-panel-footer">
        <button className="script-secondary-action" type="button" onClick={onBack}>
          返回叙事设计
        </button>
        <p>脚本与镜头需求仍是草稿，尚未调用真实 AI、素材检索或媒体引擎。</p>
      </div>
    </section>
  );
}
