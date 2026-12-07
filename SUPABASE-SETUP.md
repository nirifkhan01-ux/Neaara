# Neaara — New Supabase Project Setup (run-book)

Project: **kwsermotidmkdhpnesoc** (org 'Neara') — the NEW project.
Old project (egldvxcwtdpqbjreojsq) is NOT touched. No CMA data in Neaara.

## What this is

`supabase-setup-new-project.sql` (this folder) creates everything Neaara
needs on the fresh project: Community tables + RLS, Points tables + RPCs,
messaging RPCs, username/login RPCs, storage buckets + storage policies.
It was reverse-engineered from the Neaara app code (`js/`) plus the saved
setup files in `~/workspace/cma-rebuild-v2/source/supabase/` — the core
Community tables were never saved as SQL on the old project, so their
columns come from what the code selects/inserts/updates. Anything the
code did not pin down is marked `-- TODO(verify)` in the SQL file.

NOT in the file (Neaara does not need them): exam / video comments /
ranking gifts / courses / push tables, guide tables, click history,
OMR, fees, or the old owner's role rows.

## Step 1 — Run the SQL (needs the user's Supabase sign-in)

1. Sign in to Supabase with the **NEW account** (the 'Neara' org one —
   NOT the old gamec7145 account). Open the new project:
   https://supabase.com/dashboard/project/kwsermotidmkdhpnesoc
2. Left menu → **SQL Editor** → **New query**.
3. Open `supabase-setup-new-project.sql`, copy **one numbered section
   at a time** (Section 1, then 2, ...), paste, press **Run**.
   The file is idempotent (`IF NOT EXISTS` / `DROP ... IF EXISTS` /
   `CREATE OR REPLACE`), so a failed section can be fixed and re-run
   without harming the sections that already succeeded.
4. If a section errors: stop, read the error, fix only that section
   (usually a missing table the section depends on — run the earlier
   section first), re-run it. Do NOT run the whole file in one go on
   the first attempt — the editor's statement splitting is safer per
   section.

## Step 2 — Check the buckets (Dashboard → Storage)

After the SQL runs, open **Storage** and confirm both buckets exist:
- `community-media` — Public ON, 50 MB limit, MIME types:
  image/jpeg, image/png, image/webp, video/mp4, video/webm,
  video/quicktime (video types are REQUIRED — the old project broke
  video posts by missing them).
- `cma-chat-files` — Public OFF (private), 50 MB limit, MIME types:
  image/jpeg, image/png, image/webp, video/mp4, video/webm,
  video/quicktime, application/pdf.
If a bucket is missing, create it by hand with exactly these settings.

## Step 3 — Publishable key → app config

1. Dashboard → **Settings → API** → copy the **Publishable key**
   (public by design — it is meant to ship in the app).
2. In `js/neaara-config.js`, change the two constants to:
   - URL: `https://kwsermotidmkdhpnesoc.supabase.co`
   - Publishable key: the new key just copied.
   NEVER paste the secret / service-role key anywhere.
3. Run `node --check js/neaara-config.js`.

## Step 4 — Verify (SQL Editor, after Step 1)

Run the verification queries at the end of the SQL file (Section 7).
Expected: all Community tables (`cma_community_*`, `cma_conversations`,
`cma_messages`, `cma_stories`, `community_creator_roles`, `cma_admin_users`),
all Points tables (`cma_point_*`), all RPCs (`claim_points`,
`request_redeem`, `decide_redeem`, `check_username_available`,
`get_email_for_username`, `cma_mark_messages`, `cma_react`,
`cma_get_reactions`, `cma_edit_message`, `cma_delete_message`,
`cma_start_direct_conversation`), both buckets.

## Step 5 — Admin rows (owner, by hand, after first sign-up)

The new project starts with NO users and NO admins. After the owner
signs up in the Neaara app once, add their id in the dashboard:
- `cma_admin_users`: insert one row with their `user_id` (redeem
  decisions + admin reads need this).
- `community_creator_roles`: insert rows `(user_id, 'admin')`,
  `(user_id, 'creator')` for the owner (Creator Panel needs this).
Get the `user_id` from **Authentication → Users** (click the user →
  copy the UUID). Do NOT reuse the old project's owner id — the new
  project's users have different ids.

## After this

- Upload the build to `nirifkhan01-ux/Neaara` (browser web-UI) and
  re-enable GitHub Pages on the Community-only build.
- Full live incl. Neaara AI needs the NEW Vercel project +
  `GEMINI_API_KEY` (Pages is static — `api/neaara.js` does not run there).
- Phone test: sign up → feed → post → story → Reel → Messages
  (incl. the Neaara AI thread) → profile Account section → redeem.
