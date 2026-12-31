# 整体技术架构

> 版本：V0.2  
> 状态：架构方案草案；技术栈与具体实现仍需通过 MVP 原型验证。  
> 核心原则：领域能力稳定、执行引擎可替换、Agent 通过受控接口行动。

## 1. 架构目标

- 桌面端优先，安全访问用户授权的本地媒体与项目文件。
- 以 Project 为核心组织创作上下文、资产、任务和产物。
- Agent 编排与模型供应商、工具实现、媒体引擎和剪辑器解耦。
- 长任务可查询、取消、暂停（能力允许时）、恢复和重试。
- 所有重要产物可追溯到输入、模型/工具版本、参数和人工修改。
- 本地推理与云端 API 可按任务、隐私要求和成本策略切换。
- MVP 先采用可控的串行/有限并行工作流，不以复杂的自主多 Agent 协商为前提。

## 2. 总体分层与模块边界

建议将系统划分为八个逻辑模块。它们是职责边界，不要求一开始就拆成八个独立进程。

| 模块 | 核心职责 | 不应该负责 |
|---|---|---|
| Desktop UI | 工作台、项目工作区、时间线、Agent 面板、审批交互 | 直接执行媒体处理或持有业务规则 |
| Desktop Runtime | 应用启动、窗口、系统权限、IPC、子进程生命周期 | 承载复杂创作业务逻辑 |
| Application Core | 项目、资产、脚本、时间线、设置等领域服务与规则 | 绑定某个模型或剪辑器 |
| Workflow & Agent | 工作流状态机、Agent 运行、工具路由、审批、重试 | 绕过领域服务直接读写任意文件 |
| Model Gateway | LLM、视觉、ASR、TTS 等模型统一接入 | 决定项目业务流程 |
| Media Pipeline | 探测、抽帧、转码、波形、字幕处理、渲染 | 管理创作项目的业务状态 |
| Storage & Index | 元数据、任务记录、全文/向量索引、文件引用 | 决定 Agent 的推理策略 |
| Integration Adapters | 外部剪辑器、MCP、浏览器/下载能力及第三方服务适配 | 将第三方数据模型扩散到核心领域 |

### 2.1 逻辑关系

```mermaid
flowchart TB
  UI[Desktop UI]
  RT[Desktop Runtime / IPC]
  CORE[Application Core]
  WF[Workflow & Agent Orchestrator]
  MG[Model Gateway]
  MP[Media Pipeline]
  ST[(Storage & Index)]
  AD[Integration Adapters]
  EXT[External Models / Editors / Tools]

  UI <--> RT
  RT <--> CORE
  CORE <--> ST
  CORE <--> WF
  WF <--> MG
  WF <--> MP
  WF <--> AD
  MG <--> EXT
  AD <--> EXT
  MP <--> ST
```

说明：
- 图表示逻辑依赖，不代表每个方框都是独立服务或进程。
- UI 通过 Runtime 暴露的命令与事件和后端交互。
- Agent 通过注册过的工具调用 Application Core、Media Pipeline 和 Integration Adapters。
- 数据最终由领域服务写入 Storage；模型和外部工具不直接拥有核心数据库写权限。

## 3. 各模块职责

### 3.1 Desktop UI

主要界面：
- 首页工作台：最近项目、待审批事项、运行中任务、索引状态。
- 项目工作区：选题、研究、脚本、素材、音频、剪辑、质量审核。
- 全局 Agent 助手：计划、执行状态、工具调用摘要、产物和审批。
- 素材中心与创作者大脑：跨项目检索和偏好管理。

UI 只负责展示状态、收集用户操作和呈现结果。耗时工作交给后端任务系统，界面关闭或切换页面不应导致任务状态丢失。

### 3.2 Desktop Runtime

负责：
- 应用启动与关闭、窗口和系统托盘（如需要）。
- 安全 IPC 命令入口与事件推送。
- 文件选择、目录授权、系统通知等桌面能力。
- 后台 worker / 子进程启动、监控、退出与清理。
- 应用更新、崩溃恢复和运行环境检查。

若采用 Tauri，Rust 侧可承担 Runtime 与部分本地服务职责；是否需要独立 sidecar，应由进程隔离、跨平台打包和崩溃恢复验证决定。

### 3.3 Application Core

这是系统的业务边界，建议按领域服务组织：
- Workspace / Project Service：工作空间、项目生命周期和项目配置。
- Asset Service：资产登记、路径授权、元数据、去重和引用关系。
- Script Service：脚本版本、段落、旁白与镜头需求。
- Timeline Service：轨道、片段、转场、时间基准和版本。
- Review Service：质量问题、人工反馈、审批记录。
- Creator Profile Service：明确偏好、作品档案、反馈和可修正的推断偏好。

领域服务提供稳定接口，避免 Agent、UI 和第三方集成各自实现一套业务规则。

### 3.4 Workflow & Agent Orchestrator

负责：
- 将创作流程表示为可持久化的 WorkflowRun。
- 管理节点依赖、输入输出、状态、重试和取消。
- 创建 AgentRun，维护上下文和结构化产物。
- 通过 Tool Registry 查找工具并执行权限检查。
- 对高影响操作暂停等待用户审批。
- 记录运行日志、成本/耗时和失败原因。

MVP 推荐先使用显式工作流图或状态机。Agent 可以在节点内规划有限步骤，但不能自行无限扩展任务或绕开审批。

### 3.5 Model Gateway

统一模型调用协议，适配：
- 文本模型：选题、研究归纳、脚本、规划。
- 多模态/视觉模型：画面理解、镜头描述、匹配评估。
- ASR：语音识别、词级时间戳、说话人信息。
- TTS：旁白合成、声音配置。
- Embedding / Reranker：文本与素材检索。

需要统一处理供应商适配、超时、重试、限流、流式输出、用量记录、密钥管理和模型能力声明。模型能力差异应通过 Capability 描述，不应假设所有模型都支持相同输入输出。

### 3.6 Media Pipeline

媒体能力封装为可查询的后台任务：
- ffprobe 元数据探测。
- FFmpeg 转码、抽音轨、合成和最终渲染。
- 镜头边界检测、抽帧、关键帧生成。
- 波形、缩略图、代理文件生成。
- ASR、字幕对齐及音频预处理。
- 视觉/语义索引任务。

每个处理器都应声明输入、输出、资源需求、进度能力、取消能力和版本。原始素材默认只读，处理产物写入受管理的缓存或项目输出目录。

### 3.7 Storage & Index

建议区分三类存储：
1. **结构化元数据**：项目、任务、Agent 运行、资产引用、脚本和时间线。
2. **索引数据**：全文检索、字幕检索、向量索引、镜头与关键帧元数据。
3. **文件资产**：原始媒体引用、代理文件、缩略图、音频、渲染产物和导出文件。

SQLite 可作为 MVP 的结构化元数据基础；全文检索可评估 FTS5；向量索引方案需通过数据规模、跨平台部署和模型升级迁移测试后确定。大媒体文件不应直接存入 SQLite。

### 3.8 Integration Adapters

第三方能力统一通过适配层接入：
- Captae：可评估复用媒体获取、资产处理、索引或 MCP 能力；必须先核查当前接口、许可证和集成成本。
- OpenCut：首选剪辑引擎/编辑体验集成方向；先验证当前版本的项目格式、API、脚本化、Headless、MCP 与插件能力，再决定自动化适配深度。
- FFmpeg：可作为独立媒体处理/渲染后端候选。
- MCP 与其他插件：统一注册工具描述、输入 Schema、权限和执行日志。

核心领域对象不应直接使用第三方项目的内部数据结构。适配层负责转换成 Studio 的内部契约。

## 4. 模块间通信

### 4.1 UI 与本地后端

采用命令 + 事件两种通信模式：

- **Command**：用户发起明确操作，例如创建项目、启动索引、生成脚本、取消任务。
- **Query**：读取项目、资产、任务状态和产物。
- **Event**：后端推送任务进度、状态变化、审批请求和错误。

示意：

```text
UI -> Command: task.start
Runtime -> Core: 校验权限与参数
Core -> Workflow: 创建 WorkflowRun
Workflow -> Storage: 持久化初始状态
Runtime -> UI: task.updated / task.progress
UI -> Query: task.get
```

命令应有稳定名称、版本化参数 Schema 和明确错误码。对可能重复提交的启动类命令，支持 idempotency_key，避免 UI 重试造成重复任务。

### 4.2 Agent 与工具

Agent 不直接调用任意系统命令。所有工具通过 Tool Registry 暴露，工具定义至少包括：
- tool_id 与版本
- 输入/输出 JSON Schema
- 所需权限与影响等级
- 是否可取消、是否幂等
- 超时与资源限制
- 执行结果和可追溯日志

工具调用流程：

```text
Agent -> Tool Registry: 请求调用工具
Registry -> Policy: 校验项目范围、权限和风险
Policy -> Approval: 必要时等待用户确认
Registry -> Adapter / Domain Service: 执行
Adapter -> Registry: 返回结构化结果
Registry -> Agent: 返回结果与引用
```

工具按风险分级：
- 低风险、可逆：读取项目资料、检索素材、生成新草稿，可在授权范围内自动执行。
- 中风险：批量重命名、移动文件、修改时间线等，需明确授权或提供撤销机制。
- 高风险、难以逆转：删除原始文件、覆盖源文件、发布内容、产生付费调用等，必须逐次确认。

### 4.3 后台任务与事件

耗时任务不能依赖一次 IPC 请求持续等待。启动命令返回 task_id，后续通过 Query 和 Event 获取状态。

建议统一状态：

```text
queued -> running -> succeeded
                  -> failed
                  -> cancel_requested -> cancelled
                  -> waiting_approval -> running
                  -> paused -> queued/running
```

并非所有任务都支持暂停。任务能力应声明 supports_pause、supports_cancel、supports_resume。进度允许未知，不能伪造精确百分比。

## 5. 关键数据流

### 5.1 从素材到可检索资产

1. 用户选择或授权素材目录。
2. Asset Service 创建 Asset 记录，保留原始路径引用和文件指纹。
3. Media Pipeline 异步执行 ffprobe、缩略图、音轨/字幕探测。
4. 可选任务执行 ASR、镜头切分、抽帧和向量化。
5. Storage 保存元数据、转录、片段、帧时间戳和索引版本。
6. Asset Center 展示索引状态；失败任务可重试或重建。

### 5.2 从选题到脚本

1. 用户创建 Project 并输入主题、目标受众和约束。
2. Workflow 创建选题与研究任务。
3. Research Agent 通过受控搜索/资料工具获取来源，保留来源引用。
4. Script Agent 基于已确认研究材料生成结构化脚本。
5. 用户修改或批准脚本版本。
6. Script Service 保存版本差异，并将段落与镜头需求交给后续素材匹配流程。

### 5.3 从脚本到高级自动剪辑

1. 将脚本段落转成镜头需求（ShotRequest）。
2. Asset Search 从已下载并入库的素材中，根据字幕、语义向量、视觉标签和人工收藏检索候选镜头。
3. 匹配结果包含 Asset ID、时间范围、匹配理由、来源/授权信息和置信信息。
4. Editing Agent 结合叙事结构、镜头语言、节奏、旁白与音频规划，生成内部 EditingPlan / TimelineDocument。
5. Editing Agent 通过受控的编辑命令/API 驱动 OpenCut：创建工程、导入/关联素材、添加轨道和片段、trim/split/move、设置效果、字幕和音频、预览并迭代。OpenCut 的 UI 主要承担时间线可视化、播放、审核和必要的人工微调；默认不要求用户逐项手动执行剪辑操作。
6. 对 OpenCut 尚不支持或不稳定的能力，通过 Studio 适配层或受控媒体处理任务补齐；FFmpeg / ffprobe 负责必要的探测、代理、转码和辅助渲染。
7. Quality Agent 检查音画、字幕、节奏、素材匹配、来源与潜在版权问题。

## 6. 核心内部契约

建议先稳定以下契约，再实现具体 Agent：

| 契约 | 用途 | 关键字段（示意） |
|---|---|---|
| ProjectRef | 项目引用 | project_id |
| AssetRef | 资产引用 | asset_id、media_type、duration_ms |
| TaskEnvelope | 后台任务 | task_id、project_id、task_type、status、progress |
| AgentArtifact | Agent 结构化产物 | artifact_id、kind、schema_version、content |
| ToolCall | 工具调用记录 | tool_id、input、output_ref、status |
| ApprovalRequest | 人工审批 | approval_id、action_summary、risk_level、decision |
| TimelineDocument | 时间线中间格式 | timeline_id、timebase、tracks、clips |
| SourceCitation | 研究来源 | source_id、url、title、retrieved_at、evidence_excerpt |

所有跨模块产物都应带 schema_version。时间统一使用整数毫秒或明确的 rational timebase；禁止在核心时间线上仅依赖浮点秒数，避免累计误差。

Agent 的自由文本回答不能代替结构化产物。涉及事实的研究结果应保留来源引用，并区分事实、解释和推测。

## 7. 任务持久化、恢复与可观测性

每次 WorkflowRun、AgentRun、Task 和 ToolCall 都应有独立 ID，并建立关联关系。

至少记录：
- 创建时间、开始/结束时间、状态和重试次数。
- 输入摘要、输出产物引用和错误分类。
- 模型供应商、模型 ID、模型版本（可获得时）、提示词版本。
- 工具版本、关键参数、耗时和资源消耗。
- 审批人类决策及决策时间。

应用重启后：
1. 扫描未结束任务。
2. 判断任务是否可恢复、需重试或标记为中断。
3. 检查临时文件与输出完整性。
4. 由用户可见的任务中心展示恢复建议。

任务执行应采用持久化状态记录和可重入步骤。不要假设进程内队列在崩溃后仍然存在。

## 8. 安全与隐私边界

- 文件访问遵循最小权限：用户显式选择目录，工具只访问已授权范围。
- 路径规范化并检查符号链接、目录穿越和越权访问。
- 外部 URL、下载地址和媒体元数据需做 SSRF 与恶意文件风险防护。
- 本地 IPC 应限制监听范围，并使用随机凭证或等效访问控制；避免暴露无认证本地服务。
- API 密钥使用系统安全存储，不写入项目文件、日志或普通配置。
- 云端调用前明确哪些文本、媒体片段或元数据会离开本机；提供本地处理优先策略。
- 删除、覆盖、发布和付费等高影响动作必须经过审批。
- 日志对密钥、个人路径和敏感内容进行脱敏。
- 外部插件/MCP 工具按工具粒度授权，不能默认获得整个文件系统权限。

## 9. 候选技术方案（尚未锁定）

| 领域 | 候选 | 需要验证 |
|---|---|---|
| 桌面容器 | Tauri 2 | 打包、权限、更新、跨平台行为 |
| 本地运行时 | Rust | 子进程管理、异步任务、IPC 维护成本 |
| UI | React + TypeScript | 时间线交互、复杂状态与性能 |
| 元数据 | SQLite | 并发写入、迁移、备份与恢复 |
| 全文检索 | SQLite FTS5 | 中文分词与检索体验 |
| 向量检索 | SQLite 扩展或独立索引 | 跨平台部署、索引规模、模型迁移 |
| 媒体处理 | FFmpeg / ffprobe | 许可分发、硬件加速、平台差异 |
| Agent 编排 | 自建轻量状态机/工作流层 | 持久化、可观测性、人工审批 |
| 模型接入 | 云端 API + 可选本地模型 | 成本、隐私、延迟、显存/内存 |
| 剪辑引擎/编辑器 | OpenCut（首选方向） | 当前版本的项目格式、稳定 API、脚本化/Headless/MCP 能力、许可证与高级自动剪辑适配可行性 |

不建议在 MVP 阶段为了“多 Agent”引入过重的分布式编排平台。先把任务状态、结构化产物、审批和恢复机制做可靠。

## 10. MVP 实施边界

第一阶段只实现跑通闭环所需的最小能力：

1. Desktop UI + Runtime：项目工作台、命令/事件通信。
2. Application Core：Project、Asset、Script、Task 的基础领域服务。
3. Storage：SQLite 元数据、文件目录约定、基础迁移与备份。
4. Workflow：持久化任务状态、串行节点、取消、重试、审批。
5. Model Gateway：先接入一种文本模型，接口预留多供应商。
6. Asset Acquisition：选择一个获准的外部来源类别，打通发现/下载、来源记录和本地入库。
7. Media Pipeline：ffprobe、缩略图、抽帧、字幕/转录索引和基础镜头评估。
8. Timeline：定义 Studio 内部 EditingPlan / TimelineDocument 契约。
9. OpenCut Integration：实现 OpenCut Agent Control Adapter 原型，验证 Agent 能通过稳定的程序化命令创建/打开工程、编辑时间线、撤销/重做、预览和导出；UI 主要用于检查与审批。FFmpeg 作为辅助媒体处理工具。

MVP 验收重点不是 Agent 数量，而是从项目输入到可检查、可修改的完整视频版本能否由 Agent 稳定生产；同时验证 OpenCut 的程序化编辑路径、任务恢复能力，以及创作者对关键决策的理解和控制。

## 11. 架构验证清单

- [ ] macOS 与 Windows 的最小桌面包可安装、启动和更新。
- [ ] UI 关闭/重开后，后台任务状态仍然正确。
- [ ] 大文件探测、抽帧和转码不会阻塞 UI。
- [ ] 任务可取消；进程异常退出后能识别中断任务。
- [ ] 相同启动命令重试不会产生重复任务。
- [ ] Agent 无法访问未授权目录或直接执行未注册工具。
- [ ] 关键产物可追溯到输入、模型、工具和 Schema 版本。
- [ ] 时间线可由内部格式导出到至少一种可验证的渲染路径。
- [ ] 数据库可备份、恢复和执行版本迁移。
- [ ] 模型不可用时，系统能清晰报告失败而不是丢失工作状态。

## 12. 待决策事项

- 首发平台优先级：macOS、Windows，还是同步支持。
- 本地 Runtime 是否全部由 Tauri/Rust 承担，是否引入 sidecar worker。
- Workflow 自建状态机的边界，以及是否需要引入现成工作流框架。
- 向量索引的具体实现与中文检索策略。
- 项目数据采用单一数据库还是每项目独立数据库。
- 原始媒体采用引用管理还是提供可选托管/复制模式。
- OpenCut 当前版本可用的自动化接口、项目格式、Agent 操作覆盖率、集成深度、许可证与维护成本；Captae 的媒体理解能力、复用边界和 AGPL 许可证；QCut 的结构化 CLI 可作为 Agent 编辑对照基准。
- 本地模型的下载、签名、更新和资源调度策略。

以上问题在 MVP 技术验证前保持开放，不将候选方案误写为最终决策。
