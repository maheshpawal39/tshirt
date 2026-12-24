from playwright.sync_api import sync_playwright
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
URL = "http://127.0.0.1:4173/"
OUT = r"C:\Users\Mahesh\OneDrive\Desktop\Tshirt"

def prime(page):
    h = page.evaluate("document.documentElement.scrollHeight")
    y = 0
    while y < h:
        page.evaluate(f"window.scrollTo(0, {y})")
        page.wait_for_timeout(180)
        y += 700
    page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
    page.wait_for_timeout(400)
    page.evaluate("window.scrollTo(0, 0)")
    page.wait_for_timeout(600)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, headless=True)

    c = b.new_context(viewport={"width": 1440, "height": 1000}, device_scale_factor=1)
    pg = c.new_page()
    pg.goto(URL, wait_until="networkidle")
    pg.evaluate("document.fonts.ready")
    prime(pg)
    pg.screenshot(path=OUT + r"\preview_desktop.png", full_page=True)
    pg.screenshot(path=OUT + r"\preview_desktop_hero.png")
    for sel, name in [("#translator", "preview_translator.png"), ("#for-brands", "preview_brands.png"), ("#pricing", "preview_pricing.png"), ("#fit-audit", "preview_audit.png")]:
        loc = pg.locator(sel)
        loc.scroll_into_view_if_needed()
        pg.wait_for_timeout(400)
        pg.screenshot(path=OUT + "\\" + name)
    c.close()

    c = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    pg = c.new_page()
    pg.goto(URL, wait_until="networkidle")
    pg.evaluate("document.fonts.ready")
    prime(pg)
    pg.screenshot(path=OUT + r"\preview_mobile.png", full_page=True)
    c.close()
    b.close()
print("screenshots saved")
