import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Presentation, PresentationFile } from '@oai/artifact-tool';

const ROOT = 'C:/Users/YOUR_USER/Documents/Codex/2026-07-21/w/路演交付材料-2026-09-17';
const WORKSPACE = 'C:/Users/YOUR_USER/Documents/Codex/2026-07-21/w';
const BUILD = path.join(ROOT, '_build');
const ASSETS = path.join(ROOT, '_assets');
const OUT = path.join(ROOT, 'KINETIX-体序智练-路演比赛.pptx');
const SKILL_DIR = 'C:/Users/YOUR_USER/.codex/plugins/cache/openai-primary-runtime/presentations/26.909.12148/skills/presentations';
const PYTHON = 'C:/Users/YOUR_USER/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe';
const FONT = 'Microsoft YaHei';
const BG = '#070A08';
const SURFACE = '#111611';
const LINE = '#2A342B';
const INK = '#F5F7F2';
const MUTED = '#A2ACA2';
const LIME = '#C9FF38';
const GOLD = '#FFCB66';
const RED = '#FF7B72';

await fs.mkdir(BUILD, { recursive: true });
const presentation = Presentation.create({ slideSize: { width: 1280, height: 720 } });

function box(slide, x, y, w, h, fill = 'none', radius = 'rect', line = 'none', width = 0) {
  return slide.shapes.add({ geometry: radius, position: { left: x, top: y, width: w, height: h }, fill, line: { fill: line, width } });
}

function text(slide, value, x, y, w, h, size = 28, color = INK, bold = false, align = 'left') {
  const shape = slide.shapes.add({ geometry: 'textbox', position: { left: x, top: y, width: w, height: h }, fill: 'none', line: { fill: 'none', width: 0 } });
  shape.text = value;
  shape.text.style = { typeface: FONT, fontSize: size, color, bold, alignment: align, autoFit: 'shrinkText' };
  return shape;
}

function title(slide, value, sub = '') {
  text(slide, value, 64, 42, 1148, 64, 36, INK, true);
  if (sub) text(slide, sub, 66, 104, 1110, 38, 17, MUTED, false);
  box(slide, 64, 142, 72, 4, LIME);
}

function footer(slide, n) {
  text(slide, 'KINETIX 体序智练', 64, 676, 320, 24, 13, '#667067', true);
  text(slide, String(n).padStart(2, '0'), 1160, 676, 54, 24, 13, '#667067', true, 'right');
}

async function addImage(slide, filename, x, y, w, h, fit = 'contain', radius = 'roundRect', alt = '') {
  const bytes = await fs.readFile(path.join(ASSETS, filename));
  return slide.images.add({ blob: bytes, contentType: 'image/png', alt: alt || filename, fit, position: { left: x, top: y, width: w, height: h }, geometry: radius, borderRadius: 'rounded-xl' });
}

function addNotes(slide, body) {
  slide.speakerNotes.textFrame.setText(body);
}

function stage(slide, n, label, desc, x, active = false) {
  text(slide, String(n).padStart(2, '0'), x, 276, 54, 32, 17, active ? BG : LIME, true, 'center');
  if (active) box(slide, x - 4, 267, 62, 50, LIME, 'roundRect');
  text(slide, label, x - 10, 334, 125, 40, 24, INK, true);
  text(slide, desc, x - 10, 384, 140, 72, 16, MUTED);
}

// 01 Cover
{
  const s = presentation.slides.add(); s.background.fill = BG;
  await addImage(s, 'kinetix-hero.png', 0, 0, 1280, 720, 'cover', 'rect', '抽象人体姿态关键点视觉');
  box(s, 0, 0, 690, 720, '#060806');
  text(s, 'KINETIX', 72, 86, 480, 54, 23, LIME, true);
  text(s, '体序智练', 72, 154, 510, 86, 56, INK, true);
  text(s, '基于多视角人体关键点的\n训练优先级决策微信小程序', 72, 258, 520, 128, 30, INK, true);
  text(s, '从正面、侧面与背面照片提取体态线索，\n把评估结果转化为训练计划和持续反馈。', 76, 412, 500, 86, 19, MUTED);
  text(s, '项目团队：待补充    指导老师：待补充', 76, 618, 520, 28, 15, '#7D887E');
  addNotes(s, '开场建议：我们关注的不是给身材打分，而是回答一个更实用的问题：用户当前应该先练什么。项目已完成微信小程序构建、云端后端与数据库部署。封面视觉为抽象技术插画，不代表真实检测结果。');
}

// 02 Problem
{
  const s = presentation.slides.add(); s.background.fill = BG; title(s, '训练决策缺少个人依据', '用户获得大量动作内容，却很难判断自己的优先训练方向');
  text(s, '“我知道要练，\n但不知道先练哪里。”', 72, 206, 520, 150, 44, INK, true);
  box(s, 650, 190, 4, 350, LIME);
  text(s, '训练前', 704, 206, 140, 34, 18, LIME, true);
  text(s, '照片条件不统一，体态观察容易受角度、光线和遮挡影响。', 704, 246, 430, 66, 22, INK);
  text(s, '训练中', 704, 346, 140, 34, 18, LIME, true);
  text(s, '泛化教程没有结合个人比例、动作控制和训练目标排序。', 704, 386, 430, 66, 22, INK);
  text(s, '训练后', 704, 486, 140, 34, 18, LIME, true);
  text(s, '打卡留下了记录，却没有形成下一周期的调整依据。', 704, 526, 430, 66, 22, INK);
  footer(s, 2); addNotes(s, '这一页只描述产品要解决的具体问题，不引用未经验证的市场规模。强调三个断点：采集不规范、内容不个性化、反馈没有进入下一轮计划。');
}

// 03 Loop
{
  const s = presentation.slides.add(); s.background.fill = BG; title(s, '一条可持续的训练闭环', '评估只负责给出起点，真正的价值来自后续训练与反馈');
  box(s, 92, 300, 1060, 3, '#344037');
  stage(s, 1, '采集', '正面、侧面、背面全身照', 102, true);
  stage(s, 2, '评估', '关键点、比例与体态线索', 322);
  stage(s, 3, '排序', '形成训练优先级', 542);
  stage(s, 4, '执行', '按周期完成计划', 762);
  stage(s, 5, '反馈', '视频、照片或文字打卡', 982);
  text(s, '每次反馈都会成为下一周期调整的依据', 332, 528, 620, 54, 28, LIME, true, 'center');
  footer(s, 3); addNotes(s, '五个环节对应小程序的核心导航和数据结构。介绍时不要把评估当作一次性报告，而要强调评估、计划、打卡、调整构成持续循环。');
}

// 04 Product
{
  const s = presentation.slides.add(); s.background.fill = BG; title(s, '微信小程序产品形态', '用户无需安装新应用，90 秒引导即可进入首次评估');
  await addImage(s, '01-home-mobile.png', 76, 166, 346, 488, 'contain', 'roundRect', 'KINETIX 微信小程序首页');
  text(s, '首页直接说明评估目标', 508, 182, 610, 44, 29, INK, true);
  text(s, '01', 510, 265, 58, 32, 17, LIME, true); text(s, '拍摄前说明隐私和使用边界', 584, 260, 500, 48, 22, INK);
  text(s, '02', 510, 345, 58, 32, 17, LIME, true); text(s, '正、侧、背三种轮廓分别引导', 584, 340, 500, 48, 22, INK);
  text(s, '03', 510, 425, 58, 32, 17, LIME, true); text(s, '报告结论直接连接训练计划', 584, 420, 500, 48, 22, INK);
  text(s, '04', 510, 505, 58, 32, 17, LIME, true); text(s, '账号数据同步到腾讯云数据库', 584, 500, 500, 48, 22, INK);
  text(s, '当前形态：Taro 微信小程序', 510, 604, 440, 30, 16, MUTED);
  footer(s, 4); addNotes(s, '这是项目真实界面截图。首页先建立用户预期，再进入 90 秒引导评估。项目使用 Taro 开发，但最终交付和发布目标始终是微信小程序。');
}

// 05 Capture guidance
{
  const s = presentation.slides.add(); s.background.fill = BG; title(s, '三视角拍摄与宽容度分级', '绿色直接通过，黄色提示但允许继续，红色只拦截严重问题');
  const xs = [96, 445, 794]; const labels = ['正面', '侧面', '背面'];
  for (let i = 0; i < 3; i++) {
    box(s, xs[i], 196, 278, 330, SURFACE, 'roundRect', LINE, 2);
    text(s, labels[i], xs[i], 218, 278, 38, 25, INK, true, 'center');
    box(s, xs[i] + 94, 278, 90, 90, '#222A23', 'ellipse', '#49554B', 2);
    box(s, xs[i] + 70, 375, 138, 118, '#222A23', 'roundRect', '#49554B', 2);
    text(s, i === 0 ? '肩髋对称' : i === 1 ? '耳肩与躯干' : '背部轴线', xs[i], 548, 278, 32, 17, LIME, true, 'center');
  }
  text(s, '绿色', 158, 604, 70, 30, 17, LIME, true); text(s, '合格', 226, 604, 70, 30, 17, MUTED);
  text(s, '黄色', 484, 604, 70, 30, 17, GOLD, true); text(s, '提示但可拍', 552, 604, 110, 30, 17, MUTED);
  text(s, '红色', 836, 604, 70, 30, 17, RED, true); text(s, '严重缺失才拦截', 904, 604, 160, 30, 17, MUTED);
  footer(s, 5); addNotes(s, '拍摄引导采用宽容策略，目标是减少反复重拍。连续多帧出现同一问题才提示，黄色状态允许用户继续并在报告中标注误差。');
}

// 06 Algorithm
{
  const s = presentation.slides.add(); s.background.fill = BG; title(s, '人体关键点与规则计算', 'MediaPipe Pose 提取 33 个关键点，CPU 环境即可运行');
  const y = 220;
  const blocks = [
    ['多视角输入', '正面 / 侧面 / 背面'],
    ['关键点提取', '肩、髋、膝、踝等 33 点'],
    ['质量校验', '完整度、居中、占比、倾斜'],
    ['比例与体态', '距离、角度、相对位置'],
    ['训练排序', '按目标与偏差权重排序'],
  ];
  blocks.forEach((b, i) => {
    const x = 58 + i * 244;
    box(s, x, y, 200, 128, i === 4 ? '#19230F' : SURFACE, 'roundRect', i === 4 ? LIME : LINE, 2);
    text(s, b[0], x + 16, y + 20, 168, 34, 20, i === 4 ? LIME : INK, true, 'center');
    text(s, b[1], x + 18, y + 62, 164, 48, 15, MUTED, false, 'center');
    if (i < blocks.length - 1) text(s, '›', x + 205, y + 35, 36, 50, 40, LIME, true, 'center');
  });
  text(s, '肩髋比 = 肩宽 / 髋宽', 118, 430, 310, 34, 19, INK, true);
  text(s, '头身比 = 身高 / 头长', 490, 430, 300, 34, 19, INK, true);
  text(s, '膝轴线偏移 = 膝点到髋踝轴线距离 / 身高', 800, 430, 380, 55, 19, INK, true);
  text(s, '输出属于训练参考，不作医疗诊断。拍摄条件和二维投影会影响估计精度。', 180, 554, 920, 52, 19, GOLD, true, 'center');
  footer(s, 6); addNotes(s, '算法采用可解释规则，不把二维照片包装成精确医学测量。关键点只在置信度达到阈值后参与计算，拍摄偏差会降低报告置信度。');
}

// 07 Report
{
  const s = presentation.slides.add(); s.background.fill = BG; title(s, '报告把检测结果转化为训练语言', '体型结构、身体比例、体态线索和训练优先级在同一页面呈现');
  await addImage(s, '05-body-report-mobile.png', 74, 160, 370, 500, 'contain', 'roundRect', '身材体型评估报告页面');
  text(s, '报告输出', 520, 184, 280, 42, 29, INK, true);
  text(s, '体型结构倾向', 522, 260, 260, 32, 18, LIME, true); text(s, '直筒、梨型、倒三角等结构分类', 522, 296, 600, 38, 21, INK);
  text(s, '身材比例', 522, 364, 260, 32, 18, LIME, true); text(s, '头肩比、头身比、肩髋比、腿长指数', 522, 400, 600, 38, 21, INK);
  text(s, '体态线索', 522, 468, 260, 32, 18, LIME, true); text(s, '肩线、耳肩偏移、骨盆线与膝轴线', 522, 504, 600, 38, 21, INK);
  text(s, '诚实标注', 522, 572, 260, 32, 18, GOLD, true); text(s, '显示置信度和拍摄误差，不评价外貌', 522, 608, 600, 38, 21, INK);
  footer(s, 7); addNotes(s, '截图来自真实产品报告页。3D 展示采用轻量比例模型，用于帮助用户理解结构，不宣称是真实身体复刻。');
}

// 08 Plan
{
  const s = presentation.slides.add(); s.background.fill = BG; title(s, '报告直接生成训练计划', '计划根据报告重点、训练目标、周期和每周频率形成可执行安排');
  await addImage(s, '07-report-linked-plan.png', 760, 160, 360, 500, 'contain', 'roundRect', '报告联动训练计划页面');
  text(s, '从结论到行动', 86, 182, 520, 46, 31, INK, true);
  text(s, '01', 92, 276, 55, 30, 17, LIME, true); text(s, '报告给出训练重点顺序', 168, 270, 470, 42, 23, INK);
  text(s, '02', 92, 356, 55, 30, 17, LIME, true); text(s, '用户选择塑形、力量、活动或体能目标', 168, 350, 500, 56, 23, INK);
  text(s, '03', 92, 452, 55, 30, 17, LIME, true); text(s, '系统生成 4 / 8 / 12 周训练节奏', 168, 446, 480, 42, 23, INK);
  text(s, '04', 92, 532, 55, 30, 17, LIME, true); text(s, '后续评估重新排序训练重点', 168, 526, 470, 42, 23, INK);
  footer(s, 8); addNotes(s, '这一页强调评估不是终点。计划页已经支持报告联动、目标选择、周期和训练频率配置。');
}

// 09 Check-in
{
  const s = presentation.slides.add(); s.background.fill = BG; title(s, '打卡证据按准确度分层', '系统明确区分视频、照片和文字，不把不同证据当成同等可靠');
  const data = [
    { label: '视频', sub: '最多抽取 24 帧', w: 860, c: LIME, note: '动作幅度、稳定性与多帧一致性' },
    { label: '照片', sub: '单帧关键点', w: 650, c: '#90C826', note: '静态姿势与关键点可见度' },
    { label: '文字', sub: '用户自述', w: 430, c: '#58664E', note: '按填写标准生成低置信度反馈' },
  ];
  data.forEach((d, i) => {
    const y = 206 + i * 132;
    text(s, d.label, 90, y, 120, 42, 27, INK, true);
    text(s, d.sub, 90, y + 45, 180, 28, 15, MUTED);
    box(s, 286, y + 6, d.w, 48, d.c, 'roundRect');
    text(s, d.note, 304, y + 14, d.w - 36, 30, 17, i === 2 ? INK : BG, true);
  });
  text(s, '出现疼痛、麻木或明显受限时，系统优先给出停止加量和专业咨询提示。', 160, 610, 960, 42, 19, GOLD, true, 'center');
  footer(s, 9); addNotes(s, '视频分析精度来自多帧证据，不代表医学诊断。文字打卡要求用户填写完成度、稳定性、主观用力和不适情况，系统会降低其置信度。');
}

// 10 Architecture
{
  const s = presentation.slides.add(); s.background.fill = BG; title(s, '已上线的技术架构', '微信小程序、FastAPI 服务和 PostgreSQL 数据库形成完整云端链路');
  const blocks = [
    { x: 72, w: 230, t: 'Taro 微信小程序', d: '拍摄、报告、计划、打卡、管理员端' },
    { x: 382, w: 240, t: 'CloudBase Run', d: 'FastAPI 容器服务\n公开 HTTPS 与小程序访问' },
    { x: 702, w: 220, t: '分析引擎', d: 'MediaPipe Pose\n比例与体态规则' },
    { x: 1002, w: 210, t: 'PostgreSQL', d: '用户、评估、计划\n打卡、反馈、审计' },
  ];
  blocks.forEach((b, i) => {
    box(s, b.x, 238, b.w, 190, i === 1 ? '#19230F' : SURFACE, 'roundRect', i === 1 ? LIME : LINE, 2);
    text(s, b.t, b.x + 16, 270, b.w - 32, 38, 22, i === 1 ? LIME : INK, true, 'center');
    text(s, b.d, b.x + 18, 326, b.w - 36, 70, 16, MUTED, false, 'center');
    if (i < blocks.length - 1) text(s, '›', b.x + b.w + 22, 300, 46, 56, 40, LIME, true, 'center');
  });
  text(s, '环境：kinetix-prod-d7g69tt5p561e636c', 100, 512, 440, 28, 16, MUTED);
  text(s, '服务：kinetix-api', 100, 550, 320, 28, 16, MUTED);
  text(s, '健康检查：status ok / cloudbase-postgresql', 560, 512, 560, 30, 19, LIME, true);
  text(s, '最小实例 0，最大实例 1，适合当前比赛演示与低成本试运行', 560, 554, 610, 40, 17, MUTED);
  footer(s, 10); addNotes(s, '架构已真实部署，不是设计图。后端运行在 CloudBase Run，数据库为 CloudBase PostgreSQL。当前使用 CPU 推理和单实例上限，适合比赛演示与早期试运行。');
}

// 11 Privacy
{
  const s = presentation.slides.add(); s.background.fill = BG; title(s, '隐私与安全边界', '身体照片属于敏感信息，产品从授权、存储和结论表达三个层面降低风险');
  const rows = [
    ['01  明确授权', '上传前单独说明用途，用户可撤回照片分析授权'],
    ['02  原图清理', '服务完成分析后清理原图，数据库保存结构化结果'],
    ['03  数据隔离', '账号会话、用户归属和管理员权限由服务端校验'],
    ['04  结果边界', '报告标注置信度与拍摄误差，不作医疗诊断'],
    ['05  安全运维', 'API 密钥只存云端环境变量，管理员操作保留审计记录'],
  ];
  rows.forEach((r, i) => {
    const y = 180 + i * 88;
    text(s, r[0], 96, y, 240, 36, 20, LIME, true);
    text(s, r[1], 350, y - 2, 780, 44, 22, INK);
    box(s, 96, y + 54, 1034, 2, '#202820');
  });
  footer(s, 11); addNotes(s, '比赛演示时主动说明隐私边界。微信正式发布前还需要在公众平台完成用户隐私保护指引、合法域名和备案审核。');
}

// 12 Validation
{
  const s = presentation.slides.add(); s.background.fill = BG; title(s, '当前验证状态', '用可复核的工程证据说明项目完成度，不用虚构用户增长');
  const nums = [
    ['7', '后端自动化测试', '注册登录、权限、打卡与算法边界'],
    ['28', '线上 API 路径', 'OpenAPI 可读取'],
    ['14', '云端业务表', '用户、评估、计划、反馈与审计'],
    ['9', '小程序页面', '首页到管理员端'],
  ];
  nums.forEach((d, i) => {
    const x = 76 + i * 294;
    text(s, d[0], x, 192, 240, 92, 58, LIME, true, 'center');
    text(s, d[1], x, 290, 240, 34, 20, INK, true, 'center');
    text(s, d[2], x + 10, 336, 220, 58, 15, MUTED, false, 'center');
  });
  box(s, 86, 454, 1100, 3, LINE);
  text(s, '已完成', 100, 490, 150, 32, 18, LIME, true); text(s, '云后端、PostgreSQL、管理员账号、小程序生产构建', 260, 486, 850, 42, 22, INK);
  text(s, '仍需人工', 100, 554, 150, 32, 18, GOLD, true); text(s, '微信公众平台合法域名、隐私指引、备案与提交审核', 260, 550, 850, 42, 22, INK);
  text(s, '待真实验证', 100, 618, 150, 32, 18, RED, true); text(s, '真实用户规模、付费转化与长期训练效果', 260, 614, 850, 42, 22, INK);
  footer(s, 12); addNotes(s, '工程数字来自 2026-09-17 的实际检查。当前没有足够真实用户数据，因此不展示增长率、留存率或商业收入。');
}

// 13 Closing
{
  const s = presentation.slides.add(); s.background.fill = BG;
  text(s, 'KINETIX', 72, 74, 320, 42, 22, LIME, true);
  text(s, '让每次训练，\n都有更清楚的优先级。', 72, 156, 660, 142, 46, INK, true);
  text(s, '近期目标', 76, 368, 150, 34, 18, LIME, true);
  text(s, '完成微信审核，邀请首批真实用户测试拍摄通过率、报告理解度和训练计划完成率。', 76, 410, 640, 80, 22, INK);
  text(s, '后续方向', 76, 522, 150, 34, 18, LIME, true);
  text(s, '优化移动端实时关键点提示，评估预制 3D 模型与 SMPL 服务的成本，再决定是否升级。', 76, 564, 680, 70, 20, INK);
  box(s, 824, 124, 340, 430, SURFACE, 'roundRect', LINE, 2);
  text(s, '团队信息', 862, 170, 260, 38, 25, INK, true, 'center');
  text(s, '团队名称：待补充\n\n项目负责人：待补充\n\n团队成员：待补充\n\n指导老师：待补充\n\n学校 / 学院：待补充', 862, 244, 260, 248, 18, MUTED, false, 'left');
  text(s, '谢谢', 974, 596, 140, 46, 26, LIME, true, 'center');
  footer(s, 13); addNotes(s, '结尾不要承诺尚未完成的实时 3D 重建。当前优先完成微信审核和真实用户测试，再用数据决定后续模型投入。团队信息请在赛前补齐。');
}

const draft = path.join(BUILD, 'kinetix-roadshow-candidate.pptx');
await (await PresentationFile.exportPptx(presentation)).save(draft);

const { finalizePresentation } = await import(pathToFileURL(path.join(SKILL_DIR, 'container_tools/artifact_tool_utils.mjs')).href);
await finalizePresentation({
  workspaceDir: WORKSPACE,
  candidatePath: draft,
  finalPath: OUT,
  pythonExecutable: PYTHON,
  integrityValidatorPath: path.join(SKILL_DIR, 'container_tools/inspect_presentation_package_integrity.py'),
  layoutValidatorPath: path.join(SKILL_DIR, 'container_tools/inspect_presentation_layout_geometry.py'),
  layoutArgs: ['--expected-slide-size-emu', '12192000,6858000', '--validate-heading-fit'],
  explicitTotalSlideCount: 13,
  requiredNativeTableOwnerSlides: [],
  requiredNativeChartOwnerSlides: [],
  fontPolicy: { basis: 'design', families: [FONT] },
  verifyArtifactToolImport: true,
  receiptPath: path.join(WORKSPACE, '.codex-finalizer', 'kinetix-roadshow.validation.json'),
});

console.log(OUT);
