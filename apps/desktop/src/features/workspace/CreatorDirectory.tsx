import { ArrowUpRight, Plus, Sparkles } from "lucide-react";
import type { CreatorSummary } from "./model";

interface CreatorDirectoryProps {
  creators: CreatorSummary[];
  onSelectCreator: (creator: CreatorSummary) => void;
  onCreateCreator: () => void;
}

export function CreatorDirectory({
  creators,
  onSelectCreator,
  onCreateCreator,
}: CreatorDirectoryProps) {
  return (
    <section className="workspace-page creator-directory">
      <div className="workspace-page-heading">
        <div>
          <span className="studio-eyebrow">CREATOR IDENTITY ENGINE</span>
          <h1>创作者档案</h1>
          <p>
            管理不同创作者的身份、表达方式和独立风格。一个创作者，一套持续演进的创作记忆。
          </p>
        </div>
        <button
          className="studio-secondary-button"
          type="button"
          onClick={onCreateCreator}
        >
          <Plus size={16} />
          新建创作者
        </button>
      </div>

      <div className="creator-principle">
        <Sparkles size={18} />
        <div>
          <strong>个人实践与参考学习分开管理</strong>
          <p>
            参考创作者提供可借鉴的方法；每个创作者的个人风格只从其自身作品、选择和明确反馈中形成。
          </p>
        </div>
      </div>

      <div className="workspace-section-heading">
        <div>
          <span className="studio-eyebrow">CREATOR PROFILES</span>
          <h2>你的创作者</h2>
        </div>
        <span className="studio-muted">{creators.length} 个独立档案</span>
      </div>

      <div className="creator-card-grid">
        {creators.map((creator, index) => (
          <button
            className="creator-profile-card"
            data-accent={creator.accent}
            key={creator.id}
            type="button"
            onClick={() => onSelectCreator(creator)}
          >
            <div className="creator-card-top">
              <span className="creator-avatar">{creator.name.slice(-1)}</span>
              <span className="creator-card-index">
                PROFILE / {String(index + 1).padStart(2, "0")}
              </span>
              <ArrowUpRight size={17} />
            </div>
            <span className="creator-card-tagline">{creator.tagline}</span>
            <h3>{creator.name}</h3>
            <p>{creator.focus}</p>
            <div className="creator-card-stats">
              <span>
                <strong>{creator.works}</strong> 作品样本
              </span>
              <span>
                <strong>{creator.rules}</strong> 已确认规则
              </span>
            </div>
          </button>
        ))}
      </div>
      <p className="workspace-prototype-note">
        多创作者档案目前为独立原型入口；示例统计和风格数据尚未接入持久化身份引擎。
      </p>
    </section>
  );
}
