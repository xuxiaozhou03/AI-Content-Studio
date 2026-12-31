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
import type { AiSelectionContext, ProjectSummary, WorkspaceStage } from "./model";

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

export function ProjectWorkspace({
  project,
  stage,
  scriptDocument,
  onStageChange,
  onScriptDocumentChange,
  onSelectionChange,
}: ProjectWorkspaceProps) {
  function navigateToStage(nextStage: WorkspaceStage) {
    onStageChange(nextStage);
    onSelectionChange(null);
    document
      .getElementById(`project-stage-${nextStage}`)
      ?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  return (
    <section className="project-workspace">
      <header className="project-workspace-header">
        <div className="project-workspace-breadcrumb">
          <span>视频项目</span>
          <span>/</span>
          <strong>{project.title}</strong>
        </div>
        <div className="project-workspace-heading">
          <div>
            <span className="studio-eyebrow">PROJECT WORKSPACE · {project.creatorName}</span>
            <h1>{project.title}</h1>
            <p>{project.description}</p>
          </div>
          <div className="project-workspace-state">
            <span>{project.status}</span>
            <strong>{project.progress}%</strong>
          </div>
        </div>
      </header>

      <nav className="project-stage-navbar" aria-label="项目阶段导航">
        {stages.map(({ id, label, description, icon: Icon }, index) => (
          <button
            aria-current={stage === id ? "step" : undefined}
            className={stage === id ? "project-stage-nav-item active" : "project-stage-nav-item"}
            key={id}
            type="button"
            onClick={() => navigateToStage(id)}
          >
            <span className="project-stage-nav-number">0{index + 1}</span>
            <Icon size={15} />
            <span className="project-stage-nav-copy">
              <strong>{label}</strong>
              <small>{description}</small>
            </span>
          </button>
        ))}
      </nav>

      <div className="project-production-flow">
        <section
          className="project-production-stage"
          id="project-stage-script"
          onMouseUp={() => onStageChange("script")}
        >
          <div className="project-production-stage-heading">
            <span className="project-production-stage-number">01</span>
            <div>
              <span className="studio-eyebrow">SCRIPT & STORYBOARD</span>
              <h2>01 · 脚本与分镜</h2>
              <p>从创作观点出发，形成叙事结构、旁白脚本与镜头需求。</p>
            </div>
          </div>
          <ScriptStudio
            initialDocument={scriptDocument}
            onDocumentChange={onScriptDocumentChange}
          />
        </section>

        <section
          className="project-production-stage"
          id="project-stage-direction"
          onMouseUp={() => onStageChange("direction")}
        >
          <div className="project-production-stage-heading">
            <span className="project-production-stage-number">02</span>
            <div>
              <span className="studio-eyebrow">VISUAL & AUDIO DIRECTION</span>
              <h2>02 · 视听设计</h2>
              <p>承接脚本与镜头需求，定义画面表达、声音氛围和整体节奏。</p>
            </div>
          </div>
          <VisualAudioStudio scriptDocument={scriptDocument} />
        </section>

        <section
          className="project-production-stage"
          id="project-stage-assets"
          onMouseUp={() => onStageChange("assets")}
        >
          <div className="project-production-stage-heading">
            <span className="project-production-stage-number">03</span>
            <div>
              <span className="studio-eyebrow">MEDIA INTELLIGENCE</span>
              <h2>素材理解</h2>
              <p>把素材导入、内容解析和镜头匹配放在完整创作链路中管理。</p>
            </div>
          </div>
          <div className="future-stage-panel">
            <span className="future-stage-icon">
              <FolderOpen size={22} />
            </span>
            <h3>让素材理解服务于镜头表达</h3>
            <p>素材导入、视频解析、镜头切分、关键帧、字幕与语义检索将在这一工作区汇合。</p>
            <span className="future-stage-status">当前阶段：尚未接入真实素材引擎</span>
          </div>
        </section>

        <section
          className="project-production-stage"
          id="project-stage-editing"
          onMouseUp={() => onStageChange("editing")}
        >
          <div className="project-production-stage-heading">
            <span className="project-production-stage-number">04</span>
            <div>
              <span className="studio-eyebrow">COMPOSITION & RENDER</span>
              <h2>剪辑合成</h2>
              <p>将剪辑判断转化为结构化作品方案，再由媒体引擎执行合成。</p>
            </div>
          </div>
          <div className="future-stage-panel">
            <span className="future-stage-icon">
              <Scissors size={22} />
            </span>
            <h3>让剪辑决策变成可执行的作品结构</h3>
            <p>Agent 将输出结构化剪辑方案，由受控媒体编译器生成 FFmpeg 任务并执行合成。</p>
            <span className="future-stage-status">当前阶段：尚未接入 FFmpeg 生产流程</span>
          </div>
        </section>

        <section
          className="project-production-stage"
          id="project-stage-quality"
          onMouseUp={() => onStageChange("quality")}
        >
          <div className="project-production-stage-heading">
            <span className="project-production-stage-number">05</span>
            <div>
              <span className="studio-eyebrow">QUALITY & DELIVERY</span>
              <h2>质量与交付</h2>
              <p>集中检查内容、叙事、画面、声音和技术规格，形成最终交付。</p>
            </div>
          </div>
          <div className="future-stage-panel">
            <span className="future-stage-icon">
              <Layers3 size={22} />
            </span>
            <h3>检查成片，再决定是否交付</h3>
            <p>围绕内容、叙事、画面、声音、字幕、技术和素材权利形成可追溯的质量报告。</p>
            <span className="future-stage-status">当前阶段：尚未接入质量检查 Agent</span>
          </div>
        </section>
      </div>

      <div className="project-workspace-footer">
        <span>
          <Sparkles size={13} />
          当前创作者：{project.creatorName}
        </span>
        <span>五个阶段连续呈现 · 项目内容与 AI 对话保持同一上下文</span>
      </div>
    </section>
  );
}
