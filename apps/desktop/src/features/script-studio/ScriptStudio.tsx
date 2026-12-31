import { useState } from "react";
import { BriefEditor } from "./components/BriefEditor";
import { NarrativeWorkbench } from "./components/NarrativeWorkbench";
import { ScriptWorkbench } from "./components/ScriptWorkbench";
import { ThesisWorkbench } from "./components/ThesisWorkbench";
import {
  createDefaultTransitions,
  initialBrief,
  initialProjectDirection,
} from "./model";
import type {
  CreativeBrief,
  NarrativeBeat,
  ProjectDirection,
  ScriptDocument,
  ScriptSegment,
  ShotTransition,
  ThesisPlan,
} from "./model";

interface ScriptStudioProps {
  initialDocument?: ScriptDocument | null;
  onDocumentChange?: (document: ScriptDocument | null) => void;
  onSelectionChange?: (
    selection: {
      label: string;
      text: string;
      stage: "brief" | "thesis" | "narrative" | "script";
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

function reconcileTransitions(
  segments: ScriptSegment[],
  existingTransitions: ShotTransition[],
): ShotTransition[] {
  const previous = new Map(
    existingTransitions.map((transition) => [
      `${transition.fromShotId}:${transition.toShotId}`,
      transition,
    ]),
  );

  return createDefaultTransitions(segments).map((transition) => {
    return previous.get(`${transition.fromShotId}:${transition.toShotId}`) ?? transition;
  });
}

export function ScriptStudio({
  initialDocument,
  onDocumentChange,
  onSelectionChange,
}: ScriptStudioProps) {
  const [brief] = useState<CreativeBrief>(() => initialDocument?.brief ?? initialBrief);
  const [direction, setDirection] = useState<ProjectDirection>(
    () => initialDocument?.direction ?? initialProjectDirection,
  );
  const [thesis, setThesis] = useState<ThesisPlan | null>(() => initialDocument?.thesis ?? null);
  const [beats, setBeats] = useState<NarrativeBeat[] | null>(() => initialDocument?.beats ?? null);
  const [segments, setSegments] = useState<ScriptSegment[] | null>(
    () => initialDocument?.segments ?? null,
  );
  const [transitions, setTransitions] = useState<ShotTransition[]>(() => {
    if (!initialDocument?.segments) return [];
    return reconcileTransitions(initialDocument.segments, initialDocument.transitions ?? []);
  });

  function updateDirection(nextDirection: ProjectDirection) {
    setDirection(nextDirection);
    if (thesis && beats && segments) {
      onDocumentChange?.({
        brief,
        thesis,
        beats,
        direction: nextDirection,
        segments,
        transitions,
      });
    }
  }

  function updateThesis(nextThesis: ThesisPlan) {
    setThesis(nextThesis);
    setBeats(null);
    setSegments(null);
    setTransitions([]);
    onDocumentChange?.(null);
  }

  function updateBeats(nextBeats: NarrativeBeat[]) {
    setBeats(nextBeats);
    setSegments(null);
    setTransitions([]);
    onDocumentChange?.(null);
  }

  function updateSegments(nextSegments: ScriptSegment[]) {
    const nextTransitions = reconcileTransitions(nextSegments, transitions);
    setSegments(nextSegments);
    setTransitions(nextTransitions);
    if (thesis && beats) {
      onDocumentChange?.({
        brief,
        thesis,
        beats,
        direction,
        segments: nextSegments,
        transitions: nextTransitions,
      });
    }
  }

  function updateTransitions(nextTransitions: ShotTransition[]) {
    setTransitions(nextTransitions);
    if (thesis && beats && segments) {
      onDocumentChange?.({
        brief,
        thesis,
        beats,
        direction,
        segments,
        transitions: nextTransitions,
      });
    }
  }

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
            onChange={updateThesis}
            onSelect={(label, text) =>
              onSelectionChange?.({ label, text, stage: "thesis" })
            }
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
            onChange={updateBeats}
            onBack={() => scrollToStage("project-stage-thesis")}
            onSelect={(label, text) =>
              onSelectionChange?.({ label, text, stage: "narrative" })
            }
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
            onDirectionChange={updateDirection}
            onChange={updateSegments}
            onTransitionsChange={updateTransitions}
            onBack={() => scrollToStage("project-stage-narrative")}
            onSelect={(label, text) =>
              onSelectionChange?.({ label, text, stage: "script" })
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
