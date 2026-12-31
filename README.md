# AI Content Studio

**一个本地优先的 AI 视频创作生产系统：从创作者的观点和创作简报出发，自动完成选题、研究、脚本、素材理解、镜头决策、声音设计、视频合成和质量检查。**

创作者负责表达方向、观点和最终审核；Studio 负责组织工作流，调用宿主 AI 工具完成推理与任务，调用媒体基础设施和 FFmpeg 完成视频生产。

## 核心工作流

创作简报 → 选题/研究 → 脚本与镜头需求 → 素材获取/理解/检索 → 镜头与声音设计 → 结构化剪辑方案 → FFmpeg 合成 → 质量检查/返工 → 成片交付。

## 核心差异化能力

- **Creator Identity Engine**：积累创作者的观点、思考、叙事、语言和视听风格，让选题、脚本、镜头与剪辑体现稳定且可演进的创作者辨识度。
- **Local Model Runtime**：统一运行端侧语言、视觉、Embedding、语音及排序模型，承担高频批量任务；复杂创作推理仍由主力 Agent Provider 完成。

## 系统分工

- **Client**：项目工作台、脚本审核、素材/镜头预览、制作状态和成片交付。
- **Local Runtime（本地运行时）**：随桌面应用在用户本机运行，管理项目、工作流、任务队列、上下文、权限和执行记录；不是远程服务器后端。
- **Creator Identity Engine**：管理 Creator Profile、Style Examples、Style Rules 和 Feedback Memory，为选题、脚本、素材选择及剪辑提供创作者风格上下文。
- **Agent Runtime**：七个创作职责 Agent，共享运行时和统一任务协议。
- **Local Model Runtime**：管理本地模型、硬件探测、推理调度、批处理和结果缓存。
- **Provider Registry**：自动发现宿主电脑上的 Claude Code、Codex 等工具；支持按 Agent 指定、自动路由和备用 Provider。
- **Media Intelligence**：重点拆解和复用 Captae 的素材获取、媒体解析、字幕/关键帧/向量索引及检索能力。
- **Media Engine**：Studio 自有 Composition Schema、Media Compiler 和 FFmpeg Worker。
- **Quality & Delivery**：自动检查、局部返工、版本记录和最终交付。

## 技术原则

- 本地优先，先采用模块化单体；不按 Agent 数量拆微服务。
- Agent 是职责，不绑定某个模型或某个厂商；复杂推理由宿主 AI Provider 执行，高频专业任务优先由端侧模型处理。
- 创作者风格是核心资产，不等同于 Prompt；通过作品样例、明确规则和审核反馈持续积累。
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

## 执行与验收原则

项目采用“原型 → 技术 PoC → 数据契约/架构确认 → 纵向切片 → 成片验收”的顺序。每个任务都必须定义目标、范围、依赖、交付物、验证方法、可判定的验收标准和失败处理；有测试记录或人工评审证据后才能标记通过。详细任务拆分、黄金测试案例、Definition of Done 和变更控制见 [MVP 路线图](roadmap/MVP.md)。


## 桌面应用工程

项目从原型阶段即采用正式桌面应用工程：**Tauri 2 + React + TypeScript + Vite**。Creator Studio 是第一个可运行产品切片，不另做一次性 HTML 演示。前端通过稳定契约连接本机 Local Runtime；Runtime 负责工作流、Agent、数据和媒体任务，Tauri/Rust 负责桌面宿主能力。详细工程边界与验收任务见 [MVP 路线图](roadmap/MVP.md) 和 [系统架构](docs/SYSTEM.md)。
