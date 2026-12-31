import { Check } from "lucide-react";

export function ReviewStatus({ approved }: { approved: boolean }) {
  return (
    <span className={approved ? "direction-status approved" : "direction-status draft"}>
      {approved ? <Check size={12} /> : <span className="direction-status-dot" />}
      {approved ? "已审核" : "草稿"}
    </span>
  );
}
