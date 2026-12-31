import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  createNarrativePlan,
  createScriptSegments,
  initialBrief,
  initialProjectDirection,
} from "../script-studio/model";
import { VisualAudioStudio } from "./VisualAudioStudio";
import { createMockVisualAudioRepository } from "./mockVisualAudioRepository";

function createScriptDocument() {
  const brief = {
    ...initialBrief,
    title: "注意力与工作",
    topic: "为什么越忙越难专注",
    viewpoint: "问题不只是任务太多，而是注意力被持续切碎。",
  };
  const thesis = { mainThesis: brief.viewpoint, arguments: [] };
  const beats = createNarrativePlan(brief, thesis);
  return {
    brief,
    thesis,
    beats,
    direction: initialProjectDirection,
    segments: createScriptSegments(beats, brief),
  };
}

describe("Visual & Audio Direction prototype", () => {
  it("maps the script segments supplied by Script Studio", async () => {
    const document = createScriptDocument();
    render(
      <VisualAudioStudio
        scriptDocument={document}
        repository={createMockVisualAudioRepository(document)}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: /场景映射/ }));

    expect(screen.getByRole("heading", { name: "Hook：具体问题" })).toBeInTheDocument();
    expect(screen.getByDisplayValue(/你有没有认真想过/)).toBeInTheDocument();
    expect(screen.getByText(/脚本：注意力与工作/)).toBeInTheDocument();
  });

  it("requires approved visual and audio directions before scene review", async () => {
    const document = createScriptDocument();
    render(
      <VisualAudioStudio
        scriptDocument={document}
        repository={createMockVisualAudioRepository(document)}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: /场景映射/ }));
    expect(screen.getByRole("button", { name: "确认场景视听映射" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /视觉语言/ }));
    fireEvent.click(screen.getByRole("button", { name: "确认视觉方向" }));
    await waitFor(() => {
      expect(screen.getByText("本层已审核通过")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /声音设计/ }));
    fireEvent.click(screen.getByRole("button", { name: "确认声音方向" }));
    await waitFor(() => {
      expect(screen.getByText("本层已审核通过")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /场景映射/ }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "确认场景视听映射" })).toBeEnabled();
    });
  });

  it("edits one scene without changing another scene", async () => {
    const document = createScriptDocument();
    render(
      <VisualAudioStudio
        scriptDocument={document}
        repository={createMockVisualAudioRepository(document)}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: /场景映射/ }));
    fireEvent.change(screen.getByLabelText("画面如何服务这一段叙事"), {
      target: { value: "只呈现可以核验的抵达路径和真实停留行为。" },
    });

    expect(
      await screen.findByDisplayValue("只呈现可以核验的抵达路径和真实停留行为。"),
    ).toBeInTheDocument();
    expect(screen.getByText("铺垫：现象与背景")).toBeInTheDocument();
  });
});
