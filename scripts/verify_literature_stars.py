"""Exercise the literature star-map entry in desktop and mobile Chromium."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

base = os.environ.get("ATLAS_BASE", "http://127.0.0.1:5173")
if urlparse(base).hostname not in ("localhost", "127.0.0.1", "::1"):
    raise ValueError("Use a loopback development or production preview server")

shots = os.getenv("ATLAS_SCREENSHOTS")


def screenshot(region, name):
    if shots:
        region.screenshot(path=Path(shots) / name, animations="disabled")


def atlas(page):
    return page.get_by_role("region", name="文学知识星图")


def heading(region, title):
    return region.get_by_role("heading", name=title, exact=True)


def choose(region, title):
    region.get_by_role("navigation", name="继续阅读").get_by_role("link", name=title, exact=True).click()


def evidence(region, text):
    summary = region.locator(".star-evidence summary").filter(has_text=text).first
    summary.click()
    return region.locator(".star-evidence details[open]")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                         args=["--disable-webgl", "--no-sandbox"])
    desktop = browser.new_page(viewport={"width": 1366, "height": 980})
    desktop.goto(base + "/literature#relations")
    desktop.get_by_role("link", name="探索文学知识星图").click()
    region = atlas(desktop)
    galaxy = region.get_by_label("可探索的二维星图")
    expect(galaxy).to_be_visible()
    screenshot(region.locator(".atlas-heading,.star-entry-links,.star-diagram").last, "文学主网-桌面全景.png")
    entry = region.get_by_role("link", name="1927 年小说情节之争 从两篇连载看小说的情节与写法")
    entry.focus()
    desktop.keyboard.press("Enter")
    expect(heading(region, "1927 年小说情节之争")).to_be_focused()
    guide = region.locator(".star-guide")
    expect(guide.get_by_role("link", name="芥川龙之介")).to_be_visible()
    expect(guide.get_by_role("link", name="饶舌录")).to_be_visible()
    open_evidence = evidence(region, "饶舌录 — 论争文本")
    expect(open_evidence.get_by_role("link", name="日本国立国会图书馆", exact=False)).to_have_attribute(
        "href", "https://ndlsearch.ndl.go.jp/books/R100000002-I028474742"
    )
    screenshot(region, "文学主网-1927论争.png")

    guide.get_by_role("link", name="文艺的，过于文艺的").click()
    expect(heading(region, "文艺的，过于文艺的")).to_be_visible()
    for title in ["1927 年小说情节之争", "谷崎润一郎", "アッシャア家の覆滅（谷崎润一郎 日译）", "厄舍府的倒塌"]:
        choose(region, title)
        expect(heading(region, title)).to_be_visible()
    expect(region.get_by_role("navigation", name="继续阅读").get_by_role("link", name="爱伦·坡")).to_be_visible()
    region.get_by_role("button", name="返回上一步").click()
    expect(heading(region, "アッシャア家の覆滅（谷崎润一郎 日译）")).to_be_visible()
    desktop.go_back()
    expect(heading(region, "谷崎润一郎")).to_be_visible()
    desktop.go_forward()
    expect(heading(region, "アッシャア家の覆滅（谷崎润一郎 日译）")).to_be_visible()
    desktop.reload()
    expect(heading(region, "アッシャア家の覆滅（谷崎润一郎 日译）")).to_be_visible()
    print("PASS entry, keyboard focus, primary source, four successive links, back/forward and direct reload")

    region.get_by_role("button", name="全景", exact=True).click()
    region.get_by_role("link", name="《被诅咒的诗人》 循魏尔兰的评论读三位诗人").click()
    notes = region.locator(".star-evidence summary").filter(has_text="评论与推介")
    expect(notes).to_have_count(3)
    evidence(region, "评论与推介 → 阿蒂尔·兰波")
    expect(region.locator(".star-evidence details[open]").get_by_role("link", name="法国国家图书馆", exact=False)).to_have_attribute(
        "href", "https://catalogue.bnf.fr/ark:/12148/cb13188866g"
    )
    region.get_by_role("button", name="全景", exact=True).click()
    region.get_by_role("link", name="泰戈尔 · 英语选译本 · 叶芝").click()
    expect(region.locator(".star-itinerary")).to_have_text("泰戈尔 › 吉檀迦利（英语选译本） › 叶芝")
    author_translation_edge = galaxy.get_by_role("button", name="泰戈尔 · 作者自译 · 吉檀迦利（英语选译本）")
    author_translation_edge.focus()
    desktop.keyboard.press("Enter")
    expect(region.locator(".star-evidence details[open]").get_by_text("Title page / edition notice")).to_be_visible()
    region.get_by_role("button", name="全景", exact=True).click()
    region.get_by_role("link", name="《九云梦》 · 双人俄译").click()
    expect(region.locator(".star-itinerary")).to_contain_text("九云梦 › Облачный сон девяти（1961 双人俄译）")
    region.locator(".star-itinerary").get_by_role("link", name="Облачный сон девяти（1961 双人俄译）").click()
    region.get_by_text("版本与书目证据", exact=True).click()
    expect(region.locator(".star-book-evidence summary").filter(has_text="版本收录")).to_be_visible()
    expect(region.get_by_role("navigation", name="继续阅读").get_by_text("版本")).to_have_count(0)
    search = region.get_by_label("搜索名称或多语别名")
    search.fill("青空文库 2525")
    expect(region.get_by_text("当前条件下没有记录。")).to_be_visible()
    search.fill("源氏物語")
    galaxy.get_by_role("button", name="源氏物语 作品").click()
    region.get_by_role("link", name="打开作品研习").click()
    expect(desktop).to_have_url(base + "/literature?work=genji#reader")
    expect(desktop.get_by_role("tab", name="专业研习")).to_have_attribute("aria-selected", "true")
    print("PASS BnF poet studies, Tagore, Nine Cloud Dream, evidence-only editions and legacy Genji reader")

    mobile = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=1,
                              is_mobile=True, has_touch=True, reduced_motion="reduce")
    mobile.goto(base + "/literature#stars")
    region = atlas(mobile)
    expect(region.get_by_role("button", name="切换到二维星图")).to_be_visible()
    region.get_by_role("link", name="德雷福斯事件 读公开信、请愿与小说再现").tap()
    expect(heading(region, "德雷福斯事件")).to_be_visible()
    expect(region.locator(".star-guide").get_by_role("link", name="我控诉！")).to_be_visible()
    expect(region.locator(".star-guide").get_by_role("link", name="盖尔芒特家那边")).to_be_visible()
    if shots:
        region.evaluate("el => el.scrollIntoView({block: 'start'})")
        mobile.screenshot(path=Path(shots) / "文学主网-手机德雷福斯事件.png", animations="disabled")
    region.locator(".star-guide").get_by_role("link", name="复审请愿").tap()
    expect(heading(region, "1898 年德雷福斯案复审请愿")).to_be_visible()
    expect(region.locator(".star-guide").get_by_role("link", name="阿纳托尔·法朗士")).to_be_visible()
    evidence(region, "普鲁斯特 — 签署请愿")
    expect(region.locator(".star-evidence details[open]").get_by_role("link", name="法国国家图书馆", exact=False)).to_have_attribute(
        "href", "https://classes.bnf.fr/pdf/Zola3.pdf#page=5"
    )
    region.get_by_role("button", name="返回上一步").tap()
    expect(heading(region, "德雷福斯事件")).to_be_visible()
    assert region.evaluate("el => el.scrollWidth <= el.clientWidth")
    print("PASS mobile touch and reduced-motion list, documented petition, branching and return")
    browser.close()
