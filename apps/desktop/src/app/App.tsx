import { useEffect, useMemo, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { GlobalAiComposer } from "../features/workspace/GlobalAiComposer";
import { ProjectOverview } from "../features/workspace/ProjectOverview";
import { ProjectWorkspace } from "../features/workspace/ProjectWorkspace";
import {
  initialCreators,
  initialProjects,
  type AiSelectionContext,
  type CreatorSummary,
  type ProjectSummary,
  type ProjectVersion,
  type WorkspaceStage,
} from "../features/workspace/model";
import type { ScriptDocument } from "../features/script-studio/model";
import {
  createInitialWorkspace,
  getBrowserWorkspace,
  loadWorkspace,
  saveWorkspace,
} from "../services/workspacePersistence";

type AppView = "projects" | "project";

const stageLabels: Record<WorkspaceStage, string> = {
  brief: "创作简报",
  thesis: "观点",
  narrative: "叙事设计",
  script: "镜头 / 脚本",
  preview: "合成预览",
  delivery: "交付",
};

function createVersionId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `version-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function cloneDocument(document: ScriptDocument | null): ScriptDocument | null {
  return document ? (JSON.parse(JSON.stringify(document)) as ScriptDocument) : null;
}

export function App() {
  const [boot] = useState(() => {
    const fallback = createInitialWorkspace(initialProjects);
    if (isTauri()) return { workspace: fallback, error: null as string | null };

    try {
      return { workspace: getBrowserWorkspace(fallback), error: null };
    } catch (error) {
      return {
        workspace: fallback,
        error: error instanceof Error ? error.message : "无法读取浏览器中的项目数据。",
      };
    }
  });
  const [workspace, setWorkspace] = useState(boot.workspace);
  const [hydrated, setHydrated] = useState(!isTauri() && !boot.error);
  const [persistenceError, setPersistenceError] = useState<string | null>(boot.error);
  const [view, setView] = useState<AppView>("projects");
  const [creators] = useState(initialCreators);
  const [activeProject, setActiveProject] = useState<ProjectSummary | null>(null);
  const [stage, setStage] = useState<WorkspaceStage>("brief");
  const [selectionContext, setSelectionContext] = useState<AiSelectionContext | null>(null);

  useEffect(() => {
    if (!isTauri()) return;

    let cancelled = false;
    loadWorkspace(createInitialWorkspace(initialProjects))
      .then((stored) => {
        if (cancelled) return;
        setWorkspace(stored);
        setPersistenceError(null);
        setHydrated(true);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setPersistenceError(
          error instanceof Error ? error.message : "读取本地项目数据失败，已停止自动保存以保护原始数据。",
        );
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;

    const timeout = window.setTimeout(() => {
      saveWorkspace(workspace)
        .then(() => setPersistenceError(null))
        .catch((error: unknown) => {
          setPersistenceError(
            error instanceof Error ? error.message : "保存本地项目数据失败，请检查磁盘空间与应用权限。",
          );
        });
    }, 250);

    return () => window.clearTimeout(timeout);
  }, [hydrated, workspace]);

  const activeScriptDocument = activeProject
    ? (workspace.scriptDocuments[activeProject.id] ?? null)
    : null;
  const activeVersions = activeProject ? (workspace.versionHistory[activeProject.id] ?? []) : [];
  const aiScopeLabel = useMemo(
    () => (activeProject ? `项目：${activeProject.title}` : "视频项目"),
    [activeProject],
  );

  function openProject(project: ProjectSummary) {
    setActiveProject(project);
    setStage("brief");
    setSelectionContext(null);
    setView("project");
  }

  function returnToProjects() {
    setSelectionContext(null);
    setView("projects");
  }

  function createProject(title: string, creator: CreatorSummary) {
    const nextProject: ProjectSummary = {
      id: `project-${createVersionId()}`,
      title,
      description: "从创作意图出发，逐步形成观点、叙事和完整视频表达。",
      creatorId: creator.id,
      creatorName: creator.name,
      status: "创作中",
      progress: 0,
      updatedAt: "刚刚创建",
      accent: "violet",
    };

    setWorkspace((current) => ({
      ...current,
      projects: [nextProject, ...current.projects],
    }));
    openProject(nextProject);
  }

  function updateScriptDocument(
    document: ScriptDocument | null,
    label = "创作内容更新",
  ) {
    if (!activeProject) return;

    setWorkspace((current) => {
      const projectId = activeProject.id;
      const previous = current.scriptDocuments[projectId] ?? null;
      if (JSON.stringify(previous) === JSON.stringify(document)) return current;

      const version: ProjectVersion = {
        id: createVersionId(),
        projectId,
        createdAt: new Date().toISOString(),
        label,
        document: cloneDocument(document),
      };

      return {
        ...current,
        scriptDocuments: {
          ...current.scriptDocuments,
          [projectId]: cloneDocument(document),
        },
        versionHistory: {
          ...current.versionHistory,
          [projectId]: [...(current.versionHistory[projectId] ?? []), version],
        },
        projects: current.projects.map((project) =>
          project.id === projectId ? { ...project, updatedAt: "刚刚更新" } : project,
        ),
      };
    });
  }

  function restoreProjectVersion(version: ProjectVersion) {
    updateScriptDocument(version.document, `恢复版本 · ${version.label}`);
  }

  function captureSelection() {
    const selectedText = window.getSelection()?.toString().trim();
    if (!selectedText) {
      setSelectionContext(null);
      return;
    }

    const nextContext: AiSelectionContext = {
      label: view === "project" ? `${stageLabels[stage]}选区` : "项目列表选区",
      text: selectedText.slice(0, 600),
    };

    if (view === "project" && activeProject) {
      nextContext.projectId = activeProject.id;
      nextContext.projectTitle = activeProject.title;
      nextContext.stage = stage;
    }

    setSelectionContext(nextContext);
  }

  const scopeLabel = view === "project" && activeProject ? aiScopeLabel : "视频项目";
  const scopeKey = view === "project" && activeProject ? `project:${activeProject.id}` : "projects";

  return (
    <div className="studio-v2 studio-project-first">
      <main className="studio-main" onMouseUp={captureSelection} onKeyUp={captureSelection}>
        {persistenceError && (
          <div className="workspace-persistence-warning" role="alert">
            <strong>本地保存暂不可用</strong>
            <span>{persistenceError}</span>
            <small>为避免覆盖无法读取的数据，自动保存已暂停。</small>
          </div>
        )}
        {view === "projects" && (
          <ProjectOverview
            projects={workspace.projects}
            creators={creators}
            onOpenProject={openProject}
            onCreateProject={createProject}
          />
        )}
        {activeProject && (
          <div hidden={view !== "project"}>
            <ProjectWorkspace
              key={activeProject.id}
              project={activeProject}
              stage={stage}
              scriptDocument={activeScriptDocument}
              versions={activeVersions}
              onBack={returnToProjects}
              onStageChange={setStage}
              onScriptDocumentChange={updateScriptDocument}
              onRestoreVersion={restoreProjectVersion}
              onSelectionChange={setSelectionContext}
            />
          </div>
        )}
      </main>
      <GlobalAiComposer
        scopeLabel={scopeLabel}
        scopeKey={scopeKey}
        context={selectionContext}
        activeStage={stage}
        scriptDocument={activeScriptDocument}
        onDocumentChange={updateScriptDocument}
        onClearContext={() => setSelectionContext(null)}
      />
    </div>
  );
}
