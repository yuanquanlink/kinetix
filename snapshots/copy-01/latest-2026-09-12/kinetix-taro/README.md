# KINETIX 体序智练 · Taro 小程序

面向手机端的训练优先级助手。技术栈为 Taro 4.2.1、React 18、TypeScript 和 Sass，可构建微信小程序与 H5 预览版。

## 页面

- 首页：约 1 秒品牌入场、训练闭环、数据概览。
- 评估：正/侧/背面照片、拍摄质量核验、动作观察、双轨评估和训练建议。
- 计划：目标、周期、频率控制，阶段时间轴，账号数据库保存，H5 抖音搜索/小程序搜索词复制。
- 打卡：文字/照片/视频、视频多帧和照片单帧分析、证据置信度、账号同步。
- 我的：真实注册登录、旧本机数据迁移、数据库反馈、本机问卷和管理员入口。
- 管理员端：数据库概览、用户禁用/恢复、反馈与真实邮件状态。
- 身材报告 V1：正/侧/背三视图、拍摄质量分级、MediaPipe 33 点、6 项比例、5 项体态线索、骨架证据与可旋转 WebGL 人体。

## 开发命令

```bash
npm install
npm run typecheck
npm run build:h5
npm run build:weapp
```

微信开发者工具导入本目录即可，`project.config.json` 已配置 `miniprogramRoot: ./dist`。

已验收的固定构建物：

- `builds/h5-body-report-v1-final`：包含三视图体型报告升级的最终 H5 静态成品。
- `builds/weapp-body-report-v1-final`：包含三视图体型报告升级的最终微信小程序成品。
- `builds/h5-local-upgrades-v1.2-final`：包含问卷本机统计、报告历史、计划联动和隐私授权的最新 H5 成品。
- `builds/weapp-local-upgrades-v1.2-final`：包含上述本机闭环升级的最新微信小程序成品。
- `builds/h5-account-database-v2-final`：真实账号、数据库、媒体分析与管理员端 H5 成品。
- `builds/weapp-account-database-v2-final`：对应微信小程序成品。
- `artifacts`：375px、390px 与横屏验收截图。

## 管理员初始化

前端不能创建管理员。请在 `kinetix-api/.env` 设置强账号和密码，然后执行：

```powershell
.venv\Scripts\python.exe -m app.admin_seed
```

之后管理员使用普通登录页登录，“我的”会显示“进入管理员端”。请勿把 `.env`、QQ SMTP 授权码或管理员密码打包上传。

## 识别模式

- `VK_INDEX` 已真机标定：使用微信 `VKSession` 端侧关键点与几何算法。
- 未标定或不支持：使用拍摄质量核验和动作观察生成“引导式辅助评估”，不会输出伪造的人体比例。

详细实现状态与上线边界见上一级目录的 `IMPLEMENTATION-REPORT.md`。

## 微信小程序云端联调

1. 当前正式 API 地址位于 `src/config/runtime.ts`，使用腾讯云 HTTPS 后端。
2. 在微信公众平台将该 HTTPS 地址加入 `request 合法域名`。
3. 微信开发者工具导入本目录，编译后进行真机预览。
4. 按注册、登录、评估、计划、打卡、反馈和管理员端的顺序验收。

当前比赛演示构建通过 `Taro.request` 访问 HTTPS 后端，并要求微信开发者工具关闭
合法域名校验。它可用于模拟器、开发版和真机调试，但不能直接提交正式审核。

CloudBase 小程序关联修复后，将 `src/config/runtime.ts` 中的
`USE_CLOUDBASE_CONTAINER` 改为 `true`，重新构建即可恢复正式 `callContainer`
私有链路。
