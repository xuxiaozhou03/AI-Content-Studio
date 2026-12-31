import { Plus } from "lucide-react";
import type {
  AudioTransitionType,
  ProjectDirection,
  ScriptSegment,
  ScriptShot,
  ShotTransition,
  VisualTransitionType,
} from "../model";

interface ScriptWorkbenchProps {
  segments: ScriptSegment[];
  direction: ProjectDirection;
  transitions: ShotTransition[];
  onDirectionChange: (direction: ProjectDirection) => void;
  onChange: (segments: ScriptSegment[]) => void;
  onTransitionsChange: (transitions: ShotTransition[]) => void;
  onBack: () => void;
}

const visualTransitionLabels: Record<VisualTransitionType, string> = {
  cut: "直接切",
  dissolve: "叠化",
  fade: "淡入 / 淡出",
  "match-cut": "匹配剪辑",
};

const audioTransitionLabels: Record<AudioTransitionType, string> = {
  continuous: "声音延续",
  crossfade: "交叉淡化",
  "hard-cut": "直接切换",
  silence: "静音留白",
};

function ShotField({ label, value, empty }: { label: string; value: string; empty?: string }) {
  return (
    <div className="shot-output-field">
      <span>{label}</span>
      <p>{value || empty || "等待创作讨论补充"}</p>
    </div>
  );
}

export function ScriptWorkbench({ segments, direction, transitions, onBack }: ScriptWorkbenchProps) {
  const flatShots = segments.flatMap((segment) =>
    segment.shots.map((shot) => ({ ...shot, segmentId: segment.id })),
  );
  const totalSeconds = segments.reduce((total, segment) => total + segment.durationSeconds, 0);

  return (
    <section className="script-panel ai-native-stage shot-stage">
      <div className="script-panel-heading">
        <div>
          <span className="script-eyebrow">04 / SHOT-BASED PRODUCTION</span>
          <h2>每个镜头，都是一个完整的创作单元</h2>
          <p>Script、Visual、Audio、Subtitle 一起呈现；镜头画面由 Agent 根据素材理解与剪辑决策生成。</p>
        </div>
        <span className="script-step-index">04</span>
      </div>

      <section className="script-project-direction">
        <div className="script-project-direction-heading">
          <div>
            <span className="script-eyebrow">PROJECT-WIDE DIRECTION</span>
            <h3>全片创作基调</h3>
            <p>这是贯穿所有镜头的统一约束，不需要在每个 Shot 重复设置。</p>
          </div>
        </div>
        <div className="project-direction-readonly">
          <div><span>视觉风格</span><p>{direction.visualStyle}</p></div>
          <div><span>叙事结构</span><p>{direction.narrativeStructure}</p></div>
          <div><span>声音基调</span><p>{direction.soundStyle}</p></div>
          <div><span>制作规范</span><p>{direction.productionRules}</p></div>
        </div>
      </section>

      <div className="script-output-summary">
        <div><span>叙事段落</span><strong>{segments.length}</strong></div>
        <div><span>Shot 数量</span><strong>{flatShots.length}</strong></div>
        <div><span>预计时长</span><strong>{Math.round(totalSeconds)} 秒</strong></div>
      </div>

      <div className="script-segment-list">
        {segments.map((segment) => (
          <article className="script-segment ai-native-segment" key={segment.id}>
            <div className="script-segment-heading">
              <span>{segment.title}</span>
              <strong>{segment.shots.length} 个 Shot</strong>
              <small>{segment.durationSeconds} 秒</small>
            </div>
            <div className="segment-shot-list">
              {segment.shots.map((shot) => {
                const shotIndex = flatShots.findIndex((item) => item.id === shot.id);
                const nextShot = flatShots[shotIndex + 1];
                const transition = nextShot
                  ? transitions.find((item) => item.fromShotId === shot.id && item.toShotId === nextShot.id)
                  : undefined;

                return (
                  <div className="ai-native-shot-wrap" key={shot.id}>
                    <article className="segment-shot-card ai-native-shot-card">
                      <div className="segment-shot-heading">
                        <div><span>SHOT {String(shotIndex + 1).padStart(2, "0")}</span><strong>{shot.title}</strong></div>
                        <span className="shot-status-pill">创作草案</span>
                      </div>
                      <div className="shot-output-layout">
                        <div className="shot-output-primary">
                          <ShotField label="SCRIPT · 脚本 / 旁白 / 台词" value={shot.script} />
                          <ShotField label="VISUAL · 实际镜头画面" value={shot.visual} />
                        </div>
                        <div className="shot-output-secondary">
                          <ShotField label="AUDIO · 配音 / 音乐 / 环境音 / 音效" value={shot.audio} empty="可留空；静音也是合法选择。" />
                          <ShotField label="SUBTITLE · 字幕 / 屏幕文字" value={shot.subtitle} empty="可留空；字幕可以独立于旁白出现。" />
                        </div>
                      </div>
                      <div className="segment-shot-asset-status">
                        <span>画面生产</span>
                        <strong>等待素材理解与镜头生成能力接入</strong>
                        <small>素材来源、时间范围和处理参数由生产引擎内部记录。</small>
                      </div>
                    </article>
                    {nextShot && (
                      <section className="shot-transition-card ai-native-transition" aria-label="镜头过渡">
                        <div className="shot-transition-heading">
                          <strong>TRANSITION</strong>
                          <span>{shot.title} → {nextShot.title}</span>
                        </div>
                        <div className="transition-summary">
                          <span>画面：{visualTransitionLabels[transition?.visualType ?? "cut"]}</span>
                          <span>声音：{audioTransitionLabels[transition?.audioType ?? "continuous"]}</span>
                          <span>时长：{transition?.durationSeconds ?? 0} 秒</span>
                          <p>{transition?.note || "由前后镜头的叙事关系决定衔接方式。"}</p>
                        </div>
                      </section>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="shot-agent-prompt">
              <Plus size={14} />
              <span>需要增加镜头或拆分表达？在底部对话框告诉 Agent。</span>
            </div>
          </article>
        ))}
      </div>
      <div className="stage-ai-hint">
        <span className="stage-ai-hint-mark">✳</span>
        <div><strong>镜头不需要手动填表</strong><p>选中某个 Shot 后，可以让 Agent 改写旁白、寻找匹配画面、调整声音或重新组织字幕。</p></div>
        <span className="stage-ai-hint-shortcut">选中 Shot + 对话 ↗</span>
      </div>
      <div className="script-panel-footer">
        <button className="script-secondary-action" type="button" onClick={onBack}>返回叙事设计</button>
        <p>当前展示的是本地示例草案；真实 Agent、素材匹配与 FFmpeg 合成尚未接入。</p>
      </div>
    </section>
  );
}
