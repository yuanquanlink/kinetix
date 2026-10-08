# KINETIX 云端部署说明

更新时间：2026-09-17

## 已上线资源

- CloudBase 环境：`kinetix-prod-d7g69tt5p561e636c`
- 云托管服务：`kinetix-api`
- 后端地址：`https://kinetix-api-315066-12-1456241301.sh.run.tcloudbase.com`
- API 文档：`https://kinetix-api-315066-12-1456241301.sh.run.tcloudbase.com/docs`
- 健康检查：`https://kinetix-api-315066-12-1456241301.sh.run.tcloudbase.com/health`
- 数据库：CloudBase PostgreSQL
- 访问方式：公网 HTTPS、微信小程序
- 扩缩容：最小实例数 0，最大实例数 1

## 已验证

- FastAPI 容器已成功构建并发布。
- `/health` 返回 `status: ok`。
- `/health` 返回 `database: cloudbase-postgresql`，确认服务已连接云数据库。
- 小程序 `dist` 已重新编译，正式 API 地址已经写入构建产物。
- 微信正式版使用 `callContainer` 私有链路，不把仅供测试的云托管默认域名配置为合法域名。
- 小程序不依赖微搭代发布，但必须在 CloudBase 完成原生环境关联或环境共享。
- 本地后端自动化测试 7 项通过。
- 管理员账号 `kinetix_admin` 已创建，并完成线上登录与管理员看板验证。

## 微信发布前必须完成

### 比赛演示版

1. `USE_CLOUDBASE_CONTAINER=false`，通过 HTTPS 测试域名访问后端。
2. 微信开发者工具勾选“不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书”。
3. 真机验证注册、登录、评估、打卡和反馈。

### 正式发布版

1. 修复 CloudBase 小程序关联，将 `USE_CLOUDBASE_CONTAINER=true`。
2. 重新构建并验证 `callContainer`，不使用测试域名提交审核。
3. 上传体验版，通过后提交微信审核。

## 尚需设置

- 管理员初始密码：已随机生成，交付时单独提供；首次登录后请在“我的 → 账户 → 修改密码”立即更换。
- 反馈邮件：数据库保存已可用；若要自动发送 QQ 邮箱，还需在云端配置发件邮箱和 QQ SMTP 授权码。不要使用 QQ 登录密码。
- 问卷云端统计：按当前决定暂缓，现有本机问卷功能保持不变。

## 安全说明

- CloudBase API 密钥仅保存在云托管环境变量中，没有写入源码、构建产物或本交付文档。
- 原始评估照片在分析完成后清理；正式使用仍应保留隐私授权和风险提示。
- 云托管最小实例数为 0，长时间无请求后的第一次访问可能需要等待冷启动。
