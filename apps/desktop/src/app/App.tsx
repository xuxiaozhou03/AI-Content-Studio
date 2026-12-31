import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  LayoutDashboard,
  Settings2,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import type { RuntimeStatus } from "@studio/contracts";
import { CreatorStudio } from "../features/creator-studio/CreatorStudio";
import { CreatorDirectory } from "../features/workspace/CreatorDirectory";
import { GlobalAiComposer } from "../features/workspace/GlobalAiComposer";
import { ProjectOverview } from "../features/workspace/ProjectOverview";
import { ProjectWorkspace } from "../features/workspace/ProjectWorkspace";
import {
  initialCreators,
  initialProjects,
  type AiSelectionContext,
  type CreatorSummary,
  type ProjectSummary,
  type WorkspaceStage,
} from "../features/workspace/model";
import type { ScriptDocument } from "../features/script-studio/model";
import { getRuntimeStatus, startRuntime, stopRuntime } from "../services/runtime";

type AppView = "overview" | "creators" | "creator-detail" | "project";

const runtimeLabels: Record<RuntimeStatus["state"], string> = {
  stopped: "Runtime 已停止",
  starting: "Runtime 启动中",
  running: "Runtime 运行中",
  error: "Runtime 异常",
  unavailable: "Runtime 未连接",
};

const stageLabels: Record<WorkspaceStage, string> = {
  script: "脚本与分镜",
  direction: "视听设计",
  assets: "素材理解",
  editing: "剪辑合成",
  quality: "质量与交付",
};

function RuntimeControl({
  status,
  onToggle,
}: {
  status: RuntimeStatus;
  onToggle: () => void;
}) {
  return (
    <button className="runtime-control" type="button" onClick={onToggle}>
      <Activity size={14} />
      <span>{runtimeLabels[status.state]}</span>
    </button>
  );
}

export function App() {
  const [runtime, setRuntime] = useState<RuntimeStatus>({
    state: "unavailable",
    message: "正在检查本地运行时…",
  });
  const [runtimeBusy, setRuntimeBusy] = useState(false);
  const [view, setView] = useState<AppView>("overview");
  const [projects, setProjects] = useState(initialProjects);
  const [creators, setCreators] = useState(initialCreators);
  const [activeProject, setActiveProject] = useState<ProjectSummary | null>(null);
  const [activeCreator, setActiveCreator] = useState<CreatorSummary | null>(null);
  const [stage, setStage] = useState<WorkspaceStage>("script");
  const [scriptDocuments, setScriptDocuments] = useState<
    Record<string, ScriptDocument | null>
  >({});
  const [selectionContext, setSelectionContext] =
    useState<AiSelectionContext | null>(null);

  const activeScriptDocument = activeProject
    ? scriptDocuments[activeProject.id] ?? null
    : null;
  const aiScopeLabel = useMemo(
    () => (activeProject ? `项目：${activeProject.title}` : "全局创作空间"),
    [activeProject],
  );

  useEffect(() => {
    let active = true;

    const update = () => {
      void getRuntimeStatus().then((status) => {
        if (active) setRuntime(status);
      });
    };

    update();
    const timer = window.setInterval(update, 5000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  async function toggleRuntime() {
    if (runtimeBusy) return;

    setRuntimeBusy(true);
    try {
      const result =
        runtime.state === "running" ? await stopRuntime() : await startRuntime();
      setRuntime(result.status);
    } catch (error) {
      setRuntime({
        state: "error",
        message: error instanceof Error ? error.message : "运行时操作失败",
      });
    } finally {
      setRuntimeBusy(false);
    }
  }

  function openProject(project: ProjectSummary) {
    setActiveProject(project);
    setActiveCreator(null);
    setStage("script");
    setSelectionContext(null);
    setView("project");
  }

  function createProject(title: string, creator: CreatorSummary) {
    const nextProject: ProjectSummary = {
      id: `project-${Date.now()}`,
      title,
      description: "从一个创作意图开始，逐步形成观点、叙事和视听表达。",
      creatorId: creator.id,
      creatorName: creator.name,
      status: "创作中",
      progress: 0,
      updatedAt: "刚刚创建",
      accent: "violet",
    };

    setProjects((current) => [nextProject, ...current]);
    openProject(nextProject);
  }

  function createCreator() {
    const nextCreator: CreatorSummary = {
      id: `creator-${Date.now()}`,
      name: `新创作者 ${creators.length + 1}`,
      tagline: "待建立风格画像",
      focus: "通过作品、创作选择和反馈逐步形成独立的创作者身份。",
      works: 0,
      rules: 0,
      accent: "violet",
    };

    setCreators((current) => [...current, nextCreator]);
    setSelectionContext(null);
    setActiveCreator(nextCreator);
    setView("creator-detail");
  }

  function updateScriptDocument(document: ScriptDocument | null) {
    if (!activeProject) return;
    setScriptDocuments((current) => ({
      ...current,
      [activeProject.id]: document,
    }));
  }

  function selectCreator(creator: CreatorSummary) {
    setSelectionContext(null);
    setActiveCreator(creator);
    setView("creator-detail");
  }

  function captureSelection() {
    const selectedText = window.getSelection()?.toString().trim();

    if (!selectedText) {
      setSelectionContext(null);
      return;
    }

    const label =
      view === "project"
        ? `${stageLabels[stage]}选区`
        : view === "creator-detail"
          ? "创作者档案选区"
          : view === "creators"
            ? "创作者目录选区"
            : "创作总览选区";

    setSelectionContext({
      label,
      text: selectedText.slice(0, 600),
      projectId: view === "project" ? activeProject?.id : undefined,
      projectTitle: view === "project" ? activeProject?.title : undefined,
      creatorId: view === "creator-detail" ? activeCreator?.id : undefined,
      stage: view === "project" ? stage : undefined,
    });
  }

  let scopeLabel = "全局创作空间";
  let scopeKey = view;
  if (view === "project" && activeProject) {
    scopeLabel = aiScopeLabel;
    scopeKey = `project:${activeProject.id}`;
  } else if (view === "creator-detail" && activeCreator) {
    scopeLabel = `创作者档案：${activeCreator.name}`;
    scopeKey = `creator:${activeCreator.id}`;
  }

  return (
    <div className="studio-v2">
      <header className="studio-topbar">
        <button
          className="studio-brand"
          type="button"
          onClick={() => {
            setView("overview");
            setSelectionContext(null);
          }}
        >
          <span className="studio-brand-mark">
            <WandSparkles size={18} />
          </span>
          <span>
            <strong>AI CONTENT STUDIO</strong>
            <small>CREATIVE PRODUCTION SYSTEM</small>
          </span>
        </button>

        <nav className="studio-primary-nav" aria-label="主导航">
          <button
            className={view === "overview" || view === "project" ? "active" : ""}
            type="button"
            onClick={() => {
              setView("overview");
              setSelectionContext(null);
            }}
          >
            <LayoutDashboard size={15} />
            创作总览
          </button>
          <button
            className={
              view === "creators" || view === "creator-detail" ? "active" : ""
            }
            type="button"
            onClick={() => {
              setView("creators");
              setActiveProject(null);
              setSelectionContext(null);
            }}
          >
            <Sparkles size={15} />
            创作者档案
          </button>
        </nav>

        <div className="studio-topbar-actions">
          <RuntimeControl
            status={runtime}
            onToggle={() => void toggleRuntime()}
          />
          <button
            className="studio-icon-button"
            type="button"
            aria-label="设置"
            disabled
          >
            <Settings2 size={16} />
          </button>
        </div>
      </header>

      <main
        className="studio-main"
        onMouseUp={captureSelection}
        onKeyUp={captureSelection}
      >
        {view === "overview" && (
          <ProjectOverview
            projects={projects}
            creators={creators}
            onOpenProject={openProject}
            onCreateProject={createProject}
          />
        )}

        {view === "creators" && (
          <CreatorDirectory
            creators={creators}
            onSelectCreator={selectCreator}
            onCreateCreator={createCreator}
          />
        )}

        {creators.map((creator) => (
          <div
            className="workspace-page creator-detail-page"
            hidden={view !== "creator-detail" || activeCreator?.id !== creator.id}
            key={creator.id}
          >
            <CreatorStudio
              creatorName={creator.name}
              onBack={() => {
                setSelectionContext(null);
                setView("creators");
              }}
            />
          </div>
        ))}

        {view === "project" && activeProject && (
          <ProjectWorkspace
            key={activeProject.id}
            project={activeProject}
            stage={stage}
            scriptDocument={activeScriptDocument}
            onStageChange={setStage}
            onScriptDocumentChange={updateScriptDocument}
            onSelectionChange={setSelectionContext}
          />
        )}
      </main>

      <GlobalAiComposer
        scopeLabel={scopeLabel}
        scopeKey={scopeKey}
        context={selectionContext}
        onClearContext={() => setSelectionContext(null)}
      />
    </div>
  );
}
