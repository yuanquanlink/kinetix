# KINETIX 体序智练

**面向健身与体态分析场景的全栈项目源码归档**，涵盖浏览器端 MediaPipe 姿态分析 Web 应用、FastAPI 后端服务与 Taro 微信小程序。

> **Status: Archived (2026-10-09)** — 保留不同开发阶段快照；本次归档未重新构建、部署或真机测试。

## 架构与模块方向

- **Web 端**：浏览器端体态/姿态分析（MediaPipe）、训练计划与体态报告界面
- **API 端**：FastAPI 后端服务（账号会话、计划/打卡/反馈、评估逻辑与审计日志）
- **小程序端**：基于 Taro 的微信小程序实现与版本材料

## 目录导航

| 入口 | 内容 |
| --- | --- |
| `snapshots/copy-01/latest-2026-09-12/KINETIX/` | Web 项目快照 |
| `snapshots/copy-01/latest-2026-09-12/kinetix-api/` | FastAPI 后端服务快照 |
| `snapshots/copy-01/latest-2026-09-12/kinetix-taro/` | Taro 微信小程序源码 |
| `snapshots/copy-03/` | Next.js Web 版本快照 |
| 其他 `snapshots/copy-XX/` | 不同迭代阶段的源码归档 |

## 恢复开发

1. 进入对应子目录并阅读该副本自身的 README。
2. **Web 版本**：按 `package.json` 执行 `dev` / `build`（相关版本要求 `Node.js >= 22.13.0`）。
3. **Taro 小程序**：执行 `build:weapp`，使用微信开发者工具打开构建输出目录。
4. **FastAPI 服务**：按 README 配置 Python 环境与环境变量；公开仓库不含数据库、真实密钥与用户资料。

> 对外部署前请务必替换演示账号/默认密码并配置鉴权。完整清单与边界见 [SNAPSHOTS.md](SNAPSHOTS.md)、[PUBLIC-ARCHIVE.md](PUBLIC-ARCHIVE.md) 与 `SOURCE-MANIFEST.json`。第三方库与模型遵循各自许可证。
