"use strict";

const B = require("../business.js");

const RAZORPAY_LINKS_URL = "https://api.razorpay.com/v1/payment_links";

function configured(env) {
  const e = env || {};
  return Boolean(
    typeof e.RAZORPAY_KEY_ID === "string" && e.RAZORPAY_KEY_ID.trim() &&
    typeof e.RAZORPAY_KEY_SECRET === "string" && e.RAZORPAY_KEY_SECRET.trim()
  );
}

function callbackUrl(env, origin) {
  if (typeof env.PAYMENT_CALLBACK_URL === "string" && env.PAYMENT_CALLBACK_URL.trim()) {
    return env.PAYMENT_CALLBACK_URL.trim();
  }
  if (!origin || typeof origin !== "string") return "";
  try {
    const url = new URL(origin);
    if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") return "";
    return url.origin + "/?paid=1";
  } catch (e) {
    return "";
  }
}

function buildPaymentPayload(body, env, origin) {
  const data = body && typeof body === "object" ? body : {};
  const planId = String(data.planId || "").trim().toLowerCase();
  const billingRaw = String(data.billing || "monthly").trim().toLowerCase();
  const billing = billingRaw === "annual" ? "annual" : billingRaw === "monthly" ? "monthly" : "";

  if (!B.PLANS[planId]) {
    return { error: { statusCode: 400, code: "invalid_plan", message: "Choose a valid plan." } };
  }
  if (!billing) {
    return { error: { statusCode: 400, code: "invalid_billing", message: "Billing must be monthly or annual." } };
  }

  const plan = B.PLANS[planId];
  const price = B.priceFor(planId, billing);
  // Annual plans are shown as a monthly equivalent; collect the full yearly amount.
  const charge = billing === "annual" ? price * 12 : price;
  const callback = callbackUrl(env, origin);
  if (!callback) {
    return {
      error: {
        statusCode: 503,
        code: "callback_not_configured",
        message: "Payment callback URL is not configured. Set PAYMENT_CALLBACK_URL or deploy on HTTPS.",
      },
    };
  }

  const payload = {
    amount: Math.round(charge * 100),
    currency: "INR",
    accept_partial: false,
    description: "Tshirt " + plan.name + " plan — " + (billing === "annual" ? "annual (billed yearly " + B.formatCurrency(charge) + ")" : "monthly"),
    callback_url: callback,
    callback_method: "get",
    notify: { email: false, sms: false },
    reminder_enable: false,
    notes: {
      product: "Tshirt",
      plan_id: planId,
      plan_name: plan.name,
      billing: billing,
      source: "tshirt-website",
    },
  };

  return {
    planId: planId,
    planName: plan.name,
    billing: billing,
    price: price,
    charge: charge,
    payload: payload,
  };
}

async function handlePaymentLink(options) {
  const opts = options || {};
  const env = opts.env || process.env;
  const fetchImpl = opts.fetchImpl || fetch;

  const built = buildPaymentPayload(opts.body, env, opts.origin);
  if (built.error) {
    return {
      statusCode: built.error.statusCode,
      body: { ok: false, code: built.error.code, message: built.error.message },
    };
  }

  if (!configured(env)) {
    return {
      statusCode: 503,
      body: {
        ok: false,
        code: "payments_not_configured",
        message: "Online payments are not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Vercel.",
      },
    };
  }

  const auth = Buffer.from(env.RAZORPAY_KEY_ID.trim() + ":" + env.RAZORPAY_KEY_SECRET.trim()).toString("base64");

  try {
    const response = await fetchImpl(RAZORPAY_LINKS_URL, {
      method: "POST",
      headers: {
        Authorization: "Basic " + auth,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(built.payload),
    });

    if (!response.ok) {
      let detail = "";
      try {
        const errJson = await response.json();
        detail = errJson && errJson.error && errJson.error.description ? String(errJson.error.description) : "";
      } catch (e) {
        detail = "";
      }
      const error = new Error("Razorpay request failed (" + response.status + ") " + detail);
      error.providerStatus = response.status;
      throw error;
    }

    const json = await response.json();
    if (!json || typeof json.short_url !== "string" || !/^https:\/\//.test(json.short_url)) {
      throw new Error("Razorpay response did not include a valid short_url.");
    }

    return {
      statusCode: 200,
      body: {
        ok: true,
        id: json.id ? String(json.id) : null,
        shortUrl: json.short_url,
        amount: built.payload.amount,
        currency: built.payload.currency,
        planId: built.planId,
        planName: built.planName,
        billing: built.billing,
        charge: built.charge,
      },
    };
  } catch (error) {
    if (opts.logger) opts.logger.error("Razorpay payment link failed", error);
    return {
      statusCode: 502,
      body: {
        ok: false,
        code: "payment_provider_error",
        message: "The payment provider could not create a checkout link right now. Please try again or request a fit audit.",
      },
    };
  }
}

module.exports = {
  RAZORPAY_LINKS_URL,
  configured,
  callbackUrl,
  buildPaymentPayload,
  handlePaymentLink,
};
