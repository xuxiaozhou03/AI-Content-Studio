# 开发指南

## P0-00 工程基线

- Desktop：Tauri 2 + Rust
- Frontend：React 19 + TypeScript strict + Vite
- Local Runtime：Python 3.11+ 标准库 HTTP 服务
- Contracts：packages/contracts，契约版本 1.0.0
- 首期目标：macOS；开发设备目标为 Apple Silicon M4

## 环境要求

macOS、Xcode Command Line Tools、Rust 1.94.1（由仓库根目录 `rust-toolchain.toml` 固定）、Node.js 22、pnpm 10.12.1、Python 3.11+。Cargo 按 crate 的 `rust-version` 选择兼容依赖，避免无锁文件解析时引入要求更高编译器的 SemVer 兼容版本。Tauri 系统依赖参见 https://v2.tauri.app/start/prerequisites/

记录本机环境：

```sh
sw_vers
uname -m
rustc --version
cargo --version
node --version
pnpm --version
python3 --version
```

M4 机器预期 uname -m 为 arm64。CI macOS runner 结果不能代替用户 M4 设备上的最终验收。

## 安装与启动

```sh
pnpm install
pnpm dev
```

前端浏览器调试使用 pnpm dev:web。Python Runtime 使用标准库。桌面端会自动生成会话 token 并注入子进程；手动调试时可显式提供 token（独立运行默认使用 8765 端口）：

```sh
cd apps/runtime
AI_CONTENT_STUDIO_TOKEN=dev-session-token python3 -m runtime
```

另开终端执行健康检查：`curl -H "Authorization: Bearer dev-session-token" http://127.0.0.1:8765/health`。服务只绑定 loopback，可通过 AI_CONTENT_STUDIO_PYTHON 指定 Python 解释器。

## 质量门禁

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
cd apps/runtime && python3 -m unittest discover -s tests -v
```

## 当前边界与已知限制

- P0-00 只实现 Runtime 生命周期最小闭环和健康检查，不包含 Agent、项目数据库、Provider 或媒体处理。
- 浏览器预览模式不连接或启动 Runtime；Runtime 的状态、启动和停止仅通过 Tauri 桌面命令进行。
- Runtime 仅绑定 127.0.0.1；桌面宿主为每次会话分配可用的临时端口并生成随机 Bearer token，通过子进程环境变量注入，健康检查必须携带该 token。端口由操作系统动态分配，避免固定端口与用户本机服务冲突。
- Runtime 当前以 Python 源码方式运行，开发环境需安装 Python 3。独立打包 Python Runtime、签名、公证和 DMG 安装验收属于后续发布工程任务，不能视为已完成。
- 创作模块是工程工作台入口，不宣称 P0-01/P0-02/P0-03 已实现。
- macOS CI 提供自动化门禁；实际 M4 机器的启动、停止、退出清理和架构记录仍需设备验收。
