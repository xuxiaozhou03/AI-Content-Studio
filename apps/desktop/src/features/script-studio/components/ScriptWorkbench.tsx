import { getShotCompositionIssues } from "../shot-composition";
import type {
  AudioTransitionType,
  ProjectDirection,
  ScriptSegment,
  ShotTransition,
  VisualTransitionType,
} from "../model";

interface ScriptWorkbenchProps {
  segments: ScriptSegment[];
  direction: ProjectDirection;
  transitions: ShotTransition[];
  onBack: () => void;
  onSelect: (label: string, text: string, targetId?: string) => void;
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

function ReviewField({ label, value }: { label: string; value: string }) {
  return (
    <div className="script-field script-review-field">
      <span>{label}</span>
      <p>{value || "尚未提供 · 可在底部对话中补充"}</p>
    </div>
  );
}

export function ScriptWorkbench({
  segments,
  direction,
  transitions,
  onBack,
  onSelect,
}: ScriptWorkbenchProps) {
  const flatShots = segments.flatMap((segment) =>
    segment.shots.map((shot) => ({ ...shot, segmentId: segment.id })),
  );
  const totalSeconds = segments.reduce((total, segment) => total + segment.durationSeconds, 0);

  function discussDirection() {
    onSelect(
      "全片创作约束",
      [
        `视觉风格：${direction.visualStyle}`,
        `叙事结构：${direction.narrativeStructure}`,
        `声音风格：${direction.soundStyle}`,
        `制作规范：${direction.productionRules}`,
      ].join("\n"),
    );
  }

  return (
    <section className="script-panel">
      <div className="script-panel-heading">
        <div>
          <span className="script-eyebrow">STAGE 04 / SHOT-BASED SCRIPT</span>
          <h2>以镜头为单位完成视频表达</h2>
          <p>每个 Shot 都是完整创作单元；素材检索和媒体处理由 Agent 在生产过程中完成。</p>
        </div>
        <span className="script-step-index">04</span>
      </div>

      <section className="script-project-direction">
        <div className="script-project-direction-heading">
          <div>
            <span className="script-eyebrow">PROJECT-WIDE DIRECTION</span>
            <h3>全片统一创作约束</h3>
            <p>全局约束由 Agent 整理并作用于每个 Shot。需要调整时，在底部对话中讨论。</p>
          </div>
          <button className="ai-discuss-selection" type="button" onClick={discussDirection}>
            与 Agent 讨论全局约束
          </button>
        </div>
        <div className="segment-shot-grid project-direction-grid">
          <ReviewField label="全局视觉风格" value={direction.visualStyle} />
          <ReviewField label="全局叙事结构" value={direction.narrativeStructure} />
          <ReviewField label="整体声音风格" value={direction.soundStyle} />
          <ReviewField label="全局制作规范" value={direction.productionRules} />
        </div>
      </section>

      <div className="script-output-summary">
        <div>
          <span>Beat / 叙事段落</span>
          <strong>{segments.length}</strong>
        </div>
        <div>
          <span>Shot 数量</span>
          <strong>{flatShots.length}</strong>
        </div>
        <div>
          <span>预估时长</span>
          <strong>{Math.round(totalSeconds)} 秒</strong>
        </div>
      </div>

      <div className="script-segment-list">
        {segments.map((segment) => (
          <article className="script-segment" key={segment.id}>
            <div className="script-segment-heading">
              <span>{segment.title}</span>
              <strong>{segment.shots.length} 个 Shot</strong>
              <small>{segment.durationSeconds} 秒</small>
            </div>

            <div className="segment-shot-list">
              {segment.shots.map((shot) => {
                const shotIndex = flatShots.findIndex((item) => item.id === shot.id);
                const compositionIssues = shot.composition
                  ? getShotCompositionIssues(shot.composition)
                  : [];
                const nextShot = flatShots[shotIndex + 1];
                const transition = nextShot
                  ? transitions.find(
                      (item) => item.fromShotId === shot.id && item.toShotId === nextShot.id,
                    )
                  : undefined;

                return (
                  <div key={shot.id}>
                    <article className="segment-shot-card">
                      <div className="segment-shot-heading">
                        <div>
                          <span>SHOT {String(shotIndex + 1).padStart(2, "0")}</span>
                          <strong>{shot.title}</strong>
                        </div>
                        <button
                          className="ai-discuss-selection"
                          type="button"
                          onClick={() =>
                            onSelect(
                              `${shot.title} · ${segment.title}`,
                              [
                                `Script：${shot.script}`,
                                `Visual：${shot.visual}`,
                                `Audio：${shot.audio || "留空 · 静音"}`,
                                `Subtitle：${shot.subtitle || "留空 · 无独立字幕"}`,
                              ].join("\n"),
                              shot.id,
                            )
                          }
                        >
                          与 Agent 讨论此 Shot
                        </button>
                      </div>
                      <div className="segment-shot-grid shot-creative-grid">
                        <ReviewField label="Script · 脚本 / 旁白 / 台词" value={shot.script} />
                        <ReviewField label="Visual · 镜头画面" value={shot.visual} />
                        <ReviewField
                          label="Audio · 配音 / 音乐 / 环境音 / 音效"
                          value={shot.audio || "留空 · 静音"}
                        />
                        <ReviewField
                          label="Subtitle · 字幕 / 屏幕文字"
                          value={shot.subtitle || "留空 · 无独立字幕"}
                        />
                      </div>
                      {shot.composition && (
                        <div className="shot-composition-review">
                          <div className="shot-composition-heading">
                            <strong>结构化制作计划</strong>
                            <span>
                              {compositionIssues.length > 0
                                ? `待完成 ${compositionIssues.length} 项`
                                : "可进入合成"}
                            </span>
                          </div>
                          <div className="shot-composition-grid">
                            <section>
                              <strong>Script · 表达片段</strong>
                              {shot.composition.script.length === 0 ? (
                                <p>尚无脚本片段</p>
                              ) : (
                                shot.composition.script.map((line) => (
                                  <div className="shot-composition-item" key={line.id}>
                                    <span>{line.kind}</span>
                                    <p>{line.text}</p>
                                    {line.startMs !== undefined && line.endMs !== undefined && (
                                      <small>
                                        {Math.round(line.startMs / 1000)}s –{" "}
                                        {Math.round(line.endMs / 1000)}s
                                      </small>
                                    )}
                                  </div>
                                ))
                              )}
                            </section>
                            <section>
                              <strong>Visual · 画面片段</strong>
                              {shot.composition.visual.map((clip) => (
                                <div className="shot-composition-item" key={clip.id}>
                                  <span>
                                    {clip.source.kind === "media" ? "已关联素材" : "待素材匹配"}
                                  </span>
                                  <p>
                                    {clip.source.kind === "media"
                                      ? clip.source.mediaId
                                      : clip.source.searchIntent}
                                  </p>
                                  <small>
                                    时间线 {Math.round(clip.timelineStartMs / 1000)}s ·{" "}
                                    {Math.round(clip.durationMs / 1000)}s · {clip.playbackRate}×
                                  </small>
                                </div>
                              ))}
                            </section>
                            <section>
                              <strong>Audio · 声音片段</strong>
                              {shot.composition.audio.length === 0 ? (
                                <p>留空 · 静音是合法状态</p>
                              ) : (
                                shot.composition.audio.map((clip) => (
                                  <div className="shot-composition-item" key={clip.id}>
                                    <span>
                                      {clip.source.kind === "media"
                                        ? "已关联素材"
                                        : clip.source.kind === "pending-generation"
                                          ? "待生成"
                                          : "待素材匹配"}
                                    </span>
                                    <p>
                                      {clip.source.kind === "media"
                                        ? clip.source.mediaId
                                        : clip.source.kind === "pending-generation"
                                          ? clip.source.instruction
                                          : clip.source.searchIntent}
                                    </p>
                                    <small>
                                      {clip.kind} · {clip.gainDb} dB · 淡入 {clip.fadeInMs}ms / 淡出{" "}
                                      {clip.fadeOutMs}ms
                                    </small>
                                  </div>
                                ))
                              )}
                            </section>
                            <section>
                              <strong>Subtitle · 字幕片段</strong>
                              {shot.composition.subtitle.length === 0 ? (
                                <p>留空 · 无独立字幕</p>
                              ) : (
                                shot.composition.subtitle.map((cue) => (
                                  <div className="shot-composition-item" key={cue.id}>
                                    <span>{cue.kind}</span>
                                    <p>{cue.text}</p>
                                    <small>
                                      {Math.round(cue.startMs / 1000)}s –{" "}
                                      {Math.round(cue.endMs / 1000)}s
                                    </small>
                                  </div>
                                ))
                              )}
                            </section>
                          </div>
                          <small className="shot-composition-note">
                            {compositionIssues.length > 0
                              ? "当前仍有素材或音频待处理；该计划尚不是可播放成片。"
                              : "素材与声音已关联；仍需由本地合成引擎生成可播放成片。"}
                          </small>
                        </div>
                      )}
                      <div className="segment-shot-asset-status">
                        <span>生产状态</span>
                        <strong>
                          {shot.composition
                            ? "制作计划已生成 · 等待素材与音频就绪"
                            : "等待 Agent 理解素材并生成实际画面"}
                        </strong>
                        <small>素材来源、时间区间与处理参数由生产引擎内部记录。</small>
                      </div>
                    </article>

                    {nextShot && (
                      <section className="shot-transition-card" aria-label="镜头过渡">
                        <div className="shot-transition-heading">
                          <strong>Transition</strong>
                          <span>
                            {shot.title} → {nextShot.title}
                          </span>
                        </div>
                        <div className="shot-transition-fields">
                          <ReviewField
                            label="画面衔接"
                            value={visualTransitionLabels[transition?.visualType ?? "cut"]}
                          />
                          <ReviewField
                            label="声音衔接"
                            value={audioTransitionLabels[transition?.audioType ?? "continuous"]}
                          />
                          <ReviewField
                            label="过渡时长"
                            value={`${transition?.durationSeconds ?? 0} 秒`}
                          />
                          <ReviewField
                            label="衔接意图"
                            value={transition?.note ?? "由 Agent 根据前后镜头关系判断"}
                          />
                        </div>
                      </section>
                    )}
                  </div>
                );
              })}
            </div>
          </article>
        ))}
      </div>

      <div className="script-panel-footer">
        <button className="script-secondary-action" type="button" onClick={onBack}>
          返回叙事设计
        </button>
        <p>Shot 是创作核心；Transition 管理镜头衔接；素材与处理记录由 Agent 内部维护。</p>
      </div>
    </section>
  );
}
