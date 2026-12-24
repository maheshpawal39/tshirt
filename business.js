/* Tshirt — business logic (pricing, ROI, size translation, fit passport) */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./sizing.js"));
  } else {
    root.TshirtBusiness = factory(root.TshirtSizing);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (S) {
  "use strict";

  const CONFIG = {
    brand: "Tshirt",
    contactEmail: "maheshpawal39@gmail.com",
    currency: "INR",
    locale: "en-IN",
    calendar: "2026",
  };

  const PLAN_ORDER = ["launch", "growth", "scale"];

  const PLANS = {
    launch: {
      id: "launch",
      name: "Launch",
      monthly: 1999,
      annualMonthly: 1599,
      badge: "For new stores",
      blurb: "Put a guided fit finder on your store and stop the size-chart guesswork.",
      features: [
        "1 store + 1 chart profile",
        "1,500 fit checks / month",
        "Fit Finder widget",
        "Fit insights dashboard",
        "Email support",
      ],
      cta: "Start with Launch",
    },
    growth: {
      id: "growth",
      name: "Growth",
      monthly: 4999,
      annualMonthly: 3999,
      badge: "Most popular",
      blurb: "For growing apparel brands with multiple fits, fabrics and styles.",
      features: [
        "Everything in Launch",
        "6 chart profiles",
        "15,000 fit checks / month",
        "Size Translator + Fit Passport",
        "Returns & chart analytics",
        "Priority support",
      ],
      cta: "Choose Growth",
    },
    scale: {
      id: "scale",
      name: "Scale",
      monthly: 12999,
      annualMonthly: 10399,
      badge: "For multi-store",
      blurb: "For marketplaces, headless storefronts and multi-region catalogues.",
      features: [
        "Unlimited stores & charts",
        "Unlimited fit checks",
        "Headless API + webhooks",
        "Custom fit rules per region",
        "Chrome size-chart scanner",
        "Dedicated success manager",
      ],
      cta: "Talk to sales",
    },
  };

  const ROI_DEFAULTS = {
    monthlyOrders: 2000,
    aov: 1499,
    returnRatePct: 28,
    fitSharePct: 65,
    reductionPct: 25,
    grossMarginPct: 55,
    planId: "growth",
  };

  function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function formatCurrency(value) {
    const n = Number.isFinite(Number(value)) ? Number(value) : 0;
    try {
      return new Intl.NumberFormat(CONFIG.locale, {
        style: "currency",
        currency: CONFIG.currency,
        maximumFractionDigits: 0,
      }).format(n);
    } catch (e) {
      return "₹" + Math.round(n).toLocaleString("en-IN");
    }
  }

  function formatCompact(value) {
    const n = Number.isFinite(Number(value)) ? Number(value) : 0;
    if (Math.abs(n) >= 10000000) return (n / 10000000).toFixed(2).replace(/\.00$/, "") + " Cr";
    if (Math.abs(n) >= 100000) return (n / 100000).toFixed(2).replace(/\.00$/, "") + " L";
    if (Math.abs(n) >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
    return String(Math.round(n));
  }

  function priceFor(planId, billing) {
    const plan = PLANS[planId] || PLANS.growth;
    return billing === "annual" ? plan.annualMonthly : plan.monthly;
  }

  function planById(planId) {
    return PLANS[planId] || PLANS.growth;
  }

  /**
   * Illustrative return-recovery model.
   * All money numbers are gross revenue / gross profit estimates, not guarantees.
   */
  function calcRoi(input) {
    const x = input || {};
    const orders = clampNumber(x.monthlyOrders, 1, 1000000, ROI_DEFAULTS.monthlyOrders);
    const aov = clampNumber(x.aov, 1, 1000000, ROI_DEFAULTS.aov);
    const returnRatePct = clampNumber(x.returnRatePct, 0, 90, ROI_DEFAULTS.returnRatePct);
    const fitSharePct = clampNumber(x.fitSharePct, 0, 100, ROI_DEFAULTS.fitSharePct);
    const grossMarginPct = clampNumber(x.grossMarginPct, 1, 100, ROI_DEFAULTS.grossMarginPct);
    const planId = PLANS[x.planId] ? x.planId : ROI_DEFAULTS.planId;
    const planFeeMonthly = Number.isFinite(Number(x.planFeeMonthly))
      ? Math.max(0, Number(x.planFeeMonthly))
      : priceFor(planId, x.billing === "annual" ? "annual" : "monthly");

    let baseReduction = clampNumber(x.reductionPct, 0, 80, ROI_DEFAULTS.reductionPct);
    const reductionPct = baseReduction;

    const fitReturnsPerMonth = orders * (returnRatePct / 100) * (fitSharePct / 100);
    const ordersSavedPerMonth = fitReturnsPerMonth * (reductionPct / 100);
    const monthlyRevenueRetained = ordersSavedPerMonth * aov;
    const monthlyGrossProfit = monthlyRevenueRetained * (grossMarginPct / 100);
    const newReturnRatePct = returnRatePct * (1 - (fitSharePct / 100) * (reductionPct / 100));
    const returnRateDropPoints = returnRatePct - newReturnRatePct;
    const monthlyNetBenefit = monthlyGrossProfit - planFeeMonthly;
    const annualRevenueRetained = monthlyRevenueRetained * 12;
    const annualGrossProfit = monthlyGrossProfit * 12;
    const annualPlanFee = planFeeMonthly * 12;
    const annualNetBenefit = monthlyNetBenefit * 12;
    const roiMultiple = planFeeMonthly > 0 ? monthlyGrossProfit / planFeeMonthly : 0;
    const paybackDays = monthlyGrossProfit > 0 ? (planFeeMonthly / monthlyGrossProfit) * 30 : null;
    const fitReturnShareOfOrdersPct = orders > 0 ? (fitReturnsPerMonth / orders) * 100 : 0;
    const grossProfitPerOrder = aov * (grossMarginPct / 100);
    const breakevenOrdersSaved = grossProfitPerOrder > 0 ? planFeeMonthly / grossProfitPerOrder : null;
    const costPerSavedOrder = ordersSavedPerMonth > 0 ? planFeeMonthly / ordersSavedPerMonth : null;

    return {
      planId: planId,
      planName: planById(planId).name,
      planFeeMonthly: planFeeMonthly,
      ordersPerMonth: orders,
      aov: aov,
      returnRatePct: returnRatePct,
      fitSharePct: fitSharePct,
      reductionPct: reductionPct,
      grossMarginPct: grossMarginPct,
      fitReturnsPerMonth: fitReturnsPerMonth,
      ordersSavedPerMonth: ordersSavedPerMonth,
      monthlyRevenueRetained: monthlyRevenueRetained,
      monthlyGrossProfit: monthlyGrossProfit,
      newReturnRatePct: newReturnRatePct,
      returnRateDropPoints: returnRateDropPoints,
      monthlyNetBenefit: monthlyNetBenefit,
      annualRevenueRetained: annualRevenueRetained,
      annualGrossProfit: annualGrossProfit,
      annualPlanFee: annualPlanFee,
      annualNetBenefit: annualNetBenefit,
      roiMultiple: roiMultiple,
      paybackDays: paybackDays,
      fitReturnShareOfOrdersPct: fitReturnShareOfOrdersPct,
      breakevenOrdersSaved: breakevenOrdersSaved,
      costPerSavedOrder: costPerSavedOrder,
    };
  }

  /** Recommend a size for the same body across every chart profile. */
  function translateSizes(baseInput) {
    const base = baseInput || {};
    return Object.keys(S.CHARTS).map(function (chartId) {
      const result = S.findSize(Object.assign({}, base, { chartId: chartId }));
      return {
        chartId: chartId,
        name: result.chart.name,
        tag: result.chart.tag,
        note: result.chart.note,
        size: result.size,
        fitLabel: result.fit.label,
        fitKey: result.fit.key,
        ease: result.ease,
        confidence: result.confidence,
        certainty: result.certainty,
        chest: result.garment.chest,
        length: result.garment.length,
        chartSizeCount: result.chart.sizes.length,
      };
    });
  }

  function fitCode(input, result) {
    const parts = [
      result.chartId,
      Math.round(Number(input.heightCm) || 0),
      Math.round(Number(input.weightKg) || 0),
      input.fit || "regular",
      input.chestCm ? Math.round(Number(input.chestCm) * 10) / 10 : "",
      result.size,
    ].join("|");
    let hash = 2166136261;
    for (let i = 0; i < parts.length; i++) {
      hash ^= parts.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return "TS-" + (hash >>> 0).toString(36).toUpperCase().padStart(6, "0").slice(0, 6);
  }

  function buildPassport(result, input) {
    const unit = "cm";
    const row = result.garment;
    const chestSource = result.source.chest === "measured" ? "measured" : "estimated";
    return [
      "TSHIRT FIT PASSPORT · " + fitCode(input, result),
      "----------------------------------------",
      "Chart: " + result.chart.name + " · size " + result.size,
      "Fit: " + result.fit.label + " · " + (result.ease >= 0 ? "+" : "") + result.ease + " " + unit + " ease",
      "Match: " + result.confidence + "% (" + result.certainty.label + ")",
      "Body chest: " + result.body.chest + " " + unit + " (" + chestSource + ")",
      "Body waist: " + result.body.waist + " " + unit + " · Hip: " + result.body.hip + " " + unit,
      "Garment: chest " + row.chest + " " + unit + " · length " + row.length + " " + unit,
      "Target for " + result.fitPreference.label + " fit: " + Math.round(result.targetChest) + " " + unit + " garment chest",
      "----------------------------------------",
      "tshirt. — fit before you buy.",
    ].join("\n");
  }

  function composeAuditMailto(data) {
    const d = data || {};
    const subject = "Fit audit request" + (d.store ? " — " + d.store : "") + (d.plan ? " (" + planById(d.plan).name + ")" : "");
    const lines = [
      "Hi Tshirt team,",
      "",
      "I'd like a fit audit for my store.",
      "",
      "Name: " + (d.name || ""),
      "Email: " + (d.email || ""),
      "Store / website: " + (d.store || "—"),
      "Monthly orders: " + (d.orders || "—"),
      "Plan interest: " + (d.plan ? planById(d.plan).name : "Not sure yet"),
      "",
      "What we sell / current size problem:",
      (d.message || "—"),
      "",
      "Sent from the Tshirt website.",
    ];
    return (
      "mailto:" + CONFIG.contactEmail +
      "?subject=" + encodeURIComponent(subject) +
      "&body=" + encodeURIComponent(lines.join("\n"))
    );
  }

  return {
    CONFIG: CONFIG,
    PLANS: PLANS,
    PLAN_ORDER: PLAN_ORDER,
    ROI_DEFAULTS: ROI_DEFAULTS,
    priceFor: priceFor,
    planById: planById,
    formatCurrency: formatCurrency,
    formatCompact: formatCompact,
    calcRoi: calcRoi,
    translateSizes: translateSizes,
    fitCode: fitCode,
    buildPassport: buildPassport,
    composeAuditMailto: composeAuditMailto,
  };
});
