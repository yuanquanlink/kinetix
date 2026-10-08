from __future__ import annotations

from pathlib import Path
from typing import Iterable

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "_assets"
OUT_DESIGN = ROOT / "KINETIX-体序智练-详细设计说明书.docx"
OUT_MANUAL = ROOT / "KINETIX-体序智练-用户操作手册.docx"

INK = "111511"
LIME = "C9FF38"
MUTED = "647064"
PALE = "F2F5EF"
LINE = "CBD3C8"
WHITE = "FFFFFF"
WARN = "FFF4D6"
RED_PALE = "FFE7E2"


def set_cell_fill(cell, color: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), color)


def set_cell_border(cell, color: str = LINE, size: str = "6") -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    borders = tc_pr.first_child_found_in("w:tcBorders")
    if borders is None:
        borders = OxmlElement("w:tcBorders")
        tc_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = f"w:{edge}"
        el = borders.find(qn(tag))
        if el is None:
            el = OxmlElement(tag)
            borders.append(el)
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), size)
        el.set(qn("w:color"), color)


def set_repeat_table_header(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def font(run, size: float | None = None, bold: bool | None = None, color: str = INK, name: str = "Microsoft YaHei") -> None:
    run.font.name = name
    run._element.rPr.rFonts.set(qn("w:eastAsia"), name)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    run.font.color.rgb = RGBColor.from_string(color)


def configure(doc: Document, short_title: str) -> None:
    section = doc.sections[0]
    section.top_margin = Cm(2.0)
    section.bottom_margin = Cm(1.8)
    section.left_margin = Cm(2.2)
    section.right_margin = Cm(2.0)
    section.header_distance = Cm(0.8)
    section.footer_distance = Cm(0.8)

    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Microsoft YaHei"
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    normal.font.size = Pt(10.5)
    normal.font.color.rgb = RGBColor.from_string(INK)
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.35

    for name, size, color in [("Title", 30, INK), ("Heading 1", 19, INK), ("Heading 2", 14, INK), ("Heading 3", 11.5, MUTED)]:
        st = styles[name]
        st.font.name = "Microsoft YaHei"
        st._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
        st.font.size = Pt(size)
        st.font.bold = True
        st.font.color.rgb = RGBColor.from_string(color)
        st.paragraph_format.space_before = Pt(10)
        st.paragraph_format.space_after = Pt(7)
        st.paragraph_format.keep_with_next = True

    header = section.header.paragraphs[0]
    header.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    run = header.add_run(f"KINETIX 体序智练  /  {short_title}")
    font(run, 8.5, True, MUTED)

    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = footer.add_run("训练参考，非医疗诊断  ·  2026-09-17  ·  ")
    font(r, 8, False, MUTED)
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), "PAGE")
    footer._p.append(fld)


def add_cover(doc: Document, subtitle: str, doc_type: str, hero: bool = True) -> None:
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(24)
    r = p.add_run("KINETIX  /  体序智练")
    font(r, 12, True, MUTED)

    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(16)
    r = p.add_run(subtitle)
    font(r, 30, True, INK)

    p = doc.add_paragraph()
    r = p.add_run(doc_type)
    font(r, 16, True, MUTED)

    tag = doc.add_table(rows=1, cols=1)
    tag.alignment = WD_TABLE_ALIGNMENT.LEFT
    c = tag.cell(0, 0)
    set_cell_fill(c, LIME)
    set_cell_border(c, LIME)
    p = c.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("先看懂动作，再决定练什么")
    font(r, 11, True, INK)

    if hero and (ASSETS / "kinetix-hero.png").exists():
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(14)
        p.add_run().add_picture(str(ASSETS / "kinetix-hero.png"), width=Inches(5.75))

    meta = doc.add_table(rows=5, cols=2)
    meta.alignment = WD_TABLE_ALIGNMENT.CENTER
    meta.autofit = False
    rows = [
        ("版本", "V2.2 · 路演交付版"),
        ("文档日期", "2026 年 9 月 17 日"),
        ("队伍名称", "待补充"),
        ("参赛成员", "待补充"),
        ("学校 / 指导教师", "待补充"),
    ]
    for idx, (a, b) in enumerate(rows):
        meta.columns[0].width = Cm(4.0)
        meta.columns[1].width = Cm(10.8)
        for j, value in enumerate((a, b)):
            c = meta.cell(idx, j)
            c.text = value
            c.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            set_cell_border(c)
            if j == 0:
                set_cell_fill(c, PALE)
            for rr in c.paragraphs[0].runs:
                font(rr, 9.5, j == 0, INK if j == 0 else MUTED)
    doc.add_page_break()


def heading(doc: Document, text: str, level: int = 1) -> None:
    p = doc.add_heading(text, level=level)
    if level == 1:
        p.paragraph_format.page_break_before = True if len(doc.paragraphs) > 4 else False
        pPr = p._p.get_or_add_pPr()
        pBdr = OxmlElement("w:pBdr")
        bottom = OxmlElement("w:bottom")
        bottom.set(qn("w:val"), "single")
        bottom.set(qn("w:sz"), "18")
        bottom.set(qn("w:space"), "4")
        bottom.set(qn("w:color"), LIME)
        pBdr.append(bottom)
        pPr.append(pBdr)


def para(doc: Document, text: str, bold_prefix: str | None = None, color: str = INK, align=None) -> None:
    p = doc.add_paragraph()
    if align is not None:
        p.alignment = align
    if bold_prefix and text.startswith(bold_prefix):
        r = p.add_run(bold_prefix)
        font(r, 10.5, True, color)
        r = p.add_run(text[len(bold_prefix):])
        font(r, 10.5, False, color)
    else:
        r = p.add_run(text)
        font(r, 10.5, False, color)


def bullets(doc: Document, items: Iterable[str], numbered: bool = False) -> None:
    for idx, item in enumerate(items, 1):
        p = doc.add_paragraph(style=None if numbered else "List Bullet")
        p.paragraph_format.left_indent = Cm(0.55)
        p.paragraph_format.first_line_indent = Cm(-0.2)
        r = p.add_run(f"{idx}.  {item}" if numbered else item)
        font(r, 10.2, False, INK)


def callout(doc: Document, title: str, text: str, kind: str = "info") -> None:
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    c = table.cell(0, 0)
    fill = PALE if kind == "info" else WARN if kind == "warn" else RED_PALE
    set_cell_fill(c, fill)
    set_cell_border(c, LIME if kind == "info" else "E7B43C" if kind == "warn" else "E26A55", "10")
    p = c.paragraphs[0]
    r = p.add_run(title + "\n")
    font(r, 10.5, True, INK)
    r = p.add_run(text)
    font(r, 9.6, False, MUTED)
    doc.add_paragraph().paragraph_format.space_after = Pt(0)


def table(doc: Document, headers: list[str], rows: list[list[str]], widths: list[float] | None = None, font_size: float = 8.7) -> None:
    t = doc.add_table(rows=1, cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    set_repeat_table_header(t.rows[0])
    for j, h in enumerate(headers):
        c = t.cell(0, j)
        set_cell_fill(c, INK)
        set_cell_border(c, INK)
        c.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        p = c.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(h)
        font(r, font_size, True, WHITE)
        if widths:
            c.width = Cm(widths[j])
    for i, row in enumerate(rows):
        cells = t.add_row().cells
        for j, value in enumerate(row):
            c = cells[j]
            set_cell_border(c)
            if i % 2 == 1:
                set_cell_fill(c, "F8FAF6")
            c.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            p = c.paragraphs[0]
            r = p.add_run(str(value))
            font(r, font_size, False, INK)
            if widths:
                c.width = Cm(widths[j])
    doc.add_paragraph().paragraph_format.space_after = Pt(0)


def image(doc: Document, filename: str, caption: str, width: float = 2.75) -> None:
    path = ASSETS / filename
    if not path.exists():
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(str(path), width=Inches(width))
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(caption)
    font(r, 8.5, False, MUTED)


def add_toc(doc: Document, title: str, items: list[str]) -> None:
    heading(doc, title, 1)
    for idx, item in enumerate(items, 1):
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(5)
        r = p.add_run(f"{idx:02d}  {item}")
        font(r, 11, True if idx <= 3 else False, INK if idx <= 3 else MUTED)
    callout(doc, "阅读方式", "本文档为路演交付版：可用于评委阅读、项目答辩和团队交接。页码为 Word 字段，打开后可按 F9 更新。")


def build_design() -> None:
    doc = Document()
    configure(doc, "详细设计说明书")
    add_cover(doc, "从三视图评估到训练闭环", "详细设计说明书")
    add_toc(doc, "文档目录", [
        "文档控制与产品边界", "项目概述", "需求与使用场景", "总体架构", "微信小程序设计", "后端服务设计", "视觉与算法设计", "轻量 3D 数字人方案", "数据库设计", "API 接口设计", "身份认证与安全", "隐私与数据生命周期", "部署设计", "测试与验收", "风险、限制与路线图", "附录",
    ])

    heading(doc, "1. 文档控制与产品边界")
    table(doc, ["项目", "内容"], [
        ["文档标识", "KINETIX-DDS-V2.2"], ["适用产品", "KINETIX 体序智练微信小程序"], ["前端", "Taro 4.2.1 + React 18 + TypeScript"], ["后端", "FastAPI + MediaPipe Pose + CloudBase Run"], ["数据库", "CloudBase PostgreSQL"], ["当前阶段", "后端已在线；小程序已构建，公开发布仍需微信平台提审"],
    ], [4.0, 11.0], 9)
    callout(doc, "状态边界", "已完成不等于已公开上架。当前已验证后端健康检查、构建和自动化测试；真实用户样本精度、全链路真机回归、微信审核通过仍需人工完成。", "warn")
    bullets(doc, [
        "本产品对身材与体态输出“训练线索”，不做医疗诊断、疾病筛查或审美打分。",
        "轻量 3D 数字人是按比例参数可视化，不是用户真实身体扫描或 SMPL 高保真重建。",
        "问卷云端统计按当前产品决策暂缓；本地问卷功能保留。",
        "反馈已可写入数据库；QQ 邮箱自动通知需配置 SMTP 授权码后才能启用。",
    ])

    heading(doc, "2. 项目概述")
    para(doc, "KINETIX 体序智练是一个以“训练优先级”为核心的微信小程序。用户提供正面、侧面和背面全身照，系统完成拍摄质量评估、姿态关键点提取、身材比例计算、体型分类和体态倾向识别，再将结果转换为训练优先级、计划和打卡记录。")
    table(doc, ["核心问题", "产品回答"], [
        ["我应该先练什么？", "按置信度和严重度输出最多 3 项训练优先级"],
        ["拍摄不够标准怎么办？", "绿/黄/红三级宽容引导；黄色可继续并在报告中说明误差"],
        ["如何形成闭环？", "评估 → 优先级 → 计划 → 打卡 → 四周复测"],
        ["数据怎样保护？", "授权后上传，分析后删除原图，默认仅保存派生结果"],
    ], [5.3, 9.7])
    image(doc, "01-home-mobile.png", "当前小程序首页真实截图", 2.55)

    heading(doc, "3. 需求与使用场景")
    heading(doc, "3.1 用户角色", 2)
    table(doc, ["角色", "核心能力", "权限边界"], [
        ["游客", "查看展示内容、使用本地记录", "不写入账号云数据"],
        ["注册用户", "评估、保存报告、计划、打卡、反馈", "仅访问本人数据"],
        ["管理员", "用户、反馈、评估统计、审计日志", "管理路由要求 admin 角色"],
    ], [2.8, 7.0, 5.2])
    heading(doc, "3.2 主要用例", 2)
    bullets(doc, [
        "UC-01：用户注册/登录，后端建立会话并返回访问凭证。",
        "UC-02：用户授权拍照，按正、侧、背顺序拍摄或从相册选择。",
        "UC-03：系统评估全身入镜、居中、画面占比、倾斜和亮度。",
        "UC-04：系统生成体型、比例、体态倾向、优势/优先项和轻量 3D 参数。",
        "UC-05：用户按报告优先级生成计划，通过视频、照片或文字完成打卡。",
        "UC-06：管理员查看聚合统计、处理反馈并审计关键操作。",
    ])

    heading(doc, "4. 总体架构")
    table(doc, ["层级", "技术/组件", "职责"], [
        ["表现层", "微信小程序 + Taro/React", "拍摄引导、骨架叠加、报告、计划、打卡、管理端"],
        ["接入层", "HTTPS + JSON + multipart/form-data", "身份凭证、图片上传、错误码与限制"],
        ["应用层", "FastAPI", "账号、评估编排、计划、打卡、反馈、管理"],
        ["视觉层", "MediaPipe Pose + segmentation", "33 关键点、人体轮廓、质量分级、比例与体态代理指标"],
        ["数据层", "CloudBase PostgreSQL", "用户隔离的报告、计划、打卡、反馈与审计数据"],
        ["运行层", "CloudBase Run（CPU）", "容器化运行、健康检查、环境变量与弹性实例"],
    ], [2.6, 5.0, 7.4])
    callout(doc, "典型调用链", "小程序申请评估 ID → 分别上传 front/side/back → 调用 analyze → MediaPipe 三次推理 → 计算派生指标 → 原图在 finally 中清理 → 按用户意愿保存结构化报告。")

    heading(doc, "5. 微信小程序设计")
    table(doc, ["页面", "路径", "主要职责"], [
        ["首页", "pages/index/index", "产品价值、快速进入评估、数据摘要"],
        ["评估", "pages/assess/index", "三视图管理、上传、触发分析"],
        ["拍摄引导", "pages/capture/index", "按角度引导、状态提示、返回图片"],
        ["报告", "pages/body-report/index", "体型、比例、体态、数字人、优先项"],
        ["计划", "pages/plan/index", "周期、频次、动作排期和报告关联"],
        ["打卡", "pages/checkin/index", "视频/照片/文字记录与主观指标"],
        ["我的", "pages/profile/index", "账号、本地数据迁移、历史报告、反馈"],
        ["登录/注册", "pages/auth/index", "账号创建、会话初始化"],
        ["管理端", "pages/admin/index", "仅 admin 可见的统计与处理界面"],
    ], [3.0, 5.2, 6.8], 8.3)
    para(doc, "设计系统采用深色石墨底色、荧光黄绿强调色、大字标题和数据卡片。底部保持首页/评估/计划/打卡/我的五个主入口，减少评估后跳出任务的概率。")

    heading(doc, "6. 后端服务设计")
    table(doc, ["模块", "职责", "关键机制"], [
        ["account_routes", "注册、登录、刷新、个人信息、密码、销号", "PBKDF2-HMAC-SHA256；会话令牌仅存哈希"],
        ["main", "评估创建、三视图上传、分析、查询、删除", "文件类型/大小检查；所有权检查；原图强制清理"],
        ["business_routes", "计划、打卡、媒体分析、反馈、同意记录", "client_record_id 用于准幂等同步"],
        ["admin_routes", "管理仪表盘、用户状态、反馈、统计、审计日志", "基于角色的服务端授权"],
        ["vision/domain", "关键点、轮廓、质量、比例、体态和文案", "关键点 visibility ≥ 0.5；阈值分级"],
        ["storage/security", "数据库适配、存储、密码和会话", "PostgreSQL/本地兼容；用户级过滤"],
    ], [3.1, 5.4, 6.5])

    heading(doc, "7. 视觉与算法设计")
    heading(doc, "7.1 图像预处理与关键点", 2)
    bullets(doc, [
        "仅接收 JPEG、PNG 和 WebP，默认单张最大 12 MB；上传后做真实图片解码校验。",
        "按 EXIF 修正方向，再将最长边缩放到不超过 1280 像素，以稳定 CPU 推理时间。",
        "MediaPipe Pose：static_image_mode=True，model_complexity=1，enable_segmentation=True，min_detection_confidence=0.5。",
        "提取 33 个关键点，同时使用分割掩码估计头、腰、臀和整体高度。",
    ])
    heading(doc, "7.2 拍摄质量分级", 2)
    table(doc, ["检测项", "绿色", "黄色", "红色/拦截"], [
        ["全身关键点可见率", "≥ 0.89", "0.67–0.89", "< 0.67"],
        ["中心偏移", "< 0.12", "0.12–0.20", "≥ 0.20"],
        ["人体高度占比", "0.60–0.90", "0.50–0.95 之内但非绿", "< 0.50 或 > 0.95"],
        ["双肩倾斜角", "< 8°", "8°–15°", "≥ 15°"],
        ["平均亮度", "≥ 0.22", "0.14–0.22", "< 0.14"],
    ], [4.2, 3.4, 4.0, 3.4], 8.1)
    callout(doc, "宽容策略", "只要某张照片出现红色指标，后端返回 422/CAPTURE_RETAKE_REQUIRED。全部非红即允许分析；如任一视图为黄色，报告明确标注约 5%–10% 误差。")
    heading(doc, "7.3 身材比例", 2)
    table(doc, ["指标", "公式", "参考带", "备注"], [
        ["头肩比", "肩宽 ÷ 头宽", "2.10–2.50", "头宽来自轮廓估计"],
        ["头身比", "身体高度 ÷ 头长", "7.00–8.00", "头长来自轮廓估计"],
        ["臂身比", "肩—肘—腕长度 + 肩宽 ÷ 身高", "0.95–1.05", "二维虚拟臂展"],
        ["肩腰比", "肩宽 ÷ 腰部轮廓宽", "0.90–1.20", "用于体型判定"],
        ["腿长指数", "髋至踝平均长度 ÷ 身高", "0.45–0.55", "直接关键点计算"],
        ["腰臀比", "腰宽 ÷ 臀宽", "0.70–0.90", "二维宽度，非周长"],
    ], [2.5, 6.4, 2.7, 3.4], 8)
    heading(doc, "7.4 体型分类", 2)
    table(doc, ["类型", "条件"], [
        ["苹果型", "腰臀比 ≥ 1.02 且肩腰比 ≤ 1.02"],
        ["倒三角型", "肩臀代理比 > 1.08"],
        ["梨型", "肩臀代理比 < 0.92"],
        ["直筒型（H 型）", "|肩腰比−1| ≤ 0.08 且 |腰臀比−1| ≤ 0.08"],
        ["均衡型", "其余情形"],
    ], [4.0, 11.0])
    heading(doc, "7.5 体态倾向与分级", 2)
    table(doc, ["项目", "二维代理值", "正常/轻度/中度/重度阈值"], [
        ["高低肩", "正面与背面肩线角平均", "<3° / 3–6° / 6–10° / ≥10°"],
        ["头前引", "|耳 x−肩 x| ÷ 躯干长", "<4% / 4–8% / 8–13% / ≥13%"],
        ["圆肩驼背", "|肩 x−髋 x| ÷ 躯干长", "<5% / 5–10% / 10–16% / ≥16%"],
        ["X/O 型腿倾向", "|膝距/踝距−1|", "<0.10 / 0.10–0.20 / 0.20–0.32 / ≥0.32"],
        ["骨盆前倾倾向", "肩—髋与髋—膝水平关系", "<8% / 8–14% / 14–22% / ≥22%"],
    ], [3.2, 5.8, 6.0], 8)
    callout(doc, "算法诚实性", "圆肩驼背和骨盆前倾均为二维代理指标；骨盆项因无 ASIS/PSIS 专用点而降低置信度，不用于诊断。", "warn")

    heading(doc, "8. 轻量 3D 数字人方案")
    para(doc, "当前采用“预设体型 + 局部缩放”方案，用于在小程序中低成本地展示身材结构倾向。该方案区别于 SMPL：它不尝试还原用户脸部、皮肤或真实身体细节。")
    table(doc, ["参数", "映射逻辑", "限制区间"], [
        ["preset", "来自 body_type_code", "rectangle/pear/apple/inverted_triangle/balanced"],
        ["shoulder_scale", "clamp(肩腰比)", "0.82–1.22"],
        ["waist_scale", "当前基准值", "1.00"],
        ["hip_scale", "clamp(1/腰臀比)", "0.82–1.22"],
        ["leg_scale", "clamp(腿长指数/0.50)", "0.88–1.15"],
        ["torso_scale", "2−leg_scale", "与腿长连动"],
    ], [3.5, 7.2, 4.3])
    bullets(doc, [
        "渲染层可使用小程序 WebGL Canvas 或 threejs-miniprogram，支持水平旋转和限制缩放。",
        "后续若升级 SMPL，需增加模型授权核查、单独 GPU 推理服务、更严格隐私同意与性能降级通道。",
    ])

    heading(doc, "9. 数据库设计")
    table(doc, ["表", "主要用途", "关键关系/约束"], [
        ["users", "用户、角色、训练目标与同意版本", "username/openid_hash 唯一；支持软删除"],
        ["sessions", "访问会话", "token_hash 唯一；级联用户"],
        ["training_plans", "周期训练计划", "归属用户；可关联 source_report_id"],
        ["checkins", "每日打卡与媒体分析", "可关联计划；client_record_id 幂等"],
        ["questionnaires", "本来用于问卷答案", "云统计当前暂缓"],
        ["feedback", "建议/问题/联系方式和管理回复", "status/email_status 跟踪处理"],
        ["consent_records", "用户授权证据", "记录类型、版本、结果和时间"],
        ["pending_assessments", "未完成的三视图任务", "归属用户"],
        ["admin_audit_logs", "管理员重要操作", "保留 action/target/result"],
        ["assessment_records", "评估主记录与完整 JSON", "original_images_retained 默认 0"],
        ["keypoints", "每个视图的关键点", "(评估,视图,点索引) 联合主键"],
        ["ratio_data", "比例数值与置信度", "(评估,指标) 联合主键"],
        ["posture_findings", "体态结果和分级", "(评估,项目) 联合主键"],
        ["reports", "优势、优先项、总结", "assessment_id 一对一"],
    ], [3.3, 6.0, 5.7], 7.7)
    callout(doc, "数据隔离", "业务查询通过服务端 user_id 限定所有权；数据库对 anon/authenticated 撤销表权限，仅服务账号拥有读写权。")

    heading(doc, "10. API 接口设计")
    table(doc, ["分组", "方法与路径", "说明"], [
        ["健康", "GET /health", "返回状态、模型、设备与数据库后端"],
        ["账号", "POST /api/v1/auth/register | login | logout | refresh", "注册、登录、退出和刷新"],
        ["账号", "GET /auth/me; PATCH /auth/profile | password; DELETE /auth/account", "账号管理"],
        ["评估", "POST /assessments", "需 consent_granted=true，创建三视图任务"],
        ["评估", "POST /assessments/{id}/views/{front|side|back}", "multipart 上传，校验所有权、格式和大小"],
        ["评估", "POST /assessments/{id}/analyze", "返回 BodyReport；红色质量返回 422"],
        ["评估", "GET /assessments[/{id}]; DELETE /assessments/{id}", "历史、详情、中止或删除"],
        ["计划", "GET/POST /plans; PATCH/DELETE /plans/{id}", "计划 CRUD"],
        ["打卡", "GET/POST /checkins; PATCH/DELETE /checkins/{id}", "打卡 CRUD"],
        ["打卡", "POST /checkins/analyze-media", "按视频/照片媒体类型返回辅助结果"],
        ["反馈", "POST /feedback; GET /feedback/mine", "提交并查看本人反馈"],
        ["同意", "POST /consents", "记录明示同意"],
        ["管理", "GET /admin/dashboard | users | feedback | assessments/stats | audit-logs", "仅 admin"],
        ["管理", "PATCH /admin/users/{id}/status; PATCH /admin/feedback/{id}", "状态处理并写审计日志"],
    ], [2.2, 7.4, 5.4], 7.6)
    para(doc, "通用错误约定：400 表示参数或流程错误；401 表示未登录/会话失效；403 表示未授权或角色不符；404 表示资源不存在或非本人数据；413 表示文件过大；415 表示图片类型/内容无法解码；422 表示拍摄质量需重拍。")

    heading(doc, "11. 身份认证与安全")
    bullets(doc, [
        "密码在服务端使用 PBKDF2-HMAC-SHA256 加盐派生，不保存明文密码。",
        "会话表仅保存 token_hash，同时记录到期、撤销和最近使用时间。",
        "每个用户资源接口都用当前身份的 user_id 查询，避免水平越权。",
        "管理路由同时校验登录态和 role=admin，对用户状态/反馈状态的更改写入审计日志。",
        "CORS 来源由 KINETIX_ALLOWED_ORIGINS 环境变量限制，生产环境不应配置通配符。",
        "管理员密码、数据库密码、QQ SMTP 授权码和 CloudBase 密钥只放入平台密文环境变量，不写入文档或 Git。",
    ])

    heading(doc, "12. 隐私与数据生命周期")
    table(doc, ["阶段", "处理", "用户控制"], [
        ["收集前", "显示用途、风险和保留策略", "未同意时 create assessment 返回 403"],
        ["上传", "三张照片只为本次分析暂存", "可中止评估并删除任务"],
        ["分析", "生成关键点、比例、体态和报告", "黄色质量有明确误差提示"],
        ["分析后", "finally 路径无论成功失败都调用 purge_originals", "可选是否保存派生报告"],
        ["使用期", "按用户隔离保存计划、打卡、反馈", "可修改密码、退出、删除评估或销号"],
    ], [3.0, 7.5, 4.5], 8.4)

    heading(doc, "13. 部署设计")
    table(doc, ["组件", "当前部署", "健康/发布状态"], [
        ["后端 API", "CloudBase Run 服务 kinetix-api", "已可访问 /health 和 /docs"],
        ["数据库", "CloudBase PostgreSQL", "14 张业务表；应用端连通"],
        ["小程序", "Taro 生成 weapp 构建产物", "构建已通过；还需开发者工具上传和微信审核"],
    ], [3.1, 6.0, 5.9])
    heading(doc, "13.1 生产环境变量", 2)
    table(doc, ["变量", "用途", "注意"], [
        ["KINETIX_DATABASE_URL", "PostgreSQL 连接串", "密文保存"],
        ["KINETIX_ALLOWED_ORIGINS", "CORS 允许来源", "生产值必须精确"],
        ["KINETIX_MAX_UPLOAD_MB", "单张图片大小上限", "默认 12"],
        ["KINETIX_*_SECRET", "各类运行密钥", "不出现在文档、日志和截图"],
        ["SMTP_*", "可选反馈邮件通知", "QQ 邮箱使用授权码，非登录密码"],
    ], [4.0, 6.0, 5.0])
    heading(doc, "13.2 微信公开发布必做项", 2)
    bullets(doc, [
        "在微信公众平台配置 request/uploadFile 合法域名，必须使用 HTTPS 并满足平台要求。",
        "补齐小程序隐私保护指引，准确声明相机、相册、身体照片和派生数据的用途。",
        "如平台要求，完成备案或其他资质流程。",
        "在微信开发者工具使用真实 AppID 构建，进行真机回归，上传版本，提交审核后发布。",
    ], numbered=True)

    heading(doc, "14. 测试与验收")
    table(doc, ["证据", "当前结果", "能证明什么", "不能证明什么"], [
        ["后端自动化测试", "7 项通过", "账号、权限、打卡媒体、业务域核心逻辑", "真实人体数据集精度"],
        ["OpenAPI 结构", "28 条路径", "接口表面完整性", "所有路径的压测与安全渗透"],
        ["数据库 migration", "14 张表", "云端数据模型已定义", "长期容量与备份恢复"],
        ["小程序生产构建", "已通过", "Taro 到 weapp 产物可生成", "微信审核通过或全部真机兼容"],
        ["后端健康检查", "status=ok", "在线服务、CPU 模型和 PostgreSQL 连通", "峰值并发与长时间稳定性"],
    ], [3.1, 3.0, 4.4, 4.5], 7.7)
    heading(doc, "14.1 上线前验收用例", 2)
    bullets(doc, [
        "完整链路：注册 → 三视图上传 → 报告 → 计划 → 视频/照片/文字打卡 → 历史数据。",
        "边界照片：过暗、半身、偏移、身体倾斜、宽松衣物、遮挡和多人画面。",
        "安全：访问他人评估、普通用户访问管理路由、过期会话、重放和上传伪图片。",
        "隐私：成功、失败、中止三种流程后均检查原始照片不被保留。",
        "精度：使用经过同意的多体型样本，与人工标注/重复拍摄做一致性评估。",
    ])

    heading(doc, "15. 风险、限制与路线图")
    table(doc, ["风险", "影响", "当前措施", "后续动作"], [
        ["二维照片不等于三维人体", "身体厚度、骨盆和脚部方向误差", "明示代理指标和置信度", "引入经授权数据集与专业标注"],
        ["衣着/光线/机位", "轮廓和比例波动", "宽容质量分级+误差提示", "小程序端实时 Pose 与 5 帧平滑"],
        ["CPU 推理峰值", "排队或超时", "图片缩放、稳定模型复杂度", "压测后设定弹性上限和任务队列"],
        ["训练建议被当成诊断", "健康风险", "全流程免责与疼痛停止提示", "引入专业人员审核和高风险转介"],
        ["微信审核/备案", "无法公开访问", "已准备发布清单", "团队按平台流程补齐并提审"],
    ], [3.3, 3.4, 4.2, 4.1], 7.5)
    heading(doc, "15.1 版本路线", 2)
    table(doc, ["阶段", "目标", "成功标志"], [
        ["V2.2 当前", "三视图评估、报告、计划、打卡、账号、管理与云数据", "真机核心链路通过"],
        ["V2.3 上线", "合法域名、隐私指引、真机回归、微信提审", "获得可公开访问版本"],
        ["V3.0 数据验证", "多样本精度、重复性和健身人员复核", "发布适用范围和量化评估报告"],
        ["V3.x 可选", "SMPL/GPU 高保真、动作视频逐帧评估", "授权、成本、隐私和精度均达标"],
    ], [3.0, 7.0, 5.0])

    heading(doc, "16. 附录")
    heading(doc, "16.1 BodyReport 主要字段", 2)
    table(doc, ["字段", "含义"], [
        ["id / created_at / model_version", "评估标识、时间和可追溯模型版本"],
        ["body_type / body_type_code", "体型文案和程序代码"],
        ["confidence / capture_quality / quality_notice", "整体置信度、绿/黄质量与误差提示"],
        ["ratios", "6 项比例，含公式、参考带、状态和置信度"],
        ["posture", "5 项体态倾向，含严重度、证据、置信度和建议"],
        ["strengths / priorities / summary", "优势、训练优先级与总结"],
        ["avatar", "数字人预设与肩/腰/臀/腿/躯干缩放参数"],
        ["views / disclaimer", "三视图质量证据与非医疗声明"],
    ], [5.2, 9.8])
    heading(doc, "16.2 路演时的技术回答", 2)
    bullets(doc, [
        "为什么不直接给身材打分？——产品要回答训练先后顺序，而不是制造外形焦虑。",
        "为什么不用 GPU/SMPL？——当前目标是在无 GPU 条件下做出可部署、可使用的闭环，高保真是经过数据验证后的升级项。",
        "怎么保护隐私？——明示同意、最少化上传、分析后删原图、用户数据隔离、审计管理操作。",
        "精度怎么证明？——当前只宣称工程逻辑和可运行性已验证；真实样本精度将通过重复拍摄、人工标注和专业复核进一步验证。",
    ])

    doc.save(OUT_DESIGN)


def build_manual() -> None:
    doc = Document()
    configure(doc, "用户操作手册")
    add_cover(doc, "拍摄、报告、计划、打卡", "用户操作手册")
    add_toc(doc, "使用指南", [
        "使用前须知", "快速开始", "注册与登录", "完成三视图评估", "阅读身材体型报告", "生成训练计划", "视频/照片/文字打卡", "训练视频与抖音搜索", "历史数据与个人中心", "反馈建议", "管理员操作", "隐私与数据删除", "常见问题", "上线前团队清单",
    ])

    heading(doc, "1. 使用前须知")
    callout(doc, "不是医疗诊断", "KINETIX 对照片的分析仅用于健身训练参考。如出现疼痛、麻木、明显活动受限或术后恢复需求，请停止自测并咨询专业人员。", "warn")
    table(doc, ["项目", "建议"], [
        ["设备", "可正常使用微信小程序的手机，允许相机和相册权限"],
        ["网络", "稳定的 Wi-Fi/4G/5G；三张图片需上传到分析服务"],
        ["环境", "全身光线均匀，背景尽量简洁，镜头与躯干中部基本等高"],
        ["衣着", "贴身但不紧绷的运动服，避免长外套、宽松裤裙和遮挡关节"],
        ["拍摄帮助", "建议由他人持机或使用支架，不使用广角边缘"],
    ], [3.5, 11.5])

    heading(doc, "2. 快速开始")
    table(doc, ["步骤", "操作", "完成标志"], [
        ["1", "进入首页，点击“开始 90 秒引导评估”", "进入评估页"],
        ["2", "登录/注册后，阅读并确认照片分析授权", "建立评估任务"],
        ["3", "依次完成正面、侧面、背面照片", "3 个卡位都显示照片"],
        ["4", "提交分析，如遇红色项按提示重拍", "打开体型报告"],
        ["5", "查看前 1–3 项训练优先级，生成计划", "计划页出现新周期"],
        ["6", "用视频、照片或文字完成打卡", "时间轴出现记录"],
    ], [1.5, 8.0, 5.5])
    image(doc, "01-home-mobile.png", "首页：从主按钮开始评估", 2.8)

    heading(doc, "3. 注册与登录")
    heading(doc, "3.1 创建账号", 2)
    bullets(doc, [
        "在“我的”页点击“登录 / 注册”。",
        "输入用户名、昵称和密码。密码至少 8 位，应同时包含字母和数字。",
        "阅读隐私说明后提交注册；成功后会自动进入登录态。",
    ], numbered=True)
    heading(doc, "3.2 本机数据迁移", 2)
    para(doc, "未登录时已创建的本机打卡和反馈不会自动上传。登录后在“我的 → 账号与同步”中点击“同步本机打卡与反馈”，确认后才会写入当前账号。")
    callout(doc, "账号安全", "不要将管理员口令、数据库密码或邮箱授权码发给他人。密码不会以明文存入数据库。")

    heading(doc, "4. 完成三视图评估")
    heading(doc, "4.1 正面", 2)
    bullets(doc, ["面向镜头，双脚与髋同宽，脚尖朝前。", "双臂自然放在身体两侧，不要紧贴腰部。", "保持头、肩、髋、膝、踝和脚部完整入镜。"])
    heading(doc, "4.2 侧面", 2)
    bullets(doc, ["身体转向侧面，头部和胸廓随身体一起转动，不单独扭头。", "双脚基本重合，手臂稍微离开躯干，便于看清肩、髋、膝。", "不刻意抬胸、收腹或探头，保持日常自然站姿。"])
    heading(doc, "4.3 背面", 2)
    bullets(doc, ["背对镜头，保持双肩放松。", "长发建议扎起，避免遮挡肩颈和背部。", "双脚与髋同宽，不叠腿、不一边承重。"])
    heading(doc, "4.4 颜色状态是什么意思", 2)
    table(doc, ["状态", "意义", "用户操作"], [
        ["绿色", "全身、位置、距离、倾斜和亮度基本合适", "保持不动，立即拍摄"],
        ["黄色", "有轻微偏差，但仍可继续", "可按提示微调，也可继续；报告会标注误差"],
        ["红色", "人体严重缺失、太偏、太近/远、过暗或倾斜过大", "按提示重新摆位，否则不能分析"],
    ], [2.3, 7.3, 5.4])
    callout(doc, "黄色也能继续", "为了减少反复拍摄，轻微偏差不会强制拦截。黄色照片生成的报告会显示“数据可能存在 5%–10% 误差”。", "warn")

    heading(doc, "5. 阅读身材体型报告")
    image(doc, "05-body-report-mobile.png", "报告页：体型、优先级、比例和体态线索", 3.0)
    table(doc, ["区域", "怎么看", "注意"], [
        ["质量与置信度", "先看绿/黄质量和总体 confidence", "黄色时优先考虑复测"],
        ["体型", "显示更接近哪一类轮廓", "不是审美打分或永久标签"],
        ["比例", "同时看数值、参考带、公式和置信度", "头、腰、臀的部分数值为轮廓估计"],
        ["体态倾向", "看正常/轻度/中度/重度，再看置信度", "不能用于临床诊断"],
        ["优先级", "优先执行置信度较高、级别较高的 1–3 项", "出现疼痛时不强行训练"],
        ["数字人", "旋转查看肩/腰/臀/腿比例倾向", "是轻量比例模型，非真实身体复刻"],
    ], [3.0, 7.0, 5.0], 8.2)
    callout(doc, "建议复测方式", "使用同一房间、同一相机高度、相似衣着和时间段，每 4 周复测一次。不要用单次小幅波动判定训练效果。")

    heading(doc, "6. 生成训练计划")
    image(doc, "07-report-linked-plan.png", "报告优先级与训练计划的关联", 2.85)
    bullets(doc, [
        "在报告底部点击“按优先级生成计划”。",
        "选择主要目标、计划周期和每周频次。时间不确定时，优先从每周 2–3 次开始。",
        "检查时间轴：不要在连续两天安排同一部位的高强度训练。",
        "如使用账号云端保存，确保页面显示“已同步”或重新打开后仍能查看。",
    ], numbered=True)
    heading(doc, "6.1 训练安全标准", 2)
    table(doc, ["项目", "正常可继续", "需降级/停止"], [
        ["呼吸", "稍喘但能说完短句", "胸闷、明显呼吸困难或头晕"],
        ["疼痛", "肌肉发力和轻微疲劳", "关节刺痛、放射痛、麻木或动作越做越痛"],
        ["动作质量", "能保持平稳和可控速度", "无法控制关节路径或明显代偿"],
        ["主观用力 RPE", "初期建议 5–7/10", "连续超过 8/10 并且恢复差"],
    ], [3.0, 6.0, 6.0])

    heading(doc, "7. 视频/照片/文字打卡")
    table(doc, ["方式", "准确度优先级", "适用场景", "用户应做什么"], [
        ["视频", "高", "需要看动作过程、稳定性和节奏", "完整拍摄 1–3 次动作，保证关键关节入镜"],
        ["照片", "中", "检查某一关键位置", "在标准动作节点拍摄，避免模糊"],
        ["文字", "低", "无法拍摄或快速记录", "按标准模板描述动作、组数、RPE、不适与练后反馈"],
    ], [2.2, 3.1, 4.2, 5.5], 8)
    heading(doc, "7.1 文字打卡标准模板", 2)
    callout(doc, "可复制的记录标准", "动作：杯式深蹲｜组数：3×8｜RPE：6/10｜稳定性：8/10｜不适：0/10｜标准要点：膝盖跟随脚尖、脚底三点着地、躯干稳定｜练后：呼吸可恢复，无关节疼痛。")
    bullets(doc, [
        "如记录不适，请写明部位、强度（0–10）、出现在动作的哪个阶段以及停止后是否缓解。",
        "视频/照片分析是对动作线索的辅助总结，不能代替教练现场纠正。",
    ])

    heading(doc, "8. 训练视频与抖音搜索")
    para(doc, "当前产品可以根据报告优先级生成搜索关键词，再跳转到抖音或相关视频平台进行搜索。这是“关键词搜索链接”，不是抖音内容的自动抓取、镜像上传或内容背书。")
    table(doc, ["选视频原则", "合格信号", "警惕信号"], [
        ["讲解", "清楚说明起始位、关节路径、呼吸和常见代偿", "只展示数量、缺少风险提示"],
        ["示范", "镜头能看到关键关节，速度可观察", "快速剪辑、美颜遮挡或严重广角变形"],
        ["难度", "提供初级版/退阶选项", "强调“必须坚持”，忽略疼痛和个体差异"],
        ["来源", "作者身份和内容系列可追溯", "夸大疗效、承诺短期绝对改变"],
    ], [3.1, 6.1, 5.8], 8.2)
    callout(doc, "本地视频", "用户可从本机选择训练视频用于打卡分析。公开发布前应检查小程序媒体大小限制、上传超时和隐私说明。", "warn")

    heading(doc, "9. 历史数据与个人中心")
    image(doc, "02-profile-mobile.png", "个人中心：账号、历史报告、本机数据迁移与管理员入口", 2.85)
    bullets(doc, [
        "查看最近体型报告：点击历史列表中的某次记录，报告页将恢复对应结果。",
        "修改密码：输入当前密码、新密码和二次确认，成功后请重新登录。",
        "安全退出：在公用设备试用后一定退出，不要仅关闭小程序。",
        "问卷：当前仍保存在本机，不应在管理端声称已完成云端统计。",
    ])

    heading(doc, "10. 反馈建议")
    bullets(doc, [
        "在“我的”或反馈入口选择问题类型和类别。",
        "写明手机型号、微信版本、发生步骤、预期结果和实际结果；如需回访再填联系方式。",
        "提交后反馈会保存到当前账号的数据库，管理员可在后台处理和回复。",
        "QQ 邮箱自动通知在 SMTP 未配置时不会发送；这不影响数据库接收反馈。",
    ], numbered=True)

    heading(doc, "11. 管理员操作")
    callout(doc, "管理员入口只对 admin 显示", "如普通用户账号看不到“进入管理员端”，这是正常权限控制。管理员口令不写在本手册中。")
    table(doc, ["模块", "操作", "注意"], [
        ["仪表盘", "查看用户、计划、打卡、反馈等聚合指标", "聚合数据不应暴露原始身体照片"],
        ["用户", "查看账号并更改启用/禁用状态", "操作前确认目标用户，结果会进入审计日志"],
        ["反馈", "按状态筛选、填写管理回复、更新处理状态", "不在回复中索要密码或敏感医疗信息"],
        ["评估统计", "查看质量等级和体型分布", "仅用于产品优化，不对个人做审美评判"],
        ["审计日志", "查看管理员、动作、对象、结果和时间", "发生误操作时用于追溯"],
    ], [3.0, 7.4, 4.6], 8.2)
    para(doc, "登录管理端后，先确认页面显示的环境是生产还是测试。参赛演示建议使用专门的演示用户，不展示真实个人联系方式、密钥或原始照片。")

    heading(doc, "12. 隐私与数据删除")
    table(doc, ["数据", "是否上传", "默认处理"], [
        ["正/侧/背原始照片", "是，仅为分析", "成功或失败后都删除"],
        ["关键点、比例、体态和报告", "可保存", "按用户同意保存派生数据"],
        ["计划、打卡和反馈", "登录后可上传", "只有当前用户和经授权管理员能访问"],
        ["本机历史", "否，除非用户主动同步", "留在当前设备"],
    ], [4.0, 4.2, 6.8])
    bullets(doc, [
        "删除某次评估：在历史报告或评估详情中找到删除功能，阅读确认弹窗后执行。",
        "销号：从账号设置提交销号。这是不可逆操作，路演演示时不要使用主管理员账号测试。",
    ])

    heading(doc, "13. 常见问题")
    table(doc, ["现象", "可能原因", "处理方法"], [
        ["提示未检测到完整人体", "脚/头被裁切、遮挡、背景干扰", "后退、放低或抬高镜头，保证从头到脚完整入镜"],
        ["一直是黄色", "轻微偏移、距离或光线不理想", "按提示微调；如无法改善可继续，再根据报告提示复测"],
        ["提示图片过大或格式不支持", "单张超过限制或非 JPEG/PNG/WebP", "在手机里裁剪/压缩，或重新拍摄常见格式"],
        ["分析超时", "网络波动或 CPU 实例冷启动", "保留三张图，等待片刻后重试；不要连续多次点击"],
        ["登录后看不到旧打卡", "旧数据仍在本地", "在“我的”中主动点击同步本机数据"],
        ["普通用户打不开管理端", "账号角色不是 admin", "这是正常权限控制；请使用经授权的管理员账号"],
        ["反馈提交成功但邮箱没收到", "SMTP 通知未配置或发送失败", "管理员先在后台处理；团队后续配置 QQ SMTP 授权码"],
    ], [3.6, 5.2, 6.2], 8)

    heading(doc, "14. 上线前团队清单")
    table(doc, ["序号", "任务", "完成判定", "责任人"], [
        ["01", "在微信后台配置 API/request/uploadFile 合法域名", "真机不关闭域名校验也能分析", "待补充"],
        ["02", "补全隐私保护指引和服务条款", "相机/相册/照片/派生数据用途表述准确", "待补充"],
        ["03", "真机回归 1 次完整链路", "注册至打卡全流程通过，无模拟数据混入", "待补充"],
        ["04", "检查原始照片在成功/失败/取消后的删除", "三种路径均无原图残留", "待补充"],
        ["05", "用演示账号准备一套报告和打卡", "不包含真实敏感信息，断网时也有备用截图", "待补充"],
        ["06", "微信开发者工具上传并提审", "版本通过审核并发布", "待补充"],
        ["07", "可选配置 QQ SMTP 通知", "反馈提交后邮箱收到非敏感摘要", "待补充"],
    ], [1.4, 6.4, 5.5, 1.7], 7.8)
    callout(doc, "路演前 10 分钟最后检查", "后端 /health 可访问；微信真机已登录演示账号；三张演示照合规；管理员页面不暴露口令/密钥；PPT 和截图离线备份已打开检查。", "warn")

    doc.save(OUT_MANUAL)


if __name__ == "__main__":
    build_design()
    build_manual()
    print(OUT_DESIGN)
    print(OUT_MANUAL)
