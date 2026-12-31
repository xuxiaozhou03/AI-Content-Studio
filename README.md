# AI Content Studio

**一个本地优先的 AI 视频创作生产系统：从创作者的观点和创作简报出发，自动完成选题、研究、脚本、素材理解、镜头决策、声音设计、视频合成和质量检查。**

创作者负责表达方向、观点和最终审核；Studio 负责组织工作流，调用宿主 AI 工具完成推理与任务，调用媒体基础设施和 FFmpeg 完成视频生产。

## 核心工作流

创作简报 → 选题/研究 → 脚本与镜头需求 → 素材获取/理解/检索 → 镜头与声音设计 → 结构化剪辑方案 → FFmpeg 合成 → 质量检查/返工 → 成片交付。

## 系统分工

- **Client**：项目工作台、脚本审核、素材/镜头预览、制作状态和成片交付。
- **Local Runtime（本地运行时）**：随桌面应用在用户本机运行，管理项目、工作流、任务队列、上下文、权限和执行记录；不是远程服务器后端。
- **Agent Runtime**：七个创作职责 Agent，共享运行时和统一任务协议。
- **Provider Registry**：自动发现宿主电脑上的 Claude Code、Codex 等工具；支持按 Agent 指定、自动路由和备用 Provider。
- **Media Intelligence**：重点拆解和复用 Captae 的素材获取、媒体解析、字幕/关键帧/向量索引及检索能力。
- **Media Engine**：Studio 自有 Composition Schema、Media Compiler 和 FFmpeg Worker。
- **Quality & Delivery**：自动检查、局部返工、版本记录和最终交付。

## 技术原则

- 本地优先，先采用模块化单体；不按 Agent 数量拆微服务。
- Agent 是职责，不绑定某个模型或某个厂商；推理由宿主 AI Provider 执行。
- 不假设 ChatGPT 桌面客户端可被任意调用；只集成实际支持的 CLI、SDK 或 API。
- Captae 是素材基础设施的重点复用对象，逐模块验证代码、接口和许可证。
- Agent 输出结构化决策；Studio 校验并编译，不允许模型任意拼接 Shell 命令。
- FFmpeg 是核心媒体处理与渲染引擎；不依赖 OpenCut 等 GUI 编辑器作为生产核心。
- 客户端与 Local Runtime（本地运行时）纵向切片开发、同步验证，不先做空壳 UI；核心数据和媒体任务默认在本机执行。

## 核心文档

- [产品定义](docs/PRODUCT.md)
- [系统架构](docs/SYSTEM.md)
- [MVP 路线图](roadmap/MVP.md)
- [开源项目与复用研究](research/open-source-projects.md)
