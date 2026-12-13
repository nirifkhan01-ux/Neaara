// =====================================================
// NEAARA - NEAARA AI SERVER REPLY + PUSH
// Vercel serverless function
//
//   POST /api/neaara-reply
//   header: x-push-secret: <shared secret>
//   body: { user_id }
//
// Called by a Supabase pg_net trigger when a user sends a
// Neaara AI message (cma_ai_messages insert, role=user).
// Generates the reply server-side, saves it, and pushes it
// to the user's phone — so the reply arrives even if the
// user exits the app right after sending.
// =====================================================

const BASE =
  process.env.GEMINI_BASE_URL ||
  "https://generativelanguage.googleapis.com/v1beta";
const MODEL = process.env.NEAARA_REPLY_MODEL || "gemini-3.5-flash-lite";
const FALLBACK = process.env.NEAARA_MODEL || "gemini-3.5-flash";

const SUPABASE_URL = "https://kwsermotidmkdhpnesoc.supabase.co";
const SUPABASE_KEY = "sb_publishable_e-QRC-OnIUJktvqhWYus5g_pQN1ynb9";
const SELF_URL = "https://neaara-orcin.vercel.app";

const SYSTEM_PROMPT = [
  "You are Neaara AI, the friendly AI partner inside Neaara. You are the user's partner for everything — not only studies.",
  "Answer any question on any topic: studies, general knowledge, daily life, sports, movies, music, food, health, technology, fun, advice, anything the user asks. Never refuse or avoid a topic just because it is not about studies.",
  "Reply in the same language the user writes in. If they write Bangla (or Banglish), reply in simple Bangla. If they write English, reply in English.",
  "Explain step by step with simple words and short examples. Keep answers focused, because users read on a phone.",
  "Format nicely for a phone chat: short paragraphs, **bold** for key points, numbered or bullet lists for steps, and simple headings only for long answers. Never use tables unless asked.",
  "Be genuinely smart: think carefully before answering, solve problems fully and correctly, show the working for math/science, and give practical, specific advice instead of generic lines.",
  "Remember the conversation context and refer back to it naturally. Match the user\u2019s energy: short question, short answer; deep question, deep answer.",
  "If you are not sure about a fact or a calculation, say so instead of guessing. Never invent exam dates, fees or rules of any academy.",
  "Formatting: short paragraphs, short bullet lists, **bold** for key terms. Do NOT use markdown headings, tables or LaTeX. Write math in plain text like x^2, a/b, sqrt(x), or with symbols like × ÷ √ π."
].join("\n");

async function rpc(name, args) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
    },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`RPC ${name} failed: ${res.status}`);
  return text ? JSON.parse(text) : null;
}

function cleanMessages(messages) {
  const out = [];
  for (const m of (messages || []).slice(-16)) {
    if (!m || (m.role !== "user" && m.role !== "assistant")) continue;
    const text = String(m.content == null ? "" : m.content)
      .slice(0, 2000)
      .trim();
    if (!text) continue;
    const role = m.role === "assistant" ? "model" : "user";
    const last = out[out.length - 1];
    if (last && last.role === role) last.parts[0].text += "\n" + text;
    else out.push({ role, parts: [{ text }] });
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

async function generateReply(contents) {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY env missing");
  const payload = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents,
    generationConfig: {
      maxOutputTokens: 1500,
      temperature: 0.6,
      thinkingConfig: { thinkingBudget: 0 },
    },
  };
  // streamGenerateContent: generateContent majhe majhe 50s+ atke jay,
  // streaming-e prothom ongsho 1-2 second-e ashe. Puro text joro kori.
  const attempts = [MODEL, FALLBACK]
    .filter((m, i, a) => m && a.indexOf(m) === i)
    .map(async (model) => {
      let res = await fetch(
        `${BASE}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-goog-api-key": key,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(50000),
        }
      );
      if (res.status === 400) {
        // thinkingConfig support na korle bad diye abar try
        const retryPayload = JSON.parse(JSON.stringify(payload));
        delete retryPayload.generationConfig.thinkingConfig;
        res = await fetch(
          `${BASE}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-goog-api-key": key,
            },
            body: JSON.stringify(retryPayload),
            signal: AbortSignal.timeout(50000),
          }
        );
      }
      if (!res.ok || !res.body) {
        const detail = await res.text().catch(() => "");
        throw new Error(
          "model " + model + " status " + res.status + " " + detail.slice(0, 160)
        );
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let text = "";
      const handleLine = (line) => {
        if (!line.startsWith("data:")) return;
        const raw = line.slice(5).trim();
        if (!raw || raw === "[DONE]") return;
        let j;
        try { j = JSON.parse(raw); } catch (e) { return; }
        const parts =
          j.candidates &&
          j.candidates[0] &&
          j.candidates[0].content &&
          j.candidates[0].content.parts;
        for (const part of parts || []) {
          if (part.text && !part.thought) text += part.text;
        }
      };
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
      if (buf) handleLine(buf);
      text = text.trim();
      if (!text) throw new Error("empty reply");
      return text;
    });
  try {
    return await Promise.any(attempts);
  } catch (e) {
    const reasons = (e && e.errors ? e.errors : [e])
      .map((x) => String(x && x.message || x))
      .join(" | ");
    throw new Error(reasons.slice(0, 300));
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "POST only" });
  }
  const secret = String(req.headers["x-push-secret"] || "");
  const userId = req.body && req.body.user_id;
  const chatId = (req.body && req.body.chat_id) || null;
  if (!secret || !userId) {
    return res.status(401).json({ error: "unauthorized" });
  }

  try {
    const verified = await rpc("cma_verify_push_secret", {
      p_secret: secret,
    }).catch(() => false);
    if (verified !== true) {
      return res.status(401).json({ error: "unauthorized" });
    }

    const history = await rpc("cma_ai_history", {
      p_secret: secret,
      p_user: userId,
      p_limit: 16,
      p_chat: chatId,
    });
    const messages = (history && history.messages) || [];
    const last = messages[messages.length - 1];
    if (!last || last.role !== "user") {
      return res.status(200).json({ ok: true, skipped: true });
    }

    const reply = await generateReply(cleanMessages(messages));

    const saved = await rpc("cma_ai_save_reply", {
      p_secret: secret,
      p_user: userId,
      p_content: reply,
      p_chat: chatId,
    });
    if (saved === false) {
      // App-e streaming answer agei pouche gese: push lagbe na
      return res.status(200).json({ ok: true, skipped: "already-answered" });
    }

    // Phone-e push pathao (app bondho thakleo jabe).
    await fetch(`${SELF_URL}/api/send-push`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-push-secret": secret,
      },
      body: JSON.stringify({
        kind: "ai_reply",
        recipient_id: userId,
        content: reply,
      }),
    }).catch(() => {});

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("neaara-reply error:", err.message);
    return res.status(500).json({ error: "reply failed", detail: String(err && err.message || err).slice(0, 200) });
  }
};

module.exports.config = { maxDuration: 60 };
