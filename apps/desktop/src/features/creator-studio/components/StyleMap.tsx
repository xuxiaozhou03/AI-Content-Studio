import { ChevronRight } from "lucide-react";
import { dimensions, type DimensionId, type StyleHypothesis } from "../model";

interface StyleMapProps {
  dimension: DimensionId;
  hypotheses: StyleHypothesis[];
  onSelectDimension: (dimension: DimensionId) => void;
}

export function StyleMap({
  dimension,
  hypotheses,
  onSelectDimension,
}: StyleMapProps) {
  return (
    <div className="dimension-grid">
      {dimensions.map(({ id, title, subtitle, icon: Icon }) => {
        const count = hypotheses.filter((item) => item.dimension === id).length;

        return (
          <button
            className={dimension === id ? "dimension-card active" : "dimension-card"}
            key={id}
            type="button"
            onClick={() => onSelectDimension(id)}
          >
            <span className="dimension-icon">
              <Icon size={17} />
            </span>
            <span className="dimension-copy">
              <strong>{title}</strong>
              <small>{subtitle}</small>
            </span>
            <span className="dimension-count">{count}</span>
            <ChevronRight size={14} />
          </button>
        );
      })}
    </div>
  );
}
