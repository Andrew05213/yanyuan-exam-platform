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
    expect(atlas.locator(".star-diagram line")).to_have_count(0)
    galaxy = atlas.get_by_label("可探索的二维星图")
    expect(galaxy.get_by_role("button", name="英语", exact=False).first).to_be_visible()
    if os.getenv("ATLAS_SCREENSHOTS"):
        galaxy.screenshot(path=os.path.join(os.environ["ATLAS_SCREENSHOTS"], "literature-galaxy-overview.png"))
    galaxy.locator(".star-point").filter(has_text="孟加拉语").click()
    route = galaxy.get_by_role("button", name="泰戈尔 · 作者自译 · 吉檀迦利（英语选译本）")
    expect(route).to_be_visible()
    if os.getenv("ATLAS_SCREENSHOTS"):
        galaxy.screenshot(path=os.path.join(os.environ["ATLAS_SCREENSHOTS"], "literature-galaxy-route.png"))
    route.focus()
    desktop.keyboard.press("Enter")
    expect(atlas.locator("details[open]").get_by_text("Title page / edition notice")).to_be_visible()
    atlas.get_by_role("button", name="进入孟加拉语星区").click()
    expect(atlas.get_by_role("heading", name="孟加拉语", exact=True)).to_be_visible()
    atlas.get_by_role("button", name="全景", exact=True).click()
    expect(atlas.locator(".star-diagram line")).to_have_count(0)
    print("PASS initial zero routes, named sectors, route keyboard focus, evidence and sector navigation")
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
    desktop.goto(base + "/literature#stars")
    atlas.get_by_label("搜索名称或多语别名").fill("Kusamakura")
    atlas.get_by_label("实体类型").select_option("译本")
    atlas.locator(".star-point").click()
    expect(atlas.get_by_text("译本 · 版本语种 en", exact=True)).to_be_visible()
    atlas.locator("summary").filter(has_text="译自").click()
    expect(atlas.get_by_role("link", name="CC0-1.0")).to_be_visible()
    print("PASS catalog translation, language, direction, license")
    atlas.get_by_role("button", name="鲁迅《故乡》 · 佐藤春夫日译").click()
    expect(atlas.locator(".star-path line")).to_have_count(2)
    expect(atlas.locator(".star-itinerary")).to_contain_text("佐藤春夫")
    atlas.locator("summary").filter(has_text="译自").click()
    expect(atlas.get_by_role("link", name="CC BY 4.0（书目卡元数据）")).to_be_visible()
    print("PASS Aozora translation, attribution and license")
    atlas.get_by_role("button", name="爱伦·坡《金甲虫》 · 佐佐木直次郎日译").click()
    expect(atlas.locator(".star-itinerary")).to_contain_text("佐々木直次郎")
    expect(atlas.locator(".star-path line")).to_have_count(2)
    atlas.locator("summary").filter(has_text="译自").click()
    expect(atlas.get_by_role("link", name="青空文库（青空文庫） · 黄金虫 · 図書カード 2525")).to_have_attribute(
        "href", "https://www.aozora.gr.jp/cards/000094/card2525.html"
    )
    atlas.locator(".star-point").filter(has_text="青空文库 2525").click()
    atlas.locator("summary").filter(has_text="数字化底本").click()
    expect(atlas.locator("details[open]")).to_contain_text("93刷")
    print("PASS English original to Japanese translation and edition")
    for label, name, translator, card in [
        ("莫泊桑《项链》 · 法语至日语", "项链", "辻潤", 43555),
        ("托马斯·曼《死于威尼斯》 · 德语至日语", "死于威尼斯", "実吉捷郎", 55891),
    ]:
        atlas.get_by_role("button", name=label).click()
        expect(atlas.locator(".star-itinerary")).to_contain_text(name)
        expect(atlas.locator(".star-itinerary")).to_contain_text(translator)
        expect(atlas.locator(".star-path line")).to_have_count(2)
        atlas.locator("summary").filter(has_text="译自").click()
        expect(atlas.locator("details[open]").get_by_role("link", name=f"図書カード {card}")).to_be_visible()
    print("PASS French and German originals to Japanese translations")
    atlas.get_by_role("button", name="《包法利夫人》 · 法语至德语").click()
    expect(atlas.locator(".star-itinerary")).to_contain_text("德语")
    atlas.locator("summary").filter(has_text="译本版本").click()
    expect(atlas.get_by_role("link", name="查看原始书目记录")).to_have_attribute(
        "href", "https://search.worldcat.org/oclc/75417085"
    )
    print("PASS French-to-German translation edition and OCLC evidence")
    atlas.get_by_label("搜索名称或多语别名").fill("Malte Laurids Brigge")
    atlas.get_by_label("实体类型").select_option("作品")
    atlas.locator(".star-point").get_by_text("Die Aufzeichnungen des Malte Laurids Brigge", exact=True).click()
    expect(atlas.get_by_text("作品 · 原作语种 de", exact=True)).to_be_visible()
    atlas.locator("summary").filter(has_text="数字来源").click()
    expect(atlas.get_by_role("link", name="查看原始书目记录")).to_have_attribute(
        "href", "https://textgridrep.org/browse/tbvd.0"
    )
    print("PASS German source novel and TextGrid bibliographic locator")
    atlas.get_by_label("语种群落").select_option("en")
    atlas.get_by_label("搜索名称或多语别名").fill("Mistress and Maid")
    atlas.get_by_label("实体类型").select_option("作品")
    atlas.locator(".star-point").get_by_text("Mistress and Maid", exact=True).click()
    expect(atlas.get_by_text("作品 · 原作语种 en", exact=True)).to_be_visible()
    atlas.locator("summary").filter(has_text="Gutenberg text of Mistress and Maid").click()
    expect(atlas.locator("details[open]").get_by_role("link", name="查看原始书目记录")).to_have_attribute(
        "href", "https://www.gutenberg.org/files/13461/13461-h/13461-h.htm"
    )
    print("PASS English cluster, original work and source edition")
    atlas.get_by_role("button", name="《呐喊》 ·《一件小事》日译").click()
    expect(atlas.locator(".star-itinerary")).to_contain_text("井上紅梅")
    expect(atlas.locator(".star-path line")).to_have_count(3)
    atlas.get_by_role("button", name="何塞·马蒂《不幸的友谊》").click()
    expect(atlas.locator(".star-itinerary")).to_contain_text("Amistad funesta")
    atlas.get_by_role("button", name="基罗加《羽毛枕》 · Peden 英译").click()
    expect(atlas.locator(".star-itinerary")).to_contain_text("The Feather Pillow")
    atlas.locator("summary").filter(has_text="译自").click()
    expect(atlas.locator("details[open]").get_by_role("link", name="The Decapitated Chicken and Other Stories")).to_have_attribute(
        "href", "https://utpress.utexas.edu/9780292715417/"
    )
    print("PASS Chinese collection and Japanese translation, Latin American editions and English translation")
    atlas.get_by_text("古典作品的译介", exact=True).click()
    for label, terminal, evidence_url in [
        ("巴利《法句经》 · Müller 英译", "Müller", "/2017"),
        ("希腊《诗学》 · Butcher 英译", "Butcher", "/1974"),
        ("阿拉伯《一千零一夜》 · Lane 英译", "Lane", "/34206"),
        ("梵语《沙恭达罗》 · Ryder 英译", "Ryder", "/16659"),
        ("《迷途指津》 · 犹太阿拉伯语至希伯来语", "希伯来语译本", "/2021667527/"),
    ]:
        atlas.get_by_role("button", name=label, exact=True).click()
        expect(atlas.locator(".star-itinerary")).to_contain_text(terminal)
        expect(atlas.locator(".star-path line")).to_have_count(2)
        atlas.locator("summary").filter(has_text="译自").click()
        expect(atlas.locator(f'details[open] a[href$="{evidence_url}"]').first).to_be_visible()
    print("PASS five classical translation paths and cited records")
    atlas.get_by_text("英语诗歌与法国文学流派", exact=True).click()
    atlas.get_by_role("button", name="莎士比亚《维纳斯与阿多尼斯》 · Guizot 法译").click()
    expect(atlas.locator(".star-itinerary")).to_contain_text("Guizot")
    expect(atlas.locator(".star-path line")).to_have_count(3)
    for label, work in [
        ("法国浪漫主义", "欧那尼"), ("法国自然主义", "小酒店"),
        ("法国颓废派", "逆流"), ("法国存在主义", "存在与虚无"),
        ("法国文学现代主义", "醇酒集"),
    ]:
        atlas.get_by_role("button", name=label, exact=True).click()
        evidence = atlas.locator("summary").filter(has_text=work)
        evidence.click()
        expect(atlas.locator("details[open]").get_by_text("具出处的文学史分类", exact=False)).to_be_visible()
    atlas.get_by_role("button", name="拉美十四行诗", exact=True).click()
    expect(atlas.locator(".star-point").first).to_be_visible()
    atlas.locator(".star-point").first.click()
    expect(atlas.get_by_text("十四行诗 · 拉丁美洲", exact=False).first).to_be_visible()
    atlas.locator("summary").filter(has_text="版本收录").click()
    expect(atlas.locator("details[open]").get_by_role("link", name="CC BY 4.0（改编书目字段）")).to_be_visible()
    atlas.get_by_role("button", name="中文古典诗歌", exact=True).click()
    expect(atlas.locator(".star-point").first).to_be_visible()
    print("PASS French movements, Shakespeare translation, Chinese and Latin American poetry")
    print("PASS desktop, source direction, keyboard, alias, original reader link")
    mobile = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True,
                              has_touch=True, reduced_motion="reduce")
    session = mobile.context.new_cdp_session(mobile)
    session.send("Emulation.setCPUThrottlingRate", {"rate": 4})
    mobile.goto(base + "/literature#stars")
    atlas = mobile.get_by_role("region", name="文学知识星图")
    expect(atlas.locator(".star-list li").first).to_be_visible(timeout=15000)
    expect(atlas.locator(".star-diagram")).to_have_count(0)
    atlas.get_by_role("button", name="泰戈尔 · 英语选译本 · 叶芝").click()
    expect(atlas.locator(".star-list li")).to_have_count(3)
    assert mobile.evaluate("document.querySelector('.star-atlas').scrollWidth <= innerWidth")
    print("PASS mobile viewport, 4x CPU, reduced motion, WebGL disabled, list route")
    browser.close()

