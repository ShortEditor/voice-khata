/* Optional cloud voice for Voice Khata (Vercel serverless function).
 * Reads SARVAM_API_KEY from the environment. The key never reaches the browser
 * or the repo. If the key is missing, the function answers 503 and the app uses
 * the device voice instead. */
"use strict";

const LANG = { te: "te-IN", en: "en-IN", hi: "hi-IN" };
const MAX_CHARS = 200;
const PER_IP_PER_MIN = 12;
const DAILY_CHAR_CAP = parseInt(process.env.TTS_DAILY_CHAR_CAP || "15000", 10); // per warm instance, best effort
const hits = new Map();
let day = new Date().toISOString().slice(0, 10);
let usedChars = 0;

function validate(body) {
  if (!body || typeof body !== "object") return { error: "bad_request" };
  const { text, lang } = body;
  if (typeof text !== "string") return { error: "bad_request" };
  const clean = text.normalize("NFC").trim();
  if (!clean || [...clean].length > MAX_CHARS) return { error: "bad_length" };
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(clean)) return { error: "bad_chars" };
  if (!Object.prototype.hasOwnProperty.call(LANG, lang)) return { error: "bad_lang" };
  return { text: clean, language_code: LANG[lang] };
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false; // browsers always send Origin on a cross-site or JSON POST; refuse bare callers
  try { return new URL(origin).host === req.headers.host; } catch (e) { return false; }
}

function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > PER_IP_PER_MIN;
}

async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.statusCode = 405; return res.end(JSON.stringify({ error: "method" })); }
  if (!sameOrigin(req)) { res.statusCode = 403; return res.end(JSON.stringify({ error: "forbidden" })); }
  const key = process.env.SARVAM_API_KEY;
  if (!key || process.env.TTS_DISABLED === "1") { res.statusCode = 503; return res.end(JSON.stringify({ error: "tts_not_configured" })); }
  const ip = String((req.headers["x-forwarded-for"] || "").split(",")[0] || "unknown").trim();
  if (rateLimited(ip)) { res.statusCode = 429; return res.end(JSON.stringify({ error: "rate_limited" })); }
  const v = validate(req.body);
  if (v.error) { res.statusCode = 400; return res.end(JSON.stringify({ error: v.error })); }
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; usedChars = 0; }
  if (usedChars + v.text.length > DAILY_CHAR_CAP) { res.statusCode = 429; return res.end(JSON.stringify({ error: "daily_cap" })); }
  usedChars += v.text.length;
  try {
    const r = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-subscription-key": key },
      body: JSON.stringify({ text: v.text, language_code: v.language_code, model: "bulbul:v3", speaker: "priya" }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) { res.statusCode = r.status === 402 ? 402 : 502; return res.end(JSON.stringify({ error: "upstream_" + r.status })); }
    const j = await r.json();
    if (!j || !Array.isArray(j.audios) || !j.audios[0]) { res.statusCode = 502; return res.end(JSON.stringify({ error: "no_audio" })); }
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ audio: j.audios[0], mime: "audio/wav" }));
  } catch (e) {
    res.statusCode = e && e.name === "TimeoutError" ? 504 : 502;
    return res.end(JSON.stringify({ error: e && e.name === "TimeoutError" ? "upstream_timeout" : "network" }));
  }
}

module.exports = handler;
module.exports.validate = validate;
module.exports.sameOrigin = sameOrigin;
