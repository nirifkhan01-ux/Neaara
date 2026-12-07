# Neaara — Community-only app (build)

**Neaara is a separate website from CMA.** Community only — no Home, Exam,
Ranking, Guide, Video, Live Class, no "Change Maker Academy" / "CMA"
user-facing text anywhere. Main page = the Community feed. Neaara AI lives
inside Community, in Messages, as a pinned conversation. Account lives
inside Community, in the profile section. First entry without a login shows
sign up / sign in right there on the Community page. Brand: purple
`#7C3AED`, app name "Neaara", AI name "Neaara AI".

Built from the old CMA site v1.0.177 (`~/workspace/cma-rebuild-v2/source/`,
read-only reference — never modified). Internal identifiers were kept
unchanged on purpose (`cmaSupabase`, `cma-` classes/IDs, `CMACommunity*`
globals, `cma:navigate` events, `cma-online` channel, `cma_community_*`
tables, `community-media` bucket) — only user-facing copy was renamed.

## Files (22, ~1.4 MB)

| File | Size | What it is |
|---|---|---|
| `index.html` | 2.5 KB | Minimal shell: title "Neaara", theme-color `#7C3AED`, manifest + icon links, `#pageContent` root, script tags (defer). No service worker. |
| `manifest.webmanifest` | 571 B | PWA manifest: name/short_name "Neaara", theme `#7C3AED`, icons → `android-app/assets/icon.png` (relative paths, sub-path safe), start_url `./`. |
| `vercel.json` | 78 B | Only `api/neaara.js` maxDuration 30. |
| `android-app/assets/icon.png` | 659 KB | The purple/blue "N" logo (1024×1024). |
| `css/style.css` | 48 KB | Skeleton (`.cma-sk-*`) + slide (`.cma-anim-*`) classes + redeem option styles. Carried verbatim. |
| `css/cma-community-design.css` | 59 KB | Community design system, recolored red → purple (`--cma-green` etc. → `#7C3AED` family, light + dark). Plus a Neaara section at the end (`.cma-msg-ai-badge`). |
| `js/theme.js` | 1.4 KB | Light/dark toggle. Key `neaaraTheme`, event `neaara-theme-change`, light theme-color `#7C3AED`. |
| `js/neaara-config.js` | 2.7 KB | **THE ONE Supabase config.** Now points at the NEW project (`kwsermotidmkdhpnesoc`) — switched 2026-12-07 after the tables were created. Never paste a secret/service-role key. |
| `js/neaara-router.js` | 27 KB | Community-only router. Default route (no `?page=`) → Community. Loads the 8 community modules in order, lazy-loads messaging + AI core. Login gate (logged out → login page). `?page=account` → profile if logged in, else login. Old `?page=demo-ai`/`?page=nexa` → Messages. No `#homePage` dependency, no SW/load-guard. |
| `js/account.js` | 27 KB | Sign up / log in / account / redeem pages ("Log in to Neaara", "Create your Neaara account"). Username+password login via RPC `get_email_for_username`; sign-up with username regex + DOB. Push bell REMOVED (push not carried). Redeem earn list has no Exam/Video lines. |
| `js/points.js` | 22 KB | `window.CMAPoints` — post +20, comment +10 via RPC `claim_points` only; redeem min 500, rate 10 points = ৳1, via RPC `request_redeem`. Exam/video claim code is dormant (never called — navigation.js / cma-video not carried). |
| `js/neaara-ai-core.js` | 8.8 KB | Headless Neaara AI helper (no UI). `window.NeaaraAI = {loadMessages, saveMessages, getLastMessage, clearMessages, send, stop, isSending}`. localStorage key `neaaraAiChats` (fresh, never reads old `cmaNexaChats`). POSTs `/api/neaara`, SSE `{"t"}` chunks. Photo → 1280 JPEG q0.82 + 150px thumb. History 16, cap 60 msgs. |
| `js/cma-community/cma-community-core.js` | 25 KB | Core: db, `community-media` bucket, session, presence (`cma-online`), notices, photo viewer, video compress. |
| `js/cma-community/cma-community-feed.js` | 162 KB | Home feed, stories, Reels, composer, Create Post screen, post cards, reactions, comments. Title is now a single "Neaara" span. |
| `js/cma-community/cma-community-main.js` | 33 KB | Feed orchestration: load/create/update/delete posts. |
| `js/cma-community/cma-community-messaging.js` | 143 KB | Messages (inbox, chat, calls, themes, nicknames). **Neaara AI patched in:** pinned AI row at the top of the inbox (logo avatar, "AI" badge, "Always here to help"), AI thread loads from local store, no DB/realtime/seen/RPC for AI, no call/menu/mic buttons on the AI thread, photo-only attachments, streaming via `NeaaraAI.send` with a temp bubble + 150 ms paint throttle, stop-on-tap while streaming. |
| `js/cma-community/cma-community-profile.js` | 61 KB | Profile page + **Account section** (own profile only, after Personal Information): Points balance (live via `CMAPoints`), Email, buttons — Redeem points / Day-Night / Logout. |
| `js/cma-community/cma-community-friends.js` | 17 KB | Friends list / requests. |
| `js/cma-community/cma-community-search.js` | 21 KB | Search people / posts. |
| `js/cma-community/cma-community-notifications.js` | 14 KB | Notifications list. |
| `js/cma-community/cma-community-creator.js` | 26 KB | Creator Panel (role-gated publishing). The Ranking-gift Creator fallback is dormant — it fails silently if `cma_ranking_gifts` does not exist (Neaara has no Ranking). |
| `api/neaara.js` | 11 KB | Vercel serverless `POST /api/neaara` (renamed from `api/nexa.js`). Gemini streaming, system prompt = "You are Neaara AI…". Env: `GEMINI_API_KEY` (required), `NEAARA_MODEL` / `NEAARA_FALLBACK_MODEL` (optional). Must deploy in the SAME Vercel project as the frontend (frontend calls relative `/api/neaara`). |

## Verification (done 2026-12-07)

1. **node --check on every JS file: PASS (16/16).**
2. **Local serve + curl: PASS (22/22 URLs, all 200)** — `python3 -m http.server` on the build dir; index.html + every CSS/JS/API/manifest/icon it references resolves.
3. **Leftover greps:** "Change Maker Academy" = 0. "Nexa"/"NEXA" = 2, both intentional and not visible text — a comment `// OLD NEXA AI LINKS …` and the old-link redirect `if (page === "demo-ai" || page === "nexa")` that sends old Nexa links to Messages. `cmaNexaChats` = 0. "CMA" as a word = 0 in visible text (only `cma-` identifiers + one comment, reworded). No `api/nexa` references left.
4. **Not executed:** the JS was never run — verification is parse-only + static serving. First real run happens on the phone / after deploy.

## Supabase — what the NEW project needs

Point `js/neaara-config.js` at the new project (ref `kwsermotidmkdhpnesoc`):
change the URL + publishable key constants (header comment explains it).
**Do NOT create tables or touch any project from this build — the list below
is for the setup step.**

Tables (all `cma_*` names kept — internal names, never shown to users):
- Community: `cma_community_profiles`, `cma_community_posts`,
  `cma_community_comments`, `cma_community_reactions`,
  `cma_community_comment_reactions`, `cma_stories`, `cma_story_views`,
  `cma_community_private_info`, `cma_community_friendships`,
  `cma_conversations`, `cma_conversation_participants`, `cma_messages`,
  `cma_msg_reactions`, `cma_chat_settings`, `cma_chat_themes`,
  `community_creator_roles`
- Points: `cma_point_settings`, `cma_point_ledger`, `cma_point_claims`,
  `cma_point_redeems`
- RPCs: `claim_points`, `request_redeem`, `decide_redeem`,
  `get_email_for_username`, `check_username_available`,
  `cma_mark_messages`, `cma_get_reactions`, `cma_react`,
  `cma_edit_message`, `cma_delete_message`,
  `cma_start_direct_conversation`
- Storage buckets: `community-media` (post/story/avatar/cover; allow
  image/jpeg, image/png, image/webp **and** video/mp4, video/webm,
  video/quicktime — the old project broke video posts by missing the video
  MIME types; 50 MB limit), `cma-chat-files` (chat attachments)
- Auth: signUp with metadata full_name / username / date_of_birth,
  signInWithPassword, signOut, getUser, getSession, onAuthStateChange,
  updateUser.
- Source SQL files (reference only): `~/workspace/cma-rebuild-v2/source/supabase/`
  — points-setup.sql, community-stories-setup.sql,
  community-reels-setup.sql, comment-reactions-setup.sql,
  point-settings-setup.sql, username-setup.sql, multi-role-setup.sql,
  active-tracking-setup.sql, conversation-delete-policy-setup.sql, etc.
  (tables were created with `create table if not exists`).
- **NOT needed:** `cma_exam_results`, `cma_video_comments`,
  `cma_ranking_gifts`, `cma_course_settings`, `cma_batches`, push tables
  (`push_subscriptions`, `app_broadcasts`, `device_tokens`, `push_log`).

## New-project setup — status 2026-12-07 ~06:33
- Decision (user, 06:25): Neaara goes on the NEW project
  (`kwsermotidmkdhpnesoc`), fully separate. DONE 2026-12-07 06:50:
  SQL run in the dashboard (all 7 sections OK, 22 tables / 13
  functions / 2 buckets verified), config switched to the new URL +
  publishable key.
- `supabase-setup-new-project.sql` (this folder, 1,781 lines, 270
  statements, parse-checked): creates 22 tables, 13 functions, 73
  policies, 2 buckets on a fresh project. Core Community tables were
  reverse-engineered from `js/` (never saved as SQL on the old
  project) — 8 open points marked `-- TODO(verify)` in the file.
- `SUPABASE-SETUP.md`: run-book (dashboard SQL Editor per-section,
  bucket check, key → config, verification, owner admin rows).
- DONE 2026-12-07 06:50: the SQL was run via browser in the new
  project's dashboard SQL Editor (all 7 sections OK, no errors);
  buckets verified in the Storage UI; the new publishable key was
  copied into `js/neaara-config.js`. Old project untouched.
  (Direct execution from this machine was blocked — the Supabase MCP
  connector returns 403 OAuth-only, no supabase CLI, no DB password.)
- Known gaps (see SQL file): Notifications page has no writer (table
  created, stays empty until a writer is built); `last_seen` has no
  writer in this build (no heartbeat carried over); redeem decisions
  need an admin to call `decide_redeem` (no Admin Panel in Neaara);
  `cma-chat-files` SELECT policy only lets the uploader read — the
  other participant likely can't open attachments (first bug to check
  in phone testing).
- Vercel (verified live 06:28): project "neaara" under nirifkhan01-ux
  auto-deploys on push. Build v1 uploaded 06:57 — deploy pending
  verification (a 06:58 check still showed the cached old page).
  `GEMINI_API_KEY` still to be set on the new Vercel project for
  Neaara AI.

## Still to do after this build

1. **Supabase setup on the new project** — DONE 2026-12-07 06:50
   (tables/RPCs/buckets created, config switched to the new project).
2. **Gemini key** — set `GEMINI_API_KEY` on the new Vercel project
   (optionally `NEAARA_MODEL` / `NEAARA_FALLBACK_MODEL`); `api/neaara.js`
   deploys with the frontend.
3. **Upload to `nirifkhan01-ux/Neaara`** — DONE 2026-12-07 06:57
   (build v1, 23 files, 5 commits, repo now 16 commits; index.html
   title verified "Neaara", config verified on the new project).
   Note: the repo's old `api/nexa.js` and other unreferenced old files
   remain (dead code, not loaded by the new index.html) — cleanup is a
   follow-up, not a blocker.
4. **Re-enable GitHub Pages** on the Community-only build.
5. **Phone test checklist:** feed + stories + Reels (full-screen, no white
   strips, tap-pause), Create Post (photo + video), Messages incl. the
   Neaara AI thread (text + photo question, streaming, stop), profile
   Account section (points, email, redeem, theme toggle, logout), auth
   gate on first entry (sign up → in, log out → gate again), dark mode,
   redeem flow end-to-end.
6. **Decisions still open:** redeem requests need an admin decision path
   (`decide_redeem` — currently Admin Panel only); push notifications
   (VAPID/FCM) NOT carried — needs a decision; no service worker carried —
   PWA install works via manifest, offline needs a new SW; no bottom nav
   in v1 (Community topNav is the nav); no settings UI beyond theme toggle
   (notifications/privacy/password change are new build, not extraction).

## Known non-blockers

- The Creator Panel's Ranking-gift fallback is dormant and silent without
  the `cma_ranking_gifts` table.
- `points.js` still contains dormant exam/video claim helpers — never
  called (their callers were not carried). Follow-up cleanup, not a bug.
- `version.json` (CMA APK URL) and `theme-dark.css` (0 community rules)
  were deliberately NOT carried.
