import { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  Clapperboard,
  FileText,
  GitBranch,
  History,
  MessageSquareText,
  Play,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { scriptRepository } from "./mockScriptRepository";
import type {
  ScriptProjectSnapshot,
  ScriptRepository,
  ScriptStage,
} from "./types";

const stages: { id: ScriptStage; title: string; description: string }[] = [
  { id: "thesis", title: "观点与论证", description: "先确定讲什么、为什么成立" },
  { id: "narrative", title: "叙事设计", description: "再决定如何组织信息与情绪" },
  { id: "script", title: "脚本与镜头需求", description: "最后落实到段落和 ShotRequest" },
];

function StageStatus({ approved }: { approved: boolean }) {
  return (
    <span className={approved ? "script-status approved" : "script-status draft"}>
      {approved ? <Check size={12} /> : <span className="script-status-dot" />}
      {approved ? "已审核" : "草稿"}
    </span>
  );
}

export function ScriptStudio({
  repository = scriptRepository,
}: {
  repository?: ScriptRepository;
}) {
  const [snapshot, setSnapshot] = useState<ScriptProjectSnapshot | null>(null);
  const [stage, setStage] = useState<ScriptStage>("thesis");
  const [selectedBeatId, setSelectedBeatId] = useState("beat-01");
  const [selectedSegmentId, setSelectedSegmentId] = useState("segment-01");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void repository.getSnapshot().then(setSnapshot);
  }, [repository]);

  const selectedBeat = snapshot?.narrative.beats.find((beat) => beat.id === selectedBeatId);
  const selectedSegment = snapshot?.segments.find(
    (segment) => segment.id === selectedSegmentId,
  );
  const selectedBeatIndex = snapshot?.narrative.beats.findIndex(
    (beat) => beat.id === selectedSegment?.beatId,
  ) ?? -1;
  const thesisApproved = snapshot?.thesis.status === "approved";
  const narrativeApproved = snapshot?.narrative.status === "approved";
  const scriptApproved = snapshot?.scriptStatus === "approved";

  async function updateThesis(coreThesis: string, audiencePromise: string) {
    const next = await repository.updateThesis(coreThesis, audiencePromise);
    setSnapshot(next);
  }

  async function updateArgument(argumentId: string, content: string) {
    setSnapshot(await repository.updateArgument(argumentId, content));
  }

  async function updateBeat(
    beatId: string,
    patch: {
      purpose: string;
      transition: string;
      emotionalIntent: string;
    },
  ) {
    setSnapshot(await repository.updateBeat(beatId, patch));
  }

  async function updateSegment(
    segmentId: string,
    patch: {
      narration: string;
      shotRequest: {
        narrativePurpose: string;
        visualIntent: string;
        mustShow: string;
      };
    },
  ) {
    setSnapshot(await repository.updateSegment(segmentId, patch));
  }

  async function approveCurrentStage() {
    setBusy(true);
    setError("");
    try {
      setSnapshot(await repository.approveStage(stage));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "阶段审核失败。");
    } finally {
      setBusy(false);
    }
  }

  async function rerunCurrentSegment() {
    if (!selectedSegment) return;
    setBusy(true);
    setError("");
    try {
      setSnapshot(await repository.rerunSegment(selectedSegment.id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "段落重跑失败。");
    } finally {
      setBusy(false);
    }
  }

  if (!snapshot) {
    return <div className="script-loading">正在载入脚本工作区…</div>;
  }

  const currentStage = stages.find((item) => item.id === stage);
  const stageApproved =
    stage === "thesis" ? thesisApproved : stage === "narrative" ? narrativeApproved : scriptApproved;
  const approvalBlocked =
    stage === "narrative"
      ? !thesisApproved
      : stage === "script"
        ? !narrativeApproved
        : false;
  const approvalLabel =
    stage === "thesis"
      ? "确认观点与论证"
      : stage === "narrative"
        ? "确认叙事结构"
        : "确认脚本与镜头需求";

  return (
    <div className="script-studio">
      <header className="script-header">
        <div>
          <div className="script-eyebrow">
            <Clapperboard size={14} /> SCRIPT & STORYBOARD
          </div>
          <h1>脚本与分镜</h1>
          <p>观点、叙事、表达分阶段审核；修改可以定位到具体段落。</p>
        </div>
        <span className="script-sample-label">交互样例 · Mock 数据</span>
      </header>

      <section className="script-brief-card">
        <div className="script-brief-icon">
          <FileText size={18} />
        </div>
        <div className="script-brief-copy">
          <span>当前创作简报 · {snapshot.brief.targetDuration}</span>
          <strong>{snapshot.brief.title}</strong>
          <p>{snapshot.brief.topic}</p>
        </div>
        <div className="script-brief-audience">
          <span>目标受众</span>
          <strong>{snapshot.brief.audience}</strong>
        </div>
      </section>

      <nav className="script-stage-nav" aria-label="脚本生产阶段">
        {stages.map((item, index) => {
          const approved =
            item.id === "thesis"
              ? thesisApproved
              : item.id === "narrative"
                ? narrativeApproved
                : scriptApproved;
          return (
            <button
              type="button"
              key={item.id}
              className={stage === item.id ? "script-stage-step active" : "script-stage-step"}
              onClick={() => {
                setStage(item.id);
                setError("");
              }}
            >
              <span className="script-stage-number">0{index + 1}</span>
              <span className="script-stage-copy">
                <strong>{item.title}</strong>
                <small>{item.description}</small>
              </span>
              <StageStatus approved={approved} />
              {index < stages.length - 1 && <ArrowRight className="script-stage-arrow" size={15} />}
            </button>
          );
        })}
      </nav>

      <section className="script-workspace">
        <div className="script-workspace-heading">
          <div>
            <span className="script-kicker">CURRENT STAGE</span>
            <h2>{currentStage?.title}</h2>
            <p>{currentStage?.description}</p>
          </div>
          <span className="script-version">工作版本 v{snapshot.version}</span>
        </div>

        {stage === "thesis" && (
          <div className="thesis-workspace">
            <section className="script-editor-card thesis-main-card">
              <div className="script-card-heading">
                <div>
                  <span className="script-kicker">THESIS</span>
                  <h3>核心观点</h3>
                </div>
                  <MessageSquareText size={17} />
              </div>
              <label className="script-field-label" htmlFor="core-thesis">
                一句话核心命题
              </label>
              <textarea
                id="core-thesis"
                value={snapshot.thesis.coreThesis}
                onChange={(event) =>
                  void updateThesis(event.target.value, snapshot.thesis.audiencePromise)
                }
                rows={4}
              />
              <label className="script-field-label" htmlFor="audience-promise">
                观众看完能获得什么
              </label>
              <textarea
                id="audience-promise"
                value={snapshot.thesis.audiencePromise}
                onChange={(event) =>
                  void updateThesis(snapshot.thesis.coreThesis, event.target.value)
                }
                rows={3}
              />
              <div className="script-intent-note">
                <strong>创作者意图</strong>
                <p>{snapshot.brief.creatorIntent}</p>
              </div>
            </section>
            <section className="script-editor-card argument-card">
              <div className="script-card-heading">
                <div>
                  <span className="script-kicker">ARGUMENT MAP</span>
                  <h3>论证地图</h3>
                </div>
                <GitBranch size={17} />
              </div>
              {snapshot.thesis.arguments.map((argument, index) => (
                <label className="argument-item" key={argument.id}>
                  <span className="argument-index">0{index + 1}</span>
                  <span className="argument-copy">
                    <strong>{argument.label}</strong>
                    <textarea
                      aria-label={argument.label}
                      value={argument.content}
                      onChange={(event) => void updateArgument(argument.id, event.target.value)}
                      rows={3}
                    />
                  </span>
                </label>
              ))}
              <p className="script-helper">
                把核心判断、支持论据和反方边界分开检查，避免用流畅表达掩盖论证缺口。
              </p>
            </section>
          </div>
        )}

        {stage === "narrative" && (
          <div className="narrative-workspace">
            <section className="script-editor-card beat-list-card">
              <div className="script-card-heading">
                <div>
                  <span className="script-kicker">NARRATIVE PLAN</span>
                  <h3>叙事 Beat</h3>
                </div>
                <span className="script-count">{snapshot.narrative.beats.length} BEATS</span>
              </div>
              <div className="beat-list">
                {snapshot.narrative.beats.map((beat, index) => (
                  <button
                    type="button"
                    key={beat.id}
                    className={selectedBeatId === beat.id ? "beat-item selected" : "beat-item"}
                    onClick={() => setSelectedBeatId(beat.id)}
                  >
                    <span className="beat-number">0{index + 1}</span>
                    <span>
                      <strong>{beat.title}</strong>
                      <small>{beat.function}</small>
                    </span>
                    <ArrowRight size={14} />
                  </button>
                ))}
              </div>
              <div className="script-beat-flow">
                {snapshot.narrative.beats.map((beat, index) => (
                  <span key={beat.id} className={index === 0 ? "flow-node first" : "flow-node"}>
                    {beat.function}
                  </span>
                ))}
              </div>
            </section>
            <section className="script-editor-card beat-detail-card">
              <div className="script-card-heading">
                <div>
                  <span className="script-kicker">BEAT DESIGN</span>
                  <h3>{selectedBeat?.title ?? "选择一个 Beat"}</h3>
                </div>
                <span className="script-count">{selectedBeat?.function}</span>
              </div>
              {selectedBeat ? (
                <>
                  <label className="script-field-label" htmlFor="beat-purpose">
                    这一段在叙事中承担什么任务
                  </label>
                  <textarea
                    id="beat-purpose"
                    value={selectedBeat.purpose}
                    onChange={(event) =>
                      void updateBeat(selectedBeat.id, {
                        purpose: event.target.value,
                        transition: selectedBeat.transition,
                        emotionalIntent: selectedBeat.emotionalIntent,
                      })
                    }
                    rows={4}
                  />
                  <label className="script-field-label" htmlFor="beat-transition">
                    如何连接前后段落
                  </label>
                  <textarea
                    id="beat-transition"
                    value={selectedBeat.transition}
                    onChange={(event) =>
                      void updateBeat(selectedBeat.id, {
                        purpose: selectedBeat.purpose,
                        transition: event.target.value,
                        emotionalIntent: selectedBeat.emotionalIntent,
                      })
                    }
                    rows={3}
                  />
                  <label className="script-field-label" htmlFor="beat-emotion">
                    情绪意图
                  </label>
                  <input
                    id="beat-emotion"
                    value={selectedBeat.emotionalIntent}
                    onChange={(event) =>
                      void updateBeat(selectedBeat.id, {
                        purpose: selectedBeat.purpose,
                        transition: selectedBeat.transition,
                        emotionalIntent: event.target.value,
                      })
                    }
                  />
                </>
              ) : (
                <p className="script-helper">选择一个 Beat，编辑它的叙事目的和信息衔接。</p>
              )}
            </section>
          </div>
        )}

        {stage === "script" && (
          <div className="script-draft-workspace">
            <section className="script-editor-card segment-list-card">
              <div className="script-card-heading">
                <div>
                  <span className="script-kicker">SCRIPT DOCUMENT</span>
                  <h3>脚本段落</h3>
                </div>
                <span className="script-count">{snapshot.segments.length} SEGMENTS</span>
              </div>
              <div className="segment-list">
                {snapshot.segments.map((segment, index) => {
                  const beat = snapshot.narrative.beats.find((item) => item.id === segment.beatId);
                  return (
                    <button
                      type="button"
                      key={segment.id}
                      className={
                        selectedSegmentId === segment.id ? "segment-item selected" : "segment-item"
                      }
                      onClick={() => setSelectedSegmentId(segment.id)}
                    >
                      <span className="segment-number">0{index + 1}</span>
                      <span className="segment-copy">
                        <strong>{segment.title}</strong>
                        <small>{beat?.function} · {beat?.title}</small>
                      </span>
                      <span className="segment-version">v{segment.version}</span>
                    </button>
                  );
                })}
              </div>
            </section>
            <section className="script-editor-card segment-detail-card">
              {selectedSegment ? (
                <>
                  <div className="script-card-heading">
                    <div>
                      <span className="script-kicker">SEGMENT DETAIL</span>
                      <h3>{selectedSegment.title}</h3>
                    </div>
                    <span className="script-count">段落 v{selectedSegment.version}</span>
                  </div>
                  <div className="segment-context">
                    <span>关联 Beat</span>
                    <strong>{snapshot.narrative.beats[selectedBeatIndex]?.title ?? "未关联"}</strong>
                  </div>
                  <label className="script-field-label" htmlFor="segment-narration">
                    旁白 / 台词
                  </label>
                  <textarea
                    id="segment-narration"
                    value={selectedSegment.narration}
                    onChange={(event) =>
                      void updateSegment(selectedSegment.id, {
                        narration: event.target.value,
                        shotRequest: selectedSegment.shotRequest,
                      })
                    }
                    rows={6}
                  />
                  <div className="shot-request-heading">
                    <div>
                      <span className="script-kicker">SHOT REQUEST</span>
                      <h4>镜头需求</h4>
                    </div>
                    <span>不是关键词，而是叙事任务</span>
                  </div>
                  <label className="script-field-label" htmlFor="shot-purpose">
                    镜头要帮助观众理解什么
                  </label>
                  <textarea
                    id="shot-purpose"
                    value={selectedSegment.shotRequest.narrativePurpose}
                    onChange={(event) =>
                      void updateSegment(selectedSegment.id, {
                        narration: selectedSegment.narration,
                        shotRequest: {
                          ...selectedSegment.shotRequest,
                          narrativePurpose: event.target.value,
                        },
                      })
                    }
                    rows={2}
                  />
                  <label className="script-field-label" htmlFor="shot-visual">
                    画面表达意图
                  </label>
                  <textarea
                    id="shot-visual"
                    value={selectedSegment.shotRequest.visualIntent}
                    onChange={(event) =>
                      void updateSegment(selectedSegment.id, {
                        narration: selectedSegment.narration,
                        shotRequest: {
                          ...selectedSegment.shotRequest,
                          visualIntent: event.target.value,
                        },
                      })
                    }
                    rows={2}
                  />
                  <label className="script-field-label" htmlFor="shot-must-show">
                    必须呈现 / 需要核验
                  </label>
                  <textarea
                    id="shot-must-show"
                    value={selectedSegment.shotRequest.mustShow}
                    onChange={(event) =>
                      void updateSegment(selectedSegment.id, {
                        narration: selectedSegment.narration,
                        shotRequest: {
                          ...selectedSegment.shotRequest,
                          mustShow: event.target.value,
                        },
                      })
                    }
                    rows={2}
                  />
                  <div className="segment-actions">
                    <button
                      type="button"
                      className="script-rerun-button"
                      onClick={() => void rerunCurrentSegment()}
                      disabled={busy || !narrativeApproved}
                      title={!narrativeApproved ? "请先审核通过叙事设计" : "仅替换当前段落的示例草稿"}
                    >
                      <RefreshCw size={14} /> 模拟重跑当前段落
                    </button>
                    <span>只更新当前段落，其余段落保持不变</span>
                  </div>
                </>
              ) : (
                <p className="script-helper">选择一个脚本段落开始审核。</p>
              )}
            </section>
          </div>
        )}

        {stage === "script" && !narrativeApproved && (
          <p className="script-prerequisite">
            <ShieldCheck size={15} /> 脚本与镜头需求依赖已审核的叙事结构。请先完成上一阶段审核。
          </p>
        )}

        <div className="script-review-footer">
          <div>
            <span className="script-kicker">CREATOR REVIEW</span>
            <strong>{stageApproved ? "本阶段已审核通过" : "等待创作者审核"}</strong>
            <small>
              {approvalBlocked
                ? stage === "narrative"
                  ? "需要先确认观点与论证。"
                  : "需要先确认叙事设计。"
                : "确认后会记录一个新版本；后续修改会使当前阶段重新进入草稿。"}
            </small>
          </div>
          <button
            type="button"
            className="script-approve-button"
            disabled={busy || Boolean(approvalBlocked) || Boolean(stageApproved)}
            onClick={() => void approveCurrentStage()}
          >
            <ShieldCheck size={15} /> {approvalLabel}
          </button>
        </div>

        {error && <p className="script-error" role="alert">{error}</p>}
      </section>

      <section className="script-history-panel">
        <div className="script-history-heading">
          <History size={16} />
          <strong>审核与版本记录</strong>
        </div>
        <div className="script-history-list">
          {snapshot.history.map((entry) => (
            <div className="script-history-item" key={entry.version}>
              <span>v{entry.version}</span>
              <div>
                <strong>{entry.label}</strong>
                <small>{entry.detail}</small>
              </div>
            </div>
          ))}
        </div>
        <p className="script-mock-note">
          <Play size={12} /> 当前为交互原型：示例简报、示例脚本和“模拟重跑”使用本地 Mock 数据，不代表已接入研究 Agent 或真实模型。
        </p>
      </section>
    </div>
  );
}
