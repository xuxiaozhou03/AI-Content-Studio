# 开源项目调研与核心模块复用计划

> 调研日期：2026-12-31  
> 状态：第一轮技术调研；已形成候选优先级，尚未完成逐仓库代码审计、模型权重审查和性能基准。  
> 核心策略：**研究并吸收开源项目的核心模块，再围绕 AI Content Studio 的产品目标进行个性化改造。** 不是把多个独立应用简单拼装，也不是把所有项目都作为运行时依赖。

## 1. 调研结论

AI Content Studio 应建立自己的统一产品架构和数据模型，从开源项目中按模块吸收能力：

1. **Captae**：媒体资产库、媒体预处理、字幕/镜头索引、视觉语义检索、MCP 工具和 Agent 可读取的素材上下文。
2. **OpenCut**：剪辑引擎、项目/时间线模型、编辑命令、撤销历史、预览与渲染，以及未来面向 Agent 的 Editor API / MCP / Headless 能力。
3. **QCut**：当前已公开的结构化 CLI、Agent 插件、编辑器控制、媒体分析、任务执行和可验证的 Agent 编辑循环。
4. **OpenChatCut**：Agent 与人共享同一套真实时间线操作能力、proposal/command layer、MCP、版本和可编辑工程。
5. **OpenVideo**：可读写的 JSON EDL、片段级内容日志、Highlight 检索与基于结构化数据的 Agent 编辑。
6. **OpenMontage**：从研究、提案、脚本、分镜/场景规划、素材、剪辑到合成的端到端 Pipeline、Skills、质量门禁和审批节点。
7. **专项媒体项目**：TransNetV2 / PySceneDetect、SigLIP 2、WhisperX、UMT、LAION Aesthetic Predictor、Demucs 等，分别提供镜头切分、画面语义、字幕时间戳、高光/片段定位、静态画面美学和音源分离能力。

最终沉淀为 Studio 自己的 Asset Intelligence、Agent Runtime、Editing Core、Timeline Schema、Creator Brain 和 Quality Evaluation，而不是让产品依赖某个项目的 UI 或内部数据结构。

## 2. 重点项目拆解

### 2.1 Captae：Agent 可理解的媒体资产库

仓库：[sol1560/Captae](https://github.com/sol1560/Captae)  
设计说明：[docs/DESIGN.md](https://github.com/sol1560/Captae/blob/main/docs/DESIGN.md)  
Agent Skill：[skills/captae/SKILL.md](https://github.com/sol1560/Captae/blob/main/skills/captae/SKILL.md)  
许可证：AGPL-3.0-or-later（Captae 自身代码）；第三方工具和模型各自有许可证。

**正确定位**：Captae 不只是下载器。它是一套本地媒体获取、媒体资产管理、媒体预处理、字幕/画面检索和 Agent 工具接口系统。下载只是媒体进入资产库的一种入口。

**值得研究和吸收的模块：**

- Rust Core：把桌面端、CLI、浏览器扩展、HTTP API、MCP 统一接到同一核心逻辑。
- Asset Library：稳定 asset_id、来源信息、文件元数据、派生文件、标签、分类和本地检索。
- Media Pipeline：yt-dlp / aria2 / M3U8 获取，FFmpeg / ffprobe 转换和探测，字幕提取/ASR，关键帧生成。
- Transcript Search：SQLite + FTS5，按说话内容检索素材并返回时间位置。
- Visual Search：SigLIP 2 图文双塔向量；视频按镜头抽代表帧，长镜头额外采样；向量归一化、量化后本地索引；自然语言查询返回素材与时间点。
- MCP Tools：library_query、search_cues、search_frames、get_cues、share_video、trim 等工具，让 Agent 能查询、理解、定位和操作素材。
- MCP Prompts / Resources：提供 analyze_shots、structure、key_points、find_clips 等任务模板；将视频转成带时间戳字幕和关键帧的上下文资源供 Agent 分析。
- 可观测和权限：MCP 工具开关、调用记录、后台索引状态、可暂停/恢复任务、本机 IPC token 与 URL 安全边界。

**关于“Agent 理解后存储”的准确区分：**

Captae 会持久化素材记录、字幕/时间戳、关键帧及视觉向量索引，使 Agent 能通过工具反复检索素材；调用 share_video 时还会生成供 Agent 阅读的 transcript + keyframes 上下文。MCP Prompt 会让外部 Agent 根据关键帧和字幕进一步分析镜头、结构、观点和可剪片段。

因此它具备“把视频转成 Agent 可读取、可检索的资产”的关键机制，但不能把它误解为每条视频都已自动生成并永久保存完整的自然语言视频理解报告或完整语义知识图谱。Studio 应把**机器索引层**和**Agent 理解产物层**分开存储、版本化和持续补充。

**Studio 个性化方向：**

- 将 Captae 的通用 Asset 扩展为 Asset → MediaVersion → Shot → Frame → TranscriptSegment → SemanticAnnotation 的关联模型。
- 为每个 Shot 保存镜头边界、代表帧、字幕范围、视觉向量、主体/动作/场景描述、景别、机位、运镜线索、情绪/叙事功能和置信度。
- 增加“精彩度”和“镜头语言”维度，但不混为一个分数；根据当前脚本段落和创作意图动态调整权重。
- Agent 分析结果保存为可追溯的结构化 Artifact，记录模型、提示词、证据帧和时间范围；允许重新分析、修正和人工确认。
- 外部素材下载是重要入口，但核心资产价值来自下载后的结构化理解、索引、检索和跨项目复用。

**复用判断**：架构和数据流高度值得学习；算法和工具调用可按许可证及依赖拆分情况选择复用。Captae 自身 AGPL-3.0-or-later，若直接复制或形成受其许可约束的衍生作品，可能对分发和网络服务源码义务产生影响。未完成法律评估前，不直接把 Captae 核心代码并入 Studio；先以独立进程/协议隔离做技术验证，或依据其公开行为自行实现兼容能力。独立进程隔离不自动等于规避许可证义务，需专业审查。

### 2.2 OpenCut：Agent 驱动剪辑引擎的首选研究对象

仓库：[OpenCut-app/OpenCut](https://github.com/OpenCut-app/OpenCut)  
旧版：[OpenCut-app/opencut-classic](https://github.com/OpenCut-app/opencut-classic)（已归档）  
许可证：MIT。

**目标定位**：Studio 的剪辑操作应该由 Agent 执行。用户主要描述创作意图、查看进度、审核和反馈，不应被迫亲自完成添加素材、移动片段、剪切、字幕、音频和转场等逐项操作。

**OpenCut 值得研究的核心：**

- Engine Core 与 UI 解耦：把项目状态和剪辑逻辑从 React UI 中拆出。
- Canonical Project / Timeline Schema：统一表达项目、轨道、片段、效果和媒体引用。
- Typed Editor API：通过明确的命令完成 addTrack、insertElement、move、trim、split、ripple、effects、keyframes、history、render 等操作。
- Undo / Redo 与 Batch：Agent 一次编辑可以作为事务或批次提交、回滚。
- Media / Render / Playback：媒体导入、预览、导出、渲染状态。
- Plugin API / MCP / Headless：为外部 Agent 和自动化执行提供稳定接口。
- 跨平台 Rust Core：让编辑核心不绑定单一 UI。

**当前成熟度判断：**

OpenCut 主仓库 README 仍将 Editor API、插件系统、MCP Server、Headless 和 Scripting 列为重写方向/即将到来的能力；其 M1 里程碑 issue 已关闭，并详细描述了 Rust Engine Core、9 个 Editor API 模块和 64 个操作。但“里程碑 issue 关闭”不等于这些能力已在当前稳定发行版完整可用。必须对当前主分支做真实构建、API 调用和项目往返测试。

旧版 opencut-classic 已归档，不应作为长期自动化核心依赖。

**Studio 个性化方向：**

- OpenCut 是首选剪辑执行引擎方向；Agent 通过受控 Editor API / MCP / CLI 或适配层调用真实编辑操作。
- Studio 自己拥有创作意图、脚本、ShotRequest、音频计划、版权元数据、Agent 决策记录和工作流状态。
- Agent 生成 EditingPlan，再转成 OpenCut 的真实工程操作；操作必须可验证、可撤销、可重放。
- 编辑器 UI 主要是时间线可视化、播放预览、人工检查和必要的手动微调，不是默认要求人来执行每一步。
- 每次 Agent 修改要有操作日志、diff、预览、undo/redo 和局部重生成能力。
- 研究 OpenCut 内部模块时优先找可独立复用的 Rust Core、Schema、命令和渲染模块；避免复制 UI 后再用视觉自动化模拟鼠标。

### 2.3 QCut：当前 Agent 操作剪辑器的强参考

仓库：[Quriosity-agent/qcut](https://github.com/Quriosity-agent/qcut)  
许可证：MIT（仓库包含 qcut/LICENSE）。

QCut README 当前公开了结构化 CLI：286 个命令、14 组，命令支持 JSON 输出；Agent 插件可控制正在运行的桌面编辑器。能力覆盖项目/素材/轨道/时间线/导出、转录、场景分析、自动剪辑、媒体生成和 compose manifest。

**重点研究：**

- CLI schema / --help --json：如何让 Agent 发现能力和参数，而不是依赖自然语言猜命令。
- Editor control：通过结构化命令检查项目、操作时间线、生成字幕和导出。
- Analyze / Edit / Compose：将分析、剪辑操作、组合式编辑拆分为工具域。
- Async job：长任务返回 job ID，Agent 轮询状态；支持取消和诊断。
- Agent Plugins：同一套命令和 Skill 被不同 Agent 客户端复用。
- Compose manifest：先 plan / validate，再 apply / render，适合借鉴为 Studio 的编辑事务。

**Studio 个性化方向**：借鉴其结构化 CLI、命令发现、异步任务、Agent 插件和可验证操作；把 QCut 的功能分组映射成 Studio 自己的 Tool Registry 和 Editing API。QCut 是 OpenCut 的重要对照实现，不取代用户已确认的 OpenCut 优先路线。

### 2.4 OpenChatCut：Agent 与真实时间线共享同一套能力

仓库：[jeongpiano/openchatcut](https://github.com/jeongpiano/openchatcut)  
许可证：AGPL-3.0-or-later。

**值得研究：**

- Agent Skills + MCP 与真实编辑核心共用工具。
- 编辑操作落到真实轨道、片段、字幕、转场、效果和关键帧，而不是生成不可编辑的最终视频。
- 命令层、proposal-based edits、撤销/重做和项目版本。
- Remotion Preview / Rendering、FFmpeg / FCPXML / SRT 输出。
- 多轨道、字幕与逐词转录联动、WebGL 特效和 Motion Graphics。

**Studio 个性化方向**：研究它的 Agent 工具边界、编辑提案、编辑事务和真实时间线修改闭环。AGPL 许可需要重点评估；默认只借鉴架构和交互，不直接复制核心代码，除非项目明确接受相应许可义务。

### 2.5 OpenVideo：Agent-friendly JSON EDL 与素材理解

仓库：[clawnify/OpenVideo](https://github.com/clawnify/OpenVideo)  
许可证：MIT。

**值得研究：**

- 用普通 JSON 表达 EDL，Agent 可以读取和修改同一份工程。
- 主轨、Overlay、Audio Track 的简化数据模型。
- 素材入库时生成片段级日志：画面内容、可用台词及时间、可切换 B-roll、屏幕文字。
- Highlights 搜索按用户目标分别保存结果，给出分数和理由，避免同一片段重复入选。
- 从长视频生成独立短视频，并保留时间范围和导出能力。

**Studio 个性化方向**：借鉴 JSON EDL 的可读性、素材日志和 Highlight 检索机制；Studio 的时间线仍需支持更完整的多轨道、精确 timebase、效果和版本历史。

### 2.6 OpenMontage：端到端 Agent 制作流水线

仓库：[OpenMontage-desktop/OpenMontage](https://github.com/OpenMontage-desktop/OpenMontage)  
许可证：MIT。

**值得研究：**

- Pipeline：research → proposal → script → scene_plan → assets → edit → compose。
- 每个阶段使用独立 director skill，定义任务、工具、审核标准和成功门禁。
- 工具注册、YAML Pipeline Manifest、可复用 Skills 和创作知识文件。
- 研究阶段将网络信息、观众问题和视觉参考组织成带来源的 Research Brief。
- 资产生成前的人工审批、预算控制和决策审计。
- 渲染前后质量门禁：媒体探测、黑帧/叠层检查、音频静音/削波、字幕和交付要求验证。

**Studio 个性化方向**：借鉴它的阶段化 Pipeline、Skill / Tool 分离、审批点和质量门禁；但 Studio 重点是观点表达、外部真实素材检索、创作者长期偏好和高级自动剪辑，而不是优先围绕生成式素材制作。

## 3. 专项媒体能力项目

| 项目 | 主要能力 | Studio 可吸收模块 | 许可证/风险 |
|---|---|---|---|
| [TransNetV2](https://github.com/soCzech/TransNetV2) | 神经网络镜头边界检测 | Shot boundary detection | MIT；需在目标视频类型上评估漏切/过切 |
| [PySceneDetect](https://github.com/Breakthrough/PySceneDetect) | 内容变化/阈值/渐变等镜头检测，可用 Python API | 传统镜头切分基线、快速 fallback | BSD-3-Clause |
| [SigLIP 2](https://github.com/google-research/big_vision) | 图文语义对齐、图文向量 | 文本搜画面、镜头语义索引 | 原始模型/代码许可证与第三方 ONNX 转换物必须分开核验 |
| [WhisperX](https://github.com/m-bain/whisperX) | ASR、词级时间戳、说话人分离 | 逐词字幕、口播对齐、文本剪辑 | BSD-2-Clause；模型和依赖另审 |
| [UMT](https://github.com/TencentARC/UMT) | 视频片段检索与 Highlight Detection | 查询驱动的片段定位、高光排序实验 | 仓库许可证为腾讯定制 BSD 风格条款；需检查模型/数据和 CUDA 环境 |
| [LAION Aesthetic Predictor](https://github.com/LAION-AI/aesthetic-predictor) | 静态图像美学评分 | 代表帧视觉吸引力特征 | MIT；不是视频镜头语言模型 |
| [Demucs](https://github.com/facebookresearch/demucs) | 人声/伴奏/乐器分离 | 音轨分离与音频处理实验 | MIT，但上游仓库已于 2025-01-01 归档，需评估替代维护分支 |

**重要边界：** 镜头切分、图像美学、语义检索、高光检测、动作理解和叙事理解是不同问题。不能把单张代表帧的美学分数当作镜头精彩度，也不能把向量相似度当作视频完整理解。Studio 应将各项结果保存为独立信号，再由任务目标和 Agent 综合判断。

## 4. 核心模块吸收矩阵

| Studio 自有模块 | 主要参考项目 | 吸收重点 | Studio 必须个性化的部分 |
|---|---|---|---|
| Asset Acquisition & Library | Captae | 获取适配器、资产入库、元数据、派生文件、后台任务 | 来源授权、素材溯源、跨项目复用 |
| Asset Intelligence | Captae、OpenVideo、TransNetV2、PySceneDetect、SigLIP 2、WhisperX | 镜头切分、关键帧、向量、字幕、片段日志 | 镜头语言、精彩度、脚本适配、证据化描述 |
| Agent Media Tools | Captae、QCut | MCP / CLI 工具、工具发现、异步任务 | 统一 Tool Registry、权限、Artifact 引用 |
| Topic & Research Workflow | OpenMontage | research/proposal 阶段、来源组织、审批 | 创作者定位、受众、观点差异化、反证 |
| Script & Story Design | OpenMontage | script / scene_plan 阶段结构 | 观点论证、叙事节奏、口语表达和视觉请求 |
| Editing Core | OpenCut、QCut、OpenChatCut | 项目模型、命令层、编辑 API、历史、渲染 | Agent 驱动高级自动剪辑、可撤销修改、创作者审美 |
| Editing Plan / EDL | OpenCut、OpenVideo | 结构化时间线和机器可读编辑意图 | 精确时间基准、脚本/镜头/音频/权利引用 |
| Audio | WhisperX、Demucs、TTS 项目 | 词级对齐、分轨、语音生成 | 创作者声音偏好、配音授权、混音策略 |
| Quality System | OpenMontage、QCut | preflight、post-render 检查、结构化 finding | 事实/观点、镜头叙事、版权、品牌风格的联合验收 |

## 5. 复用策略：不是所有项目都采用同一种方式

对每个候选项目和模块，按以下四种方式做决策：

1. **直接复用代码**：许可证允许、模块边界清晰、维护成本可接受，且能通过适配层融入 Studio。
2. **Fork 后个性化**：上游项目结构与目标能力高度匹配，Studio 有能力维护分支，并接受上游变更合并成本。
3. **独立模块化移植**：只提取可独立的算法/数据结构/执行模块，保留必要版权和许可证文件，替换与 Studio 冲突的 UI、状态管理和产品逻辑。
4. **只借鉴设计并重新实现**：许可证风险较高、模块耦合严重、项目状态不成熟或无法安全分离时采用。

**不采用“复制整个仓库然后改 UI”的默认策略。** 应先做模块边界分析、依赖树审查、许可证扫描、最小 PoC 和基准测试，再决定复用深度。

### 许可证初筛

- MIT / BSD：通常更适合直接复用，但仍须保留版权和许可证声明，并检查依赖、模型、字体和媒体资源的单独许可。
- AGPL：Captae 与 OpenChatCut 均为 AGPL-3.0-or-later。直接复制、修改、组合或以网络服务方式提供时可能触发源码提供等义务；必须由项目明确商业/开源策略后再决定。
- 模型权重和训练数据：不能只看 GitHub 源码 LICENSE。需要单独核对权重、转换版、训练数据、推理依赖和商业使用条款。
- 外部媒体：可下载不等于可用于商业视频；素材资产必须保留来源、许可、作者、获取时间、用途限制和证据。

## 6. 建议的研究与 PoC 顺序

### P0：决定产品技术底座
1. **OpenCut**：真实构建当前主分支；创建项目；通过程序化接口添加轨道/片段、trim、split、move、effect；undo/redo；保存/重新打开；预览/导出。记录哪些能力已实现、哪些仅在 roadmap。
2. **Captae**：复核资产 schema、字幕索引、SigLIP 画面索引、MCP tools/resources、后台索引队列；评估 AGPL 隔离与自实现边界。
3. **QCut**：实际安装运行 CLI，验证 Agent 读取项目、编辑时间线、执行异步任务、导出、错误恢复的完整流程；用作 OpenCut Agent 控制能力的对照基准。

### P1：建立核心素材理解
4. TransNetV2 vs PySceneDetect：在同一组真实素材上比较切分准确率、速度、过切和漏切。
5. SigLIP 2：测试中文/英文自然语言搜画面、不同镜头类型和长镜头抽帧策略。
6. WhisperX：比较字幕准确率、词级时间戳、说话人识别和资源占用。
7. OpenVideo：验证片段级日志和 Highlight 搜索是否可移植到 Asset Intelligence。
8. UMT：先确认预训练权重、数据集、CUDA 依赖和许可证，再决定是否做实验。

### P2：把生产流程变成 Agent Pipeline
9. OpenMontage：提取 pipeline manifest、stage skill、审批、预算和质量门禁设计。
10. OpenChatCut：研究共享编辑命令层、proposal/undo、MCP 和真实时间线编辑闭环；先不复制 AGPL 代码。
11. Audio 项目：再选定 TTS、ASR、分离和混音的可用组合。

## 7. 每个项目的标准研究交付物

每个仓库必须输出：
- 仓库、commit/tag、最后活跃情况、许可证和依赖许可证。
- 项目定位、架构图、关键目录、核心模块边界。
- 关键数据结构和 API/CLI/MCP 契约。
- 本地运行步骤、平台支持、硬件/模型需求。
- 可直接复用的代码、需改造的代码、只借鉴的设计。
- 许可证/模型权重/素材授权风险。
- Studio 的个性化设计和接口映射。
- 最小 PoC、性能指标、验收结果和采用结论。

**研究产出不是“项目介绍合集”，而是 Studio 的核心模块复用清单、架构映射和 PoC 验收结果。**


---

# 成熟创作者方法研究（合并版）

## 研究目的

为 Topic、Script、Editing 和 Audio 提炼可迁移的创作方法，提升从观点到视听成片的表达质量。研究对象可以包括用户指定的博主，也应覆盖多个不同风格的成熟创作者；目标是理解方法，不是复制某个创作者的脚本、措辞或可识别作品。

## 拆解维度

- **选题与观点**：如何发现值得讨论的问题、建立独特角度和观众承诺。
- **开场**：钩子、冲突、悬念、具体场景和信息承诺。
- **叙事与论证**：结构、信息释放顺序、证据、案例、反例、转折和结论。
- **语言表达**：口语化、句长变化、比喻、幽默、情绪和停顿。
- **镜头语言**：景别、构图、运动、主体关系、资料画面、象征画面和视觉对比。
- **剪辑节奏**：镜头时长、切点、留白、重复、音乐节拍和情绪推进。
- **声音设计**：旁白语气、音乐进入/退出、音效强调、环境声和混音。
- **结尾与受众**：如何兑现开场承诺、留下观点、促进讨论和形成系列内容。

## 研究方法与产物

1. 选择公开可访问且具有代表性的作品，记录来源和观察时间码。
2. 对作品进行段落/镜头级拆解，记录“做了什么、为什么有效、适用什么情境”。
3. 区分通用方法、垂类惯例和创作者个人表达特征。
4. 形成可组合的方法卡片：适用场景、执行步骤、反例、风险和证据。
5. 用新脚本和实际剪辑任务做对照测试，评估是否改善观看体验和表达清晰度。
6. 由创作者确认后，才将方法纳入长期创作偏好；推断不得伪装成用户明确偏好。

## 标准拆解记录

每个样本记录：作品信息与来源、主题/受众、核心观点、开场策略、叙事结构、证据组织、视觉段落、镜头选择、节奏与声音、结尾方式、可迁移方法、不可照搬特征、局限和置信度。

研究结论应转化为 Agent 可调用的创作策略，而不是只形成博主介绍文章。
