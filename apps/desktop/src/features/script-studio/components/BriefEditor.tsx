import type { CreativeBrief } from "../model";

interface BriefEditorProps {
  brief: CreativeBrief;
  onChange: (brief: CreativeBrief) => void;
  onGenerate: () => void;
}

export function BriefEditor({ brief, onChange, onGenerate }: BriefEditorProps) {
  const canGenerate = brief.topic.trim().length > 0 && brief.viewpoint.trim().length > 0;

  return (
    <section className="script-panel">
      <div className="script-panel-heading">
        <div>
          <span className="script-eyebrow">INPUT / CREATIVE INTENT</span>
          <h2>先明确这支视频要表达什么</h2>
          <p>简报决定后续论证、叙事和镜头需求，不要先从素材开始。</p>
        </div>
        <span className="script-step-index">01</span>
      </div>

      <div className="brief-grid">
        <label className="script-field brief-title-field">
          <span>项目名称</span>
          <input
            value={brief.title}
            placeholder="给这次创作起一个工作名称"
            onChange={(event) => onChange({ ...brief, title: event.target.value })}
          />
        </label>
        <label className="script-field">
          <span>目标受众</span>
          <input
            value={brief.audience}
            placeholder="例如：关注职场与个人成长的年轻人"
            onChange={(event) => onChange({ ...brief, audience: event.target.value })}
          />
        </label>
        <label className="script-field">
          <span>发布平台</span>
          <select
            value={brief.platform}
            onChange={(event) => onChange({ ...brief, platform: event.target.value })}
          >
            <option>抖音 / 视频号</option>
            <option>Bilibili</option>
            <option>YouTube</option>
            <option>小红书</option>
          </select>
        </label>
        <label className="script-field">
          <span>目标时长（秒）</span>
          <input
            type="number"
            min={30}
            max={1800}
            value={brief.durationSeconds}
            onChange={(event) =>
              onChange({ ...brief, durationSeconds: Number(event.target.value) || 30 })
            }
          />
        </label>
        <label className="script-field brief-wide-field">
          <span>主题 / 要讨论的问题</span>
          <textarea
            rows={2}
            value={brief.topic}
            placeholder="具体想讨论什么现象或问题？"
            onChange={(event) => onChange({ ...brief, topic: event.target.value })}
          />
        </label>
        <label className="script-field brief-wide-field">
          <span>你的核心观点 / 立场</span>
          <textarea
            rows={3}
            value={brief.viewpoint}
            placeholder="你真正想表达的判断是什么？可以先写得不完整。"
            onChange={(event) => onChange({ ...brief, viewpoint: event.target.value })}
          />
        </label>
      </div>

      <div className="script-panel-footer">
        <p>观点需要由创作者提供或确认；系统不能替你虚构立场。</p>
        <button
          className="script-primary-action"
          type="button"
          onClick={onGenerate}
          disabled={!canGenerate}
        >
          生成观点结构 <span>→</span>
        </button>
      </div>
    </section>
  );
}
