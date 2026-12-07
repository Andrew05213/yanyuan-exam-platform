"""Browser → built /literature client → HTTP domain handler → synthetic index."""
import os
import subprocess
import time
from playwright.sync_api import sync_playwright, expect

server = subprocess.Popen(["node", "scripts/serve_star_benchmark.mjs"],
                          stdout=subprocess.PIPE, text=True)
try:
    base = server.stdout.readline().strip()
    assert base.startswith("http://127.0.0.1:")
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                    args=["--disable-webgl", "--no-sandbox"])
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        t = time.perf_counter()
        page.goto(base + "/literature#stars")
        atlas = page.get_by_role("region", name="文学知识星图")
        expect(atlas.locator(".star-diagram")).to_be_visible()
        overview_ms = round((time.perf_counter()-t)*1000)
        # A repeat search result can be a prefix of other numbered names.
        def select_actor_or_edition(term, name):
            atlas.get_by_label("搜索名称或多语别名").fill(term)
            atlas.locator(".star-diagram").get_by_text(name, exact=True).click()
        select_actor_or_edition("Fixture author:test-0", "合成作者 0")
        expect(atlas.get_by_role("navigation", name="星图分页")).to_contain_text("1 / 84")
        expect(atlas.locator(".star-point")).to_have_count(13)
        atlas.get_by_role("button", name="下一页").click()
        expect(atlas.get_by_role("navigation", name="星图分页")).to_contain_text("2 / 84")
        # Each label stays within the plot at a dense hub.
        assert atlas.locator(".star-diagram").evaluate("""plot => {
          const rect=plot.getBoundingClientRect();
          const boxes=[...plot.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
          return boxes.every((b,i)=>b.left>=rect.left && b.right<=rect.right &&
            boxes.slice(0,i).every(a=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top));
        }""")
        select_actor_or_edition("Fixture edition:test-0", "合成版本 0")
        atlas.get_by_role("button", name="设为路径起点").click()
        select_actor_or_edition("Fixture edition:test-999", "合成版本 999")
        t = time.perf_counter()
        atlas.get_by_role("button", name="连接到此处").click()
        expect(atlas.locator(".star-path line")).to_have_count(6)
        path_ms = round((time.perf_counter()-t)*1000)
        atlas.locator(".star-evidence summary").first.click()
        expect(atlas.locator("details[open]").get_by_text("合成压测记录")).to_be_visible()
        print(f"PASS 10000-edge browser run; initial overview {overview_ms} ms; six-hop interaction {path_ms} ms")
        browser.close()
finally:
    server.terminate()
    server.wait()
