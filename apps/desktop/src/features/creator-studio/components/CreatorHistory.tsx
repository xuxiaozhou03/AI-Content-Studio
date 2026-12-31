import { Check, History } from "lucide-react";

interface CreatorHistoryProps {
  version: number;
  activity: string[];
}

export function CreatorHistory({ version, activity }: CreatorHistoryProps) {
  return (
    <div className="identity-bottom-grid">
      <section className="identity-history">
        <div className="identity-section-title compact-title">
          <div>
            <span className="eyebrow">04 / VERSION HISTORY</span>
            <h2>档案变化</h2>
          </div>
          <History size={16} />
        </div>
        <div className="version-entry">
          <span className="version-marker current" />
          <div>
            <strong>v1.{version}.0 · 当前草稿</strong>
            <p>包含当前审核与确认结果；每次确认会产生新版本。</p>
          </div>
          <small>现在</small>
        </div>
        <div className="version-entry">
          <span className="version-marker" />
          <div>
            <strong>v1.2.0 · 初始实践样例</strong>
            <p>建立六个维度的待验证假设。</p>
          </div>
          <small>示例</small>
        </div>
        <div className="version-entry">
          <span className="version-marker" />
          <div>
            <strong>v1.1.0 · 初始档案</strong>
            <p>创建空白 Creator Profile。</p>
          </div>
          <small>示例</small>
        </div>
      </section>

      <section className="identity-history activity-history">
        <div className="identity-section-title compact-title">
          <div>
            <span className="eyebrow">05 / FEEDBACK LOG</span>
            <h2>最近反馈</h2>
          </div>
          <History size={16} />
        </div>
        {activity.length ? (
          activity.map((item, index) => (
            <div className="activity-entry" key={`${item}-${index}`}>
              <span>
                <Check size={12} />
              </span>
              {item}
            </div>
          ))
        ) : (
          <p className="empty-state">完成确认、修改或拒绝后，反馈事件会显示在这里。</p>
        )}
      </section>
    </div>
  );
}
