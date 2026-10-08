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

## 10. 2026-09 功能补充

本次在原有闭环之上补了四件事，已通过 `npx tsc --noEmit`、`npm run lint`、7/7 测试、`npm run build:netlify` 与 `npm run build`。

### 10.1 训练处方改为横向时间轴（可动态调整）

- 结果页顺序：`01 / 训练处方（横向时间轴）` → `02 / 概览` → 照片比对 → `03 / 比例与轴线` → `04 / 一周起步`。时间轴放在最前面，用户做完评估第一眼就看到计划。
- 新文件 `app/lib/plan-schedule.ts`：`buildPlanSchedule(recommendations, { duration, frequency, goal })` 产出 `PlanPhase[]`。
- 用户有三个选择：**目的**（复用 `goals`）、**预期时长**（4 / 8 / 12 周）、**每周训练次数**（2 / 3 / 4 次）。
- 阶段数与周次：4 周 → 2 阶段，8 周 → 3 阶段，12 周 → 4 阶段。周次用 `splitUnits` 均分（例如 8 周 / 3 阶段 = 3 + 3 + 2）。
- 四个重点用 `splitUnits(4, phaseCount)` 分配到各阶段（2 阶段 → 2+2，3 阶段 → 2+1+1，4 阶段 → 1+1+1+1）；前面已引入的重点在后续阶段降级为「继续保持」。
- 训练量曲线在 `LOAD_TRACK`：2 阶段 `[55, 100]`，3 阶段 `[55, 78, 100]`，4 阶段 `[50, 70, 88, 100]`。
- 第二阶段标题随目的变化（`GOAL_BUILD_TITLES`）：塑形=叠加力量、力量=加重负荷、活动=扩大幅度、减脂=提高密度。
- **改目的会重排四个重点**：`buildRecommendations` 已导出，`AssessmentResult` 新增 `values`（原始几何数据）字段，结果页用 `buildRecommendations({ ...profile, goal: planGoal }, result.values)` 重算，不需要重新拍照。照片分析结果本身不变，界面上也写明了这一点。
- 横向布局：`.plan-timeline` 是 flex 行，`.plan-phase { flex: 1 1 0 }`；连接线画在每列 `.plan-phase-rail::before` 上（无 gap，所以线是连续的），首尾两列各裁掉一半。`top: 17px` + `translateY(-50%)` 对齐 34px 节点中心。
- 响应式：≤800px 不堆叠，改为 `.plan-timeline { overflow-x: auto }` + `.plan-phase { flex: 0 0 268px }`，时间轴保持横向并提示左右滑动。
- 旧的竖向时间轴样式（`.timeline-*`、`.recommendation-timeline`）已全部删除，不要留下死样式。
- **每周训练次数必须有可见反馈**：`WEEK_PATTERNS` 定义每周练哪几天（0 = 周一）与分化名称，`.plan-frequency` 会渲染一条 7 格周计划条 + 分化说明 + 合计次数；每个阶段卡片顶部显示 `{phase.sessions} 次 · 量 {load}%`（`sessions = 该阶段周数 × 每周次数`）。`.plan-frequency` 上挂 `key={planFrequency}`，切换时重新挂载并重放 `plan-flash` 动画，让变化"被感觉到"而不只是数字变了。
- **目的只在训练处方里选**：评估表单里的「01 你的主要目标」已删除（`.goal-grid` / `.choice-grid` 样式一并清理，否则是死样式）。`profile.goal` 保持默认 `shape` 仅用于首次分析；用户改目的走结果页的 plan 控件。评估表单的编号因此重排为 身高 01 / 训练经验 02 / 可用器械 03 / 添加照片 04，`.profile-panel > .field-row:first-child { margin-top: 0 }` 用来消掉首元素的 34px 上边距。
- 保存报告时写入的是 `planGoal` 与重算后的 `recommendations`，而不是 `result.recommendations`，这样历史记录反映用户的最终选择。

### 10.2 打卡：文字记录，不是点击打卡

- 训练台「打卡」Tab（第 02 个），组件 `CheckInPanel`。
- 本地键 `kinetix_checkins_v1`，结构是 `CheckinEntry[]`：`{ id, date, note, createdAt }`，一天一条。
- 旧的 `string[]` 纯日期数据由 `readCheckins()` 自动升级为带 `note` 的记录，老设备的历史不会丢。
- 记录方式：选日期 + 写文字（`#checkin-date` / `#checkin-note`）+ 保存。日期框设 `max={todayKey}`，提交时再校验一次，**只能记录今天或过去**。
- 月历是**只读展示**（`.checkin-day` 是 `<span>`，没有任何点击处理），未来日期用 `.future` 变暗；`onToggle` 已从组件中完全移除。
- 选择已有记录的日期会自动载入原文并提示「保存会替换它」；最近 4 条记录可编辑 / 删除。
- 完成训练仍会自动写一条记录（内容为「完成训练：动作 · 分钟」），但 `if (previous?.note) return current` 保证不覆盖用户手写的文字。

### 10.3 建议渠道：折叠入口，不占主页

- 主页上只剩一条细窄的入口栏 `.feedback-toggle`（＋ / 标题 / 一行说明 / 邮箱 / 箭头），**默认收起**，不再是一整块板块。原来占大面积的 `.feedback-center`、`.feedback-heading`、`.channel-grid` 已删除。
- 点开后 `.feedback-panel` 里用「写反馈 / 填问卷」两个 Tab 切换，问卷也一起收进来，主页足迹更小。
- 顶部导航「反馈」指向 `#feedback`，`FeedbackCenter` 监听 `hashchange` 并自动展开，不用点两次。
- 新文件 `app/components/FeedbackCenter.tsx`（`FeedbackForm`）与 `app/lib/feedback.ts`。
- 表单字段：类型（建议/投诉/问题）、分类（功能/训练内容/使用体验/其他）、具体内容、联系方式（可选）。
- 提交行为：先 `localStorage`（`kinetix_feedback_v1`）落盘，再 `POST /api/feedback`，最后用 `mailto:` 打开邮件客户端。
- 收件邮箱是 `app/lib/feedback.ts` 里的 `FEEDBACK_EMAIL` 常量（当前是占位地址 `feedback@kinetix.app`，上线前必须改成真实邮箱）。`mailto` 是静态镜像和微信内置浏览器里唯一可靠的投递方式。
- 结果区提供「发送邮件」与「复制内容」两个兜底动作。

### 10.4 使用情况问卷

- 题目定义在 `app/lib/feedback.ts` 的 `surveyQuestions`，目前 5 题（使用时长、用途多选、满意度、推荐意愿、下一步优先级）加一个选填文本框。
- 单选/多选复用一套 chip 按钮；多选答案用 ` | ` 连接后存入 `Record<string, string>`，便于直接序列化。
- 本机键 `kinetix_survey_v1`，同时 `POST /api/feedback`（`kind: "survey"`，原始答案放 `payload`）。

### 10.5 服务端

- `db/schema.ts` 新增 `feedback` 表：`id / session_id / created_at / kind / category / message / contact / payload_json`，索引 `feedback_kind_created_idx`。
- 迁移 `drizzle/0002_early_gateway.sql` 由 `npm run db:generate` 生成，`_journal.json` 与 `meta/0002_snapshot.json` 同步更新。
- 路由 `app/api/feedback/route.ts` 只做 POST 收集，返回 `{ ok: true, id }`；没有公开 GET，避免任何拿到 session 的人读到全部反馈。
- 客户端判断是否真的存进服务端时，必须同时看 `response.ok` 和 `content-type: application/json`：Netlify 的 SPA 回退会把 `/api/*` 也返回 200 的 HTML，只看状态码会误判为已同步。

### 10.6 已知限制

- 邮件不经过服务端发送，依赖用户本机的邮件客户端；要真正自动发信需要接 Resend / SendGrid 之类的服务，属于上线后再做的事。
- `vinext start` 在普通 Node 下仍会因 `cloudflare:` 协议报 `ERR_UNSUPPORTED_ESM_URL_SCHEME`，本地验收请用 `npm run dev` 或 Netlify 镜像。
- 打卡、反馈、问卷都还没有跨设备同步与账号体系。
- 计划的时间轴只是排期建议，没有做真实训练反馈驱动的自动重排（例如「上周 RPE 偏高就回退一档」）；要做得靠训练记录反推，属于下一步。
- **在 dev server 运行时编辑源码会让 Vite 监听崩溃**：编辑工具写临时文件会触发 `EBUSY: resource busy or locked, watch 'app/lib/.xxx.ts.tmpdir/...'`，进程直接退出。改代码前先停 `npm run dev`，改完再重启。

## 11. 2026-09-13 全需求补充（App 化 + 相机矫正 + 登录系统）

对应 2026-09-12 需求清单的 10 条，全部落在 Web 版；通过 `npx tsc --noEmit`、`npm run lint`、13/13 测试、`npm run build:netlify` 与 `npm run build`，并用真实 HTTP 请求验收了完整认证链路。

### 11.1 入场缓冲页（约 1 秒）

- `KinetixApp.tsx` 的 `SplashScreen`：宣传词「不是给身材打分。是帮训练排优先级。」+ 网格背景 + 扫描线 + 进度条。
- `sessionStorage` 的 `kinetix_splash_v1` 保证每个浏览器会话只显示一次；展示 1.3 秒后 0.42 秒淡出，点击可跳过；期间 `body.splash-locked` 锁滚动。
- 首帧渲染为 `pending` 不输出 DOM，避免 SSR 水合闪烁。

### 11.2 相机采集 + 实时姿态矫正（提高精准度）

- 新文件 `app/lib/pose-capture.ts`：VIDEO 模式独立 landmarker（与照片分析的 IMAGE 模式互不影响）、`evaluateLandmarks` 逐项检查（识别到人体 / 头脚完整入镜 / 手臂自然下垂 / 正面朝向或侧身转体）、`drawPoseOverlay` 骨架叠加、视频抽样评估 `createVideoProbe/probeFrame/probeResult`（检出率 55% + 稳定度 45%）。
- 新组件 `app/components/CameraCapture.tsx`：相机弹窗（getUserMedia + 镜像预览 + 实时检查清单 + 顶部提示），四种模式：`front`（严格正面）、`side`(严格侧面)、`checkin-photo`（快速）、`checkin-video`（快速 + MediaRecorder ≤8 秒）。
- 评估上传卡片新增「相机拍摄」按钮，拍完的 File 直接进入原分析流程；分析端 `pose-analysis.ts` 的二次校验（`validatePose`）保持不变，两道防线。
- 视频打卡录制期间逐帧 `probeFrame`，停止后只回传评估分 + 一张 320px 缩略图，视频 Blob 立即丢弃，不保存不上传。

### 11.3 打卡升级（文字 / 拍照 / 视频 / 选项 + 评估系统）

- `TrainingLab.tsx` 的 `CheckInPanel` 增加 `checkin-modes` 四模式切换。
- `CheckinEntry` 扩展 `kind/photo/score/scoreDetail/tags`；`readCheckins()` 继续兼容升级旧的 `string[]` 和纯文字记录。
- 视频打卡显示「动作完成度 / 100」+ 检出率/稳定度说明；拍照打卡只存约 320px 缩略图；选项打卡是部位（多选）× 时长 × 强度 chips，自动拼成一句话。
- 最近记录显示打卡方式徽标与缩略图，可编辑/删除。

### 11.4 流程图 × 时间轴

- 新组件 `app/components/FlowTimeline.tsx`：五步（拍摄采集 → 姿态校验 → 本地分析 → 训练处方 → 打卡追踪），每步标注用时预期，挂在原理板块末尾。
- 桌面横向轨道（复用 plan-timeline 的画法），≤800px 自动转纵向。

### 11.5 手机端 App 适配

- `public/manifest.webmanifest` + `layout.tsx` 的 `manifest`/`appleWebApp`/`viewportFit: cover`：可「添加到主屏幕」独立运行。
- ≤800px 出现 `mobile-nav` 底部导航（评估 / 训练 / 打卡 / 我的），`env(safe-area-inset-bottom)` 适配全面屏；「打卡」通过 `kinetix:open-checkin` 事件直达打卡 Tab。

### 11.6 登录系统（用户 / 管理员）

- 新表 `users`（`username` 唯一 + `password_hash` + `role`）与 `auth_sessions`（token + 过期时间），见 `db/schema.ts`。
- `app/lib/auth-core.ts`：PBKDF2-SHA256（10 万轮 + 随机盐）哈希与常数时间比较、用户名/密码校验规则（纯函数，无 next 依赖）。
- `app/lib/auth-server.ts` + `/api/auth/{register,login,logout,me,password}`：httpOnly cookie 会话 30 天；`currentSessionUser`/`requireAdmin` 供路由鉴权。
- `db/index.ts` 的 `ensureDbSchema()`：本地 miniflare 空 D1 用 `CREATE TABLE IF NOT EXISTS` 兜底建表，并在没有管理员时播种默认管理员 **admin / Kinetix@2026**（上线前必须改密）。生产 D1 已有表时全部是无害空操作。
- `app/components/AccountPanel.tsx`：登录/注册抽屉、改密、退出；管理员额外显示看板（`/api/admin/overview`，仅 admin 角色可访问），汇总账户/数字报告/建议反馈/问卷提交四项计数与最近记录。
- 静态镜像无服务端时明确提示「登录服务不可用」，本机打卡与评估流程不受影响。

### 11.7 建议渠道与问卷（接管理员看板）

- FeedbackCenter 交互不变（折叠入口 + mailto 兜底）；服务端收集走原 `/api/feedback`，管理员看板按 `kind` 分组展示，问卷原始答案在 `payload_json`。

### 11.8 本轮踩坑

- shell 环境从 Git Bash 切到 cmd 后，heredoc 追加 CSS 被截断（文件在 `display: fl` 处断掉）；改用 Node 脚本读写文件修复。**cmd 下不要用 heredoc 改文件，统一走 Node/工具**。
- PowerShell 5.1 `Invoke-RestMethod` 发中文 JSON 会按 GBK 编码发出，导致服务端校验 400 的假故障；验收中文 API 用 `node -e "fetch(...)"`。
- 深层 API 路由的相对 import 要数准层级（`app/api/auth/x/route.ts` 到根是 `../../../`）。
