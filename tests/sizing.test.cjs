"use strict";

const assert = require("node:assert/strict");
const S = require("../sizing.js");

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

test("estimates body measurements from height and weight", () => {
  const body = S.estimateBody(175, 70);
  assert.deepEqual(body, { chest: 95, waist: 86, hip: 94 });
});

test("classic regular fit for 175 cm / 70 kg picks M", () => {
  const result = S.findSize({
    chartId: "classic",
    heightCm: 175,
    weightKg: 70,
    fit: "regular",
  });
  assert.equal(result.size, "M");
  assert.equal(result.fit.label, "Regular fit");
  assert.equal(result.ease, 5);
  assert.equal(result.source.chest, "estimated");
  assert.ok(result.confidence >= 80);
});

test("larger frame sizes up to L", () => {
  const result = S.findSize({
    chartId: "classic",
    heightCm: 180,
    weightKg: 85,
    fit: "regular",
  });
  assert.equal(result.size, "L");
  assert.equal(result.fit.key, "regular");
});

test("different chart cut changes the recommended size", () => {
  const classic = S.findSize({ chartId: "classic", heightCm: 180, weightKg: 80, fit: "regular" });
  const slim = S.findSize({ chartId: "slim", heightCm: 180, weightKg: 80, fit: "regular" });
  assert.equal(classic.size, "L");
  assert.equal(slim.size, "XL");
});

test("oversized chart runs bigger than classic", () => {
  const classic = S.findSize({ chartId: "classic", heightCm: 175, weightKg: 65, fit: "fitted" });
  const oversized = S.findSize({ chartId: "oversized", heightCm: 175, weightKg: 65, fit: "fitted" });
  assert.equal(classic.size, "S");
  assert.equal(oversized.size, "XS");
  assert.ok(oversized.ease > classic.ease);
  assert.match(oversized.edgeNote, /smallest size/i);
});

test("fit preference changes target ease and size", () => {
  const fitted = S.findSize({ chartId: "classic", heightCm: 180, weightKg: 80, fit: "fitted" });
  const oversized = S.findSize({ chartId: "classic", heightCm: 180, weightKg: 80, fit: "oversized" });
  assert.equal(fitted.size, "M");
  assert.equal(oversized.size, "XL");
  assert.ok(oversized.ease > fitted.ease);
});

test("exact chest measurement overrides estimate", () => {
  const estimated = S.findSize({ chartId: "classic", heightCm: 180, weightKg: 80, fit: "regular" });
  const measured = S.findSize({
    chartId: "classic",
    heightCm: 180,
    weightKg: 80,
    fit: "regular",
    chestCm: 96,
  });
  assert.equal(estimated.size, "L");
  assert.equal(measured.size, "M");
  assert.equal(measured.body.chest, 96);
  assert.equal(measured.source.chest, "measured");
  assert.equal(measured.usingExactChest, true);
});

test("waist and hip can be supplied without changing chest sizing", () => {
  const result = S.findSize({
    chartId: "classic",
    heightCm: 175,
    weightKg: 70,
    fit: "regular",
    waistCm: 82,
    hipCm: 98,
  });
  assert.equal(result.body.waist, 82);
  assert.equal(result.body.hip, 98);
  assert.equal(result.source.waist, "measured");
  assert.equal(result.source.hip, "measured");
  assert.equal(result.source.chest, "estimated");
});

test("invalid height, weight and measurements are rejected", () => {
  assert.throws(
    () => S.findSize({ chartId: "classic", heightCm: 250, weightKg: 70, fit: "regular" }),
    /Height should be between/
  );
  assert.throws(
    () => S.findSize({ chartId: "classic", heightCm: 175, weightKg: 20, fit: "regular" }),
    /Weight should be between/
  );
  assert.throws(
    () => S.findSize({ chartId: "classic", heightCm: 175, weightKg: 70, fit: "regular", chestCm: 300 }),
    /Chest should be between/
  );
  assert.throws(
    () => S.findSize({ chartId: "nope", heightCm: 175, weightKg: 70, fit: "regular" }),
    /Choose a valid/
  );
});

test("fit labels map from actual ease", () => {
  assert.equal(S.classifyEase(-5).key, "tight");
  assert.equal(S.classifyEase(2).key, "fitted");
  assert.equal(S.classifyEase(8).key, "regular");
  assert.equal(S.classifyEase(13).key, "relaxed");
  assert.equal(S.classifyEase(16).key, "oversized");
  assert.equal(S.classifyEase(20).key, "oversized");
});

test("all charts and fit combinations return a valid size", () => {
  Object.keys(S.CHARTS).forEach((chartId) => {
    Object.keys(S.FITS).forEach((fit) => {
      const result = S.findSize({ chartId, heightCm: 168, weightKg: 62, fit });
      assert.ok(result.chart.sizes.some((row) => row.size === result.size));
      assert.ok(result.confidence >= 60 && result.confidence <= 98);
      assert.ok(result.body.chest > 0);
    });
  });
});

console.log("\n" + passed + " tests passed.");
