import type { SceneDirection } from "../types";
import { DirectionField } from "./DirectionField";

interface SceneMappingEditorProps {
  scenes: SceneDirection[];
  selectedSceneId: string;
  onSelect: (sceneId: string) => void;
  onChange: (patch: Pick<SceneDirection, "visualTreatment" | "audioCue" | "timingNote">) => void;
}

export function SceneMappingEditor({
  scenes,
  selectedSceneId,
  onSelect,
  onChange,
}: SceneMappingEditorProps) {
  const selectedScene = scenes.find((scene) => scene.id === selectedSceneId);

  function updateField(key: "visualTreatment" | "audioCue" | "timingNote", value: string) {
    if (!selectedScene) return;

    onChange({
      visualTreatment: key === "visualTreatment" ? value : selectedScene.visualTreatment,
      audioCue: key === "audioCue" ? value : selectedScene.audioCue,
      timingNote: key === "timingNote" ? value : selectedScene.timingNote,
    });
  }

  return (
    <div className="scene-direction-workspace">
      <section className="direction-card scene-list-card">
        <div className="direction-card-heading">
          <div>
            <span className="direction-kicker">SCRIPT SEGMENTS</span>
            <h3>脚本段落</h3>
          </div>
          <span className="direction-count">{scenes.length} SEGMENTS</span>
        </div>
        {scenes.length ? (
          <div className="direction-scene-list">
            {scenes.map((scene, index) => (
              <button
                type="button"
                key={scene.id}
                className={
                  selectedSceneId === scene.id
                    ? "direction-scene-item selected"
                    : "direction-scene-item"
                }
                onClick={() => onSelect(scene.id)}
              >
                <span className="direction-scene-number">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="direction-scene-copy">
                  <strong>{scene.sourceSegmentTitle}</strong>
                  <small>{scene.durationSeconds} 秒 · {scene.sourceSegmentId}</small>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="direction-helper">
            尚无脚本段落。请先在「脚本与分镜」完成脚本生成。
          </p>
        )}
      </section>

      <section className="direction-card scene-detail-card">
        {selectedScene ? (
          <>
            <div className="direction-card-heading">
              <div>
                <span className="direction-kicker">SCENE DIRECTION</span>
                <h3>{selectedScene.sourceSegmentTitle}</h3>
              </div>
              <span className="direction-count">{selectedScene.durationSeconds} 秒</span>
            </div>
            <div className="direction-source-copy">
              <strong>脚本旁白</strong>
              <p>{selectedScene.narration || "尚未填写旁白。"}</p>
            </div>
            <div className="direction-source-copy">
              <strong>镜头需求</strong>
              <p>{selectedScene.shotRequest || "尚未填写镜头需求。"}</p>
            </div>
            <DirectionField
              id="scene-visual"
              label="画面如何服务这一段叙事"
              value={selectedScene.visualTreatment}
              rows={4}
              onChange={(value) => updateField("visualTreatment", value)}
            />
            <DirectionField
              id="scene-audio"
              label="声音如何配合画面和观点"
              value={selectedScene.audioCue}
              rows={4}
              onChange={(value) => updateField("audioCue", value)}
            />
            <DirectionField
              id="scene-timing"
              label="时长、节奏与剪辑提示"
              value={selectedScene.timingNote}
              onChange={(value) => updateField("timingNote", value)}
            />
          </>
        ) : (
          <p className="direction-helper">
            {scenes.length
              ? "选择一个脚本段落，配置对应的画面和声音。"
              : "生成脚本后，这里会自动出现对应的段落视听方案。"}
          </p>
        )}
      </section>
    </div>
  );
}
