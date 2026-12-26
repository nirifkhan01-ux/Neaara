// =====================================================
// NEAARA - SERVER-SIDE LOGIN  (2026-12-26)
//   POST /api/login  body: { loginId, password }
//   reply: { access_token, refresh_token, user } ba { error }
//
// Keno: age browser username -> email RPC (get_email_for_username)
// call korto, tai login charai keu username diye onner email ber
// korte parto. Ekhon lookup server-e hoy, email browser-e jay na,
// ar bhul username/password-e eki generic error ashe (account
// ache kina bujha jay na).
//
// Env (Vercel):
//   SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY (optional override;
//     default frontend-er public config, secret na)
//   SUPABASE_SERVICE_ROLE_KEY (optional, SECRET — shudhu Vercel env-e)
//     Set thakle email lookup service role diye hobe. Tokhon live DB-te
//     supabase/fix-email-rpc-2026-12-26.sql chaliye anon grant soriye
//     dile RPC-ta puropuri bondho hoye jabe, login tokhono cholbe.
//     Set na thakle lookup publishable key diye hobe (ager moto),
//     login cholbe kintu RPC anon grant sorano jabe na.
// =====================================================

const SUPABASE_URL =
  process.env.SUPABASE_URL || "https://kwsermotidmkdhpnesoc.supabase.co";
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_e-QRC-OnIUJktvqhWYus5g_pQN1ynb9"; // public key
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

// Brute-force atkate IP rate limit (per instance, best effort).
const PER_MIN = 10;
const PER_DAY = 100;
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
  return m.length > PER_MIN || count > PER_DAY;
}

function originOk(req) {
  const origin = req.headers["origin"];
  if (!origin) return true;
  try {
    const host = new URL(origin).host;
    const self = String(
      req.headers["x-forwarded-host"] || req.headers["host"] || ""
    );
    return (
      host === self || host === "localhost" || host.startsWith("localhost:")
    );
  } catch (e) {
    return false;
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
  if (!originOk(req)) return json(403, { error: "Forbidden" });

  const ip = String(
    req.headers["x-forwarded-for"] ||
      (req.socket && req.socket.remoteAddress) ||
      "unknown"
  )
    .split(",")[0]
    .trim();
  if (limited(ip)) {
    return json(429, {
      error: "Onekbar try korecho. Ektu pore abar try koro."
    });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch (e) { body = {}; }
  }
  body = body || {};
  const loginId = String(body.loginId || "").trim();
  const password = String(body.password || "");
  if (!loginId || !password || loginId.length > 200 || password.length > 500) {
    return json(400, { error: "Username ar password dao." });
  }

  const genericFail = () =>
    json(401, { error: "Username ba password bhul. Abar check kore try koro." });

  try {
    // Username hole email server-e ber koro, browser-e pathaba na.
    let email = loginId;
    if (!loginId.includes("@")) {
      const lookupKey = SERVICE_ROLE_KEY || PUBLISHABLE_KEY;
      const rpc = await fetch(
        SUPABASE_URL + "/rest/v1/rpc/get_email_for_username",
        {
          method: "POST",
          headers: {
            apikey: lookupKey,
            Authorization: "Bearer " + lookupKey,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ p_username: loginId.toLowerCase() }),
          signal: AbortSignal.timeout(8000)
        }
      );
      if (!rpc.ok) return genericFail();
      email = await rpc.json().catch(() => null);
      if (!email || typeof email !== "string") return genericFail();
    }

    const auth = await fetch(
      SUPABASE_URL + "/auth/v1/token?grant_type=password",
      {
        method: "POST",
        headers: {
          apikey: PUBLISHABLE_KEY,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(10000)
      }
    );
    const data = await auth.json().catch(() => null);
    if (!auth.ok || !data || !data.access_token) return genericFail();

    return json(200, {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_in: data.expires_in,
      user: data.user
        ? { id: data.user.id, email: data.user.email }
        : null
    });
  } catch (err) {
    console.error("Login failed", err);
    return json(502, { error: "Login kora jacche na — abar try koro." });
  }
};

module.exports.config = { maxDuration: 15 };
