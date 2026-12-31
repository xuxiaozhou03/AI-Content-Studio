import { useEffect, useState } from "react";
import {
  Activity,
  AudioLines,
  Clapperboard,
  FolderOpen,
  Gauge,
  LayoutDashboard,
  Play,
  Plus,
  Settings2,
  Sparkles,
  Square,
  WandSparkles,
} from "lucide-react";
import type { RuntimeStatus } from "@studio/contracts";
import { CreatorStudio } from "../features/creator-studio/CreatorStudio";
import { ScriptStudio } from "../features/script-studio/ScriptStudio";
import type { ScriptDocument } from "../features/script-studio/model";
import { VisualAudioStudio } from "../features/visual-audio-studio/VisualAudioStudio";
import { getRuntimeStatus, startRuntime, stopRuntime } from "../services/runtime";

type Page = "overview" | "creator" | "script" | "direction";

const navigation = [
  { label: "创作总览", icon: LayoutDashboard, page: "overview" as const, enabled: true },
  { label: "创作者档案", icon: Sparkles, page: "creator" as const, enabled: true },
  { label: "脚本与分镜", icon: Clapperboard, page: "script" as const, enabled: true },
  { label: "视听方案", icon: AudioLines, page: "direction" as const, enabled: true },
  { label: "素材库", icon: FolderOpen, page: "overview" as const, enabled: false },
] as const;

function StatusPill({ state }: { state: RuntimeStatus["state"] }) {
  const labels: Record<RuntimeStatus["state"], string> = {
    stopped: "已停止",
    starting: "启动中",
    running: "运行中",
    error: "异常",
    unavailable: "未连接",
  };
  const className = `status-pill ${state}`;

  return (
    <span className={className}>
      <span />
      {labels[state]}
    </span>
  );
}

export function App() {
  const [runtime, setRuntime] = useState<RuntimeStatus>({
    state: "unavailable",
    message: "正在检查本地运行时…",
  });
  const [busy, setBusy] = useState(false);
  const [activePage, setActivePage] = useState<Page>("overview");
  const [scriptDocument, setScriptDocument] = useState<ScriptDocument | null>(null);

  async function refresh() {
    setRuntime(await getRuntimeStatus());
  }

  useEffect(() => {
    let active = true;

    const update = () => {
      void getRuntimeStatus().then((status) => {
        if (active) setRuntime(status);
      });
    };

    update();
    const timer = window.setInterval(update, 5000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  async function handleRuntime(action: "start" | "stop") {
    setBusy(true);
    try {
      const result = action === "start" ? await startRuntime() : await stopRuntime();
      setRuntime(result.status);
    } catch (error) {
      setRuntime({
        state: "error",
        message: error instanceof Error ? error.message : "运行时操作失败",
      });
    } finally {
      setBusy(false);
    }
  }

  const running = runtime.state === "running";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <WandSparkles size={19} />
          </div>
          <div>
            <strong>CONTENT STUDIO</strong>
            <span>LOCAL CREATIVE SYSTEM</span>
          </div>
        </div>

        <div className="workspace-label">WORKSPACE</div>
        <nav aria-label="主导航">
          {navigation.map(({ label, icon: Icon, page, enabled }) => (
            <button
              className={activePage === page && enabled ? "nav-item active" : "nav-item"}
              key={label}
              type="button"
              disabled={!enabled}
              onClick={() => setActivePage(page)}
            >
              <Icon size={17} />
              <span>{label}</span>
              {activePage === page && enabled && <span className="nav-indicator" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button className="nav-item" type="button" disabled>
            <Settings2 size={17} />
            <span>设置</span>
          </button>
          <div className="local-note">
            <span className="local-dot" />
            本地优先 · 数据留在设备
          </div>
        </div>
      </aside>

      <main className="main-content">
        {activePage === "creator" ? (
          <CreatorStudio onBack={() => setActivePage("overview")} />
        ) : null}
        <div hidden={activePage !== "script"}>
          <ScriptStudio
            onBack={() => setActivePage("overview")}
            onDocumentChange={setScriptDocument}
          />
        </div>
        <div hidden={activePage !== "direction"}>
          <VisualAudioStudio scriptDocument={scriptDocument} />
        </div>
        {activePage === "overview" && (
          <>
            <header className="topbar">
              <div className="breadcrumb">
                工作空间 <span>/</span> <strong>创作总览</strong>
              </div>
              <div className="topbar-right">
                <span className="device-label">MACOS · APPLE SILICON</span>
                <div className="avatar">AC</div>
              </div>
            </header>

            <section className="welcome">
              <div>
                <div className="eyebrow">
                  <span className="eyebrow-line" /> YOUR CREATIVE WORKSPACE
                </div>
                <h1>让观点，成为作品。</h1>
                <p>从创作意图出发，把素材、叙事与个人表达组织成完整作品。</p>
              </div>
              <button className="primary-button" type="button" disabled>
                <Plus size={17} />
                新建创作项目 <span className="soon">即将开放</span>
              </button>
            </section>

            <section className="runtime-panel" aria-label="本地运行时状态">
              <div className="runtime-copy">
                <div className="runtime-icon">
                  <Activity size={19} />
                </div>
                <div>
                  <div className="panel-title">
                    Local Runtime <StatusPill state={runtime.state} />
                  </div>
                  <p>{runtime.message}</p>
                </div>
              </div>
              <div className="runtime-actions">
                <button
                  className="ghost-button"
                  type="button"
                  onClick={() => void refresh()}
                  disabled={busy}
                >
                  刷新状态
                </button>
                {running ? (
                  <button
                    className="danger-button"
                    type="button"
                    onClick={() => void handleRuntime("stop")}
                    disabled={busy}
                  >
                    <Square size={14} />
                    停止运行时
                  </button>
                ) : (
                  <button
                    className="primary-button compact"
                    type="button"
                    onClick={() => void handleRuntime("start")}
                    disabled={busy}
                  >
                    <Play size={14} />
                    启动运行时
                  </button>
                )}
              </div>
            </section>

            <div className="section-heading">
              <div>
                <span className="eyebrow">FOUNDATION</span>
                <h2>创作工作流</h2>
              </div>
              <span className="muted-label">逐步解锁 · P0 FOUNDATION</span>
            </div>
            <section className="workflow-grid">
              <article className="workflow-card featured">
                <div className="card-top">
                  <span className="card-icon purple">
                    <Sparkles size={18} />
                  </span>
                  <span className="card-index">01 / IDENTITY</span>
                </div>
                <h3>创作者档案</h3>
                <p>理解你的观点、叙事方式与视听表达，建立有证据、可修正的个人风格档案。</p>
                <div className="card-footer">
                  <span className="status-dot pending" />
                  P0-01 · 原型开发中
                </div>
              </article>
              <article className="workflow-card">
                <div className="card-top">
                  <span className="card-icon blue">
                    <Clapperboard size={18} />
                  </span>
                  <span className="card-index">02 / STORY</span>
                </div>
                <h3>脚本与分镜</h3>
                <p>从创作简报到观点、叙事结构、脚本段落与镜头需求。</p>
                <div className="card-footer">
                  <span className="status-dot pending" />
                  P0-02 · 原型开发中
                </div>
              </article>
              <article className="workflow-card">
                <div className="card-top">
                  <span className="card-icon orange">
                    <AudioLines size={18} />
                  </span>
                  <span className="card-index">03 / DIRECTION</span>
                </div>
                <h3>视听方案</h3>
                <p>把镜头、旁白、音乐与音效放进同一条可审核的表达时间线。</p>
                <div className="card-footer">
                  <span className="status-dot pending" />
                  P0-03 · 原型已接入，待验收
                </div>
              </article>
            </section>

            <section className="bottom-grid">
              <div className="info-card">
                <div className="info-heading">
                  <Gauge size={16} />
                  <strong>工程状态</strong>
                </div>
                <div className="metric-row">
                  <span>桌面宿主</span>
                  <strong>Tauri 2</strong>
                </div>
                <div className="metric-row">
                  <span>前端应用</span>
                  <strong>React · TypeScript</strong>
                </div>
                <div className="metric-row">
                  <span>本地运行时</span>
                  <strong>Python · HTTP loopback</strong>
                </div>
                <div className="metric-row">
                  <span>契约版本</span>
                  <strong>v1.0.0</strong>
                </div>
              </div>
              <div className="info-card note-card">
                <div className="info-heading">
                  <WandSparkles size={16} />
                  <strong>产品原则</strong>
                </div>
                <blockquote>
                  素材是表达的载体，观点是作品的核心。AI
                  负责理解与执行，创作者始终掌握方向和最终决定权。
                </blockquote>
                <span className="note-caption">MATERIALS · PERSPECTIVE · PERSONAL VOICE</span>
              </div>
            </section>
            <footer className="app-footer">
              <span>AI CONTENT STUDIO</span>
              <span>FOUNDATION BUILD · 0.1.0</span>
            </footer>
          </>
        )}
      </main>
    </div>
  );
}
