"use strict";

const assert = require("node:assert/strict");
const L = require("../lib/lead.js");
const P = require("../lib/payments.js");

let passed = 0;

function record(name, error) {
  if (error) {
    console.error("FAIL  " + name);
    throw error;
  }
  passed += 1;
  console.log("PASS  " + name);
}

function test(name, fn) {
  try {
    fn();
    record(name);
  } catch (error) {
    record(name, error);
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    record(name);
  } catch (error) {
    record(name, error);
  }
}

function res(status, jsonBody) {
  return {
    ok: status >= 200 && status < 300,
    status: status,
    json: async () => jsonBody,
    text: async () => JSON.stringify(jsonBody),
  };
}

const validLead = {
  name: "Aisha",
  email: "Aisha@Brand.com",
  store: "brand.com",
  orders: "500 – 2,000",
  plan: "growth",
  message: "Oversized tees M vs L",
  website: "",
};

/* ---------- Synchronous: validation + health + payment payload ---------- */

test("lead validation normalizes and accepts a good request", () => {
  const v = L.validateLead(validLead);
  assert.equal(v.valid, true);
  assert.equal(v.spam, false);
  assert.equal(v.data.email, "aisha@brand.com");
  assert.deepEqual(v.errors, {});
});

test("lead validation rejects missing name, bad email, bad plan and long message", () => {
  const v = L.validateLead({ name: "", email: "nope", plan: "free", message: "x".repeat(2001) });
  assert.equal(v.valid, false);
  assert.ok(v.errors.name);
  assert.ok(v.errors.email);
  assert.ok(v.errors.plan);
  assert.ok(v.errors.message);
});

test("honeypot submissions are treated as ignored spam", () => {
  const v = L.validateLead({ name: "Bot", email: "bot@spam.com", website: "https://spam.example" });
  assert.equal(v.valid, true);
  assert.equal(v.spam, true);
});

test("health reports email and payment configuration without exposing secrets", () => {
  const off = L.health({});
  assert.equal(off.ok, true);
  assert.equal(off.email.configured, false);
  assert.equal(off.payments.configured, false);
  const configured = L.health({ RESEND_API_KEY: "re_secret", RAZORPAY_KEY_ID: "rzp_test_id", RAZORPAY_KEY_SECRET: "rzp_secret" });
  assert.equal(configured.email.configured, true);
  assert.equal(configured.email.provider, "resend");
  assert.equal(configured.payments.configured, true);
  assert.doesNotMatch(JSON.stringify(configured), /re_secret|rzp_secret/);
});

test("payment payload charges monthly price for monthly and full yearly amount for annual", () => {
  const monthly = P.buildPaymentPayload({ planId: "growth", billing: "monthly" }, {}, "https://tshirt.example");
  assert.equal(monthly.charge, 4999);
  assert.equal(monthly.payload.amount, 499900);
  assert.equal(monthly.payload.currency, "INR");
  assert.equal(monthly.payload.callback_url, "https://tshirt.example/?paid=1");
  assert.equal(monthly.payload.notes.plan_id, "growth");

  const annual = P.buildPaymentPayload({ planId: "growth", billing: "annual" }, {}, "https://tshirt.example");
  assert.equal(annual.price, 3999);
  assert.equal(annual.charge, 3999 * 12);
  assert.equal(annual.payload.amount, 4798800);
  assert.match(annual.payload.description, /annual/);
});

test("payment payload prefers explicit PAYMENT_CALLBACK_URL and rejects bad input", () => {
  const custom = P.buildPaymentPayload(
    { planId: "launch", billing: "monthly" },
    { PAYMENT_CALLBACK_URL: "https://tshirt.example/thanks?paid=1" },
    "https://ignored.example"
  );
  assert.equal(custom.payload.callback_url, "https://tshirt.example/thanks?paid=1");
  assert.equal(custom.payload.amount, 199900);
  assert.equal(P.buildPaymentPayload({ planId: "nope", billing: "monthly" }, {}, "https://x.example").error.code, "invalid_plan");
  assert.equal(P.buildPaymentPayload({ planId: "growth", billing: "weekly" }, {}, "https://x.example").error.code, "invalid_billing");
  assert.equal(P.buildPaymentPayload({ planId: "growth", billing: "monthly" }, {}, "").error.code, "callback_not_configured");
});

/* ---------- Async: lead delivery + Razorpay calls ---------- */

async function main() {
  await testAsync("handleLead returns 400 with field errors for invalid input", async () => {
    const out = await L.handleLead({ body: { name: "", email: "bad" }, env: {} });
    assert.equal(out.statusCode, 400);
    assert.equal(out.body.code, "invalid_input");
    assert.ok(out.body.fields.name);
    assert.ok(out.body.fields.email);
  });

  await testAsync("handleLead returns 503 when no email provider is configured in production", async () => {
    const out = await L.handleLead({ body: validLead, env: {} });
    assert.equal(out.statusCode, 503);
    assert.equal(out.body.code, "not_configured");
    assert.match(out.body.message, /RESEND_API_KEY/);
  });

  await testAsync("devMode returns local-dev success without calling providers", async () => {
    let calls = 0;
    const out = await L.handleLead({
      body: validLead,
      env: {},
      devMode: true,
      fetchImpl: async () => {
        calls += 1;
        throw new Error("should not be called");
      },
    });
    assert.equal(calls, 0);
    assert.equal(out.statusCode, 200);
    assert.equal(out.body.delivered, "local-dev");
    assert.match(out.body.reference, /^FIT-[A-F0-9]{6}$/);
  });

  await testAsync("Resend delivery sends expected email payload and escapes HTML", async () => {
    const calls = [];
    const env = {
      RESEND_API_KEY: "re_test_123",
      LEAD_TO_EMAIL: "owner@example.com",
      LEAD_FROM_EMAIL: "Tshirt <hi@brand.com>",
    };
    const out = await L.handleLead({
      body: { ...validLead, name: "Aisha <Admin>", message: "We sell <b>oversized</b> tees & hoodies" },
      env,
      fetchImpl: async (url, options) => {
        calls.push({ url, options, body: JSON.parse(options.body) });
        return res(200, { id: "email_abc" });
      },
    });
    assert.equal(out.statusCode, 200);
    assert.equal(out.body.delivered, "resend");
    assert.equal(out.body.id, "email_abc");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://api.resend.com/emails");
    assert.equal(calls[0].options.headers.Authorization, "Bearer re_test_123");
    assert.deepEqual(calls[0].body.to, ["owner@example.com"]);
    assert.equal(calls[0].body.from, "Tshirt <hi@brand.com>");
    assert.equal(calls[0].body.reply_to, "aisha@brand.com");
    assert.match(calls[0].body.subject, /brand\.com/);
    assert.match(calls[0].body.subject, /FIT-[A-F0-9]{6}/);
    assert.match(calls[0].body.html, /&lt;b&gt;oversized&lt;\/b&gt; tees &amp; hoodies/);
    assert.match(calls[0].body.text, /Aisha <Admin>/);
  });

  await testAsync("Resend failure becomes a clean 502 without leaking internals", async () => {
    const out = await L.handleLead({
      body: validLead,
      env: { RESEND_API_KEY: "re_test", LEAD_TO_EMAIL: "owner@example.com" },
      fetchImpl: async () => res(401, { message: "invalid key secret stuff" }),
    });
    assert.equal(out.statusCode, 502);
    assert.equal(out.body.code, "delivery_failed");
    assert.match(out.body.message, /owner@example\.com/);
    assert.doesNotMatch(out.body.message, /invalid key secret stuff/);
  });

  await testAsync("Formspree fallback posts JSON with subject and reply-to", async () => {
    const calls = [];
    const out = await L.handleLead({
      body: validLead,
      env: { FORMSPREE_ENDPOINT: "https://formspree.io/f/abcd1234" },
      fetchImpl: async (url, options) => {
        calls.push({ url, options, body: JSON.parse(options.body) });
        return res(200, { ok: true });
      },
    });
    assert.equal(out.statusCode, 200);
    assert.equal(out.body.delivered, "formspree");
    assert.equal(calls[0].url, "https://formspree.io/f/abcd1234");
    assert.equal(calls[0].body._replyto, "aisha@brand.com");
    assert.match(calls[0].body._subject, /brand\.com/);
    assert.match(calls[0].body.reference, /^FIT-/);
    assert.equal(calls[0].body.plan, "Growth");
  });

  await testAsync("invalid Formspree URL is ignored in favour of not_configured", async () => {
    const out = await L.handleLead({ body: validLead, env: { FORMSPREE_ENDPOINT: "https://evil.example/f/abc" } });
    assert.equal(out.statusCode, 503);
  });

  await testAsync("payment link returns 503 when Razorpay keys are missing", async () => {
    const out = await P.handlePaymentLink({
      body: { planId: "growth", billing: "monthly" },
      env: {},
      origin: "https://tshirt.example",
    });
    assert.equal(out.statusCode, 503);
    assert.equal(out.body.code, "payments_not_configured");
  });

  await testAsync("payment link calls Razorpay with Basic auth and returns short_url", async () => {
    const calls = [];
    const env = { RAZORPAY_KEY_ID: "rzp_test_key", RAZORPAY_KEY_SECRET: "rzp_test_secret" };
    const out = await P.handlePaymentLink({
      body: { planId: "growth", billing: "annual" },
      env,
      origin: "https://tshirt.example",
      fetchImpl: async (url, options) => {
        calls.push({ url, options, body: JSON.parse(options.body) });
        return res(200, { id: "plink_123", short_url: "https://rzp.io/l/abc123" });
      },
    });
    assert.equal(out.statusCode, 200);
    assert.equal(out.body.shortUrl, "https://rzp.io/l/abc123");
    assert.equal(out.body.amount, 4798800);
    assert.equal(calls[0].url, "https://api.razorpay.com/v1/payment_links");
    assert.equal(
      calls[0].options.headers.Authorization,
      "Basic " + Buffer.from("rzp_test_key:rzp_test_secret").toString("base64")
    );
    assert.equal(calls[0].body.amount, 4798800);
    assert.equal(calls[0].body.callback_url, "https://tshirt.example/?paid=1");
  });

  await testAsync("Razorpay errors and malformed responses become 502", async () => {
    const env = { RAZORPAY_KEY_ID: "rzp_test_key", RAZORPAY_KEY_SECRET: "rzp_test_secret" };
    const failed = await P.handlePaymentLink({
      body: { planId: "growth", billing: "monthly" },
      env,
      origin: "https://tshirt.example",
      fetchImpl: async () => res(401, { error: { description: "Authentication failed" } }),
    });
    assert.equal(failed.statusCode, 502);
    assert.equal(failed.body.code, "payment_provider_error");
    assert.doesNotMatch(failed.body.message, /Authentication failed/);

    const malformed = await P.handlePaymentLink({
      body: { planId: "growth", billing: "monthly" },
      env,
      origin: "https://tshirt.example",
      fetchImpl: async () => res(200, { id: "plink_no_url" }),
    });
    assert.equal(malformed.statusCode, 502);
  });

  console.log("\n" + passed + " backend tests passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
