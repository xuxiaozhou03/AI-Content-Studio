import { useState } from "react";
import { BriefEditor } from "./components/BriefEditor";
import { NarrativeWorkbench } from "./components/NarrativeWorkbench";
import { ScriptWorkbench } from "./components/ScriptWorkbench";
import { ThesisWorkbench } from "./components/ThesisWorkbench";
import {
  createNarrativePlan,
  createScriptSegments,
  createThesisPlan,
  initialBrief,
  initialProjectDirection,
} from "./model";
import type {
  CreativeBrief,
  NarrativeBeat,
  ProjectDirection,
  ScriptDocument,
  ScriptSegment,
  ThesisPlan,
} from "./model";

interface ScriptStudioProps {
  initialDocument?: ScriptDocument | null;
  onDocumentChange?: (document: ScriptDocument | null) => void;
}

function PendingStage({
  number,
  title,
  description,
}: {
  number: string;
  title: string;
  description: string;
}) {
  return (
    <div className="project-stage-pending">
      <span>{number}</span>
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
      <small>等待上一步完成</small>
    </div>
  );
}

export function ScriptStudio({ initialDocument, onDocumentChange }: ScriptStudioProps) {
  const [brief, setBrief] = useState<CreativeBrief>(() => initialDocument?.brief ?? initialBrief);
  const [direction, setDirection] = useState<ProjectDirection>(
    () => initialDocument?.direction ?? initialProjectDirection,
  );
  const [thesis, setThesis] = useState<ThesisPlan | null>(() => initialDocument?.thesis ?? null);
  const [beats, setBeats] = useState<NarrativeBeat[] | null>(() => initialDocument?.beats ?? null);
  const [segments, setSegments] = useState<ScriptSegment[] | null>(
    () => initialDocument?.segments ?? null,
  );

  function updateBrief(nextBrief: CreativeBrief) {
    setBrief(nextBrief);
    setThesis(null);
    setBeats(null);
    setSegments(null);
    onDocumentChange?.(null);
  }

  function updateDirection(nextDirection: ProjectDirection) {
    setDirection(nextDirection);
    if (thesis && beats && segments) {
      onDocumentChange?.({ brief, thesis, beats, direction: nextDirection, segments, transitions });
    }
  }

  function generateThesis() {
    if (!brief.topic.trim() || !brief.viewpoint.trim()) return;
    setThesis(createThesisPlan(brief));
    setBeats(null);
    setSegments(null);
    onDocumentChange?.(null);
  }

  function generateNarrative() {
    if (!thesis) return;
    setBeats(createNarrativePlan(brief, thesis));
    setSegments(null);
    onDocumentChange?.(null);
  }

  function generateScript() {
    if (!thesis || !beats) return;
    const nextSegments = createScriptSegments(beats, brief);
    setSegments(nextSegments);
    onDocumentChange?.({ brief, thesis, beats, direction, segments: nextSegments });
  }

  function updateThesis(nextThesis: ThesisPlan) {
    setThesis(nextThesis);
    setBeats(null);
    setSegments(null);
    onDocumentChange?.(null);
  }

  function updateBeats(nextBeats: NarrativeBeat[]) {
    setBeats(nextBeats);
    setSegments(null);
    onDocumentChange?.(null);
  }

  function updateSegments(nextSegments: ScriptSegment[]) {
    setSegments(nextSegments);
    if (thesis && beats) {
      const shotIds = new Set(nextSegments.flatMap((segment) => segment.shots.map((shot) => shot.id)));\n      const nextTransitions = transitions.filter(\n        (transition) => shotIds.has(transition.fromShotId) && shotIds.has(transition.toShotId),\n      );\n      setTransitions(nextTransitions);\n      onDocumentChange?.({ brief, thesis, beats, direction, segments: nextSegments, transitions: nextTransitions });
    }
  }

  function scrollToStage(id: string) {
    document.getElementById(id)?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="script-studio continuous-script-studio">
      <section className="project-production-stage" id="project-stage-brief">
        <BriefEditor brief={brief} onChange={updateBrief} onGenerate={generateThesis} />
      </section>

      <section className="project-production-stage" id="project-stage-thesis">
        {thesis ? (
          <ThesisWorkbench plan={thesis} onChange={updateThesis} onContinue={generateNarrative} />
        ) : (
          <PendingStage
            number="02"
            title="观点"
            description="明确核心命题、论点、证据与反方边界。完成创作简报后，在上方生成观点结构。"
          />
        )}
      </section>

      <section className="project-production-stage" id="project-stage-narrative">
        {beats ? (
          <NarrativeWorkbench
            beats={beats}
            onChange={updateBeats}
            onContinue={generateScript}
            onBack={() => scrollToStage("project-stage-thesis")}
          />
        ) : (
          <PendingStage
            number="03"
            title="叙事设计"
            description="组织 Beat 顺序、叙事递进和情绪曲线。完成观点后生成叙事结构。"
          />
        )}
      </section>

      <section className="project-production-stage" id="project-stage-script">
        {segments ? (
          <ScriptWorkbench
            segments={segments}
            direction={direction}
            onDirectionChange={updateDirection}
            onChange={updateSegments}
            onBack={() => scrollToStage("project-stage-narrative")}
          />
        ) : (
          <PendingStage
            number="04"
            title="镜头 / 脚本"
            description="以 Shot 为完整创作单元，包含 Script、Visual、Audio、Subtitle，并设计镜头之间的 Transition。"
          />
        )}
      </section>
    </div>
  );
}
