# AI Content Studio

**AI 创作者桌面工作站：素材 + 观点 + 个人表达。**

AI Content Studio 面向视频创作者，以视频项目为核心组织创作流程，通过多 Agent 协作辅助选题研究、脚本、素材管理、配音、剪辑和成片审核。AI 负责执行繁琐工作，创作者保留观点、审美和最终决定权。

## 产品形态

桌面客户端采用三栏工作区：
- 左侧：项目与创作流程
- 中间：当前阶段的创作工作区
- 右侧：贯穿流程的 AI Agent 助手

首页以工作台为入口，项目是核心工作单元，素材库和创作者大脑跨项目复用。

## 核心理念

**素材 + 观点 + 个人表达。**

产品不是一键套模板的视频生成器，而是创作者的 AI 创作工作站。长期目标是建立创作者大脑，沉淀其表达风格、观点偏好、镜头审美、历史作品和受众反馈。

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
