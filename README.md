# AI Content Studio

本地优先的 AI 视频创作生产系统，围绕 **素材 + 观点 + 个人表达**，帮助创作者完成从创作简报、选题研究、脚本、素材理解、视听决策到代码化合成、质量检查与交付的生产流程。

创作者掌握观点、表达方向、风格边界和关键审核；Agent 负责理解、规划与执行。产品不以 GUI 时间线编辑器作为剪辑核心：结构化 Composition 将由受控媒体编译器转换为 FFmpeg 任务。

## 工程状态

P0-00 正式桌面骨架采用 Tauri 2 / Rust、React + TypeScript + Vite、Python Local Runtime 和版本化共享契约。首期目标平台为 macOS，开发设备为 Apple Silicon M4。

产品以视频项目为中心：创作总览管理项目，创作者档案支持多个独立风格，脚本、视听、素材、剪辑和质量工作均归属具体项目。项目内采用动态创作工作区与全局底部 AI 创作控制台，支持项目级指令和选中内容的局部处理。当前 Agent、素材理解和 FFmpeg 生产能力仍按路线图逐步接入；原型中的示例数据和未接入能力均会明确标注。进度和验收以 roadmap/MVP.md 为准。

## 快速开始

参见 docs/DEVELOPMENT.md。环境要求包括 Rust、Node.js 22、pnpm 10.12.1、Python 3.11+ 和 Tauri macOS prerequisites。在线视频素材发现首期接入 Pexels 与 Pixabay 官方 API；配置方式、来源署名和能力边界见 [在线素材发现](docs/online-stock-footage-discovery.md)，至少需要在启动桌面 Runtime 的环境中设置 `PEXELS_API_KEY` 或 `PIXABAY_API_KEY`；也可以同时配置以聚合两个网站的候选。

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
- [在线素材发现与 Pexels 接入](docs/online-stock-footage-discovery.md)
- [AI 编码 Agent 规则](AGENTS.md)
