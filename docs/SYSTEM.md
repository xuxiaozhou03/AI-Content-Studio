# 系统架构：AI Content Studio

> 本地优先的模块化视频生产系统。Studio 管理创作工作流和项目状态，宿主 AI 工具执行 Agent 推理，Captae 提供重点素材基础设施，FFmpeg 执行媒体生产。

## 1. 总体架构

```mermaid
flowchart TD
  U["Creator"] --> C["Client：项目 / 创作 / 素材 / 制作 / 成片"]
  C <--> R["Local Runtime"]
  R --> W["Workflow & Task Engine"]
  R --> I["Creator Identity Engine：风格档案 / 样例 / 规则 / 反馈"]
  R --> L["Local Model Runtime：端侧模型调度"]
  R --> A["Agent Runtime：共享运行时"]
  A <--> I
  A <--> L
  A <--> P["Provider Registry & Adapters"]
  P <--> P1["Claude Code"]
  P <--> P2["Codex"]
  P <--> P3["Other CLI / SDK / API"]

  A --> T["Topic / Research / Script"]
  A --> S["Asset / Audio / Editing / Quality"]

  S <--> M["Media Intelligence：Captae 能力集成"]
  M --> M1["下载 / 导入 / 资产管理"]
  M --> M2["ffprobe / 字幕 / ASR / 镜头切分"]
  M --> M3["关键帧 / 向量索引 / 检索"]

  S --> E["Composition Schema"]
  E --> V["Media Compiler"]
  V --> F["FFmpeg Workers"]
  F --> Q["Quality & Delivery"]
  Q --> C

  DB[("Project DB / Logs / Versions")] <--> R
  DB <--> M
  FS[("Local Asset & Render Storage")] <--> M
  FS <--> F
```

采用模块化单体作为初期部署形态。客户端通过本地 API/IPC 与 Runtime 通信。耗时任务在后台执行并报告进度。Agent 是逻辑职责，不是七个独立服务或七个常驻模型进程。

## 2. Client：生产工作台

主要区域：项目工作台、创作中心、素材中心、制作中心、成片中心和工具设置。

客户端负责输入、预览、审核、反馈、任务状态、错误展示和版本管理。它不负责模型推理、媒体解析或最终渲染。页面与 Local Runtime 纵向切片交付：每个功能都必须连接真实数据和执行能力。

## 3. Local Runtime


Local Runtime 是桌面应用在用户本机启动和管理的本地执行层，不是远程服务器或云端业务后端。项目数据、SQLite（如采用）、任务队列、Agent 调度、素材处理、缓存和 FFmpeg 渲染默认在本机执行。Client 与 Local Runtime 通过本机 IPC 或仅监听回环地址的本地 API 通信；云端模型 API 和在线素材站点只是可选外部 Provider/数据来源，不承载 Studio 的核心项目状态。Runtime 生命周期由桌面应用管理；需要长任务在应用窗口关闭后继续时，应提供明确的后台运行/托盘选项。

- **Project Manager**：项目配置、工作目录、产物和状态。
- **Workflow Engine**：节点依赖、阶段状态、局部回退和审批门。
- **Task Queue / Job Manager**：异步执行、并发限制、取消、重试和恢复。
- **Context Manager**：向 Agent 提供项目简报、脚本、素材索引和已确认决策。
- **Artifact Store**：脚本、研究资料、镜头候选、音频、Composition 和报告的版本。
- **Permission Manager**：文件范围、命令白名单、网络/下载权限和高影响操作确认。
- **Event / Log Store**：进度、工具调用、错误、耗时、模型/工具版本和产物引用。

优先使用本地数据库与项目目录；具体数据库和桌面壳技术在检查现有代码后确定，不在文档阶段预先锁死。

## 4. Creator Identity Engine：创作者风格系统

Creator Identity Engine 是 Studio 的核心智能资产层，为 Topic、Research、Script、Asset、Audio、Editing 和 Quality 提供可追溯的创作者表达上下文。它不是单个 Prompt，也不等于模仿词汇或口头禅。

核心数据：
- **CreatorProfile**：稳定的观点倾向、思考/论证方式、叙事习惯、语言特征、情绪表达和视听审美。
- **StyleVariant**：栏目、平台、题材或视频形式下的风格变体，与基础 CreatorProfile 关联。
- **StyleExample**：历史作品中的正向/反向段落、上下文、来源和创作者标注。
- **StyleRule**：创作者明确认可、拒绝或限制的表达规则，记录证据、适用范围和版本。
- **FeedbackMemory**：对生成稿件的接受、删除、改写、替换和明确评价；区分一次性意见与稳定偏好。

风格提取必须基于真实作品、转录、脚本和创作者反馈。推断特征保留置信度与证据引用；人工确认的规则优先于模型推断。历史作品只作为学习材料，不应机械复制整段表达。

### Script Agent 的风格化生成链路

1. **观点形成**：从 Brief 与 ResearchPack 提炼核心命题、独特判断、反常识角度、论点和证据链，产出 Thesis/ArgumentMap。
2. **叙事设计**：设计 Hook、Beat 顺序、信息释放、悬念/反差/转折、情绪曲线和段落目的，产出 NarrativePlan。
3. **风格化表达**：检索相关 StyleExample，应用 CreatorProfile、StyleVariant 和 StyleRule，生成旁白与视听提示，产出 ScriptDocument。
4. **风格审核与学习**：检查表达是否空泛、模板化或偏离已确认风格；创作者逐段修改/接受/拒绝，反馈进入待确认的 FeedbackMemory。

观点、叙事和语言风格分别表示与审核，避免把“像某个创作者说话”误当成“具备该创作者的思考方式”。Creator Identity 上下文还应被镜头选择、声音设计和剪辑节奏引用。

## 5. Provider Registry：宿主 AI 工具接入

### Provider 生命周期

1. **Discovery**：检测可执行文件、安装路径和版本。
2. **Capability Probe**：检测支持的调用模式、结构化输出、工具权限和任务能力。
3. **Availability**：区分未安装、未认证、不可用、可调用等状态。
4. **Adapter**：为每个 Provider 实现启动、传入上下文、接收输出、取消、超时和错误归一化。
5. **Routing**：支持自动选择、指定 Provider、主 Provider + 备用 Provider。
6. **Observability**：记录 Provider、版本、任务、耗时、退出状态和输出产物。

Claude Code、Codex 等按各自正式支持的 CLI/SDK 接口接入。ChatGPT 桌面客户端不等同于可任意调用的本地 CLI；没有稳定公开接口时，不做虚构的自动控制能力。API 模型作为可选 Provider。

### Agent 路由配置

每个 Agent 可独立设置：
- Auto：按能力、可用性和策略选择。
- Pinned：固定使用指定 Provider。
- Primary / Fallback：主工具失败后按策略切换。

备用切换必须考虑任务是否幂等、是否已产生副作用，以及上下文能否安全恢复；不能在不确定任务状态时盲目重复执行。

## 6. Agent Runtime 与职责

所有 Agent 使用统一任务协议、上下文接口、工具权限和产物版本管理。

| Agent | 职责 | 结构化产物 |
|---|---|---|
| Topic | 选题、受众价值、差异化观点 | TopicBrief |
| Research | 搜集资料、核验事实、证据和来源 | ResearchPack |
| Script | 论证、叙事、旁白、情绪和镜头规划 | ScriptDocument |
| Asset | 素材理解、镜头检索和匹配 | ShotCatalog / AssetMatchSet |
| Audio | 配音、对齐、音乐/音效和混音 | AudioPlan |
| Editing | 镜头顺序、时长、加工和节奏 | EditingPlan / Composition |
| Quality | 内容、画面、声音、技术和权利检查 | QualityReport |

Agent 可以由同一个 Provider 执行，也可以按任务路由给不同 Provider。Agent 不直接管理自己的数据库或任意执行宿主命令。

## 7. Media Intelligence：Captae 能力集成

Captae 是本地素材基础设施的首选研究与复用对象。目标是复用成熟模块，而不是把 Captae 整个产品当作 Studio 的创作流程。

优先拆解：
1. 素材下载/导入、来源记录、资产管理和去重。
2. 媒体探测、代理文件、音轨与字幕/转录。
3. 场景切分、关键帧抽取和镜头时间码。
4. 图文/视觉向量索引、自然语言检索。
5. 后台索引任务、Agent/MCP 检索接口和本地持久化。

Studio 侧补充：
- 统一 Asset / Shot 数据契约和项目关联。
- 按需多模态理解，记录模型版本、置信度和证据。
- 结合 Script Beat / ShotRequest 判断叙事功能、情绪、构图、动作、可用区间和匹配理由。
- 素材来源、作者、获取时间、许可和用途限制。
- 机器索引、Agent 理解结果、人工确认信息分层管理。

集成策略：先审查 Captae 当前代码、模块边界、API、依赖和许可证；独立进程/API 集成、合规代码复用或借鉴重写由评估结果决定。Captae 的 AGPL-3.0-or-later 需要专项许可证评估，不能假设进程隔离自动消除义务。

## 8. 核心创作数据契约

### ScriptDocument

包含 Thesis、Beat、旁白、段落目的、证据引用、情绪目标、时长估计、ShotRequest 和 SoundCue。

### Asset / Shot

Asset 表示原始媒体文件及来源、技术元数据和许可。Shot 表示可检索镜头区间，至少包含 asset_id、source_in/out、关键帧、字幕片段、语义描述、动作/构图信号、质量信号和分析来源。

### Composition

Studio 自己定义有版本的中间表示，至少包括：
- Sequence：画幅、分辨率、帧率、timebase、采样率和色彩空间。
- Tracks：画面、旁白、音乐、音效、环境声、字幕和图形。
- Clip：资产/镜头 ID、源入出点、时间线位置、速度、变换、音量和效果。
- Transition：类型、时长、参数及片段关系。
- Text/Graphics：内容、样式、位置、动画和时间区间。
- Provenance：脚本 Beat、ShotRequest、素材来源、许可和选择理由。
- Review/Version：人工锁定、修改、版本差异和审核记录。

时间使用明确 timebase，避免浮点秒数累计造成帧漂移。

## 9. Media Engine：代码化视频生产

```mermaid
flowchart LR
  A["EditingPlan"] --> B["Schema Validator"]
  B --> C["Media Planner"]
  C --> D["Media Compiler"]
  D --> E["FFmpeg Filtergraph / Jobs"]
  E --> F["Preview / Render"]
  F --> G["Quality Check"]
  G -->|局部返工| A
  G -->|通过| H["Delivery"]
```

- **Schema Validator**：检查资源、时间码、轨道关系、参数范围和依赖。
- **Media Planner**：生成可执行任务图、缓存键和局部重渲染边界。
- **Media Compiler**：把 Composition 编译为受控 FFmpeg filtergraph/编码任务。
- **FFmpeg Worker**：裁剪、缩放、裁切、变速、拼接、转场、字幕、叠加、音频混合和编码。
- **Preview Renderer**：快速低质量预览与最终高质量输出。
- **Optional Graphics Renderer**：只有复杂动态图表、动画和动态字幕确有需求时才接入 Remotion 等方案。

Agent 只调用有参数 Schema 的媒体工具，不直接拼接任意 Shell。原素材只读，中间文件、缓存和成片写入项目工作目录。

## 10. Audio 与 Quality

Audio Agent 规划旁白、TTS/录音、语音对齐、音乐、音效、环境声、ducking、淡入淡出和响度。声音来源和授权必须可追溯。

Quality Agent 检查观点/事实、叙事推进、镜头匹配、重复/错时空、节奏、音画同步、字幕、黑帧/静音/编码问题和素材权利。报告需定位到 Beat、Shot、时间码或音轨，给出证据、严重度和建议动作。可逆问题自动返工并复检，未解决问题交用户审核。

## 11. 安全与可靠性

- 文件访问限定在项目工作区和明确授权的素材目录。
- 下载来源、许可、使用限制和处理记录可追溯。
- 模型输出经过 Schema 校验；命令由执行器生成。
- 删除、覆盖、付费、发布和其他高影响操作需要确认。
- 任务支持取消、超时、重试、恢复和幂等保护。
- 日志不记录密钥或认证凭据；Provider 凭据使用宿主工具自己的认证机制。

## 12. Local Model Runtime：端侧模型运行时

Local Model Runtime 是 Local Runtime 内的统一模型执行模块，不是另一个 Agent，也不要求每个模型常驻内存。它负责模型清单/版本、下载与校验、硬件探测、模型加载/卸载、任务路由、批量推理、缓存、性能与质量评估。

按统一能力接口暴露：`transcribe_audio`、`align_subtitles`、`embed_text`、`embed_image`、`analyze_shot`、`score_visual_quality`、`rank_candidates`、`retrieve_style_examples`、`classify_text`。实际能力由经过验证的模型或传统媒体算法实现，接口不绑定某个模型厂商。

优先任务：ASR 与字幕对齐；图文 Embedding 和语义检索；场景/物体/动作/构图特征；清晰度、模糊、运动等镜头质量信号；候选镜头排序；风格样例检索与文本分类。小型语言模型可生成受 Schema 约束的标签和初稿，但不独立决定创作观点或最终剪辑。

运行策略：探测 CPU/GPU/NPU、可用内存和推理后端；按任务动态加载/卸载，支持批处理、缓存和取消；记录模型版本、硬件、耗时、置信度和结果来源。模型不可用时明确降级，不阻塞核心工作流。模型权重、代码和训练数据的许可证分别审查。初期优先预训练模型 + 检索 + 规则；积累创作者确认的镜头选择和脚本修改数据后，再评估训练专用 Reranker 或微调小模型。

## 13. MVP 验证顺序

1. Client + Local Runtime：项目创建、工作区、任务状态和本地持久化。
2. Provider Registry：发现 Claude Code/Codex，检测状态，完成真实调用和 Agent 路由。
3. 创作闭环：Brief → Topic/Research/Script → 客户端审核与修改。
4. Captae 集成 PoC：素材获取/导入、解析、镜头/关键帧索引和检索。
5. 脚本到镜头：ShotRequest → 候选镜头 → Asset Agent 选择与解释。
6. FFmpeg PoC：Composition → Compiler → 预览/成片。
7. Quality 闭环：自动检查、局部返工、版本和交付。

每个阶段均同步交付客户端交互、Local Runtime 本地执行能力和可重复验证，不先做完整空壳 UI。
