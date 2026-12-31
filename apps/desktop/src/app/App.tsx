import { useMemo, useState } from "react";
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

type AppView = "projects" | "project";

const stageLabels: Record<WorkspaceStage, string> = {
  brief: "创作简报",
  thesis: "观点",
  narrative: "叙事设计",
  script: "镜头 / 脚本",
  preview: "合成预览",
  delivery: "交付",
};

export function App() {
  const [view, setView] = useState<AppView>("projects");
  const [projects, setProjects] = useState(initialProjects);
  const [creators] = useState(initialCreators);
  const [activeProject, setActiveProject] = useState<ProjectSummary | null>(null);
  const [stage, setStage] = useState<WorkspaceStage>("brief");
  const [scriptDocuments, setScriptDocuments] = useState<Record<string, ScriptDocument | null>>({});
  const [selectionContext, setSelectionContext] = useState<AiSelectionContext | null>(null);

  const activeScriptDocument = activeProject ? (scriptDocuments[activeProject.id] ?? null) : null;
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
      id: `project-${Date.now()}`,
      title,
      description: "从创作意图出发，逐步形成观点、叙事和完整视频表达。",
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

  function updateScriptDocument(document: ScriptDocument | null) {
    if (!activeProject) return;
    setScriptDocuments((current) => ({ ...current, [activeProject.id]: document }));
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
        {view === "projects" && (
          <ProjectOverview
            projects={projects}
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
              onBack={returnToProjects}
              onStageChange={setStage}
              onScriptDocumentChange={updateScriptDocument}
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
