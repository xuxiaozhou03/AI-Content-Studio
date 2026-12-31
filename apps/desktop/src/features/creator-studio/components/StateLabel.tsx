import type { HypothesisState } from "../model";

interface StateLabelProps {
  state: HypothesisState;
}

const labels: Record<HypothesisState, string> = {
  hypothesis: "待确认假设",
  confirmed: "已确认规则",
  rejected: "已拒绝",
};

export function StateLabel({ state }: StateLabelProps) {
  return (
    <span className={`identity-state ${state}`} role="status" aria-label={labels[state]}>
      {labels[state]}
    </span>
  );
}
