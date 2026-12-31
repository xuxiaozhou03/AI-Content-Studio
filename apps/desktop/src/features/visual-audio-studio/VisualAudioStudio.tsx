import { useEffect, useState } from "react";
import { AudioLines, Clapperboard, ShieldCheck } from "lucide-react";
import type { ScriptDocument } from "../script-studio/model";
import { createMockVisualAudioRepository } from "./mockVisualAudioRepository";
import type {
  AudioDirection,
  DirectionLayer,
  SceneDirection,
  VisualAudioRepository,
  VisualAudioSnapshot,
  VisualDirection,
} from "./types";
import { AudioDirectionEditor } from "./components/AudioDirectionEditor";
import { DirectionHistory } from "./components/DirectionHistory";
import { ReviewStatus } from "./components/ReviewStatus";
import { SceneMappingEditor } from "./components/SceneMappingEditor";
import { VisualDirectionEditor } from "./components/VisualDirectionEditor";

const layers: { id: DirectionLayer; title: string; subtitle: string }[] = [
  { id: "visual", title: "视觉语言", subtitle: "画面气质与镜头规则" },
  { id: "audio", title: "声音设计", subtitle: "旁白、音乐、音效与留白" },
  { id: "scenes", title: "场景映射", subtitle: "将视听意图落实到脚本段落" },
];

interface VisualAudioStudioProps {
  scriptDocument: ScriptDocument | null;
  repository?: VisualAudioRepository;
}

export function VisualAudioStudio({ scriptDocument, repository }: VisualAudioStudioProps) {
  const [defaultRepository] = useState(() => createMockVisualAudioRepository(scriptDocument));
  const activeRepository = repository ?? defaultRepository;
  const [snapshot, setSnapshot] = useState<VisualAudioSnapshot | null>(null);
  const [layer, setLayer] = useState<DirectionLayer>("visual");
  const [selectedSceneId, setSelectedSceneId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadSnapshot() {
      try {
        const next = await activeRepository.setScriptDocument(scriptDocument);
        if (active) {
          setSnapshot(next);
          setSelectedSceneId(next.scenes[0]?.id ?? "");
          setError("");
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : "视听方案载入失败。");
        }
      }
    }

    void loadSnapshot();
    return () => {
      active = false;
    };
  }, [activeRepository, scriptDocument]);

  const selectedScene = snapshot?.scenes.find((scene) => scene.id === selectedSceneId);
  const visualApproved = snapshot?.visualStatus === "approved";
  const audioApproved = snapshot?.audioStatus === "approved";
  const scenesApproved = snapshot?.scenesStatus === "approved";
  const layerApproved =
    layer === "visual" ? visualApproved : layer === "audio" ? audioApproved : scenesApproved;
  const approvalBlocked =
    layer === "scenes" && (!visualApproved || !audioApproved || !snapshot?.scenes.length);

  async function updateVisual(value: VisualDirection) {
    setSnapshot(await activeRepository.updateVisual(value));
  }

  async function updateAudio(value: AudioDirection) {
    setSnapshot(await activeRepository.updateAudio(value));
  }

  async function updateScene(
    patch: Pick<SceneDirection, "visualTreatment" | "audioCue" | "timingNote">,
  ) {
    if (!selectedScene) return;
    setSnapshot(await activeRepository.updateScene(selectedScene.id, patch));
  }

  async function approveCurrentLayer() {
    setBusy(true);
    setError("");
    try {
      setSnapshot(await activeRepository.approveLayer(layer));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "视听方向审核失败。");
    } finally {
      setBusy(false);
    }
  }

  if (!snapshot) {
    return (
      <div className="direction-loading" role="status">
        {error || "正在载入视听方案…"}
      </div>
    );
  }

  const currentLayer = layers.find((item) => item.id === layer);
  const approvalLabel =
    layer === "visual"
      ? "确认视觉方向"
      : layer === "audio"
        ? "确认声音方向"
        : "确认场景视听映射";

  return (
    <div className="visual-audio-studio">
      <header className="direction-header">
        <div>
          <div className="direction-eyebrow">
            <AudioLines size={14} /> VISUAL & AUDIO DIRECTION
          </div>
          <h1>视听方案</h1>
          <p>让画面和声音共同服务于观点，而不是把风格标签堆在一起。</p>
        </div>
        <span className="direction-sample-label">交互原型 · Mock</span>
      </header>

      <section className="direction-principle">
        <Clapperboard size={17} />
        <div>
          <strong>从叙事任务反推视听选择</strong>
          <p>
            每个镜头处理和声音提示都要说明它帮助观众理解什么、建立什么情绪，以及需要核验什么。
          </p>
        </div>
      </section>

      <nav className="direction-layer-nav" aria-label="视听方案层级">
        {layers.map((item, index) => {
          const approved =
            item.id === "visual"
              ? visualApproved
              : item.id === "audio"
                ? audioApproved
                : scenesApproved;
          return (
            <button
              type="button"
              key={item.id}
              className={layer === item.id ? "direction-layer active" : "direction-layer"}
              onClick={() => {
                setLayer(item.id);
                setError("");
              }}
            >
              <span className="direction-layer-number">0{index + 1}</span>
              <span className="direction-layer-copy">
                <strong>{item.title}</strong>
                <small>{item.subtitle}</small>
              </span>
              <ReviewStatus approved={Boolean(approved)} />
            </button>
          );
        })}
      </nav>

      <section className="direction-workspace">
        <div className="direction-workspace-heading">
          <div>
            <span className="direction-kicker">CURRENT LAYER</span>
            <h2>{currentLayer?.title ?? "视听方案"}</h2>
            <p>{currentLayer?.subtitle ?? ""}</p>
          </div>
          <div className="direction-workspace-meta">
            <span className="direction-version">工作版本 v{snapshot.version}</span>
            <span className="direction-script-source">
              {snapshot.scriptTitle ? "脚本：" + snapshot.scriptTitle : "尚未关联脚本"}
            </span>
          </div>
        </div>

        {layer === "visual" && (
          <VisualDirectionEditor value={snapshot.visual} onChange={updateVisual} />
        )}
        {layer === "audio" && (
          <AudioDirectionEditor value={snapshot.audio} onChange={updateAudio} />
        )}
        {layer === "scenes" && (
          <SceneMappingEditor
            scenes={snapshot.scenes}
            selectedSceneId={selectedSceneId}
            onSelect={setSelectedSceneId}
            onChange={updateScene}
          />
        )}

        {layer === "scenes" && approvalBlocked && (
          <p className="direction-prerequisite">
            <ShieldCheck size={15} />
            {!snapshot.scenes.length
              ? "先在「脚本与分镜」完成脚本，系统才会按真实段落建立映射。"
              : "场景映射依赖已审核的视觉方向和声音方向，请先完成前两层审核。"}
          </p>
        )}

        <div className="direction-review-footer">
          <div>
            <span className="direction-kicker">CREATOR REVIEW</span>
            <strong>{layerApproved ? "本层已审核通过" : "等待创作者审核"}</strong>
            <small>
              {approvalBlocked
                ? "完成依赖条件后才能审核当前层。"
                : "确认后记录新版本；上游脚本变化会使场景审核重新进入草稿。"}
            </small>
          </div>
          <button
            type="button"
            className="direction-approve-button"
            disabled={busy || Boolean(approvalBlocked) || Boolean(layerApproved)}
            onClick={() => void approveCurrentLayer()}
          >
            <ShieldCheck size={15} /> {approvalLabel}
          </button>
        </div>
        {error && <p className="direction-error" role="alert">{error}</p>}
      </section>

      <DirectionHistory history={snapshot.history} />
      <p className="direction-mock-note">
        当前为 Mock 原型：方向字段和审核状态仅保存在本次应用会话内；未接入真实素材、音乐文件、
        音频分析或媒体时间线，也不会执行媒体处理。
      </p>
    </div>
  );
}
