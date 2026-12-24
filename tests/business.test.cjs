"use strict";

const assert = require("node:assert/strict");
const S = require("../sizing.js");
const B = require("../business.js");

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log("PASS  " + name);
  } catch (error) {
    console.error("FAIL  " + name);
    throw error;
  }
}

function approx(actual, expected, epsilon) {
  assert.ok(Math.abs(actual - expected) <= (epsilon || 0.01), actual + " != " + expected);
}

test("pricing supports monthly and annual billing", () => {
  assert.equal(B.priceFor("launch", "monthly"), 1999);
  assert.equal(B.priceFor("launch", "annual"), 1599);
  assert.equal(B.priceFor("growth", "monthly"), 4999);
  assert.equal(B.priceFor("growth", "annual"), 3999);
  assert.equal(B.priceFor("scale", "monthly"), 12999);
  assert.equal(B.priceFor("unknown", "monthly"), 4999);
});

test("currency formatting works for INR", () => {
  const formatted = B.formatCurrency(4999);
  assert.match(formatted, /4,999/);
  assert.match(formatted, /₹/);
  assert.equal(B.formatCompact(1636908), "16.37 L");
  assert.equal(B.formatCompact(136409), "1.36 L");
});

test("ROI default model computes expected return recovery", () => {
  const r = B.calcRoi(B.ROI_DEFAULTS);
  approx(r.fitReturnsPerMonth, 364, 0.001);
  approx(r.ordersSavedPerMonth, 91, 0.001);
  approx(r.monthlyRevenueRetained, 136409, 0.5);
  approx(r.monthlyGrossProfit, 75024.95, 0.5);
  approx(r.newReturnRatePct, 23.45, 0.001);
  approx(r.returnRateDropPoints, 4.55, 0.001);
  approx(r.roiMultiple, 15.008, 0.01);
  approx(r.paybackDays, 1.999, 0.01);
  assert.equal(r.planFeeMonthly, 4999);
  approx(r.annualRevenueRetained, 1636908, 1);
  approx(r.annualGrossProfit, 900299.4, 1);
  approx(r.annualNetBenefit, 900299.4 - 4999 * 12, 1);
  approx(r.fitReturnShareOfOrdersPct, 18.2, 0.001);
  approx(r.breakevenOrdersSaved, 6.062, 0.01);
  approx(r.costPerSavedOrder, 54.934, 0.01);
});

test("ROI reacts to annual billing, plan changes and sliders", () => {
  const annual = B.calcRoi(Object.assign({}, B.ROI_DEFAULTS, { billing: "annual" }));
  assert.equal(annual.planFeeMonthly, 3999);
  const scale = B.calcRoi(Object.assign({}, B.ROI_DEFAULTS, { planId: "scale" }));
  assert.equal(scale.planFeeMonthly, 12999);
  const bigger = B.calcRoi(Object.assign({}, B.ROI_DEFAULTS, { monthlyOrders: 10000 }));
  assert.ok(bigger.monthlyRevenueRetained > B.calcRoi(B.ROI_DEFAULTS).monthlyRevenueRetained * 4);
});

test("ROI clamps invalid values and falls back safely", () => {
  const r = B.calcRoi({ monthlyOrders: -50, aov: "abc", returnRatePct: 999, fitSharePct: -5, reductionPct: 500, grossMarginPct: 0, planId: "nope" });
  assert.equal(r.ordersPerMonth, 1);
  assert.equal(r.aov, B.ROI_DEFAULTS.aov);
  assert.equal(r.returnRatePct, 90);
  assert.equal(r.fitSharePct, 0);
  assert.equal(r.reductionPct, 80);
  assert.equal(r.grossMarginPct, 1);
  assert.equal(r.planId, "growth");
});

test("size translator returns every chart for the same body", () => {
  const items = B.translateSizes({ heightCm: 175, weightKg: 70, fit: "regular" });
  assert.equal(items.length, Object.keys(S.CHARTS).length);
  assert.equal(items.length, 6);
  items.forEach((item) => assert.ok(item.size && item.name && item.fitLabel));
  const classic = items.find((i) => i.chartId === "classic");
  const slim = items.find((i) => i.chartId === "slim");
  const oversized = items.find((i) => i.chartId === "oversized");
  assert.equal(classic.size, "M");
  assert.equal(slim.size, "L");
  assert.equal(oversized.size, "XS");
  assert.ok(new Set(items.map((i) => i.size)).size > 1);
});

test("fit code is deterministic and passport contains the recommendation", () => {
  const input = { chartId: "classic", heightCm: 175, weightKg: 70, fit: "regular" };
  const result = S.findSize(input);
  const code1 = B.fitCode(input, result);
  const code2 = B.fitCode(input, result);
  assert.equal(code1, code2);
  assert.match(code1, /^TS-[0-9A-Z]{6}$/);
  const passport = B.buildPassport(result, input);
  assert.match(passport, /TSHIRT FIT PASSPORT/);
  assert.match(passport, /size M/);
  assert.match(passport, /Tshirt Classic/);
  assert.match(passport, new RegExp(code1));
});

test("audit mailto is pre-filled and URL-encoded", () => {
  const link = B.composeAuditMailto({
    name: "Aisha",
    email: "aisha@brand.com",
    store: "brand.com",
    orders: "500 – 2,000",
    plan: "growth",
    message: "Oversized tees M vs L",
  });
  assert.ok(link.startsWith("mailto:" + B.CONFIG.contactEmail + "?subject="));
  assert.match(link, /Fit%20audit%20request/);
  assert.match(link, /brand\.com/);
  assert.match(link, /Growth/);
  assert.match(link, /Oversized%20tees/);
});

console.log("\n" + passed + " business tests passed.");
