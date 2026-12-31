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

    expect(screen.getByLabelText("主题 / 要讨论的问题")).toBeInTheDocument();
    expect(screen.getAllByText("观点").length).toBeGreaterThan(0);
    expect(screen.getAllByText("叙事设计").length).toBeGreaterThan(0);
    expect(screen.getAllByText("镜头 / 脚本").length).toBeGreaterThan(0);
    expect(screen.getAllByText("等待上一步完成").length).toBeGreaterThan(0);
  });

  it("generates the next stage inline and keeps previous stages visible", () => {
    render(<ScriptStudio />);
    fireEvent.change(screen.getByLabelText("主题 / 要讨论的问题"), {
      target: { value: "为什么越忙越难专注" },
    });
    fireEvent.change(screen.getByLabelText("你的核心观点 / 立场"), {
      target: { value: "问题不只是任务太多，而是注意力被持续切碎。" },
    });
    fireEvent.click(screen.getByRole("button", { name: /生成观点结构/ }));

    expect(
      screen.getByRole("heading", { name: "先把观点讲清楚，再决定怎么讲" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("主题 / 要讨论的问题")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /设计叙事结构/ }));
    expect(screen.getByRole("heading", { name: "把论证组织成有推进感的故事" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /生成脚本与镜头需求/ }));
    expect(screen.getByRole("heading", { name: "以镜头为单位完成视频表达" })).toBeInTheDocument();
    expect(screen.getAllByLabelText("Script · 脚本 / 旁白 / 台词")).toHaveLength(4);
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

  it("invalidates downstream artifacts when an upstream decision changes", () => {
    const thesis = createThesisPlan(initialBrief);
    const beats = createNarrativePlan(initialBrief, thesis);
    const initialDocument = {
      brief: initialBrief,
      thesis,
      beats,
      direction: initialProjectDirection,
      segments: createScriptSegments(beats, initialBrief),
    };
    const onDocumentChange = vi.fn();
    render(<ScriptStudio initialDocument={initialDocument} onDocumentChange={onDocumentChange} />);

    fireEvent.change(screen.getByLabelText("核心命题"), {
      target: { value: "新的核心命题。" },
    });

    expect(screen.getAllByText("等待上一步完成").length).toBeGreaterThan(0);
    expect(onDocumentChange).toHaveBeenLastCalledWith(null);
  });
});
