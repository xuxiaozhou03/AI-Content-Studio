import { beforeEach, describe, expect, it, vi } from "vitest";\nimport { initialProjects } from "../features/workspace/model";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "./App";

describe("continuous project production workspace", () => {\n  beforeEach(() => {\n    window.localStorage.clear();\n  });
  it("opens directly into a simple project list without global product navigation", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "视频项目" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /为什么越忙，越难专注/ })).toBeInTheDocument();
    expect(screen.queryByText("AI CONTENT STUDIO")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /创作者档案/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Runtime 未连接/)).not.toBeInTheDocument();
  });

  it("creates a project with a selected creator style without a creator directory", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "新建视频项目" }));
    fireEvent.change(screen.getByLabelText("项目名称"), { target: { value: "我的新视频" } });
    fireEvent.change(screen.getByLabelText("使用哪个创作者风格？"), {
      target: { value: "creator-b" },
    });
    fireEvent.click(screen.getByRole("button", { name: "创建项目并开始" }));

    expect(screen.getByRole("heading", { name: "我的新视频" })).toBeInTheDocument();
    expect(screen.getByText(/PROJECT · 创作者 B/)).toBeInTheDocument();
  });

  it("shows all six production stages in one continuous page", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /为什么越忙，越难专注/ }));

    expect(screen.getByRole("navigation", { name: "项目流程导航" })).toBeInTheDocument();
    for (const title of ["创作简报", "观点", "叙事设计", "镜头 / 脚本", "合成预览", "交付"]) {
      expect(screen.getAllByText(title).length).toBeGreaterThan(0);
    }
    expect(screen.getByRole("button", { name: "返回项目" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "AI 创作控制台" })).toBeInTheDocument();
  });

  it("uses the top navigation to scroll without replacing other stages", () => {
    const scroll = vi.fn();
    HTMLElement.prototype.scrollIntoView = scroll;
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /为什么越忙，越难专注/ }));
    fireEvent.click(screen.getByRole("button", { name: /合成预览/ }));

    expect(scroll).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "从这里开始与 Agent 讨论" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "交付" })).toBeInTheDocument();
  });

  it("keeps the AI composer scoped to the active project and selected text", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /为什么越忙，越难专注/ }));

    const selectedText = screen.getByText("从注意力被切碎的日常体验，解释现代人的专注困境。");
    const range = document.createRange();
    range.selectNodeContents(selectedText);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    fireEvent.mouseUp(selectedText);

    expect(screen.getByText(/已引用 创作简报选区/)).toBeInTheDocument();
  });

  it("applies a mock Agent proposal to the selected creative stage and can undo it", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /为什么越忙，越难专注/ }));
    fireEvent.click(screen.getByRole("button", { name: /观点/ }));
    fireEvent.change(screen.getByRole("textbox", { name: "告诉 AI 你想做什么" }), {
      target: { value: "帮我完善观点结构" },
    });
    fireEvent.click(screen.getByRole("button", { name: "提交给 AI" }));
    fireEvent.click(screen.getByRole("button", { name: "确认应用修改" }));

    expect(
      screen.getByRole("heading", { name: "先把观点讲清楚，再决定怎么讲" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/越忙越难专注/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "撤销本次应用" }));
    expect(screen.getAllByText("等待 Agent 讨论后形成结果").length).toBeGreaterThan(0);
  });


  it("shows and persists project versions after an approved Mock Agent change", async () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /为什么越忙，越难专注/ }));
    fireEvent.click(screen.getByRole("button", { name: /观点/ }));
    fireEvent.change(screen.getByRole("textbox", { name: "告诉 AI 你想做什么" }), {
      target: { value: "完善观点结构" },
    });
    fireEvent.click(screen.getByRole("button", { name: "提交给 AI" }));
    fireEvent.click(screen.getByRole("button", { name: "确认应用修改" }));

    await waitFor(() => {
      const stored = window.localStorage.getItem("ai-content-studio.workspace.v1");
      expect(stored).not.toBeNull();
      const persisted = JSON.parse(stored ?? "{}") as {
        versionHistory: Record<string, unknown[]>;
      };
      expect(persisted.versionHistory["project-focus"]).toHaveLength(1);
    });

    fireEvent.click(screen.getByRole("button", { name: "版本历史 · 1" }));
    expect(screen.getByText(/应用建议 · Mock Agent/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "恢复此版本" }));
    expect(screen.getByText("项目版本")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "版本历史 · 2" })).toBeInTheDocument();
  });

  it("restores the project list from the local browser workspace snapshot", () => {
    const snapshot = {
      schemaVersion: 1 as const,
      projects: initialProjects.map((project, index) =>
        index === 0 ? { ...project, title: "从本地恢复的项目" } : project,
      ),
      scriptDocuments: {},
      versionHistory: {},
    };
    window.localStorage.setItem("ai-content-studio.workspace.v1", JSON.stringify(snapshot));

    render(<App />);

    expect(screen.getByRole("button", { name: /从本地恢复的项目/ })).toBeInTheDocument();
  });

  it("returns to the project list without losing the project draft", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /为什么越忙，越难专注/ }));
    expect(screen.getByRole("button", { name: "从这里开始与 Agent 讨论" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "返回项目" }));
    fireEvent.click(screen.getByRole("button", { name: /为什么越忙，越难专注/ }));

    expect(screen.getByRole("heading", { name: "为什么越忙，越难专注？" })).toBeInTheDocument();
    expect(screen.getByText("从底部 AI 对话框开始")).toBeInTheDocument();
    expect(screen.queryByLabelText("主题 / 要讨论的问题")).not.toBeInTheDocument();
  });
});
