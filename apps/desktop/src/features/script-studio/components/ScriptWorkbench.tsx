import { Plus, Trash2 } from "lucide-react";
import type { ProjectDirection, ScriptSegment, ScriptShot } from "../model";

interface ScriptWorkbenchProps {
  segments: ScriptSegment[];
  direction: ProjectDirection;
  onDirectionChange: (direction: ProjectDirection) => void;
  onChange: (segments: ScriptSegment[]) => void;
  onBack: () => void;
}

export function ScriptWorkbench({
  segments,
  direction,
  onDirectionChange,
  onChange,
  onBack,
}: ScriptWorkbenchProps) {
  function updateSegment<Field extends "narration" | "shotRequest" | "durationSeconds">(
    id: string,
    field: Field,
    value: ScriptSegment[Field],
  ) {
    onChange(
      segments.map((segment) => (segment.id === id ? { ...segment, [field]: value } : segment)),
    );
  }

  function updateShot(
    segmentId: string,
    shotId: string,
    field: keyof Omit<ScriptShot, "id">,
    value: string,
  ) {
    onChange(
      segments.map((segment) =>
        segment.id === segmentId
          ? {
              ...segment,
              shots: segment.shots.map((shot) =>
                shot.id === shotId ? { ...shot, [field]: value } : shot,
              ),
            }
          : segment,
      ),
    );
  }

  function addShot(segmentId: string) {
    onChange(
      segments.map((segment) => {
        if (segment.id !== segmentId) return segment;
        const nextShot: ScriptShot = {
          id: `${segment.id}-shot-${Date.now()}`,
          title: `镜头 ${segment.shots.length + 1}`,
          shotRequest: segment.shotRequest,
          visualTreatment: "描述这个镜头具体呈现什么，以及景别、构图和运动方式。",
          soundDesign: "描述旁白、音乐、环境声、音效或需要保留的静默。",
          assetRequest: "描述需要检索的主体、动作、场景、情绪和素材条件。",
        };
        return { ...segment, shots: [...segment.shots, nextShot] };
      }),
    );
  }

  function removeShot(segmentId: string, shotId: string) {
    onChange(
      segments.map((segment) =>
        segment.id === segmentId && segment.shots.length > 1
          ? { ...segment, shots: segment.shots.filter((shot) => shot.id !== shotId) }
          : segment,
      ),
    );
  }

  const totalSeconds = segments.reduce((total, segment) => total + segment.durationSeconds, 0);
  const totalShots = segments.reduce((total, segment) => total + segment.shots.length, 0);

  return (
    <section className="script-panel">
      <div className="script-panel-heading">
        <div>
          <span className="script-eyebrow">STAGE 04 / SCRIPT & STORYBOARD</span>
          <h2>把最终视频拆成段落和镜头</h2>
          <p>每段先确定旁白，再拆成一个或多个镜头；画面、声音和素材需求都跟随具体镜头。</p>
        </div>
        <span className="script-step-index">04</span>
      </div>

      <section className="script-project-direction">
        <div className="script-project-direction-heading">
          <div>
            <span className="script-eyebrow">PROJECT-WIDE DIRECTION</span>
            <h3>全片统一视听基调</h3>
            <p>这是所有镜头默认遵循的创作约束；具体镜头可以补充更细的画面和声音处理。</p>
          </div>
        </div>
        <div className="segment-shot-grid">
          <label className="script-field">
            <span>整体画面基调</span>
            <textarea
              rows={2}
              value={direction.visualStyle}
              onChange={(event) =>
                onDirectionChange({ ...direction, visualStyle: event.target.value })
              }
            />
          </label>
          <label className="script-field">
            <span>整体声音基调</span>
            <textarea
              rows={2}
              value={direction.soundStyle}
              onChange={(event) =>
                onDirectionChange({ ...direction, soundStyle: event.target.value })
              }
            />
          </label>
        </div>
      </section>

      <div className="script-output-summary">
        <div>
          <span>脚本段落</span>
          <strong>{segments.length}</strong>
        </div>
        <div>
          <span>镜头数量</span>
          <strong>{totalShots}</strong>
        </div>
        <div>
          <span>预估时长</span>
          <strong>{Math.round(totalSeconds)} 秒</strong>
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
              <span>脚本 / 旁白</span>
              <textarea
                rows={3}
                value={segment.narration}
                onChange={(event) => updateSegment(segment.id, "narration", event.target.value)}
              />
            </label>
            <label className="script-field">
              <span>段落镜头意图</span>
              <textarea
                rows={2}
                value={segment.shotRequest}
                onChange={(event) => updateSegment(segment.id, "shotRequest", event.target.value)}
              />
            </label>
            <label className="script-field duration-field">
              <span>段落预估时长（秒）</span>
              <input
                type="number"
                min={3}
                value={segment.durationSeconds}
                onChange={(event) =>
                  updateSegment(segment.id, "durationSeconds", Number(event.target.value) || 3)
                }
              />
            </label>

            <div className="segment-shot-list">
              {segment.shots.map((shot, shotIndex) => (
                <article className="segment-shot-card" key={shot.id}>
                  <div className="segment-shot-heading">
                    <div>
                      <span>SHOT 0{shotIndex + 1}</span>
                      <strong>{shot.title}</strong>
                    </div>
                    {segment.shots.length > 1 && (
                      <button
                        aria-label={`删除${segment.title}的${shot.title}`}
                        className="segment-shot-remove"
                        type="button"
                        onClick={() => removeShot(segment.id, shot.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                  <div className="segment-shot-grid">
                    <label className="script-field">
                      <span>镜头内容 / 动作</span>
                      <textarea
                        rows={2}
                        value={shot.shotRequest}
                        onChange={(event) =>
                          updateShot(segment.id, shot.id, "shotRequest", event.target.value)
                        }
                      />
                    </label>
                    <label className="script-field">
                      <span>画面视觉 / 景别 / 运镜</span>
                      <textarea
                        rows={2}
                        value={shot.visualTreatment}
                        onChange={(event) =>
                          updateShot(segment.id, shot.id, "visualTreatment", event.target.value)
                        }
                      />
                    </label>
                    <label className="script-field">
                      <span>声音设计 / 音效</span>
                      <textarea
                        rows={2}
                        value={shot.soundDesign}
                        onChange={(event) =>
                          updateShot(segment.id, shot.id, "soundDesign", event.target.value)
                        }
                      />
                    </label>
                    <label className="script-field">
                      <span>素材需求 / 检索条件</span>
                      <textarea
                        rows={2}
                        value={shot.assetRequest}
                        onChange={(event) =>
                          updateShot(segment.id, shot.id, "assetRequest", event.target.value)
                        }
                      />
                    </label>
                  </div>
                  <div className="segment-shot-asset-status">
                    <span>素材匹配</span>
                    <strong>待从项目素材库检索</strong>
                    <small>当前仅记录需求，尚未连接真实素材分析与匹配引擎。</small>
                  </div>
                </article>
              ))}
            </div>

            <button
              className="segment-add-shot"
              type="button"
              onClick={() => addShot(segment.id)}
            >
              <Plus size={14} /> 为本段新增镜头
            </button>
          </article>
        ))}
      </div>

      <div className="script-panel-footer">
        <button className="script-secondary-action" type="button" onClick={onBack}>
          返回叙事设计
        </button>
        <p>镜头可独立增删和修改；素材匹配、AI 生成与媒体处理尚未接入。</p>
      </div>
    </section>
  );
}
