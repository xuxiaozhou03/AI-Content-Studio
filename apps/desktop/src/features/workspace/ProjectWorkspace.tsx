import { useState } from "react";
import {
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
    label: "创作设计",
    description: "简报、观点、叙事与镜头",
    icon: Clapperboard,
  },
  {
    id: "editing",
    label: "剪辑合成",
    description: "镜头编排和代码化合成",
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
  const [assetLibraryOpen, setAssetLibraryOpen] = useState(false);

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
          <div className="project-workspace-actions">
            <div className="project-workspace-state">
              <span>{project.status}</span>
              <strong>{project.progress}%</strong>
            </div>
            <button
              aria-expanded={assetLibraryOpen}
              className="project-asset-library-toggle"
              type="button"
              onClick={() => setAssetLibraryOpen((open) => !open)}
            >
              <FolderOpen size={15} />
              {assetLibraryOpen ? "收起素材库" : "项目素材库"}
            </button>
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

      {assetLibraryOpen && (
        <section className="project-asset-library" aria-label="项目素材库">
          <div className="project-asset-library-heading">
            <div>
              <span className="studio-eyebrow">PROJECT MEDIA LIBRARY</span>
              <h2>项目素材库</h2>
              <p>集中管理项目素材；素材分析和匹配结果会回到对应镜头，不打断创作主线。</p>
            </div>
            <span className="project-asset-library-count">0 项素材</span>
          </div>
          <div className="project-asset-library-empty">
            <FolderOpen size={22} />
            <strong>素材库尚为空</strong>
            <span>素材导入、镜头切分、关键帧、字幕识别和语义检索将在这里统一管理。</span>
            <small>当前原型尚未接入真实文件导入与 Media Intelligence 引擎。</small>
          </div>
        </section>
      )}

      <div className="project-production-flow">
        <section
          className="project-production-stage"
          id="project-stage-script"
          onMouseUp={() => onStageChange("script")}
        >
          <div className="project-production-stage-heading">
            <span className="project-production-stage-number">01</span>
            <div>
              <span className="studio-eyebrow">CREATIVE DESIGN</span>
              <h2>创作设计</h2>
              <p>从创作简报、观点和叙事出发，逐段拆解脚本、镜头、画面、声音与素材需求。</p>
            </div>
          </div>
          <ScriptStudio
            key={project.id}
            initialDocument={scriptDocument}
            onDocumentChange={onScriptDocumentChange}
          />
        </section>

        <section
          className="project-production-stage"
          id="project-stage-editing"
          onMouseUp={() => onStageChange("editing")}
        >
          <div className="project-production-stage-heading">
            <span className="project-production-stage-number">02</span>
            <div>
              <span className="studio-eyebrow">COMPOSITION & RENDER</span>
              <h2>剪辑合成</h2>
              <p>根据段落和镜头结构选择素材、安排时间线，再由媒体引擎执行合成。</p>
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
            <span className="project-production-stage-number">03</span>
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
        <span>创作以段落和镜头组织 · 素材库全局管理 · AI 对话保持项目上下文</span>
      </div>
    </section>
  );
}
