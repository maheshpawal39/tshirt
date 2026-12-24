from playwright.sync_api import sync_playwright
import re

URL = "http://127.0.0.1:4173/"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, headless=True)
        ctx = browser.new_context(
            viewport={"width": 1440, "height": 1000},
            device_scale_factor=1,
            permissions=["clipboard-read", "clipboard-write"],
        )
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))
        page.on("console", lambda m: errors.append("CONSOLE " + m.text) if m.type == "error" else None)
        page.goto(URL, wait_until="networkidle")
        page.wait_for_timeout(300)

        def txt(sel):
            return page.locator(sel).inner_text().strip()

        def tc(sel):
            return page.locator(sel).text_content().strip()

        # ---------- Initial state ----------
        assert txt("#sizeValue") == "M", txt("#sizeValue")
        assert "Tshirt Classic" in txt("#resHeadline")
        assert tc("#chestSource") == "est."
        assert txt("#certaintyText") == "Moderate certainty", txt("#certaintyText")
        assert page.locator(".translate-card").count() == 6
        assert "175 cm" in txt("#translatorSummary") and "Regular fit" in txt("#translatorSummary")
        assert page.locator(".plan-card").count() == 3
        assert txt("#roiRevenue") == "₹1,36,409", txt("#roiRevenue")
        assert txt("#roiRoi") == "15.0×", txt("#roiRoi")
        assert txt("#roiBreakeven") == "7 orders/mo", txt("#roiBreakeven")
        assert txt("#roiCostPer") == "₹55", txt("#roiCostPer")
        print("PASS initial render, translator, pricing, ROI defaults")

        # ---------- Fit finder + translator updates ----------
        page.fill("#heightCm", "180")
        page.fill("#weight", "80")
        assert txt("#sizeValue") == "L", txt("#sizeValue")
        assert "Tshirt Classic" in txt("#resHeadline")
        assert txt(".translate-card[data-chart='classic'] .translate-size") == "L"
        assert txt(".translate-card[data-chart='slim'] .translate-size") == "XL"
        assert txt(".translate-card[data-chart='oversized'] .translate-size") == "S"
        assert "180 cm" in txt("#translatorSummary")
        print("PASS 180/80 regular -> L; translator shows Classic L / Slim XL / Oversized S")

        page.locator("label.fit-option", has_text="Oversized").click()
        page.wait_for_timeout(150)
        assert txt("#sizeValue") == "XL", txt("#sizeValue")
        assert "Oversized" in tc("#fitPill"), tc("#fitPill")
        assert "Oversized fit" in txt("#translatorSummary")
        print("PASS oversized fit -> XL /", tc("#fitPill"))

        page.locator("label.fit-option", has_text="Regular").click()
        page.select_option("#chartSelect", "slim")
        page.wait_for_timeout(150)
        assert txt("#sizeValue") == "XL", txt("#sizeValue")
        assert "Essential Slim" in txt("#resHeadline")
        print("PASS slim chart -> XL")

        # ---------- Exact chest override ----------
        page.select_option("#chartSelect", "classic")
        page.locator("#measureBox summary").click()
        page.fill("#chestInput", "96")
        page.wait_for_timeout(150)
        assert txt("#sizeValue") == "M", txt("#sizeValue")
        assert tc("#chestSource") == "measured"
        assert txt("#bodyChest") == "96 cm", txt("#bodyChest")
        assert txt("#certaintyText") == "High certainty", txt("#certaintyText")
        print("PASS exact chest 96 -> M / measured / High certainty")

        # ---------- Units ----------
        page.locator(".unit-btn[data-unit='imperial']").click()
        page.wait_for_timeout(150)
        assert page.locator("#heightMetricField").is_hidden()
        assert page.locator("#heightImperialField").is_visible()
        assert page.locator("#heightFt").input_value() == "5"
        assert page.locator("#heightIn").input_value() == "11"
        assert txt("#weightUnit") == "lb"
        assert txt("#bodyChest") == "37.8 in", txt("#bodyChest")
        assert "in ease" in txt("#easeReadout"), txt("#easeReadout")
        page.locator(".unit-btn[data-unit='metric']").click()
        page.wait_for_timeout(150)
        assert page.locator("#heightCm").input_value() == "180"
        assert txt("#bodyChest") == "96 cm"
        print("PASS imperial/metric toggle keeps values and units")

        # ---------- Validation ----------
        page.fill("#weight", "10")
        page.wait_for_timeout(120)
        assert page.locator("#formError").is_visible()
        assert "35 and 250" in txt("#formError")
        assert "has-error" in page.locator("#weight").get_attribute("class")
        page.fill("#weight", "80")
        page.fill("#chestInput", "")
        page.wait_for_timeout(150)
        assert page.locator("#formError").is_hidden()
        assert txt("#sizeValue") == "L"
        print("PASS validation, error clears after fixing input")

        # ---------- Translator click switches chart ----------
        page.locator("#translatorGrid").scroll_into_view_if_needed()
        page.wait_for_timeout(800)
        page.locator(".translate-card[data-chart='oversized'] .translate-btn").click()
        page.wait_for_timeout(700)
        assert page.locator("#chartSelect").input_value() == "oversized"
        assert "Oversized Club" in txt("#resHeadline")
        assert txt("#sizeValue") == "S"
        box = page.locator("#finder").bounding_box()
        assert box is not None and box["y"] < 120, box
        page.select_option("#chartSelect", "classic")
        page.wait_for_timeout(150)
        assert "Tshirt Classic" in txt("#resHeadline")
        print("PASS translator card opens chart in Fit Finder and scrolls")

        # ---------- Fit passport copy ----------
        page.locator("#copyPassportBtn").click()
        page.wait_for_timeout(250)
        clip = page.evaluate("navigator.clipboard.readText()")
        assert "TSHIRT FIT PASSPORT" in clip and "Tshirt Classic" in clip and "size L" in clip, clip
        assert "copied" in txt("#toast").lower()
        print("PASS fit passport copied to clipboard")

        # ---------- Save / restore / reset profile ----------
        page.locator("#saveProfileBtn").click()
        page.wait_for_timeout(200)
        stored = page.evaluate("localStorage.getItem('tshirt:fit-profile:v1')")
        assert stored and '"heightCm":180' in stored, stored
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(500)
        assert page.locator("#heightCm").input_value() == "180"
        assert page.locator("#weight").input_value() == "80"
        assert txt("#sizeValue") == "L"
        print("PASS saved profile restored after reload")
        page.locator("#resetBtn").click()
        page.wait_for_timeout(200)
        assert page.locator("#heightCm").input_value() == "175"
        assert page.locator("#weight").input_value() == "70"
        assert txt("#sizeValue") == "M"
        assert page.evaluate("localStorage.getItem('tshirt:fit-profile:v1')") is None
        print("PASS reset restores defaults and clears saved profile")

        # ---------- Pricing billing toggle ----------
        page.locator("#pricing").scroll_into_view_if_needed()
        page.wait_for_timeout(800)
        page.locator(".billing-btn[data-billing='annual']").click()
        page.wait_for_timeout(150)
        assert txt(".plan-card[data-plan='growth'] .plan-amount") == "3,999"
        assert txt(".plan-card[data-plan='launch'] .plan-amount") == "1,599"
        assert txt(".plan-card[data-plan='scale'] .plan-amount") == "10,399"
        assert "3,999/mo" in txt("#roiPlanLabel"), txt("#roiPlanLabel")
        assert txt("#roiRoi") == "18.8×", txt("#roiRoi")
        assert "47,988" in txt(".plan-card[data-plan='growth'] .plan-billing")
        page.locator(".billing-btn[data-billing='monthly']").click()
        page.wait_for_timeout(150)
        assert txt(".plan-card[data-plan='growth'] .plan-amount") == "4,999"
        assert txt("#roiRoi") == "15.0×"
        print("PASS pricing monthly/annual toggle updates cards and ROI")

        # ---------- Plan selection sync ----------
        page.locator("[data-plan-cta='launch']").click()
        page.wait_for_timeout(800)
        assert "is-selected" in page.locator(".plan-card[data-plan='launch']").get_attribute("class")
        assert page.locator("#roiPlan").input_value() == "launch"
        assert page.locator("#auditPlan").input_value() == "launch"
        assert "Launch · ₹1,999/mo" in txt("#roiPlanLabel")
        audit_box = page.locator("#fit-audit").bounding_box()
        assert audit_box is not None and -50 < audit_box["y"] < 200, audit_box
        page.select_option("#roiPlan", "scale")
        page.wait_for_timeout(200)
        assert "is-selected" in page.locator(".plan-card[data-plan='scale']").get_attribute("class")
        assert page.locator("#auditPlan").input_value() == "scale"
        assert "Scale · ₹12,999/mo" in txt("#roiPlanLabel")
        assert txt("#roiBreakeven") == "16 orders/mo", txt("#roiBreakeven")
        print("PASS plan selection syncs pricing, ROI and audit form")

        # ---------- ROI slider live update ----------
        page.locator("#roiOrders").evaluate("el => { el.value = 10000; el.dispatchEvent(new Event('input', { bubbles: true })); }")
        page.wait_for_timeout(150)
        assert txt("#roiOrdersOut") == "10,000", txt("#roiOrdersOut")
        assert txt("#roiRevenue") == "₹6,82,045", txt("#roiRevenue")
        assert txt("#roiReturnsBefore") == "1,820 orders/mo", txt("#roiReturnsBefore")
        assert txt("#roiReturnsSaved") == "455 orders/mo", txt("#roiReturnsSaved")
        assert txt("#roiCostPer") == "₹29", txt("#roiCostPer")
        print("PASS ROI sliders recompute live:", txt("#roiRevenue"), "/", txt("#roiRoi"))

        # ---------- FAQ ----------
        page.locator("#faq").scroll_into_view_if_needed()
        page.wait_for_timeout(800)
        second = page.locator(".faq-item").nth(1)
        assert second.get_attribute("open") is None
        second.locator("summary").click()
        page.wait_for_timeout(150)
        assert second.get_attribute("open") is not None
        print("PASS FAQ accordion opens")

        # ---------- Audit form validation + local API delivery ----------
        page.locator("#fit-audit").scroll_into_view_if_needed()
        page.wait_for_timeout(800)
        assert page.locator(".plan-pay").count() == 0  # Razorpay keys not configured locally
        page.locator("#auditName").fill("Aisha")
        page.locator("#auditEmail").fill("not-an-email")
        page.locator("#auditForm button[type='submit']").click()
        assert page.locator("#auditError").is_visible()
        assert "valid work email" in txt("#auditError")
        page.locator("#auditEmail").fill("aisha@brand.com")
        page.locator("#auditStore").fill("brand.com")
        page.locator("#auditMessage").fill("Oversized tees run large between M and L.")
        page.locator("#auditForm button[type='submit']").click()
        page.wait_for_selector("#auditStatus.is-success", timeout=8000)
        status_text = txt("#auditStatus")
        ref_match = re.search(r"FIT-[A-F0-9]{6}", status_text)
        assert ref_match, status_text
        reference = ref_match.group(0)
        assert "Request received" in status_text
        assert "aisha@brand.com" in status_text
        assert "maheshpawal39@gmail.com" in status_text
        assert page.locator("#auditStatus a").first.get_attribute("href") == "mailto:maheshpawal39@gmail.com"
        assert page.locator("#auditMessage").input_value() == ""
        print("PASS audit form delivered via local API —", reference)

        # Local dev log should contain the lead
        import json, os
        leads_path = r"C:\Users\Mahesh\OneDrive\Desktop\Tshirt\.local-leads.json"
        leads = json.load(open(leads_path, encoding="utf-8"))
        assert any(l.get("reference") == reference and l.get("email") == "aisha@brand.com" for l in leads)
        print("PASS local lead log saved")

        # ---------- Fallback mailto when backend is not configured ----------
        fb = browser.new_context(viewport={"width": 1440, "height": 1000})
        fp = fb.new_page()
        fp.route("**/api/lead", lambda route: route.fulfill(status=503, content_type="application/json", body=json.dumps({"ok": False, "code": "not_configured", "message": "Lead email delivery is not configured yet."})))
        fp.goto(URL, wait_until="networkidle")
        fp.locator("#fit-audit").scroll_into_view_if_needed()
        fp.wait_for_timeout(700)
        fp.locator("#auditName").fill("Fallback User")
        fp.locator("#auditEmail").fill("fallback@brand.com")
        fp.locator("#auditForm button[type='submit']").click()
        fp.wait_for_selector("#auditStatus.is-fallback", timeout=5000)
        fb_text = fp.locator("#auditStatus").inner_text()
        assert "Email draft ready" in fb_text
        fb_link = fp.locator("#auditStatus a").first.get_attribute("href")
        assert fb_link.startswith("mailto:maheshpawal39@gmail.com?subject=")
        print("PASS mailto fallback when /api/lead is unconfigured")
        fb.close()

        # ---------- Razorpay payment-link flow (mocked backend) ----------
        mock_billing = {"value": "annual", "payload": None}
        pc = browser.new_context(viewport={"width": 1440, "height": 1000})
        pp = pc.new_page()
        pp.route("**/api/health", lambda route: route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "email": {"configured": True, "provider": "resend"}, "payments": {"configured": True}})))
        pp.route("https://pay.tshirt.test/**", lambda route: route.fulfill(status=200, content_type="text/html", body="<html><body>Secure checkout mock</body></html>"))
        def pay_link(route):
            mock_billing["payload"] = route.request.post_data_json
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "shortUrl": "https://pay.tshirt.test/checkout", "charge": 47988, "billing": "annual"}))
        pp.route("**/api/payment-link", pay_link)
        pp.goto(URL, wait_until="networkidle")
        pp.wait_for_timeout(300)
        assert pp.locator(".plan-pay").count() == 3
        pp.locator("#pricing").scroll_into_view_if_needed()
        pp.wait_for_timeout(800)
        pp.locator(".billing-btn[data-billing='annual']").click()
        pp.wait_for_timeout(200)
        pay_btn = pp.locator(".plan-pay[data-plan-pay='growth']")
        assert "Pay ₹47,988/yr" in pay_btn.text_content(), pay_btn.text_content()
        pay_btn.click()
        pp.wait_for_url("https://pay.tshirt.test/checkout", timeout=5000)
        assert mock_billing["payload"] == {"planId": "growth", "billing": "annual"}, mock_billing["payload"]
        print("PASS Razorpay payment-link flow posts plan+billing and redirects to shortUrl")
        pc.close()

        assert not errors, errors

        # screenshot clean top page
        page.evaluate("window.scrollTo(0,0)")
        page.wait_for_timeout(300)

        # ---------- Mobile ----------
        m = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, permissions=["clipboard-read", "clipboard-write"])
        mp = m.new_page()
        m_errs = []
        mp.on("pageerror", lambda e: m_errs.append(str(e)))
        mp.on("console", lambda msg: m_errs.append(msg.text) if msg.type == "error" else None)
        mp.goto(URL, wait_until="networkidle")
        mp.wait_for_timeout(300)
        sw = mp.evaluate("document.documentElement.scrollWidth")
        iw = mp.evaluate("innerWidth")
        assert sw <= iw, (sw, iw)
        assert mp.locator(".translate-card").count() == 6
        cols = mp.locator("#translatorGrid").evaluate("el => getComputedStyle(el).gridTemplateColumns")
        assert " " not in cols.strip(), cols  # single column
        mp.locator("#fitForm button[type='submit']").click()
        mp.wait_for_timeout(900)
        box = mp.locator("#resultCard").bounding_box()
        assert box is not None and box["y"] < 200, box
        sw2 = mp.evaluate("document.documentElement.scrollWidth")
        assert sw2 <= iw, (sw2, iw)
        assert not m_errs, m_errs
        print("PASS mobile no overflow, single-column translator, submit scrolls to result")
        print("ALL UI CHECKS PASSED")
        browser.close()


if __name__ == "__main__":
    run()
