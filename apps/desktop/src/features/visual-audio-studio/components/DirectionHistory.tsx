import { History } from "lucide-react";
import type { DirectionHistoryEntry } from "../types";

export function DirectionHistory({ history }: { history: DirectionHistoryEntry[] }) {
  return (
    <section className="direction-history-panel">
      <div className="direction-history-heading">
        <History size={16} />
        <strong>审核与版本记录</strong>
      </div>
      {history.map((entry) => (
        <div className="direction-history-item" key={entry.version}>
          <span>v{entry.version}</span>
          <div>
            <strong>{entry.label}</strong>
            <small>{entry.detail}</small>
          </div>
        </div>
      ))}
    </section>
  );
}
