import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ScriptStudio } from "./ScriptStudio";
import { createMockScriptRepository } from "./mockScriptRepository";

describe("Script & Storyboard prototype", () => {
  function renderStudio() {
    return render(<ScriptStudio repository={createMockScriptRepository()} />);
  }

  it("keeps thesis, narrative, and script reviews as separate stages", async () => {
    renderStudio();

    fireEvent.click(await screen.findByRole("button", { name: /叙事设计/ }));
    expect(screen.getByRole("button", { name: "确认叙事结构" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /观点与论证/ }));
    fireEvent.click(screen.getByRole("button", { name: "确认观点与论证" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "确认叙事结构" })).toBeEnabled(),
    );

    fireEvent.click(screen.getByRole("button", { name: /叙事设计/ }));
    expect(screen.getByRole("button", { name: "确认叙事结构" })).toBeEnabled();
  });

  it("edits a specific beat without changing other beats", async () => {
    renderStudio();

    fireEvent.click(await screen.findByRole("button", { name: /叙事设计/ }));
    fireEvent.click(screen.getByRole("button", { name: /拆解论据/ }));
    fireEvent.change(screen.getByLabelText("这一段在叙事中承担什么任务"), {
      target: { value: "只讨论抵达与停留两个观察角度。" },
    });
    expect(
      await screen.findByDisplayValue("只讨论抵达与停留两个观察角度。"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /建立判断/ }));
    expect(
      await screen.findByDisplayValue("明确提出公共空间应以真实使用体验衡量。"),
    ).toBeInTheDocument();
  });

  it("reruns only the selected script segment", async () => {
    renderStudio();

    fireEvent.click(await screen.findByRole("button", { name: /脚本与镜头需求/ }));
    expect(screen.getByRole("button", { name: "确认脚本与镜头需求" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /观点与论证/ }));
    fireEvent.click(screen.getByRole("button", { name: "确认观点与论证" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "确认叙事结构" })).toBeEnabled(),
    );

    fireEvent.click(screen.getByRole("button", { name: /叙事设计/ }));
    fireEvent.click(screen.getByRole("button", { name: "确认叙事结构" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "模拟重跑当前段落" })).toBeEnabled(),
    );

    fireEvent.click(screen.getByRole("button", { name: /脚本与镜头需求/ }));
    fireEvent.click(screen.getByRole("button", { name: /开场：空间多/ }));
    fireEvent.click(screen.getByRole("button", { name: "模拟重跑当前段落" }));

    expect(await screen.findByText("段落 v2")).toBeInTheDocument();
    expect(await screen.findByDisplayValue(/一个更值得问的问题/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /观点：从/ })).toHaveTextContent("v1");
  });
});
