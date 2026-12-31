import { useState } from "react";
import { ArrowLeft, FileText, ShieldCheck, Sparkles } from "lucide-react";
import type {
  CreativeBrief,
  NarrativeBeat,
  ProjectDirection,
  ScriptDocument,
  ScriptSegment,
  ScriptStage,
  ThesisPlan,
} from "./model";
import {
  createNarrativePlan,
  createScriptSegments,
  createThesisPlan,
  initialBrief,
  initialProjectDirection,
} from "./model";
import { BriefEditor } from "./components/BriefEditor";
import { NarrativeWorkbench } from "./components/NarrativeWorkbench";
import { ScriptWorkbench } from "./components/ScriptWorkbench";
import { StageNavigation } from "./components/StageNavigation";
import { ThesisWorkbench } from "./components/ThesisWorkbench";

interface ScriptStudioProps {
  onBack?: () => void;
  initialDocument?: ScriptDocument | null;
  onDocumentChange?: (document: ScriptDocument | null) => void;
}

export function ScriptStudio({ onBack, initialDocument, onDocumentChange }: ScriptStudioProps) {
  const [brief, setBrief] = useState<CreativeBrief>(() => initialDocument?.brief ?? initialBrief);
  const [direction, setDirection] = useState<ProjectDirection>(
    () => initialDocument?.direction ?? initialProjectDirection,
  );
  const [stage, setStage] = useState<ScriptStage>(() => (initialDocument ? "script" : "brief"));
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
    setStage("brief");
  }

  function updateDirection(nextDirection: ProjectDirection) {
    setDirection(nextDirection);
    if (segments) {
      if (thesis && beats) {
        onDocumentChange?.({ brief, thesis, beats, direction: nextDirection, segments });
      }
    }
  }

  function generateThesis() {
    if (!brief.topic.trim() || !brief.viewpoint.trim()) return;
    setThesis(createThesisPlan(brief));
    setBeats(null);
    setSegments(null);
    onDocumentChange?.(null);
    setStage("thesis");
  }

  function generateNarrative() {
    if (!thesis) return;
    setBeats(createNarrativePlan(brief, thesis));
    setSegments(null);
    onDocumentChange?.(null);
    setStage("narrative");
  }

  function generateScript() {
    if (!thesis || !beats) return;
    const nextSegments = createScriptSegments(beats, brief);
    setSegments(nextSegments);
    onDocumentChange?.({ brief, thesis, beats, direction, segments: nextSegments });
    setStage("script");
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
      onDocumentChange?.({ brief, thesis, beats, direction, segments: nextSegments });
    }
  }

  function selectStage(nextStage: ScriptStage) {
    if (nextStage === "brief" || (nextStage === "thesis" && thesis)) {
      setStage(nextStage);
      return;
    }
    if (nextStage === "narrative" && beats) {
      setStage(nextStage);
      return;
    }
    if (nextStage === "script" && segments) {
      setStage(nextStage);
    }
  }

  return (
    <section className="script-studio">
      <div className="script-studio-heading">
        <div>
          {onBack && (
            <button className="back-link" type="button" onClick={onBack}>
              <ArrowLeft size={15} /> 返回工作台
            </button>
          )}
          <div className="script-eyebrow">
            <span className="script-eyebrow-line" /> SCRIPT & STORYBOARD STUDIO
          </div>
          <h1>脚本与分镜</h1>
          <p>
            先明确创作意图，再形成观点和叙事；最后按段落拆解脚本，并为每个镜头设计画面、声音和素材需求。
          </p>
        </div>
        <div className="script-prototype-mark">
          <Sparkles size={15} />
          <span>交互原型 · Mock</span>
        </div>
      </div>

      <div className="script-intent-card">
        <FileText size={18} />
        <div>
          <strong>{brief.title.trim() || "未命名创作项目"}</strong>
          <span>
            {brief.topic.trim() || "尚未填写主题"} · {brief.audience.trim() || "未设定受众"} ·{" "}
            {brief.platform} · {brief.durationSeconds} 秒
          </span>
        </div>
        <span className="script-intent-state">{segments ? "脚本草稿已生成" : "创作中"}</span>
      </div>

      <StageNavigation
        currentStage={stage}
        hasThesis={Boolean(thesis)}
        hasNarrative={Boolean(beats)}
        hasScript={Boolean(segments)}
        onSelect={selectStage}
      />

      {stage === "brief" && (
        <BriefEditor brief={brief} onChange={updateBrief} onGenerate={generateThesis} />
      )}
      {stage === "thesis" && thesis && (
        <ThesisWorkbench plan={thesis} onChange={updateThesis} onContinue={generateNarrative} />
      )}
      {stage === "narrative" && beats && (
        <NarrativeWorkbench
          beats={beats}
          onChange={updateBeats}
          onContinue={generateScript}
          onBack={() => setStage("thesis")}
        />
      )}
      {stage === "script" && segments && (
        <ScriptWorkbench
          segments={segments}
          direction={direction}
          onDirectionChange={updateDirection}
          onChange={updateSegments}
          onBack={() => setStage("narrative")}
        />
      )}

      <div className="script-studio-disclaimer">
        <ShieldCheck size={14} />
        当前为本地交互原型：生成内容为确定性 Mock
        模板，不调用模型、不核验事实、不检索素材，也不会持久化。
      </div>
    </section>
  );
}
