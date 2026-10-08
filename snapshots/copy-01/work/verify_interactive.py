from pathlib import Path

from playwright.sync_api import sync_playwright


url = "http://127.0.0.1:3001/"
output = Path("work/interactive-home.png")

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    console_errors = []
    page.on("console", lambda message: console_errors.append(message.text) if message.type == "error" else None)
    response = page.goto(url, wait_until="networkidle", timeout=60000)
    page.screenshot(path=str(output), full_page=True)
    buttons = page.get_by_role("button").all_inner_texts()
    links = page.get_by_role("link").all_inner_texts()
    print({
        "status": response.status if response else None,
        "title": page.title(),
        "buttons": buttons[:12],
        "links": links[:12],
        "console_errors": console_errors,
        "screenshot": str(output.resolve()),
    })
    browser.close()
