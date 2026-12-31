import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VisualAudioStudio } from "./VisualAudioStudio";
import { createMockVisualAudioRepository } from "./mockVisualAudioRepository";

describe("Visual & Audio Direction prototype", () => {
  function renderStudio() {
    return render(
      <VisualAudioStudio repository={createMockVisualAudioRepository()} />,
    );
  }

  it("requires visual and audio approval before scene mapping", async () => {
    renderStudio();

    fireEvent.click(await screen.findByRole("button", { name: /场景映射/ }));
    expect(screen.getByRole("button", { name: "确认场景视听映射" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /视觉语言/ }));
    fireEvent.click(screen.getByRole("button", { name: "确认视觉方向" }));
    fireEvent.click(screen.getByRole("button", { name: /声音设计/ }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "确认声音方向" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "确认声音方向" }));
    fireEvent.click(screen.getByRole("button", { name: /场景映射/ }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "确认场景视听映射" })).toBeEnabled(),
    );
  });

  it("edits a scene-level visual treatment independently", async () => {
    renderStudio();

    fireEvent.click(await screen.findByRole("button", { name: /场景映射/ }));
    fireEvent.click(screen.getByRole("button", { name: /论证：抵达/ }));
    fireEvent.change(screen.getByLabelText("画面如何服务这一段叙事"), {
      target: { value: "只呈现可以核验的抵达路径和真实停留行为。" },
    });

    expect(
      await screen.findByDisplayValue("只呈现可以核验的抵达路径和真实停留行为。"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /开场：空间多/ }));
    expect(
      await screen.findByDisplayValue(/空间全景建立外观/),
    ).toBeInTheDocument();
  });
});
