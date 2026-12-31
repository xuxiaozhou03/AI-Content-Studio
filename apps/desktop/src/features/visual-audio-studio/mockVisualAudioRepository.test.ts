import { describe, expect, it } from "vitest";
import {
  createNarrativePlan,
  createScriptSegments,
  initialBrief,
  initialProjectDirection,
} from "../script-studio/model";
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

function requireFirst<T>(items: readonly T[], description: string): T {
  const first = items[0];
  if (!first) {
    throw new Error(`Expected at least one ${description}.`);
  }
  return first;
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
    const firstSegment = requireFirst(document.segments, "script segment");
    const firstScene = requireFirst(snapshot.scenes, "scene mapping");

    expect(snapshot.scriptTitle).toBe("注意力与工作");
    expect(snapshot.scenes).toHaveLength(document.segments.length);
    expect(firstScene).toMatchObject({
      sourceSegmentId: firstSegment.id,
      sourceSegmentTitle: firstSegment.title,
      narration: firstSegment.narration,
      shotRequest: firstSegment.shotRequest,
      durationSeconds: firstSegment.durationSeconds,
    });
  });

  it("preserves scene edits and resets scene approval after upstream changes", async () => {
    const document = createScriptDocument();
    const repository = createMockVisualAudioRepository(document);
    const initial = await repository.getSnapshot();
    const firstScene = requireFirst(initial.scenes, "scene mapping");

    await repository.updateScene(firstScene.id, {
      visualTreatment: "创作者确认的画面方案。",
      audioCue: firstScene.audioCue,
      timingNote: firstScene.timingNote,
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
    const updatedFirstScene = requireFirst(updated.scenes, "updated scene mapping");

    expect(updatedFirstScene.visualTreatment).toBe("创作者确认的画面方案。");
    expect(updatedFirstScene.narration).toBe("修改后的旁白。");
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
