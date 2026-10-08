# KINETIX 体序交接说明

更新时间：2026-08-25（Asia/Shanghai）  
仓库：`C:\Users\YOUR_USER\Documents\Codex\2026-07-21\w`  
分支：`main`  
写本文档前的最新提交：`34974ca56bd63b05c5a375667a61d2f772363c45`

## 1. 当前任务

把 KINETIX 做成真正可使用、可公开访问的健身全栈产品，同时保持已有功能不回退：

1. 用户添加正面与侧面全身照。
2. 照片在浏览器本地运行 MediaPipe Pose Landmarker，不上传照片。
3. 计算身体比例与静态轴线趋势，生成训练优先级和一周计划。
4. 根据身体部位和可用器械连接抖音站内搜索，提供动作视频入口。
5. 用训练台承接评估结果，形成“评估 → 训练 → 记录 → 调整”的闭环。
6. 公开上线，并用真实浏览器验证，而不是只看构建或部署面板状态。

当前阶段不是继续堆页面，而是先解决公网可达性不稳定，再完成真实照片端到端验收。

## 2. 已经完成

### 2.1 原有评估能力

- 正面、侧面两张全身照上传与 15 MB 单图限制。
- 浏览器本地加载 MediaPipe 模型并识别 33 个身体关键点。
- 肩髋比例、上下身比例、肩线倾斜、骨盆倾斜、头部偏移等指标。
- 根据增肌塑形、力量、活动度、减脂体能等目标生成训练建议。
- 四项训练优先级、一周三练起步计划、抖音动作搜索链接。
- 明确显示“训练参考，不是医疗诊断”，不把比例包装成审美评分。
- 照片不进入数据库；页面关闭后释放图片对象 URL。

### 2.2 新增训练闭环

提交：`0acb2c7 Add local-first KINETIX training loop`

- 每日恢复度：睡眠、精力、酸痛、压力四项输入。
- 加权恢复分数与“推进 / 维持 / 恢复”训练模式。
- 根据身体地图建议或基础课表生成当日训练。
- 动作逐项完成、45/60/90 秒组间休息计时器、完成训练记录。
- 16 个精选动作组成的动作库。
- 动作名称、肌群和动作模式搜索。
- 上肢、核心、下肢、活动度、心肺筛选。
- “只看我的器械”筛选和每个动作的抖音搜索入口。
- 28 天训练热力图、累计训练、分钟、训练日、连续天数和最近记录。
- 恢复度与训练记录使用 `localStorage`，刷新页面后仍保留。

主要文件：

- `app/components/TrainingLab.tsx`
- `app/lib/training-data.ts`
- `app/components/KinetixApp.tsx`
- `app/globals.css`

### 2.3 记录与隐私兜底

提交：`34974ca Add stable KINETIX mirror deployment`

- Sites 全栈版本继续使用 Cloudflare D1 保存用户主动提交的数字报告。
- 当 `/api/assessments` 不可用时，自动把数字报告保存到当前设备。
- 历史记录抽屉会自动切换为本机记录模式。
- 本机模式仍支持查看和二次确认后清空数字记录。
- 两种模式都不保存用户照片。

### 2.4 UI 与设计

- 保留深墨黑、荧光绿、精密训练实验室的视觉方向。
- 新训练台采用仪器面板式信息层级，没有改成通用后台模板。
- 已完成桌面与窄屏响应式样式。
- 原有评估页、报告页、训练建议和页脚均保留。

### 2.5 开源产品思路调研

只参考产品机制，没有直接搬运品牌或界面代码：

- FitnessTrack：渐进超负荷、私有部署。
- open-workout / Forme：本地优先、动作搜索、计划导出。
- Archer Fitness：训练后反馈、恢复度和进度。
- Skulpt：离线训练记录、组间计时、历史。
- OpenGym：引导训练、肌群图、活动热力图。
- wger：训练计划、自动进阶、测量与动作知识库。
- LibreFit / Workout.cool：动作库、训练计划和隐私优先。

## 3. 部署与验证状态

### 3.1 OpenAI Sites / Cloudflare 全栈版本

- 地址：`https://kinetix-bodymap.hinf43335.chatgpt.site`
- Sites 项目：`appgprj_6a6b3d0e0f708191b94d41a484cf7b5a`
- 已部署版本：`appgprj_6a6b3d0e0f708191b94d41a484cf7b5a~appgver_0a397600d0c08191844430437cd4de09`
- 部署 ID：`appgdep_6a8b1f91dd5481918e2cd03fa557b266`
- 包含 D1 数字报告接口。

状态不能简单写成“稳定可用”：

- 2026-08-24 曾返回 Cloudflare 403 / `Attention Required`。
- 2026-08-25 命令行重新检查时返回 HTTP 200 和正确的 KINETIX 页面标题。
- 同日应用内浏览器检查又出现远端关闭连接。

结论：应用已成功部署，但访问链路存在间歇性 Cloudflare / 网络 / 代理问题；需要用户真实设备复验。

### 3.2 Netlify 静态稳定镜像

- 地址：`https://kinetix-bodymap-live.netlify.app`
- Site ID：`d355fb44-883d-4c23-8fae-ded9636d656a`
- Deploy ID：`6a8b224b60b36769b2b5ceca`
- Netlify 面板状态：`ready`，生产部署为 current。
- 构建入口：`npm run build:netlify`
- 发布目录：`netlify-dist`
- 配置：`netlify.toml`、`vite.netlify.config.ts`、`netlify/`。

镜像保留本地照片分析、训练台和抖音入口，但没有云端 D1；数字报告和训练记录保存在当前设备。

当前风险：2026-08-25 当前电脑通过 PowerShell/curl 出现 TLS 握手失败，应用内浏览器显示连接被远端关闭。Netlify 控制面仍为 `ready`，因此尚不能判断是站点故障、地区网络还是本机代理/TLS 链路。不要把 `ready` 当作公网验收完成。

### 3.3 已通过的工程检查

最近一次完整检查结果：

- `npm run lint`：通过。
- `npx tsc --noEmit`：通过。
- `node --test tests/rendered-html.test.mjs`：4/4 通过。
- `npm run build:netlify`：通过。
- 2026-08-24 曾在公开 Netlify 页面验证首页、动作库、训练节奏和历史记录兜底，控制台无错误。
- 仓库在创建本文档前为 clean。

尚未完成的严格验收：

- 没有用经用户授权的真实正面/侧面照片完整走完一次公网评估。
- 没有验证不同手机、不同运营商和校园网的可达性。
- 没有长期可用性监控或自动告警。

## 4. 当前卡住的问题

### P0：公网访问结果不一致

同一站点出现“部署平台成功”“命令行可访问”“浏览器连接关闭”互相矛盾的结果。首要任务是区分：

1. 用户所在网络或代理的 TLS / WebSocket / SNI 问题。
2. Cloudflare Bot Management 的间歇性拦截。
3. Netlify 在当前地区或线路的连接问题。
4. 站点本身的构建或静态资源问题。

### P1：Netlify 镜像不是完整云端后端

它是浏览器本地分析 + 本机记录的静态镜像。用户能完成核心流程，但报告不会跨设备同步，也没有账号体系。原 D1 后端只在 Sites 版本中存在。

### P1：真实照片端到端测试缺失

自动化测试证明代码、资源和界面存在，但不等于真实人体照片一定能稳定识别。需要两张获得明确授权的测试照片，覆盖模型下载、WASM、关键点识别、结果页、保存和训练台承接。

### P2：抖音只是搜索入口

当前实现使用真实 `douyin.com/search/...` 链接，没有使用或伪造抖音官方 API。优点是可立即使用，限制是无法保证排序、视频长期存在和作者质量。

### P2：体态结果不是医学结论

二维静态照片会受拍摄角度、衣着、镜头畸变、自然站姿和遮挡影响。不要把当前结果扩展为伤病诊断、矫正承诺或医学建议。

## 5. 下一步计划

按以下顺序执行，不要先继续堆新功能：

1. **用户设备双地址验证**：让用户分别用手机流量、家庭/校园 Wi-Fi 和电脑浏览器打开 Sites 与 Netlify 地址，记录可用组合和错误截图。
2. **确定唯一主站**：选择真实可达性更好的平台作为主地址；另一个只保留灾备。若要购买/绑定自定义域名，先取得用户明确授权。
3. **公网真实照片验收**：使用用户明确同意的测试照片走完整流程；照片不应被上传到聊天、日志或第三方服务，除非用户在动作发生前再次确认。
4. **补可用性探针**：至少监测首页 HTML、MediaPipe 模型、WASM 文件和关键 JS/CSS 资源，不只看部署面板。
5. **统一报告存储**：如果确定 Netlify 为主站，再选择 Netlify Blobs/数据库；如果 Sites 为主站，继续完善 D1。不要同时维护两套云端写入逻辑。
6. **再做产品增强**：优先考虑渐进超负荷、训练后 RPE/疼痛反馈、动作替代、计划导出/PWA 离线，而不是继续增加静态模块。

完成 P0 和真实照片验收前，不应对外宣称“完全稳定上线”。

## 6. 踩过的坑

1. **部署成功不等于用户能打开**：Sites 和 Netlify 都出现过控制面成功但访问失败的情况，必须验证最终 HTTPS 地址和关键交互。
2. **Cloudflare 403 不是应用崩溃**：`Attention Required` 来自外层 Bot Management；先看响应页面和 CF-Ray，再决定是否改代码。
3. **Windows TLS / 代理会制造假故障**：curl/PowerShell 曾出现 Schannel 握手问题，而其他通道能返回 200。记录所用网络路径，不要只用一种客户端下结论。
4. **短期部署凭证会过期**：Sites 源码推送曾因短期 token 过期返回 403。刷新凭证即可，绝不能把 token 写进仓库、HANDOFF 或聊天回复。
5. **Netlify MCP 的代理链接包含短期敏感参数**：只执行，不记录、不复用、不提交。
6. **Cloudflare Worker 产物不能直接由普通 Node 导入**：`cloudflare:` 协议会触发 `ERR_UNSUPPORTED_ESM_URL_SCHEME`，测试应检查源代码/构建产物或在对应 runtime 中运行。
7. **Vinext 文件监听可能碰到模型文件 `EBUSY`**：Windows 监听 `public/models/pose_landmarker_lite.task` 曾导致开发服务器异常，不要误判为业务构建失败。
8. **构建目录不应参与 lint**：`netlify-dist` 中的压缩第三方代码会产生大量无意义警告，已在 lint 脚本和 `.gitignore` 中排除。
9. **静态镜像访问 `/api/assessments` 会失败**：客户端已经做本机记录兜底；不要把静态站 404 当作照片分析失败。
10. **删除规则**：本工作区要求任何破坏性删除前获得用户明确批准。构建工具若会清空既有目录，也要先确认行为。

## 7. 关键文件导航

| 文件 | 作用 |
|---|---|
| `app/components/KinetixApp.tsx` | 产品主流程、评估表单、结果、历史记录兜底 |
| `app/components/TrainingLab.tsx` | 恢复度、课表、计时器、动作库、热力图 |
| `app/lib/pose-analysis.ts` | MediaPipe 加载、比例计算、建议生成 |
| `app/lib/training-data.ts` | 动作库与抖音搜索链接 |
| `app/api/assessments/route.ts` | Sites 版本数字报告 API |
| `db/schema.ts` | D1 数据表结构 |
| `app/globals.css` | 全站视觉与响应式样式 |
| `tests/rendered-html.test.mjs` | 产品壳、隐私、本地模型、训练闭环、镜像测试 |
| `netlify.toml` | Netlify 构建和单页路由配置 |
| `vite.netlify.config.ts` | 静态镜像 Vite 构建配置 |
| `.openai/hosting.json` | Sites 项目和 D1 绑定声明 |
| `README.md` | 产品边界与本地命令 |

## 8. 常用命令

```powershell
npm ci
npm run dev
npm run lint
npx tsc --noEmit
node --test tests/rendered-html.test.mjs
npm run build:netlify
```

注意：`npm test` 会先执行 Sites/Vinext 构建；如果构建会清空已有输出目录，先确认不会违反本工作区的删除审批规则。

## 9. 交接原则

- 保持已实现功能不变，新增能力优先接入训练闭环。
- 明确区分“代码存在”“构建通过”“部署成功”“公网可打开”“真实用户流程完成”。
- 不上传、不记录用户照片；任何涉及个人照片的外发动作都需用户在动作发生前明确确认。
- 不对体态结果做医疗或审美承诺。
- 每次修改后至少运行 lint、类型检查、相关测试，并对最终公开地址做浏览器级验证。
