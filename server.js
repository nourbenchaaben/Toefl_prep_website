"use strict";

/* Zero-dependency local server for the static site and optional AI endpoint.
   Production can use the same handler as a Netlify Function. */
const http = require("http");
const fs = require("fs");
const path = require("path");
const { handler: aiHandler } = require("./netlify/functions/ai-feedback.js");

const ROOT = __dirname;
const MAX_LOCAL_BODY = 8_500_000;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json"
};

function sendJSON(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(payload));
}

async function handleAI(req, res) {
  const chunks = [];
  let size = 0;
  let tooLarge = false;
  req.on("data", chunk => {
    size += chunk.length;
    if (size > MAX_LOCAL_BODY) { tooLarge = true; chunks.length = 0; }
    else if (!tooLarge) chunks.push(chunk);
  });
  req.on("error", () => { if (!res.headersSent) sendJSON(res, 400, { ok: false, code: "REQUEST_ERROR", error: "The request could not be read." }); });
  req.on("end", async () => {
    if (tooLarge) { sendJSON(res, 413, { ok: false, code: "REQUEST_TOO_LARGE", error: "The request is too large." }); return; }
    try {
      const result = await aiHandler({
        httpMethod: req.method,
        headers: req.headers,
        body: Buffer.concat(chunks).toString("utf8"),
        isBase64Encoded: false
      });
      res.writeHead(result.statusCode, result.headers || {});
      res.end(result.body || "");
    } catch (error) {
      sendJSON(res, 500, { ok: false, code: "AI_ERROR", error: "AI feedback failed unexpectedly." });
    }
  });
}

function serveStatic(req, res, pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch (e) { sendJSON(res, 400, { ok: false, error: "Invalid URL." }); return; }
  let file = path.resolve(ROOT, "." + (decoded === "/" ? "/index.html" : decoded));
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { sendJSON(res, 403, { ok: false, error: "Forbidden." }); return; }
  const relative = path.relative(ROOT, file);
  const segments = relative.split(path.sep);
  const privatePath = segments.some(segment => segment.startsWith(".")) ||
    ["netlify", "tests"].includes(segments[0]) ||
    ["server.js", "netlify.toml", "package.json", "package-lock.json"].includes(relative);
  // Never expose local environment files, Git data, backend code, or tests.
  if (privatePath) { sendJSON(res, 403, { ok: false, error: "Forbidden." }); return; }
  try {
    if (fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    const stat = fs.statSync(file);
    if (!stat.isFile()) throw new Error("not a file");
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
      "Content-Length": stat.size,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": path.extname(file) === ".html" ? "no-cache" : "public, max-age=3600"
    });
    if (req.method === "HEAD") { res.end(); return; }
    fs.createReadStream(file).pipe(res);
  } catch (error) {
    sendJSON(res, 404, { ok: false, error: "File not found." });
  }
}

function createServer() {
  return http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/api/ai-feedback") { handleAI(req, res); return; }
    if (req.method !== "GET" && req.method !== "HEAD") { sendJSON(res, 405, { ok: false, error: "Method not allowed." }); return; }
    serveStatic(req, res, url.pathname);
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 8000;
  const server = createServer();
  server.listen(port, "0.0.0.0", () => console.log(`TOEFL Trainer available on http://0.0.0.0:${port}`));
}

module.exports = { createServer: createServer };
