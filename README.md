# Neaara — Community app

Neaara ekta **community-only social app**: feed post, stories, reels/video,
comments, reactions, friends, search, notifications, private messaging,
Neaara AI chat (Gemini), points/redeem, push notification, PWA install,
ar Capacitor Android APK. Vanilla JS, framework/build step nai — static
frontend + Vercel serverless function + Supabase (Auth/DB/Storage).

- **Live:** https://neaara-orcin.vercel.app
  (`neaara.vercel.app` Neaara-r na, onno manusher site — share-e bhul koro na)
- **Repo:** `nirifkhan01-ux/Neaara`, production branch `main`, push dile
  Vercel auto deploy kore.
- **Supabase:** project `Neara` (ref `kwsermotidmkdhpnesoc`,
  ap-southeast-1). Frontend config ek jaygay: `js/neaara-config.js`
  (publishable key public, secret/service-role key kokhono repo-te na).
- Internal identifier-e purono `cma_` naam onek jaygay ache
  (`cmaSupabase`, `cma-` class, `cma_community_*` table) — user dekhe na,
  ichcha korei bodlano hoy nai. User-facing lekha shob Neaara.
- **Admin panel nai** (user-er decision, 2026-12-26). Points redeem
  approve (`decide_redeem`) UI diye kora jay na.

## Structure

| Path | Ki ache |
|---|---|
| `index.html` | Shell: title "Neaara", theme-color `#FFFFFF` (dark-e `#0E1A36`), manifest, pinned Supabase CDN, script tag. |
| `manifest.webmanifest` / `sw.js` | PWA: standalone, network-first service worker, offline shell, notun deploy-e auto update. |
| `js/neaara-router.js` | Community-only router + login gate, module lazy-load. |
| `js/account.js` | Sign up / login / account / redeem. Login server-side `POST /api/login` diye. |
| `js/neaara-ai-core.js` | Neaara AI headless logic (Messages thread), streaming + photo. |
| `js/cma-community/` | Feed, messaging, profile, video/reels, search, friends, notifications, menu, sounds, creator. |
| `js/points.js` | Points earn/redeem RPC client. |
| `js/neaara-push.js`, `js/neaara-install.js` | Push notification, PWA/APK install + version check. |
| `api/neaara.js` | Neaara AI (Gemini streaming). **Login lagbe:** Supabase session token verify hoy, per-user + per-IP rate limit. Env: `GEMINI_API_KEY`. |
| `api/login.js` | Server-side username/email login. Username→email lookup browser-e hoy na. |
| `api/neaara-reply.js`, `api/send-push.js` | AI auto-reply + FCM push webhook, `x-push-secret` diye protected. |
| `supabase/` | SQL setup/migration file. `supabase-setup-new-project.sql` fresh project bananor full setup. |
| `android-app/` | Capacitor config (appId `com.neaara.app`, live URL load kore), native plugin, icon/splash, shared **debug** keystore (test APK signature stable rakhar jonno; release keystore shudhu GitHub Secrets-e). |
| `downloads/neaara.apk` | Site theke download howa APK — ichcha korei tracked (`.gitignore`-e exception ache). |
| `version.json` | APK version + `webBuild` (bodle client cache clear + refresh hoy). |
| `.github/workflows/` | Debug APK + release AAB/APK build (manual trigger). Release-e 4 ta `ANDROID_KEYSTORE_*` secret lage. |

## Env vars (Vercel)

- `GEMINI_API_KEY` (required, Neaara AI)
- `NEAARA_MODEL` / `NEAARA_FALLBACK_MODEL` (optional)
- `SUPABASE_SERVICE_ROLE_KEY` (optional kintu recommended, SECRET):
  set thakle `/api/login` email lookup service role diye kore, tarpor
  `supabase/fix-email-rpc-2026-12-26.sql` chaliye
  `get_email_for_username` RPC-r anon grant sorano jabe.
- `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` (optional override)

## Security notes

- Frontend-e shudhu Supabase publishable key. Gemini/service-role key
  shudhu Vercel env-e.
- Neaara AI login chara call kora jay na (401), quota bache.
- Login error generic: account ache kina bujha jay na.
- User content render-e `esc()`/`escapeHTML()` use hoy; notun
  `innerHTML`-e user data bosale obosshoi escape korba.
- Supabase JS CDN version pin kora (`@2.121.0`) — update korte chaile
  index.html + sw.js duitai bodle test korba.

## Setup / history

- Fresh Supabase project: `SUPABASE-SETUP.md` run-book +
  `supabase-setup-new-project.sql` (22 table, RLS, 2 bucket:
  `community-media`, `cma-chat-files`).
- Neaara alada project hishebe shuru 2026-12-07; push/PWA/APK/AI
  multi-chat pore add hoise. Audit + fix report repo-r baire
  workspace-e thake.
