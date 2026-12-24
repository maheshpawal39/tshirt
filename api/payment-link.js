"use strict";

const { handlePaymentLink } = require("../lib/payments.js");

function parseBody(req) {
  let body = req.body;
  if (body === null || body === undefined) return {};
  if (Buffer.isBuffer(body)) body = body.toString("utf8");
  if (typeof body === "string") {
    try {
      return JSON.parse(body);
    } catch (e) {
      return null;
    }
  }
  return typeof body === "object" ? body : {};
}

function requestOrigin(req) {
  const headers = req.headers || {};
  const proto = String(headers["x-forwarded-proto"] || "https").split(",")[0].trim() || "https";
  const host = String(headers["x-forwarded-host"] || headers.host || "").split(",")[0].trim();
  return host ? proto + "://" + host : "";
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ ok: false, code: "method_not_allowed", message: "Use POST for this endpoint." });
    return;
  }

  const length = Number(req.headers && req.headers["content-length"]);
  if (Number.isFinite(length) && length > 8192) {
    res.status(413).json({ ok: false, code: "payload_too_large", message: "Request body is too large." });
    return;
  }

  const body = parseBody(req);
  if (body === null || typeof body !== "object") {
    res.status(400).json({ ok: false, code: "invalid_json", message: "Send a valid JSON body." });
    return;
  }

  try {
    const out = await handlePaymentLink({
      body: body,
      env: process.env,
      fetchImpl: typeof fetch === "function" ? fetch : undefined,
      origin: requestOrigin(req),
      logger: console,
    });
    res.status(out.statusCode).json(out.body);
  } catch (error) {
    console.error("Unhandled payment API error", error);
    res.status(500).json({ ok: false, code: "server_error", message: "Unexpected server error." });
  }
};
