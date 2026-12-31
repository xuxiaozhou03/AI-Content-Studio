import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clapperboard,
  Download,
  Eye,
  FileVideo,
  FolderOpen,
  type LucideIcon,
} from "lucide-react";
import { ScriptStudio } from "../script-studio/ScriptStudio";
import type { ScriptDocument } from "../script-studio/model";
import type { AiSelectionContext, ProjectSummary, ProjectVersion, WorkspaceStage } from "./model";

interface ProjectWorkspaceProps {
  project: ProjectSummary;
  stage: WorkspaceStage;
  scriptDocument: ScriptDocument | null;
  versions: ProjectVersion[];
  onBack: () => void;
  onStageChange: (stage: WorkspaceStage) => void;
  onScriptDocumentChange: (document: ScriptDocument | null, label?: string) => void;
  onRestoreVersion: (version: ProjectVersion) => void;
  onSelectionChange: (context: AiSelectionContext | null) => void;
}

const stages: {
  id: WorkspaceStage;
  label: string;
  detail: string;
  icon: LucideIcon;
}[] = [
  { id: "brief", label: "创作简报", detail: "明确主题与立场", icon: FileVideo },
  { id: "thesis", label: "观点", detail: "命题、论点与证据", icon: Clapperboard },
  { id: "narrative", label: "叙事设计", detail: "Beat 顺序与情绪", icon: Clapperboard },
  {
    id: "script",
    label: "镜头 / 脚本",
    detail: "Script · Visual · Audio · Subtitle",
    icon: Clapperboard,
  },
  { id: "preview", label: "合成预览", detail: "生成完整视频", icon: Eye },
  { id: "delivery", label: "交付", detail: "确认并导出", icon: Download },
];

export function ProjectWorkspace({
  project,
  stage,
  scriptDocument,
  versions,
  onBack,
  onStageChange,
  onScriptDocumentChange,
  onRestoreVersion,
  onSelectionChange,
}: ProjectWorkspaceProps) {
  const [assetLibraryOpen, setAssetLibraryOpen] = useState(false);
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);

  function navigateToStage(nextStage: WorkspaceStage) {
    onStageChange(nextStage);
    onSelectionChange(null);
    document.getElementById(`project-stage-${nextStage}`)?.scrollIntoView?.({
      behavior: "smooth",
      block: "start",
    });
  }

  useEffect(() => {
    const sections = stages
      .map(({ id }) => document.getElementById(`project-stage-${id}`))
      .filter((section): section is HTMLElement => section !== null);

    if (!("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0];

        if (!visible) return;
        const current = stages.find(({ id }) => visible.target.id === `project-stage-${id}`);
        if (current) onStageChange(current.id);
      },
      { rootMargin: "-18% 0px -62% 0px", threshold: [0, 0.2, 0.5] },
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [onStageChange]);

  return (
    <section className="project-workspace">
      <header className="project-workspace-header">
        <button aria-label="返回项目" className="project-back-link" type="button" onClick={onBack}>
          ← 返回项目
        </button>
        <div className="project-workspace-heading">
          <div>
            <span className="studio-eyebrow">PROJECT · {project.creatorName}</span>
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

      <div className="project-version-toolbar">
        <span>项目内容自动保存在本机</span>
        <button
          className="project-version-toggle"
          type="button"
          aria-expanded={versionHistoryOpen}
          onClick={() => setVersionHistoryOpen((open) => !open)}
        >
          版本历史 · {versions.length}
        </button>
      </div>

      {versionHistoryOpen && (
        <section className="project-version-history" aria-label="项目版本历史">
          <div className="project-version-history-heading">
            <div>
              <span className="studio-eyebrow">LOCAL VERSION HISTORY</span>
              <h2>项目版本</h2>
              <p>
                每次确认应用、撤销或恢复都会留下完整快照。恢复历史版本会新增一条记录，不会删除后续版本。
              </p>
            </div>
          </div>
          {versions.length === 0 ? (
            <div className="project-version-empty">
              尚无已应用的版本。确认第一条 Agent 修改建议后，会在这里留下版本快照。
            </div>
          ) : (
            <ol className="project-version-list">
              {[...versions].reverse().map((version) => (
                <li className="project-version-item" key={version.id}>
                  <div className="project-version-item-copy">
                    <strong>{version.label}</strong>
                    <time dateTime={version.createdAt}>
                      {new Date(version.createdAt).toLocaleString()}
                    </time>
                    <span>{version.document ? "包含完整创作内容" : "空白项目状态"}</span>
                  </div>
                  <button
                    className="studio-secondary-button"
                    type="button"
                    onClick={() => onRestoreVersion(version)}
                  >
                    恢复此版本
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      <nav className="project-stage-navbar" aria-label="项目流程导航">
        {stages.map(({ id, label, detail }, index) => (
          <button
            aria-current={stage === id ? "step" : undefined}
            className={stage === id ? "project-stage-nav-item active" : "project-stage-nav-item"}
            key={id}
            type="button"
            onClick={() => navigateToStage(id)}
          >
            <span className="project-stage-nav-number">0{index + 1}</span>
            <span className="project-stage-nav-copy">
              <strong>{label}</strong>
              <small>{detail}</small>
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
              <p>集中管理项目素材；素材理解与匹配结果会回到对应镜头，不打断创作主线。</p>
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
        <ScriptStudio
          initialDocument={scriptDocument}
          onDocumentChange={onScriptDocumentChange}
          onSelectionChange={(selection) =>
            onSelectionChange(
              selection
                ? {
                    ...selection,
                    projectId: project.id,
                    projectTitle: project.title,
                    creatorId: project.creatorId,
                  }
                : null,
            )
          }
        />

        <section
          className="project-production-stage"
          id="project-stage-preview"
          onMouseUp={() => onStageChange("preview")}
        >
          <div className="project-production-stage-heading">
            <span className="project-production-stage-number">05</span>
            <div>
              <span className="studio-eyebrow">VIDEO PREVIEW</span>
              <h2>合成预览</h2>
              <p>镜头与脚本确定后生成完整视频预览；这里不需要手动编辑传统时间线。</p>
            </div>
          </div>
          <div className="production-action-panel">
            <div className="production-action-icon">
              <Eye size={22} />
            </div>
            <div>
              <h3>检查完整视频效果</h3>
              <p>系统自动编排 Shot、Transition、画面、声音与字幕，生成可播放预览。</p>
            </div>
            <button className="studio-primary-button" type="button" disabled>
              生成视频预览
            </button>
            <small>预览渲染引擎尚未接入，当前不会伪造渲染结果。</small>
          </div>
        </section>

        <section
          className="project-production-stage"
          id="project-stage-delivery"
          onMouseUp={() => onStageChange("delivery")}
        >
          <div className="project-production-stage-heading">
            <span className="project-production-stage-number">06</span>
            <div>
              <span className="studio-eyebrow">FINAL DELIVERY</span>
              <h2>交付</h2>
              <p>预览确认通过后，选择输出规格并导出保存成片。</p>
            </div>
          </div>
          <div className="production-action-panel">
            <div className="production-action-icon">
              <Download size={22} />
            </div>
            <div>
              <h3>确认并保存成片</h3>
              <p>最终导出由本地媒体引擎执行，保留成片版本与项目来源记录。</p>
            </div>
            <button className="studio-primary-button" type="button" disabled>
              导出成片
            </button>
            <small>等待预览与 FFmpeg 导出能力接入。</small>
          </div>
        </section>
      </div>

      <div className="project-workspace-footer">
        <span>
          <CheckCircle2 size={13} /> 项目创作流程 · 六个阶段连续展示
        </span>
        <span>点击顶部流程导航可定位阶段；修改内容始终在原位置完成。</span>
      </div>
    </section>
  );
}
