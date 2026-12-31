import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ScriptDocument } from "../script-studio/model";
import { GlobalAiComposer } from "./GlobalAiComposer";

const context = {
  label: "观点阶段",
  text: "请完善核心命题与论点",
  projectId: "project-1",
  projectTitle: "为什么越忙，越难专注？",
  creatorId: "creator-a",
  stage: "thesis" as const,
};

function ControlledComposer({
  onDocumentChange,
}: {
  onDocumentChange: (document: ScriptDocument | null, label?: string) => void;
}) {
  const [document, setDocument] = useState<ScriptDocument | null>(null);

  return (
    <GlobalAiComposer
      scopeLabel="项目创作"
      scopeKey="project:project-1"
      context={context}
      activeStage="thesis"
      scriptDocument={document}
      onDocumentChange={(nextDocument, label) => {
        setDocument(nextDocument);
        onDocumentChange(nextDocument, label);
      }}
      onClearContext={vi.fn()}
    />
  );
}

describe("GlobalAiComposer mock review flow", () => {
  it("creates a structured mock suggestion without calling an external provider", () => {
    const onDocumentChange = vi.fn();
    render(
      <GlobalAiComposer
        scopeLabel="项目：为什么越忙，越难专注？"
        scopeKey="project:project-1"
        context={context}
        activeStage="thesis"
        scriptDocument={null}
        onDocumentChange={onDocumentChange}
        onClearContext={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByRole("textbox", { name: "告诉 AI 你想做什么" }), {
      target: { value: "帮我完善核心观点和三个论点" },
    });
    fireEvent.click(screen.getByRole("button", { name: "提交给 AI" }));

    expect(screen.getByText("Mock Agent · 观点结构修改建议")).toBeInTheDocument();
    expect(screen.getByText("待审核")).toBeInTheDocument();
    expect(screen.getByText("修改前")).toBeInTheDocument();
    expect(screen.getByText("建议修改")).toBeInTheDocument();
    expect(screen.getByText("MOCK DATA")).toBeInTheDocument();
    expect(onDocumentChange).not.toHaveBeenCalled();
  });

  it("applies only after confirmation and supports undo and restore", () => {
    const onDocumentChange = vi.fn();
    render(<ControlledComposer onDocumentChange={onDocumentChange} />);

    fireEvent.change(screen.getByRole("textbox", { name: "告诉 AI 你想做什么" }), {
      target: { value: "完善观点" },
    });
    fireEvent.click(screen.getByRole("button", { name: "提交给 AI" }));
    fireEvent.click(screen.getByRole("button", { name: "确认应用修改" }));

    expect(onDocumentChange).toHaveBeenCalledTimes(1);
    const proposed = onDocumentChange.mock.calls[0]?.[0] as ScriptDocument;
    expect(proposed.thesis.mainThesis).toContain("越忙越难专注");

    fireEvent.click(screen.getByRole("button", { name: "撤销本次应用" }));
    expect(onDocumentChange).toHaveBeenLastCalledWith(
      null,
      "撤销建议 · Mock Agent · 观点结构修改建议",
    );
    expect(screen.getByText("已撤销")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "恢复此版本" }));
    expect(onDocumentChange).toHaveBeenLastCalledWith(
      proposed,
      "恢复建议 · Mock Agent · 观点结构修改建议",
    );
    expect(screen.getByText("已应用")).toBeInTheDocument();
  });

  it("rejects a suggestion without changing the project", () => {
    const onDocumentChange = vi.fn();
    render(
      <GlobalAiComposer
        scopeLabel="项目创作"
        scopeKey="project:project-1"
        context={context}
        activeStage="thesis"
        scriptDocument={null}
        onDocumentChange={onDocumentChange}
        onClearContext={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByRole("textbox", { name: "告诉 AI 你想做什么" }), {
      target: { value: "尝试另一种观点" },
    });
    fireEvent.click(screen.getByRole("button", { name: "提交给 AI" }));
    fireEvent.click(screen.getByRole("button", { name: "拒绝建议" }));

    expect(screen.getByText("已拒绝")).toBeInTheDocument();
    expect(onDocumentChange).not.toHaveBeenCalled();
  });

  it("blocks stale proposals and can regenerate against the latest document", () => {
    const onDocumentChange = vi.fn();
    render(<ControlledComposer onDocumentChange={onDocumentChange} />);

    const prompt = screen.getByRole("textbox", { name: "告诉 AI 你想做什么" });
    fireEvent.change(prompt, { target: { value: "第一条观点建议" } });
    fireEvent.click(screen.getByRole("button", { name: "提交给 AI" }));
    fireEvent.change(prompt, { target: { value: "第二条观点建议" } });
    fireEvent.click(screen.getByRole("button", { name: "提交给 AI" }));

    const articles = screen.getAllByRole("article");
    fireEvent.click(within(articles[1]!).getByRole("button", { name: "确认应用修改" }));
    fireEvent.click(within(articles[0]!).getByRole("button", { name: "确认应用修改" }));

    expect(onDocumentChange).toHaveBeenCalledTimes(1);
    expect(within(articles[0]!).getByText("内容已变化")).toBeInTheDocument();
    fireEvent.click(within(articles[0]!).getByRole("button", { name: "基于最新内容重新生成" }));
    fireEvent.click(within(articles[0]!).getByRole("button", { name: "确认应用修改" }));

    expect(onDocumentChange).toHaveBeenCalledTimes(2);
    expect(within(articles[0]!).getByText("已应用")).toBeInTheDocument();
  });


  it("does not offer apply when the selected Shot has been removed", () => {
    render(
      <GlobalAiComposer
        scopeLabel="项目创作"
        scopeKey="project:project-1"
        context={{ ...context, stage: "script", targetId: "deleted-shot" }}
        activeStage="script"
        scriptDocument={null}
        onDocumentChange={vi.fn()}
        onClearContext={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByRole("textbox", { name: "告诉 AI 你想做什么" }), {
      target: { value: "修改这个镜头" },
    });
    fireEvent.click(screen.getByRole("button", { name: "提交给 AI" }));

    expect(screen.getByText(/所选 Shot 已不存在/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "确认应用修改" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "拒绝建议" })).toBeInTheDocument();
  });

  it("uses the active stage when the user has not selected a specific block", () => {
    const onDocumentChange = vi.fn();
    render(
      <GlobalAiComposer
        scopeLabel="项目创作"
        scopeKey="project:project-1"
        context={null}
        activeStage="narrative"
        scriptDocument={null}
        onDocumentChange={onDocumentChange}
        onClearContext={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByRole("textbox", { name: "告诉 AI 你想做什么" }), {
      target: { value: "设计叙事结构" },
    });
    fireEvent.click(screen.getByRole("button", { name: "提交给 AI" }));

    expect(screen.getByText("Mock Agent · 叙事设计修改建议")).toBeInTheDocument();
  });
});
