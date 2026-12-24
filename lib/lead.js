"use strict";

const crypto = require("node:crypto");
const B = require("../business.js");

const DEFAULT_TO_EMAIL = "maheshpawal39@gmail.com";
const DEFAULT_FROM_EMAIL = "Tshirt <onboarding@resend.dev>";
const ALLOWED_PLANS = new Set(["", "launch", "growth", "scale"]);

function str(value, max) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function newReference() {
  return "FIT-" + crypto.randomBytes(3).toString("hex").toUpperCase();
}

function validateLead(raw) {
  const input = raw && typeof raw === "object" ? raw : {};
  const rawMessage = typeof input.message === "string" ? input.message.trim() : "";
  const data = {
    name: str(input.name, 100),
    email: str(input.email, 200).toLowerCase(),
    store: str(input.store, 200),
    orders: str(input.orders, 80),
    plan: str(input.plan, 20).toLowerCase(),
    message: str(input.message, 2000),
    website: str(input.website, 120),
  };
  const errors = {};

  // Honeypot field — bots fill it, humans never see it.
  if (data.website) {
    return { valid: true, spam: true, errors: {}, data };
  }

  if (!data.name) errors.name = "Please tell us your name.";
  else if (data.name.length > 100) errors.name = "Name is too long.";

  if (!data.email) errors.email = "Work email is required.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email) || data.email.length > 200) {
    errors.email = "Enter a valid email address.";
  }

  if (data.store.length > 200) errors.store = "Store URL is too long.";
  if (!ALLOWED_PLANS.has(data.plan)) errors.plan = "Choose a valid plan.";
  if (rawMessage.length > 2000) errors.message = "Message must be under 2,000 characters.";

  return { valid: Object.keys(errors).length === 0, spam: false, errors, data };
}

function emailProvider(env) {
  const e = env || {};
  if (typeof e.RESEND_API_KEY === "string" && e.RESEND_API_KEY.trim()) return "resend";
  if (typeof e.FORMSPREE_ENDPOINT === "string" && /^https:\/\/formspree\.io\/f\/[A-Za-z0-9]+\/?$/.test(e.FORMSPREE_ENDPOINT.trim())) {
    return "formspree";
  }
  return null;
}

function planLabel(planId) {
  if (!planId) return "Not sure yet";
  return B.PLANS[planId] ? B.PLANS[planId].name : "Unknown";
}

function leadEmailContent(data, meta) {
  const planName = planLabel(data.plan);
  const subject =
    "New fit audit request — " + (data.store || data.name) + " · " + meta.reference;
  const lines = [
    "New fit audit request from the Tshirt website",
    "",
    "Reference: " + meta.reference,
    "Submitted: " + meta.submittedAt,
    "",
    "Name: " + data.name,
    "Work email: " + data.email,
    "Store / website: " + (data.store || "—"),
    "Monthly orders: " + (data.orders || "—"),
    "Plan interest: " + planName + (data.plan ? " (" + data.plan + ")" : ""),
    "",
    "What they sell / biggest size problem:",
    data.message || "—",
    "",
    "—",
    "Reply directly to this email to answer " + data.name + ".",
  ];
  const rows = [
    ["Name", data.name],
    ["Work email", data.email],
    ["Store / website", data.store || "—"],
    ["Monthly orders", data.orders || "—"],
    ["Plan interest", planName + (data.plan ? " (" + data.plan + ")" : "")],
    ["Submitted", meta.submittedAt],
    ["Reference", meta.reference],
  ];
  const html =
    '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;color:#161616">' +
    '<div style="background:#161616;color:#d9ff43;padding:18px 22px;border-radius:14px 14px 0 0">' +
    '<div style="font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:700">Tshirt · Fit audit request</div>' +
    '<div style="font-size:22px;font-weight:700;margin-top:6px;color:#ffffff">' + escapeHtml(data.store || data.name) + "</div>" +
    "</div>" +
    '<div style="border:1px solid #e2ddd1;border-top:0;border-radius:0 0 14px 14px;padding:20px 22px;background:#fffdf8">' +
    '<table style="width:100%;border-collapse:collapse;font-size:14px">' +
    rows
      .map((r) => '<tr><td style="padding:7px 0;color:#6c675d;width:145px;vertical-align:top">' + escapeHtml(r[0]) + '</td><td style="padding:7px 0;font-weight:600">' + escapeHtml(r[1]) + "</td></tr>")
      .join("") +
    "</table>" +
    '<div style="margin-top:16px;padding-top:14px;border-top:1px solid #ece7dc;font-size:14px;line-height:1.6;white-space:pre-wrap">' +
    escapeHtml(data.message || "—") +
    "</div>" +
    '<p style="margin:18px 0 0;font-size:12px;color:#8c877c">Reply directly to this email to answer ' + escapeHtml(data.name) + ".</p>" +
    "</div></div>";
  return { subject, text: lines.join("\n"), html };
}

async function deliverResend(data, meta, env, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  const to = (env.LEAD_TO_EMAIL || DEFAULT_TO_EMAIL).trim();
  const from = (env.LEAD_FROM_EMAIL || DEFAULT_FROM_EMAIL).trim();
  const content = leadEmailContent(data, meta);
  const response = await doFetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.RESEND_API_KEY.trim(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: from,
      to: [to],
      reply_to: data.email,
      subject: content.subject,
      text: content.text,
      html: content.html,
    }),
  });
  if (!response.ok) {
    let detail = "";
    try {
      detail = (await response.text()).slice(0, 500);
    } catch (e) {
      detail = "";
    }
    const error = new Error("Resend request failed (" + response.status + ") " + detail);
    error.providerStatus = response.status;
    throw error;
  }
  let id = null;
  try {
    const json = await response.json();
    id = json && json.id ? String(json.id) : null;
  } catch (e) {
    id = null;
  }
  return { provider: "resend", id: id };
}

async function deliverFormspree(data, meta, env, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  const content = leadEmailContent(data, meta);
  const response = await doFetch(env.FORMSPREE_ENDPOINT.trim(), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      _subject: content.subject,
      _replyto: data.email,
      reference: meta.reference,
      submitted_at: meta.submittedAt,
      name: data.name,
      email: data.email,
      store: data.store,
      orders: data.orders,
      plan: planLabel(data.plan),
      plan_id: data.plan,
      message: data.message,
      source: "tshirt-website",
    }),
  });
  if (!response.ok) {
    const error = new Error("Formspree request failed (" + response.status + ")");
    error.providerStatus = response.status;
    throw error;
  }
  return { provider: "formspree", id: null };
}

async function handleLead(options) {
  const opts = options || {};
  const env = opts.env || process.env;
  const fetchImpl = opts.fetchImpl || fetch;
  const validation = validateLead(opts.body);

  if (!validation.valid) {
    return {
      statusCode: 400,
      body: {
        ok: false,
        code: "invalid_input",
        message: "Please check the highlighted fields and try again.",
        fields: validation.errors,
      },
    };
  }

  const reference = newReference();
  if (validation.spam) {
    return { statusCode: 200, body: { ok: true, reference: reference, delivered: "ignored" } };
  }

  if (opts.devMode) {
    return { statusCode: 200, body: { ok: true, reference: reference, delivered: "local-dev" } };
  }

  const provider = emailProvider(env);
  if (!provider) {
    return {
      statusCode: 503,
      body: {
        ok: false,
        code: "not_configured",
        message: "Lead email delivery is not configured yet. Set RESEND_API_KEY or FORMSPREE_ENDPOINT in Vercel.",
      },
    };
  }

  const meta = {
    reference: reference,
    submittedAt: opts.receivedAt || new Date().toISOString(),
  };

  try {
    const delivered =
      provider === "resend"
        ? await deliverResend(validation.data, meta, env, fetchImpl)
        : await deliverFormspree(validation.data, meta, env, fetchImpl);
    return {
      statusCode: 200,
      body: {
        ok: true,
        reference: reference,
        delivered: delivered.provider,
        id: delivered.id,
      },
    };
  } catch (error) {
    if (opts.logger) opts.logger.error("Lead delivery failed", error);
    return {
      statusCode: 502,
      body: {
        ok: false,
        code: "delivery_failed",
        message: "Our email service could not send your request right now. Please email " + (env.LEAD_TO_EMAIL || DEFAULT_TO_EMAIL) + " directly.",
      },
    };
  }
}

function health(env) {
  const e = env || process.env;
  const provider = emailProvider(e);
  return {
    ok: true,
    service: "tshirt-api",
    email: {
      configured: provider !== null,
      provider: provider,
    },
    payments: {
      configured: Boolean(
        typeof e.RAZORPAY_KEY_ID === "string" && e.RAZORPAY_KEY_ID.trim() &&
        typeof e.RAZORPAY_KEY_SECRET === "string" && e.RAZORPAY_KEY_SECRET.trim()
      ),
    },
    timestamp: new Date().toISOString(),
  };
}

module.exports = {
  DEFAULT_TO_EMAIL,
  DEFAULT_FROM_EMAIL,
  validateLead,
  newReference,
  emailProvider,
  leadEmailContent,
  deliverResend,
  deliverFormspree,
  handleLead,
  health,
  escapeHtml,
};
