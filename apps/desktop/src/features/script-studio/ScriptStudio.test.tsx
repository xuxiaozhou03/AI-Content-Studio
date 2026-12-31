import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  createNarrativePlan,
  createScriptSegments,
  createThesisPlan,
  initialBrief,
  initialProjectDirection,
} from "./model";
import { ScriptStudio } from "./ScriptStudio";

function requireFirst<T>(items: readonly T[], label: string): T {
  const first = items[0];
  if (!first) {
    throw new Error(`Expected a ${label} field.`);
  }
  return first;
}

describe("continuous Script Studio", () => {
  it("renders all four creative stages in sequence without stage switching", () => {
    render(<ScriptStudio />);

    expect(screen.getByRole("heading", { name: "先聊清楚想做什么" })).toBeInTheDocument();
    expect(screen.getByText("从底部 AI 对话框开始")).toBeInTheDocument();
    expect(screen.queryByLabelText("主题 / 要讨论的问题")).not.toBeInTheDocument();
    expect(screen.getAllByText("观点").length).toBeGreaterThan(0);
    expect(screen.getAllByText("叙事设计").length).toBeGreaterThan(0);
    expect(screen.getAllByText("镜头 / 脚本").length).toBeGreaterThan(0);
    expect(screen.getAllByText("等待 Agent 讨论后形成结果").length).toBeGreaterThan(0);
  });

  it("keeps the brief as a conversation-led review surface instead of a form", () => {
    render(<ScriptStudio />);

    expect(screen.getByText(/不需要填写简报/)).toBeInTheDocument();
    expect(screen.queryByLabelText("目标受众")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("发布平台")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /生成观点结构/ })).not.toBeInTheDocument();
    expect(screen.getByText("等待与 Agent 讨论后整理")).toBeInTheDocument();
  });

  it("preserves project-wide visual and sound direction and per-shot edits", () => {
    const thesis = createThesisPlan(initialBrief);
    const beats = createNarrativePlan(initialBrief, thesis);
    const initialDocument = {
      brief: initialBrief,
      thesis,
      beats,
      direction: initialProjectDirection,
      segments: createScriptSegments(beats, initialBrief),
    };
    render(<ScriptStudio initialDocument={initialDocument} />);

    fireEvent.change(screen.getByLabelText("全局视觉风格"), {
      target: { value: "全片采用冷静的观察视角。" },
    });
    fireEvent.change(screen.getByLabelText("整体声音风格"), {
      target: { value: "整体保持克制，音乐只在转折处进入。" },
    });
    fireEvent.change(requireFirst(screen.getAllByLabelText("Visual · 镜头画面"), "visual"), {
      target: { value: "人物近景，缓慢推进。" },
    });
    fireEvent.change(
      requireFirst(screen.getAllByLabelText("Subtitle · 字幕 / 屏幕文字"), "subtitle"),
      {
        target: { value: "注意力正在被切碎" },
      },
    );
    fireEvent.change(requireFirst(screen.getAllByLabelText("画面衔接"), "transition"), {
      target: { value: "dissolve" },
    });

    expect(screen.getByDisplayValue("全片采用冷静的观察视角。")).toBeInTheDocument();
    expect(screen.getByDisplayValue("整体保持克制，音乐只在转折处进入。")).toBeInTheDocument();
    expect(screen.getByDisplayValue("人物近景，缓慢推进。")).toBeInTheDocument();
    expect(screen.getByDisplayValue("注意力正在被切碎")).toBeInTheDocument();
    expect(requireFirst(screen.getAllByLabelText("画面衔接"), "transition")).toHaveValue(
      "dissolve",
    );
  });

  it("sends selected argument context to the global AI composer", () => {
    const thesis = createThesisPlan(initialBrief);
    const beats = createNarrativePlan(initialBrief, thesis);
    const initialDocument = {
      brief: initialBrief,
      thesis,
      beats,
      direction: initialProjectDirection,
      segments: createScriptSegments(beats, initialBrief),
    };
    const onSelectionChange = vi.fn();
    render(
      <ScriptStudio
        initialDocument={initialDocument}
        onSelectionChange={onSelectionChange}
      />,
    );

    fireEvent.click(screen.getAllByRole("button", { name: "与 Agent 讨论此论点" })[0]!);

    expect(onSelectionChange).toHaveBeenCalledWith(
      expect.objectContaining({
        label: expect.stringContaining("论点 01"),
        stage: "thesis",
        text: expect.stringContaining("证据需求"),
      }),
    );
  });

  it("sends a stage-level brief request to the global AI context", () => {
    const onSelectionChange = vi.fn();
    render(<ScriptStudio onSelectionChange={onSelectionChange} />);

    fireEvent.click(screen.getByRole("button", { name: "从这里开始与 Agent 讨论" }));

    expect(onSelectionChange).toHaveBeenCalledWith(
      expect.objectContaining({
        label: "创作简报",
        stage: "brief",
        text: expect.stringContaining("澄清主题"),
      }),
    );
  });

});
