import { Headphones, Volume2 } from "lucide-react";
import type { AudioDirection } from "../types";
import { DirectionField } from "./DirectionField";

interface AudioDirectionEditorProps {
  value: AudioDirection;
  onChange: (value: AudioDirection) => void;
}

export function AudioDirectionEditor({ value, onChange }: AudioDirectionEditorProps) {
  return (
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
          value={value.narrationTone}
          onChange={(next) => onChange({ ...value, narrationTone: next })}
        />
        <DirectionField
          id="audio-music"
          label="音乐承担的叙事任务"
          value={value.musicIntent}
          onChange={(next) => onChange({ ...value, musicIntent: next })}
        />
        <DirectionField
          id="audio-energy"
          label="音乐能量变化"
          value={value.musicEnergy}
          onChange={(next) => onChange({ ...value, musicEnergy: next })}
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
          value={value.soundEffects}
          onChange={(next) => onChange({ ...value, soundEffects: next })}
        />
        <DirectionField
          id="audio-silence"
          label="停顿与静默策略"
          value={value.silenceStrategy}
          onChange={(next) => onChange({ ...value, silenceStrategy: next })}
        />
        <DirectionField
          id="audio-mix"
          label="混音与响度原则"
          value={value.mixPolicy}
          onChange={(next) => onChange({ ...value, mixPolicy: next })}
        />
      </section>
    </div>
  );
}
