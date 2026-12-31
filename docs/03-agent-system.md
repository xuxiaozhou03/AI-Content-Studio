# 多 Agent 系统设计

> 版本：V0.2  
> 状态：系统设计草案；Agent 实现框架与模型选择待原型验证。  
> 核心原则：专业 Agent 分工，统一 Runtime 执行，结构化产物协作，创作者保留最终决策权。

## 1. 设计目标

AI Content Studio 的 Agent 不是一组彼此独立的聊天机器人，而是一组围绕同一个视频项目工作的专业执行单元。

系统需要做到：

- 每个 Agent 有清晰职责、输入输出契约、工具权限和完成条件。
- Agent 通过项目上下文和结构化产物协作，不依赖隐式共享聊天记录。
- 运行过程可观察、可中断、可恢复、可重试。
- 用户能够理解 Agent 正在做什么、依据什么、产出了什么。
- 高影响操作经过审批，创作者始终拥有最终决定权。
- Agent 可单独替换模型、提示词和实现，不影响整个工作流。
- 创作者的偏好与方法论可以逐步积累，但推断出的偏好必须可见、可修正、可关闭。

## 2. 总体结构：一个 Runtime，多种专业 Agent

建议采用统一 Agent Runtime 管理所有 Agent，而不是让每个 Agent 自己实现任务队列、模型调用、工具权限和日志。

```mermaid
flowchart TB
  USER[Creator]
  UI[Studio UI / Agent Panel]
  WF[Workflow Orchestrator]
  RT[Agent Runtime]
  CTX[Context Builder]
  POLICY[Policy & Approval]
  TOOLS[Tool Registry]
  MODEL[Model Gateway]
  STORE[(Project / Artifact Store)]

  USER <--> UI
  UI <--> WF
  WF --> RT
  RT <--> CTX
  RT <--> POLICY
  RT <--> TOOLS
  RT <--> MODEL
  CTX <--> STORE
  TOOLS <--> STORE
  RT --> STORE
```

职责区分：

- **Workflow Orchestrator**：决定流程节点、依赖、分支和重试策略。
- **Agent Runtime**：执行一次 Agent Run，管理模型循环、工具调用、上下文和输出校验。
- **Context Builder**：按当前任务组装必要的项目资料、历史产物和用户偏好。
- **Policy & Approval**：判断工具调用是否允许、是否需要用户确认。
- **Tool Registry**：提供受控、带 Schema 的工具目录。
- **Model Gateway**：统一调用云端或本地模型。
- **Artifact Store**：持久化输入引用、结构化产物、版本和运行记录。

这些是逻辑职责。MVP 可以在同一个桌面应用进程或后台服务中实现，不必一开始就部署成多个微服务。

## 3. 专业 Agent 分工

| Agent | 核心职责 | 主要产物 |
|---|---|---|
| Topic Agent | 发现选题机会、评估价值、提出切入角度 | TopicBrief |
| Research Agent | 搜集资料、核验事实、整理证据与时间线 | ResearchPack |
| Script Agent | 组织叙事、形成观点表达、生成旁白和镜头需求 | ScriptDocument |
| Asset Agent | 检索、分析和匹配视频/图片/音频素材 | AssetMatchSet |
| Audio Agent | 设计配音、音乐、音效和混音方案 | AudioPlan |
| Editing Agent | 组织镜头、生成和修改时间线 | TimelineDocument |
| Quality Agent | 检查事实、叙事、镜头、节奏、音频与风险 | QualityReport |

Agent 是逻辑角色，不要求一个角色绑定一个固定模型。一个 Agent 可以按任务选择不同模型；多个 Agent 也可以共享同一个模型服务。

### 3.1 Agent 职责边界

- Topic Agent 可以提出研究问题，但不负责把未经核验的信息当作事实。
- Research Agent 负责证据和来源，不替创作者决定最终观点。
- Script Agent 负责把已确认的材料组织成叙事，不得编造来源或事实。
- Asset Agent 负责候选素材和匹配理由，不擅自认定素材拥有使用授权。
- Audio Agent 负责生成方案和音频产物，不默认克隆未经授权的声音。
- Editing Agent 负责时间线结构，不直接覆盖原始素材。
- Quality Agent 提供问题、证据和建议，不替代创作者最终审美判断。

## 4. Agent Contract：统一输入输出协议

每个 Agent 必须声明：

- agent_id、版本和职责说明。
- 输入 Schema 与输出 Schema。
- 可用工具列表及权限级别。
- 可读取的上下文类型。
- 模型能力要求与预算约束。
- 超时、重试和最大工具调用次数。
- 完成条件与失败分类。

一次运行可抽象为：

```json
{
  "agent_run_id": "run_xxx",
  "project_id": "project_xxx",
  "agent_id": "script_agent",
  "agent_version": "0.1.0",
  "input_refs": ["artifact_topic_x", "artifact_research_y"],
  "context_policy": "script_context_v1",
  "output_schema": "ScriptDocument@1",
  "status": "running"
}
```

这是概念示例，不是最终 API。生产实现应使用正式 ID 生成策略和严格 Schema 校验。

### 4.1 结构化产物

产物统一包含元数据：

- artifact_id
- project_id
- artifact_kind
- schema_version
- created_by（Agent 或用户）
- created_at
- input_refs
- content
- status / review_state

典型产物：
- TopicBrief：候选主题、受众价值、切入角度、风险和评分依据。
- ResearchPack：主张、证据、来源、时间线、争议点和未解决问题。
- ScriptDocument：段落、旁白、画面意图、情绪目标和版本。
- AssetMatchSet：素材引用、起止时间、匹配理由和置信信息。
- AudioPlan：声音角色、配音参数、音乐/音效提示和混音目标。
- TimelineDocument：轨道、片段、时间基准、素材引用和剪辑参数。
- QualityReport：问题严重度、证据位置、影响范围和修复建议。

Agent 之间传递 artifact_id / 引用，而不是把完整历史对话不断复制给下一个 Agent。需要内容时由 Context Builder 读取对应版本。

## 5. Agent Runtime 执行循环

一次 Agent Run 建议遵循有限、可持久化的执行循环：

1. **接收任务**：校验 Agent、Project、输入引用和输出 Schema。
2. **组装上下文**：根据 Context Policy 获取项目资料、用户偏好和上游产物。
3. **生成计划**：形成有限步骤或直接处理；复杂任务可先输出结构化计划。
4. **模型推理**：通过 Model Gateway 请求模型。
5. **工具请求**：解析模型提出的工具调用，验证 Schema、权限、预算和调用次数。
6. **执行工具**：通过 Tool Registry 执行，持久化请求与结果。
7. **继续推理**：将工具结果作为结构化观察返回模型；达到停止条件或预算上限时结束。
8. **校验产物**：执行 JSON Schema、业务规则和引用完整性校验。
9. **保存结果**：写入 Artifact Store，关联输入、工具和模型版本。
10. **报告状态**：通知 Workflow Orchestrator，由其决定下一节点或等待用户审批。

必须设置硬限制：
- 最大模型轮数。
- 最大工具调用次数。
- 最大运行时长。
- Token / 费用预算（供应商可提供时）。
- 单工具超时与重试次数。
- 最大输出大小。

达到限制时应返回明确的 partial / blocked / failed 状态，不允许无限循环。

## 6. Workflow：Agent 如何协作

Agent 之间不直接任意互相调用。由 Workflow Orchestrator 维护流程依赖、执行顺序和分支。

### 6.1 标准创作工作流

```mermaid
flowchart TD
  A[Creator Idea] --> B[Topic Agent]
  B --> C{Creator approves angle?}
  C -->|No| B
  C -->|Yes| D[Research Agent]
  D --> E{Research accepted?}
  E -->|Need more evidence| D
  E -->|Yes| F[Script Agent]
  F --> G{Script approved?}
  G -->|Revise| F
  G -->|Yes| H[Asset Agent]
  H --> I[Audio Agent]
  H --> J[Editing Agent]
  I --> J
  J --> K[Quality Agent]
  K --> L{Creator review}
  L -->|Revise| F
  L -->|Approve| M[Export]
```

这只是标准流程模板。实际项目允许跳过、回退或局部重跑，例如用户手动提供脚本后可从 Asset Agent 开始。

### 6.2 节点定义

每个 Workflow Node 至少包含：
- node_id、node_type、agent_id（如适用）。
- depends_on：前置节点。
- input_mapping：输入产物映射。
- output_contract：预期产物类型与 Schema。
- retry_policy：重试条件和次数。
- approval_policy：是否需要审批。
- timeout / budget。
- on_success / on_failure：后续分支。

### 6.3 局部重跑与版本失效

重跑某个节点时：
- 保留旧运行记录与旧产物，不做静默覆盖。
- 创建新的 AgentRun 和 Artifact 版本。
- 标记依赖旧产物的下游节点为 stale（待复核/可能失效）。
- 由工作流决定只重跑受影响节点，不默认重做整个项目。
- 用户手动编辑的内容应作为独立版本保留，不能被 Agent 重跑覆盖。

## 7. Context Builder：项目上下文与创作者大脑

共享项目上下文不等于把项目全部资料塞进每次 Prompt。Context Builder 应根据 Agent 角色和当前任务按需检索。

### 7.1 上下文分层

1. **任务上下文**：当前目标、约束、输入和完成条件。
2. **项目上下文**：项目简介、目标受众、平台、选题和已确认观点。
3. **上游产物**：研究资料包、脚本版本、素材匹配和时间线等相关结果。
4. **创作者偏好**：明确偏好、作品档案、反馈记录和可修正推断。
5. **外部证据**：研究来源、素材元数据和引用片段。

### 7.2 上下文规则

- 只提供当前任务必要的信息，避免无关历史污染。
- 明确区分用户确认、Agent 推断和外部来源。
- 冲突时优先采用用户当前明确指令，并提示与长期偏好的差异。
- 每次运行记录使用了哪些上下文引用及其版本。
- 超出上下文窗口时进行检索和摘要，但保留原始引用可回查。
- 不能将模型生成的猜测自动写入用户的明确偏好。

### 7.3 创作者反馈闭环

用户对脚本、镜头、节奏或配音的修改可以形成反馈记录：
- 用户明确说出的偏好可写入明确偏好。
- 从反复修改中推断的偏好必须标注为推断，并允许确认、修改或关闭。
- 单次修改不应自动上升为长期规则。
- 每条偏好应记录来源、时间、适用范围和可信状态。

## 8. Tool System：工具注册、权限和执行

Agent 通过 Tool Registry 调用工具，不允许直接访问任意文件路径、Shell 或数据库。

工具分组：
- Project Tools：读取项目、创建产物、更新项目状态。
- Research Tools：网页搜索、打开来源、提取证据。
- Asset Tools：素材检索、字幕查询、镜头分析。
- Media Tools：探测、抽帧、转码、渲染。
- Audio Tools：ASR、TTS、分离、混音。
- Editing Tools：读取/写入内部时间线、生成预览。
- Creator Tools：读取偏好、提交反馈、请求审批。

工具声明：
- tool_id、版本和说明。
- input_schema / output_schema。
- 所需权限、影响等级和项目范围。
- 是否幂等、是否支持取消。
- 超时、重试与资源限制。
- 运行日志和产物引用。

### 8.1 风险分级

| 等级 | 示例 | 默认策略 |
|---|---|---|
| 低 | 查询项目、搜索素材、生成新草稿 | 在已授权范围内自动执行 |
| 中 | 批量改名、移动文件、修改时间线 | 需要明确授权，并提供预览/撤销能力 |
| 高 | 删除源文件、覆盖文件、发布内容、付费操作 | 每次执行前必须确认 |

权限应遵循最小化原则：Agent 只获得当前任务所需工具和项目范围，不继承其他 Agent 的全部权限。

## 9. 人工审批与交互

审批不是流程结束时的一次总确认，而是嵌入工作流的显式节点。

建议审批节点：
- 选题角度与观点方向。
- 研究中的关键事实、争议和证据不足。
- 脚本结构、核心表达和旁白。
- 素材适用性及授权风险。
- 声音克隆、配音和音乐选择。
- 时间线预览、关键剪辑决策。
- 最终导出或发布。

审批请求应包含：
- Agent 建议执行什么。
- 为什么建议执行、依据哪些产物/来源。
- 影响范围、风险等级和可逆性。
- 预览或差异。
- 用户可选的批准、拒绝、修改后重试。

审批结果应持久化。拒绝时记录原因，并将原因反馈给当前工作流；不得通过重新发起同一工具调用绕过拒绝。

## 10. 状态、失败与恢复

AgentRun 状态建议：
- queued
- preparing_context
- running
- waiting_tool
- waiting_approval
- validating
- succeeded
- partial
- failed
- cancel_requested
- cancelled
- interrupted

失败分类：
- 输入无效 / Schema 不匹配。
- 模型不可用 / 超时 / 限流。
- 工具失败 / 权限拒绝。
- 预算或调用次数耗尽。
- 产物校验失败。
- 用户拒绝审批。
- 应用退出或进程崩溃。

恢复规则：
- 所有重要状态变化先持久化，再通知 UI。
- 工具调用使用幂等键或执行记录，避免重试造成重复副作用。
- 可恢复步骤从最近的有效检查点继续。
- 不可恢复的运行标记为 interrupted，展示明确恢复选项。
- 已生成的产物保留，不因后续步骤失败而丢失。
- 取消任务时向正在执行的工具传播取消信号，并记录无法立即取消的原因。

## 11. 可观测性与评估

每次 AgentRun 至少记录：
- run_id、workflow_run_id、project_id、agent_id 与版本。
- 输入/上下文引用及版本。
- 模型供应商、模型 ID、提示词版本和参数。
- 工具调用、权限判断、审批结果。
- 开始/结束时间、耗时、状态、重试次数。
- Token、费用和资源消耗（可获得时）。
- 输出 Artifact ID、Schema 校验结果和错误分类。

### 11.1 Agent 质量评估

不能只用“回答看起来不错”作为质量标准。应建立任务级评估集：
- Topic：选题是否具体、有受众价值、有可研究空间。
- Research：主张是否有证据支持，引用是否准确，是否标明不确定性。
- Script：叙事是否清楚、观点是否连贯、镜头需求是否可执行。
- Asset：素材是否符合语义、时间段是否准确、匹配理由是否充分。
- Audio：音质、发音、情绪和混音是否符合要求。
- Editing：时间线是否有效、节奏是否服务叙事、素材是否正确。
- Quality：问题检出率、误报率和建议可执行性。

用户修改与反馈可作为评估样本，但必须去除不必要的个人信息，并区分明确评价与系统推断。

## 12. MVP 实施策略

MVP 不做复杂的 Agent 自主群聊，也不追求所有 Agent 同时运行。

建议按以下顺序实现：

### 阶段 A：Agent Runtime 基础
- Agent Contract 与 JSON Schema 校验。
- AgentRun / ToolCall / Artifact 的持久化。
- Model Gateway 最小接入。
- Tool Registry 与权限检查。
- 最大轮数、超时、预算和日志。

### 阶段 B：最小创作工作流
- Topic Agent → Research Agent → Script Agent。
- 每一步产生可检查、可编辑的结构化产物。
- 用户可批准、修改、拒绝和局部重跑。
- 下游节点能识别上游产物版本变化。

### 阶段 C：接入素材与剪辑
- Asset Agent 检索现有素材库。
- Editing Agent 输出内部 TimelineDocument。
- Media Pipeline 生成可预览初稿。
- Quality Agent 输出带时间位置的问题报告。

### MVP 验收标准
- Agent 不依赖隐式聊天历史传递关键数据。
- 任意一次运行能追溯输入、上下文、模型、工具和产物。
- Schema 错误或工具失败不会静默污染项目数据。
- 用户拒绝审批后，相关动作不能继续执行。
- 单个 Agent 可独立重跑，旧产物和人工修改可恢复。
- 应用重启后可识别中断任务并给出恢复选项。
- 从选题到剪辑初稿的流程能被用户观察、干预和复核。

## 13. 待验证问题

- Agent Runtime 是自建轻量循环，还是采用现有 Agent 框架作为内部实现。
- Workflow Orchestrator 是否需要引入专用持久化工作流引擎。
- 不同模型的工具调用协议如何归一化。
- Context Builder 的检索、摘要和版本策略。
- 多模态模型处理长视频/大量帧的成本和性能。
- Agent 评估集如何从真实创作反馈中逐步建立。
- 是否允许用户创建自定义 Agent，以及自定义工具的权限边界。

这些问题在原型验证前保持开放。优先保证运行可控、产物可靠和用户可干预，再逐步增加自主性。
