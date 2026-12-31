# 开源项目与能力复用研究

> 目标：为 AI Content Studio 找到可实际集成的成熟能力。重点是 Captae 素材基础设施、宿主 AI Provider 和 FFmpeg 媒体生产；不把多个完整应用拼成产品。

## 1. 复用原则

- 优先复用成熟、可独立调用且许可证适合的模块。
- 先检查实际代码、版本、API、依赖、运行测试和平台限制，不把 README/roadmap 描述当成已实现能力。
- 代码、依赖、模型权重、训练数据和示例素材分别审查许可。
- 可独立集成的模块做 PoC；耦合过深或许可不合适时借鉴设计并重写。
- Studio 保留自己的项目、Agent、Asset/Shot 和 Composition 数据契约。

## 2. Captae：素材基础设施重点复用对象

项目：[sol1560/Captae](https://github.com/sol1560/Captae)

Captae 是本项目素材获取、管理、解析、索引和 Agent 检索方向的重点研究与复用对象，不只是下载器，也不是 Studio 的产品本体。

重点核验并争取复用的能力：

- **素材获取**：支持的来源、下载任务、导入、本地资产管理、去重和来源记录。
- **媒体解析**：ffprobe 元数据、代理文件、音轨、字幕/转录。
- **镜头索引**：场景切分、时间码、关键帧抽取。
- **语义检索**：SigLIP2 等图文/视觉向量、文本检索和候选召回。
- **本地索引**：持久化数据、后台索引任务、增量处理和缓存。
- **Agent 接口**：MCP/工具接口、按需获取字幕/镜头/关键帧上下文。

Studio 补充的创作能力：

- Asset / Shot 统一数据模型和项目关联。
- 将 Script Beat 转成 ShotRequest，按叙事意图检索镜头。
- 结合主体、动作、构图、景别、运动、情绪、画质和前后镜头关系进行判断。
- 记录候选排序、选择理由、置信度、证据、替代镜头和人工确认。
- 管理素材来源、作者、获取时间、许可和使用限制。

集成前必须对 Captae 当前默认分支做代码审查和可运行 PoC，确认模块边界、接口、平台支持、依赖、数据模型和维护状态。评估三种方式：调用其 API/独立进程、合规复用代码、借鉴设计后重写。

**许可证重点：Captae 为 AGPL-3.0-or-later。** 直接复用、修改、分发或组合部署前必须评估具体法律义务。独立进程或网络边界不自动保证免除许可证影响；在确定产品分发方式前完成专项审查。

## 3. 宿主 AI 工具：Agent 执行 Provider

目标不是重新开发模型服务，而是让 Studio 调度宿主电脑上已经安装并可用的 Agent 工具。

优先接入：

- **Claude Code**：核验官方支持的 CLI/SDK、认证状态、结构化输出、工具权限和会话管理方式。
- **Codex**：核验官方支持的 CLI/SDK、执行模式、认证状态和任务结果接口。
- **其他 CLI / SDK / API**：通过 Provider Adapter 扩展。

Studio 自研 Provider Registry：

- 自动发现安装路径和版本。
- 探测认证、能力、可用性和权限。
- 统一启动、输入、输出、取消、超时和错误接口。
- 每个 Agent 可自动选择、指定 Provider 或配置主/备用 Provider。
- 记录调用版本、耗时、退出状态和产物。

不要假设 ChatGPT 桌面客户端可以像 CLI 一样被任意调用。只通过实际支持的接口集成；没有稳定接口时，标记为暂不可自动化接入。

## 4. 媒体执行与图形渲染

### FFmpeg

项目：[FFmpeg](https://ffmpeg.org/)

默认媒体执行引擎。承担精确裁剪、拼接、缩放、裁切、变速、转场、滤镜、字幕、图层叠加、音频混合、编码和导出。Studio 的 Composition Schema 编译为受控 filtergraph 和任务，不让模型直接生成任意 Shell。

### MoviePy

项目：[Zulko/moviepy](https://github.com/Zulko/moviepy)

Python 工作流中的片段抽象、自定义帧处理和音频组合辅助。不是唯一或默认渲染引擎；性能敏感任务优先评估直接使用 FFmpeg。

### Remotion

项目：[remotion-dev/remotion](https://github.com/remotion-dev/remotion)

可选动态图形引擎，用于复杂动态字幕、图表、模板动画和视觉包装。只有 FFmpeg 原生滤镜或简单图形方案不足时再引入。

## 5. 可借鉴的 Agent 视频工作流项目

### OpenVideo

项目：[clawnify/OpenVideo](https://github.com/clawnify/OpenVideo)

研究 JSON EDL、片段级日志、Highlight 检索和机器可读编辑意图。借鉴结构化编辑决策，不照搬数据模型。

### OpenMontage

项目：[OpenMontage-desktop/OpenMontage](https://github.com/OpenMontage-desktop/OpenMontage)

研究阶段化 Agent Pipeline、proposal、script、scene plan、assets、edit、compose、审批节点和质量门禁。借鉴工作流拆分和人工审核边界。

### QCut

项目：[Quriosity-agent/qcut](https://github.com/Quriosity-agent/qcut)

研究 CLI 工具 Schema、工具发现、异步任务、plan/validate/apply/render 和错误恢复。不依赖其桌面编辑器作为 Studio 核心。

### OpenCut

项目：[OpenCut-app/OpenCut](https://github.com/OpenCut-app/OpenCut)

不作为 MVP 剪辑引擎依赖。产品通过 Studio Composition Schema 和 FFmpeg 代码化合成，不依赖 GUI 时间线生产。未来若需要人工时间线精修，再单独评估。

### OpenChatCut

项目：[jeongpiano/openchatcut](https://github.com/jeongpiano/openchatcut)

研究 Agent 工具边界、编辑提案、事务、版本和审批设计。AGPL-3.0-or-later，默认只借鉴思路，直接复用前先做许可审查。

## 6. 媒体理解专项能力

| 能力           | 候选项目/模型             | 用途                             |
| -------------- | ------------------------- | -------------------------------- |
| 镜头边界       | TransNetV2、PySceneDetect | 镜头切分和时间区间               |
| ASR/词级时间戳 | WhisperX / Whisper 系列   | 字幕、台词检索和音画对齐         |
| 图文语义检索   | SigLIP2                   | 自然语言召回候选画面             |
| 视频片段检索   | UMT 等                    | 研究动作、片段相关性和高光       |
| 美学信号       | LAION Aesthetic Predictor | 辅助画面信号，不替代镜头语言判断 |
| 音源分离       | Demucs 等                 | 人声/伴奏分离，需核验维护和许可  |

镜头精彩度、叙事功能、情绪和镜头语言不能依赖单一模型或单一分数。必须结合画面、动作、音频、脚本上下文和人工反馈。

## 7. 创作者方法研究

研究成熟专题解说、观点混剪创作者的可迁移方法，不复制独特脚本、措辞或具体作品。

拆解选题与观点、开场钩子、论证结构、信息释放、证据和反例、语言表达、镜头语言、剪辑节奏、声音设计和结尾兑现。形成带适用场景、执行步骤、反例、风险和证据的方法卡片，并通过新脚本和真实剪辑任务验证。

## 8. 研发验证优先级

1. **P0：客户端 + Local Runtime**——项目创建、任务状态、真实持久化。
2. **P0：Provider Registry**——本机工具发现、可用性检测、统一调用和 Agent 路由。
3. **P0：Captae 集成 PoC**——获取/导入、解析、镜头/关键帧索引、检索和许可评估。
4. **P0：FFmpeg + Composition Schema**——结构化剪辑到可播放视频。
5. **P1：脚本到镜头匹配**——ShotRequest 返回候选、时间区间和理由。
6. **P1：质量检测与局部返工**——画面、音频、字幕、技术和叙事。
7. **P2：Remotion 等动态图形**——由实际视觉需求驱动。

## 9. 每个复用模块的研究交付物

记录仓库和 commit、许可证、关键目录/API、数据模型、依赖、安装与运行方式、平台限制、PoC 测试结果、性能/失败案例、复用方式和 Studio 接口。未经过实际运行验证的能力标记为“待验证”。

## 10. 开源能力验证与准入标准

候选项目或模型不能因为 GitHub 热度、README 描述或功能列表就视为可集成。每个候选能力必须有独立验证记录，至少包含：

- **来源与版本**：仓库地址、commit/tag、最近维护情况、关键依赖和平台支持。
- **许可审查**：源代码许可证、模型权重许可证、训练/示例数据许可分别记录；评估分发、修改、商业使用和网络服务义务。存在不确定性时标记阻塞并进行专项审查。
- **可运行性**：安装步骤、硬件要求、接口、输入输出格式、失败模式和可复现运行命令。
- **质量评估**：使用 Studio 固定测试集，与人工标注或可信基准比较，记录指标、阈值、错误样例和人工评审。
- **性能评估**：CPU/GPU/内存、单样本耗时、吞吐、并发、缓存和长任务稳定性。
- **集成成本**：数据适配、进程管理、维护负担、安全边界、升级风险和替代方案。
- **结论**：通过 PoC、有限条件通过、仅借鉴设计、暂缓或拒绝；注明证据和复核条件。

准入原则：先小范围 PoC，再决定复用、独立进程集成、借鉴重写或不采用。未运行验证的能力统一标记为“待验证”；许可证未明确的能力不得进入产品分发路径。验证任务本身也必须定义目标、交付物、验证方法、验收标准和失败处理。
