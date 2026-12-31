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
import type { AgentProviderId } from "@studio/contracts";
import {
  getAgentProviders,
  getRuntimeStatus,
  runAgent,
  startRuntime,
} from "../../services/runtime";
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
  status: "running" | "completed" | "error";
  assistantMessage?: string;
  errorMessage?: string;
  provider?: string;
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
  const [providers, setProviders] = useState<
    { id: AgentProviderId; name: string; executable: boolean; model: string }[]
  >([]);
  const [selectedProvider, setSelectedProvider] = useState<AgentProviderId | "">("");
  const [runtimeMessage, setRuntimeMessage] = useState("正在连接本地 Agent Runtime…");
  const tasks = tasksByScope[scopeKey] ?? [];

  useEffect(() => {
    let active = true;

    async function connectRuntime() {
      try {
        const started = await startRuntime();
        if (!started.success) {
          throw new Error(started.status.message);
        }

        let runtimeStatus = started.status;
        const deadline = Date.now() + 8_000;
        while (runtimeStatus.state !== "running" && Date.now() < deadline) {
          await new Promise((resolve) => window.setTimeout(resolve, 150));
          runtimeStatus = await getRuntimeStatus();
          if (runtimeStatus.state === "error" || runtimeStatus.state === "unavailable") {
            throw new Error(runtimeStatus.message);
          }
        }
        if (runtimeStatus.state !== "running") {
          throw new Error("本地 Agent Runtime 启动超时，请重启应用后重试。");
        }

        const result = await getAgentProviders();
        if (!active) return;
        const available = result.providers.filter((provider) => provider.executable);
        setProviders(available);
        setSelectedProvider((current) => {
          if (current && available.some((provider) => provider.id === current)) {
            return current;
          }
          return available[0]?.id ?? "";
        });
        setRuntimeMessage(
          available.length > 0
            ? "本地 Agent Runtime 已连接"
            : "Runtime 已连接 · 请配置 Anthropic 或 OpenAI API Key",
        );
      } catch (error) {
        if (!active) return;
        setRuntimeMessage(
          error instanceof Error ? error.message : "无法连接本地 Agent Runtime。",
        );
      }
    }

    void connectRuntime();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setPrompt("");
  }, [scopeKey]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = prompt.trim();
    if (!value || !selectedProvider) return;

    const taskId = Date.now();
    const projectContext = [
      context?.projectTitle ? `项目：${context.projectTitle}` : scopeLabel,
      context?.projectId ? `项目 ID：${context.projectId}` : "",
      context?.creatorId ? `创作者 ID：${context.creatorId}` : "",
      context?.stage ? `创作阶段：${context.stage}` : "",
      context?.label ? `选中对象：${context.label}` : "",
      context?.text ? `对象内容：\\n${context.text}` : "",
    ]
      .filter(Boolean)
      .join("\\n");
    const conversationHistory = tasks
      .slice()
      .reverse()
      .flatMap((task) => [
        `用户：${task.prompt}`,
        ...(task.assistantMessage ? [`Agent：${task.assistantMessage}`] : []),
      ])
      .join("\\n")
      .slice(-8_000);
    const contextText = [
      projectContext,
      conversationHistory ? `此前对话：\\n${conversationHistory}` : "",
    ]
      .filter(Boolean)
      .join("\\n\\n")
      .slice(0, 16_000);

    const task: LocalTask = {
      id: taskId,
      prompt: value,
      contextLabel: context?.label ?? scopeLabel,
      contextText,
      status: "running",
      provider: selectedProvider,
    };

    setTasksByScope((current) => ({
      ...current,
      [scopeKey]: [task, ...(current[scopeKey] ?? [])],
    }));
    setPrompt("");
    setExpanded(true);

    try {
      const response = await runAgent({
        provider: selectedProvider,
        prompt: value,
        context: contextText,
      });
      if ("error" in response) {
        throw new Error(response.error.message);
      }
      setTasksByScope((current) => ({
        ...current,
        [scopeKey]: (current[scopeKey] ?? []).map((item) =>
          item.id === taskId
            ? {
                ...item,
                status: "completed" as const,
                assistantMessage: response.assistantMessage,
                provider: response.provider,
              }
            : item,
        ),
      }));
    } catch (error) {
      setTasksByScope((current) => ({
        ...current,
        [scopeKey]: (current[scopeKey] ?? []).map((item) =>
          item.id === taskId
            ? {
                ...item,
                status: "error" as const,
                errorMessage:
                  error instanceof Error ? error.message : "Agent 请求失败，请稍后重试。",
              }
            : item,
        ),
      }));
    }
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
              <strong>把目标交给 AI，继续你的创作。</strong>
              <span>Agent 会结合项目与选中内容给出建议；应用修改仍需后续审核确认。</span>
            </div>
          ) : (
            <div className="ai-task-list" aria-live="polite">
              {tasks.map((task) => (
                <article className="ai-task-card" key={task.id}>
                  <div className="ai-task-card-heading">
                    <span>
                      <Sparkles size={14} /> 创作请求 · {task.contextLabel}
                    </span>
                    <span className={`ai-prototype-status ai-task-status-${task.status}`}>
                      {task.status === "running"
                        ? "正在思考"
                        : task.status === "completed"
                          ? "已生成建议 · 未应用"
                          : "执行失败"}
                    </span>
                  </div>
                  <p>{task.prompt}</p>
                  {task.contextText && (
                    <div className="ai-task-context">项目上下文：{task.contextText}</div>
                  )}
                  {task.status === "running" && (
                    <div className="ai-task-notice">正在调用本地 Runtime 中已配置的 Provider…</div>
                  )}
                  {task.assistantMessage && (
                    <div className="ai-task-response">{task.assistantMessage}</div>
                  )}
                  {task.errorMessage && (
                    <div className="ai-task-error" role="alert">
                      {task.errorMessage}
                    </div>
                  )}
                  {task.status === "completed" && (
                    <div className="ai-task-notice">
                      当前返回的是创作建议，尚未写入项目。确认应用与版本记录将在后续闭环中接入。
                    </div>
                  )}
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
          <div className="ai-composer-controls">
            {providers.length > 0 ? (
              <select
                aria-label="选择 AI Provider"
                value={selectedProvider}
                onChange={(event) =>
                  setSelectedProvider(event.target.value as AgentProviderId)
                }
              >
                {providers.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.name} · {provider.model}
                  </option>
                ))}
              </select>
            ) : (
              <span className="ai-provider-unavailable">未配置 Provider</span>
            )}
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
            placeholder="描述目标、提出修改，或把整个创作任务交给 AI……"
            rows={1}
          />
          <button
            className="ai-composer-submit"
            type="submit"
            disabled={!prompt.trim() || !selectedProvider}
            aria-label="提交给 AI"
          >
            <ArrowUp size={17} />
          </button>
        </div>
        <div className="ai-composer-footer">
          <span>
            <AudioLines size={12} /> {runtimeMessage} · 选中内容后可进行局部讨论
          </span>
          <span>Enter 发送 · Shift + Enter 换行</span>
        </div>
      </form>
    </section>
  );
}
