import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  createNarrativePlan,
  createScriptSegments,
  createThesisPlan,
  initialBrief,
  initialProjectDirection,
} from "./model";
import { ScriptStudio } from "./ScriptStudio";

describe("continuous AI-native Script Studio", () => {
  it("presents the four creative stages without asking users to fill brief forms", () => {
    render(<ScriptStudio />);
    expect(screen.getByRole("heading", { name: "先聊清楚，这支视频想表达什么" })).toBeInTheDocument();
    expect(screen.queryByLabelText("主题 / 要讨论的问题")).not.toBeInTheDocument();
    expect(screen.getByText(/创作简报由你与 Agent 的讨论整理而来/)).toBeInTheDocument();
    expect(screen.getByText("等待上一步完成")).toBeInTheDocument();
  });

  it("renders thesis arguments and narrative beats as visual cards", () => {
    const thesis = createThesisPlan({ ...initialBrief, topic: "专注", viewpoint: "注意力被切碎。" });
    const beats = createNarrativePlan({ ...initialBrief, topic: "专注" }, thesis);
    const document = {
      brief: { ...initialBrief, topic: "专注", viewpoint: "注意力被切碎。" },
      thesis,
      beats,
      direction: initialProjectDirection,
      segments: createScriptSegments(beats, { ...initialBrief, topic: "专注", viewpoint: "注意力被切碎。" }),
    };
    render(<ScriptStudio initialDocument={document} />);
    expect(screen.getByText("论点 01")).toBeInTheDocument();
    expect(screen.getByText("BEAT 01")).toBeInTheDocument();
    expect(screen.getByText("CORE THESIS")).toBeInTheDocument();
  });

  it("shows shot creative dimensions together without editable form fields", () => {
    const brief = { ...initialBrief, topic: "专注", viewpoint: "注意力被切碎。" };
    const thesis = createThesisPlan(brief);
    const beats = createNarrativePlan(brief, thesis);
    const document = {
      brief,
      thesis,
      beats,
      direction: initialProjectDirection,
      segments: createScriptSegments(beats, brief),
    };
    render(<ScriptStudio initialDocument={document} />);
    expect(screen.getAllByText(/SCRIPT · 脚本/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/VISUAL · 实际镜头画面/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/AUDIO · 配音/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/SUBTITLE · 字幕/).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText("全局视觉风格")).not.toBeInTheDocument();
  });
});
