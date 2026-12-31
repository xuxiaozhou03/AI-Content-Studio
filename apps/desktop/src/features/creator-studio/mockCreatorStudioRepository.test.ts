import { describe, expect, it } from "vitest";
import { createMockCreatorStudioRepository } from "./mockCreatorStudioRepository";

describe("Creator Studio mock repository", () => {
  it("keeps accepted reference methods out of the personal style hypotheses", async () => {
    const repository = createMockCreatorStudioRepository();
    const before = await repository.getSnapshot();

    const after = await repository.reviewEvidence(
      "evidence-02",
      "accepted",
      "这个叙事方法值得参考，但不代表是我的个人风格。",
    );

    expect(after.hypotheses).toHaveLength(before.hypotheses.length);
    expect(after.feedback[0]).toMatchObject({
      evidenceId: "evidence-02",
      decision: "accepted",
    });
  });

  it("does not promote a hypothesis supported by only one personal work", async () => {
    const repository = createMockCreatorStudioRepository();

    await expect(repository.promoteHypothesis("hypothesis-01")).rejects.toThrow(
      "至少需要来自两份不同个人作品",
    );
  });

  it("promotes only after a second distinct personal work is accepted", async () => {
    const repository = createMockCreatorStudioRepository();

    await repository.reviewEvidence(
      "evidence-07",
      "accepted",
      "另一份个人作品中也出现了相同的观点组织方式。",
    );
    const snapshot = await repository.promoteHypothesis("hypothesis-01");

    expect(snapshot.version).toBe(2);
    expect(snapshot.hypotheses.find((item) => item.id === "hypothesis-01")?.status).toBe(
      "stable",
    );
  });

  it("removes rejected evidence from an unconfirmed hypothesis", async () => {
    const repository = createMockCreatorStudioRepository();

    await repository.reviewEvidence(
      "evidence-04",
      "accepted",
      "这项镜头偏好符合我的表达习惯。",
    );
    const rejected = await repository.reviewEvidence(
      "evidence-04",
      "rejected",
      "重新检查后发现这是单个项目的拍摄条件，不是长期偏好。",
    );

    expect(rejected.hypotheses.some((item) => item.dimension === "visual")).toBe(false);
  });

  it("records imported file metadata without generating evidence", async () => {
    const repository = createMockCreatorStudioRepository();
    const before = await repository.getSnapshot();

    const after = await repository.addAsset({
      kind: "practice",
      title: "导入测试作品",
      creator: "我自己的作品",
      fileName: "sample.mp4",
      rightsNote: "本人原创，可用于个人风格分析。",
    });

    expect(after.assets[0]).toMatchObject({
      title: "导入测试作品",
      fileName: "sample.mp4",
      status: "metadata_only",
    });
    expect(after.evidence).toHaveLength(before.evidence.length);
  });
});
