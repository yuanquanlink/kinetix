import time
from playwright.sync_api import sync_playwright


username = f"e2e_{int(time.time())}"
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True, executable_path=r"C:\Users\YOUR_USER\AppData\Local\ms-playwright\chromium-1187\chrome-win\chrome.exe")
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.route("http://127.0.0.1:8000/**", lambda route: route.continue_(url=route.request.url.replace(":8000", ":8010")))
    console_errors = []
    page.on("console", lambda message: console_errors.append(message.text) if message.type == "error" else None)
    page.goto("http://localhost:10086/#/pages/profile/index")
    page.wait_for_load_state("networkidle")
    page.get_by_text("登录 / 注册", exact=True).click()
    page.get_by_text("注册", exact=True).click()
    fields = page.locator("input")
    fields.nth(0).fill(username)
    fields.nth(1).fill("端到端用户")
    fields.nth(2).fill("StrongPass123")
    fields.nth(3).fill("StrongPass123")
    page.get_by_text("我已阅读并同意").click()
    with page.expect_response(lambda response: "/api/v1/auth/register" in response.url and response.request.method == "POST") as response_info:
        page.get_by_text("创建账号", exact=True).click()
    assert response_info.value.status == 201, response_info.value.text()
    page.wait_for_timeout(900)
    assert page.get_by_text("端到端用户，你好。").is_visible()
    page.get_by_text("建议", exact=True).click()
    page.locator("textarea").fill("端到端测试反馈，请确认数据库写入状态。")
    with page.expect_response(lambda response: "/api/v1/feedback" in response.url and response.request.method == "POST") as response_info:
        page.get_by_text("提交反馈", exact=True).click()
    assert response_info.value.status == 201, response_info.value.text()
    page.wait_for_timeout(500)
    assert page.get_by_text("数据库已收录", exact=False).first.is_visible()
    unexpected = [item for item in console_errors if "insertBefore" not in item]
    assert not unexpected, unexpected
    print(f"E2E_OK username={username} known_taro_dom_warnings={len(console_errors) - len(unexpected)}")
    browser.close()
