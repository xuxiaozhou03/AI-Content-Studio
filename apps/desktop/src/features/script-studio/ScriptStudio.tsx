import { BriefEditor } from "./components/BriefEditor";
import { NarrativeWorkbench } from "./components/NarrativeWorkbench";
import { ScriptWorkbench } from "./components/ScriptWorkbench";
import { ThesisWorkbench } from "./components/ThesisWorkbench";
import { createDefaultTransitions, initialBrief, initialProjectDirection } from "./model";
import type { ScriptDocument } from "./model";

interface ScriptStudioProps {
  initialDocument?: ScriptDocument | null;
  onDocumentChange?: (document: ScriptDocument | null) => void;
  onSelectionChange?: (
    selection: {
      label: string;
      text: string;
      stage: "brief" | "thesis" | "narrative" | "script";
      targetId?: string;
    } | null,
  ) => void;
}

function PendingStage({
  number,
  title,
  description,
  onDiscuss,
}: {
  number: string;
  title: string;
  description: string;
  onDiscuss: () => void;
}) {
  return (
    <div className="project-stage-pending">
      <span>{number}</span>
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
      <div className="project-stage-pending-action">
        <small>等待 Agent 讨论后形成结果</small>
        <button className="ai-discuss-selection" type="button" onClick={onDiscuss}>
          在底部对话中讨论
        </button>
      </div>
    </div>
  );
}

export function ScriptStudio({ initialDocument, onSelectionChange }: ScriptStudioProps) {
  const brief = initialDocument?.brief ?? initialBrief;
  const direction = initialDocument?.direction ?? initialProjectDirection;
  const thesis = initialDocument?.thesis ?? null;
  const beats = initialDocument?.beats ?? null;
  const segments = initialDocument?.segments ?? null;
  const transitions = segments
    ? createDefaultTransitions(segments).map((transition) => {
        return (
          initialDocument?.transitions?.find(
            (existing) =>
              existing.fromShotId === transition.fromShotId &&
              existing.toShotId === transition.toShotId,
          ) ?? transition
        );
      })
    : [];

  function scrollToStage(id: string) {
    document.getElementById(id)?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="script-studio continuous-script-studio">
      <section className="project-production-stage" id="project-stage-brief">
        <BriefEditor brief={brief} />
        <button
          className="ai-discuss-selection brief-stage-discuss"
          type="button"
          onClick={() =>
            onSelectionChange?.({
              label: "创作简报",
              text: "请通过对话帮助我澄清主题、核心观点、受众、发布平台与目标时长，并整理成创作简报。",
              stage: "brief",
            })
          }
        >
          从这里开始与 Agent 讨论
        </button>
      </section>

      <section className="project-production-stage" id="project-stage-thesis">
        {thesis ? (
          <ThesisWorkbench
            plan={thesis}
            onSelect={(label, text) => onSelectionChange?.({ label, text, stage: "thesis" })}
          />
        ) : (
          <PendingStage
            number="02"
            title="观点"
            description="明确核心命题、论点、证据与反方边界。通过底部对话讨论后，由 Agent 整理成可审核的观点结构。"
            onDiscuss={() =>
              onSelectionChange?.({
                label: "观点阶段",
                text: "请基于已确认的创作简报，研究核心命题、论点、支持证据、反方观点与适用边界。区分事实和待核验内容。",
                stage: "thesis",
              })
            }
          />
        )}
      </section>

      <section className="project-production-stage" id="project-stage-narrative">
        {beats ? (
          <NarrativeWorkbench
            beats={beats}
            onBack={() => scrollToStage("project-stage-thesis")}
            onSelect={(label, text) => onSelectionChange?.({ label, text, stage: "narrative" })}
          />
        ) : (
          <PendingStage
            number="03"
            title="叙事设计"
            description="组织 Beat 顺序、叙事递进和情绪曲线。通过底部对话讨论后，由 Agent 提出叙事方案供审核。"
            onDiscuss={() =>
              onSelectionChange?.({
                label: "叙事设计阶段",
                text: "请基于已确认的观点方案，设计 Hook、Beat 顺序、冲突转折、情绪变化和结尾。",
                stage: "narrative",
              })
            }
          />
        )}
      </section>

      <section className="project-production-stage" id="project-stage-script">
        {segments ? (
          <ScriptWorkbench
            segments={segments}
            direction={direction}
            transitions={transitions}
            onBack={() => scrollToStage("project-stage-narrative")}
            onSelect={(label, text, targetId) =>
              onSelectionChange?.({
                label,
                text,
                stage: "script",
                ...(targetId ? { targetId } : {}),
              })
            }
          />
        ) : (
          <PendingStage
            number="04"
            title="镜头 / 脚本"
            description="以 Shot 为完整创作单元，包含 Script、Visual、Audio、Subtitle，并设计镜头之间的 Transition。通过底部对话讨论后形成镜头方案。"
            onDiscuss={() =>
              onSelectionChange?.({
                label: "镜头 / 脚本阶段",
                text: "请根据已确认的叙事 Beat 设计 Shot。每个 Shot 包含 Script、Visual、Audio、Subtitle，并考虑 Shot 间 Transition。",
                stage: "script",
              })
            }
          />
        )}
      </section>
    </div>
  );
}
