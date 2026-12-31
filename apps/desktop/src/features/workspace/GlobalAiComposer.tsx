import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  ChevronUp,
  Paperclip,
  Sparkles,
  X,
} from "lucide-react";
import type { AiSelectionContext } from "./model";

interface GlobalAiComposerProps {
  scopeLabel: string;
  scopeKey: string;
  context: AiSelectionContext | null;
  onClearContext: () => void;
}

interface LocalTask {
  id: number;
  prompt: string;
  contextLabel: string;
  contextText: string;
}

export function GlobalAiComposer({
  scopeLabel,
  scopeKey,
  context,
  onClearContext,
}: GlobalAiComposerProps) {
  const [prompt, setPrompt] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [tasksByScope, setTasksByScope] = useState<Record<string, LocalTask[]>>({});
  const tasks = tasksByScope[scopeKey] ?? [];

  useEffect(() => {
    setPrompt("");
  }, [scopeKey]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = prompt.trim();
    if (!value) return;

    setTasksByScope((current) => ({
      ...current,
      [scopeKey]: [
        {
          id: Date.now(),
          prompt: value,
          contextLabel: context?.label ?? scopeLabel,
          contextText: context?.text ?? "",
        },
        ...(current[scopeKey] ?? []),
      ],
    }));
    setPrompt("");
    setExpanded(true);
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
              <span className="studio-eyebrow">AI WORKSPACE</span>
              <h2>创作任务</h2>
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
              <strong>把目标交给 AI，继续你的创作。</strong>
              <span>复杂任务将在这里呈现计划、过程、产物和待确认事项。</span>
            </div>
          ) : (
            <div className="ai-task-list" aria-live="polite">
              {tasks.map((task) => (
                <article className="ai-task-card" key={task.id}>
                  <div className="ai-task-card-heading">
                    <span>
                      <Sparkles size={14} /> 任务意图 · {task.contextLabel}
                    </span>
                    <span className="ai-prototype-status">原型记录</span>
                  </div>
                  <p>{task.prompt}</p>
                  {task.contextText && (
                    <div className="ai-task-context">
                      引用内容：{task.contextText}
                    </div>
                  )}
                  <div className="ai-task-notice">
                    当前版本尚未连接真实 Agent，未执行任务，也未修改项目内容。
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
            <strong>AI 创作 Agent</strong>
            <span className="ai-scope-label">
              {context ? `针对：${context.label}` : scopeLabel}
            </span>
          </div>
          <button
            className="ai-console-icon-button"
            type="button"
            aria-label={expanded ? "收起 AI 工作空间" : "展开 AI 工作空间"}
            onClick={() => setExpanded((current) => !current)}
          >
            {expanded ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
          </button>
        </div>

        {context && (
          <div className="ai-context-chip">
            <span>
              <Paperclip size={12} /> 已引用 {context.label}
            </span>
            <span className="ai-context-preview">{context.text}</span>
            <button
              type="button"
              aria-label="移除选中上下文"
              onClick={onClearContext}
            >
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
            placeholder="描述目标、提出修改，或把整个创作任务交给 AI……"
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
            <AudioLines size={12} /> 项目上下文持续关联 · 可选中内容进行局部创作
          </span>
          <span>Enter 发送 · Shift + Enter 换行</span>
        </div>
      </form>
    </section>
  );
}
