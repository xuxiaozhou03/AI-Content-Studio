import { useEffect, useState } from "react";
import {
  AudioLines,
  Check,
  Clapperboard,
  Headphones,
  History,
  Image,
  ShieldCheck,
  Volume2,
} from "lucide-react";
import { visualAudioRepository } from "./mockVisualAudioRepository";
import type {
  AudioDirection,
  DirectionLayer,
  SceneDirection,
  VisualAudioRepository,
  VisualAudioSnapshot,
  VisualDirection,
} from "./types";

const layers: { id: DirectionLayer; title: string; subtitle: string }[] = [
  { id: "visual", title: "视觉语言", subtitle: "画面气质与镜头规则" },
  { id: "audio", title: "声音设计", subtitle: "旁白、音乐、音效与留白" },
  { id: "scenes", title: "场景映射", subtitle: "把视听意图落实到具体段落" },
];

function ReviewStatus({ approved }: { approved: boolean }) {
  return (
    <span className={approved ? "direction-status approved" : "direction-status draft"}>
      {approved ? <Check size={12} /> : <span className="direction-status-dot" />}
      {approved ? "已审核" : "草稿"}
    </span>
  );
}

function DirectionField({
  id,
  label,
  value,
  rows = 3,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  rows?: number;
  onChange: (value: string) => void;
}) {
  return (
    <label className="direction-field" htmlFor={id}>
      <span>{label}</span>
      <textarea
        id={id}
        value={value}
        rows={rows}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function VisualAudioStudio({
  repository = visualAudioRepository,
}: {
  repository?: VisualAudioRepository;
}) {
  const [snapshot, setSnapshot] = useState<VisualAudioSnapshot | null>(null);
  const [layer, setLayer] = useState<DirectionLayer>("visual");
  const [selectedSceneId, setSelectedSceneId] = useState("direction-scene-01");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void repository.getSnapshot().then(setSnapshot);
  }, [repository]);

  const selectedScene = snapshot?.scenes.find((scene) => scene.id === selectedSceneId);
  const visualApproved = snapshot?.visualStatus === "approved";
  const audioApproved = snapshot?.audioStatus === "approved";
  const scenesApproved = snapshot?.scenesStatus === "approved";
  const layerApproved =
    layer === "visual" ? visualApproved : layer === "audio" ? audioApproved : scenesApproved;
  const approvalBlocked = layer === "scenes" && (!visualApproved || !audioApproved);

  async function updateVisualField<K extends keyof VisualDirection>(
    key: K,
    value: VisualDirection[K],
  ) {
    const patch = { [key]: value } as Partial<VisualDirection>;
    setSnapshot(await repository.updateVisual(patch));
  }

  async function updateAudioField<K extends keyof AudioDirection>(
    key: K,
    value: AudioDirection[K],
  ) {
    const patch = { [key]: value } as Partial<AudioDirection>;
    setSnapshot(await repository.updateAudio(patch));
  }

  async function updateSceneField<K extends "visualTreatment" | "audioCue" | "timingNote">(
    key: K,
    value: SceneDirection[K],
  ) {
    if (!selectedScene) return;
    const patch = {
      visualTreatment: selectedScene.visualTreatment,
      audioCue: selectedScene.audioCue,
      timingNote: selectedScene.timingNote,
      [key]: value,
    };
    setSnapshot(await repository.updateScene(selectedScene.id, patch));
  }

  async function approveCurrentLayer() {
    setBusy(true);
    setError("");
    try {
      setSnapshot(await repository.approveLayer(layer));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "视听方向审核失败。");
    } finally {
      setBusy(false);
    }
  }

  if (!snapshot) {
    return <div className="direction-loading">正在载入视听方案…</div>;
  }

  const layerTitle = layers.find((item) => item.id === layer)?.title ?? "视听方案";
  const layerDescription = layers.find((item) => item.id === layer)?.subtitle ?? "";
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
        <span className="direction-sample-label">交互样例 · Mock 数据</span>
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
              <ReviewStatus approved={approved} />
            </button>
          );
        })}
      </nav>

      <section className="direction-workspace">
        <div className="direction-workspace-heading">
          <div>
            <span className="direction-kicker">CURRENT LAYER</span>
            <h2>{layerTitle}</h2>
            <p>{layerDescription}</p>
          </div>
          <span className="direction-version">工作版本 v{snapshot.version}</span>
        </div>

        {layer === "visual" && (
          <div className="direction-form-grid">
            <section className="direction-card">
              <div className="direction-card-heading">
                <div>
                  <span className="direction-kicker">VISUAL IDENTITY</span>
                  <h3>整体画面气质</h3>
                </div>
                <Image size={17} />
              </div>
              <DirectionField
                id="visual-mood"
                label="画面气质"
                value={snapshot.visual.mood}
                rows={3}
                onChange={(value) => void updateVisualField("mood", value)}
              />
              <DirectionField
                id="visual-palette"
                label="色彩与质感"
                value={snapshot.visual.palette}
                onChange={(value) => void updateVisualField("palette", value)}
              />
              <DirectionField
                id="visual-lighting"
                label="光线原则"
                value={snapshot.visual.lighting}
                onChange={(value) => void updateVisualField("lighting", value)}
              />
            </section>
            <section className="direction-card">
              <div className="direction-card-heading">
                <div>
                  <span className="direction-kicker">SHOT LANGUAGE</span>
                  <h3>镜头语言规则</h3>
                </div>
                <Clapperboard size={17} />
              </div>
              <DirectionField
                id="visual-composition"
                label="景别与构图"
                value={snapshot.visual.composition}
                onChange={(value) => void updateVisualField("composition", value)}
              />
              <DirectionField
                id="visual-movement"
                label="运镜原则"
                value={snapshot.visual.cameraMovement}
                onChange={(value) => void updateVisualField("cameraMovement", value)}
              />
              <DirectionField
                id="visual-rhythm"
                label="镜头节奏"
                value={snapshot.visual.shotRhythm}
                onChange={(value) => void updateVisualField("shotRhythm", value)}
              />
              <DirectionField
                id="visual-rules"
                label="必须遵守的画面边界"
                value={snapshot.visual.visualRules}
                onChange={(value) => void updateVisualField("visualRules", value)}
              />
            </section>
          </div>
        )}

        {layer === "audio" && (
          <div className="direction-form-grid">
            <section className="direction-card">
              <div className="direction-card-heading">
                <div>
                  <span className="direction-kicker">VOICE & MUSIC</span>
                  <h3>旁白与音乐</h3>
                </div>
                <Headphones size={17} />
              </div>
              <DirectionField
                id="audio-narration"
                label="旁白表达方式"
                value={snapshot.audio.narrationTone}
                rows={3}
                onChange={(value) => void updateAudioField("narrationTone", value)}
              />
              <DirectionField
                id="audio-music"
                label="音乐承担的叙事任务"
                value={snapshot.audio.musicIntent}
                onChange={(value) => void updateAudioField("musicIntent", value)}
              />
              <DirectionField
                id="audio-energy"
                label="音乐能量变化"
                value={snapshot.audio.musicEnergy}
                onChange={(value) => void updateAudioField("musicEnergy", value)}
              />
            </section>
            <section className="direction-card">
              <div className="direction-card-heading">
                <div>
                  <span className="direction-kicker">SOUND DESIGN</span>
                  <h3>音效与混音</h3>
                </div>
                <Volume2 size={17} />
              </div>
              <DirectionField
                id="audio-effects"
                label="环境声与音效"
                value={snapshot.audio.soundEffects}
                onChange={(value) => void updateAudioField("soundEffects", value)}
              />
              <DirectionField
                id="audio-silence"
                label="停顿与静默策略"
                value={snapshot.audio.silenceStrategy}
                onChange={(value) => void updateAudioField("silenceStrategy", value)}
              />
              <DirectionField
                id="audio-mix"
                label="混音与响度原则"
                value={snapshot.audio.mixPolicy}
                onChange={(value) => void updateAudioField("mixPolicy", value)}
              />
            </section>
          </div>
        )}

        {layer === "scenes" && (
          <div className="scene-direction-workspace">
            <section className="direction-card scene-list-card">
              <div className="direction-card-heading">
                <div>
                  <span className="direction-kicker">SCENE MAP</span>
                  <h3>段落视听映射</h3>
                </div>
                <span className="direction-count">{snapshot.scenes.length} SCENES</span>
              </div>
              <div className="direction-scene-list">
                {snapshot.scenes.map((scene, index) => (
                  <button
                    type="button"
                    key={scene.id}
                    className={
                      selectedSceneId === scene.id
                        ? "direction-scene-item selected"
                        : "direction-scene-item"
                    }
                    onClick={() => setSelectedSceneId(scene.id)}
                  >
                    <span className="direction-scene-number">0{index + 1}</span>
                    <span className="direction-scene-copy">
                      <strong>{scene.sourceSegmentTitle}</strong>
                      <small>{scene.sourceSegmentId}</small>
                    </span>
                  </button>
                ))}
              </div>
            </section>
            <section className="direction-card scene-detail-card">
              {selectedScene ? (
                <>
                  <div className="direction-card-heading">
                    <div>
                      <span className="direction-kicker">SCENE DIRECTION</span>
                      <h3>{selectedScene.sourceSegmentTitle}</h3>
                    </div>
                    <span className="direction-count">{selectedScene.sourceSegmentId}</span>
                  </div>
                  <DirectionField
                    id="scene-visual"
                    label="画面如何服务这一段叙事"
                    value={selectedScene.visualTreatment}
                    rows={4}
                    onChange={(value) => void updateSceneField("visualTreatment", value)}
                  />
                  <DirectionField
                    id="scene-audio"
                    label="声音如何配合画面和观点"
                    value={selectedScene.audioCue}
                    rows={4}
                    onChange={(value) => void updateSceneField("audioCue", value)}
                  />
                  <DirectionField
                    id="scene-timing"
                    label="时长、节奏与剪辑提示"
                    value={selectedScene.timingNote}
                    onChange={(value) => void updateSceneField("timingNote", value)}
                  />
                </>
              ) : (
                <p className="direction-helper">选择一个脚本段落，配置对应的画面和声音。</p>
              )}
            </section>
          </div>
        )}

        {layer === "scenes" && approvalBlocked && (
          <p className="direction-prerequisite">
            <ShieldCheck size={15} />
            场景映射依赖已审核的视觉方向和声音方向，请先完成前两层审核。
          </p>
        )}

        <div className="direction-review-footer">
          <div>
            <span className="direction-kicker">CREATOR REVIEW</span>
            <strong>{layerApproved ? "本层已审核通过" : "等待创作者审核"}</strong>
            <small>
              {approvalBlocked
                ? "先确认整体画面和声音原则，再审核场景级映射。"
                : "确认后记录新版本；后续修改会使当前层重新进入草稿。"}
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

      <section className="direction-history-panel">
        <div className="direction-history-heading">
          <History size={16} />
          <strong>审核与版本记录</strong>
        </div>
        {snapshot.history.map((entry) => (
          <div className="direction-history-item" key={entry.version}>
            <span>v{entry.version}</span>
            <div>
              <strong>{entry.label}</strong>
              <small>{entry.detail}</small>
            </div>
          </div>
        ))}
        <p className="direction-mock-note">
          当前为 Mock 原型：未加载真实素材、音乐文件或音频分析结果；此处定义的是可审核的视听决策，不是自动生成成片。
        </p>
      </section>
    </div>
  );
}
