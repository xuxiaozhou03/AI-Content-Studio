import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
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
    expect(published).toMatchObject({
      brief: { topic: "为什么越忙越难专注" },
      segments: [{ title: "Hook：具体问题" }],
    });

    fireEvent.change(screen.getAllByLabelText("旁白草稿")[0]!, {
      target: { value: "修改后的旁白。" },
    });
    const latestCalls = onDocumentChange.mock.calls;
    expect(latestCalls[latestCalls.length - 1]?.[0].segments[0].narration).toBe("修改后的旁白。");

    fireEvent.click(screen.getByRole("button", { name: /观点形成/ }));
    fireEvent.change(screen.getByLabelText("核心命题"), {
      target: { value: "新的核心命题。" },
    });
    expect(onDocumentChange).toHaveBeenLastCalledWith(null);
  });

  it("keeps later stages unavailable until their inputs exist", () => {
    render(<ScriptStudio onBack={() => undefined} />);

    expect(screen.getByRole("button", { name: /观点形成/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /叙事设计/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /脚本与镜头/ })).toBeDisabled();
  });
});
