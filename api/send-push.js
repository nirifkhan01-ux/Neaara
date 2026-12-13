// =====================================================
// NEAARA - PUSH NOTIFICATION SENDER (Firebase FCM HTTP v1)
// Vercel serverless function
//
//   POST /api/send-push
//   header: x-push-secret: <PUSH_WEBHOOK_SECRET>
//   body kinds:
//     { kind:"message", recipient_id, sender_id, conversation_id,
//       message_type, content }
//     { kind:"notification", recipient_id, sender_id,
//       notification_type, post_id }
//     { kind:"ai_reply", recipient_id, content }
//     { kind:"broadcast", recipient_ids:[...], title, body }
//
// Called by Supabase pg_net triggers (see supabase/push-setup.sql).
// No Vercel env vars needed: the webhook secret is verified against
// Supabase (cma_app_secrets) and the Firebase service account JSON is
// fetched from there too, gated by the same secret.
// =====================================================

const crypto = require("crypto");

const SUPABASE_URL = "https://kwsermotidmkdhpnesoc.supabase.co";
// Publishable key: public, same one shipped in js/neaara-config.js.
const SUPABASE_KEY = "sb_publishable_e-QRC-OnIUJktvqhWYus5g_pQN1ynb9";
const FCM_PROJECT = "neaara-7f50c";

let cachedToken = null;
let cachedTokenExp = 0;

function base64url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

let cachedServiceAccount = null;

async function getAccessToken(secret) {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedTokenExp > now + 60) return cachedToken;

  if (!cachedServiceAccount) {
    const raw = await rpc("cma_get_app_secret", {
      p_secret: secret,
      p_key: "firebase_service_account",
    });
    cachedServiceAccount = JSON.parse(raw || "{}");
  }
  const sa = cachedServiceAccount;
  if (!sa.client_email || !sa.private_key) {
    throw new Error("firebase service account secret missing");
  }

  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );
  const unsigned = `${header}.${claims}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  const signature = signer
    .sign(sa.private_key)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  const jwt = `${unsigned}.${signature}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body:
      "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer" +
      `&assertion=${jwt}`,
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(`FCM auth failed: ${res.status}`);
  }
  cachedToken = data.access_token;
  cachedTokenExp = now + (data.expires_in || 3600);
  return cachedToken;
}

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
  if (!res.ok) throw new Error(`RPC ${name} failed: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

async function sendToToken(accessToken, token, title, body, data) {
  const res = await fetch(
    `https://fcm.googleapis.com/v1/projects/${FCM_PROJECT}/messages:send`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        message: {
          token,
          notification: { title, body },
          data: data || {},
          android: {
            priority: "high",
            notification: {
              channel_id: "neaara_default",
              sound: "default",
            },
          },
        },
      }),
    }
  );
  if (res.ok) return { ok: true };
  const text = await res.text();
  const dead =
    text.includes("UNREGISTERED") || text.includes("INVALID_ARGUMENT");
  return { ok: false, dead, status: res.status, text: text.slice(0, 300) };
}

function messageBody(payload) {
  const type = payload.message_type || "text";
  if (type === "image") return "📷 Photo";
  if (type === "video") return "🎥 Video";
  if (type === "audio" || type === "voice") return "🎤 Voice message";
  if (type === "file") return "📎 File";
  const text = String(payload.content || "").trim();
  return text ? text.slice(0, 140) : "New message";
}

function notificationBody(type, senderName) {
  const map = {
    reaction: `${senderName} reacted to your post.`,
    comment_reaction: `${senderName} reacted to your comment.`,
    comment: `${senderName} commented on your post.`,
    reply: `${senderName} replied to a comment.`,
    friend_request: `${senderName} sent you a friend request.`,
    friend_accept: `${senderName} accepted your friend request.`,
  };
  return map[type] || "You have a new notification.";
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "POST only" });
  }
  const secret = String(req.headers["x-push-secret"] || "");
  if (!secret) {
    return res.status(401).json({ error: "unauthorized" });
  }
  const verified = await rpc("cma_verify_push_secret", {
    p_secret: secret,
  }).catch(() => false);
  if (verified !== true) {
    return res.status(401).json({ error: "unauthorized" });
  }

  const payload = req.body || {};
  try {
    const jobs = [];

    if (payload.kind === "broadcast") {
      const ids = Array.isArray(payload.recipient_ids)
        ? payload.recipient_ids
        : [];
      for (const id of ids) {
        jobs.push({
          recipient_id: id,
          sender_id: null,
          title: String(payload.title || "Neaara"),
          body: String(payload.body || ""),
          data: { kind: "broadcast" },
        });
      }
    } else if (payload.kind === "ai_reply") {
      jobs.push({
        recipient_id: payload.recipient_id,
        sender_id: null,
        title: "Neaara AI",
        body: String(payload.content || "").slice(0, 140),
        data: { kind: "ai_reply" },
      });
    } else if (payload.kind === "message") {
      jobs.push({
        recipient_id: payload.recipient_id,
        sender_id: payload.sender_id,
        title: null, // sender name
        body: messageBody(payload),
        data: {
          kind: "message",
          conversation_id: String(payload.conversation_id || ""),
          sender_id: String(payload.sender_id || ""),
        },
      });
    } else if (payload.kind === "notification") {
      jobs.push({
        recipient_id: payload.recipient_id,
        sender_id: payload.sender_id,
        title: "Neaara",
        body: null, // built from sender name
        notification_type: payload.notification_type,
        data: {
          kind: "notification",
          sender_id: String(payload.sender_id || ""),
          notification_type: String(payload.notification_type || ""),
          post_id: String(payload.post_id || ""),
        },
      });
    } else {
      return res.status(400).json({ error: "unknown kind" });
    }

    const accessToken = await getAccessToken(secret);
    let sent = 0;
    const deadTokens = [];

    for (const job of jobs) {
      if (!job.recipient_id) continue;
      const ctx = await rpc("cma_push_context", {
        p_secret: secret,
        p_recipient: job.recipient_id,
        p_sender: job.sender_id,
      });
      if (!ctx || ctx.error) continue;
      const senderName = ctx.sender_name || "Neaara";
      const title = job.title || senderName;
      const body =
        job.body ||
        notificationBody(job.notification_type, senderName);
      for (const token of ctx.tokens || []) {
        const result = await sendToToken(
          accessToken,
          token,
          title,
          body,
          job.data
        );
        if (result.ok) sent += 1;
        else if (result.dead) deadTokens.push(token);
      }
    }

    if (deadTokens.length) {
      await rpc("cma_push_prune", {
        p_secret: secret,
        p_tokens: deadTokens,
      }).catch(() => {});
    }

    return res.status(200).json({ ok: true, sent });
  } catch (err) {
    console.error("send-push error:", err.message);
    return res.status(500).json({ error: "send failed" });
  }
};
