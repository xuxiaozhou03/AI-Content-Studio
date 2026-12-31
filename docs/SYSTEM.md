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

## 2. Client：项目中心与 AI 创作工作区

客户端以项目为中心组织创作，不采用“独立 Creator/Script/Direction 工具首页”的结构。

- 创作总览展示视频项目；创作者档案管理多个相互隔离的 CreatorProfile。
- 打开项目后进入项目工作区：创作设计包含创作简报、观点、叙事设计、脚本与分镜；剪辑合成和质量交付是后续生产阶段。项目素材库是全局资产能力，素材匹配结果关联回具体镜头。
- 创作工作区围绕最终视频的段落和镜头组织：全片视听基调作为共享约束，具体画面、声音与素材需求落在镜头；项目素材库集中管理资产。
- 全局底部 AI 创作控制台始终可用；当前项目和当前阶段作为默认上下文。
- 用户选中工作区中的文本、脚本段落、镜头或素材时，可将精确对象引用附加到 AI 请求，实现局部处理；清除选择后回到项目级或全局指令。
- 复杂任务可展开为更大的 AI 执行空间，展示计划、任务状态、工具进度、产物、待确认事项和失败恢复。
- AI 的结构化变更回写到工作区，并保留预览、确认、撤销和版本能力。对话不是唯一产物界面。

客户端负责输入、预览、审核、反馈、任务状态、错误展示和版本管理。它不负责模型推理、媒体解析或最终渲染。页面与 Local Runtime 纵向切片交付：每个功能都必须连接真实数据和执行能力。

## 2.1 AI Interaction Model

```mermaid
flowchart TD
  U[Creator] --> W[Dynamic Project Workspace]
  W --> S[Selected Object Context]
  U --> G[Global Bottom AI Console]
  S --> G
  G --> A[Shared Agent Runtime]
  A --> P[Task Plan and Structured Artifacts]
  P --> R[Preview / Confirm / Undo]
  R --> W
  G --> X[Expandable Task Execution Space]
```

项目级指令、局部对象指令和复杂任务执行空间共享同一个项目上下文与 Agent Runtime，不得实现为彼此割裂的聊天机器人。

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

## 4. Creator Identity Engine：创作者身份与视听风格系统

Creator Identity Engine 是 Studio 的核心长期智能资产。它从两类来源学习：**Reference Learning** 从用户选择且允许分析的成熟创作者作品中提取可借鉴的方法；**Practice Learning** 从用户自己的脚本、成片、修改、镜头/声音选择和反馈中学习个人偏好。两类数据、结论和权限必须分开保存。参考创作者的风格不能直接覆盖用户身份；个人风格以用户自己的实践和确认作为主要依据。作品分析、存储、训练和再利用分别遵守来源及授权范围。

### 六个风格维度

1. **观点与思考**：立场、独特判断、问题拆解、论证、质疑和反驳。
2. **叙事与语言**：Hook、铺垫、信息释放、悬念、转折、收尾、句式、词汇、语气、幽默和表达密度。
3. **素材选择**：素材类型与来源偏好、人物/环境/细节/抽象画面的选择，以及素材和叙事目的的关联。
4. **画面与镜头语言**：景别、构图、运镜、光线、色彩、质感、镜头时长、转场、蒙太奇和视觉隐喻。
5. **音频与声音设计**：旁白音色/语速/停顿/情绪，音乐类型/氛围/节奏/时机，音效、环境声、静音留白、ducking 和声画关系。
6. **整体剪辑与节奏**：镜头切换频率、信息密度、快慢变化、字幕/图形使用，以及画面、旁白、音乐、音效的协同。

系统不能只独立打标签，还必须建立脚本段落/Beat、镜头区间、旁白、音乐和音效之间的时间关联，学习视听选择服务于什么表达目的。

### 数据模型

- **CreatorProfile**：相对稳定的观点、思考、叙事、语言和视听倾向。
- **StyleVariant**：栏目、平台、题材、视频形式等场景下的风格变体。
- **ProjectIntent**：当前作品的主题、受众、情绪和形式要求，与长期风格分开。
- **ReferenceCreator / ReferenceWork**：参考对象、作品、来源、授权/使用范围和分析记录。
- **StyleObservation / StyleExample**：从脚本、转录、镜头、画面和音频区间提取的观察及上下文证据。
- **PreferenceEvent / FeedbackMemory**：接受、拒绝、修改、替换、重排和明确评价，记录行为来源及项目上下文。
- **StyleHypothesis**：尚待验证的风格推断，含置信度、证据和适用范围。
- **StyleRule**：用户明确确认或经多次实践验证的规则，保留反例和适用条件。
- **StyleProfileVersion**：版本差异、更新原因、证据、评估结果和回滚信息。

单次修改只形成事件；重复行为形成候选假设；明确确认或充分跨项目证据才升级为稳定规则。风格更新不得覆盖历史；新旧偏好冲突时按栏目、题材和作品目标判断适用范围。风格是表达偏好，不是质量标准。

### 学习闭环

采集参考作品与用户创作行为 → 多模态分析和特征提取 → 建立证据关联 → 生成风格假设 → 跨作品验证 → 形成候选更新 → 历史案例评估 → 用户确认/修订/拒绝 → 版本化更新与回滚。

用户可查看系统学到了什么、依据哪些作品/修改/镜头/声音选择、适用于什么场景，以及相对上一版本发生了什么变化。模型自评或单一相似度分数不能单独触发个人风格升级。

### 多模态分析与学习资源

通过可替换的 Local Model Runtime 能力接口组合传统算法和模型，不绑定单一供应商：

- 视频/镜头：场景切分、关键帧、镜头时长、景别/构图/运动/光线/色彩/画面质量特征。
- 视觉语义：图文 Embedding、视觉描述、素材类型和叙事用途候选。
- 语音/音频：ASR、说话人/语音特征、语速/停顿/能量/响度、音乐节奏/情绪/频谱、音源分离和音画对齐。
- 文本/叙事：观点、论证、Beat、语言特征、段落功能和脚本版本差异。
- 跨模态关联：将 Script Beat、Shot、Voice Segment、Music Segment、SoundCue 和 Timeline 区间建立可查询的关系。

可研究和按需采用 PySceneDetect、Whisper、CLIP、VideoMAE、librosa、Essentia、Demucs、Qdrant 等开源项目/模型；它们是候选工具而非强制依赖。逐项评估代码许可证、模型权重许可、数据许可、维护状态、硬件成本和实测质量。评估/观测可研究 Phoenix、Langfuse；偏好训练后期再考虑 TRL/DPO 或专用 Reranker。MVP 优先采用预训练模型、检索、规则和人工反馈，不以微调为前置条件。

### Agent 使用方式

Creator Identity 为 Topic、Research、Script、Asset、Audio、Editing 和 Quality 提供按任务检索的上下文：

- Topic/Research：辅助选择符合创作者思考方式的切入角度和论证深度。
- Script：分离观点、叙事和语言风格，按三阶段生成与审核。
- Asset：结合 Beat 的叙事目的检索素材并排序镜头，不把视觉精彩度等同于适配度。
- Audio：学习旁白、音乐、音效和静音留白的使用倾向。
- Editing：学习镜头时长、节奏变化、声画关系和转场习惯。
- Quality：分别评估内容质量、风格适配和技术质量，避免用风格相似度替代作品质量。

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

| Agent    | 职责                             | 结构化产物                  |
| -------- | -------------------------------- | --------------------------- |
| Topic    | 选题、受众价值、差异化观点       | TopicBrief                  |
| Research | 搜集资料、核验事实、证据和来源   | ResearchPack                |
| Script   | 论证、叙事、旁白、情绪和镜头规划 | ScriptDocument              |
| Asset    | 素材理解、镜头检索和匹配         | ShotCatalog / AssetMatchSet |
| Audio    | 配音、对齐、音乐/音效和混音      | AudioPlan                   |
| Editing  | 镜头顺序、时长、加工和节奏       | EditingPlan / Composition   |
| Quality  | 内容、画面、声音、技术和权利检查 | QualityReport               |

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

- 统一 Asset / Shot 数据契约和项目关联；项目素材库负责全局导入、解析、检索和资产管理，镜头级匹配结果回写到对应 ScriptShot。
- 按需多模态理解，记录模型版本、置信度和证据。
- 结合 Script Beat / ShotRequest 判断叙事功能、情绪、构图、动作、可用区间和匹配理由。
- 素材来源、作者、获取时间、许可和用途限制。
- 机器索引、Agent 理解结果、人工确认信息分层管理。

集成策略：先审查 Captae 当前代码、模块边界、API、依赖和许可证；独立进程/API 集成、合规代码复用或借鉴重写由评估结果决定。Captae 的 AGPL-3.0-or-later 需要专项许可证评估，不能假设进程隔离自动消除义务。

## 8. 核心创作数据契约

### ScriptDocument

包含 CreativeBrief、Thesis、Beat、全片统一 ProjectDirection 和 ScriptSegment。每个 ScriptSegment 包含旁白、段落目的、证据引用、情绪目标、时长估计及一个或多个 ScriptShot；每个 ScriptShot 同时承载镜头内容、视觉处理、声音设计和素材检索需求。素材分析结果以 AssetMatch 关联回具体 Shot，不再作为独立创作阶段。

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

## 14. 任务执行、验证与恢复契约

### 任务定义

所有可执行任务（包括 Agent 任务、媒体处理任务、模型分析任务和人工审核任务）都应具有稳定 task_id，并记录目标、输入/输出 Schema、依赖、执行 Provider/模型/工具版本、权限范围、超时策略、幂等键、重试策略、状态、日志和产物引用。产品路线图中的开发任务也必须定义目标、范围、依赖、交付物、验证方法、验收标准和失败处理。

### 生命周期

任务状态至少覆盖 queued、ready、running、waiting_for_review、succeeded、failed、cancelled 和 blocked。状态转换必须受控并记录时间、原因和关联事件。长任务应能在 Local Runtime 重启后恢复；重试前检查是否已有副作用或产物，避免重复下载、覆盖或重复渲染。取消需要传播到子进程和媒体任务。

### 验证与证据

每类任务定义对应验证器：Schema/契约测试、单元/集成测试、黄金样例回归、媒体技术检查或人工审核。结果记录测试集版本、工具/模型版本、指标、阈值、实际结果和失败样例。模型自评只能作为辅助信号，不能单独作为任务通过证据。指标阈值应在执行验证前确定。

### 失败处理与安全边界

失败必须归类为输入无效、权限不足、Provider 不可用、资源不足、模型低置信度、媒体编译/渲染失败或质量不通过等可操作原因。只对可重试且幂等的步骤自动重试；不可恢复时保留日志、部分产物和恢复点。命令由受控执行器根据参数 Schema 生成，模型不得直接执行任意 Shell；文件访问限定项目工作区和明确授权目录。

### 完成定义

任务只有在交付物可复现、验证已执行且通过、验收标准全部满足、失败/边界处理符合要求、相关接口文档同步、剩余风险已披露后才能标记成功。更详细的阶段任务和验收门槛见 [MVP 路线图](../roadmap/MVP.md)。

## 15. 桌面客户端工程基线：Tauri 2 + React + TypeScript

### 分层职责

| 层            | 技术/形态                     | 职责                                                                      | 不负责                           |
| ------------- | ----------------------------- | ------------------------------------------------------------------------- | -------------------------------- |
| Desktop Shell | Tauri 2 / Rust                | 窗口、生命周期、托盘、系统文件对话框、受控 IPC 和桌面权限                 | Agent、业务规则、媒体编排        |
| Frontend      | React + TypeScript + Vite     | 页面、组件、交互、审核、状态呈现                                          | 模型推理、媒体处理、长期任务执行 |
| Local Runtime | 本地独立进程，初期可用 Python | 项目/领域服务、工作流、Agent Runtime、任务队列、数据库、Provider/模型适配 | 桌面 UI                          |
| Media Engine  | FFmpeg 及受控 Worker          | 转码、裁剪、滤镜、混音、渲染                                              | 自主创作决策                     |
| Contracts     | 版本化 API/事件 Schema        | 前后端请求响应、任务事件、错误和领域 DTO                                  | 业务状态的第二份事实来源         |

### 通信和安全

优先采用 Tauri 管理桌面应用生命周期，Local Runtime 作为受控子进程启动和停止。前端通过受控 Tauri command/event 或本机 API 访问 Runtime；若使用本机 HTTP，只监听 loopback，使用随机会话令牌/等效认证、严格 Origin/权限校验和请求大小限制。不得暴露到局域网或公网。文件路径、命令和权限由 Runtime 侧再次校验，不能只依赖前端限制。

Tauri capability/permission 采用最小权限；只启用实际需要的插件。Rust 层保持薄，不把业务领域逻辑复制一份到 Rust。Runtime 崩溃、启动失败和版本不兼容时，前端应显示可操作错误，并支持安全重启/诊断。

### 工程组织

建议 pnpm workspace 管理桌面前端和共享 TS 契约；Python Runtime 使用独立 pyproject 与锁定依赖。初始代码可按以下边界组织，按实际增长拆分，避免创建大量空包：

```text
apps/desktop/
  src/app/                 # router、providers、layouts
  src/features/            # creator-studio、script-studio、visual-audio-studio
  src/components/          # shared UI
  src/services/            # Runtime client、event subscriptions
  src-tauri/               # Rust shell、capabilities
apps/runtime/
  app/                     # lifecycle、API/IPC
  domains/                 # creator_identity、projects、media、composition
  workflows/               # task orchestration
  adapters/                # providers、models、ffmpeg
packages/contracts/        # versioned API/event/domain schemas
```

前端按 Feature 分层，页面不直接读写 Mock 或数据库。数据访问通过 Repository/API Adapter；Mock 和真实 Runtime 实现同一接口、遵循同一 Schema。Mock 只用于明确标记的原型数据和模拟能力，不得让用户误以为真实 AI 已运行。

### 工程质量门槛

前端启用 TypeScript strict、lint、format、typecheck、单元/组件测试和生产构建；核心用户路径增加端到端测试。Runtime 具备类型/Schema 校验、单元和契约测试。CI 至少执行格式检查、静态检查、测试和构建。UI 必须实现加载、空、错误和成功状态；交互控件不可只是装饰。

具体技术版本和依赖在工程初始化时选择当前稳定兼容版本并锁定，不在架构文档中长期固定补丁版本。状态管理、数据请求库和 UI 组件库按实际需要引入；不以技术栈堆叠代替产品验证。

### 原型与正式产品的关系

原型和正式产品共用工程、领域类型、组件、数据契约和测试体系。原型阶段允许使用 Mock Repository、固定样例和人工触发的模拟分析；接入真实 Local Runtime 时替换实现并逐步启用真实能力。产品验证可能调整业务模型和组件，但不应发生整套原型迁移或重写。


## 2.2 当前工作区布局决策（P0-04.3）

当前 UI 的执行结构为“项目列表入口 + 连续式项目页面”。全局品牌大标题、创作总览/创作者档案主导航和 Runtime 状态展示不再占据常驻主界面；项目内使用简单返回操作回到项目列表。创作者档案与 Runtime 仍保留为领域能力，不因此删除底层模型或项目关联。

项目页面纵向连续展示六个阶段：创作简报、观点、叙事设计、镜头/脚本、合成预览、交付。顶部横向导航只负责滚动定位，不卸载或替换其他阶段。前四阶段的数据与编辑逻辑共享；Shot 聚合 Script、Visual、Audio、Subtitle；音频和字幕允许为空。Transition 连接相邻 Shot，定义画面切换、声音衔接、过渡时长和叙事承接。素材来源、源时间区间、裁剪/变速/合成参数和渲染记录保留在生产执行数据中，不暴露为用户独立维护的模块。全局视觉风格、叙事结构、整体声音和制作规范作为项目级约束。

合成预览由用户在镜头/脚本确认后触发，系统自动编排并执行媒体合成；它不是传统剪辑时间线。用户在预览中发现问题时回到对应的上游内容修改，再重新生成。预览通过后进入交付导出。底部全局 AI 控制台保持可用。
