(function () {
  "use strict";

  const S = window.TshirtSizing;
  const B = window.TshirtBusiness;
  if (!S || !B) {
    console.error("Tshirt engine failed to load.");
    return;
  }

  const $ = function (selector, root) {
    return (root || document).querySelector(selector);
  };
  const $$ = function (selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  };

  const STORAGE_KEY = "tshirt:fit-profile:v1";
  const DEFAULT_STATE = { unit: "metric", chartId: "classic", fit: "regular" };

  const ui = {
    // Fit finder
    form: $("#fitForm"),
    unitBtns: $$(".unit-btn"),
    heightMetricField: $("#heightMetricField"),
    heightImperialField: $("#heightImperialField"),
    heightCm: $("#heightCm"),
    heightFt: $("#heightFt"),
    heightIn: $("#heightIn"),
    weight: $("#weight"),
    weightUnit: $("#weightUnit"),
    chartSelect: $("#chartSelect"),
    chartHint: $("#chartHint"),
    fitGrid: $("#fitGrid"),
    measureBox: $("#measureBox"),
    chestInput: $("#chestInput"),
    waistInput: $("#waistInput"),
    hipInput: $("#hipInput"),
    measureUnitLabels: $$(".measure-unit"),
    formError: $("#formError"),
    resetBtn: $("#resetBtn"),
    resultCard: $("#resultCard"),
    matchPct: $("#matchPct"),
    sizeValue: $("#sizeValue"),
    ghostSize: $("#ghostSize"),
    fitPill: $("#fitPill"),
    resHeadline: $("#resHeadline"),
    resSubline: $("#resSubline"),
    certaintyBadge: $("#certaintyBadge"),
    certaintyText: $("#certaintyText"),
    svgChest: $("#svgChest"),
    svgLength: $("#svgLength"),
    easeReadout: $("#easeReadout"),
    meterPin: $("#meterPin"),
    meterTarget: $("#meterTarget"),
    chestSource: $("#chestSource"),
    waistSource: $("#waistSource"),
    hipSource: $("#hipSource"),
    bodyChest: $("#bodyChest"),
    bodyWaist: $("#bodyWaist"),
    bodyHip: $("#bodyHip"),
    whyText: $("#whyText"),
    altText: $("#altText"),
    copyPassportBtn: $("#copyPassportBtn"),
    saveProfileBtn: $("#saveProfileBtn"),
    chartToggle: $("#chartToggle"),
    chartPanel: $("#chartPanel"),
    chartName: $("#chartName"),
    chartUnit: $("#chartUnit"),
    sizeTable: $("#sizeTable"),
    chartNote: $("#chartNote"),
    toast: $("#toast"),
    srStatus: $("#srStatus"),

    // Translator
    translatorGrid: $("#translatorGrid"),
    translatorSummary: $("#translatorSummary"),

    // ROI
    roiOrders: $("#roiOrders"),
    roiOrdersOut: $("#roiOrdersOut"),
    roiAov: $("#roiAov"),
    roiAovOut: $("#roiAovOut"),
    roiReturn: $("#roiReturn"),
    roiReturnOut: $("#roiReturnOut"),
    roiFitShare: $("#roiFitShare"),
    roiFitShareOut: $("#roiFitShareOut"),
    roiReduction: $("#roiReduction"),
    roiReductionOut: $("#roiReductionOut"),
    roiMargin: $("#roiMargin"),
    roiMarginOut: $("#roiMarginOut"),
    roiPlan: $("#roiPlan"),
    roiRevenue: $("#roiRevenue"),
    roiProfit: $("#roiProfit"),
    roiRoi: $("#roiRoi"),
    roiPlanLabel: $("#roiPlanLabel"),
    roiReturnsBefore: $("#roiReturnsBefore"),
    roiReturnsSaved: $("#roiReturnsSaved"),
    roiReturnAfter: $("#roiReturnAfter"),
    roiBarBefore: $("#roiBarBefore"),
    roiBarSaved: $("#roiBarSaved"),
    roiBarAfter: $("#roiBarAfter"),
    roiAnnual: $("#roiAnnual"),
    roiNet: $("#roiNet"),
    roiPayback: $("#roiPayback"),
    roiDrop: $("#roiDrop"),
    roiShareOrders: $("#roiShareOrders"),
    roiBreakeven: $("#roiBreakeven"),
    roiCostPer: $("#roiCostPer"),

    // Pricing
    pricingGrid: $("#pricingGrid"),
    billingBtns: $$(".billing-btn"),

    // Audit form
    auditForm: $("#auditForm"),
    auditName: $("#auditName"),
    auditEmail: $("#auditEmail"),
    auditStore: $("#auditStore"),
    auditOrders: $("#auditOrders"),
    auditPlan: $("#auditPlan"),
    auditMessage: $("#auditMessage"),
    auditWebsite: $("#auditWebsite"),
    auditSubmitBtn: $("#auditForm button[type='submit']"),
    auditError: $("#auditError"),
    auditStatus: $("#auditStatus"),
    auditEmailLink: $("#auditEmailLink"),

    year: $("#year"),
  };

  let billing = "monthly";
  let selectedPlan = "growth";
  let paymentsReady = false;
  let lastSize = null;
  let lastResult = null;
  let lastInput = null;
  let toastTimer = null;

  /* ============================================================
     Formatting helpers
     ============================================================ */
  const cmToIn = (cm) => cm / 2.54;
  const inToCm = (inches) => inches * 2.54;
  const kgToLb = (kg) => kg * 2.2046226218;
  const lbToKg = (lb) => lb / 2.2046226218;

  function trimNum(n, decimals) {
    const d = decimals === undefined ? 1 : decimals;
    const v = Math.round(n * Math.pow(10, d)) / Math.pow(10, d);
    return String(v);
  }

  function formatLenNumber(cm, unit) {
    if (unit === "imperial") {
      const v = Math.round(cmToIn(cm) * 10) / 10;
      return Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(1);
    }
    const v = Math.round(cm * 10) / 10;
    return Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(1);
  }

  function formatLen(cm, unit) {
    return formatLenNumber(cm, unit) + (unit === "imperial" ? " in" : " cm");
  }

  function formatEase(ease, unit) {
    const sign = ease >= 0 ? "+" : "";
    if (unit === "imperial") return sign + cmToIn(ease).toFixed(1) + " in";
    const r = Math.round(ease * 10) / 10;
    return sign + (Number.isInteger(r) ? r : r.toFixed(1)) + " cm";
  }

  function formatHeightDisplay(heightCm, unit) {
    if (unit === "imperial") {
      const total = cmToIn(heightCm);
      let ft = Math.floor(total / 12);
      let inch = Math.round(total - ft * 12);
      if (inch === 12) {
        ft += 1;
        inch = 0;
      }
      return ft + "'" + inch + '"';
    }
    return Math.round(heightCm) + " cm";
  }

  function formatWeightDisplay(weightKg, unit) {
    if (unit === "imperial") return trimNum(kgToLb(weightKg), 0) + " lb";
    return trimNum(weightKg, 1) + " kg";
  }

  function formatInt(n) {
    return Math.round(n).toLocaleString("en-IN");
  }

  function activeUnit() {
    const active = ui.unitBtns.filter((b) => b.classList.contains("is-active"))[0];
    return active ? active.dataset.unit : "metric";
  }

  /* ============================================================
     Toast
     ============================================================ */
  function showToast(message) {
    ui.toast.textContent = message;
    ui.toast.classList.add("is-visible");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      ui.toast.classList.remove("is-visible");
    }, 3000);
  }

  /* ============================================================
     Dynamic controls
     ============================================================ */
  function buildChartSelect() {
    ui.chartSelect.innerHTML = "";
    Object.keys(S.CHARTS).forEach((id) => {
      const chart = S.CHARTS[id];
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = chart.name + " — " + chart.tag;
      ui.chartSelect.appendChild(opt);
    });
    ui.chartSelect.value = DEFAULT_STATE.chartId;
  }

  function buildFitOptions() {
    ui.fitGrid.innerHTML = "";
    Object.keys(S.FITS).forEach((key) => {
      const fit = S.FITS[key];
      const label = document.createElement("label");
      label.className = "fit-option";
      label.innerHTML =
        '<input type="radio" name="fit" value="' + fit.id + '"' + (fit.id === DEFAULT_STATE.fit ? " checked" : "") + " />" +
        '<span class="fit-content">' +
        '<span class="fit-top"><strong>' + fit.label + '</strong><span class="fit-ease">+' + fit.ease + " cm</span></span>" +
        '<span class="fit-hint">' + fit.hint + "</span>" +
        "</span>";
      ui.fitGrid.appendChild(label);
    });
  }

  function buildHeightSelects() {
    ui.heightFt.innerHTML = "";
    ui.heightIn.innerHTML = "";
    for (let ft = 4; ft <= 7; ft++) {
      const opt = document.createElement("option");
      opt.value = String(ft);
      opt.textContent = ft + " ft";
      ui.heightFt.appendChild(opt);
    }
    for (let inch = 0; inch <= 11; inch++) {
      const opt = document.createElement("option");
      opt.value = String(inch);
      opt.textContent = inch + " in";
      ui.heightIn.appendChild(opt);
    }
    ui.heightFt.value = "5";
    ui.heightIn.value = "9";
  }

  function buildPlanControls() {
    ui.roiPlan.innerHTML = "";
    ui.auditPlan.innerHTML = "";
    const unsure = document.createElement("option");
    unsure.value = "";
    unsure.textContent = "Not sure yet — help me choose";
    ui.auditPlan.appendChild(unsure);
    B.PLAN_ORDER.forEach((id) => {
      const plan = B.PLANS[id];
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = plan.name + " — " + B.formatCurrency(B.priceFor(id, billing)) + "/mo";
      ui.roiPlan.appendChild(opt);

      const opt2 = document.createElement("option");
      opt2.value = id;
      opt2.textContent = plan.name + " — " + B.formatCurrency(B.priceFor(id, billing)) + "/mo";
      ui.auditPlan.appendChild(opt2);
    });
    ui.roiPlan.value = selectedPlan;
    ui.auditPlan.value = selectedPlan;
  }

  /* ============================================================
     Units
     ============================================================ */
  function updateUnitUI(unit) {
    const imperial = unit === "imperial";
    ui.unitBtns.forEach((btn) => {
      const active = btn.dataset.unit === unit;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    ui.heightMetricField.classList.toggle("is-hidden", imperial);
    ui.heightImperialField.classList.toggle("is-hidden", !imperial);
    ui.weightUnit.textContent = imperial ? "lb" : "kg";
    ui.weight.min = imperial ? "77" : "35";
    ui.weight.max = imperial ? "551" : "250";
    ui.weight.step = "0.5";
    ui.measureUnitLabels.forEach((el) => {
      el.textContent = imperial ? "in" : "cm";
    });
    ui.chestInput.placeholder = imperial ? "e.g. 38.5" : "e.g. 98";
    ui.waistInput.placeholder = "optional";
    ui.hipInput.placeholder = "optional";
    ui.chestInput.min = imperial ? "23.5" : "60";
    ui.chestInput.max = imperial ? "63" : "160";
    ui.waistInput.min = imperial ? "19.5" : "50";
    ui.waistInput.max = imperial ? "63" : "160";
    ui.hipInput.min = imperial ? "27.5" : "70";
    ui.hipInput.max = imperial ? "67" : "170";
  }

  function convertMeasurementInputs(input, toImperial) {
    const raw = input.value.trim();
    if (raw === "") return;
    const val = parseFloat(raw);
    if (!Number.isFinite(val)) return;
    input.value = toImperial ? trimNum(cmToIn(val), 1) : trimNum(inToCm(val), 1);
  }

  function convertInputValues(toImperial) {
    if (toImperial) {
      const cm = parseFloat(ui.heightCm.value);
      if (Number.isFinite(cm)) {
        const totalIn = cmToIn(cm);
        let ft = Math.floor(totalIn / 12);
        let inch = Math.round(totalIn - ft * 12);
        if (inch === 12) {
          ft += 1;
          inch = 0;
        }
        ft = Math.max(4, Math.min(7, ft));
        ui.heightFt.value = String(ft);
        ui.heightIn.value = String(Math.max(0, Math.min(11, inch)));
      }
      const kg = parseFloat(ui.weight.value);
      if (Number.isFinite(kg)) ui.weight.value = trimNum(kgToLb(kg), 1);
      convertMeasurementInputs(ui.chestInput, true);
      convertMeasurementInputs(ui.waistInput, true);
      convertMeasurementInputs(ui.hipInput, true);
    } else {
      const ft = parseFloat(ui.heightFt.value);
      const inch = parseFloat(ui.heightIn.value);
      if (Number.isFinite(ft) && Number.isFinite(inch)) {
        ui.heightCm.value = String(Math.round(inToCm(ft * 12 + inch)));
      }
      const lb = parseFloat(ui.weight.value);
      if (Number.isFinite(lb)) ui.weight.value = trimNum(lbToKg(lb), 1);
      convertMeasurementInputs(ui.chestInput, false);
      convertMeasurementInputs(ui.waistInput, false);
      convertMeasurementInputs(ui.hipInput, false);
    }
  }

  /* ============================================================
     Reading + validation
     ============================================================ */
  function inputError(message, field) {
    const err = new Error(message);
    err.field = field;
    return err;
  }

  function readInputs() {
    const unit = activeUnit();
    let heightCm;
    if (unit === "imperial") {
      const ft = parseFloat(ui.heightFt.value);
      const inch = parseFloat(ui.heightIn.value);
      heightCm = inToCm(ft * 12 + inch);
      if (!Number.isFinite(heightCm) || heightCm < 130 || heightCm > 220) {
        throw inputError("Enter a height between 4 ft 3 in and 7 ft 2 in.", "height");
      }
    } else {
      heightCm = parseFloat(ui.heightCm.value);
      if (!Number.isFinite(heightCm) || heightCm < 130 || heightCm > 220) {
        throw inputError("Enter a height between 130 and 220 cm.", "height");
      }
    }

    const rawWeight = parseFloat(ui.weight.value);
    let weightKg;
    if (unit === "imperial") {
      weightKg = lbToKg(rawWeight);
      if (!Number.isFinite(rawWeight) || rawWeight < 77 || rawWeight > 551) {
        throw inputError("Enter a weight between 77 and 551 lb.", "weight");
      }
    } else {
      weightKg = rawWeight;
      if (!Number.isFinite(weightKg) || weightKg < 35 || weightKg > 250) {
        throw inputError("Enter a weight between 35 and 250 kg.", "weight");
      }
    }

    function readMeasure(input, label, minCm, maxCm) {
      const raw = input.value.trim();
      if (raw === "") return null;
      const value = parseFloat(raw);
      if (!Number.isFinite(value)) {
        throw inputError(label + " should be a number.", label.toLowerCase());
      }
      const cm = unit === "imperial" ? inToCm(value) : value;
      if (cm < minCm || cm > maxCm) {
        const msg = unit === "imperial"
          ? label + " should be between " + trimNum(cmToIn(minCm), 1) + " and " + trimNum(cmToIn(maxCm), 1) + " in."
          : label + " should be between " + minCm + " and " + maxCm + " cm.";
        throw inputError(msg, label.toLowerCase());
      }
      return Math.round(cm * 10) / 10;
    }

    const fitInput = $('input[name="fit"]:checked', ui.fitGrid);
    return {
      chartId: ui.chartSelect.value,
      heightCm: heightCm,
      weightKg: weightKg,
      fit: fitInput ? fitInput.value : "regular",
      chestCm: readMeasure(ui.chestInput, "Chest", 60, 160),
      waistCm: readMeasure(ui.waistInput, "Waist", 50, 160),
      hipCm: readMeasure(ui.hipInput, "Hip", 70, 170),
    };
  }

  function clearErrors() {
    ui.formError.hidden = true;
    ui.formError.textContent = "";
    $$(".has-error", ui.form).forEach((el) => el.classList.remove("has-error"));
  }

  function showError(error) {
    ui.formError.textContent = error.message || "Please check your inputs and try again.";
    ui.formError.hidden = false;
    $$(".has-error", ui.form).forEach((el) => el.classList.remove("has-error"));
    const field = error.field;
    if (!field) return;
    if (field === "height") {
      if (activeUnit() === "imperial") {
        ui.heightFt.classList.add("has-error");
        ui.heightIn.classList.add("has-error");
      } else {
        ui.heightCm.classList.add("has-error");
      }
    } else if (field === "weight") {
      ui.weight.classList.add("has-error");
    } else if (field === "chest") {
      ui.chestInput.classList.add("has-error");
    } else if (field === "waist") {
      ui.waistInput.classList.add("has-error");
    } else if (field === "hip") {
      ui.hipInput.classList.add("has-error");
    }
  }

  /* ============================================================
     Fit Finder render
     ============================================================ */
  function popSize() {
    ui.sizeValue.classList.remove("size-pop");
    void ui.sizeValue.offsetWidth;
    ui.sizeValue.classList.add("size-pop");
  }

  function render(opts) {
    opts = opts || {};
    clearErrors();

    let input;
    let result;
    try {
      input = readInputs();
      result = S.findSize(input);
    } catch (error) {
      showError(error);
      return null;
    }

    const unit = activeUnit();
    const chart = result.chart;
    const row = result.garment;
    const fitPref = result.fitPreference;

    ui.sizeValue.textContent = result.size;
    ui.ghostSize.textContent = result.size;
    ui.fitPill.textContent = result.fit.label;
    ui.fitPill.dataset.tone = result.fit.key;
    ui.matchPct.textContent = String(result.confidence);
    ui.resHeadline.textContent = chart.name + " · size " + result.size;
    ui.resSubline.textContent =
      "Closest match for your " + fitPref.label.toLowerCase() + " fit preference in this chart.";
    ui.certaintyBadge.dataset.level = result.certainty.level;
    ui.certaintyText.textContent = result.certainty.label;
    ui.svgChest.textContent = "CHEST " + formatLen(row.chest, unit);
    ui.svgLength.textContent = "LENGTH " + formatLen(row.length, unit);

    const minEase = -2;
    const maxEase = 22;
    const pos = Math.max(0, Math.min(100, ((result.ease - minEase) / (maxEase - minEase)) * 100));
    const targetPos = Math.max(0, Math.min(100, ((fitPref.ease - minEase) / (maxEase - minEase)) * 100));
    ui.meterPin.style.left = pos + "%";
    ui.meterTarget.style.left = targetPos + "%";
    ui.meterTarget.title = "Preferred " + fitPref.label + " fit (" + formatEase(fitPref.ease, unit) + ")";
    ui.easeReadout.textContent = formatEase(result.ease, unit) + " ease";

    ui.bodyChest.textContent = formatLen(result.body.chest, unit);
    ui.bodyWaist.textContent = formatLen(result.body.waist, unit);
    ui.bodyHip.textContent = formatLen(result.body.hip, unit);

    [
      { el: ui.chestSource, key: "chest" },
      { el: ui.waistSource, key: "waist" },
      { el: ui.hipSource, key: "hip" },
    ].forEach((item) => {
      const measured = result.source[item.key] === "measured";
      item.el.textContent = measured ? "measured" : "est.";
      item.el.classList.toggle("is-measured", measured);
    });

    const chestPhrase = result.usingExactChest
      ? "Your chest measures " + formatLen(result.body.chest, unit) + "."
      : "Your estimated chest is " + formatLen(result.body.chest, unit) + ".";
    ui.whyText.textContent =
      chestPhrase +
      " For a " + fitPref.label + " fit you want roughly " + formatLen(result.targetChest, unit) + " of garment chest. " +
      chart.name + " size " + result.size + " gives you " + formatLen(row.chest, unit) + " chest and " +
      formatLen(row.length, unit) + " length — the closest balance.";

    const altParts = [];
    if (result.edgeNote) altParts.push(result.edgeNote);
    if (result.alternative) {
      altParts.push(
        "Between sizes? " + result.alternative.row.size + " gives a " +
        (result.alternative.kind === "up" ? "roomier" : "closer") + " fit (" +
        formatEase(result.alternative.ease, unit) + " ease)."
      );
    } else if (result.sizeUp) {
      altParts.push(
        "Want extra room or plan to layer? Size up to " + result.sizeUp.row.size +
        " (" + formatEase(result.sizeUp.ease, unit) + " ease)."
      );
    } else if (result.sizeDown) {
      altParts.push(
        "Prefer a closer fit? Size down to " + result.sizeDown.row.size +
        " (" + formatEase(result.sizeDown.ease, unit) + " ease)."
      );
    }
    altParts.push(result.lengthNote);
    ui.altText.textContent = altParts.join(" ");

    ui.chartName.textContent = chart.name;
    if (ui.chartUnit) ui.chartUnit.textContent = "full garment measurements · " + (unit === "imperial" ? "in" : "cm");
    const tbody = $("tbody", ui.sizeTable);
    tbody.innerHTML = "";
    chart.sizes.forEach((sizeRow) => {
      const tr = document.createElement("tr");
      if (sizeRow.size === result.size) tr.className = "is-recommended";
      tr.innerHTML =
        "<td>" + sizeRow.size + "</td>" +
        "<td>" + formatLenNumber(sizeRow.chest, unit) + "</td>" +
        "<td>" + formatLenNumber(sizeRow.length, unit) + "</td>" +
        "<td>" + formatLenNumber(sizeRow.shoulder, unit) + "</td>" +
        "<td>" + formatLenNumber(sizeRow.sleeve, unit) + "</td>";
      tbody.appendChild(tr);
    });
    ui.chartNote.textContent = chart.note + " Chest is the full garment circumference (flat width × 2).";
    ui.chartHint.textContent = chart.note;

    ui.srStatus.textContent =
      "Recommended size " + result.size + ", " + result.fit.label + ", " +
      result.confidence + " percent match, in " + chart.name + ". " + result.certainty.label + ".";

    // Translator + saved state
    lastResult = result;
    lastInput = input;
    renderTranslator(input, result);

    if (lastSize !== null && lastSize !== result.size) popSize();
    lastSize = result.size;

    if (opts.animate) {
      ui.resultCard.classList.remove("is-updated");
      void ui.resultCard.offsetWidth;
      ui.resultCard.classList.add("is-updated");
      window.setTimeout(() => ui.resultCard.classList.remove("is-updated"), 800);
    }

    return result;
  }

  /* ============================================================
     Size Translator
     ============================================================ */
  function renderTranslator(input, result) {
    const unit = activeUnit();
    const fitPref = result.fitPreference;
    ui.translatorSummary.textContent =
      formatHeightDisplay(input.heightCm, unit) + " · " +
      formatWeightDisplay(input.weightKg, unit) + " · " + fitPref.label + " fit" +
      (input.chestCm ? " · chest " + formatLen(input.chestCm, unit) : "");

    const items = B.translateSizes({
      heightCm: input.heightCm,
      weightKg: input.weightKg,
      fit: input.fit,
      chestCm: input.chestCm,
      waistCm: input.waistCm,
      hipCm: input.hipCm,
    });

    const minEase = -2;
    const maxEase = 22;
    ui.translatorGrid.innerHTML = items.map((item, index) => {
      const current = item.chartId === result.chartId;
      const easePos = Math.max(0, Math.min(100, ((item.ease - minEase) / (maxEase - minEase)) * 100));
      const targetPos = Math.max(0, Math.min(100, ((fitPref.ease - minEase) / (maxEase - minEase)) * 100));
      return (
        '<article class="translate-card' + (current ? " is-current" : "") + '" data-chart="' + item.chartId + '">' +
          '<div class="translate-head">' +
            '<span class="translate-index">0' + (index + 1) + "</span>" +
            '<span class="translate-fit fit-tone-' + item.fitKey + '">' + item.fitLabel + "</span>" +
          "</div>" +
          '<div class="translate-main">' +
            '<span class="translate-size">' + item.size + "</span>" +
            "<div><h3>" + item.name + "</h3><p>" + item.tag + "</p></div>" +
          "</div>" +
          '<div class="translate-meta">' +
            "<span>Chest <b>" + formatLen(item.chest, unit) + "</b></span>" +
            "<span>Length <b>" + formatLen(item.length, unit) + "</b></span>" +
            "<span>Ease <b>" + formatEase(item.ease, unit) + "</b></span>" +
          "</div>" +
          '<div class="mini-track" title="Ease position"><em style="left:' + targetPos + '%"></em><i style="left:' + easePos + '%"></i></div>' +
          '<div class="translate-foot">' +
            "<span>" + item.certainty.label + " · " + item.confidence + "%</span>" +
            '<button type="button" class="translate-btn" data-use-chart="' + item.chartId + '">' +
              (current ? "Viewing in Fit Finder" : "Open in Fit Finder →") +
            "</button>" +
          "</div>" +
        "</article>"
      );
    }).join("");
  }

  /* ============================================================
     Pricing
     ============================================================ */
  function renderPricing() {
    ui.pricingGrid.innerHTML = B.PLAN_ORDER.map((id) => {
      const plan = B.PLANS[id];
      const price = B.priceFor(id, billing);
      const featured = id === "growth";
      const selected = id === selectedPlan;
      const billed = billing === "annual"
        ? "billed " + B.formatCurrency(plan.annualMonthly * 12) + " / year"
        : "billed monthly";
      const charge = billing === "annual" ? price * 12 : price;
      const payLabel = "Pay " + B.formatCurrency(charge) + (billing === "annual" ? "/yr" : "/mo") + " →";
      return (
        '<article class="plan-card' + (featured ? " is-featured" : "") + (selected ? " is-selected" : "") + '" data-plan="' + id + '">' +
          '<div class="plan-top">' +
            '<span class="plan-badge">' + plan.badge + "</span>" +
            (featured ? '<span class="plan-star">★ Most picked</span>' : "") +
          "</div>" +
          "<h3>" + plan.name + "</h3>" +
          '<p class="plan-blurb">' + plan.blurb + "</p>" +
          '<div class="plan-price"><span class="plan-cur">₹</span><span class="plan-amount">' + formatInt(price) + "</span><small>/mo</small></div>" +
          '<p class="plan-billing">' + billed + (billing === "annual" ? " · save 20%" : "") + "</p>" +
          '<ul class="plan-features">' +
            plan.features.map((f) => "<li><span>✓</span>" + f + "</li>").join("") +
          "</ul>" +
          '<div class="plan-actions">' +
            '<button type="button" class="btn plan-cta ' + (featured ? "btn-lime" : "btn-dark") + '" data-plan-cta="' + id + '">' + plan.cta + "</button>" +
            '<div class="plan-links">' +
              '<button type="button" class="plan-roi" data-plan-roi="' + id + '">Estimate ROI <span aria-hidden="true">→</span></button>' +
              (paymentsReady ? '<button type="button" class="plan-pay" data-plan-pay="' + id + '">' + payLabel + "</button>" : "") +
            "</div>" +
          "</div>" +
        "</article>"
      );
    }).join("");
    // Keep audit plan / roi plan values in sync
    if (ui.auditPlan.value !== selectedPlan) ui.auditPlan.value = selectedPlan;
    if (ui.roiPlan.value !== selectedPlan) ui.roiPlan.value = selectedPlan;
  }

  function selectPlan(id, opts) {
    if (!B.PLANS[id]) return;
    selectedPlan = id;
    renderPricing();
    updateRoi();
    if (opts && opts.audit) {
      const audit = $("#fit-audit");
      if (audit) audit.scrollIntoView({ behavior: "smooth", block: "start" });
      showToast(B.PLANS[id].name + " selected — tell us a little about your store.");
    } else if (opts && opts.roi) {
      const brands = $("#for-brands");
      if (brands) brands.scrollIntoView({ behavior: "smooth", block: "start" });
      showToast(B.PLANS[id].name + " plugged into the ROI calculator.");
    }
  }

  /* ============================================================
     ROI calculator
     ============================================================ */
  function updateRoi() {
    const vals = {
      monthlyOrders: parseFloat(ui.roiOrders.value),
      aov: parseFloat(ui.roiAov.value),
      returnRatePct: parseFloat(ui.roiReturn.value),
      fitSharePct: parseFloat(ui.roiFitShare.value),
      reductionPct: parseFloat(ui.roiReduction.value),
      grossMarginPct: parseFloat(ui.roiMargin.value),
    };

    ui.roiOrdersOut.textContent = formatInt(vals.monthlyOrders);
    ui.roiAovOut.textContent = B.formatCurrency(vals.aov);
    ui.roiReturnOut.textContent = trimNum(vals.returnRatePct, 0) + "%";
    ui.roiFitShareOut.textContent = trimNum(vals.fitSharePct, 0) + "%";
    ui.roiReductionOut.textContent = trimNum(vals.reductionPct, 0) + "%";
    ui.roiMarginOut.textContent = trimNum(vals.grossMarginPct, 0) + "%";

    const roi = B.calcRoi(Object.assign({}, vals, { planId: selectedPlan, billing: billing }));

    ui.roiRevenue.textContent = B.formatCurrency(roi.monthlyRevenueRetained);
    ui.roiProfit.textContent = B.formatCurrency(roi.monthlyGrossProfit);
    ui.roiRoi.textContent = roi.roiMultiple.toFixed(1) + "×";
    ui.roiPlanLabel.textContent = roi.planName + " · " + B.formatCurrency(roi.planFeeMonthly) + "/mo";
    ui.roiReturnsBefore.textContent = formatInt(roi.fitReturnsPerMonth) + " orders/mo";
    ui.roiReturnsSaved.textContent = formatInt(roi.ordersSavedPerMonth) + " orders/mo";
    ui.roiReturnAfter.textContent = roi.newReturnRatePct.toFixed(1) + "%";

    ui.roiBarBefore.style.width = "100%";
    ui.roiBarSaved.style.width = Math.max(0, Math.min(100, roi.reductionPct)) + "%";
    ui.roiBarAfter.style.width = Math.max(0, Math.min(100, (roi.newReturnRatePct / Math.max(0.01, roi.returnRatePct)) * 100)) + "%";

    ui.roiAnnual.textContent = "₹" + B.formatCompact(roi.annualRevenueRetained);
    ui.roiNet.textContent =
      (roi.monthlyNetBenefit < 0 ? "−" : "") + B.formatCurrency(Math.abs(roi.monthlyNetBenefit));
    ui.roiPayback.textContent =
      roi.paybackDays === null ? "—" : roi.paybackDays < 1 ? "< 1 day" : Math.ceil(roi.paybackDays) + " days";
    ui.roiDrop.textContent = roi.returnRateDropPoints.toFixed(1) + " pts";
    ui.roiShareOrders.textContent = roi.fitReturnShareOfOrdersPct.toFixed(1) + "%";
    ui.roiBreakeven.textContent =
      roi.breakevenOrdersSaved === null ? "—" : Math.ceil(roi.breakevenOrdersSaved) + " orders/mo";
    ui.roiCostPer.textContent =
      roi.costPerSavedOrder === null ? "—" : B.formatCurrency(roi.costPerSavedOrder);
  }

  function readRoiInputs() {
    updateRoi();
  }

  /* ============================================================
     Saved profile / Fit passport
     ============================================================ */
  function writeClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    try {
      fallbackCopy(text);
      return Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }

  function saveCurrentProfile() {
    if (!lastInput || !lastResult) return;
    const profile = {
      v: 1,
      unit: activeUnit(),
      chartId: lastInput.chartId,
      fit: lastInput.fit,
      heightCm: lastInput.heightCm,
      weightKg: lastInput.weightKg,
      chestCm: lastInput.chestCm,
      waistCm: lastInput.waistCm,
      hipCm: lastInput.hipCm,
      savedAt: Date.now(),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      showToast("Fit profile saved on this device.");
      const original = ui.saveProfileBtn.innerHTML;
      ui.saveProfileBtn.innerHTML = "✓ Saved on this device";
      window.setTimeout(() => { ui.saveProfileBtn.innerHTML = original; }, 2200);
    } catch (e) {
      showToast("Couldn’t save — this browser blocked local storage.");
    }
  }

  function loadSavedProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const p = JSON.parse(raw);
      if (!p || p.v !== 1 || !Number.isFinite(Number(p.heightCm)) || !Number.isFinite(Number(p.weightKg))) return null;
      return p;
    } catch (e) {
      return null;
    }
  }

  function clearSavedProfile() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      /* ignore */
    }
  }

  function applyProfile(profile) {
    const unit = profile.unit === "imperial" ? "imperial" : "metric";
    updateUnitUI(unit);

    const heightCm = Number(profile.heightCm);
    const weightKg = Number(profile.weightKg);
    ui.heightCm.value = trimNum(heightCm, 1);
    const totalIn = cmToIn(heightCm);
    let ft = Math.floor(totalIn / 12);
    let inch = Math.round(totalIn - ft * 12);
    if (inch === 12) {
      ft += 1;
      inch = 0;
    }
    ui.heightFt.value = String(Math.max(4, Math.min(7, ft)));
    ui.heightIn.value = String(Math.max(0, Math.min(11, inch)));
    ui.weight.value = unit === "imperial" ? trimNum(kgToLb(weightKg), 1) : trimNum(weightKg, 1);

    function setMeasure(input, cm) {
      if (cm === null || cm === undefined || cm === "") {
        input.value = "";
        return;
      }
      const v = Number(cm);
      input.value = unit === "imperial" ? trimNum(cmToIn(v), 1) : trimNum(v, 1);
    }
    setMeasure(ui.chestInput, profile.chestCm);
    setMeasure(ui.waistInput, profile.waistCm);
    setMeasure(ui.hipInput, profile.hipCm);

    if (profile.chartId && S.CHARTS[profile.chartId]) ui.chartSelect.value = profile.chartId;
    const fitRadio = $('input[name="fit"][value="' + (profile.fit || "regular") + '"]', ui.fitGrid);
    if (fitRadio) fitRadio.checked = true;

    ui.measureBox.open = !!(profile.chestCm || profile.waistCm || profile.hipCm);
  }

  async function copyPassport() {
    if (!lastResult || !lastInput) return;
    const text = B.buildPassport(lastResult, lastInput);
    try {
      await writeClipboard(text);
      showToast("Fit passport copied — paste it in notes or a DM.");
      const original = ui.copyPassportBtn.innerHTML;
      ui.copyPassportBtn.innerHTML = "✓ Copied fit passport";
      window.setTimeout(() => { ui.copyPassportBtn.innerHTML = original; }, 2000);
    } catch (e) {
      showToast("Couldn’t copy automatically — select and copy from your notes.");
    }
  }

  /* ============================================================
     Audit form
     ============================================================ */
  function clearAuditErrors() {
    ui.auditError.hidden = true;
    ui.auditError.textContent = "";
    $$(".has-error", ui.auditForm).forEach((el) => el.classList.remove("has-error"));
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? "" : value).replace(/[&<>"']/g, (ch) => {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function auditFieldFor(field) {
    const map = {
      name: ui.auditName,
      email: ui.auditEmail,
      store: ui.auditStore,
      orders: ui.auditOrders,
      plan: ui.auditPlan,
      message: ui.auditMessage,
    };
    return map[field] || null;
  }

  function fallbackAuditMailto(payload, reason) {
    const mailto = B.composeAuditMailto(payload);
    ui.auditError.hidden = true;
    ui.auditStatus.className = "audit-status is-fallback";
    ui.auditStatus.innerHTML =
      "<strong>Email draft ready.</strong> " + escapeHtml(reason || "Online delivery is unavailable right now.") +
      ' We opened your email app with a pre-filled request — if nothing opened, ' +
      '<a href="' + mailto.replace(/"/g, "&quot;") + '">open the draft here</a> or email ' +
      '<a href="mailto:' + B.CONFIG.contactEmail + '">' + B.CONFIG.contactEmail + "</a> directly.";
    ui.auditStatus.hidden = false;
    showToast("Opening your email draft instead.");
    window.setTimeout(() => {
      window.location.href = mailto;
    }, 60);
  }

  async function handleAuditSubmit(event) {
    event.preventDefault();
    clearAuditErrors();

    const payload = {
      name: ui.auditName.value.trim(),
      email: ui.auditEmail.value.trim(),
      store: ui.auditStore.value.trim(),
      orders: ui.auditOrders.value,
      plan: ui.auditPlan.value,
      message: ui.auditMessage.value.trim(),
      website: ui.auditWebsite ? ui.auditWebsite.value : "", // honeypot
    };

    if (!payload.name) {
      ui.auditError.textContent = "Please tell us your name.";
      ui.auditError.hidden = false;
      ui.auditName.classList.add("has-error");
      ui.auditName.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
      ui.auditError.textContent = "Enter a valid work email so we can reply.";
      ui.auditError.hidden = false;
      ui.auditEmail.classList.add("has-error");
      ui.auditEmail.focus();
      return;
    }

    const btn = ui.auditSubmitBtn;
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    btn.innerHTML = '<span>Sending your request…</span><span aria-hidden="true">…</span>';
    ui.auditStatus.hidden = true;

    try {
      const response = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: payload.name,
          email: payload.email,
          store: payload.store,
          orders: payload.orders,
          plan: payload.plan,
          message: payload.message,
          website: payload.website,
        }),
      });

      let json = null;
      try {
        json = await response.json();
      } catch (e) {
        json = null;
      }

      if (response.ok && json && json.ok) {
        const reference = json.reference || "FIT-XXXXXX";
        ui.auditStatus.className = "audit-status is-success";
        ui.auditStatus.innerHTML =
          "<strong>Request received — reference " + escapeHtml(reference) + ".</strong> " +
          "Thanks " + escapeHtml(payload.name) + ". We’ll reply to <strong>" + escapeHtml(payload.email) +
          "</strong> within 1 business day. You can also email " +
          '<a href="mailto:' + B.CONFIG.contactEmail + '">' + B.CONFIG.contactEmail + "</a> anytime.";
        ui.auditStatus.hidden = false;
        showToast("Fit audit request received — ref " + reference + ".");
        ui.auditMessage.value = "";
        return;
      }

      if (response.status === 400 && json && json.fields) {
        const firstKey = Object.keys(json.fields)[0];
        ui.auditError.textContent = json.fields[firstKey] || "Please check the form and try again.";
        ui.auditError.hidden = false;
        Object.keys(json.fields).forEach((field) => {
          const el = auditFieldFor(field);
          if (el) el.classList.add("has-error");
        });
        const firstEl = auditFieldFor(firstKey);
        if (firstEl && firstEl.focus) firstEl.focus();
        return;
      }

      // 503 (not configured), 502 (email provider issue), 5xx etc → mailto fallback.
      fallbackAuditMailto(payload, (json && json.message) || "Online delivery is unavailable right now.");
    } catch (error) {
      fallbackAuditMailto(payload, "Online delivery is unavailable right now.");
    } finally {
      btn.disabled = false;
      btn.removeAttribute("aria-busy");
      btn.innerHTML = original;
    }
  }

  /* ============================================================
     Backend health + Razorpay payment link
     ============================================================ */
  async function loadBackendHealth() {
    try {
      const response = await fetch("/api/health", { cache: "no-store", headers: { Accept: "application/json" } });
      if (!response.ok) return;
      const json = await response.json();
      if (json && json.payments && json.payments.configured) {
        paymentsReady = true;
        renderPricing();
      }
    } catch (e) {
      /* static-only mode: no backend available */
    }
  }

  async function startPayment(planId, btn) {
    if (!B.PLANS[planId]) return;
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = "Opening secure checkout…";
    try {
      const response = await fetch("/api/payment-link", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ planId: planId, billing: billing }),
      });
      let json = null;
      try {
        json = await response.json();
      } catch (e) {
        json = null;
      }
      if (response.ok && json && typeof json.shortUrl === "string" && /^https:\/\//.test(json.shortUrl)) {
        window.location.href = json.shortUrl;
        return;
      }
    } catch (e) {
      /* fall through to audit handoff */
    }
    btn.disabled = false;
    btn.innerHTML = original;
    selectPlan(planId, { audit: true });
    showToast("Online payments are not active yet — let’s start with a free fit audit.");
  }

  /* ============================================================
     Scroll reveal
     ============================================================ */
  function setupReveal() {
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const targets = $$(".section-head, .translator-bar, .translator-grid, .value-grid, .roi-grid, .integration-grid, .rollout-inner, .pricing-grid, .faq-list, .audit-inner");
    if (reduce || !("IntersectionObserver" in window)) {
      targets.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
    targets.forEach((el) => {
      el.classList.add("reveal");
      observer.observe(el);
    });
  }

  /* ============================================================
     Bind events
     ============================================================ */
  function bindEvents() {
    // Unit toggle
    ui.unitBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.unit;
        if (next === activeUnit()) return;
        convertInputValues(next === "imperial");
        updateUnitUI(next);
        render({ animate: false });
        showToast(next === "imperial" ? "Switched to feet, inches & pounds." : "Switched to centimetres & kilograms.");
      });
    });

    // Fit finder live updates
    ["input", "change"].forEach((evt) => {
      ui.form.addEventListener(evt, (event) => {
        const target = event.target;
        if (!target || target.nodeType !== 1) return;
        if (target.closest(".unit-toggle")) return;
        // Text/number fields already update live on "input". A redundant "change"
        // on blur can re-render the translator grid mid-click and swallow the click.
        if (evt === "change" && ["heightCm", "weight", "chestInput", "waistInput", "hipInput"].includes(target.id)) {
          return;
        }
        if (target.name === "fit" || target.id === "chartSelect") {
          render({ animate: true });
        } else if (
          target.id === "heightCm" || target.id === "weight" ||
          target.id === "heightFt" || target.id === "heightIn" ||
          target.id === "chestInput" || target.id === "waistInput" || target.id === "hipInput"
        ) {
          render({ animate: false });
        }
      });
    });

    ui.form.addEventListener("submit", (event) => {
      event.preventDefault();
      const result = render({ animate: true });
      if (!result) {
        const field = $(".has-error", ui.form);
        if (field && field.focus) field.focus();
        return;
      }
      showToast("Your best fit: " + result.chart.name + " size " + result.size + " (" + result.fit.label + ").");
      if (window.matchMedia("(max-width: 1024px)").matches) {
        ui.resultCard.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });

    ui.resetBtn.addEventListener("click", () => {
      clearSavedProfile();
      lastSize = null;
      updateUnitUI("metric");
      ui.heightCm.value = "175";
      ui.weight.value = "70";
      ui.heightFt.value = "5";
      ui.heightIn.value = "9";
      ui.chestInput.value = "";
      ui.waistInput.value = "";
      ui.hipInput.value = "";
      ui.chartSelect.value = DEFAULT_STATE.chartId;
      const regular = $('input[name="fit"][value="regular"]', ui.fitGrid);
      if (regular) regular.checked = true;
      ui.measureBox.open = false;
      ui.chartPanel.classList.remove("is-collapsed");
      ui.chartToggle.setAttribute("aria-expanded", "true");
      clearErrors();
      render({ animate: true });
      showToast("Reset to defaults — saved fit profile cleared.");
    });

    // Passport actions
    ui.copyPassportBtn.addEventListener("click", copyPassport);
    ui.saveProfileBtn.addEventListener("click", saveCurrentProfile);

    // Chart table collapse
    ui.chartToggle.addEventListener("click", () => {
      const expanded = ui.chartToggle.getAttribute("aria-expanded") === "true";
      ui.chartToggle.setAttribute("aria-expanded", expanded ? "false" : "true");
      ui.chartPanel.classList.toggle("is-collapsed", expanded);
    });

    // Translator: use a chart
    ui.translatorGrid.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-use-chart]");
      if (!btn) return;
      const id = btn.dataset.useChart;
      if (!S.CHARTS[id]) return;
      ui.chartSelect.value = id;
      const result = render({ animate: true });
      if (result) {
        showToast(S.CHARTS[id].name + " loaded in the Fit Finder.");
        $("#finder").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });

    // ROI sliders
    [
      ui.roiOrders, ui.roiAov, ui.roiReturn, ui.roiFitShare, ui.roiReduction, ui.roiMargin,
    ].forEach((input) => {
      if (!input) return;
      input.addEventListener("input", readRoiInputs);
      input.addEventListener("change", readRoiInputs);
    });
    ui.roiPlan.addEventListener("change", () => {
      selectPlan(ui.roiPlan.value, {});
    });

    // Pricing toggle
    ui.billingBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.billing;
        if (next === billing) return;
        billing = next;
        ui.billingBtns.forEach((b) => {
          const active = b.dataset.billing === billing;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-pressed", active ? "true" : "false");
        });
        renderPricing();
        // refresh plan prices in selects
        buildPlanControls();
        ui.roiPlan.value = selectedPlan;
        ui.auditPlan.value = selectedPlan;
        updateRoi();
        showToast(billing === "annual" ? "Annual billing on — about 20% saved." : "Monthly billing on.");
      });
    });

    // Plan buttons
    ui.pricingGrid.addEventListener("click", (event) => {
      const cta = event.target.closest("[data-plan-cta]");
      if (cta) {
        selectPlan(cta.dataset.planCta, { audit: true });
        return;
      }
      const pay = event.target.closest("[data-plan-pay]");
      if (pay) {
        startPayment(pay.dataset.planPay, pay);
        return;
      }
      const roi = event.target.closest("[data-plan-roi]");
      if (roi) {
        selectPlan(roi.dataset.planRoi, { roi: true });
      }
    });

    // Audit form
    ui.auditForm.addEventListener("submit", handleAuditSubmit);
    ["auditName", "auditEmail", "auditStore", "auditMessage"].forEach((id) => {
      const el = $("#" + id);
      if (!el) return;
      el.addEventListener("input", () => {
        clearAuditErrors();
      });
    });
  }

  /* ============================================================
     Initialization
     ============================================================ */
  function init() {
    if (ui.year) ui.year.textContent = String(new Date().getFullYear());
    if (ui.auditEmailLink) {
      ui.auditEmailLink.href = "mailto:" + B.CONFIG.contactEmail;
      ui.auditEmailLink.textContent = B.CONFIG.contactEmail;
    }
    buildChartSelect();
    buildFitOptions();
    buildHeightSelects();
    buildPlanControls();
    updateUnitUI("metric");
    bindEvents();

    const saved = loadSavedProfile();
    if (saved) {
      applyProfile(saved);
      render({ animate: false });
      window.setTimeout(() => showToast("Welcome back — your saved fit profile was restored."), 700);
    } else {
      render({ animate: false });
    }

    renderPricing();
    updateRoi();
    setupReveal();
    loadBackendHealth();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
