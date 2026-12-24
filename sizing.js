/* Tshirt — sizing engine (browser + Node compatible) */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.TshirtSizing = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /**
   * Demo garment charts.
   * chest = full garment circumference (cm), length = shoulder-neck to hem,
   * shoulder = seam to seam, sleeve = shoulder seam to cuff.
   * These are illustrative house profiles, not official measurements of any brand.
   */
  const CHARTS = {
    classic: {
      id: "classic",
      name: "Tshirt Classic",
      tag: "Everyday unisex · regular cut",
      note: "Straight body, regular sleeves. True-to-size starting point.",
      sizes: [
        { size: "XS", chest: 88, length: 64, shoulder: 41, sleeve: 19 },
        { size: "S", chest: 94, length: 66, shoulder: 43, sleeve: 20 },
        { size: "M", chest: 100, length: 68, shoulder: 45, sleeve: 20.5 },
        { size: "L", chest: 108, length: 70, shoulder: 47, sleeve: 21 },
        { size: "XL", chest: 116, length: 72, shoulder: 50, sleeve: 22 },
        { size: "XXL", chest: 124, length: 74, shoulder: 53, sleeve: 23 },
      ],
    },
    oversized: {
      id: "oversized",
      name: "Oversized Club",
      tag: "Drop shoulder · boxy & roomy",
      note: "Cut intentionally large. A smaller size than usual can still feel relaxed.",
      sizes: [
        { size: "XS", chest: 100, length: 66, shoulder: 50, sleeve: 21 },
        { size: "S", chest: 106, length: 68, shoulder: 52, sleeve: 22 },
        { size: "M", chest: 114, length: 70, shoulder: 55, sleeve: 23 },
        { size: "L", chest: 122, length: 72, shoulder: 58, sleeve: 24 },
        { size: "XL", chest: 130, length: 74, shoulder: 61, sleeve: 25 },
        { size: "XXL", chest: 140, length: 76, shoulder: 64, sleeve: 26 },
      ],
    },
    slim: {
      id: "slim",
      name: "Essential Slim",
      tag: "Tailored · close to the body",
      note: "Trim through the chest and waist. Size up if you want a classic fit.",
      sizes: [
        { size: "XS", chest: 82, length: 62, shoulder: 38, sleeve: 18 },
        { size: "S", chest: 88, length: 64, shoulder: 40, sleeve: 19 },
        { size: "M", chest: 94, length: 66, shoulder: 42, sleeve: 20 },
        { size: "L", chest: 102, length: 68, shoulder: 44, sleeve: 21 },
        { size: "XL", chest: 110, length: 70, shoulder: 47, sleeve: 22 },
        { size: "XXL", chest: 118, length: 72, shoulder: 50, sleeve: 23 },
      ],
    },
    boxy: {
      id: "boxy",
      name: "Street Boxy",
      tag: "Cropped · wide shoulders",
      note: "Short, wide body for a boxy streetwear silhouette.",
      sizes: [
        { size: "XS", chest: 96, length: 60, shoulder: 47, sleeve: 20 },
        { size: "S", chest: 102, length: 62, shoulder: 49, sleeve: 21 },
        { size: "M", chest: 108, length: 64, shoulder: 51, sleeve: 22 },
        { size: "L", chest: 116, length: 66, shoulder: 54, sleeve: 23 },
        { size: "XL", chest: 124, length: 68, shoulder: 57, sleeve: 24 },
        { size: "XXL", chest: 132, length: 70, shoulder: 60, sleeve: 25 },
      ],
    },
    heavyweight: {
      id: "heavyweight",
      name: "Heavyweight 240",
      tag: "Structured · boxy street fit",
      note: "Dense 240 GSM cotton that holds its shape. Boxy through the body with a wider shoulder.",
      sizes: [
        { size: "XS", chest: 100, length: 68, shoulder: 48, sleeve: 21 },
        { size: "S", chest: 106, length: 70, shoulder: 50, sleeve: 22 },
        { size: "M", chest: 112, length: 72, shoulder: 52, sleeve: 23 },
        { size: "L", chest: 120, length: 74, shoulder: 55, sleeve: 24 },
        { size: "XL", chest: 128, length: 76, shoulder: 58, sleeve: 25 },
        { size: "XXL", chest: 136, length: 78, shoulder: 61, sleeve: 26 },
      ],
    },
    performance: {
      id: "performance",
      name: "Move Performance",
      tag: "Quick-dry · athletic taper",
      note: "Stretch performance knit with a slightly tapered waist. Pick your usual size for a close fit or size up for training.",
      sizes: [
        { size: "XS", chest: 86, length: 64, shoulder: 39, sleeve: 18.5 },
        { size: "S", chest: 92, length: 66, shoulder: 41, sleeve: 19.5 },
        { size: "M", chest: 98, length: 68, shoulder: 43, sleeve: 20.5 },
        { size: "L", chest: 106, length: 70, shoulder: 45, sleeve: 21.5 },
        { size: "XL", chest: 114, length: 72, shoulder: 48, sleeve: 22.5 },
        { size: "XXL", chest: 122, length: 74, shoulder: 51, sleeve: 23.5 },
      ],
    },
  };

  /** Desired garment ease over body chest, in cm. */
  const FITS = {
    fitted: { id: "fitted", label: "Fitted", ease: 2, hint: "Close to the body" },
    regular: { id: "regular", label: "Regular", ease: 8, hint: "The classic fit" },
    relaxed: { id: "relaxed", label: "Relaxed", ease: 12, hint: "Easy, a little room" },
    oversized: { id: "oversized", label: "Oversized", ease: 18, hint: "Boxy & dropped" },
  };

  const LIMITS = {
    heightCm: [130, 220],
    weightKg: [35, 250],
    chestCm: [60, 160],
    waistCm: [50, 160],
    hipCm: [70, 170],
  };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function asNumber(value) {
    if (value === null || value === undefined || value === "") return NaN;
    return Number(value);
  }

  /**
   * Estimate body circumference from height + weight.
   * Intentionally simple and transparent; exact chest measurement overrides it.
   */
  function estimateBody(heightCm, weightKg) {
    const h = asNumber(heightCm);
    const w = asNumber(weightKg);
    if (!Number.isFinite(h) || h < LIMITS.heightCm[0] || h > LIMITS.heightCm[1]) {
      throw new Error("Height should be between 130 and 220 cm.");
    }
    if (!Number.isFinite(w) || w < LIMITS.weightKg[0] || w > LIMITS.weightKg[1]) {
      throw new Error("Weight should be between 35 and 250 kg.");
    }
    return {
      chest: Math.round(0.2 * h + 0.4 * w + 32),
      waist: Math.round(0.3 * h + 0.45 * w + 2),
      hip: Math.round(0.35 * h + 0.4 * w + 5),
    };
  }

  /** Ideal garment length from height (simple proportional tee drop). */
  function idealLength(heightCm) {
    return clamp(0.37 * heightCm + 2, 60, 82);
  }

  /** Convert actual garment ease into a human fit label. */
  function classifyEase(ease) {
    if (ease < -2) return { key: "tight", label: "Too tight" };
    if (ease < 3.5) return { key: "fitted", label: "Fitted" };
    if (ease < 10) return { key: "regular", label: "Regular fit" };
    if (ease < 16) return { key: "relaxed", label: "Relaxed fit" };
    return { key: "oversized", label: "Oversized fit" };
  }

  function findSize(input) {
    const chartId = input && input.chartId ? input.chartId : "classic";
    const chart = CHARTS[chartId] || CHARTS[chartId === undefined ? "classic" : chartId];
    if (!chart || !CHARTS[chartId]) {
      throw new Error("Choose a valid T-shirt chart.");
    }

    const heightCm = asNumber(input.heightCm);
    const weightKg = asNumber(input.weightKg);
    if (!Number.isFinite(heightCm) || heightCm < LIMITS.heightCm[0] || heightCm > LIMITS.heightCm[1]) {
      throw new Error("Height should be between 130 and 220 cm.");
    }
    if (!Number.isFinite(weightKg) || weightKg < LIMITS.weightKg[0] || weightKg > LIMITS.weightKg[1]) {
      throw new Error("Weight should be between 35 and 250 kg.");
    }

    const fitPref = FITS[input.fit] || FITS.regular;
    const est = estimateBody(heightCm, weightKg);

    const measuredChest = asNumber(input.chestCm);
    const measuredWaist = asNumber(input.waistCm);
    const measuredHip = asNumber(input.hipCm);

    function optionalMeasure(value, label, range, fallback) {
      if (value === null || value === undefined || value === "" || Number.isNaN(value)) {
        return { value: fallback, measured: false };
      }
      if (!Number.isFinite(value) || value < range[0] || value > range[1]) {
        throw new Error(label + " should be between " + range[0] + " and " + range[1] + " cm.");
      }
      return { value: Math.round(value * 10) / 10, measured: true };
    }

    const chest = optionalMeasure(measuredChest, "Chest", LIMITS.chestCm, est.chest);
    const waist = optionalMeasure(measuredWaist, "Waist", LIMITS.waistCm, est.waist);
    const hip = optionalMeasure(measuredHip, "Hip", LIMITS.hipCm, est.hip);

    const body = {
      chest: chest.value,
      waist: waist.value,
      hip: hip.value,
    };
    const source = {
      chest: chest.measured ? "measured" : "estimated",
      waist: waist.measured ? "measured" : "estimated",
      hip: hip.measured ? "measured" : "estimated",
    };
    const usingExactChest = chest.measured;

    const targetChest = body.chest + fitPref.ease;
    const targetLength = idealLength(heightCm);

    const scored = chart.sizes.map(function (row, index) {
      const chestDiff = Math.abs(row.chest - targetChest);
      const lengthDiff = Math.abs(row.length - targetLength);
      const ease = row.chest - body.chest;
      const score = Math.max(
        0,
        100 - Math.min(68, chestDiff * 3.2 + lengthDiff * 1.1)
      );
      return {
        index: index,
        row: row,
        chestDiff: chestDiff,
        lengthDiff: lengthDiff,
        ease: ease,
        score: score,
      };
    });

    const sorted = scored.slice().sort(function (a, b) {
      return b.score - a.score || (a.chestDiff - b.chestDiff) || a.index - b.index;
    });
    const best = sorted[0];
    const next = sorted[1] || null;
    const fit = classifyEase(best.ease);

    let confidence = Math.round(
      clamp(best.score + (usingExactChest ? 2 : -4), 60, usingExactChest ? 98 : 94)
    );
    const confidenceLabel =
      confidence >= 88 ? "Strong match" : confidence >= 78 ? "Good match" : "Fair match";

    let certainty;
    if (confidence >= 88 && best.chestDiff <= 4.5 && fit.key !== "tight") {
      certainty = { level: "high", label: "High certainty" };
    } else if (confidence >= 78 && best.chestDiff <= 7.5 && fit.key !== "tight") {
      certainty = { level: "medium", label: "Moderate certainty" };
    } else {
      certainty = {
        level: "low",
        label: usingExactChest ? "Try another chart" : "Add chest for accuracy",
      };
    }

    const sizeDown = best.index > 0 ? scored[best.index - 1] : null;
    const sizeUp = best.index < scored.length - 1 ? scored[best.index + 1] : null;

    // Alternative-size guidance
    let altKind = "roomier";
    let alt = null;
    if (next && best.score - next.score <= 9) {
      if (next.row.chest > best.row.chest) {
        alt = { row: next.row, kind: "up", ease: next.ease, score: next.score };
        altKind = "roomier";
      } else {
        alt = { row: next.row, kind: "down", ease: next.ease, score: next.score };
        altKind = "closer";
      }
    } else if (sizeUp && next && next.row.chest < best.row.chest && sizeUp.score >= best.score - 12) {
      alt = { row: sizeUp.row, kind: "up", ease: sizeUp.ease, score: sizeUp.score };
      altKind = "roomier";
    } else if (sizeDown && best.score - sizeDown.score <= 14) {
      alt = { row: sizeDown.row, kind: "down", ease: sizeDown.ease, score: sizeDown.score };
      altKind = "closer";
    }

    let edgeNote = "";
    if (best.index === 0 && best.ease - targetEase(fitPref) > 4) {
      edgeNote = "This is the smallest size in the chart and still has extra room.";
    } else if (best.index === chart.sizes.length - 1 && targetEase(fitPref) - best.ease > 4) {
      edgeNote = "This is the largest size in the chart and may still feel snug. Check the brand's extended sizes.";
    }

    function targetEase(pref) {
      return pref.ease;
    }

    let lengthNote;
    const lengthGap = best.row.length - targetLength;
    if (lengthGap < -4) {
      lengthNote =
        "The length may sit a little short for your height — going up one size adds " +
        (sizeUp ? Math.max(0, sizeUp.row.length - best.row.length) : 0) +
        " cm.";
    } else if (lengthGap > 4) {
      lengthNote = "The length runs slightly long for your height; that reads as a relaxed, tuck-friendly drape.";
    } else {
      lengthNote = "The length lands close to your ideal tee drop for this height.";
    }

    return {
      chartId: chart.id,
      chart: chart,
      fitPreference: fitPref,
      heightCm: heightCm,
      weightKg: weightKg,
      body: body,
      source: source,
      usingExactChest: usingExactChest,
      targetChest: targetChest,
      targetLength: targetLength,
      size: best.row.size,
      garment: best.row,
      ease: best.ease,
      score: best.score,
      fit: fit,
      confidence: confidence,
      confidenceLabel: confidenceLabel,
      certainty: certainty,
      next: next ? { row: next.row, score: next.score, ease: next.ease } : null,
      sizeDown: sizeDown ? { row: sizeDown.row, ease: sizeDown.ease } : null,
      sizeUp: sizeUp ? { row: sizeUp.row, ease: sizeUp.ease } : null,
      alternative: alt ? { row: alt.row, kind: alt.kind, ease: alt.ease, label: altKind } : null,
      edgeNote: edgeNote,
      lengthNote: lengthNote,
      scored: scored,
    };
  }

  return {
    CHARTS: CHARTS,
    FITS: FITS,
    LIMITS: LIMITS,
    estimateBody: estimateBody,
    idealLength: idealLength,
    classifyEase: classifyEase,
    findSize: findSize,
  };
});
