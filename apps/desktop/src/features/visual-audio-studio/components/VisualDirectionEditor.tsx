import { Clapperboard, Image } from "lucide-react";
import type { VisualDirection } from "../types";
import { DirectionField } from "./DirectionField";

interface VisualDirectionEditorProps {
  value: VisualDirection;
  onChange: (value: VisualDirection) => void;
}

export function VisualDirectionEditor({ value, onChange }: VisualDirectionEditorProps) {
  return (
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
          value={value.mood}
          onChange={(next) => onChange({ ...value, mood: next })}
        />
        <DirectionField
          id="visual-palette"
          label="色彩与质感"
          value={value.palette}
          onChange={(next) => onChange({ ...value, palette: next })}
        />
        <DirectionField
          id="visual-lighting"
          label="光线原则"
          value={value.lighting}
          onChange={(next) => onChange({ ...value, lighting: next })}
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
          value={value.composition}
          onChange={(next) => onChange({ ...value, composition: next })}
        />
        <DirectionField
          id="visual-movement"
          label="运镜原则"
          value={value.cameraMovement}
          onChange={(next) => onChange({ ...value, cameraMovement: next })}
        />
        <DirectionField
          id="visual-rhythm"
          label="镜头节奏"
          value={value.shotRhythm}
          onChange={(next) => onChange({ ...value, shotRhythm: next })}
        />
        <DirectionField
          id="visual-rules"
          label="必须遵守的画面边界"
          value={value.visualRules}
          onChange={(next) => onChange({ ...value, visualRules: next })}
        />
      </section>
    </div>
  );
}
