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

describe("Script Studio prototype", () => {
  it("requires a topic and a creator viewpoint before generating a thesis", () => {
    render(<ScriptStudio onBack={() => undefined} />);

    expect(screen.getByRole("button", { name: /生成观点结构/ })).toBeDisabled();

    fireEvent.change(screen.getByLabelText("主题 / 要讨论的问题"), {
      target: { value: "为什么越忙越难专注" },
    });
    fireEvent.change(screen.getByLabelText("你的核心观点 / 立场"), {
      target: { value: "问题不只是任务太多，而是注意力被持续切碎。" },
    });

    expect(screen.getByRole("button", { name: /生成观点结构/ })).toBeEnabled();
  });

  it("moves from thesis to narrative and creates editable script segments", () => {
    render(<ScriptStudio onBack={() => undefined} />);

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
    expect(screen.getByDisplayValue(/待补充真实案例/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /设计叙事结构/ }));
    expect(screen.getByRole("heading", { name: "把论证组织成有推进感的故事" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /生成脚本与镜头需求/ }));
    expect(screen.getByRole("heading", { name: "把最终视频拆成段落和镜头" })).toBeInTheDocument();
    expect(screen.getAllByLabelText("脚本 / 旁白")).toHaveLength(4);

    const firstNarration = screen.getAllByLabelText("脚本 / 旁白")[0];
    if (!firstNarration) throw new Error("The first narration field was not rendered.");

    fireEvent.change(firstNarration, {
      target: { value: "这是创作者修改后的开场旁白。" },
    });
    expect(screen.getByDisplayValue("这是创作者修改后的开场旁白。")).toBeInTheDocument();

    const firstShotRequest = screen.getAllByLabelText("段落镜头意图")[0];
    if (!firstShotRequest) throw new Error("The first shot request field was not rendered.");

    fireEvent.change(firstShotRequest, {
      target: { value: "补充一个能表现具体处境的近景镜头。" },
    });
    expect(screen.getByDisplayValue("补充一个能表现具体处境的近景镜头。")).toBeInTheDocument();
  });

  it("edits shot-level visual, sound and asset requirements independently", () => {
    render(<ScriptStudio onBack={() => undefined} />);

    fireEvent.change(screen.getByLabelText("主题 / 要讨论的问题"), {
      target: { value: "为什么越忙越难专注" },
    });
    fireEvent.change(screen.getByLabelText("你的核心观点 / 立场"), {
      target: { value: "问题不只是任务太多，而是注意力被持续切碎。" },
    });
    fireEvent.click(screen.getByRole("button", { name: /生成观点结构/ }));
    fireEvent.click(screen.getByRole("button", { name: /设计叙事结构/ }));
    fireEvent.click(screen.getByRole("button", { name: /生成脚本与镜头需求/ }));

    const projectVisualField = screen.getByLabelText("整体画面基调");
    fireEvent.change(projectVisualField, {
      target: { value: "全片采用冷静的观察视角。" },
    });
    expect(screen.getByDisplayValue("全片采用冷静的观察视角。")).toBeInTheDocument();

    const visualField = screen.getAllByLabelText("画面视觉 / 景别 / 运镜")[0];
    const soundField = screen.getAllByLabelText("声音设计 / 音效")[0];
    const assetField = screen.getAllByLabelText("素材需求 / 检索条件")[0];
    if (!visualField || !soundField || !assetField) {
      throw new Error("The first shot should expose visual, sound and asset fields.");
    }

    fireEvent.change(visualField, { target: { value: "人物近景，缓慢推进。" } });
    fireEvent.change(soundField, { target: { value: "键盘声逐渐密集，最后骤停。" } });
    fireEvent.change(assetField, { target: { value: "办公室内连续切换任务的人物。" } });

    expect(screen.getByDisplayValue("人物近景，缓慢推进。")).toBeInTheDocument();
    expect(screen.getByDisplayValue("键盘声逐渐密集，最后骤停。")).toBeInTheDocument();
    expect(screen.getByDisplayValue("办公室内连续切换任务的人物。")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "为本段新增镜头" })[0]!);
    expect(screen.getAllByText(/SHOT 0[12]/).length).toBeGreaterThan(4);
  });

  it("restores the brief, viewpoint and narrative steps from a project document", () => {
    const brief = {
      ...initialBrief,
      title: "注意力与工作",
      topic: "为什么越忙越难专注",
      viewpoint: "注意力被持续切碎。",
    };
    const thesis = createThesisPlan(brief);
    const beats = createNarrativePlan(brief, thesis);
    const initialDocument = {
      brief,
      thesis,
      beats,
      direction: initialProjectDirection,
      segments: createScriptSegments(beats, brief),
    };

    render(<ScriptStudio initialDocument={initialDocument} />);

    expect(screen.getByRole("button", { name: /观点.*(待完成|已生成)/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /叙事设计.*已生成/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /脚本与镜头/ })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: /观点.*(待完成|已生成)/ }));
    expect(
      screen.getByRole("heading", { name: "先把观点讲清楚，再决定怎么讲" }),
    ).toBeInTheDocument();
  });

  it("keeps later stages unavailable until their inputs exist", () => {
    render(<ScriptStudio onBack={() => undefined} />);

    expect(screen.getByRole("button", { name: /观点.*(待完成|已生成)/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /叙事设计/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /脚本与镜头/ })).toBeDisabled();
  });

  it("invalidates downstream stages when the thesis is changed", () => {
    render(<ScriptStudio onBack={() => undefined} />);

    fireEvent.change(screen.getByLabelText("主题 / 要讨论的问题"), {
      target: { value: "为什么越忙越难专注" },
    });
    fireEvent.change(screen.getByLabelText("你的核心观点 / 立场"), {
      target: { value: "问题不只是任务太多，而是注意力被持续切碎。" },
    });
    fireEvent.click(screen.getByRole("button", { name: /生成观点结构/ }));
    fireEvent.click(screen.getByRole("button", { name: /设计叙事结构/ }));
    fireEvent.click(screen.getByRole("button", { name: /生成脚本与镜头需求/ }));

    fireEvent.click(screen.getByRole("button", { name: /观点.*(待完成|已生成)/ }));
    fireEvent.change(screen.getByLabelText("核心命题"), {
      target: { value: "修改后的核心命题。" },
    });

    expect(screen.getByRole("button", { name: /叙事设计/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /脚本与镜头/ })).toBeDisabled();
  });

  it("publishes script segments and clears the document after upstream changes", () => {
    const onDocumentChange = vi.fn();
    render(<ScriptStudio onBack={() => undefined} onDocumentChange={onDocumentChange} />);

    fireEvent.change(screen.getByLabelText("主题 / 要讨论的问题"), {
      target: { value: "为什么越忙越难专注" },
    });
    fireEvent.change(screen.getByLabelText("你的核心观点 / 立场"), {
      target: { value: "问题不只是任务太多，而是注意力被持续切碎。" },
    });
    fireEvent.click(screen.getByRole("button", { name: /生成观点结构/ }));
    fireEvent.click(screen.getByRole("button", { name: /设计叙事结构/ }));
    fireEvent.click(screen.getByRole("button", { name: /生成脚本与镜头需求/ }));

    const calls = onDocumentChange.mock.calls;
    const published = calls[calls.length - 1]?.[0];
    const firstPublishedSegment = published?.segments?.[0];

    if (!published || !firstPublishedSegment) {
      throw new Error("The generated script document should contain segments.");
    }

    expect(published.brief.topic).toBe("为什么越忙越难专注");
    expect(published.segments).toHaveLength(4);
    expect(firstPublishedSegment.title).toBe("Hook：具体问题");

    const firstNarration = screen.getAllByLabelText("脚本 / 旁白")[0];

    if (!firstNarration) {
      throw new Error("The first narration field should be rendered.");
    }

    fireEvent.change(firstNarration, {
      target: { value: "修改后的旁白。" },
    });
    const latestCalls = onDocumentChange.mock.calls;
    const latestDocument = latestCalls[latestCalls.length - 1]?.[0];
    const latestFirstSegment = latestDocument?.segments?.[0];

    if (!latestFirstSegment) {
      throw new Error("The edited script document should contain segments.");
    }

    expect(latestFirstSegment.narration).toBe("修改后的旁白。");

    fireEvent.click(screen.getByRole("button", { name: /观点.*(待完成|已生成)/ }));
    fireEvent.change(screen.getByLabelText("核心命题"), {
      target: { value: "新的核心命题。" },
    });
    expect(onDocumentChange).toHaveBeenLastCalledWith(null);
  });
});
