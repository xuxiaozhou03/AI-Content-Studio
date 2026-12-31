import { invoke, isTauri } from "@tauri-apps/api/core";
import type { ProjectSummary, WorkspaceSnapshot } from "../features/workspace/model";

const STORAGE_KEY = "ai-content-studio.workspace.v1";

export function createInitialWorkspace(projects: ProjectSummary[]): WorkspaceSnapshot {
  return {
    schemaVersion: 1,
    projects,
    scriptDocuments: {},
    versionHistory: {},
  };
}

function isWorkspaceSnapshot(value: unknown): value is WorkspaceSnapshot {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<WorkspaceSnapshot>;

  return (
    candidate.schemaVersion === 1 &&
    Array.isArray(candidate.projects) &&
    typeof candidate.scriptDocuments === "object" &&
    candidate.scriptDocuments !== null &&
    !Array.isArray(candidate.scriptDocuments) &&
    typeof candidate.versionHistory === "object" &&
    candidate.versionHistory !== null &&
    !Array.isArray(candidate.versionHistory)
  );
}

function parseWorkspace(value: unknown): WorkspaceSnapshot {
  if (!isWorkspaceSnapshot(value)) {
    throw new Error("本地项目数据格式无效或版本不兼容。原始数据未被覆盖。");
  }
  return value;
}

export function getBrowserWorkspace(fallback: WorkspaceSnapshot): WorkspaceSnapshot {
  if (isTauri()) return fallback;

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored ? parseWorkspace(JSON.parse(stored) as unknown) : fallback;
  } catch {
    return fallback;
  }
}

export async function loadWorkspace(fallback: WorkspaceSnapshot): Promise<WorkspaceSnapshot> {
  if (isTauri()) {
    const stored = await invoke<unknown>("workspace_load");
    return stored === null ? fallback : parseWorkspace(stored);
  }

  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored ? parseWorkspace(JSON.parse(stored) as unknown) : fallback;
}

let saveQueue: Promise<void> = Promise.resolve();

export function saveWorkspace(snapshot: WorkspaceSnapshot): Promise<void> {
  const serialized = JSON.stringify(snapshot);

  const save = async () => {
    if (isTauri()) {
      await invoke("workspace_save", { data: JSON.parse(serialized) as WorkspaceSnapshot });
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, serialized);
  };

  const next = saveQueue.catch(() => undefined).then(save);
  saveQueue = next;
  return next;
}
