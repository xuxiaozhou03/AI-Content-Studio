import { Plus, Trash2 } from "lucide-react";
import type {
  AudioTransitionType,
  ProjectDirection,
  ScriptSegment,
  ScriptShot,
  ShotTransition,
  VisualTransitionType,
} from "../model";

interface ScriptWorkbenchProps {
  segments: ScriptSegment[];
  direction: ProjectDirection;
  transitions: ShotTransition[];
  onDirectionChange: (direction: ProjectDirection) => void;
  onChange: (segments: ScriptSegment[]) => void;
  onTransitionsChange: (transitions: ShotTransition[]) => void;
  onBack: () => void;
  onSelect: (label: string, text: string) => void;
}

const visualTransitionLabels: Record<VisualTransitionType, string> = {
  cut: "直接切",
  dissolve: "叠化",
  fade: "淡入 / 淡出",
  "match-cut": "匹配剪辑",
};

const audioTransitionLabels: Record<AudioTransitionType, string> = {
  continuous: "声音延续",
  crossfade: "交叉淡化",
  "hard-cut": "直接切换",
  silence: "静音留白",
};

export function ScriptWorkbench({
  segments,
  direction,
  transitions,
  onDirectionChange,
  onChange,
  onTransitionsChange,
  onBack,
  onSelect,
}: ScriptWorkbenchProps) {
  function updateShot(
    segmentId: string,
    shotId: string,
    field: keyof Omit<ScriptShot, "id">,
    value: string,
  ) {
    onChange(
      segments.map((segment) => {
        if (segment.id !== segmentId) return segment;
        const shots = segment.shots.map((shot) =>
          shot.id === shotId ? { ...shot, [field]: value } : shot,
        );
        const narration = shots
          .map((shot) => shot.script)
          .filter(Boolean)
          .join("\n");
        return { ...segment, shots, narration };
      }),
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
          script: "",
          visual: "描述这个镜头实际呈现的画面、主体动作和视觉处理。",
          audio: "",
          subtitle: "",
          assetRequest: segment.shotRequest,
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

  function updateTransition<
    Field extends keyof Omit<ShotTransition, "id" | "fromShotId" | "toShotId">,
  >(fromShotId: string, toShotId: string, field: Field, value: ShotTransition[Field]) {
    const existing = transitions.find(
      (transition) => transition.fromShotId === fromShotId && transition.toShotId === toShotId,
    );
    const nextTransition: ShotTransition = {
      id: existing?.id ?? `transition-${fromShotId}-${toShotId}`,
      fromShotId,
      toShotId,
      visualType: existing?.visualType ?? "cut",
      durationSeconds: existing?.durationSeconds ?? 0,
      audioType: existing?.audioType ?? "continuous",
      note: existing?.note ?? "",
      [field]: value,
    };
    onTransitionsChange([
      ...transitions.filter(
        (transition) => transition.fromShotId !== fromShotId || transition.toShotId !== toShotId,
      ),
      nextTransition,
    ]);
  }

  const flatShots = segments.flatMap((segment) =>
    segment.shots.map((shot) => ({ ...shot, segmentId: segment.id })),
  );
  const totalSeconds = segments.reduce((total, segment) => total + segment.durationSeconds, 0);

  return (
    <section className="script-panel">
      <div className="script-panel-heading">
        <div>
          <span className="script-eyebrow">STAGE 04 / SHOT-BASED SCRIPT</span>
          <h2>以镜头为单位完成视频表达</h2>
          <p>每个 Shot 都是完整创作单元；素材检索和媒体处理由 Agent 在生产过程中完成。</p>
        </div>
        <span className="script-step-index">04</span>
      </div>

      <section className="script-project-direction">
        <div className="script-project-direction-heading">
          <div>
            <span className="script-eyebrow">PROJECT-WIDE DIRECTION</span>
            <h3>全片统一创作约束</h3>
            <p>全局视觉、叙事、声音和制作规范会共同约束每个 Shot。选中镜头后，可在底部对话中讨论画面、脚本与声音。</p>
          </div>
        </div>
        <div className="segment-shot-grid project-direction-grid">
          <label className="script-field">
            <span>全局视觉风格</span>
            <textarea
              rows={2}
              value={direction.visualStyle}
              onChange={(event) =>
                onDirectionChange({ ...direction, visualStyle: event.target.value })
              }
            />
          </label>
          <label className="script-field">
            <span>全局叙事结构</span>
            <textarea
              rows={2}
              value={direction.narrativeStructure}
              onChange={(event) =>
                onDirectionChange({ ...direction, narrativeStructure: event.target.value })
              }
            />
          </label>
          <label className="script-field">
            <span>整体声音风格</span>
            <textarea
              rows={2}
              value={direction.soundStyle}
              onChange={(event) =>
                onDirectionChange({ ...direction, soundStyle: event.target.value })
              }
            />
          </label>
          <label className="script-field">
            <span>全局制作规范</span>
            <textarea
              rows={2}
              value={direction.productionRules}
              onChange={(event) =>
                onDirectionChange({ ...direction, productionRules: event.target.value })
              }
            />
          </label>
        </div>
      </section>

      <div className="script-output-summary">
        <div>
          <span>Beat / 叙事段落</span>
          <strong>{segments.length}</strong>
        </div>
        <div>
          <span>Shot 数量</span>
          <strong>{flatShots.length}</strong>
        </div>
        <div>
          <span>预估时长</span>
          <strong>{Math.round(totalSeconds)} 秒</strong>
        </div>
      </div>

      <div className="script-segment-list">
        {segments.map((segment) => (
          <article className="script-segment" key={segment.id}>
            <div className="script-segment-heading">
              <span>{segment.title}</span>
              <strong>{segment.shots.length} 个 Shot</strong>
              <small>{segment.durationSeconds} 秒</small>
            </div>

            <div className="segment-shot-list">
              {segment.shots.map((shot) => {
                const shotIndex = flatShots.findIndex((item) => item.id === shot.id);
                const nextShot = flatShots[shotIndex + 1];
                const transition = nextShot
                  ? transitions.find(
                      (item) => item.fromShotId === shot.id && item.toShotId === nextShot.id,
                    )
                  : undefined;

                return (
                  <div key={shot.id}>
                    <article className="segment-shot-card">
                      <div className="segment-shot-heading">
                        <div>
                          <span>SHOT {String(shotIndex + 1).padStart(2, "0")}</span>
                          <strong>{shot.title}</strong>
                          <button className="ai-discuss-selection" type="button" onClick={() => onSelect(`${shot.title} · ${segment.title}`, `Script：${shot.script}\nVisual：${shot.visual}\nAudio：${shot.audio}\nSubtitle：${shot.subtitle}`)}>与 Agent 讨论此 Shot</button>
                        </div>
                        {segment.shots.length > 1 && (
                          <button
                            aria-label={`删除${shot.title}`}
                            className="segment-shot-remove"
                            type="button"
                            onClick={() => removeShot(segment.id, shot.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                      <div className="segment-shot-grid shot-creative-grid">
                        <label className="script-field">
                          <span>Script · 脚本 / 旁白 / 台词</span>
                          <textarea
                            rows={3}
                            value={shot.script}
                            onChange={(event) =>
                              updateShot(segment.id, shot.id, "script", event.target.value)
                            }
                          />
                        </label>
                        <label className="script-field">
                          <span>Visual · 镜头画面</span>
                          <textarea
                            rows={3}
                            value={shot.visual}
                            onChange={(event) =>
                              updateShot(segment.id, shot.id, "visual", event.target.value)
                            }
                          />
                        </label>
                        <label className="script-field">
                          <span>Audio · 配音 / 音乐 / 环境音 / 音效</span>
                          <textarea
                            rows={2}
                            placeholder="可以留空；静音也是合法选择。"
                            value={shot.audio}
                            onChange={(event) =>
                              updateShot(segment.id, shot.id, "audio", event.target.value)
                            }
                          />
                        </label>
                        <label className="script-field">
                          <span>Subtitle · 字幕 / 屏幕文字</span>
                          <textarea
                            rows={2}
                            placeholder="可以留空；字幕可独立于配音出现。"
                            value={shot.subtitle}
                            onChange={(event) =>
                              updateShot(segment.id, shot.id, "subtitle", event.target.value)
                            }
                          />
                        </label>
                      </div>
                      <div className="segment-shot-asset-status">
                        <span>生产状态</span>
                        <strong>等待 Agent 理解素材并生成实际画面</strong>
                        <small>素材来源、时间区间与处理参数由生产引擎内部记录。</small>
                      </div>
                    </article>

                    {nextShot && (
                      <section className="shot-transition-card" aria-label="镜头过渡">
                        <div className="shot-transition-heading">
                          <strong>Transition</strong>
                          <span>
                            {shot.title} → {nextShot.title}
                          </span>
                        </div>
                        <div className="shot-transition-fields">
                          <label className="script-field">
                            <span>画面衔接</span>
                            <select
                              value={transition?.visualType ?? "cut"}
                              onChange={(event) =>
                                updateTransition(
                                  shot.id,
                                  nextShot.id,
                                  "visualType",
                                  event.target.value as VisualTransitionType,
                                )
                              }
                            >
                              {Object.entries(visualTransitionLabels).map(([value, label]) => (
                                <option key={value} value={value}>
                                  {label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="script-field">
                            <span>声音衔接</span>
                            <select
                              value={transition?.audioType ?? "continuous"}
                              onChange={(event) =>
                                updateTransition(
                                  shot.id,
                                  nextShot.id,
                                  "audioType",
                                  event.target.value as AudioTransitionType,
                                )
                              }
                            >
                              {Object.entries(audioTransitionLabels).map(([value, label]) => (
                                <option key={value} value={value}>
                                  {label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="script-field">
                            <span>过渡时长（秒）</span>
                            <input
                              type="number"
                              min={0}
                              max={10}
                              step={0.1}
                              value={transition?.durationSeconds ?? 0}
                              onChange={(event) =>
                                updateTransition(
                                  shot.id,
                                  nextShot.id,
                                  "durationSeconds",
                                  Number(event.target.value) || 0,
                                )
                              }
                            />
                          </label>
                          <label className="script-field">
                            <span>衔接意图</span>
                            <input
                              value={transition?.note ?? ""}
                              placeholder="例如：延续动作，让情绪自然过渡"
                              onChange={(event) =>
                                updateTransition(shot.id, nextShot.id, "note", event.target.value)
                              }
                            />
                          </label>
                        </div>
                      </section>
                    )}
                  </div>
                );
              })}
            </div>

            <button className="segment-add-shot" type="button" onClick={() => addShot(segment.id)}>
              <Plus size={14} /> 为本段新增 Shot
            </button>
          </article>
        ))}
      </div>

      <div className="script-panel-footer">
        <button className="script-secondary-action" type="button" onClick={onBack}>
          返回叙事设计
        </button>
        <p>Shot 是创作核心；Transition 管理镜头衔接；素材与处理记录由 Agent 内部维护。</p>
      </div>
    </section>
  );
}
