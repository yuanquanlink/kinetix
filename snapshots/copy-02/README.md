# KINETIX 体序

一个隐私优先的全栈健身应用：用户添加正面与侧面全身照，浏览器在本地运行 MediaPipe Pose Landmarker，计算身体比例与静态轴线趋势，并生成训练优先级、一周计划和抖音动作搜索入口。

评估后可继续使用训练台：记录睡眠、精力、酸痛和压力，获得当日训练量建议；按照身体地图逐项完成训练，使用内置组间休息计时器，并在本机查看 28 天训练热力图。动作库支持按训练部位、现有器械和关键词筛选。

## 产品边界

- 照片不上传、不保存；页面关闭后对象 URL 会被释放。
- Sites 版本使用云端 D1；稳定镜像在接口不可用时自动把数字报告保存在当前设备。两者都不保存照片。
- 输出用于训练参考，不构成医疗诊断或审美评分。
- 抖音功能采用真实站内搜索入口，不抓取或冒充平台官方 API。

## 本地开发

需要 Node.js `>=22.13.0`。

```bash
npm ci
npm run dev
```

常用检查：

```bash
npm run lint
npx tsc --noEmit
npm test
```

## 技术栈

- Next.js 16 + React 19 + vinext
- MediaPipe Tasks Vision（本地 WASM + 本地姿态模型）
- Cloudflare D1 + Drizzle ORM
- OpenAI Sites / Cloudflare Runtime
- Netlify 静态镜像（浏览器本地分析与本机训练记录）

数据库变更位于 `drizzle/`。部署绑定由 `.openai/hosting.json` 声明。

Netlify 镜像构建：

```bash
npm run build:netlify
```
