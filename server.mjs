import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { handleLead, health, validateLead } = require("./lib/lead.js");
const { handlePaymentLink } = require("./lib/payments.js");

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 4173;
const LEADS_FILE = path.join(ROOT, ".local-leads.json");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".woff2": "font/woff2",
};

function sendJson(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(body));
}

function readJsonBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        const err = new Error("Payload too large");
        err.statusCode = 413;
        req.destroy();
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        resolve(parsed && typeof parsed === "object" ? parsed : {});
      } catch (e) {
        const err = new Error("Invalid JSON body.");
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function localLeadLog(body, reference) {
  const validation = validateLead(body);
  if (!validation.valid || validation.spam) return;
  let leads = [];
  try {
    const raw = fs.readFileSync(LEADS_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) leads = parsed;
  } catch (e) {
    leads = [];
  }
  const { website, ...safe } = validation.data;
  leads.push({
    reference: reference,
    receivedAt: new Date().toISOString(),
    ...safe,
  });
  if (leads.length > 100) leads = leads.slice(-100);
  try {
    fs.writeFileSync(LEADS_FILE, JSON.stringify(leads, null, 2));
  } catch (e) {
    console.warn("Could not write local lead log:", e.message);
  }
}

async function handleApi(req, res, pathname) {
  // Local development emulation of the Vercel serverless endpoints.
  if (pathname === "/api/health") {
    if (req.method !== "GET") {
      sendJson(res, 405, { ok: false, code: "method_not_allowed", message: "Use GET." });
      return;
    }
    const base = health(process.env);
    if (!base.email.configured) {
      base.email = { configured: true, provider: "local-dev" };
      base.dev = true;
    }
    sendJson(res, 200, base);
    return;
  }

  if (pathname === "/api/lead") {
    if (req.method !== "POST") {
      sendJson(res, 405, { ok: false, code: "method_not_allowed", message: "Use POST." });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req, 32768);
    } catch (error) {
      sendJson(res, error.statusCode || 400, {
        ok: false,
        code: error.statusCode === 413 ? "payload_too_large" : "invalid_json",
        message: error.message,
      });
      return;
    }
    const out = await handleLead({ body, env: process.env, devMode: true });
    if (out.statusCode === 200 && out.body && out.body.delivered === "local-dev") {
      localLeadLog(body, out.body.reference);
    }
    sendJson(res, out.statusCode, out.body);
    return;
  }

  if (pathname === "/api/payment-link") {
    if (req.method !== "POST") {
      sendJson(res, 405, { ok: false, code: "method_not_allowed", message: "Use POST." });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req, 8192);
    } catch (error) {
      sendJson(res, error.statusCode || 400, {
        ok: false,
        code: error.statusCode === 413 ? "payload_too_large" : "invalid_json",
        message: error.message,
      });
      return;
    }
    const proto = String(req.headers["x-forwarded-proto"] || "http").split(",")[0].trim();
    const host = String(req.headers.host || "127.0.0.1").trim();
    const out = await handlePaymentLink({
      body,
      env: process.env,
      origin: proto + "://" + host,
    });
    sendJson(res, out.statusCode, out.body);
    return;
  }

  sendJson(res, 404, { ok: false, code: "not_found", message: "Unknown API route." });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    let pathname = decodeURIComponent(url.pathname);

    if (pathname === "/api" || pathname.startsWith("/api/")) {
      await handleApi(req, res, pathname);
      return;
    }

    if (pathname === "/") pathname = "/index.html";

    const segments = pathname.split("/").filter(Boolean);
    if (segments.some((seg) => seg.startsWith(".")) || pathname === "/.local-leads.json") {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }

    const filePath = path.resolve(ROOT, "." + pathname);
    if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
      res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Forbidden");
      return;
    }

    fs.stat(filePath, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Not found");
        return;
      }
      res.writeHead(200, {
        "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
        "Cache-Control": "no-cache",
      });
      fs.createReadStream(filePath).pipe(res);
    });
  } catch (error) {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Server error");
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("Tshirt is running at http://127.0.0.1:" + PORT);
  console.log("Local API: /api/health, /api/lead, /api/payment-link");
});
