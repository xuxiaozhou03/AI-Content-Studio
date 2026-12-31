import { useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, AudioLines, ChevronUp, Paperclip, Sparkles, X } from "lucide-react";
import type { ScriptDocument } from "../script-studio/model";
import type { AiSelectionContext, WorkspaceStage } from "./model";
import { createMockCreativeSuggestion, type MockCreativeSuggestion } from "./mockCreativeAgent";

interface GlobalAiComposerProps {
  scopeLabel: string;
  scopeKey: string;
  context: AiSelectionContext | null;
  activeStage: WorkspaceStage;
  scriptDocument: ScriptDocument | null;
  onDocumentChange: (document: ScriptDocument | null, label?: string) => void;
  onClearContext: () => void;
}

interface LocalTask {
  id: string;
  prompt: string;
  contextLabel: string;
  status: "suggestion" | "applied" | "undone" | "rejected" | "conflict";
  context: AiSelectionContext;
  suggestion: MockCreativeSuggestion;
}

export function GlobalAiComposer({
  scopeLabel,
  scopeKey,
  context,
  activeStage,
  scriptDocument,
  onDocumentChange,
  onClearContext,
}: GlobalAiComposerProps) {
  const [prompt, setPrompt] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [tasksByScope, setTasksByScope] = useState<Record<string, LocalTask[]>>({});
  const tasks = tasksByScope[scopeKey] ?? [];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = prompt.trim();
    if (!value) return;

    const projectId =
      context?.projectId ?? (scopeKey.startsWith("project:") ? scopeKey.slice(8) : undefined);
    const projectTitle =
      context?.projectTitle ??
      (scopeLabel.startsWith("项目：") ? scopeLabel.slice("项目：".length) : undefined);
    const requestContext: AiSelectionContext = {
      label: context?.label ?? scopeLabel,
      text: context?.text ?? "",
      stage: context?.stage ?? activeStage,
      ...(projectId ? { projectId } : {}),
      ...(projectTitle ? { projectTitle } : {}),
      ...(context?.creatorId ? { creatorId: context.creatorId } : {}),
      ...(context?.targetId ? { targetId: context.targetId } : {}),
    };
    const suggestion = createMockCreativeSuggestion(scriptDocument, requestContext, value);
    const task: LocalTask = {
      id: suggestion.id,
      prompt: value,
      contextLabel: requestContext.label,
      context: requestContext,
      status: "suggestion",
      suggestion,
    };

    setTasksByScope((current) => ({
      ...current,
      [scopeKey]: [task, ...(current[scopeKey] ?? [])],
    }));
    setPrompt("");
    setExpanded(true);
  }

  function updateTask(taskId: string, status: LocalTask["status"]) {
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;

    const expectedDocument =
      status === "undone" ? task.suggestion.proposedDocument : task.suggestion.beforeDocument;
    if (
      (status === "applied" || status === "undone") &&
      JSON.stringify(scriptDocument) !== JSON.stringify(expectedDocument)
    ) {
      setTasksByScope((current) => ({
        ...current,
        [scopeKey]: (current[scopeKey] ?? []).map((item) =>
          item.id === taskId ? { ...item, status: "conflict" } : item,
        ),
      }));
      return;
    }

    if (status === "applied") {
      const action = task.status === "undone" ? "恢复建议" : "应用建议";
      onDocumentChange(task.suggestion.proposedDocument, `${action} · ${task.suggestion.title}`);
    } else if (status === "undone") {
      onDocumentChange(task.suggestion.beforeDocument, `撤销建议 · ${task.suggestion.title}`);
    }

    setTasksByScope((current) => ({
      ...current,
      [scopeKey]: (current[scopeKey] ?? []).map((item) =>
        item.id === taskId ? { ...item, status } : item,
      ),
    }));
  }

  function regenerateTask(taskId: string) {
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;

    const suggestion = createMockCreativeSuggestion(scriptDocument, task.context, task.prompt);
    setTasksByScope((current) => ({
      ...current,
      [scopeKey]: (current[scopeKey] ?? []).map((item) =>
        item.id === taskId ? { ...item, suggestion, status: "suggestion" } : item,
      ),
    }));
  }

  return (
    <section
      className={`global-ai-console ${expanded ? "expanded" : ""}`}
      aria-label="AI 创作控制台"
    >
      {expanded && (
        <div className="ai-console-expanded-content">
          <div className="ai-console-expanded-heading">
            <div>
              <span className="studio-eyebrow">MOCK CREATIVE WORKSPACE</span>
              <h2>创作对话</h2>
            </div>
            <button
              className="ai-console-icon-button"
              type="button"
              aria-label="收起 AI 工作空间"
              onClick={() => setExpanded(false)}
            >
              <ChevronUp size={18} />
            </button>
          </div>
          {tasks.length === 0 ? (
            <div className="ai-console-empty">
              <Sparkles size={20} />
              <strong>先用 Mock Agent 跑通创作审核流程。</strong>
              <span>提出修改要求后，会生成结构化建议；确认前不会修改项目内容。</span>
            </div>
          ) : (
            <div className="ai-task-list" aria-live="polite">
              {tasks.map((task) => (
                <article className="ai-task-card mock-ai-task-card" key={task.id}>
                  <div className="ai-task-card-heading">
                    <span>
                      <Sparkles size={14} /> {task.suggestion.title}
                    </span>
                    <span className={`ai-prototype-status ai-task-status-${task.status}`}>
                      {task.status === "applied"
                        ? "已应用"
                        : task.status === "undone"
                          ? "已撤销"
                          : task.status === "rejected"
                            ? "已拒绝"
                            : task.status === "conflict"
                              ? "内容已变化"
                              : "待审核"}
                    </span>
                  </div>
                  <p>{task.prompt}</p>
                  <div className="mock-suggestion-summary">{task.suggestion.summary}</div>
                  <div className="mock-change-list">
                    {task.suggestion.changes.map((change) => (
                      <section className="mock-change-item" key={change.id}>
                        <strong>{change.label}</strong>
                        <div className="mock-change-columns">
                          <div>
                            <span>修改前</span>
                            <p>{change.before}</p>
                          </div>
                          <div>
                            <span>建议修改</span>
                            <p>{change.after}</p>
                          </div>
                        </div>
                      </section>
                    ))}
                  </div>
                  {!task.suggestion.canApply && task.status === "suggestion" && (
                    <p className="mock-suggestion-warning" role="status">
                      {task.suggestion.summary}
                    </p>
                  )}
                  <div className="mock-suggestion-disclaimer">
                    <span>MOCK DATA</span>
                    <p>
                      本地模拟结果，仅验证结构化输出、差异审核与版本操作，不代表真实 Agent
                      研究结论。未审核建议仅保存在当前会话；确认应用后会保存到本机项目和版本历史。
                    </p>
                  </div>
                  <div className="mock-suggestion-actions">
                    {task.status === "suggestion" && (
                      <>
                        <button
                          className="studio-secondary-button"
                          type="button"
                          onClick={() => updateTask(task.id, "rejected")}
                        >
                          拒绝建议
                        </button>
                        {task.suggestion.canApply && (
                          <button
                            className="studio-primary-button"
                            type="button"
                            onClick={() => updateTask(task.id, "applied")}
                          >
                            确认应用修改
                          </button>
                        )}
                      </>
                    )}
                    {task.status === "applied" && (
                      <button
                        className="studio-secondary-button"
                        type="button"
                        onClick={() => updateTask(task.id, "undone")}
                      >
                        撤销本次应用
                      </button>
                    )}
                    {task.status === "undone" && (
                      <button
                        className="studio-primary-button"
                        type="button"
                        onClick={() => updateTask(task.id, "applied")}
                      >
                        恢复此版本
                      </button>
                    )}
                    {task.status === "conflict" && (
                      <button
                        className="studio-primary-button"
                        type="button"
                        onClick={() => regenerateTask(task.id)}
                      >
                        基于最新内容重新生成
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      <form className="global-ai-composer" onSubmit={submit}>
        <div className="ai-composer-heading">
          <div className="ai-composer-brand">
            <span className="ai-composer-mark">
              <Sparkles size={15} />
            </span>
            <strong>Mock 创作 Agent</strong>
            <span className="ai-scope-label">
              {context ? `针对：${context.label}` : scopeLabel}
            </span>
          </div>
          <div className="ai-composer-controls">
            <span className="mock-mode-indicator">本地模拟</span>
            <button
              className="ai-console-icon-button"
              type="button"
              aria-label={expanded ? "收起 AI 工作空间" : "展开 AI 工作空间"}
              onClick={() => setExpanded((current) => !current)}
            >
              {expanded ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
            </button>
          </div>
        </div>

        {context && (
          <div className="ai-context-chip">
            <span>
              <Paperclip size={12} /> 已引用 {context.label}
            </span>
            <span className="ai-context-preview">{context.text}</span>
            <button type="button" aria-label="移除选中上下文" onClick={onClearContext}>
              <X size={13} />
            </button>
          </div>
        )}

        <div className="ai-composer-input-row">
          <textarea
            aria-label="告诉 AI 你想做什么"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="描述目标、提出修改，Mock Agent 将生成可审核的结构化建议……"
            rows={1}
          />
          <button
            className="ai-composer-submit"
            type="submit"
            disabled={!prompt.trim()}
            aria-label="提交给 AI"
          >
            <ArrowUp size={17} />
          </button>
        </div>
        <div className="ai-composer-footer">
          <span>
            <AudioLines size={12} /> Mock 模式 · 不调用外部模型，不发送项目内容
          </span>
          <span>Enter 发送 · Shift + Enter 换行</span>
        </div>
      </form>
    </section>
  );
}
