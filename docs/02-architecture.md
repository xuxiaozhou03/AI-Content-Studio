# 整体技术架构

> 状态：方案草案，技术选型尚未最终确定。

## 架构目标

- 桌面端优先，安全访问本地媒体文件。
- Agent 编排与具体模型、工具、剪辑引擎解耦。
- 长任务可暂停、恢复、重试，并能追踪输入、输出和日志。
- 媒体索引、项目数据和生成产物可持久化。
- 本地推理与云端 API 可按任务切换。

## 概念分层

1. **Desktop Shell**：窗口、导航、项目工作区、权限和系统集成。
2. **Application Core**：项目、任务、资产、时间线、设置等领域服务。
3. **Agent Orchestrator**：工作流编排、工具调用、状态管理、人工审批。
4. **Model Gateway**：统一接入云端模型、本地 LLM、视觉模型、ASR/TTS。
5. **Media Engine**：FFmpeg/ffprobe、抽帧、转码、波形、字幕和渲染。
6. **Storage & Index**：SQLite、全文检索、向量索引、媒体文件与缓存。

## 候选技术（待验证）

- 桌面容器：Tauri 2 + Rust
- UI：React + TypeScript
- 本地数据：SQLite（可评估 FTS5、向量扩展或独立向量索引）
- 媒体处理：FFmpeg / ffprobe
- 任务执行：Rust 后台任务服务或独立 worker
- Agent：可插拔编排层，工具以明确 schema 暴露
- 模型：云端 API + 可选本地模型

以上是候选组合，不代表已锁定。需通过 MVP 原型验证跨平台打包、媒体性能、模型部署体积和维护成本。

## 核心数据对象

- Workspace：用户工作空间
- Project：一个视频创作项目
- WorkflowRun / Task：流程运行与任务执行记录
- AgentRun：Agent 的输入、输出、工具调用和状态
- Asset：视频、音频、图片、字幕、文档等资产
- Transcript / Segment：转录文本与时间片段
- Script / ScriptBlock：脚本及分段
- Timeline / Track / Clip：可编辑时间线
- CreatorProfile：创作者偏好与方法论画像
- Review：质量检查、人工反馈和审批记录

## 关键工程原则

- Agent 产物使用版本化 JSON Schema。
- 时间码统一使用毫秒或明确的 rational timebase，避免浮点累计误差。
- 所有耗时任务支持状态查询、取消和错误恢复。
- 原始媒体只读引用，生成文件写入项目管理的输出目录。
- 文件路径、外部 URL、插件和模型输入均需校验。
- 记录模型版本、提示词版本、工具版本和关键参数，保证可追溯。
- 统一时间线/EDL 中间格式，剪辑器与渲染器可替换。

## 待验证问题

- Tauri 与媒体处理子进程的生命周期管理
- 本地模型下载、更新、签名和磁盘占用
- 向量检索方案及模型版本迁移
- 项目文件格式、备份与迁移策略
- 插件/MCP 工具权限模型
- Windows、macOS 的优先级和性能基线
