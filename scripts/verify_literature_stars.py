"""Exercise the real /literature#stars route in desktop and mobile Chromium."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

base = os.environ.get("ATLAS_BASE", "http://127.0.0.1:5173")
if urlparse(base).hostname not in ("localhost", "127.0.0.1", "::1"):
    raise ValueError("Use a loopback development or production preview server")

shots = os.getenv("ATLAS_SCREENSHOTS")


def screenshot(page, name, target=None):
    if shots:
        if target:
            target.evaluate("el => el.scrollIntoView({block: 'start'})")
        page.screenshot(path=Path(shots) / name, animations="disabled")


def atlas(page):
    return page.get_by_role("region", name="文学知识星图")


def heading(region, title):
    return region.get_by_role("heading", name=title, exact=True)


def feature(region):
    return region.get_by_role("article", name="一篇作品怎样走进另一篇")


def entry(region, title):
    return region.get_by_role("article", name=title + "正文")


def text_link(article, name):
    return article.locator(".star-passage p").get_by_role("link", name=name, exact=True)


def centered(region, title):
    chart = region.get_by_role("complementary", name=title + "星图", exact=True)
    expect(chart.locator('[aria-current="true"] strong')).to_have_text(title)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                         args=["--disable-webgl", "--no-sandbox"])
    desktop = browser.new_page(viewport={"width": 1366, "height": 980})
    desktop.goto(base + "/literature#relations")
    desktop.get_by_role("link", name="探索文学知识星图").click()
    region = atlas(desktop)
    reading = feature(region)
    expect(reading.get_by_role("heading", level=4)).to_have_count(13)
    expect(region.get_by_role("complementary", name="语种全景星图")).to_be_visible()
    screenshot(desktop, "文学联动导读-桌面入口.png", region)
    start = text_link(reading, "芥川的《文艺的，过于文艺的》")
    start.focus()
    desktop.keyboard.press("Enter")
    expect(heading(region, "文艺的，过于文艺的")).to_be_focused()
    centered(region, "文艺的，过于文艺的")
    route = [
        ("文艺的，过于文艺的", "1927 年论争", "1927 年小说情节之争"),
        ("1927 年小说情节之争", "谷崎润一郎", "谷崎润一郎"),
        ("谷崎润一郎", "《源氏物语》现代日语译本", "源氏物语（谷崎现代日语译本）"),
        ("源氏物语（谷崎现代日语译本）", "《源氏物语》", "源氏物语"),
        ("源氏物语", "《长恨歌》", "长恨歌"),
    ]
    for current, label, target in route:
        article = entry(region, current)
        if current == "谷崎润一郎":
            expect(text_link(article, "《厄舍府的倒塌》日译")).to_be_visible()
            expect(article.get_by_role("link", name="中央公论新社", exact=False)).to_have_attribute(
                "href", "https://www.chuko.co.jp/bunko/1991/07/201825.html"
            )
            screenshot(desktop, "文学联动导读-谷崎双向分岔.png", heading(region, current))
        text_link(article, label).click()
        expect(heading(region, target)).to_be_visible()
        centered(region, target)
    region.get_by_role("button", name="返回上一步").click()
    expect(heading(region, "源氏物语")).to_be_visible()
    centered(region, "源氏物语")
    desktop.go_forward()
    expect(heading(region, "长恨歌")).to_be_visible()
    desktop.reload()
    expect(heading(region, "长恨歌")).to_be_visible()
    centered(region, "长恨歌")
    print("PASS actual entry, keyboard focus, five prose transitions, synchronized map, back/forward and reload")

    region.get_by_role("button", name="全景", exact=True).click()
    text_link(feature(region), "《被诅咒的诗人》").click()
    article = entry(region, "被诅咒的诗人")
    for poet in ["科比埃尔", "兰波", "马拉美"]:
        expect(text_link(article, poet)).to_be_visible()
    expect(article.get_by_role("link", name="法国国家图书馆", exact=False)).to_have_attribute(
        "href", "https://catalogue.bnf.fr/ark:/12148/cb13188866g"
    )
    region.get_by_role("button", name="全景", exact=True).click()
    region.get_by_role("link", name="泰戈尔 · 英语选译本 · 叶芝").click()
    expect(region.locator(".star-itinerary")).to_have_text("泰戈尔 › 吉檀迦利（英语选译本） › 叶芝")
    route_button = region.get_by_role("button", name="泰戈尔 · 作者自译 · 吉檀迦利（英语选译本）")
    route_button.focus()
    desktop.keyboard.press("Enter")
    expect(region.locator(".star-evidence details[open]").get_by_text("Title page / edition notice")).to_be_visible()

    region.get_by_role("button", name="全景", exact=True).click()
    text_link(feature(region), "《九云梦》").click()
    text_link(entry(region, "九云梦"), "1961 年双人俄译").click()
    expect(heading(region, "Облачный сон девяти（1961 双人俄译）")).to_be_visible()
    region.get_by_text("版本与书目证据", exact=True).click()
    expect(region.locator(".star-book-evidence summary").filter(has_text="版本收录")).to_be_visible()
    expect(region.get_by_role("complementary").locator(".star-point").filter(has_text="版次")).to_have_count(0)
    search = region.get_by_label("搜索名称或多语别名")
    search.fill("青空文库 2525")
    expect(region.get_by_text("当前条件下没有记录。")).to_be_visible()
    search.fill("源氏物語")
    region.get_by_role("button", name="源氏物语 作品", exact=True).click()
    region.get_by_role("link", name="打开作品研习").click()
    expect(desktop).to_have_url(base + "/literature?work=genji#reader")
    expect(desktop.get_by_role("tab", name="专业研习")).to_have_attribute("aria-selected", "true")
    print("PASS three poet branches, Tagore, Nine Cloud Dream, book boundaries and legacy reader")

    mobile = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=1,
                              is_mobile=True, has_touch=True, reduced_motion="reduce")
    mobile.goto(base + "/literature#stars")
    region = atlas(mobile)
    expect(region.get_by_role("button", name="显示星图")).to_be_visible()
    dreyfus_link = text_link(feature(region), "德雷福斯事件")
    dreyfus_link.evaluate("el => el.scrollIntoView({block: 'center'})")
    overview_scroll = mobile.evaluate("scrollY")
    dreyfus_link.tap()
    expect(heading(region, "德雷福斯事件")).to_be_visible()
    article = entry(region, "德雷福斯事件")
    expect(text_link(article, "《我控诉！》")).to_be_visible()
    expect(text_link(article, "《盖尔芒特家那边》")).to_be_visible()
    text_link(article, "复审请愿").tap()
    expect(heading(region, "1898 年德雷福斯案复审请愿")).to_be_visible()
    article = entry(region, "1898 年德雷福斯案复审请愿")
    expect(text_link(article, "阿纳托尔·法朗士")).to_be_visible()
    expect(article.get_by_role("link", name="法国国家图书馆 · Zola dans l’Affaire Dreyfus", exact=True)).to_have_attribute(
        "href", "https://classes.bnf.fr/pdf/Zola3.pdf#page=5"
    )
    text_link(article, "普鲁斯特").tap()
    expect(heading(region, "马塞尔·普鲁斯特")).to_be_visible()
    region.get_by_role("button", name="显示星图").tap()
    centered(region, "马塞尔·普鲁斯特")
    text_link(entry(region, "马塞尔·普鲁斯特"), "《反对晦涩》").tap()
    centered(region, "反对晦涩")
    text_link(entry(region, "反对晦涩"), "《文学中的神秘》").tap()
    centered(region, "文学中的神秘")
    screenshot(mobile, "文学联动导读-手机跨专题.png", heading(region, "文学中的神秘"))
    for title in ["反对晦涩", "马塞尔·普鲁斯特", "1898 年德雷福斯案复审请愿", "德雷福斯事件"]:
        region.get_by_role("button", name="返回上一步").tap()
        expect(heading(region, title)).to_be_visible()
        centered(region, title)
    region.get_by_role("button", name="收起星图").tap()
    region.get_by_role("button", name="返回上一步").tap()
    expect(heading(region, "一篇作品怎样走进另一篇")).to_be_visible()
    expect(dreyfus_link).to_be_in_viewport()
    assert abs(mobile.evaluate("scrollY") - overview_scroll) < 100
    assert region.evaluate("el => el.scrollWidth <= el.clientWidth")
    print("PASS mobile prose, petition source, Proust–Mallarmé crossover, map following and scroll restoration")

    for page, touch in [(desktop, False), (mobile, True)]:
        for start_label, itinerary in [
            ("《烟草》", [
                ("烟草", "川端康成", "川端康成"),
                ("川端康成", "三岛由纪夫", "三岛由纪夫"),
                ("三岛由纪夫", "《丰饶之海》", "丰饶之海"),
                ("丰饶之海", "《春雪》", "春雪"),
                ("春雪", "《奔马》", "奔马"),
            ]),
            ("《莫尔格街凶杀案》", [
                ("莫尔格街凶杀案", "博尔赫斯", "博尔赫斯"),
                ("博尔赫斯", "爱伦·坡", "埃德加·爱伦·坡"),
                ("埃德加·爱伦·坡", "《爱伦·坡的三个故事》导言", "爱伦·坡的三个故事"),
                ("爱伦·坡的三个故事", "陀思妥耶夫斯基", "陀思妥耶夫斯基"),
                ("陀思妥耶夫斯基", "《罪与罚》", "罪与罚"),
            ]),
        ]:
            page.goto(base + "/literature#stars")
            region = atlas(page)
            target = text_link(feature(region), start_label)
            if touch:
                target.tap()
                region.get_by_role("button", name="显示星图").tap()
            else:
                target.focus()
                page.keyboard.press("Enter")
            for current, label, next_title in itinerary:
                centered(region, current)
                action = text_link(entry(region, current), label)
                action.tap() if touch else action.click()
                expect(heading(region, next_title)).to_be_visible()
                centered(region, next_title)
            screenshot(page, ("手机" if touch else "桌面")+"精选-"+itinerary[-1][2]+".png",
                       heading(region,itinerary[-1][2]))
            back = region.get_by_role("button", name="返回上一步")
            back.tap() if touch else back.click()
            centered(region, itinerary[-1][0])
        print("PASS two five-hop selected reading routes and return on", "mobile" if touch else "desktop")

    for page, touch, start_label, itinerary in [
        (desktop, False, "《奥拉》", [
            ("奥拉", "肯普的英译", "《奥拉》肯普英译"),
            ("《奥拉》肯普英译", "肯普", "莱桑德·肯普"),
            ("莱桑德·肯普", "《城市与狗》英译", "《城市与狗》肯普英译"),
            ("《城市与狗》肯普英译", "《城市与狗》", "城市与狗"),
            ("城市与狗", "略萨", "马里奥·巴尔加斯·略萨"),
        ]),
        (mobile, True, "《个人的体验》", [
            ("个人的体验", "纳坦的英译", "《个人的体验》纳坦英译"),
            ("《个人的体验》纳坦英译", "约翰·纳坦", "约翰·纳坦"),
            ("约翰·纳坦", "《午后曳航》英译", "《午后曳航》纳坦英译"),
            ("《午后曳航》纳坦英译", "《午后曳航》", "午后曳航"),
            ("午后曳航", "三岛", "三岛由纪夫"),
        ]),
    ]:
        page.goto(base + "/literature#stars")
        region = atlas(page)
        first = text_link(feature(region), start_label)
        first.tap() if touch else first.click()
        if touch:
            region.get_by_role("button", name="显示星图").tap()
        for current, label, next_title in itinerary:
            centered(region, current)
            next_link = text_link(entry(region, current), label)
            next_link.tap() if touch else next_link.click()
            expect(heading(region, next_title)).to_be_visible()
            centered(region, next_title)
        screenshot(page, "地区精选-"+itinerary[-1][2]+".png", heading(region,itinerary[-1][2]))
        back = region.get_by_role("button", name="返回上一步")
        back.tap() if touch else back.click()
        centered(region, itinerary[-1][0])
    print("PASS Latin America and Japan five-hop routes, evidence-based translator transfer, sync and return")
    for page, touch in [(desktop, False), (mobile, True)]:
        for start_label, first_title, branch, itinerary in [
            ("《要求特别多的餐厅》童话集", "要求特别多的餐厅（童话集）", "《鹿舞的由来》", [
                ("要求特别多的餐厅（童话集）", "同名单篇", "要求特别多的餐厅"),
                ("要求特别多的餐厅", "贝斯特的英译", "《要求特别多的餐厅》贝斯特英译"),
                ("《要求特别多的餐厅》贝斯特英译", "约翰·贝斯特", "约翰·贝斯特"),
                ("约翰·贝斯特", "《万延元年的足球队》英译", "《万延元年的足球队》贝斯特英译"),
                ("《万延元年的足球队》贝斯特英译", "《万延元年的足球队》", "万延元年的足球队"),
            ]),
            ("《总统先生》", "总统先生", "杰拉尔德·马丁", [
                ("总统先生", "翁格尔的英译", "《总统先生》翁格尔英译"),
                ("《总统先生》翁格尔英译", "略萨", "马里奥·巴尔加斯·略萨"),
                ("马里奥·巴尔加斯·略萨", "《永恒的狂欢》", "永恒的狂欢"),
                ("永恒的狂欢", "《包法利夫人》", "包法利夫人"),
                ("包法利夫人", "福楼拜", "福楼拜"),
            ]),
        ]:
            page.goto(base + "/literature#stars")
            region = atlas(page)
            first = text_link(feature(region), start_label)
            first.tap() if touch else first.click()
            if touch:
                region.get_by_role("button", name="显示星图").tap()
            centered(region, first_title)
            for current, label, next_title in itinerary:
                article = entry(region, current)
                if current in ("要求特别多的餐厅（童话集）", "《总统先生》翁格尔英译"):
                    expect(text_link(article, branch)).to_be_visible()
                    screenshot(page, ("手机" if touch else "桌面")+"-集成分岔-"+current+".png", heading(region, current))
                step = text_link(article, label)
                step.tap() if touch else step.click()
                expect(heading(region, next_title)).to_be_visible()
                centered(region, next_title)
            saved_url = page.url
            page.reload()
            expect(page).to_have_url(saved_url)
            expect(heading(region, itinerary[-1][2])).to_be_visible()
            centered(region, itinerary[-1][2])
            for previous, _, _ in reversed(itinerary):
                back = region.get_by_role("button", name="返回上一步")
                back.tap() if touch else back.click()
                expect(heading(region, previous)).to_be_visible()
                centered(region, previous)
        print("PASS integrated Japan and Latin America: two five-hop routes, branches, deep-link reload and return on",
              "mobile" if touch else "desktop")
    continuity_routes = [
        ("芥川的《罗生门》", [
            ("罗生门", "《今昔物语集》", "今昔物语集"),
            ("今昔物语集", "《竹林中》", "竹林中"),
            ("竹林中", "芥川", "芥川龙之介"),
            ("芥川龙之介", "《地狱变》", "地狱变"),
            ("地狱变", "罗森贝格西译选", "芥川三篇小说（罗森贝格西译选）"),
            ("芥川三篇小说（罗森贝格西译选）", "博尔赫斯", "博尔赫斯"),
        ], ("今昔物语集", "《鼻》", "鼻")),
        ("科塔萨尔《跳房子》", [
            ("跳房子", "《62：组装模型》", "62：组装模型"),
            ("62：组装模型", "富恩特斯", "卡洛斯·富恩特斯"),
            ("卡洛斯·富恩特斯", "《老美国佬》", "老美国佬"),
            ("老美国佬", "安布罗斯·比尔斯", "安布罗斯·比尔斯"),
            ("安布罗斯·比尔斯", "《奇卡莫加》", "奇卡莫加"),
        ], ("62：组装模型", "拉巴萨的英译", "《62：组装模型》拉巴萨英译")),
        ("巴尔扎克《高老头》", [
            ("高老头", "《幻灭》", "幻灭"),
            ("幻灭", "维克多·雨果", "维克多·雨果"),
            ("维克多·雨果", "《悲惨世界》", "悲惨世界"),
            ("悲惨世界", "略萨的《不可能的诱惑》", "不可能的诱惑"),
        ], ("高老头", "《交际花盛衰记》", "交际花盛衰记")),
        ("鲁迅的《呐喊》", [
            ("呐喊", "《药》", "药"),
            ("药", "鲁迅", "鲁迅"),
            ("鲁迅", "果戈理《死魂灵》", "死魂灵"),
        ], ("呐喊", "《明天》", "明天")),
    ]
    for page, touch in [(desktop, False), (mobile, True)]:
        device = "手机" if touch else "桌面"
        for start_label, itinerary, (branch_at, alternate, alternate_title) in continuity_routes:
            page.goto(base + "/literature#stars")
            region = atlas(page)
            first = text_link(feature(region), start_label)
            first.tap() if touch else first.click()
            if touch:
                region.get_by_role("button", name="显示星图").tap()
            for current, label, next_title in itinerary:
                centered(region, current)
                if current == branch_at:
                    expect(text_link(entry(region, current), alternate)).to_be_visible()
                    screenshot(page, f"{device}-连读分岔-{current}.png", heading(region, current))
                step = text_link(entry(region, current), label)
                step.tap() if touch else step.click()
                expect(heading(region, next_title)).to_be_visible()
                centered(region, next_title)
            deep_link = page.url
            page.reload()
            expect(page).to_have_url(deep_link)
            centered(region, itinerary[-1][2])
            for previous, _, _ in reversed(itinerary):
                back = region.get_by_role("button", name="返回上一步")
                back.tap() if touch else back.click()
                centered(region, previous)
                if previous == branch_at:
                    break
            branch = text_link(entry(region, branch_at), alternate)
            branch.tap() if touch else branch.click()
            centered(region, alternate_title)
            back = region.get_by_role("button", name="返回上一步")
            back.tap() if touch else back.click()
            centered(region, branch_at)
        print("PASS four sourced continuity routes, reload, back, and alternate branch on", device)
    browser.close()
