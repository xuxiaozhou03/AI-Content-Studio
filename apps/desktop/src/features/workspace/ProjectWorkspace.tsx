import {
  AudioLines,
  CheckCircle2,
  Clapperboard,
  FolderOpen,
  Layers3,
  Scissors,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { ScriptStudio } from "../script-studio/ScriptStudio";
import type { ScriptDocument } from "../script-studio/model";
import { VisualAudioStudio } from "../visual-audio-studio/VisualAudioStudio";
import type {
  AiSelectionContext,
  ProjectSummary,
  WorkspaceStage,
} from "./model";

interface ProjectWorkspaceProps {
  project: ProjectSummary;
  stage: WorkspaceStage;
  scriptDocument: ScriptDocument | null;
  onStageChange: (stage: WorkspaceStage) => void;
  onScriptDocumentChange: (document: ScriptDocument | null) => void;
  onSelectionChange: (context: AiSelectionContext | null) => void;
}

const stages: {
  id: WorkspaceStage;
  label: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    id: "script",
    label: "脚本与分镜",
    description: "观点、叙事和镜头需求",
    icon: Clapperboard,
  },
  {
    id: "direction",
    label: "视听设计",
    description: "画面、声音和节奏",
    icon: AudioLines,
  },
  {
    id: "assets",
    label: "素材理解",
    description: "导入、分析和镜头匹配",
    icon: FolderOpen,
  },
  {
    id: "editing",
    label: "剪辑合成",
    description: "剪辑决策和代码化合成",
    icon: Scissors,
  },
  {
    id: "quality",
    label: "质量与交付",
    description: "检查、返工和成片交付",
    icon: CheckCircle2,
  },
];

const stageLabels: Record<WorkspaceStage, string> = {
  script: "脚本与分镜",
  direction: "视听设计",
  assets: "素材理解",
  editing: "剪辑合成",
  quality: "质量与交付",
};

export function ProjectWorkspace({
  project,
  stage,
  scriptDocument,
  onStageChange,
  onScriptDocumentChange,
  onSelectionChange,
}: ProjectWorkspaceProps) {
  function captureSelection() {
    const selectedText = window.getSelection()?.toString().trim();

    if (!selectedText) {
      onSelectionChange(null);
      return;
    }

    onSelectionChange({
      label: `${stageLabels[stage]}选区`,
      text: selectedText.slice(0, 600),
      projectId: project.id,
      projectTitle: project.title,
      stage,
    });
  }

  return (
    <section
      className="project-workspace"
      onMouseUp={captureSelection}
      onKeyUp={captureSelection}
    >
      <header className="project-workspace-header">
        <div className="project-workspace-breadcrumb">
          <span>视频项目</span>
          <span>/</span>
          <strong>{project.title}</strong>
        </div>
        <div className="project-workspace-heading">
          <div>
            <span className="studio-eyebrow">
              PROJECT WORKSPACE · {project.creatorName}
            </span>
            <h1>{project.title}</h1>
            <p>{project.description}</p>
          </div>
          <div className="project-workspace-state">
            <span>{project.status}</span>
            <strong>{project.progress}%</strong>
          </div>
        </div>
      </header>

      <div
        className="project-stage-strip"
        role="tablist"
        aria-label="项目创作阶段"
      >
        {stages.map(({ id, label, description, icon: Icon }, index) => (
          <button
            aria-selected={stage === id}
            className={
              stage === id ? "project-stage-tab active" : "project-stage-tab"
            }
            key={id}
            role="tab"
            type="button"
            onClick={() => {
              onStageChange(id);
              onSelectionChange(null);
            }}
          >
            <span className="project-stage-index">0{index + 1}</span>
            <Icon size={16} />
            <span className="project-stage-copy">
              <strong>{label}</strong>
              <small>{description}</small>
            </span>
          </button>
        ))}
      </div>

      <div className="project-stage-content" role="tabpanel">
        <div hidden={stage !== "script"}>
          <ScriptStudio
            initialDocument={scriptDocument}
            onDocumentChange={onScriptDocumentChange}
          />
        </div>
        <div hidden={stage !== "direction"}>
          <VisualAudioStudio scriptDocument={scriptDocument} />
        </div>
        {stage === "assets" && (
          <section className="future-stage-panel">
            <span className="future-stage-icon">
              <FolderOpen size={22} />
            </span>
            <span className="studio-eyebrow">MEDIA INTELLIGENCE</span>
            <h2>让素材理解服务于镜头表达</h2>
            <p>
              素材导入、视频解析、镜头切分、关键帧、字幕与语义检索将在这一工作区汇合。
            </p>
            <span className="future-stage-status">
              当前阶段：尚未接入真实素材引擎
            </span>
          </section>
        )}
        {stage === "editing" && (
          <section className="future-stage-panel">
            <span className="future-stage-icon">
              <Scissors size={22} />
            </span>
            <span className="studio-eyebrow">COMPOSITION & RENDER</span>
            <h2>让剪辑决策变成可执行的作品结构</h2>
            <p>
              Agent 将输出结构化剪辑方案，由受控媒体编译器生成 FFmpeg 任务并执行合成。
            </p>
            <span className="future-stage-status">
              当前阶段：尚未接入 FFmpeg 生产流程
            </span>
          </section>
        )}
        {stage === "quality" && (
          <section className="future-stage-panel">
            <span className="future-stage-icon">
              <Layers3 size={22} />
            </span>
            <span className="studio-eyebrow">QUALITY & DELIVERY</span>
            <h2>检查成片，再决定是否交付</h2>
            <p>
              围绕内容、叙事、画面、声音、字幕、技术和素材权利形成可追溯的质量报告。
            </p>
            <span className="future-stage-status">
              当前阶段：尚未接入质量检查 Agent
            </span>
          </section>
        )}
      </div>

      <div className="project-workspace-footer">
        <span>
          <Sparkles size={13} />
          当前创作者：{project.creatorName}
        </span>
        <span>项目内容与 AI 对话保持同一上下文</span>
      </div>
    </section>
  );
}
