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

## 开发历程

KINETIX 体序从 2026-07-30 的网页版体态评估起步，08-24 加入本地优先训练闭环，09 月中旬扩展为微信小程序、FastAPI 后端和云端部署，09-18 比赛前一晚又连续做了评分修复、UI 焕新和两次防卡死修复。

仓库 `snapshots/` 里已经保存了产品报告、实现报告、云端部署说明和路演材料。下面这些文档补充仓库里没有的内容：网页版原始提交的时间线、各快照与版本的对应关系，以及比赛前的准备和答辩口径。

- [开发历程](docs/development-history.md)
- [身材报告与训练参考分](docs/design/body-report-and-training-reference-score.md)
- [比赛前准备与答辩口径摘要（09-18）](docs/verification/pre-competition-checklist-2026-09-18.md)
- 小部分：[小程序识别验证台](docs/parts/miniapp-vksession-poc.md) · [比赛展示用网页版](docs/parts/competition-web-vercel.md) · [云端分析的兜底提示](docs/parts/cloud-analysis-fallback.md)
- 当时的截图：[`docs/history-assets/`](docs/history-assets/)

> 这些新增文档和截图放在仓库根目录的 `docs/` 下，位于 `snapshots/` 之外，不改动任何快照文件，因此不会影响归档清单中记录的快照文件校验值。
