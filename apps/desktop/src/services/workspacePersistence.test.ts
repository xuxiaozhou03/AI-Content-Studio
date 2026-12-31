import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createNarrativePlan,
  createScriptSegments,
  createThesisPlan,
  initialBrief,
  initialProjectDirection,
} from "../features/script-studio/model";
import { initialProjects } from "../features/workspace/model";
import { createInitialWorkspace, loadWorkspace, saveWorkspace } from "./workspacePersistence";

const { invoke, isTauri } = vi.hoisted(() => ({
  invoke: vi.fn(),
  isTauri: vi.fn(() => false),
}));

vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri }));

describe("workspace persistence", () => {
  beforeEach(() => {
    window.localStorage.clear();
    invoke.mockReset();
    isTauri.mockReturnValue(false);
  });

  it("round-trips the versioned workspace snapshot in browser preview mode", async () => {
    const snapshot = createInitialWorkspace(initialProjects);
    snapshot.projects[0]!.title = "已保存的项目标题";
    snapshot.versionHistory["project-focus"] = [];

    await saveWorkspace(snapshot);
    const loaded = await loadWorkspace(createInitialWorkspace([]));

    expect(loaded.projects[0]?.title).toBe("已保存的项目标题");
    expect(loaded.schemaVersion).toBe(1);
  });


  it("persists structured Shot composition inside project documents and versions", async () => {
    const snapshot = createInitialWorkspace(initialProjects);
    const brief = {
      ...initialBrief,
      title: "Shot 持久化测试",
      topic: "Shot 持久化测试",
      viewpoint: "每个 Shot 都有可追溯的结构化制作计划。",
    };
    const thesis = createThesisPlan(brief);
    const beats = createNarrativePlan(brief, thesis);
    const document = {
      brief,
      thesis,
      beats,
      direction: initialProjectDirection,
      segments: createScriptSegments(beats, brief),
    };
    snapshot.scriptDocuments["project-focus"] = document;
    snapshot.versionHistory["project-focus"] = [
      {
        id: "version-shot-1",
        projectId: "project-focus",
        createdAt: "2027-01-01T00:00:00.000Z",
        label: "Shot 结构化版本",
        document,
      },
    ];

    await saveWorkspace(snapshot);
    const loaded = await loadWorkspace(createInitialWorkspace([]));

    expect(loaded.scriptDocuments["project-focus"]?.segments[0]?.shots[0]?.composition).toEqual(
      document.segments[0]?.shots[0]?.composition,
    );
    expect(
      loaded.versionHistory["project-focus"]?.[0]?.document?.segments[0]?.shots[0]?.composition,
    ).toEqual(document.segments[0]?.shots[0]?.composition);
  });

  it("rejects an unsupported or malformed snapshot without overwriting it", async () => {
    const invalid = JSON.stringify({ schemaVersion: 99, projects: [] });
    window.localStorage.setItem("ai-content-studio.workspace.v1", invalid);

    await expect(loadWorkspace(createInitialWorkspace(initialProjects))).rejects.toThrow(
      "本地项目数据格式无效或版本不兼容",
    );
    expect(window.localStorage.getItem("ai-content-studio.workspace.v1")).toBe(invalid);
  });

  it("loads and saves through the Tauri app-data commands", async () => {
    const snapshot = createInitialWorkspace(initialProjects);
    isTauri.mockReturnValue(true);
    invoke.mockResolvedValueOnce(snapshot).mockResolvedValueOnce(undefined);

    const loaded = await loadWorkspace(createInitialWorkspace([]));
    await saveWorkspace(loaded);

    expect(invoke).toHaveBeenNthCalledWith(1, "workspace_load");
    expect(invoke).toHaveBeenNthCalledWith(2, "workspace_save", { data: snapshot });
  });
});
