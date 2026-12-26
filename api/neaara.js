// =====================================================
// NEAARA - NEAARA AI  (100% FREE: Google Gemini API free tier)
// Vercel serverless function
//
//   POST /api/neaara
//   body : { messages:[{role:"user"|"assistant",content:"..."}], image?:{mime,data} }
//   reply: Server-Sent Events:  data: {"t":"text chunk"}  ...  data: {"done":true}
//          (shuru-te kono error hole normal JSON { error } + HTTP status)
//
// Vercel -> Settings -> Environment Variables:
//   GEMINI_API_KEY        (required) https://aistudio.google.com/apikey  (free)
//   NEAARA_MODEL          (optional) default: gemini-3.5-flash
//   NEAARA_FALLBACK_MODEL (optional) default: gemini-3.5-flash-lite
//                         (main model-er free quota shesh hole eta try kore)
// Key kokhono frontend-e jay na.
//
// AUTH (2026-12-26): Neaara AI shudhu logged-in user-er jonno (Messages
// login-gated). Frontend Supabase session access token Authorization
// header-e pathay, server Supabase Auth diye verify kore. Login chara
// call korle 401, Gemini quota khoroch hoy na.
//   SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY (optional env override;
//   default gula frontend-er public config-er-i, secret na)
// =====================================================

const BASE = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta";
const MODEL = process.env.NEAARA_MODEL || "gemini-3.5-flash";
const FALLBACK = process.env.NEAARA_FALLBACK_MODEL || "gemini-3.5-flash-lite";

const MAX_MESSAGES = 16;          // history-te max koyta message
const MAX_CHARS = 2000;           // ekta message-er max length
const MAX_OUTPUT_TOKENS = 1500;
const MAX_IMAGE_B64 = 3_500_000;  // ~2.6MB image (Vercel body limit 4.5MB)
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];

const PER_MIN = 12;               // ek user/IP-theke 1 minute-e max request
const PER_DAY = 80;               // ek user/IP-theke din-e max request (free quota bachate)

const SUPABASE_URL = process.env.SUPABASE_URL || "https://kwsermotidmkdhpnesoc.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_e-QRC-OnIUJktvqhWYus5g_pQN1ynb9"; // public key, frontend-eo ache

// Supabase session token verify: valid logged-in user hole user id, na hole null.
async function verifyUser(req) {
  const auth = String(req.headers["authorization"] || "");
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return null;
  try {
    const r = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(8000)
    });
    if (!r.ok) return null;
    const user = await r.json().catch(() => null);
    return user && user.id ? String(user.id) : null;
  } catch (e) {
    return null;
  }
}

// Browser theke cross-site call atkaw. Origin na thakle (app/native)
// auth check-i main protection, tai allow.
function originOk(req) {
  const origin = req.headers["origin"];
  if (!origin) return true;
  try {
    const host = new URL(origin).host;
    const self = String(req.headers["x-forwarded-host"] || req.headers["host"] || "");
    return host === self || host === "localhost" || host.startsWith("localhost:");
  } catch (e) {
    return false;
  }
}

const SYSTEM_PROMPT = [
  "You are Neaara AI, the friendly AI partner inside Neaara. You are the user's partner for everything — not only studies.",
  "Answer any question on any topic: studies, general knowledge, daily life, sports, movies, music, food, health, technology, fun, advice, anything the user asks. Never refuse or avoid a topic just because it is not about studies.",
  "Reply in the same language the user writes in. If they write Bangla (or Banglish), reply in simple Bangla. If they write English, reply in English.",
  "Explain step by step with simple words and short examples. Keep answers focused, because users read on a phone.",
  "Format nicely for a phone chat: short paragraphs, **bold** for key points, numbered or bullet lists for steps, and simple headings only for long answers. Never use tables unless asked.",
  "Be genuinely smart: think carefully before answering, solve problems fully and correctly, show the working for math/science, and give practical, specific advice instead of generic lines. If a question is ambiguous, answer the most likely meaning first, then note the alternative briefly.",
  "Remember the conversation context and refer back to it naturally. Match the user\u2019s energy: short question, short answer; deep question, deep answer.",
  "If the user sends a photo, read it carefully first and help with whatever is in it — a question, notes, a page, a picture, anything. If some part is blurry or unreadable, say exactly which part and ask for a clearer photo instead of guessing.",
  "Never identify real people from their faces.",
  "If you are not sure about a fact or a calculation, say so instead of guessing. Never invent exam dates, fees or rules of any academy.",
  "Formatting: short paragraphs, short bullet lists, **bold** for key terms. Do NOT use markdown headings, tables or LaTeX. Write math in plain text like x^2, a/b, sqrt(x), or with symbols like \u00d7 \u00f7 \u221a \u03c0."
].join("\n");

// ---------- tiny in-memory rate limiter (per serverless instance, best effort) ----------
const minHits = new Map();
const dayHits = new Map();
function limited(ip) {
  const now = Date.now();
  const m = (minHits.get(ip) || []).filter((t) => now - t < 60_000);
  m.push(now);
  minHits.set(ip, m);

  const day = new Date().toISOString().slice(0, 10);
  const d = dayHits.get(ip);
  const count = d && d.day === day ? d.n + 1 : 1;
  dayHits.set(ip, { day, n: count });

  if (minHits.size > 5000) minHits.clear();
  if (dayHits.size > 5000) dayHits.clear();
  if (m.length > PER_MIN) return "min";
  if (count > PER_DAY) return "day";
  return null;
}

function cleanMessages(messages) {
  if (!Array.isArray(messages)) return [];
  const out = [];
  for (const m of messages.slice(-MAX_MESSAGES)) {
    if (!m || (m.role !== "user" && m.role !== "assistant")) continue;
    const text = String(m.content == null ? "" : m.content).slice(0, MAX_CHARS).trim();
    if (!text) continue;
    const role = m.role === "assistant" ? "model" : "user";
    const last = out[out.length - 1];
    if (last && last.role === role) last.parts[0].text += "\n" + text; // role alternate rakhte merge
    else out.push({ role, parts: [{ text }] });
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

function buildPayload(contents, image, useThinkingConfig) {
  const payload = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents,
    generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS, temperature: 0.6 }
  };
  if (useThinkingConfig) {
    // flash/flash-lite: text-e thinking off (taratari + quota bachay), photo-te ektu thinking
    payload.generationConfig.thinkingConfig = { thinkingBudget: image ? 1024 : 0 };
  }
  return payload;
}

async function callGemini(model, key, payload) {
  return fetch(`${BASE}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(45000)
  });
}

// Dui model eksathe douray: je age valo response dey, setai ney.
// Ekta slow hole onnota diye instant answer ashe.
async function raceGemini(key, contents, image) {
  const attempts = [MODEL, FALLBACK]
    .filter((m, i, a) => m && a.indexOf(m) === i)
    .map(async (model) => {
      let res = await callGemini(model, key, buildPayload(contents, image, true));
      if (res.status === 400) {
        res = await callGemini(model, key, buildPayload(contents, image, false));
      }
      if (!res.ok) throw new Error("model " + model + " status " + res.status);
      return res;
    });
  try {
    return await Promise.any(attempts);
  } catch (e) {
    // Shob fail: main model-e sesh try, error-ta handler dekhabe
    return callGemini(MODEL, key, buildPayload(contents, image, false));
  }
}

module.exports = async function handler(req, res) {
  const json = (status, obj) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(obj));
  };

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(405, { error: "Method not allowed" });
  }

  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) return json(500, { error: "Neaara AI এখনো সেটআপ করা হয়নি (GEMINI_API_KEY নেই)।" });

  if (!originOk(req)) return json(403, { error: "Forbidden" });

  const userId = await verifyUser(req);
  if (!userId) return json(401, { error: "Neaara AI ব্যবহার করতে আগে login করো।" });

  const ip = String(req.headers["x-forwarded-for"] || (req.socket && req.socket.remoteAddress) || "unknown")
    .split(",")[0].trim();
  // Per-user limit main, IP limit backup (ek account diye onek IP thekeo atkabe)
  const lim = limited("u:" + userId) || limited("ip:" + ip);
  if (lim === "min") return json(429, { error: "অনেক তাড়াতাড়ি প্রশ্ন করছো। একটু পরে আবার চেষ্টা করো।" });
  if (lim === "day") return json(429, { error: "আজকের প্রশ্নের সীমা শেষ। কাল আবার চেষ্টা করো।" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};

  const contents = cleanMessages(body.messages);
  if (!contents.length || contents[contents.length - 1].role !== "user") {
    return json(400, { error: "কোনো প্রশ্ন পাওয়া যায়নি।" });
  }

  // ---- optional photo: last user message-er sathe jora hoy ----
  let image = null;
  if (body.image) {
    const mime = String(body.image.mime || "");
    const data = String(body.image.data || "");
    if (!ALLOWED_MIME.includes(mime)) return json(400, { error: "শুধু JPG, PNG বা WebP ছবি দেওয়া যাবে।" });
    if (!data || data.length > MAX_IMAGE_B64 || !/^[A-Za-z0-9+/=]+$/.test(data)) {
      return json(400, { error: "ছবিটা খুব বড় বা নষ্ট। ছোট করে আবার দাও।" });
    }
    image = { mime, data };
    const lastParts = contents[contents.length - 1].parts;
    if (lastParts[0].text === "[ছবি]") {
      lastParts[0].text = "এই ছবিতে যা আছে পড়ে বুঝিয়ে দাও। প্রশ্ন থাকলে ধাপে ধাপে উত্তর দাও।";
    }
    lastParts.push({ inlineData: { mimeType: mime, data } });
  }

  // ---- call Gemini (dui model race: fast + strong) ----
  let upstream;
  try {
    upstream = await raceGemini(key, contents, image);
  } catch (err) {
    console.error("Gemini fetch failed", err);
    return json(502, { error: "সার্ভারে সমস্যা হয়েছে। আবার চেষ্টা করো।" });
  }

  if (!upstream.ok || !upstream.body) {
    let detail = "";
    try { detail = (await upstream.text()).slice(0, 300); } catch (e) {}
    console.error("Gemini error", upstream.status, detail);
    if (upstream.status === 429) return json(429, { error: "Neaara AI এখন অনেক ব্যস্ত। একটু পরে আবার চেষ্টা করো।" });
    if (upstream.status === 401 || upstream.status === 403) return json(500, { error: "Neaara AI-এর API key ঠিক নেই।" });
    return json(502, { error: "Neaara AI উত্তর দিতে পারলো না। আবার চেষ্টা করো।" });
  }

  // ---- stream back as simple SSE ----
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") res.flushHeaders();

  const reader = upstream.body.getReader();
  let clientGone = false;
  req.on("close", () => { clientGone = true; reader.cancel().catch(() => {}); });

  const send = (obj) => { if (!clientGone) res.write("data: " + JSON.stringify(obj) + "\n\n"); };
  const decoder = new TextDecoder();
  let buf = "";
  let sentAny = false;
  let blocked = false;

  const handleLine = (line) => {
    if (!line.startsWith("data:")) return;
    const raw = line.slice(5).trim();
    if (!raw || raw === "[DONE]") return;
    let j;
    try { j = JSON.parse(raw); } catch (e) { return; }
    if (j.promptFeedback && j.promptFeedback.blockReason) blocked = true;
    const cand = j.candidates && j.candidates[0];
    if (!cand) return;
    const parts = (cand.content && cand.content.parts) || [];
    for (const p of parts) {
      if (p.text && !p.thought) { sentAny = true; send({ t: p.text }); }
    }
    if (cand.finishReason === "SAFETY" || cand.finishReason === "PROHIBITED_CONTENT") blocked = true;
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        handleLine(buf.slice(0, i).replace(/\r$/, ""));
        buf = buf.slice(i + 1);
      }
    }
    if (buf) handleLine(buf.replace(/\r$/, ""));
    if (!sentAny) {
      send({ t: blocked
        ? "দুঃখিত, এই প্রশ্নের উত্তর আমি দিতে পারছি না। অন্যভাবে জিজ্ঞেস করো।"
        : "দুঃখিত, উত্তর খুঁজে পাইনি। আবার বলো?" });
    }
    send({ done: true });
  } catch (err) {
    if (!clientGone) { console.error("Stream failed", err); send({ error: "উত্তর আসতে আসতে থেমে গেছে। আবার চেষ্টা করো।" }); }
  }
  if (!clientGone) res.end();
};

module.exports.config = { maxDuration: 60 };
