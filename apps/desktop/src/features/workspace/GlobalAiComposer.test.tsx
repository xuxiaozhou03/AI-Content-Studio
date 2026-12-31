import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getAgentProviders,
  getRuntimeStatus,
  runAgent,
  startRuntime,
} from "../../services/runtime";
import { GlobalAiComposer } from "./GlobalAiComposer";

vi.mock("../../services/runtime", () => ({
  getAgentProviders: vi.fn(),
  getRuntimeStatus: vi.fn(),
  runAgent: vi.fn(),
  startRuntime: vi.fn(),
}));

const providerResponse = {
  providers: [
    {
      id: "openai" as const,
      name: "OpenAI API",
      installed: true,
      authenticated: null,
      credentialConfigured: true,
      capabilities: ["text-generation"],
      executable: true,
      model: "gpt-6.2-sol",
    },
  ],
};

describe("GlobalAiComposer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(startRuntime).mockResolvedValue({
      success: true,
      status: { state: "running", message: "Runtime ready" },
    });
    vi.mocked(getAgentProviders).mockResolvedValue(providerResponse);
    vi.mocked(getRuntimeStatus).mockResolvedValue({
      state: "running",
      message: "Runtime ready",
    });
    vi.mocked(runAgent).mockResolvedValue({
      requestId: "request-1",
      status: "completed",
      provider: "openai",
      model: "gpt-6.2-sol",
      assistantMessage: "建议从一个具体场景切入。",
      applied: false,
    });
  });

  it("starts the local runtime and discovers configured providers", async () => {
    render(
      <GlobalAiComposer
        scopeLabel="项目创作"
        scopeKey="project-1"
        context={null}
        onClearContext={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(startRuntime).toHaveBeenCalledOnce();
      expect(getAgentProviders).toHaveBeenCalledOnce();
      expect(screen.getByRole("combobox", { name: "选择 AI Provider" })).toHaveValue("openai");
      expect(screen.getByText(/对话和引用内容将发送至所选模型服务/)).toBeInTheDocument();
    });
  });

  it("waits for a Runtime process that is still starting", async () => {
    vi.mocked(startRuntime).mockResolvedValueOnce({
      success: true,
      status: { state: "starting", message: "Runtime starting" },
    });

    render(
      <GlobalAiComposer
        scopeLabel="项目创作"
        scopeKey="project-1"
        context={null}
        onClearContext={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(getRuntimeStatus).toHaveBeenCalled();
      expect(getAgentProviders).toHaveBeenCalledOnce();
      expect(screen.getByRole("combobox", { name: "选择 AI Provider" })).toHaveValue("openai");
    });
  });

  it("sends project and selected Shot context to the configured Agent", async () => {
    render(
      <GlobalAiComposer
        scopeLabel="项目创作"
        scopeKey="project-1"
        context={{
          label: "主镜头",
          text: "Visual：人物近景",
          projectId: "project-1",
          projectTitle: "为什么越忙，越难专注？",
          creatorId: "creator-a",
          stage: "script",
        }}
        onClearContext={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "选择 AI Provider" })).toHaveValue("openai");
    });

    fireEvent.change(screen.getByRole("textbox", { name: "告诉 AI 你想做什么" }), {
      target: { value: "帮我优化这个镜头的画面表达" },
    });
    fireEvent.click(screen.getByRole("button", { name: "提交给 AI" }));

    await waitFor(() => {
      expect(runAgent).toHaveBeenCalledWith({
        provider: "openai",
        prompt: "帮我优化这个镜头的画面表达",
        context: expect.stringContaining("项目：为什么越忙，越难专注？"),
      });
      expect(screen.getByText("建议从一个具体场景切入。")).toBeInTheDocument();
      expect(screen.getByText("已生成建议 · 未应用")).toBeInTheDocument();
    });
  });

  it("includes prior turns in the next request for a continuous conversation", async () => {
    render(
      <GlobalAiComposer
        scopeLabel="项目创作"
        scopeKey="project-1"
        context={null}
        onClearContext={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "选择 AI Provider" })).toHaveValue("openai");
    });

    const input = screen.getByRole("textbox", { name: "告诉 AI 你想做什么" });
    fireEvent.change(input, { target: { value: "先帮我设计一个 Hook" } });
    fireEvent.click(screen.getByRole("button", { name: "提交给 AI" }));

    await waitFor(() => {
      expect(screen.getByText("建议从一个具体场景切入。")).toBeInTheDocument();
    });

    fireEvent.change(input, { target: { value: "再给我一个更有冲突感的版本" } });
    fireEvent.click(screen.getByRole("button", { name: "提交给 AI" }));

    await waitFor(() => {
      expect(runAgent).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          context: expect.stringContaining("用户：先帮我设计一个 Hook"),
        }),
      );
    });
  });

  it("does not enable submission when no provider is executable", async () => {
    vi.mocked(getAgentProviders).mockResolvedValue({ providers: [] });

    render(
      <GlobalAiComposer
        scopeLabel="项目创作"
        scopeKey="project-1"
        context={null}
        onClearContext={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("未配置 Provider")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "提交给 AI" })).toBeDisabled();
  });
});
