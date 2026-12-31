import { describe, expect, it } from "vitest";
import { createMockVisualAudioRepository } from "./mockVisualAudioRepository";

describe("Visual and audio direction mock repository", () => {
  it("blocks scene review until both direction layers are approved", async () => {
    const repository = createMockVisualAudioRepository();

    await expect(repository.approveLayer("scenes")).rejects.toThrow(
      "请先分别审核通过视觉方向和声音方向",
    );
  });

  it("resets scene review when an upstream direction changes", async () => {
    const repository = createMockVisualAudioRepository();

    await repository.approveLayer("visual");
    await repository.approveLayer("audio");
    await repository.approveLayer("scenes");
    await repository.updateVisual({ mood: "更克制、以现场观察为主。" });
    const snapshot = await repository.getSnapshot();

    expect(snapshot.visualStatus).toBe("draft");
    expect(snapshot.scenesStatus).toBe("draft");
    expect(snapshot.audioStatus).toBe("approved");
  });

  it("keeps scene-level changes isolated to the selected scene", async () => {
    const repository = createMockVisualAudioRepository();
    const before = await repository.getSnapshot();

    const after = await repository.updateScene("direction-scene-01", {
      visualTreatment: "只使用真实的空间全景和自然发生的人物动作。",
      audioCue: before.scenes[0].audioCue,
      timingNote: before.scenes[0].timingNote,
    });

    expect(after.scenes[0].visualTreatment).toContain("真实的空间全景");
    expect(after.scenes[1]).toEqual(before.scenes[1]);
  });
});
