# KINETIX 身材体型评估 API

CPU 可运行的 FastAPI 服务。除身体评估外，现已包含真实账号会话、用户隔离的计划/打卡/反馈数据、CPU 视频抽帧分析、管理员权限与审计日志。原始评估图片只保留到本次分析结束，`finally` 中无条件删除。

## 本地启动

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

打开 `http://127.0.0.1:8000/docs` 可直接测试接口。手机真机需与电脑处于同一局域网，并把小程序的 `API_BASE_URL` 改为电脑局域网地址，例如 `http://192.168.1.20:8000`。开发者工具需关闭域名校验；正式上线必须使用已备案 HTTPS 域名并配置微信 request 合法域名。

首次管理员不是公开注册出来的。先在 `.env` 配置 `KINETIX_BOOTSTRAP_ADMIN_USERNAME`、`KINETIX_BOOTSTRAP_ADMIN_PASSWORD`，再运行：

```powershell
.venv\Scripts\python.exe -m app.admin_seed
```

反馈始终先写入数据库。要同时发到 `feedback@example.com`，请在 `.env` 配置发送邮箱和 QQ SMTP 授权码；不要填写 QQ 登录密码。接口会如实返回 `sent`、`failed` 或 `not_configured`。

当前开发机检测到的局域网地址是 `127.0.0.1`，小程序开发配置已暂时指向 `http://127.0.0.1:8000`。更换 Wi-Fi 或热点后，需要同步修改 `kinetix-taro/src/config/runtime.ts`。安装完成后也可以直接运行 `start-api.ps1`。

## 接口流程

1. `POST /api/v1/assessments` 创建一次评估。
2. 依次向 `POST /api/v1/assessments/{id}/views/front|side|back` 上传图片。
3. `POST /api/v1/assessments/{id}/analyze` 生成报告并删除原图。
4. `GET /api/v1/assessments/{id}` 读取已同意保存的派生报告。
5. `DELETE /api/v1/assessments/{id}` 放弃评估并清理临时图片。
6. `POST /api/v1/checkins/analyze-media` 对照片或视频做关键点分析；视频最多抽取 24 帧，输出可见度、幅度与稳定线索。
7. `/api/v1/auth/*` 提供注册、登录、刷新、退出和账户管理；`/api/v1/admin/*` 仅管理员可访问。

## 重要边界

- 正常范围是产品参考带，不是人口学常模或医学诊断标准。
- MediaPipe 没有真实腰线、头顶、下巴、ASIS/PSIS 等点，相关值标记为轮廓估计或二维代理。
- 体型分类只表达几何关系，不表达健康、美丑或训练水平。
- 第一阶段使用程序化/预制模型参数；`avatar` 字段可在第二阶段映射到 SMPL β 参数，但必须先完成数据标定与模型授权。
- SQLite 是当前本机闭环的真实数据库，不等于已部署的公网云数据库。公开上线时应迁移 PostgreSQL/托管数据库、HTTPS 域名与对象存储。
