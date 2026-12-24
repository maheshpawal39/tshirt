# Tshirt — fit finder + fit intelligence website

**Tshirt** is a conversion-focused static website with two audiences:

1. **Shoppers** — find the right T-shirt size across different garment charts in seconds.
2. **D2C apparel brands** — see how much fit-related return revenue better sizing can recover, compare plans, and request a free fit audit.

It started from the Instagram reel `https://www.instagram.com/reel/DfPQp9BxXuv/` by **@uvichar_** (caption `💸💸`) and its comments: shoppers are still confused by static size charts, want height → body estimate + measurement checks, and brands want a Shopify/Chrome/API fit layer.

This is a **website**, not a logged-in web app or dashboard. The shopper tools run entirely in the browser; the lead form and pricing cards talk to small Vercel serverless functions when deployed (and fall back gracefully without keys).

---

## Run locally

```bash
cd Tshirt
npm start
```

Open `http://127.0.0.1:4173`.

No build step, no npm dependencies. API keys are optional for local preview: without them, `/api/lead` returns a local-dev reference and `/api/payment-link` stays off.

Tests:

```bash
npm test                         # 11 sizing + 8 business + 16 backend tests
python tests/ui_check.py         # 20 browser interaction checks (needs playwright + Chrome)
python tests/screenshots.py      # regenerates preview images
```

---

## What’s included

### 1. Fit Finder (shopper tool)
- Height + weight estimate → chest, waist, hip.
- Optional exact chest / waist / hip measurements override estimates.
- 4 fit moods: Fitted, Regular, Relaxed, Oversized → chest ease `+2 / +8 / +12 / +18 cm`.
- **6 chart cuts**: Tshirt Classic, Oversized Club, Essential Slim, Street Boxy, Heavyweight 240, Move Performance.
- Live recommendation with:
  - recommended size + fit label
  - match % + certainty badge (High / Moderate / Add chest)
  - fit meter with target marker
  - body measurement tiles (estimated vs measured)
  - plain-language “Why this size” + between-sizes guidance + length note
  - full garment size chart with highlighted recommended row
- **Fit Passport** — copy a shareable text summary with deterministic fit code (`TS-XXXXXX`).
- **Save to this device** — saves the profile in `localStorage` and restores on return; Reset clears it.
- Unit switch: `cm/kg` ↔ `ft/lb` with live conversion of height, weight and measurements.

### 2. Size Translator (shopper tool)
- Same body profile translated across all 6 chart cuts live.
- Each card shows size, fit label, garment chest/length, ease position on the ease scale, certainty and match %.
- Click a card → opens that chart directly in the Fit Finder.
- Built to demonstrate multi-brand / multi-cut scalability.

### 3. For Brands section
- Value props: fewer size returns, more confident checkouts, smarter chart decisions.
- **Returns Recovery Calculator** (live ROI model):
  - Inputs: monthly orders, AOV, return rate, fit/size share of returns, expected fit-return reduction, gross margin, plan.
  - Outputs: monthly revenue retained, gross profit / mo, annual revenue run-rate, net after plan, ROI multiple, payback days, return-rate drop, fit-return share of orders, breakeven orders, plan cost per saved order.
  - Formula used:
    - fit returns = orders × return rate × fit share
    - orders saved = fit returns × expected reduction
    - revenue retained = orders saved × AOV
    - gross profit = revenue retained × gross margin
    - net benefit = gross profit − plan fee
    - breakeven orders = plan fee ÷ gross profit per order
- Integration cards: Shopify theme embed mockup, chart onboarding, headless API response mockup.
- Rollout steps: chart digitisation → fit calibration → embed → review & expand.

### 4. Pricing
- 3 plans with **monthly / annual toggle** (annual saves ~20%):
  - Launch — ₹1,999/mo (₹1,599/mo annual)
  - Growth — ₹4,999/mo (₹3,999/mo annual) · featured
  - Scale — ₹12,999/mo (₹10,399/mo annual)
- Plan CTAs sync with the ROI calculator and the fit-audit form.
- “Estimate ROI” links jump to the calculator with the chosen plan applied.
- “Founding store pricing” framing keeps early-stage offers honest.

### 5. FAQ + Fit Audit lead form
- Six-question FAQ accordion covering accuracy, privacy, brand onboarding, custom charts, return definitions, plan changes.
- **Fit Audit form** validates name/email, pre-fills selected plan, posts to `/api/lead` and shows a reference (`FIT-XXXXXX`) on success.
- Lead emails go to `maheshpawal39@gmail.com` via **Resend** or **Formspree** (set one env variable on Vercel).
- Honeypot spam field included; server-side validation + HTML escaping.
- If email delivery isn't configured or fails, the site automatically falls back to opening a pre-filled `mailto:` draft — so the form is never a dead end.
- Contact email is configured in one place: `business.js → CONFIG.contactEmail` (set to `maheshpawal39@gmail.com`) and `index.html` fallback.

### 6. Design & interaction
- Editorial cream + ink + acid-lime visual system, Fraunces + DM Sans typography.
- Scroll reveal animations, animated marquee, hover micro-interactions, count/live sliders.
- Fully responsive: desktop 3-column grids collapse to single column on mobile; no horizontal overflow at 390 px.
- Reduced-motion support, focus-visible styles, ARIA live regions for results and ROI updates.

---

## Business logic modules

### `sizing.js`
Pure UMD module (browser + Node):
- `CHARTS` — 6 demo garment charts (chest, length, shoulder, sleeve in cm)
- `FITS` — 4 fit preferences with ease targets
- `estimateBody(heightCm, weightKg)`
- `idealLength(heightCm)`
- `classifyEase(ease)`
- `findSize(input)` → size, garment, ease, fit, confidence, certainty, alternative size, edge/length notes

Estimation formulas:
```
chest = 0.20 × height_cm + 0.40 × weight_kg + 32
waist = 0.30 × height_cm + 0.45 × weight_kg + 2
hip   = 0.35 × height_cm + 0.40 × weight_kg + 5
```

Scoring:
```
targetChest  = bodyChest + preferred ease
targetLength = 0.37 × height_cm + 2   (clamped 60–82)
score        = 100 − min(68, |garmentChest − targetChest| × 3.2 + |garmentLength − targetLength| × 1.1)
```

### `business.js`
Pure UMD module:
- `CONFIG`, `PLANS`, `PLAN_ORDER`, `ROI_DEFAULTS`
- `priceFor(planId, billing)`, `planById(planId)`
- `formatCurrency`, `formatCompact` (INR / en-IN)
- `calcRoi(input)` — full return-recovery model
- `translateSizes(baseInput)` — same body across all charts
- `fitCode(input, result)` — deterministic passport code
- `buildPassport(result, input)` — copy-ready text
- `composeAuditMailto(data)` — URL-encoded audit email draft

### `app.js`
DOM bindings, unit conversion, translator cards, pricing cards, ROI sliders, saved profile, clipboard, audit form fetch + mailto fallback, backend health check, Razorpay redirect, reveal animations.

### Backend (`api/`, `lib/`, `server.mjs`)

**Endpoints**

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/health` | GET | Reports `email.configured`, `payments.configured` booleans (never exposes keys). Frontend uses it to reveal “Pay online” buttons only when Razorpay is configured. |
| `/api/lead` | POST | Validates Fit Audit lead → sends email via Resend or Formspree. Returns `{ok, reference, delivered}` or a clean error. |
| `/api/payment-link` | POST | Creates a Razorpay Payment Link for `{planId, billing}` using server-side prices and returns `shortUrl`. |

**`lib/lead.js`** — validation, honeypot spam ignore, HTML-escaped email template, Resend REST delivery, Formspree delivery, health report.

**`lib/payments.js`** — server-side price lookup from `business.js`, monthly charge vs full annual charge (`annualMonthly × 12`), Razorpay Payment Links API with Basic auth, callback `/?paid=1`.

**`server.mjs`** — local dev server serves static files and emulates the three API routes. Local leads are appended to `.local-leads.json` (ignored by git/Vercel).

### Backend environment variables (Vercel → Project Settings → Environment Variables)

Copy from `.env.example`:

| Variable | Required? | Notes |
|---|---|---|
| `RESEND_API_KEY` | For live lead emails | Or use `FORMSPREE_ENDPOINT` instead. Without a verified domain, Resend sends from `onboarding@resend.dev` only to the account's own email — so sign up with `maheshpawal39@gmail.com` and keep `LEAD_TO_EMAIL` the same. |
| `LEAD_TO_EMAIL` | No | Default `maheshpawal39@gmail.com`. |
| `LEAD_FROM_EMAIL` | No | Default `Tshirt <onboarding@resend.dev>`; change to an address on your verified domain later. |
| `FORMSPREE_ENDPOINT` | Alternative | `https://formspree.io/f/xxxxxxxx` — free plan 50 submissions/mo. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | For online payments | When both are set, “Pay online” buttons appear automatically on all pricing cards. |
| `PAYMENT_CALLBACK_URL` | No | Defaults to `<site origin>/?paid=1`. |

**Behaviour without env vars (safe default):** lead form falls back to `mailto:`; pricing cards show only “Choose plan” and “Estimate ROI” (no pay button). Nothing breaks on deploy.

**Behaviour with env vars:** lead form delivers directly to `maheshpawal39@gmail.com`; pricing cards add a “Pay ₹… →” link that creates a Razorpay Payment Link and redirects the buyer to Razorpay checkout.

**Not automated yet:** payment webhook/verification, automatic entitlements, a CRM/dashboard, and shop-specific onboarding. Razorpay receipts/dashboard notifications work once the account is live; for a fully automatic post-payment onboarding flow, add a Razorpay webhook endpoint next.

---

## Deploy on Vercel

This is a static site + Vercel serverless functions under `api/` — no build step. Deploy works without env vars; add them to activate email/payments.

**Option A · Vercel CLI (fastest):**

```powershell
cd "C:\Users\Mahesh\OneDrive\Desktop\Tshirt"
npx vercel
```

- Login via browser/email when prompted.
- Set up and deploy: `Y`
- Which scope: your account
- Link to existing project: `N`
- Project name: `tshirt`
- In which directory is your code located: `./`
- Want to modify settings: `N`

Production deploy later:

```powershell
npx vercel --prod
```

**Option B · GitHub + Vercel dashboard:**

1. Push the `Tshirt` folder to a GitHub repo.
2. Vercel → **Add New → Project** → import repo.
3. Framework Preset: **Other** · Root Directory: `Tshirt` (or repo root if that is the folder) · Build Command: none · Output Directory: `.`
4. Deploy. Vercel gives a URL like `https://tshirt-xxxx.vercel.app`.
5. Later add a custom domain in Vercel → Project → Settings → Domains.

`vercel.json` adds clean URLs and basic security headers. `.vercelignore` keeps tests, preview PNGs and local files out of the deployment. Vercel automatically detects `api/lead.js`, `api/health.js`, `api/payment-link.js` as serverless functions.

**What works on Vercel right now:** Fit Finder, Size Translator, Fit Passport, saved profile (browser `localStorage`), ROI calculator, pricing toggle, FAQ, Fit Audit form (with local-dev/fallback behavior until env vars are set), and Razorpay payment-link buttons once Razorpay keys are set.

**What still needs external setup (accounts/keys):**
- Lead email delivery: set `RESEND_API_KEY` (Resend free 3,000/mo) or `FORMSPREE_ENDPOINT` (free 50/mo).
- Payments: create Razorpay account + KYC, add `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET`. Payment webhook/automatic onboarding is the next backend step.
- Shopify widget/API integration is still roadmap; the website and APIs are ready to be embedded/connected.

---

## Before publishing (checklist)

1. Contact email is already set to `maheshpawal39@gmail.com` in `business.js → CONFIG.contactEmail`, `index.html`, and default backend vars.
2. Replace placeholder plan prices/features in `PLANS` if needed (pricing, ROI and payment amounts update automatically because `lib/payments.js` reads server-side prices from `business.js`).
3. House charts are illustrative demo profiles, not official brand measurements — replace `CHARTS` with real garment data or license the charts you use.
4. Add `RESEND_API_KEY` or `FORMSPREE_ENDPOINT` on Vercel for real lead emails; otherwise the form uses the `mailto:` fallback.
5. For online payments, complete Razorpay KYC and add `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET`; the “Pay online” buttons appear only when both exist.
6. Vercel Hobby is non-commercial per terms; switch to Pro when the site is actively selling.
7. Shopify widget, Chrome scanner and headless API remain the product roadmap/offer — website tools + lead/payment backend are live now.

---

## Project structure

```
Tshirt/
├─ index.html              # Marketing + tools website
├─ styles.css              # Full design system + responsive rules
├─ sizing.js               # Fit engine (UMD, tested)
├─ business.js             # Pricing, ROI, translator, passport, audit logic (UMD, tested)
├─ app.js                  # UI state + interactions + API calls
├─ server.mjs              # Local static server + API emulation
├─ api/
│  ├─ lead.js              # POST /api/lead
│  ├─ health.js            # GET /api/health
│  └─ payment-link.js      # POST /api/payment-link
├─ lib/
│  ├─ lead.js              # Lead validation + Resend/Formspree delivery
│  └─ payments.js          # Razorpay Payment Links
├─ vercel.json
├─ .vercelignore
├─ .env.example
├─ .gitignore
├─ robots.txt
├─ package.json
├─ README.md
├─ preview_desktop.png
├─ preview_desktop_hero.png
├─ preview_mobile.png
├─ preview_translator.png
├─ preview_brands.png
├─ preview_pricing.png
├─ preview_audit.png
└─ tests/
   ├─ sizing.test.cjs      # 11 engine tests
   ├─ business.test.cjs    # 8 business logic tests
   ├─ backend.test.cjs     # 16 lead/health/payment backend tests
   ├─ ui_check.py          # 20 interactive browser checks
   └─ screenshots.py       # preview generator
```
