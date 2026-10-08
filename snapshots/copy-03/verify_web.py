from pathlib import Path
from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT.parent.parent / "outputs"
OUTPUT.mkdir(parents=True, exist_ok=True)


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    console_errors = []

    desktop = browser.new_page(viewport={"width": 1440, "height": 1000})
    desktop.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
    desktop.goto("http://127.0.0.1:3000", wait_until="networkidle")
    assert desktop.get_by_role("heading", name="把镜子里的感觉，变成下一组动作。").is_visible()
    assert desktop.get_by_text("照片不上云", exact=True).is_visible()
    assert desktop.locator("#assessment").count() == 1
    assert desktop.locator("#training").count() == 1
    model_response = desktop.request.get("http://127.0.0.1:3000/models/pose_landmarker_lite.task")
    assert model_response.ok
    desktop.get_by_role("button", name="生成我的身体地图").click()
    assert desktop.get_by_text("请先添加一张正面全身照和一张侧面全身照。").is_visible()
    desktop.screenshot(path=str(OUTPUT / "kinetix-vercel-desktop.png"), full_page=True)

    mobile = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=1)
    mobile.goto("http://127.0.0.1:3000", wait_until="networkidle")
    assert mobile.get_by_role("heading", name="把镜子里的感觉，变成下一组动作。").is_visible()
    assert mobile.get_by_role("link", name="开始 90 秒评估").is_visible()
    mobile.screenshot(path=str(OUTPUT / "kinetix-vercel-mobile.png"), full_page=True)

    print({
        "desktop_title": desktop.title(),
        "desktop_width": desktop.locator("body").evaluate("el => el.scrollWidth"),
        "mobile_width": mobile.locator("body").evaluate("el => el.scrollWidth"),
        "console_errors": console_errors,
        "model_status": model_response.status,
    })
    browser.close()
