# AI Content Studio

**面向视频创作者的 AI 自动生产工作站：以观点与个人表达为核心，打通视频生产闭环。**

AI Content Studio 面向视频创作者，以视频项目为核心组织创作流程，通过多 Agent 协作完成选题研究、脚本、外部素材获取与本地管理、配音、高级自动剪辑和成片审核。产品定位兼顾创作工作站与自动化视频生产，优先打通端到端视频生产闭环；AI 负责执行，创作者保留观点、审美和最终决定权。

## 产品形态

桌面客户端采用三栏工作区：
- 左侧：项目与创作流程
- 中间：当前阶段的创作工作区
- 右侧：贯穿流程的 AI Agent 助手

首页以工作台为入口，项目是核心工作单元，素材库和创作者大脑跨项目复用。

## 核心理念

**素材 + 观点 + 个人表达。**

观点与个人表达是核心，素材是服务观点、叙事和表达的工具。产品不是一键套模板的视频生成器，而是以自动化视频生产闭环为优先目标的 AI 创作工作站。长期目标是建立创作者大脑，沉淀其表达风格、观点偏好、镜头审美、历史作品和受众反馈。

## 文档导航

### 产品与架构
- [产品愿景](docs/01-product-vision.md)
- [整体技术架构](docs/02-architecture.md)
- [多 Agent 系统](docs/03-agent-system.md)

### Agent 设计
- [选题 Agent](docs/04-topic-agent.md)
- [脚本 Agent](docs/05-script-agent.md)
- [Research Agent](docs/06-research-agent.md)
- [素材 Agent / Captae](docs/07-asset-agent.md)
- [Audio Agent](docs/08-audio-agent.md)
- [Editing Agent / OpenCut](docs/09-editing-agent.md)
- [Quality Agent](docs/10-quality-agent.md)

### 调研与路线图
- [成熟创作者方法论研究](research/creator-analysis.md)
- [开源项目调研](research/open-source-projects.md)
- [竞品分析](research/competitors.md)
- [MVP 路线图](roadmap/MVP.md)

## 项目状态

当前处于产品定义与技术调研阶段。文档中的技术栈和开源项目均为候选方案，未完成验证前不视为最终决策。未确定事项会明确标记为待研究/待决策。

## 工作原则

1. 创作者掌握最终决定权。
2. Agent 输出可追踪、可修改、可重试。
3. 项目数据与素材资产可持续积累。
4. 本地优先，云端能力按需接入。
5. 通过稳定的中间数据格式隔离 Agent 与具体模型/剪辑引擎。
6. 素材主要从外部来源获取，但价值不止于下载：视频要被转化为 Agent 可理解、可检索、可复用的结构化媒体资产。
7. 剪辑操作默认由 Agent 通过程序化编辑接口执行；OpenCut 是首选剪辑引擎方向，UI 主要用于预览、审核和必要的人工干预。
8. 研究并吸收开源项目的核心模块，再围绕 Studio 的产品目标个性化改造；复用代码前必须完成许可证与依赖审查。
