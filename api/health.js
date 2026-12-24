"use strict";

const { health } = require("../lib/lead.js");

module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.status(405).json({ ok: false, code: "method_not_allowed", message: "Use GET for this endpoint." });
    return;
  }
  res.status(200).json(health(process.env));
};
