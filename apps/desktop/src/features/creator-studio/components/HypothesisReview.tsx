import { useState } from "react";
import { Check, ChevronRight, Lightbulb, Quote, ThumbsDown } from "lucide-react";
import {
  dimensions,
  feedbackReasons,
  type DimensionId,
  type HypothesisState,
  type StyleHypothesis,
  type WorkSource,
} from "../model";
import { StateLabel } from "./StateLabel";

interface HypothesisReviewProps {
  dimension: DimensionId;
  hypotheses: StyleHypothesis[];
  sources: WorkSource[];
  selectedId: string;
  feedbackReason: string;
  onSelectHypothesis: (id: string) => void;
  onFeedbackReasonChange: (reason: string) => void;
  onUpdateState: (state: HypothesisState, reason: string) => void;
  onRecordProjectFeedback: (reason: string) => void;
  onSaveEdit: (statement: string) => void;
}

export function HypothesisReview({
  dimension,
  hypotheses,
  sources,
  selectedId,
  feedbackReason,
  onSelectHypothesis,
  onFeedbackReasonChange,
  onUpdateState,
  onRecordProjectFeedback,
  onSaveEdit,
}: HypothesisReviewProps) {
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState("");
  const visibleHypotheses = hypotheses.filter((item) => item.dimension === dimension);
  const selected = hypotheses.find((item) => item.id === selectedId);
  const evidence =
    selected?.sourceIds
      .map((id) => sources.find((source) => source.id === id))
      .filter((source): source is WorkSource => Boolean(source)) ?? [];

  function startEditing() {
    if (!selected) return;
    setEditText(selected.statement);
    setEditing(true);
  }

  function saveEdit() {
    if (!editText.trim()) return;
    onSaveEdit(editText.trim());
    setEditing(false);
  }

  return (
    <div className="review-layout">
      <div className="hypothesis-list">
        <div className="review-panel-heading">
          <strong>{dimensions.find((item) => item.id === dimension)?.title}</strong>
          <span>{visibleHypotheses.length} 项判断</span>
        </div>
        {visibleHypotheses.map((item) => (
          <button
            className={selectedId === item.id ? "hypothesis-row active" : "hypothesis-row"}
            key={item.id}
            type="button"
            onClick={() => {
              onSelectHypothesis(item.id);
              setEditing(false);
            }}
          >
            <span className="hypothesis-row-copy">
              <strong>{item.title}</strong>
              <small>{item.scope}</small>
            </span>
            <StateLabel state={item.state} />
            <ChevronRight size={14} />
          </button>
        ))}
      </div>

      {selected && (
        <div className="hypothesis-detail">
          <div className="detail-topline">
            <span>风格判断 · {selected.id.toUpperCase()}</span>
            <StateLabel state={selected.state} />
          </div>
          <h3>{selected.title}</h3>
          {editing ? (
            <div className="edit-hypothesis">
              <label htmlFor="hypothesis-edit">修正这条判断</label>
              <textarea
                id="hypothesis-edit"
                value={editText}
                onChange={(event) => setEditText(event.target.value)}
                rows={4}
              />
              <div className="edit-actions">
                <button type="button" className="subtle-action" onClick={() => setEditing(false)}>
                  取消
                </button>
                <button
                  type="button"
                  className="confirm-action"
                  onClick={saveEdit}
                  disabled={!editText.trim()}
                >
                  保存修正
                </button>
              </div>
            </div>
          ) : (
            <p className="hypothesis-statement">{selected.statement}</p>
          )}

          <div className="confidence-line">
            <span>判断置信度（示例）</span>
            <strong>{selected.confidence}%</strong>
          </div>
          <div className="confidence-track">
            <span style={{ width: `${selected.confidence}%` }} />
          </div>
          <div className="scope-line">
            <span>适用范围</span>
            <strong>{selected.scope}</strong>
          </div>

          <div className="evidence-heading">
            <strong>依据与来源</strong>
            <span>{evidence.length} 条关联来源</span>
          </div>
          {evidence.map((source) => (
            <div className="evidence-item" key={source.id}>
              <Quote size={14} />
              <div>
                <strong>{source.title}</strong>
                <p>
                  {source.kind === "reference"
                    ? "参考案例：仅作为方法观察，不写入个人稳定规则。"
                    : "个人实践：可作为个人偏好假设的证据，仍需跨作品验证或本人确认。"}
                </p>
              </div>
              <span>{source.kind === "reference" ? "REFERENCE" : "PRACTICE"}</span>
            </div>
          ))}

          <div className="feedback-control">
            <label htmlFor="feedback-reason">反馈原因</label>
            <select
              id="feedback-reason"
              value={feedbackReason}
              onChange={(event) => onFeedbackReasonChange(event.target.value)}
            >
              {feedbackReasons.map((reason) => (
                <option key={reason}>{reason}</option>
              ))}
            </select>
            {feedbackReason === "只适用于当前项目" && (
              <p className="project-intent-note">
                这条反馈只记录为当前项目要求，不会更新长期 Creator Profile。
              </p>
            )}
          </div>

          <div className="review-actions">
            {feedbackReason === "只适用于当前项目" ? (
              <button
                type="button"
                className="confirm-action"
                onClick={() => onRecordProjectFeedback(feedbackReason)}
              >
                <Check size={14} /> 仅记录项目反馈
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="reject-action"
                  onClick={() => onUpdateState("rejected", feedbackReason)}
                >
                  <ThumbsDown size={14} /> 拒绝判断
                </button>
                <button
                  type="button"
                  className="confirm-action"
                  onClick={() => onUpdateState("confirmed", feedbackReason)}
                  disabled={selected.state === "confirmed"}
                >
                  <Check size={14} /> 确认规则
                </button>
              </>
            )}
            <button type="button" className="edit-action" onClick={startEditing}>
              <Lightbulb size={14} /> 修改判断
            </button>
          </div>
          {selected.feedback && <p className="last-feedback">最近反馈：{selected.feedback}</p>}
        </div>
      )}
    </div>
  );
}
