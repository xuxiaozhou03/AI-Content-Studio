# AI Content Studio

本地优先的 AI 视频创作生产系统，围绕 **素材 + 观点 + 个人表达**，帮助创作者完成从创作简报、选题研究、脚本、素材理解、视听决策到代码化合成、质量检查与交付的生产流程。

创作者掌握观点、表达方向、风格边界和关键审核；Agent 负责理解、规划与执行。产品不以 GUI 时间线编辑器作为剪辑核心：结构化 Composition 将由受控媒体编译器转换为 FFmpeg 任务。

## 工程状态

P0-00 正式桌面骨架采用 Tauri 2 / Rust、React + TypeScript + Vite、Python Local Runtime 和版本化共享契约。首期目标平台为 macOS，开发设备为 Apple Silicon M4。

创作模块目前是工作台入口，不代表后续 Agent 或创作生产能力已经实现。进度和验收以 roadmap/MVP.md 为准。

## 快速开始

参见 docs/DEVELOPMENT.md。环境要求包括 Rust、Node.js 22、pnpm 10.12.1、Python 3.11+ 和 Tauri macOS prerequisites。

```sh
pnpm install
pnpm dev
```

## 质量检查

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
cd apps/runtime && python3 -m unittest discover -s tests -v
```

## 项目文档

- [产品定义](docs/PRODUCT.md)
- [系统架构](docs/SYSTEM.md)
- [MVP 路线图与验收标准](roadmap/MVP.md)
- [开发指南](docs/DEVELOPMENT.md)
- [AI 编码 Agent 规则](AGENTS.md)
