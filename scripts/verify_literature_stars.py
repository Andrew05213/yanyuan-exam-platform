"""Run against a local development server. Set CHROMIUM_PATH for a system browser."""
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

base = os.environ.get("ATLAS_BASE", "http://127.0.0.1:5173")
if urlparse(base).hostname not in ("localhost", "127.0.0.1", "::1"):
    raise ValueError("Run with a loopback development server")
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                args=["--disable-webgl", "--no-sandbox"])
    desktop = browser.new_page(viewport={"width": 1280, "height": 900})
    desktop.goto(base + "/literature#relations")
    desktop.get_by_role("link", name="探索文学知识星图").click()
    atlas = desktop.get_by_role("region", name="文学知识星图")
    expect(atlas.locator(".star-diagram line")).to_have_count(4)
    atlas.get_by_role("button", name="泰戈尔 · 英语选译本 · 叶芝").focus()
    desktop.keyboard.press("Enter")
    expect(atlas.locator(".star-path line")).to_have_count(2)
    expect(atlas.locator(".star-itinerary")).to_have_text("泰戈尔 › 吉檀迦利（英语选译本） › 叶芝")
    evidence = atlas.locator("summary").filter(has_text="作者自译")
    evidence.focus()
    desktop.keyboard.press("Enter")
    expect(atlas.locator("details[open]").get_by_text("Title page / edition notice")).to_be_visible()
    expect(atlas.locator("summary").filter(has_text="叶芝 — 作序")).to_be_visible()
    atlas.get_by_role("button", name="从川端康成追读《长恨歌》").click()
    expect(atlas.locator(".star-itinerary")).to_have_text("川端康成 › 源氏物语 › 长恨歌")
    atlas.get_by_role("button", name="全景", exact=True).click()
    atlas.get_by_label("语种群落").select_option("ja")
    atlas.get_by_label("实体类型").select_option("作品")
    atlas.get_by_label("搜索名称或多语别名").fill("源氏物語")
    atlas.locator(".star-point").filter(has_text="源氏物语").click()
    atlas.get_by_role("link", name="打开作品研习").click()
    expect(desktop).to_have_url(base + "/literature?work=genji#reader")
    expect(desktop.get_by_role("tab", name="专业研习")).to_have_attribute("aria-selected", "true")
    print("PASS desktop, source direction, keyboard, alias, original reader link")
    mobile = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True,
                              has_touch=True, reduced_motion="reduce")
    session = mobile.context.new_cdp_session(mobile)
    session.send("Emulation.setCPUThrottlingRate", {"rate": 4})
    mobile.goto(base + "/literature#stars")
    atlas = mobile.get_by_role("region", name="文学知识星图")
    expect(atlas.locator(".star-list li").first).to_be_visible()
    expect(atlas.locator(".star-diagram")).to_have_count(0)
    atlas.get_by_role("button", name="泰戈尔 · 英语选译本 · 叶芝").click()
    expect(atlas.locator(".star-list li")).to_have_count(3)
    assert mobile.evaluate("document.querySelector('.star-atlas').scrollWidth <= innerWidth")
    print("PASS mobile viewport, 4x CPU, reduced motion, WebGL disabled, list route")
    browser.close()

