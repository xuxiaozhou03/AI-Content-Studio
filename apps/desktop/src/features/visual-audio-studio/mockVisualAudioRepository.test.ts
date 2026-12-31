import { describe, expect, it } from "vitest";
import { createNarrativePlan, createScriptSegments, initialBrief } from "../script-studio/model";
import { createMockVisualAudioRepository } from "./mockVisualAudioRepository";

function createScriptDocument() {
  const brief = {
    ...initialBrief,
    title: "注意力与工作",
    topic: "为什么越忙越难专注",
    viewpoint: "问题不只是任务太多，而是注意力被持续切碎。",
  };
  const beats = createNarrativePlan(brief, {
    mainThesis: brief.viewpoint,
    arguments: [],
  });
  return { brief, segments: createScriptSegments(beats, brief) };
}

describe("Visual and audio direction repository", () => {
  it("requires a script before scene review", async () => {
    const repository = createMockVisualAudioRepository();

    await expect(repository.approveLayer("scenes")).rejects.toThrow(
      "请先完成脚本与分镜并生成脚本段落",
    );
  });

  it("creates scene mappings from the current script segments", async () => {
    const document = createScriptDocument();
    const repository = createMockVisualAudioRepository(document);
    const snapshot = await repository.getSnapshot();

    expect(snapshot.scriptTitle).toBe("注意力与工作");
    expect(snapshot.scenes).toHaveLength(document.segments.length);
    expect(snapshot.scenes[0]).toMatchObject({
      sourceSegmentId: document.segments[0].id,
      sourceSegmentTitle: document.segments[0].title,
      narration: document.segments[0].narration,
      shotRequest: document.segments[0].shotRequest,
      durationSeconds: document.segments[0].durationSeconds,
    });
  });

  it("preserves scene edits and resets scene approval after upstream changes", async () => {
    const document = createScriptDocument();
    const repository = createMockVisualAudioRepository(document);
    const initial = await repository.getSnapshot();

    await repository.updateScene(initial.scenes[0].id, {
      visualTreatment: "创作者确认的画面方案。",
      audioCue: initial.scenes[0].audioCue,
      timingNote: initial.scenes[0].timingNote,
    });
    await repository.approveLayer("visual");
    await repository.approveLayer("audio");
    await repository.approveLayer("scenes");

    const changedDocument = {
      ...document,
      segments: document.segments.map((segment, index) =>
        index === 0 ? { ...segment, narration: "修改后的旁白。" } : segment,
      ),
    };
    const updated = await repository.setScriptDocument(changedDocument);

    expect(updated.scenes[0].visualTreatment).toBe("创作者确认的画面方案。");
    expect(updated.scenes[0].narration).toBe("修改后的旁白。");
    expect(updated.scenesStatus).toBe("draft");
    expect(updated.visualStatus).toBe("approved");
    expect(updated.audioStatus).toBe("approved");
  });

  it("clears scene mappings when the upstream script is invalidated", async () => {
    const repository = createMockVisualAudioRepository(createScriptDocument());

    const snapshot = await repository.setScriptDocument(null);

    expect(snapshot.scenes).toHaveLength(0);
    expect(snapshot.scenesStatus).toBe("draft");
    expect(snapshot.scriptTitle).toBeNull();
  });
});
