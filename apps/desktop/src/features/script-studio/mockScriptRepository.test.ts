import { describe, expect, it } from "vitest";
import { createMockScriptRepository } from "./mockScriptRepository";

describe("Script Studio mock repository", () => {
  it("blocks downstream approvals until their dependencies are approved", async () => {
    const repository = createMockScriptRepository();

    await expect(repository.approveStage("narrative")).rejects.toThrow(
      "请先审核通过观点与论证阶段",
    );
    await expect(repository.approveStage("script")).rejects.toThrow(
      "请先审核通过叙事设计阶段",
    );
  });

  it("reruns one segment without changing the others", async () => {
    const repository = createMockScriptRepository();

    await expect(repository.rerunSegment("segment-01")).rejects.toThrow(
      "请先审核通过叙事设计阶段",
    );
    await repository.approveStage("thesis");
    await repository.approveStage("narrative");
    const before = await repository.getSnapshot();
    const after = await repository.rerunSegment("segment-01");

    expect(after.segments[0].version).toBe(before.segments[0].version + 1);
    expect(after.segments[0].narration).not.toBe(before.segments[0].narration);
    expect(after.segments[1]).toEqual(before.segments[1]);
  });

  it("editing an upstream stage invalidates downstream approvals", async () => {
    const repository = createMockScriptRepository();

    await repository.approveStage("thesis");
    await repository.approveStage("narrative");
    await repository.updateThesis("新的核心观点", "新的观众价值");
    const snapshot = await repository.getSnapshot();

    expect(snapshot.thesis.status).toBe("draft");
    expect(snapshot.narrative.status).toBe("draft");
    expect(snapshot.scriptStatus).toBe("draft");
  });
});
