import type { ScriptStage } from "../model";

interface StageNavigationProps {
  currentStage: ScriptStage;
  hasThesis: boolean;
  hasNarrative: boolean;
  hasScript: boolean;
  onSelect: (stage: ScriptStage) => void;
}

const stages: Array<{ id: ScriptStage; label: string; detail: string }> = [
  { id: "brief", label: "创作简报", detail: "明确主题与立场" },
  { id: "thesis", label: "观点形成", detail: "命题、论点与证据" },
  { id: "narrative", label: "叙事设计", detail: "Beat 顺序与情绪" },
  { id: "script", label: "脚本与镜头", detail: "旁白与 Shot Request" },
];

export function StageNavigation({
  currentStage,
  hasThesis,
  hasNarrative,
  hasScript,
  onSelect,
}: StageNavigationProps) {
  function isAvailable(stage: ScriptStage) {
    if (stage === "brief") return true;
    if (stage === "thesis") return hasThesis;
    if (stage === "narrative") return hasNarrative;
    return hasScript;
  }

  return (
    <nav className="script-stage-nav" aria-label="脚本生产阶段">
      {stages.map((stage, index) => {
        const available = isAvailable(stage.id);

        return (
          <button
            aria-current={currentStage === stage.id ? "step" : undefined}
            className={currentStage === stage.id ? "script-stage active" : "script-stage"}
            disabled={!available}
            key={stage.id}
            type="button"
            onClick={() => onSelect(stage.id)}
          >
            <span className="script-stage-number">0{index + 1}</span>
            <span className="script-stage-copy">
              <strong>{stage.label}</strong>
              <small>{stage.detail}</small>
            </span>
            <span className={available ? "script-stage-state ready" : "script-stage-state"}>
              {stage.id === "brief" ? "可编辑" : available ? "已生成" : "待完成"}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
