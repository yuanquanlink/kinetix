from __future__ import annotations

import re
from pathlib import Path

from docx import Document
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_ALIGN_VERTICAL, WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "KINETIX产品报告与使用手册.md"
OUTPUT = ROOT / "docs" / "KINETIX体序产品报告与使用手册终稿.docx"
COVER_IMAGE = ROOT / "public" / "og.png"

BLACK = "111411"
CHARCOAL = "1B211D"
MID = "5E665F"
LIGHT = "F3F5F3"
LIGHT_ALT = "E9EEE9"
BORDER = "D9D9D9"
LIME = "B8FF3D"
WHITE = "FFFFFF"

BODY_FONT = "Microsoft YaHei"
LATIN_FONT = "Aptos"
MONO_FONT = "Consolas"


def set_cell_shading(cell, fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_margins(cell, top=105, start=125, bottom=105, end=125) -> None:
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for margin, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{margin}"))
        if node is None:
            node = OxmlElement(f"w:{margin}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_cell_borders(cell, color=BORDER, size="6") -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    borders = tc_pr.first_child_found_in("w:tcBorders")
    if borders is None:
        borders = OxmlElement("w:tcBorders")
        tc_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = f"w:{edge}"
        element = borders.find(qn(tag))
        if element is None:
            element = OxmlElement(tag)
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), size)
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), color)


def set_repeat_table_header(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def set_row_cant_split(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    cant_split = OxmlElement("w:cantSplit")
    tr_pr.append(cant_split)


def set_run_font(run, east_asia=BODY_FONT, latin=LATIN_FONT, size=None, color=None, bold=None) -> None:
    run.font.name = latin
    run._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), east_asia)
    if size is not None:
        run.font.size = Pt(size)
    if color is not None:
        run.font.color.rgb = RGBColor.from_string(color)
    if bold is not None:
        run.bold = bold


def set_style_font(style, size: float, bold=False, color=BLACK, east_asia=BODY_FONT, latin=LATIN_FONT) -> None:
    style.font.name = latin
    style._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), east_asia)
    style.font.size = Pt(size)
    style.font.bold = bold
    style.font.color.rgb = RGBColor.from_string(color)


def remove_style_paragraph_borders(style) -> None:
    p_pr = style._element.get_or_add_pPr()
    borders = p_pr.find(qn("w:pBdr"))
    if borders is not None:
        p_pr.remove(borders)


def add_field(paragraph, instruction: str) -> None:
    run = paragraph.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = instruction
    separate = OxmlElement("w:fldChar")
    separate.set(qn("w:fldCharType"), "separate")
    text = OxmlElement("w:t")
    text.text = "1"
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.extend((begin, instr, separate, text, end))


def configure_document(doc: Document) -> None:
    section = doc.sections[0]
    section.orientation = WD_ORIENT.PORTRAIT
    section.page_width = Inches(8.5)
    section.page_height = Inches(11)
    section.top_margin = Inches(0.72)
    section.bottom_margin = Inches(0.68)
    section.left_margin = Inches(0.78)
    section.right_margin = Inches(0.72)
    section.header_distance = Inches(0.28)
    section.footer_distance = Inches(0.28)

    styles = doc.styles
    normal = styles["Normal"]
    set_style_font(normal, 10.5)
    normal.paragraph_format.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
    normal.paragraph_format.line_spacing = 1.22
    normal.paragraph_format.space_after = Pt(5)
    normal.paragraph_format.widow_control = True

    title = styles["Title"]
    set_style_font(title, 28, True, BLACK)
    remove_style_paragraph_borders(title)
    title.paragraph_format.space_after = Pt(10)
    title.paragraph_format.keep_with_next = True

    for name, size, before, after in (
        ("Heading 1", 19, 17, 8),
        ("Heading 2", 14.5, 13, 6),
        ("Heading 3", 11.5, 9, 3),
    ):
        style = styles[name]
        set_style_font(style, size, True, BLACK)
        style.paragraph_format.space_before = Pt(before)
        style.paragraph_format.space_after = Pt(after)
        style.paragraph_format.keep_with_next = True
        style.paragraph_format.keep_together = True

    if "Body Compact" not in styles:
        compact = styles.add_style("Body Compact", WD_STYLE_TYPE.PARAGRAPH)
        set_style_font(compact, 9.5, False, MID)
        compact.paragraph_format.line_spacing = 1.12
        compact.paragraph_format.space_after = Pt(3)

    if "Code Line" not in styles:
        code_style = styles.add_style("Code Line", WD_STYLE_TYPE.PARAGRAPH)
        set_style_font(code_style, 9, False, CHARCOAL, MONO_FONT, MONO_FONT)
        code_style.paragraph_format.left_indent = Inches(0.18)
        code_style.paragraph_format.space_before = Pt(2)
        code_style.paragraph_format.space_after = Pt(3)

    doc.core_properties.title = "KINETIX 体序产品报告与使用手册"
    doc.core_properties.subject = "产品报告与使用手册"
    doc.core_properties.author = "KINETIX 项目组"
    doc.core_properties.keywords = "KINETIX, 体序, 健身, 身体评估, 使用手册"


def add_header_footer(section) -> None:
    header = section.header
    p = header.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    r = p.add_run("KINETIX 体序  产品报告与使用手册")
    set_run_font(r, size=8.5, color=MID)

    footer = section.footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("KINETIX  ·  ")
    set_run_font(r, size=8.5, color=MID)
    add_field(p, "PAGE")
    for run in p.runs:
        set_run_font(run, size=8.5, color=MID)


def add_inline_runs(paragraph, text: str, *, color=BLACK, bold=False, size=None) -> None:
    # Supports inline code and bold text while preserving ordinary Chinese prose.
    token_pattern = re.compile(r"(`[^`]+`|\*\*[^*]+\*\*)")
    pos = 0
    for match in token_pattern.finditer(text):
        if match.start() > pos:
            run = paragraph.add_run(text[pos:match.start()])
            set_run_font(run, size=size, color=color, bold=bold)
        token = match.group(0)
        if token.startswith("`"):
            run = paragraph.add_run(token[1:-1])
            set_run_font(run, east_asia=MONO_FONT, latin=MONO_FONT, size=size or 9.5, color=CHARCOAL)
        else:
            run = paragraph.add_run(token[2:-2])
            set_run_font(run, size=size, color=color, bold=True)
        pos = match.end()
    if pos < len(text):
        run = paragraph.add_run(text[pos:])
        set_run_font(run, size=size, color=color, bold=bold)


def add_cover(doc: Document, intro_text: str) -> None:
    section = doc.sections[0]
    section.different_first_page_header_footer = True

    if COVER_IMAGE.exists():
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(14)
        p.add_run().add_picture(str(COVER_IMAGE), width=Inches(6.95))

    p = doc.add_paragraph(style="Title")
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_before = Pt(4)
    p.add_run("KINETIX 体序")

    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(12)
    r = p.add_run("产品报告与使用手册")
    set_run_font(r, size=19, color=BLACK, bold=True)

    meta = doc.add_table(rows=3, cols=2)
    meta.alignment = WD_TABLE_ALIGNMENT.LEFT
    meta.autofit = False
    meta.columns[0].width = Inches(1.16)
    meta.columns[1].width = Inches(5.65)
    values = [
        ("文档版本", "1.0"),
        ("文档日期", "2026 年 9 月 10 日"),
        ("适用产品", "KINETIX 体序健身与身体智能应用"),
    ]
    for idx, (label, value) in enumerate(values):
        row = meta.rows[idx]
        set_row_cant_split(row)
        for cell in row.cells:
            set_cell_margins(cell, 65, 85, 65, 85)
            set_cell_borders(cell, color=WHITE, size="0")
        set_cell_shading(row.cells[0], CHARCOAL)
        set_cell_shading(row.cells[1], LIGHT)
        p1 = row.cells[0].paragraphs[0]
        p1.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r1 = p1.add_run(label)
        set_run_font(r1, size=9.5, color=WHITE, bold=True)
        p2 = row.cells[1].paragraphs[0]
        r2 = p2.add_run(value)
        set_run_font(r2, size=9.5, color=BLACK)

    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.18
    add_inline_runs(p, intro_text, color=MID, size=9.4)

    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(8)
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    r = p.add_run("隐私优先  ·  本地分析  ·  训练闭环")
    set_run_font(r, size=9.5, color=CHARCOAL, bold=True)

    doc.add_page_break()


def add_navigation(doc: Document) -> None:
    doc.add_heading("文档导航", level=1)
    p = doc.add_paragraph()
    add_inline_runs(
        p,
        "本手册把产品说明、操作方法和交接信息放在同一份文档中。阅读产品价值与技术边界时使用第一部分；演示、测试和日常操作时直接进入第二部分。",
        color=MID,
    )

    rows = [
        ("第一部分", "产品报告", "产品定位  用户流程  已完成功能  技术实现  数据边界  部署状态  路线图"),
        ("第二部分", "使用手册", "拍摄准备  身体评估  训练台  动作库  活动记录  故障排查  开发交接"),
    ]
    add_table(doc, [["部分", "内容", "覆盖范围"]] + [list(x) for x in rows])

    doc.add_heading("交付状态说明", level=2)
    for text in (
        "文档依据当前项目源码、功能实现和交接记录编制，已完成项与待验证项分开标注。",
        "公开地址是项目配置中的部署地址。由于历史上存在网络可达性波动，正式演示前仍需现场复核。",
        "身体指标来自二维静态照片，只用于健身训练参考，不用于医疗诊断、康复处方或伤病判断。",
    ):
        add_bullet(doc, text)

    doc.add_heading("推荐阅读路径", level=2)
    steps = [
        "产品接收方先读第 1 至第 7 章，了解定位、完成度、风险和迭代方向。",
        "演示人员重点阅读第 8 至第 14 章，并在演示前按拍摄要求准备两张授权测试照片。",
        "后续开发者阅读第 15 至第 16 章，再结合源码中的交接说明和 Git 历史继续维护。",
    ]
    for i, text in enumerate(steps, start=1):
        add_numbered(doc, text, i)

    doc.add_page_break()


def add_bullet(doc: Document, text: str, level=0) -> None:
    p = doc.add_paragraph(style="List Bullet" if level == 0 else "List Bullet 2")
    p.paragraph_format.space_after = Pt(2.5)
    p.paragraph_format.left_indent = Inches(0.24 + 0.18 * level)
    p.paragraph_format.first_line_indent = Inches(-0.16)
    add_inline_runs(p, text)


def add_numbered(doc: Document, text: str, number=None) -> None:
    # Numbering is intentionally explicit to keep the displayed sequence stable.
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Inches(0.27)
    p.paragraph_format.first_line_indent = Inches(-0.22)
    p.paragraph_format.space_after = Pt(2.5)
    prefix = f"{number}. " if number is not None else ""
    add_inline_runs(p, prefix + text)


def add_table(doc: Document, rows: list[list[str]]) -> None:
    if not rows:
        return
    column_count = max(len(row) for row in rows)
    normalized = [row + [""] * (column_count - len(row)) for row in rows]
    table = doc.add_table(rows=len(normalized), cols=column_count)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False

    usable = 6.96
    max_lengths = []
    for col in range(column_count):
        lengths = [max(2, len(row[col])) for row in normalized]
        max_lengths.append(min(max(lengths), 32))
    total = sum(max_lengths)
    widths = [max(1.05, usable * value / total) for value in max_lengths]
    scale = usable / sum(widths)
    widths = [value * scale for value in widths]

    for row_idx, values in enumerate(normalized):
        row = table.rows[row_idx]
        set_row_cant_split(row)
        if row_idx == 0:
            set_repeat_table_header(row)
        for col_idx, value in enumerate(values):
            cell = row.cells[col_idx]
            cell.width = Inches(widths[col_idx])
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            set_cell_margins(cell)
            set_cell_borders(cell)
            set_cell_shading(cell, CHARCOAL if row_idx == 0 else (LIGHT_ALT if row_idx % 2 == 0 else WHITE))
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.08
            if row_idx == 0:
                p.paragraph_format.keep_with_next = True
            add_inline_runs(
                p,
                value,
                color=WHITE if row_idx == 0 else BLACK,
                bold=row_idx == 0,
                size=8.7 if column_count >= 4 else 9.0,
            )
    doc.add_paragraph().paragraph_format.space_after = Pt(0)


def parse_table(lines: list[str], start: int) -> tuple[list[list[str]], int]:
    rows: list[list[str]] = []
    i = start
    while i < len(lines) and lines[i].strip().startswith("|"):
        parts = [part.strip() for part in lines[i].strip().strip("|").split("|")]
        if not all(re.fullmatch(r":?-{3,}:?", part or "") for part in parts):
            rows.append(parts)
        i += 1
    return rows, i


def parse_intro(lines: list[str]) -> str:
    try:
        start = lines.index("## 文档说明") + 1
    except ValueError:
        return "本文件用于产品说明、演示、测试与后续维护。"
    intro: list[str] = []
    for line in lines[start:]:
        if line.strip() == "<!-- PAGEBREAK -->":
            break
        if line.strip():
            intro.append(line.strip())
    return " ".join(intro)


def build() -> None:
    lines = SOURCE.read_text(encoding="utf-8").splitlines()
    intro = parse_intro(lines)

    doc = Document()
    configure_document(doc)
    add_header_footer(doc.sections[0])
    add_cover(doc, intro)
    add_navigation(doc)

    # Skip source cover and document note; the designed cover already includes them.
    first_break = next((i for i, line in enumerate(lines) if line.strip() == "<!-- PAGEBREAK -->"), -1)
    i = first_break + 1 if first_break >= 0 else 0
    number_counter = 0
    while i < len(lines):
        raw = lines[i]
        line = raw.strip()
        if not line:
            i += 1
            continue
        if line == "<!-- PAGEBREAK -->":
            doc.add_page_break()
            number_counter = 0
            i += 1
            continue
        if line.startswith("|"):
            rows, i = parse_table(lines, i)
            add_table(doc, rows)
            continue
        heading = re.match(r"^(#{1,3})\s+(.+)$", line)
        if heading:
            level = len(heading.group(1))
            text = heading.group(2)
            if text == "7 风险与后续计划":
                doc.add_page_break()
            doc.add_heading(text, level=level)
            number_counter = 0
            i += 1
            continue
        if line.startswith("- "):
            add_bullet(doc, line[2:].strip())
            i += 1
            continue
        numbered = re.match(r"^(\d+)\.\s+(.+)$", line)
        if numbered:
            add_numbered(doc, numbered.group(2), int(numbered.group(1)))
            number_counter += 1
            i += 1
            continue

        p = doc.add_paragraph()
        p.paragraph_format.first_line_indent = Inches(0.22)
        add_inline_runs(p, line)
        i += 1

    doc.settings.update_fields_on_open = True
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    doc.save(OUTPUT)
    print(f"Wrote {OUTPUT}")


if __name__ == "__main__":
    build()
