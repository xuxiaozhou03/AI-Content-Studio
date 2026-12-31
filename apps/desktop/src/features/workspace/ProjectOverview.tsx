import { useState } from "react";
import { ArrowUpRight, Clock3, Plus, Sparkles, X } from "lucide-react";
import type { CreatorSummary, ProjectSummary } from "./model";

interface ProjectOverviewProps {
  projects: ProjectSummary[];
  creators: CreatorSummary[];
  onOpenProject: (project: ProjectSummary) => void;
  onCreateProject: (title: string, creator: CreatorSummary) => void;
}

export function ProjectOverview({
  projects,
  creators,
  onOpenProject,
  onCreateProject,
}: ProjectOverviewProps) {
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [creatorId, setCreatorId] = useState(creators[0]?.id ?? "");

  function createProject() {
    const creator = creators.find((item) => item.id === creatorId);
    if (!creator) return;

    onCreateProject(title.trim() || "未命名视频项目", creator);
    setTitle("");
    setCreating(false);
  }

  return (
    <section className="workspace-page project-overview">
      <div className="workspace-page-heading">
        <div>
          <span className="studio-eyebrow">YOUR CREATIVE WORKSPACE</span>
          <h1>让每个想法，成为一条作品。</h1>
          <p>所有视频项目都在这里持续生长。选择一个项目，继续和 AI 一起完成它。</p>
        </div>
        <button
          className="studio-primary-button"
          type="button"
          onClick={() => setCreating(true)}
        >
          <Plus size={16} />
          新建视频项目
        </button>
      </div>

      {creating && (
        <form
          className="new-project-panel"
          onSubmit={(event) => {
            event.preventDefault();
            createProject();
          }}
        >
          <div className="new-project-heading">
            <div>
              <span className="studio-eyebrow">NEW PROJECT</span>
              <h2>从一个创作意图开始</h2>
            </div>
            <button
              className="ai-console-icon-button"
              type="button"
              aria-label="关闭新建项目"
              onClick={() => setCreating(false)}
            >
              <X size={16} />
            </button>
          </div>
          <label>
            项目名称
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="给这条视频起个名字"
            />
          </label>
          <label>
            使用哪个创作者风格？
            <select
              value={creatorId}
              onChange={(event) => setCreatorId(event.target.value)}
            >
              {creators.map((creator) => (
                <option key={creator.id} value={creator.id}>
                  {creator.name} · {creator.tagline}
                </option>
              ))}
            </select>
          </label>
          <div className="new-project-actions">
            <button
              className="studio-secondary-button"
              type="button"
              onClick={() => setCreating(false)}
            >
              取消
            </button>
            <button
              className="studio-primary-button"
              type="submit"
              disabled={!creators.length}
            >
              创建项目并开始
            </button>
          </div>
        </form>
      )}

      <div className="project-overview-summary">
        <div>
          <span>全部项目</span>
          <strong>{projects.length.toString().padStart(2, "0")}</strong>
        </div>
        <div>
          <span>正在创作</span>
          <strong>
            {projects
              .filter((project) => project.status === "创作中")
              .length.toString()
              .padStart(2, "0")}
          </strong>
        </div>
        <div>
          <span>待我审核</span>
          <strong>
            {projects
              .filter((project) => project.status === "待审核")
              .length.toString()
              .padStart(2, "0")}
          </strong>
        </div>
      </div>

      <div className="workspace-section-heading">
        <div>
          <span className="studio-eyebrow">PROJECTS</span>
          <h2>视频项目</h2>
        </div>
        <span className="studio-muted">{projects.length} 个项目</span>
      </div>

      <div className="project-card-grid">
        {projects.map((project, index) => (
          <button
            className="project-card"
            data-accent={project.accent}
            key={project.id}
            type="button"
            onClick={() => onOpenProject(project)}
          >
            <div className="project-card-art">
              <span className="project-card-index">
                PROJECT / {String(index + 1).padStart(2, "0")}
              </span>
              <Sparkles size={23} />
              <span className="project-card-art-title">{project.title}</span>
              <span className="project-card-open">
                <ArrowUpRight size={17} />
              </span>
            </div>
            <div className="project-card-content">
              <div className="project-card-meta">
                <span
                  className={
                    project.status === "已交付"
                      ? "project-status complete"
                      : "project-status"
                  }
                >
                  {project.status}
                </span>
                <span>{project.creatorName}</span>
              </div>
              <h3>{project.title}</h3>
              <p>{project.description}</p>
              <div className="project-progress-track">
                <span style={{ width: `${project.progress}%` }} />
              </div>
              <div className="project-card-footer">
                <span>{project.progress}% 完成</span>
                <span>
                  <Clock3 size={12} />
                  {project.updatedAt}
                </span>
              </div>
            </div>
          </button>
        ))}
      </div>
      <p className="workspace-prototype-note">
        项目卡片为原型示例数据；当前项目内容尚未持久化到本地项目数据库。
      </p>
    </section>
  );
}
