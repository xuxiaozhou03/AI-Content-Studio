import type { NarrativeBeat } from "../model";

interface NarrativeWorkbenchProps {
  beats: NarrativeBeat[];
  onChange: (beats: NarrativeBeat[]) => void;
  onContinue: () => void;
  onBack: () => void;
}

export function NarrativeWorkbench({ beats, onContinue, onBack }: NarrativeWorkbenchProps) {
  const totalSeconds = beats.reduce((total, beat) => total + beat.durationSeconds, 0);

  return (
    <section className="script-panel ai-native-stage narrative-stage">
      <div className="script-panel-heading">
        <div>
          <span className="script-eyebrow">03 / STORY ARCHITECTURE</span>
          <h2>让观点形成一条有推进感的叙事线</h2>
          <p>按叙事顺序横向浏览每个 Beat，理解它在整支视频中的作用。</p>
        </div>
        <span className="script-step-index">03</span>
      </div>
      <div className="narrative-overview">
        <div>
          <span>叙事段落</span>
          <strong>{beats.length}</strong>
        </div>
        <div>
          <span>预计总时长</span>
          <strong>{Math.round(totalSeconds)} 秒</strong>
        </div>
        <p>Hook → 建立背景 → 核心转折 → 收束回应</p>
      </div>
      <div className="beat-board">
        {beats.map((beat, index) => (
          <article className="beat-board-card" key={beat.id}>
            <div className="beat-board-topline">
              <span>BEAT 0{index + 1}</span>
              <small>{beat.durationSeconds} 秒</small>
            </div>
            <h3>{beat.title}</h3>
            <div className="beat-board-purpose">
              <span>叙事目的</span>
              <p>{beat.purpose}</p>
            </div>
            <div className="beat-board-meta">
              <div>
                <span>情绪变化</span>
                <strong>{beat.emotion}</strong>
              </div>
              <div>
                <span>镜头方向</span>
                <p>{beat.shotRequest}</p>
              </div>
            </div>
          </article>
        ))}
      </div>
      <div className="stage-ai-hint">
        <span className="stage-ai-hint-mark">✳</span>
        <div>
          <strong>叙事节奏不对，可以直接讨论</strong>
          <p>例如让开场更有冲突、调整转折位置，或把某个 Beat 拆成两个段落。</p>
        </div>
        <span className="stage-ai-hint-shortcut">底部 AI 对话框 ↗</span>
      </div>
      <div className="script-panel-footer">
        <button className="script-secondary-action" type="button" onClick={onBack}>返回观点结构</button>
        <button className="script-primary-action" type="button" onClick={onContinue}>查看镜头 / 脚本草案 <span>→</span></button>
      </div>
    </section>
  );
}
