from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "artifacts"
OUT.mkdir(exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=1)
    errors = []
    page.on("console", lambda msg: errors.append(f"console:{msg.type}:{msg.text}") if msg.type == "error" else None)
    page.on("pageerror", lambda exc: errors.append(f"page:{exc}"))

    page.goto("http://127.0.0.1:4173/", wait_until="networkidle")
    page.get_by_text("不是给身材打分。").wait_for()
    page.wait_for_timeout(1300)
    page.get_by_text("先看懂动作，", exact=False).wait_for()
    page.screenshot(path=str(OUT / "01-home-mobile.png"), full_page=True)

    routes = [
        ("assess", "先把照片拍对。"),
        ("plan", "把重点排进时间里。"),
        ("checkin", "练完，留下一次反馈。"),
        ("profile", "登录你的训练空间。"),
    ]
    for route, heading in routes:
        page.goto(f"http://127.0.0.1:4173/#/pages/{route}/index", wait_until="networkidle")
        page.get_by_text(heading, exact=True).wait_for()

    page.locator("input").first.fill("体验用户")
    page.get_by_text("进入 KINETIX", exact=True).click()
    page.get_by_text("体验用户，你好。", exact=True).wait_for()
    page.screenshot(path=str(OUT / "02-profile-mobile.png"), full_page=True)

    if errors:
        raise RuntimeError("Browser errors: " + " | ".join(errors))
    print("H5_SMOKE_PASS: home + 4 tabs + local user login")
    browser.close()
