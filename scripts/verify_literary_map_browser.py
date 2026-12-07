"""Exercise the built /literature#atlas route through geography, era and star reading."""
import os
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright

base = os.environ.get("ATLAS_BASE", "http://127.0.0.1:5173")
if urlparse(base).hostname not in ("localhost", "127.0.0.1", "::1"):
    raise ValueError("Use a loopback preview server")

shots = os.environ.get("ATLAS_SCREENSHOTS")


def capture(page, locator, name):
    if shots:
        locator.scroll_into_view_if_needed()
        locator.screenshot(path=Path(shots) / name, animations="disabled")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH"), args=["--disable-webgl", "--no-sandbox"])
    for device, width, height, mobile in [("desktop", 1440, 1000, False), ("mobile", 390, 844, True)]:
        page = browser.new_page(viewport={"width": width, "height": height}, is_mobile=mobile, has_touch=mobile)
        def activate(locator):
            locator.tap() if mobile else locator.click()

        page.goto(base + "/literature#atlas")
        atlas = page.get_by_role("region", name="文学地图与作家时间轴")
        map_plot = atlas.get_by_role("group", name="全球文学地点分布图")
        expect(map_plot).to_be_visible()
        assert map_plot.locator("path.atlas-map-land").count() > 100
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        expect(atlas.get_by_label("点位颜色按作家出生年代")).to_contain_text("1800–1899 年")
        capture(page, atlas.locator(".atlas-map-panel"), f"{device}-world-map.png")

        region = atlas.get_by_label("地点所在国家或地区")
        era = atlas.locator(".atlas-map-tools select").nth(1)
        region.select_option("日本")
        era.select_option("nineteenth")
        activate(atlas.locator(".atlas-place-list").get_by_role("button", name="东京 日本", exact=True))
        detail = atlas.get_by_role("complementary", name="地图地点与作家详情")
        expect(detail.get_by_role("heading", name="东京")).to_be_visible()
        expect(detail.get_by_text("生卒 1867–1916", exact=True)).to_be_visible()
        expect(detail.get_by_text("生卒 1899–1972", exact=True)).to_be_visible()
        expect(detail.get_by_text("求学地 · 当地记录 1920–1924 年", exact=True)).to_be_visible()
        capture(page, detail, f"{device}-tokyo-authors.png")
        activate(detail.get_by_role("button", name="川端康成", exact=False))
        activate(detail.locator('.atlas-reading-links a[href$="#stars"]').filter(has_text="《雪国》"))
        stars = page.get_by_role("region", name="文学知识星图")
        expect(stars.get_by_role("article", name="雪国正文")).to_be_visible()
        expect(stars.get_by_text("200 位入选作家", exact=False)).to_be_visible()
        page.go_back()
        expect(region).to_have_value("日本")
        expect(era).to_have_value("nineteenth")
        expect(detail.get_by_role("heading", name="川端康成", exact=True)).to_be_visible()
        expect(detail.get_by_role("button", name="返回东京")).to_be_visible()

        region.select_option("哥伦比亚")
        era.select_option("modern")
        expect(map_plot.get_by_role("button", name="阿拉卡塔卡，关联1位作家")).to_be_visible()
        expect(map_plot.get_by_role("button", name="东京", exact=False)).to_have_count(0)
        activate(atlas.locator(".atlas-place-list").get_by_role("button", name="阿拉卡塔卡 哥伦比亚"))
        expect(detail.get_by_text("生卒 1927–2014", exact=True)).to_be_visible()
        capture(page, detail, f"{device}-aracataca-author.png")
        activate(detail.get_by_role("button", name="加夫列尔·加西亚·马尔克斯", exact=False))
        activate(detail.locator('.atlas-reading-links a[href$="#stars"]').filter(has_text="《百年孤独》"))
        expect(stars.get_by_role("article", name="百年孤独正文")).to_be_visible()
        page.go_back()
        expect(region).to_have_value("哥伦比亚")
        expect(era).to_have_value("modern")
        expect(detail.get_by_role("heading", name="加夫列尔·加西亚·马尔克斯", exact=True)).to_be_visible()
        assert parse_qs(urlparse(page.url).query)["place"] == ["aracataca"]

        activate(atlas.get_by_role("button", name="重置筛选"))
        atlas.get_by_label("原作语种").select_option("es")
        atlas.get_by_label("搜索作家、地点或作品").fill("富恩特斯")
        expect(atlas.get_by_text("当前条件下没有已核实的地点。")).to_be_visible()
        expect(map_plot.get_by_role("button")).to_have_count(0)
        activate(atlas.get_by_role("link", name="《奥拉》", exact=True))
        expect(stars.get_by_role("article", name="奥拉正文")).to_be_visible()
        page.go_back()
        expect(atlas.get_by_label("搜索作家、地点或作品")).to_have_value("富恩特斯")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        print(f"PASS {device}: visible world shape, two regions and eras, geographic detail, selected works, back restoration, no fabricated marker")
        page.close()
    browser.close()
