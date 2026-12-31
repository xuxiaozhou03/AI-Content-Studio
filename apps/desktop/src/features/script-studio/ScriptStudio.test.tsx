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

describe("continuous Script Studio", () => {
  const thesis = createThesisPlan(initialBrief);
  const beats = createNarrativePlan(initialBrief, thesis);
  const initialDocument = {
    brief: initialBrief,
    thesis,
    beats,
    direction: initialProjectDirection,
    segments: createScriptSegments(beats, initialBrief),
  };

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

  it("renders Shot, direction, and Transition as review content rather than edit forms", () => {
    render(<ScriptStudio initialDocument={initialDocument} />);

    expect(screen.getByText(initialProjectDirection.visualStyle)).toBeInTheDocument();
    expect(screen.getByText(initialProjectDirection.soundStyle)).toBeInTheDocument();
    expect(screen.getAllByText("Script · 脚本 / 旁白 / 台词").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Visual · 镜头画面").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Audio · 配音 / 音乐 / 环境音 / 音效").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Subtitle · 字幕 / 屏幕文字").length).toBeGreaterThan(0);
    expect(screen.getAllByText("画面衔接").length).toBeGreaterThan(0);
    expect(screen.queryByRole("textbox", { name: "全局视觉风格" })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Visual · 镜头画面" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /新增 Shot/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /删除主镜头/ })).not.toBeInTheDocument();
  });

  it("sends selected argument context to the global AI composer", () => {
    const onSelectionChange = vi.fn();
    render(
      <ScriptStudio initialDocument={initialDocument} onSelectionChange={onSelectionChange} />,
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

  it("sends a selected Shot with all four creative dimensions to the composer", () => {
    const onSelectionChange = vi.fn();
    render(
      <ScriptStudio initialDocument={initialDocument} onSelectionChange={onSelectionChange} />,
    );

    fireEvent.click(screen.getAllByRole("button", { name: "与 Agent 讨论此 Shot" })[0]!);

    expect(onSelectionChange).toHaveBeenCalledWith(
      expect.objectContaining({
        stage: "script",
        label: expect.stringContaining("主镜头"),
        text: expect.stringContaining("Visual："),
        targetId: initialDocument.segments[0]!.shots[0]!.id,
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
