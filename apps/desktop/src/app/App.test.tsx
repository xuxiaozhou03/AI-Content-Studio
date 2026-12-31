import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { App } from "./App";

vi.mock("../services/runtime", () => ({
  getRuntimeStatus: vi.fn().mockResolvedValue({
    state: "stopped",
    message: "运行时尚未启动。",
  }),
  startRuntime: vi.fn().mockResolvedValue({
    status: { state: "running", message: "运行时已启动。" },
  }),
  stopRuntime: vi.fn().mockResolvedValue({
    status: { state: "stopped", message: "运行时已停止。" },
  }),
}));

describe("project-centric creative workspace", () => {
  it("shows video projects as the primary overview", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "让每个想法，成为一条作品。" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "视频项目" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /为什么越忙，越难专注/ })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "AI 创作控制台" })).toBeInTheDocument();
  });

  it("creates a project with a selected creator profile", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "新建视频项目" }));
    fireEvent.change(screen.getByLabelText("项目名称"), {
      target: { value: "我的新视频" },
    });
    fireEvent.change(screen.getByLabelText("使用哪个创作者风格？"), {
      target: { value: "creator-b" },
    });
    fireEvent.click(screen.getByRole("button", { name: "创建项目并开始" }));

    expect(screen.getByRole("heading", { name: "我的新视频" })).toBeInTheDocument();
    expect(screen.getByText(/PROJECT WORKSPACE · 创作者 B/)).toBeInTheDocument();
  });

  it("passes selected workspace text into the global AI context", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /为什么越忙，越难专注/ }));

    const selectedText = screen.getByText("从注意力被切碎的日常体验，解释现代人的专注困境。");
    const range = document.createRange();
    range.selectNodeContents(selectedText);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    fireEvent.mouseUp(selectedText);

    expect(screen.getByText(/已引用 创作设计选区/)).toBeInTheDocument();
    expect(screen.getAllByText(/从注意力被切碎的日常体验/)).toHaveLength(2);
  });

  it("clears the selected context when navigating to another project stage", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /为什么越忙，越难专注/ }));

    const selectedText = screen.getByText("从注意力被切碎的日常体验，解释现代人的专注困境。");
    const range = document.createRange();
    range.selectNodeContents(selectedText);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    fireEvent.mouseUp(selectedText);

    fireEvent.click(screen.getByRole("button", { name: /剪辑合成/ }));

    expect(screen.queryByText(/已引用 创作设计选区/)).not.toBeInTheDocument();
  });

  it("keeps the production flow focused on creative design, editing and delivery", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /为什么越忙，越难专注/ }));

    expect(screen.getByRole("navigation", { name: "项目阶段导航" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "创作设计" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "剪辑合成" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "质量与交付" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "素材理解" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "视听方案" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /创作设计/ })).toHaveAttribute(
      "aria-current",
      "step",
    );
  });

  it("opens a project-wide asset library outside the production stage navigation", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /为什么越忙，越难专注/ }));

    fireEvent.click(screen.getByRole("button", { name: "项目素材库" }));

    expect(screen.getByRole("region", { name: "项目素材库" })).toBeInTheDocument();
    expect(screen.getByText("素材库尚为空")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "项目阶段导航" })).toBeInTheDocument();
  });

  it("supports multiple creator profiles", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /创作者档案/ }));
    expect(screen.getByRole("heading", { name: "你的创作者" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /创作者 A/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /创作者 B/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /创作者 B/ }));
    expect(screen.getByRole("heading", { name: "创作者 B · 创作者档案" })).toBeInTheDocument();
  });

  it("uses creator profile selections as AI context", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /创作者档案/ }));
    fireEvent.click(screen.getByRole("button", { name: /创作者 B/ }));

    const creatorHeading = screen.getByRole("heading", { name: "创作者 B · 创作者档案" });
    const creatorPanel = creatorHeading.closest(".creator-detail-page");
    expect(creatorPanel).not.toBeNull();
    const selectedText = within(creatorPanel as HTMLElement).getByText(
      "让系统理解你的表达方式，但每一条判断都由你掌控。",
    );
    const range = document.createRange();
    range.selectNodeContents(selectedText);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    fireEvent.mouseUp(selectedText);

    expect(screen.getByText(/已引用 创作者档案选区/)).toBeInTheDocument();
  });

  it("keeps a global AI composer available inside a project", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /为什么越忙，越难专注/ }));

    const input = screen.getByRole("textbox", { name: "告诉 AI 你想做什么" });
    fireEvent.change(input, { target: { value: "重新设计开场的叙事节奏" } });
    fireEvent.click(screen.getByRole("button", { name: "提交给 AI" }));

    expect(screen.getByText("重新设计开场的叙事节奏")).toBeInTheDocument();
    expect(screen.getByText(/尚未连接真实 Agent/)).toBeInTheDocument();
  });

  it("keeps AI task history isolated between projects", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /为什么越忙，越难专注/ }));

    const input = screen.getByRole("textbox", { name: "告诉 AI 你想做什么" });
    fireEvent.change(input, { target: { value: "只针对项目 A 的任务" } });
    fireEvent.click(screen.getByRole("button", { name: "提交给 AI" }));
    expect(screen.getByText("只针对项目 A 的任务")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "创作总览" }));
    fireEvent.click(screen.getByRole("button", { name: /一座城市如何记住它的过去/ }));

    expect(screen.queryByText("只针对项目 A 的任务")).not.toBeInTheDocument();
    expect(screen.getByText("把目标交给 AI，继续你的创作。")).toBeInTheDocument();
  });

  it("clears an unsent prompt when switching project context", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /为什么越忙，越难专注/ }));

    const input = screen.getByRole("textbox", { name: "告诉 AI 你想做什么" });
    fireEvent.change(input, { target: { value: "这是项目 A 的未发送草稿" } });

    fireEvent.click(screen.getByRole("button", { name: "创作总览" }));
    fireEvent.click(screen.getByRole("button", { name: /一座城市如何记住它的过去/ }));

    expect(screen.getByRole("textbox", { name: "告诉 AI 你想做什么" })).toHaveValue("");
  });

  it("keeps visual, sound and asset requirements inside each generated shot", async () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /为什么越忙，越难专注/ }));

    fireEvent.change(screen.getByLabelText("主题 / 要讨论的问题"), {
      target: { value: "为什么越忙越难专注" },
    });
    fireEvent.change(screen.getByLabelText("你的核心观点 / 立场"), {
      target: { value: "问题不只是任务太多，而是注意力被持续切碎。" },
    });
    fireEvent.click(screen.getByRole("button", { name: /生成观点结构/ }));
    fireEvent.click(screen.getByRole("button", { name: /设计叙事结构/ }));
    fireEvent.click(screen.getByRole("button", { name: /生成脚本与镜头需求/ }));

    expect(screen.getByRole("heading", { name: "把最终视频拆成段落和镜头" })).toBeInTheDocument();
    expect(screen.getAllByLabelText("画面视觉 / 景别 / 运镜")[0]).toBeInTheDocument();
    expect(screen.getAllByLabelText("声音设计 / 音效")[0]).toBeInTheDocument();
    expect(screen.getAllByLabelText("素材需求 / 检索条件")[0]).toBeInTheDocument();
    expect(screen.getAllByText("待从项目素材库检索")[0]).toBeInTheDocument();
  });
});
