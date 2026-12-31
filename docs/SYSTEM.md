# 系统设计：Agent 创作决策与代码化视频生产

> 原则：不依赖图形化剪辑器。Agent 决定“剪什么、为什么、怎样剪”；Studio 的媒体执行层负责可靠处理和渲染。

## 1. 总体架构

```mermaid
flowchart TD
  A[创作简报 / 观点] --> B[Topic & Research]
  B --> C[Script：叙事脚本]
  C --> D[Visual Plan：镜头需求]
  D --> E[Asset：素材检索与镜头理解]
  E --> F[Editing Planner：剪辑决策]
  C --> G[Audio：配音与声音设计]
  F --> H[Composition / Timeline Schema]
  G --> H
  H --> I[Media Compiler]
  I --> J[FFmpeg Render Pipeline]
  J --> K[Quality：成片检测]
  K -->|局部返工| F
  K -->|脚本/素材问题| C
  K --> L[创作者审核与交付]
```

优先采用模块化单体。所有 Agent 共用统一 Runtime、工具注册、工作流状态、权限和产物版本管理。

## 2. 七个 Agent

| Agent | 责任 | 主要产物 |
|---|---|---|
| Topic | 选题、受众价值、差异化角度、核心观点 | TopicBrief |
| Research | 资料搜集、事实核验、证据/反例/来源 | ResearchPack |
| Script | 论证、叙事结构、旁白、情绪曲线和视觉规划 | ScriptDocument |
| Asset | 素材获取/登记、字幕与画面理解、镜头检索和匹配 | ShotCatalog / AssetMatchSet |
| Audio | 配音、对齐、音乐/音效计划、混音 | AudioPlan / AudioAssets |
| Editing | 镜头选择、加工、剪辑节奏、合成决策 | EditingPlan / Composition |
| Quality | 内容、叙事、镜头、声音、技术和权利检查 | QualityReport |

七个角色不是七个独立应用。通过结构化产物传递上下文，允许局部重跑、版本比较和人工锁定。

## 3. 脚本是视听生产蓝图

ScriptDocument 每个 Beat 包含旁白文本、段落目的、核心主张和证据；叙事功能（钩子、铺垫、解释、冲突、转折、总结）；情绪目标、信息密度和预估时长；画面表达意图；一个或多个 ShotRequest；以及 SoundCue。

ShotRequest 描述镜头要完成的表达任务，包括主体、动作、地点/时代、构图、景别、运动、情绪、真实性要求、搜索线索和替代方案。它不只是关键词，也不应过早绑定某一个素材。

## 4. Asset：让素材可被脚本调用

素材以外部获取/下载和本地导入为入口：

1. 登记来源、作者、获取时间、许可和用途限制。
2. 媒体探测：时长、帧率、分辨率、编码、音轨和代理文件。
3. ASR/字幕、时间码、镜头边界、关键帧、全文和视觉向量索引。
4. 镜头分析：主体、动作、场景、景别、运动、构图、画面质量和可用区间。
5. 按需多模态分析，形成带模型版本、置信度和证据的语义描述。
6. 对 ShotRequest 检索多个候选片段，返回时间范围、匹配理由、风险和替代镜头。

机器索引不等于完整视频理解。索引数据、模型分析结果和人工确认信息分层保存。素材库服务于创作任务，不成为产品主流程。

## 5. Editing Planner：真正做出剪辑决策

Editing Agent 不操作 GUI，也不直接拼任意 Shell 命令。它输出结构化 EditingPlan，决定：

- 叙事组织：镜头顺序、信息揭示、铺垫、对比和转折。
- 镜头语言：景别、视角、构图、运动、主体关系和视觉变化。
- 时间节奏：镜头时长、切点、动作点、语句重音、停顿和音乐节拍。
- 镜头加工：源入出点、裁切、缩放、位置、速度、稳定、调色、遮罩、叠加和图形。
- 声画关系：旁白留白、J/L-cut、音乐起落、音效强调、环境声和字幕节奏。
- 转场和效果：按叙事需要使用，不堆砌效果。
- 连贯性：避免无意义重复、错时空、误导性画面、突兀切换和节奏断裂。

关键选择保留依据、置信度、备选方案及关联脚本段落。用户锁定的镜头和编辑决定不被静默覆盖。

## 6. Studio Composition Schema

Studio 自己定义版本化中间表示，作为 Agent 决策和渲染器之间的稳定契约，不绑定任何 GUI 编辑器格式。

最少包括：

- **Sequence**：画幅、分辨率、帧率、有理数 timebase、音频采样率、色彩空间。
- **Tracks/Layers**：主画面、B-roll、旁白、音乐、音效、环境声、字幕、图形。
- **Clip**：资产 ID、源入出点、时间线位置、速度、变换、透明度、音量、裁切和效果。
- **Transition**：类型、时长、参数及两侧片段引用。
- **Audio automation**：音量关键帧、淡入淡出、ducking 和混音路由。
- **Text/Graphics**：字幕内容、样式、位置、动画和时间区间。
- **Provenance**：脚本 Beat、ShotRequest、素材来源、权利信息和匹配理由。
- **Review/Version**：锁定、人工修改、版本差异和审核记录。

时间使用明确 timebase，避免只用浮点秒数累计造成帧漂移。

## 7. Media Execution：代码执行，不通过剪辑界面

### 组件

- **Media Planner**：把 Composition Schema 拆成可执行任务图。
- **Media Compiler**：校验资源、时间码、轨道关系和滤镜参数，编译为 FFmpeg filtergraph/编码任务。
- **FFmpeg Worker**：执行裁剪、缩放、裁切、变速、拼接、转场、字幕、叠加、音频混合和编码。
- **Optional Graphics Renderer**：复杂动态字幕、图表、动画或模板化包装按需使用 Remotion/HTML Canvas 等，渲染为透明视频或图像序列后再合成。
- **Preview Renderer**：低分辨率/低码率快速预览；最终输出使用目标质量配置。
- **Job Manager**：队列、进度、取消、重试、恢复、日志和资源限制。

执行流程：

`EditingPlan → Schema Validation → Render Graph → FFmpeg Filtergraph / Graphics Assets → Preview → Quality Check → Targeted Re-render → Final Encode`

Agent 只能调用有类型、有参数 Schema 的媒体工具，例如 trim、crop、scale、speed、overlay、subtitle、mix_audio、crossfade、render。执行器负责生成安全命令和路径；模型不直接拼接不受控 Shell 字符串。

尽量非破坏性处理：原素材只读，中间文件和成片写入项目工作目录。缓存可复用未变化的片段和图形产物。

## 8. Audio：声音是叙事的一部分

Audio Agent 与脚本和剪辑共同规划声音：TTS 或导入录音；发音、语速、停顿和情绪控制；ASR/强制对齐；音乐情绪、能量和进出点；音效和环境声；人声优先的混音、ducking、响度和峰值检查。记录声音来源与授权，未经授权不得克隆真实人物声音。

## 9. Quality：检查成片并驱动返工

检查观点与事实、叙事推进、镜头匹配、镜头重复/错时空、剪辑节奏、转场、旁白与音乐平衡、音画同步、字幕可读性、黑帧/花帧/编码错误，以及素材/音乐/字体权利。

QualityReport 指出问题位置、严重度、证据、建议动作和是否可自动修复。可逆问题自动返工并复检；未解决问题交创作者审核。

## 10. 技术选型原则

- **FFmpeg：默认核心渲染与媒体处理工具。** 用 filtergraph 和明确编码配置完成裁剪、变换、合成、音频和导出。
- **Python：分析和自动化层。** 组织媒体任务、调用模型、批量处理和质量分析；MoviePy 可用于适合其抽象的自定义合成，但不是唯一渲染引擎。
- **Remotion：可选视觉模板引擎。** 仅在需要复杂动画、动态图表、动态字幕或程序化图形时引入。
- **OpenCut：不作为 MVP 依赖。** 不围绕 GUI 编辑器或尚未验证的 Editor API 设计。
- 模型、下载器、ASR、TTS 和视觉能力通过 Adapter 接入，按效果、速度、成本和许可测试选择。

## 11. MVP 技术验证顺序

1. 代码化合成 PoC：两段视频裁剪、画面变换、旁白、字幕、音乐混合、渲染与预览。
2. 脚本到镜头：Beat → ShotRequest → 候选素材/镜头 → 时间区间与选择理由。
3. EditingPlan 到 Composition Schema：结构化表达镜头、字幕、音频、转场和效果。
4. 质量闭环：自动检查画面/声音/字幕/技术问题，针对局部重新渲染。
5. 完整短视频：创作简报到成片，验证质量、耗时、失败恢复和人工介入量。

先验证生产闭环，再扩展高级镜头语言和复杂动态图形。不要先建设庞大的 GUI 时间线编辑器。
