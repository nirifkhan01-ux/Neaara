-- ============================================================
-- NEAARA — SUPABASE SETUP FOR A FRESH PROJECT
-- Project ref: kwsermotidmkdhpnesoc
-- ============================================================
-- FRESH PROJECT ONLY. Do NOT run this on the old CMA project
-- (egldvxcwtdpqbjreojsq) or any project that already has CMA data.
-- Run the sections IN ORDER (1 -> 7). Each section is idempotent
-- and can be re-run on its own: CREATE TABLE IF NOT EXISTS,
-- DROP POLICY IF EXISTS before CREATE POLICY, CREATE OR REPLACE
-- FUNCTION, ON CONFLICT DO NOTHING for seeds.
-- Paste one section at a time into the Supabase Dashboard
-- SQL Editor and run it before pasting the next.
--
-- Neaara-only: Community + points + messaging. NO exam, video,
-- ranking, course, guide, or push tables/RPCs are created here.
-- Deliberately NOT included (see also the notes in each section):
--   cma_video_comments, cma_exam_results, cma_ranking_gifts,
--   cma_gift_claims, cma_batches, cma_course_settings,
--   cma_course_codes, push tables (push_subscriptions,
--   app_broadcasts, device_tokens, push_log), cma_click_events,
--   cma_omr_results, cma_fee_payments, guide tables.
-- The old owner-all-roles-setup.sql is NOT included either: it
-- hard-codes one old user id. After running this file, the new
-- owner must insert their own auth user id into BOTH tables
-- via the Dashboard (Table Editor):
--   public.cma_admin_users (user_id) and
--   public.community_creator_roles (user_id, role = 'admin').
-- No key or secret is written anywhere in this file.
--
-- How this file was built: the core Community tables were never
-- saved as SQL on the old project, so sections 2 and 5 were
-- reconstructed from the Neaara app code in
-- ~/workspace/cma-rebuild-v2/neaara/js/ (only columns the code
-- actually selects / inserts / updates / filters / orders by).
-- Anything the code did not settle is marked -- TODO(verify).
-- ============================================================

create extension if not exists pgcrypto;

-- ============================================================
-- SECTION 1 — HELPER / MINIMAL TABLES (first)
-- cma_admin_users is only an admin gate, not a CMA feature.
-- It MUST exist before the points policies/RPCs below, which
-- reference it. It starts EMPTY: the owner adds their own
-- user_id via the Dashboard (see header). No INSERT/UPDATE/
-- DELETE policy: rows are managed from the Dashboard only.
-- ============================================================

create table if not exists public.cma_admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.cma_admin_users enable row level security;

-- Policies below use EXISTS (select ... from cma_admin_users ...),
-- so authenticated users must be able to read this table or every
-- admin check silently returns false.
drop policy if exists "cma_admin_users_select" on public.cma_admin_users;
create policy "cma_admin_users_select" on public.cma_admin_users
  for select using (auth.role() = 'authenticated');

-- ============================================================
-- SECTION 2 — CORE COMMUNITY TABLES (reconstructed from code)
-- Dependency order: profiles/posts/comments first, then the
-- tables that reference them, then messaging, then roles.
-- FKs follow what the code implies. One deliberate exception:
-- cma_community_comments.parent_id has NO cascade — the code
-- (feed.js comment delete) expects a delete to FAIL with 23503
-- when replies exist, and then soft-deletes instead.
-- Columns NOT in this section are added by Section 3 alters:
--   profiles: username, date_of_birth, last_seen
--   posts:    media_type, tagged_user_ids, location
-- ============================================================

-- ---------- 2.1 Profiles ----------
-- Evidence: core.js sync (select user_id,full_name,
-- short_description,institution,avatar_url,username,
-- date_of_birth; upsert onConflict user_id incl. updated_at),
-- main.js profile sync, profile.js (select incl. cover_url,
-- last_seen, mobile_number_is_public, address_is_public;
-- upsert incl. mobile_number_is_public, address_is_public,
-- updated_at; photo update sets avatar_url/cover_url),
-- messaging.js (select user_id,full_name,avatar_url,last_seen),
-- feed/friends/search (select user_id,full_name,avatar_url,
-- short_description,institution,username).
create table if not exists public.cma_community_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  short_description text not null default '',
  institution text not null default '',
  avatar_url text,
  cover_url text,
  mobile_number_is_public boolean not null default false,
  address_is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cma_community_profiles_full_name_idx
  on public.cma_community_profiles (full_name);

-- ---------- 2.2 Posts ----------
-- Evidence: main.js create (insert user_id, content, image_url,
-- media_type, tagged_user_ids, location; select id), feed.js
-- Reels (select * where media_type='video' order created_at
-- desc), main.js loadPosts/loadMyPosts (select * order
-- created_at desc), search.js (select id,user_id,content,
-- image_url,created_at where content ilike), creator.js
-- (select * where post_scope='creator_panel'; insert incl.
-- post_scope='creator_panel'; delete where id + user_id +
-- post_scope), post edit (update content where id + user_id),
-- post delete (delete where id + user_id).
-- post_scope has no default in the code: normal posts insert
-- without it, Creator Panel posts insert 'creator_panel'.
create table if not exists public.cma_community_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content text,
  image_url text,
  post_scope text,
  created_at timestamptz not null default now()
);
create index if not exists cma_community_posts_user_created_idx
  on public.cma_community_posts (user_id, created_at desc);
create index if not exists cma_community_posts_created_idx
  on public.cma_community_posts (created_at desc);

-- ---------- 2.3 Comments ----------
-- Evidence: feed.js (select id,content,created_at,user_id
-- where post_id and parent_id is null order created_at desc;
-- select * where post_id order created_at asc; insert
-- post_id,user_id,parent_id,content; update content,updated_at
-- where id + user_id; delete where id + user_id, with a 23503
-- fallback that soft-deletes by updating content to
-- 'This comment was deleted'). parent_id null = top-level.
create table if not exists public.cma_community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.cma_community_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  parent_id uuid references public.cma_community_comments(id),
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cma_community_comments_post_created_idx
  on public.cma_community_comments (post_id, created_at);
create index if not exists cma_community_comments_parent_idx
  on public.cma_community_comments (parent_id);

-- ---------- 2.4 Post reactions ----------
-- Evidence: feed.js toggle (select id,reaction_type where
-- post_id + user_id; delete/update/insert reaction_type),
-- loadPostReactions (select reaction_type,user_id where
-- post_id). One reaction per user per post (the code reads a
-- single row with maybeSingle and upserts by that logic).
-- Reaction values are the 6 from comment-reactions-setup.sql.
-- created_at mirrors cma_community_comment_reactions.
create table if not exists public.cma_community_reactions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.cma_community_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction_type text not null check (reaction_type in ('like','love','haha','wow','sad','angry')),
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);
create index if not exists cma_community_reactions_post_idx
  on public.cma_community_reactions (post_id);

-- ---------- 2.5 Comment reactions (from comment-reactions-setup.sql, verbatim) ----------
create table if not exists public.cma_community_comment_reactions (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.cma_community_comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction_type text not null check (reaction_type in ('like','love','haha','wow','sad','angry')),
  created_at timestamptz not null default now(),
  unique (comment_id, user_id)
);

-- ---------- 2.6 Stories + story views (from community-stories-setup.sql, verbatim) ----------
create table if not exists public.cma_stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  media_url text not null,
  media_type text not null check (media_type in ('image', 'video')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);
create index if not exists cma_stories_expires_idx
  on public.cma_stories (expires_at);
create index if not exists cma_stories_user_created_idx
  on public.cma_stories (user_id, created_at desc);

create table if not exists public.cma_story_views (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.cma_stories(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  unique (story_id, user_id)
);
create index if not exists cma_story_views_story_idx
  on public.cma_story_views (story_id);

-- ---------- 2.7 Private info ----------
-- Evidence: profile.js (select mobile_number,address where
-- user_id; upsert onConflict user_id incl. mobile_number,
-- address, updated_at). Never shown to other users.
create table if not exists public.cma_community_private_info (
  user_id uuid primary key references auth.users(id) on delete cascade,
  mobile_number text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- 2.8 Friendships ----------
-- Evidence: friends.js (select id,requester_id,addressee_id,
-- status,created_at where requester or addressee = me;
-- insert requester_id,addressee_id,status='pending'; update
-- status='accepted',updated_at where id + addressee_id=me +
-- status='pending'; delete where id), profile.js (select
-- id,requester_id,addressee_id,status with an OR over both
-- directions, limit 1; same insert/update/delete as above;
-- select requester_id,addressee_id where status='accepted'
-- and requester or addressee = profile user).
-- Status values seen in code: 'pending', 'accepted'.
-- Unique is on the ordered pair (requester_id, addressee_id):
-- the code looks up both directions and takes limit 1, so a
-- reverse-direction duplicate row would confuse it, but the
-- code never creates one (it checks before inserting).
-- TODO(verify): if the old project also blocked the reverse
-- direction at the DB level, add a second guard; the app
-- currently relies on the pre-insert lookup.
create table if not exists public.cma_community_friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (requester_id, addressee_id)
);
create index if not exists cma_community_friendships_requester_idx
  on public.cma_community_friendships (requester_id);
create index if not exists cma_community_friendships_addressee_idx
  on public.cma_community_friendships (addressee_id);

-- ---------- 2.9 Conversations ----------
-- Evidence: messaging.js loadInbox (select id,updated_at,
-- conversation_type where id in my memberships, order
-- updated_at desc), send (update updated_at where id),
-- call log (update updated_at where id). The client never
-- inserts a conversation directly — creation goes through
-- the cma_start_direct_conversation RPC (Section 5).
-- conversation_type is only ever selected, never set by the
-- code; 'direct' is the value the RPC writes for 1:1 chats.
-- TODO(verify): conversation_type values / default on the old project.
create table if not exists public.cma_conversations (
  id uuid primary key default gen_random_uuid(),
  conversation_type text not null default 'direct',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cma_conversations_updated_idx
  on public.cma_conversations (updated_at desc);

-- ---------- 2.10 Conversation participants ----------
-- Evidence: messaging.js loadInbox (select conversation_id
-- where user_id=me; select conversation_id,user_id where
-- conversation_id in my conversations), deleteConversation
-- (delete where conversation_id + user_id=me, and the code
-- checks a row was actually deleted — the RLS DELETE policy
-- in Section 2.15 is what makes that work).
create table if not exists public.cma_conversation_participants (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.cma_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (conversation_id, user_id)
);
create index if not exists cma_conversation_participants_user_idx
  on public.cma_conversation_participants (user_id);
create index if not exists cma_conversation_participants_conv_idx
  on public.cma_conversation_participants (conversation_id);

-- ---------- 2.11 Messages ----------
-- Evidence: messaging.js MESSAGE_COLUMNS + loadMessages
-- (id, conversation_id, sender_id, message_type, content,
-- attachment_url, attachment_name, reply_to, status,
-- delivered_at, seen_at, duration, created_at, edited_at,
-- deleted_at), loadInbox select (same list plus file_name
-- instead of the attachment columns), insertMessage (insert
-- conversation_id, sender_id, status, message_type, content,
-- attachment_url/file_url, attachment_name/file_name,
-- reply_to, delivered_at), call log (insert message_type
-- 'call', content = JSON, status 'seen', delivered_at,
-- seen_at, duration), edit fallback (update content,
-- edited_at where id + sender_id=me), delete fallback
-- (update deleted_at, content='', attachment_url=null
-- where id + sender_id=me).
-- message_type values seen: 'text', 'image', 'video',
-- 'file', 'voice', 'call'. status values seen:
-- 'sent', 'delivered', 'seen'. duration is seconds
-- (Number(message.duration), recSeconds / call secs).
-- file_name: the inbox select reads a file_name column, but
-- every write goes through attachment_name (insertMessage
-- renames file_name -> attachment_name). Both columns are
-- kept so the inbox query does not break.
-- TODO(verify): whether file_name is a real legacy column on
-- the old project or only a client-side alias; if the latter,
-- the inbox select would have failed there too.
create table if not exists public.cma_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.cma_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  message_type text not null default 'text',
  content text,
  attachment_url text,
  attachment_name text,
  file_name text,
  reply_to uuid references public.cma_messages(id) on delete set null,
  status text not null default 'sent' check (status in ('sent', 'delivered', 'seen')),
  delivered_at timestamptz,
  seen_at timestamptz,
  duration int not null default 0,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz
);
create index if not exists cma_messages_conversation_created_idx
  on public.cma_messages (conversation_id, created_at);
create index if not exists cma_messages_sender_idx
  on public.cma_messages (sender_id);

-- ---------- 2.12 Message reactions ----------
-- Evidence: messaging.js loadMessages fallback (select
-- message_id,user_id,reaction where conversation_id),
-- setReaction (upsert message_id,conversation_id,user_id,
-- reaction onConflict message_id,user_id; delete where
-- message_id + user_id when the reaction is removed),
-- cma_react / cma_get_reactions RPCs (Section 5).
-- reaction is a free-form emoji string (the user types any
-- emoji), so no check constraint on its values.
create table if not exists public.cma_msg_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.cma_messages(id) on delete cascade,
  conversation_id uuid not null references public.cma_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null,
  created_at timestamptz not null default now(),
  unique (message_id, user_id)
);
create index if not exists cma_msg_reactions_conversation_idx
  on public.cma_msg_reactions (conversation_id);
create index if not exists cma_msg_reactions_message_idx
  on public.cma_msg_reactions (message_id);

-- ---------- 2.13 Chat settings (per user, per conversation) ----------
-- Evidence: messaging.js (select conversation_id,bg_url,
-- reaction,nickname_other,nickname_me where user_id=me;
-- upsert user_id,conversation_id,bg_url,reaction (default
-- emoji),nickname_other,nickname_me onConflict
-- user_id,conversation_id; delete where conversation_id +
-- user_id=me when a conversation is deleted).
create table if not exists public.cma_chat_settings (
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null references public.cma_conversations(id) on delete cascade,
  bg_url text,
  reaction text not null default '👍',
  nickname_other text,
  nickname_me text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, conversation_id)
);
create index if not exists cma_chat_settings_user_idx
  on public.cma_chat_settings (user_id);

-- ---------- 2.14 Chat themes (one shared theme per conversation) ----------
-- Evidence: messaging.js (select conversation_id,bg_url
-- where conversation_id; upsert conversation_id,bg_url,
-- updated_by,updated_at onConflict conversation_id).
create table if not exists public.cma_chat_themes (
  conversation_id uuid primary key references public.cma_conversations(id) on delete cascade,
  bg_url text,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- 2.15 Notifications ----------
-- Evidence: notifications.js ONLY reads/updates — select
-- id,recipient_id,sender_id,post_id,target_user_id,
-- notification_type,is_read,created_at where recipient_id=me
-- order created_at desc limit 100; update is_read=true
-- where id + recipient_id=me (single + mark-all).
-- NO insert of this table exists anywhere in the Neaara code
-- (nor in the source copy): nothing in the app currently
-- creates a notification row (reaction/comment/friend
-- events only show a toast / dispatch a local event).
-- So there is deliberately NO client INSERT policy below:
-- rows can only come from a future trigger/RPC or an admin.
-- Until such a writer exists, the Notifications page will
-- legitimately stay empty — that is a missing feature, not
-- a broken query.
-- notification_type values rendered: 'reaction', 'comment',
-- 'reply', 'friend_request', 'friend_accept'.
-- TODO(verify): what target_user_id means (never read by the
-- code beyond the select — probably the user a reply/comment
-- was aimed at) and who should insert rows.
create table if not exists public.cma_community_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete cascade,
  post_id uuid references public.cma_community_posts(id) on delete cascade,
  target_user_id uuid references auth.users(id) on delete cascade,
  notification_type text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists cma_community_notifications_recipient_idx
  on public.cma_community_notifications (recipient_id, created_at desc);

-- ---------- 2.16 Creator roles (multi-role; PK already (user_id, role)) ----------
-- Evidence: creator.js (select role where user_id=me;
-- allowed roles: admin, creator, developer, moderator;
-- highest role wins admin > creator > developer > moderator).
-- Section 3 re-applies multi-role-setup.sql defensively, but
-- a table created here already has the (user_id, role) PK,
-- so that step is a no-op on a fresh project. Rows are
-- managed from the Dashboard / by an admin — no client
-- INSERT/UPDATE/DELETE policy.
create table if not exists public.community_creator_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'creator', 'developer', 'moderator')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);
create index if not exists community_creator_roles_user_idx
  on public.community_creator_roles (user_id);

-- ---------- 2.17 Membership helper (SECURITY DEFINER) ----------
-- RLS policies for conversations/messages/reactions/themes
-- need "is the caller a participant?" without a policy on
-- cma_conversation_participants calling itself (recursion).
-- This helper reads the table bypassing RLS.
create or replace function public.cma_is_participant(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.cma_conversation_participants
    where conversation_id = p_conversation_id
      and user_id = auth.uid()
  );
$$;
revoke execute on function public.cma_is_participant(uuid) from public;
grant execute on function public.cma_is_participant(uuid) to authenticated;

-- ---------- 2.18 RLS ----------
alter table public.cma_community_profiles enable row level security;
alter table public.cma_community_posts enable row level security;
alter table public.cma_community_comments enable row level security;
alter table public.cma_community_reactions enable row level security;
alter table public.cma_community_comment_reactions enable row level security;
alter table public.cma_stories enable row level security;
alter table public.cma_story_views enable row level security;
alter table public.cma_community_private_info enable row level security;
alter table public.cma_community_friendships enable row level security;
alter table public.cma_conversations enable row level security;
alter table public.cma_conversation_participants enable row level security;
alter table public.cma_messages enable row level security;
alter table public.cma_msg_reactions enable row level security;
alter table public.cma_chat_settings enable row level security;
alter table public.cma_chat_themes enable row level security;
alter table public.cma_community_notifications enable row level security;
alter table public.community_creator_roles enable row level security;

-- Profiles: any logged-in user can read (feed, search, ranking
-- of names/avatars, presence); only the owner can write.
-- (active-tracking-setup.sql says the same: SELECT any
-- authenticated, UPDATE/INSERT only own row.)
drop policy if exists "cma_profiles_select" on public.cma_community_profiles;
create policy "cma_profiles_select" on public.cma_community_profiles
  for select using (auth.role() = 'authenticated');
drop policy if exists "cma_profiles_insert_own" on public.cma_community_profiles;
create policy "cma_profiles_insert_own" on public.cma_community_profiles
  for insert with check (auth.uid() = user_id);
drop policy if exists "cma_profiles_update_own" on public.cma_community_profiles;
create policy "cma_profiles_update_own" on public.cma_community_profiles
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Posts: public to logged-in users; only the owner can write.
drop policy if exists "cma_posts_select" on public.cma_community_posts;
create policy "cma_posts_select" on public.cma_community_posts
  for select using (auth.role() = 'authenticated');
drop policy if exists "cma_posts_insert_own" on public.cma_community_posts;
create policy "cma_posts_insert_own" on public.cma_community_posts
  for insert with check (auth.uid() = user_id);
drop policy if exists "cma_posts_update_own" on public.cma_community_posts;
create policy "cma_posts_update_own" on public.cma_community_posts
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "cma_posts_delete_own" on public.cma_community_posts;
create policy "cma_posts_delete_own" on public.cma_community_posts
  for delete using (auth.uid() = user_id);

-- Comments: public to logged-in users; only the owner can write.
drop policy if exists "cma_comments_select" on public.cma_community_comments;
create policy "cma_comments_select" on public.cma_community_comments
  for select using (auth.role() = 'authenticated');
drop policy if exists "cma_comments_insert_own" on public.cma_community_comments;
create policy "cma_comments_insert_own" on public.cma_community_comments
  for insert with check (auth.uid() = user_id);
drop policy if exists "cma_comments_update_own" on public.cma_community_comments;
create policy "cma_comments_update_own" on public.cma_community_comments
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "cma_comments_delete_own" on public.cma_community_comments;
create policy "cma_comments_delete_own" on public.cma_community_comments
  for delete using (auth.uid() = user_id);

-- Post reactions: anyone logged in can see counts/who-reacted;
-- only the owner can write their own row.
drop policy if exists "cma_community_reactions_select" on public.cma_community_reactions;
create policy "cma_community_reactions_select" on public.cma_community_reactions
  for select using (auth.role() = 'authenticated');
drop policy if exists "cma_community_reactions_insert_own" on public.cma_community_reactions;
create policy "cma_community_reactions_insert_own" on public.cma_community_reactions
  for insert with check (auth.uid() = user_id);
drop policy if exists "cma_community_reactions_update_own" on public.cma_community_reactions;
create policy "cma_community_reactions_update_own" on public.cma_community_reactions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "cma_community_reactions_delete_own" on public.cma_community_reactions;
create policy "cma_community_reactions_delete_own" on public.cma_community_reactions
  for delete using (auth.uid() = user_id);

-- Comment reactions (from comment-reactions-setup.sql, verbatim).
drop policy if exists "cma_comment_reactions_select" on public.cma_community_comment_reactions;
create policy "cma_comment_reactions_select" on public.cma_community_comment_reactions
  for select using (auth.role() = 'authenticated');
drop policy if exists "cma_comment_reactions_insert_own" on public.cma_community_comment_reactions;
create policy "cma_comment_reactions_insert_own" on public.cma_community_comment_reactions
  for insert with check (auth.uid() = user_id);
drop policy if exists "cma_comment_reactions_update_own" on public.cma_community_comment_reactions;
create policy "cma_comment_reactions_update_own" on public.cma_community_comment_reactions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "cma_comment_reactions_delete_own" on public.cma_community_comment_reactions;
create policy "cma_comment_reactions_delete_own" on public.cma_community_comment_reactions
  for delete using (auth.uid() = user_id);

-- Stories (from community-stories-setup.sql, verbatim).
drop policy if exists "cma_stories_select" on public.cma_stories;
create policy "cma_stories_select" on public.cma_stories
  for select using (auth.role() = 'authenticated');
drop policy if exists "cma_stories_insert_own" on public.cma_stories;
create policy "cma_stories_insert_own" on public.cma_stories
  for insert with check (auth.uid() = user_id);
drop policy if exists "cma_stories_delete_own" on public.cma_stories;
create policy "cma_stories_delete_own" on public.cma_stories
  for delete using (auth.uid() = user_id);

-- Story views (from community-stories-setup.sql, verbatim).
drop policy if exists "cma_story_views_select_own" on public.cma_story_views;
create policy "cma_story_views_select_own" on public.cma_story_views
  for select using (auth.uid() = user_id);
drop policy if exists "cma_story_views_insert_own" on public.cma_story_views;
create policy "cma_story_views_insert_own" on public.cma_story_views
  for insert with check (auth.uid() = user_id);

-- Private info: own row only, all operations.
drop policy if exists "cma_private_info_select_own" on public.cma_community_private_info;
create policy "cma_private_info_select_own" on public.cma_community_private_info
  for select using (auth.uid() = user_id);
drop policy if exists "cma_private_info_insert_own" on public.cma_community_private_info;
create policy "cma_private_info_insert_own" on public.cma_community_private_info
  for insert with check (auth.uid() = user_id);
drop policy if exists "cma_private_info_update_own" on public.cma_community_private_info;
create policy "cma_private_info_update_own" on public.cma_community_private_info
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "cma_private_info_delete_own" on public.cma_community_private_info;
create policy "cma_private_info_delete_own" on public.cma_community_private_info
  for delete using (auth.uid() = user_id);

-- Friendships: a row is visible to either side of it; only the
-- requester can create it; only the addressee can accept it
-- (update pending -> accepted); either side can delete it
-- (cancel / decline / unfriend all use delete by id).
drop policy if exists "cma_friendships_select_party" on public.cma_community_friendships;
create policy "cma_friendships_select_party" on public.cma_community_friendships
  for select using (auth.uid() = requester_id or auth.uid() = addressee_id);
drop policy if exists "cma_friendships_insert_requester" on public.cma_community_friendships;
create policy "cma_friendships_insert_requester" on public.cma_community_friendships
  for insert with check (auth.uid() = requester_id);
drop policy if exists "cma_friendships_update_addressee" on public.cma_community_friendships;
create policy "cma_friendships_update_addressee" on public.cma_community_friendships
  for update using (auth.uid() = addressee_id) with check (auth.uid() = addressee_id);
drop policy if exists "cma_friendships_delete_party" on public.cma_community_friendships;
create policy "cma_friendships_delete_party" on public.cma_community_friendships
  for delete using (auth.uid() = requester_id or auth.uid() = addressee_id);

-- Conversations: participants only. NO client INSERT policy:
-- conversations are created by the SECURITY DEFINER RPC
-- cma_start_direct_conversation (Section 5), which bypasses
-- RLS. NO client DELETE either: leaving a conversation only
-- deletes the caller's participant row (see below).
drop policy if exists "cma_conversations_select_participant" on public.cma_conversations;
create policy "cma_conversations_select_participant" on public.cma_conversations
  for select using (public.cma_is_participant(id));
drop policy if exists "cma_conversations_update_participant" on public.cma_conversations;
create policy "cma_conversations_update_participant" on public.cma_conversations
  for update using (public.cma_is_participant(id))
  with check (public.cma_is_participant(id));

-- Participants: a caller sees their own rows plus the other
-- members of conversations they belong to (the inbox needs
-- the other side's user_id). Only their own row can be
-- deleted (leaving a conversation). NO client INSERT/UPDATE:
-- rows are created by the cma_start_direct_conversation RPC.
-- TODO(verify): the old project may have allowed client-side
-- participant INSERT; the Neaara code never does one, so the
-- stricter RPC-only choice is used here.
drop policy if exists "cma_participants_select" on public.cma_conversation_participants;
create policy "cma_participants_select" on public.cma_conversation_participants
  for select using (
    auth.uid() = user_id or public.cma_is_participant(conversation_id)
  );
drop policy if exists "cma_conversation_participants_delete_own" on public.cma_conversation_participants;
create policy "cma_conversation_participants_delete_own" on public.cma_conversation_participants
  for delete using (auth.uid() = user_id);

-- Messages: participants only. INSERT/UPDATE additionally
-- require sender_id = caller (the edit/delete fallbacks in
-- messaging.js update where id + sender_id = me). NO client
-- DELETE: deleting a message is a soft-delete via UPDATE /
-- the cma_delete_message RPC, never a hard row delete.
drop policy if exists "cma_messages_select_participant" on public.cma_messages;
create policy "cma_messages_select_participant" on public.cma_messages
  for select using (public.cma_is_participant(conversation_id));
drop policy if exists "cma_messages_insert_participant" on public.cma_messages;
create policy "cma_messages_insert_participant" on public.cma_messages
  for insert with check (
    auth.uid() = sender_id and public.cma_is_participant(conversation_id)
  );
drop policy if exists "cma_messages_update_own" on public.cma_messages;
create policy "cma_messages_update_own" on public.cma_messages
  for update using (
    auth.uid() = sender_id and public.cma_is_participant(conversation_id)
  ) with check (
    auth.uid() = sender_id and public.cma_is_participant(conversation_id)
  );

-- Message reactions: participants can read; only the owner
-- can write their own reaction row.
drop policy if exists "cma_msg_reactions_select_participant" on public.cma_msg_reactions;
create policy "cma_msg_reactions_select_participant" on public.cma_msg_reactions
  for select using (public.cma_is_participant(conversation_id));
drop policy if exists "cma_msg_reactions_insert_own" on public.cma_msg_reactions;
create policy "cma_msg_reactions_insert_own" on public.cma_msg_reactions
  for insert with check (
    auth.uid() = user_id and public.cma_is_participant(conversation_id)
  );
drop policy if exists "cma_msg_reactions_update_own" on public.cma_msg_reactions;
create policy "cma_msg_reactions_update_own" on public.cma_msg_reactions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "cma_msg_reactions_delete_own" on public.cma_msg_reactions;
create policy "cma_msg_reactions_delete_own" on public.cma_msg_reactions
  for delete using (auth.uid() = user_id);

-- Chat settings: own row only (per-user settings).
drop policy if exists "cma_chat_settings_select_own" on public.cma_chat_settings;
create policy "cma_chat_settings_select_own" on public.cma_chat_settings
  for select using (auth.uid() = user_id);
drop policy if exists "cma_chat_settings_insert_own" on public.cma_chat_settings;
create policy "cma_chat_settings_insert_own" on public.cma_chat_settings
  for insert with check (auth.uid() = user_id);
drop policy if exists "cma_chat_settings_update_own" on public.cma_chat_settings;
create policy "cma_chat_settings_update_own" on public.cma_chat_settings
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "cma_chat_settings_delete_own" on public.cma_chat_settings;
create policy "cma_chat_settings_delete_own" on public.cma_chat_settings
  for delete using (auth.uid() = user_id);

-- Chat themes: any participant can read/write the shared
-- theme of their conversation.
drop policy if exists "cma_chat_themes_select_participant" on public.cma_chat_themes;
create policy "cma_chat_themes_select_participant" on public.cma_chat_themes
  for select using (public.cma_is_participant(conversation_id));
drop policy if exists "cma_chat_themes_insert_participant" on public.cma_chat_themes;
create policy "cma_chat_themes_insert_participant" on public.cma_chat_themes
  for insert with check (public.cma_is_participant(conversation_id));
drop policy if exists "cma_chat_themes_update_participant" on public.cma_chat_themes;
create policy "cma_chat_themes_update_participant" on public.cma_chat_themes
  for update using (public.cma_is_participant(conversation_id))
  with check (public.cma_is_participant(conversation_id));

-- Notifications: the recipient can read and mark read.
-- NO INSERT policy (see the table note in 2.15: no writer
-- exists in the app yet) and NO DELETE policy.
drop policy if exists "cma_notifications_select_own" on public.cma_community_notifications;
create policy "cma_notifications_select_own" on public.cma_community_notifications
  for select using (auth.uid() = recipient_id);
drop policy if exists "cma_notifications_update_own" on public.cma_community_notifications;
create policy "cma_notifications_update_own" on public.cma_community_notifications
  for update using (auth.uid() = recipient_id) with check (auth.uid() = recipient_id);

-- Creator roles: any logged-in user can read roles (the
-- Creator Panel checks the caller's own roles; an admin UI
-- would list others). Rows are Dashboard-managed: no client
-- INSERT/UPDATE/DELETE policy.
drop policy if exists "community_creator_roles_select" on public.community_creator_roles;
create policy "community_creator_roles_select" on public.community_creator_roles
  for select using (auth.role() = 'authenticated');

-- ============================================================
-- SECTION 3 — COLUMN ALTERS FROM SAVED FILES
-- (run AFTER Section 2: the core tables must exist first)
-- Sources: community-reels-setup.sql,
-- community-post-tags-location-setup.sql,
-- conversation-delete-policy-setup.sql, multi-role-setup.sql,
-- active-tracking-setup.sql, username-setup.sql,
-- username-fix.sql, signup-dob-setup.sql.
-- lastseen-backfill.sql is SKIPPED on purpose: a fresh
-- project has no old users to backfill (noted here instead
-- of being included).
-- ============================================================

-- ---------- 3.1 Reels: media_type on posts ----------
-- (community-reels-setup.sql, verbatim)
alter table public.cma_community_posts
  add column if not exists media_type text not null default 'image'
  check (media_type in ('image', 'video'));
create index if not exists cma_community_posts_media_type_idx
  on public.cma_community_posts (media_type, created_at desc);

-- ---------- 3.2 Tag people + Check in: columns on posts ----------
-- (community-post-tags-location-setup.sql, verbatim)
alter table public.cma_community_posts
  add column if not exists tagged_user_ids uuid[] not null default '{}',
  add column if not exists location text;

-- ---------- 3.3 Conversation delete policy ----------
-- (conversation-delete-policy-setup.sql, verbatim; the policy
-- is already created in Section 2.18 under the same name, so
-- this re-asserts it exactly as the saved file did.)
drop policy if exists "cma_conversation_participants_delete_own" on public.cma_conversation_participants;
create policy "cma_conversation_participants_delete_own" on public.cma_conversation_participants
  for delete using (auth.uid() = user_id);

-- ---------- 3.4 Multi-role PK (user_id, role) ----------
-- (multi-role-setup.sql, made conditional-safe: on a fresh
-- project Section 2.16 already created community_creator_roles
-- WITH the (user_id, role) PK, so this block is a no-op there.
-- It only fires if the table's current PK is still (user_id),
-- e.g. if this file is ever run against a table created by an
-- older single-role setup.)
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.community_creator_roles'::regclass
      and conname = 'community_creator_roles_pkey'
      and pg_get_constraintdef(oid) not ilike '%(user_id, role)%'
  ) then
    alter table public.community_creator_roles
      drop constraint community_creator_roles_pkey;
    alter table public.community_creator_roles
      add constraint community_creator_roles_pkey primary key (user_id, role);
  end if;
end $$;

-- ---------- 3.5 Active tracking: last_seen on profiles ----------
-- (active-tracking-setup.sql, verbatim)
-- NOTE: no writer for last_seen exists in the Neaara build
-- (the old shared.js 60s heartbeat was not carried over), so
-- the column will stay NULL until a heartbeat is added. Reads
-- (messaging.js, profile.js) already expect the column.
alter table public.cma_community_profiles
  add column if not exists last_seen timestamptz;
create index if not exists cma_community_profiles_last_seen_idx
  on public.cma_community_profiles (last_seen);

-- ---------- 3.6 Usernames (username-setup.sql, verbatim) ----------
alter table public.cma_community_profiles
  add column if not exists username text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'cma_profiles_username_format'
  ) then
    alter table public.cma_community_profiles
      add constraint cma_profiles_username_format
      check (username is null or username ~ '^[a-z][a-z0-9_]{2,29}$');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'cma_profiles_username_unique'
  ) then
    alter table public.cma_community_profiles
      add constraint cma_profiles_username_unique
      unique (username);
  end if;
end $$;

-- Backfill: on a fresh project there are no rows, so this is a
-- no-op; kept verbatim so a re-run after sign-ups behave the
-- same as the saved file.
do $$
declare
  r record;
  v_base text;
  v_try text;
  v_n int;
begin
  for r in
    select user_id, full_name
    from public.cma_community_profiles
    where username is null
    order by user_id
  loop
    v_base := regexp_replace(
      lower(coalesce(r.full_name, '')), '[^a-z0-9]+', '_', 'g'
    );
    v_base := regexp_replace(v_base, '^_+|_+$', '', 'g');
    if v_base = '' or length(v_base) < 3 then
      v_base := 'user_' || substr(replace(r.user_id::text, '-', ''), 1, 6);
    end if;
    if v_base ~ '^[0-9]' then
      v_base := 'u_' || v_base;
    end if;
    if length(v_base) > 26 then
      v_base := substr(v_base, 1, 26);
    end if;
    v_try := v_base;
    v_n := 0;
    while exists (
      select 1 from public.cma_community_profiles
      where username = v_try
    ) loop
      v_n := v_n + 1;
      v_try := v_base || '_' || (1000 + floor(random() * 9000))::int;
      if v_n > 20 then
        v_try := v_base || '_' || substr(md5(random()::text), 1, 6);
        exit;
      end if;
    end loop;
    update public.cma_community_profiles
    set username = v_try
    where user_id = r.user_id;
  end loop;
end $$;

create or replace function public.check_username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1 from public.cma_community_profiles
    where username = lower(trim(p_username))
  );
$$;
grant execute on function public.check_username_available(text)
  to anon, authenticated;

create or replace function public.get_email_for_username(p_username text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select u.email
  from auth.users u
  join public.cma_community_profiles p on p.user_id = u.id
  where p.username = lower(trim(p_username))
  limit 1;
$$;
grant execute on function public.get_email_for_username(text)
  to anon, authenticated;

-- ---------- 3.7 Username backfill fix (username-fix.sql, verbatim) ----------
-- On a fresh project the first backfill above never creates a
-- buggy username, so this is a no-op; kept verbatim for parity
-- with the saved file.
do $$
declare
  r record;
  v_buggy text;
  v_base text;
  v_try text;
  v_n int;
begin
  for r in
    select user_id, full_name, username
    from public.cma_community_profiles
  loop
    v_buggy := lower(
      regexp_replace(coalesce(r.full_name, ''), '[^a-z0-9]+', '_', 'g')
    );
    v_buggy := regexp_replace(v_buggy, '^_+|_+$', '', 'g');
    if v_buggy = '' or length(v_buggy) < 3 then
      v_buggy := 'user_' || substr(replace(r.user_id::text, '-', ''), 1, 6);
    end if;
    if v_buggy ~ '^[0-9]' then
      v_buggy := 'u_' || v_buggy;
    end if;
    if length(v_buggy) > 26 then
      v_buggy := substr(v_buggy, 1, 26);
    end if;
    if r.username is null or r.username <> v_buggy then
      continue;
    end if;
    v_base := regexp_replace(
      lower(coalesce(r.full_name, '')), '[^a-z0-9]+', '_', 'g'
    );
    v_base := regexp_replace(v_base, '^_+|_+$', '', 'g');
    if v_base = '' or length(v_base) < 3 then
      v_base := 'user_' || substr(replace(r.user_id::text, '-', ''), 1, 6);
    end if;
    if v_base ~ '^[0-9]' then
      v_base := 'u_' || v_base;
    end if;
    if length(v_base) > 26 then
      v_base := substr(v_base, 1, 26);
    end if;
    v_try := v_base;
    v_n := 0;
    while exists (
      select 1 from public.cma_community_profiles
      where username = v_try and user_id <> r.user_id
    ) loop
      v_n := v_n + 1;
      v_try := v_base || '_' || (1000 + floor(random() * 9000))::int;
      if v_n > 20 then
        v_try := v_base || '_' || substr(md5(random()::text), 1, 6);
        exit;
      end if;
    end loop;
    update public.cma_community_profiles
    set username = v_try
    where user_id = r.user_id;
  end loop;
end $$;

-- ---------- 3.8 Sign-up date of birth (signup-dob-setup.sql, verbatim) ----------
-- DOB is saved in Auth user_metadata at sign-up (account.js)
-- and copied into this column by the profile sync (core.js).
alter table public.cma_community_profiles
add column if not exists date_of_birth date;

-- NOTE (lastseen-backfill.sql): SKIPPED — a fresh project has
-- no old users, so there is nothing to backfill last_seen from.

-- ============================================================
-- SECTION 4 — POINTS
-- Order: point-settings-setup.sql FIRST, then points-setup.sql
-- (request_redeem reads the settings table). Neaara
-- adaptations to points-setup.sql:
--   * EXCLUDED the cma_video_comments table + its policies
--     (exam video comments — Neaara has no videos/exams).
--   * EXCLUDED the trailing webhook comment block (it names
--     the OLD project URL + send-push — no push in Neaara).
--   * claim_points: the `if p_source_type = 'exam'` branch
--     is DROPPED (Neaara never claims exam points and
--     cma_exam_results does not exist on this project).
-- Everything else is verbatim, including the SECURITY DEFINER
-- RPCs and their grants. Points are only ever written via
-- these RPCs — there is deliberately NO direct INSERT policy
-- on the ledger or claims tables.
-- ============================================================

-- ---------- 4.1 Point settings (point-settings-setup.sql, verbatim) ----------
create table if not exists public.cma_point_settings (
  key text primary key,
  value numeric not null check (value > 0),
  label text not null default '',
  updated_at timestamptz not null default now()
);

insert into public.cma_point_settings (key, value, label) values
  ('video_points', 100, 'Video — puro video + comment'),
  ('post_points', 20, 'Community post'),
  ('comment_points', 10, 'Community comment'),
  ('redeem_min_points', 500, 'Redeem minimum point'),
  ('redeem_points_per_taka', 10, 'Redeem — 1 takar jonno koto point')
on conflict (key) do nothing;

-- NOTE: 'video_points' is seeded for parity with the saved
-- file, but Neaara has no video flow that claims it
-- (points.js only claims 'post' +20 and 'comment' +10).
create or replace function public.cma_point_settings_touch()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists cma_point_settings_touch on public.cma_point_settings;
create trigger cma_point_settings_touch before update on public.cma_point_settings
  for each row execute function public.cma_point_settings_touch();

alter table public.cma_point_settings enable row level security;
drop policy if exists "cma_point_settings_read" on public.cma_point_settings;
create policy "cma_point_settings_read" on public.cma_point_settings
  for select using (true);
drop policy if exists "cma_point_settings_admin" on public.cma_point_settings;
create policy "cma_point_settings_admin" on public.cma_point_settings
  for all using (
    exists (select 1 from public.cma_admin_users where user_id = auth.uid())
  ) with check (
    exists (select 1 from public.cma_admin_users where user_id = auth.uid())
  );

-- ---------- 4.2 Point ledger ----------
create table if not exists public.cma_point_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  source_type text,
  source_id text,
  points int not null,
  created_at timestamptz not null default now()
);
create index if not exists cma_point_ledger_user_idx
  on public.cma_point_ledger (user_id);

-- ---------- 4.3 Claims (one claim per user/source) ----------
create table if not exists public.cma_point_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  source_type text not null,
  source_id text not null,
  points int not null,
  created_at timestamptz not null default now(),
  unique (user_id, source_type, source_id)
);
create index if not exists cma_point_claims_user_idx
  on public.cma_point_claims (user_id);

-- ---------- 4.4 Redeem requests ----------
create table if not exists public.cma_point_redeems (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  user_email text,
  user_name text,
  points int not null,
  taka numeric not null,
  method text not null check (method in ('bkash', 'nagad')),
  number text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'cancelled')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists cma_point_redeems_user_idx
  on public.cma_point_redeems (user_id);
create index if not exists cma_point_redeems_status_idx
  on public.cma_point_redeems (status, created_at desc);

-- ---------- 4.5 Points RLS (verbatim, minus video_comments) ----------
alter table public.cma_point_ledger enable row level security;
alter table public.cma_point_claims enable row level security;
alter table public.cma_point_redeems enable row level security;

drop policy if exists "cma_point_ledger_select_own" on public.cma_point_ledger;
create policy "cma_point_ledger_select_own" on public.cma_point_ledger
  for select using (auth.uid() = user_id);
drop policy if exists "cma_point_ledger_select_admin" on public.cma_point_ledger;
create policy "cma_point_ledger_select_admin" on public.cma_point_ledger
  for select using (
    exists (select 1 from public.cma_admin_users where user_id = auth.uid())
  );

drop policy if exists "cma_point_claims_select_own" on public.cma_point_claims;
create policy "cma_point_claims_select_own" on public.cma_point_claims
  for select using (auth.uid() = user_id);
drop policy if exists "cma_point_claims_select_admin" on public.cma_point_claims;
create policy "cma_point_claims_select_admin" on public.cma_point_claims
  for select using (
    exists (select 1 from public.cma_admin_users where user_id = auth.uid())
  );

drop policy if exists "cma_point_redeems_insert_own" on public.cma_point_redeems;
create policy "cma_point_redeems_insert_own" on public.cma_point_redeems
  for insert with check (auth.uid() = user_id);
drop policy if exists "cma_point_redeems_select_own" on public.cma_point_redeems;
create policy "cma_point_redeems_select_own" on public.cma_point_redeems
  for select using (auth.uid() = user_id);
drop policy if exists "cma_point_redeems_select_admin" on public.cma_point_redeems;
create policy "cma_point_redeems_select_admin" on public.cma_point_redeems
  for select using (
    exists (select 1 from public.cma_admin_users where user_id = auth.uid())
  );
drop policy if exists "cma_point_redeems_update_admin" on public.cma_point_redeems;
create policy "cma_point_redeems_update_admin" on public.cma_point_redeems
  for update using (
    exists (select 1 from public.cma_admin_users where user_id = auth.uid())
  ) with check (
    exists (select 1 from public.cma_admin_users where user_id = auth.uid())
  );

-- ---------- 4.6 RPC: claim_points ----------
-- NEAARA CHANGE: the exam branch is removed (see Section 4
-- header). Neaara callers: points.js claim('post', postId,
-- 20) and claim('comment', commentId, 10).
create or replace function public.claim_points(
  p_source_type text,
  p_source_id text,
  p_points int
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_balance int := 0;
  v_claim_id uuid;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'error', 'login-lagbe');
  end if;
  if p_points is null or p_points <= 0 then
    return jsonb_build_object('ok', false, 'error', 'point-thik-na');
  end if;

  insert into public.cma_point_claims (user_id, source_type, source_id, points)
  values (v_user, p_source_type, p_source_id, p_points)
  on conflict (user_id, source_type, source_id) do nothing
  returning id into v_claim_id;

  if v_claim_id is null then
    select coalesce(sum(points), 0) into v_balance
      from public.cma_point_ledger where user_id = v_user;
    return jsonb_build_object('ok', false, 'already_claimed', true, 'balance', v_balance);
  end if;

  insert into public.cma_point_ledger (user_id, source_type, source_id, points)
  values (v_user, p_source_type, p_source_id, p_points);

  select coalesce(sum(points), 0) into v_balance
    from public.cma_point_ledger where user_id = v_user;
  return jsonb_build_object('ok', true, 'balance', v_balance);
end;
$$;

-- ---------- 4.7 RPC: request_redeem (verbatim) ----------
create or replace function public.request_redeem(
  p_points int,
  p_taka numeric,
  p_method text,
  p_number text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_name text;
  v_balance int := 0;
  v_redeem_id uuid;
  v_min int := 500;
  v_rate numeric := 10;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'error', 'login-lagbe');
  end if;
  begin
    select coalesce((select value from public.cma_point_settings where key = 'redeem_min_points'), 500) into v_min;
  exception when undefined_table then v_min := 500;
  end;
  begin
    select coalesce((select value from public.cma_point_settings where key = 'redeem_points_per_taka'), 10) into v_rate;
  exception when undefined_table then v_rate := 10;
  end;
  if p_points is null or p_points < v_min then
    return jsonb_build_object('ok', false, 'error', 'min-500');
  end if;
  if p_method is null or p_method not in ('bkash', 'nagad') then
    return jsonb_build_object('ok', false, 'error', 'method-thik-na');
  end if;
  if p_number is null or p_number !~ '^01[3-9][0-9]{8}$' then
    return jsonb_build_object('ok', false, 'error', 'number-thik-na');
  end if;
  if p_taka is null or p_taka <> floor(p_points / v_rate) then
    return jsonb_build_object('ok', false, 'error', 'taka-thik-na');
  end if;

  select coalesce(sum(points), 0) into v_balance
    from public.cma_point_ledger where user_id = v_user;
  if v_balance < p_points then
    return jsonb_build_object('ok', false, 'error', 'balance-kom', 'balance', v_balance);
  end if;

  select u.email,
         coalesce(u.raw_user_meta_data ->> 'full_name', split_part(u.email, '@', 1))
    into v_email, v_name
    from auth.users u where u.id = v_user;

  insert into public.cma_point_redeems
    (user_id, user_email, user_name, points, taka, method, number, status)
  values (v_user, v_email, v_name, p_points, p_taka, p_method, p_number, 'pending')
  returning id into v_redeem_id;

  insert into public.cma_point_ledger (user_id, source_type, source_id, points)
  values (v_user, 'redeem', v_redeem_id::text, -p_points);

  select coalesce(sum(points), 0) into v_balance
    from public.cma_point_ledger where user_id = v_user;
  return jsonb_build_object('ok', true, 'redeem_id', v_redeem_id, 'balance', v_balance);
end;
$$;

-- ---------- 4.8 RPC: decide_redeem (admin, verbatim) ----------
create or replace function public.decide_redeem(
  p_redeem_id uuid,
  p_approve boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  r record;
  v_has_deduction boolean := false;
  v_status text;
begin
  if v_admin is null or not exists (
    select 1 from public.cma_admin_users where user_id = v_admin
  ) then
    return jsonb_build_object('ok', false, 'error', 'admin-na');
  end if;

  select * into r from public.cma_point_redeems where id = p_redeem_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'redeem-pawa-jayni');
  end if;
  if r.status <> 'pending' then
    return jsonb_build_object('ok', false, 'error', 'agei-decide-hoise', 'status', r.status);
  end if;

  if p_approve then
    select exists (
      select 1 from public.cma_point_ledger
      where user_id = r.user_id
        and source_type = 'redeem'
        and source_id = p_redeem_id::text
        and points = -r.points
    ) into v_has_deduction;
    if not v_has_deduction then
      return jsonb_build_object('ok', false, 'error', 'point-kata-hoyni');
    end if;
    v_status := 'approved';
  else
    v_status := 'cancelled';
  end if;

  update public.cma_point_redeems
    set status = v_status, decided_at = now()
    where id = p_redeem_id;

  if not p_approve then
    insert into public.cma_point_ledger (user_id, source_type, source_id, points)
    values (r.user_id, 'redeem_refund', p_redeem_id::text, r.points);
  end if;

  return jsonb_build_object(
    'ok', true, 'status', v_status, 'user_id', r.user_id,
    'points', r.points, 'taka', r.taka, 'method', r.method, 'number', r.number
  );
end;
$$;

revoke execute on function public.claim_points(text, text, int) from public;
grant execute on function public.claim_points(text, text, int) to authenticated;
revoke execute on function public.request_redeem(int, numeric, text, text) from public;
grant execute on function public.request_redeem(int, numeric, text, text) to authenticated;
revoke execute on function public.decide_redeem(uuid, boolean) from public;
grant execute on function public.decide_redeem(uuid, boolean) to authenticated;

-- NOTE: the saved points-setup.sql ended with a webhook step
-- (Database -> Webhooks on cma_point_redeems -> the OLD
-- project's send-push function). It is EXCLUDED here: Neaara
-- has no push. Redeem requests therefore need a decision
-- path: an admin calls decide_redeem (e.g. from the SQL
-- Editor or a future admin UI) after checking
-- cma_point_redeems.

-- ============================================================
-- SECTION 5 — MESSAGING RPCs
-- None of these is defined in any saved file; each is written
-- from its call site in js/cma-community/
-- cma-community-messaging.js. The code calls every one of
-- them RPC-first with a direct-table fallback (saveToDb /
-- setReaction / loadMessages), so the RPCs and the RLS
-- policies in Section 2 must agree: the RPC is the happy
-- path, the fallback is what runs if the RPC is missing.
-- All are SECURITY DEFINER with SET search_path = public,
-- granted to authenticated only (same style as the points
-- RPCs). Return shapes follow what the call sites read:
-- cma_mark_messages returns void (callers ignore the result);
-- cma_start_direct_conversation returns the conversation id
-- as a bare uuid (openDirect does `const conversationId =
-- data`); the others return jsonb {ok: ...} (callers only
-- check `error`, via saveToDb).
-- ============================================================

-- ---------- 5.1 cma_mark_messages ----------
-- Call sites (all in messaging.js):
--   rpc("cma_mark_messages", { p_conversation_id, p_status: "delivered" })
--     on inbox load, when opening the app, and from the
--     cma-deliver-* realtime listener (incoming INSERTs);
--   rpc("cma_mark_messages", { p_conversation_id, p_status: "seen" })
--     from markSeen() after loading messages.
-- Effect: mark the OTHER side's messages in that conversation
-- as delivered/seen. Own messages are never touched.
-- TODO(verify): the old function may also have touched
-- delivered_at on 'seen'; here 'seen' also backfills
-- delivered_at when it is still null.
create or replace function public.cma_mark_messages(
  p_conversation_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'login-lagbe';
  end if;
  if not exists (
    select 1 from public.cma_conversation_participants
    where conversation_id = p_conversation_id and user_id = v_user
  ) then
    raise exception 'not-a-participant';
  end if;

  if p_status = 'delivered' then
    update public.cma_messages
      set status = 'delivered', delivered_at = now()
      where conversation_id = p_conversation_id
        and sender_id <> v_user
        and status = 'sent'
        and deleted_at is null;
  elsif p_status = 'seen' then
    update public.cma_messages
      set status = 'seen',
          seen_at = now(),
          delivered_at = coalesce(delivered_at, now())
      where conversation_id = p_conversation_id
        and sender_id <> v_user
        and status in ('sent', 'delivered')
        and deleted_at is null;
  else
    raise exception 'status-thik-na';
  end if;
end;
$$;
revoke execute on function public.cma_mark_messages(uuid, text) from public;
grant execute on function public.cma_mark_messages(uuid, text) to authenticated;

-- ---------- 5.2 cma_react ----------
-- Call site (messaging.js setReaction):
--   rpc("cma_react", { p_message_id: String(messageId),
--     p_conversation_id: String(message.conversation_id),
--     p_reaction: next || null })
-- next = the emoji, or null to remove the reaction. Fallback
-- is an upsert on cma_msg_reactions onConflict
-- (message_id, user_id), or a delete when removing — this RPC
-- does exactly that. The caller only checks `error`.
create or replace function public.cma_react(
  p_message_id uuid,
  p_conversation_id uuid,
  p_reaction text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'error', 'login-lagbe');
  end if;
  if not exists (
    select 1 from public.cma_conversation_participants
    where conversation_id = p_conversation_id and user_id = v_user
  ) then
    return jsonb_build_object('ok', false, 'error', 'not-a-participant');
  end if;
  if not exists (
    select 1 from public.cma_messages
    where id = p_message_id and conversation_id = p_conversation_id
      and deleted_at is null
  ) then
    return jsonb_build_object('ok', false, 'error', 'message-pawa-jayni');
  end if;

  if p_reaction is null or p_reaction = '' then
    delete from public.cma_msg_reactions
      where message_id = p_message_id and user_id = v_user;
  else
    insert into public.cma_msg_reactions
      (message_id, conversation_id, user_id, reaction)
    values (p_message_id, p_conversation_id, v_user, p_reaction)
    on conflict (message_id, user_id)
    do update set reaction = excluded.reaction,
                  conversation_id = excluded.conversation_id;
  end if;

  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.cma_react(uuid, uuid, text) from public;
grant execute on function public.cma_react(uuid, uuid, text) to authenticated;

-- ---------- 5.3 cma_get_reactions ----------
-- Call site (messaging.js loadMessages):
--   rpc("cma_get_reactions", { p_conversation_id: String(conversationId) })
-- The caller reads rows as {message_id, user_id, reaction}
-- and builds message_id -> {user_id: reaction}. If the RPC
-- errors it falls back to selecting those 3 columns from
-- cma_msg_reactions directly — this RPC returns exactly that.
create or replace function public.cma_get_reactions(
  p_conversation_id uuid
)
returns table (
  message_id uuid,
  user_id uuid,
  reaction text
)
language sql
stable
security definer
set search_path = public
as $$
  select r.message_id, r.user_id, r.reaction
  from public.cma_msg_reactions r
  where r.conversation_id = p_conversation_id
    and exists (
      select 1 from public.cma_conversation_participants p
      where p.conversation_id = p_conversation_id
        and p.user_id = auth.uid()
    );
$$;
revoke execute on function public.cma_get_reactions(uuid) from public;
grant execute on function public.cma_get_reactions(uuid) to authenticated;

-- ---------- 5.4 cma_edit_message ----------
-- Call site (messaging.js saveEdit, via saveToDb):
--   rpc("cma_edit_message", { p_message_id: message.id, p_content: text })
-- Fallback: update cma_messages set content, edited_at where
-- id + sender_id = me. The modal only offers editing for
-- message_type = 'text' and not-deleted messages; the RPC
-- enforces the same (own message, not deleted).
create or replace function public.cma_edit_message(
  p_message_id uuid,
  p_content text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_found boolean := false;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'error', 'login-lagbe');
  end if;
  if p_content is null or btrim(p_content) = '' then
    return jsonb_build_object('ok', false, 'error', 'message-khali');
  end if;

  update public.cma_messages
    set content = p_content, edited_at = now()
    where id = p_message_id
      and sender_id = v_user
      and deleted_at is null
  returning true into v_found;

  if not coalesce(v_found, false) then
    return jsonb_build_object('ok', false, 'error', 'edit-kora-jayni');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.cma_edit_message(uuid, text) from public;
grant execute on function public.cma_edit_message(uuid, text) to authenticated;

-- ---------- 5.5 cma_delete_message ----------
-- Call site (messaging.js deleteMessage, via saveToDb):
--   rpc("cma_delete_message", { p_message_id: message.id })
-- Fallback: update cma_messages set deleted_at = now(),
-- content = '', attachment_url = null (the fallback also
-- sets a client-side-only `reactions: {}` — there is no such
-- column, so the RPC instead deletes this message's rows
-- from cma_msg_reactions). The UI renders a deleted message
-- as "This message was deleted" from deleted_at, so this is
-- a SOFT delete: the row stays. Only the sender can delete.
create or replace function public.cma_delete_message(
  p_message_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_found boolean := false;
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'error', 'login-lagbe');
  end if;

  update public.cma_messages
    set deleted_at = now(),
        content = '',
        attachment_url = null,
        attachment_name = null
    where id = p_message_id
      and sender_id = v_user
      and deleted_at is null
  returning true into v_found;

  if not coalesce(v_found, false) then
    return jsonb_build_object('ok', false, 'error', 'delete-kora-jayni');
  end if;

  delete from public.cma_msg_reactions where message_id = p_message_id;

  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.cma_delete_message(uuid) from public;
grant execute on function public.cma_delete_message(uuid) to authenticated;

-- ---------- 5.6 cma_start_direct_conversation ----------
-- Call site (messaging.js openDirect):
--   rpc("cma_start_direct_conversation", { p_other_user_id: userId })
-- The caller reads the result as a bare conversation id
-- (`const conversationId = data`), so this returns uuid,
-- not jsonb. Find-or-create: if a 'direct' conversation
-- already exists with exactly these two participants, return
-- it; otherwise insert the conversation + both participant
-- rows. No conversation row is ever inserted by the client
-- directly, so this RPC is the only writer (see Section 2.18).
-- TODO(verify): the old function may have returned jsonb or
-- a differently-shaped value; the Neaara call site treats
-- the returned data as the uuid itself.
create or replace function public.cma_start_direct_conversation(
  p_other_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null then
    raise exception 'login-lagbe';
  end if;
  if p_other_user_id is null or p_other_user_id = v_user then
    raise exception 'other-user-thik-na';
  end if;
  if not exists (select 1 from auth.users where id = p_other_user_id) then
    raise exception 'user-pawa-jayni';
  end if;

  select c.id into v_id
  from public.cma_conversations c
  where c.conversation_type = 'direct'
    and (select count(*) from public.cma_conversation_participants p
         where p.conversation_id = c.id) = 2
    and exists (select 1 from public.cma_conversation_participants p
                where p.conversation_id = c.id and p.user_id = v_user)
    and exists (select 1 from public.cma_conversation_participants p
                where p.conversation_id = c.id and p.user_id = p_other_user_id)
  limit 1;

  if v_id is null then
    insert into public.cma_conversations (conversation_type)
    values ('direct')
    returning id into v_id;

    insert into public.cma_conversation_participants (conversation_id, user_id)
    values (v_id, v_user), (v_id, p_other_user_id);
  end if;

  return v_id;
end;
$$;
revoke execute on function public.cma_start_direct_conversation(uuid) from public;
grant execute on function public.cma_start_direct_conversation(uuid) to authenticated;

-- ============================================================
-- SECTION 6 — STORAGE
-- Runs in the SQL Editor as postgres. Buckets:
--   community-media: public, 50 MB, post/story/avatar/cover
--     uploads. The app uploads to user.id + '/...' (posts:
--     user.id + '/' + Date.now() + ext; stories:
--     user.id + '/stories/' + ...; creator posts: same
--     pattern) — so the first path folder IS the uploader's
--     id, and the policies below match on that.
--   cma-chat-files: private, 50 MB, chat attachments. The
--     app uploads to user.id + '/' + conversationId + '/' +
--     folder + '-' + Date.now() + ext (messaging.js
--     uploadFile), again first folder = uploader's id.
-- MIME lists include the video types the old project was
-- missing (that omission broke video posts there).
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'community-media', 'community-media', true, 52428800,
  array['image/jpeg', 'image/png', 'image/webp',
        'video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cma-chat-files', 'cma-chat-files', false, 52428800,
  array['image/jpeg', 'image/png', 'image/webp',
        'video/mp4', 'video/webm', 'video/quicktime',
        'application/pdf']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- community-media: anyone can read (public bucket; post/story
-- images are shown to all logged-in users); only the owner
-- of the first path folder can write.
drop policy if exists "community_media_select" on storage.objects;
create policy "community_media_select" on storage.objects
  for select to public
  using (bucket_id = 'community-media');

drop policy if exists "community_media_insert_own" on storage.objects;
create policy "community_media_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'community-media'
    and split_part(name, '/', 1) = auth.uid()::text
  );

drop policy if exists "community_media_update_own" on storage.objects;
create policy "community_media_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'community-media'
    and split_part(name, '/', 1) = auth.uid()::text
  ) with check (
    bucket_id = 'community-media'
    and split_part(name, '/', 1) = auth.uid()::text
  );

drop policy if exists "community_media_delete_own" on storage.objects;
create policy "community_media_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'community-media'
    and split_part(name, '/', 1) = auth.uid()::text
  );

-- cma-chat-files: private bucket; only the uploader (first
-- path folder = own id) can read/write.
-- TODO(verify): the OTHER participant in a conversation also
-- needs to see the attachment (the chat renders it from the
-- stored URL), but the code gives no participant-aware rule
-- for this bucket — first-folder = uploader is what the
-- upload path supports. If the peer cannot open attachments,
-- the fix is either to make this bucket public or to widen
-- the SELECT policy to conversation participants (which the
-- storage policy cannot check without a lookup on
-- cma_conversation_participants by conversation id parsed
-- from the path's second folder).
drop policy if exists "cma_chat_files_select_own" on storage.objects;
create policy "cma_chat_files_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'cma-chat-files'
    and split_part(name, '/', 1) = auth.uid()::text
  );

drop policy if exists "cma_chat_files_insert_own" on storage.objects;
create policy "cma_chat_files_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'cma-chat-files'
    and split_part(name, '/', 1) = auth.uid()::text
  );

drop policy if exists "cma_chat_files_update_own" on storage.objects;
create policy "cma_chat_files_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'cma-chat-files'
    and split_part(name, '/', 1) = auth.uid()::text
  ) with check (
    bucket_id = 'cma-chat-files'
    and split_part(name, '/', 1) = auth.uid()::text
  );

drop policy if exists "cma_chat_files_delete_own" on storage.objects;
create policy "cma_chat_files_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'cma-chat-files'
    and split_part(name, '/', 1) = auth.uid()::text
  );

-- ============================================================
-- SECTION 7 — VERIFICATION QUERIES
-- Run these after all sections to confirm the setup landed.
-- Expected: 22 tables, 13 functions, 2 buckets (see below).
-- If a row is missing, re-run the section that creates it.
-- ============================================================
-- Tables:
--   select table_name from information_schema.tables
--   where table_schema = 'public'
--     and (table_name like 'cma_%' or table_name = 'community_creator_roles')
--   order by 1;
-- Functions:
--   select routine_name from information_schema.routines
--   where routine_schema = 'public'
--     and (routine_name like 'cma_%'
--       or routine_name in ('claim_points', 'request_redeem',
--         'decide_redeem', 'check_username_available',
--         'get_email_for_username'))
--   order by 1;
-- Buckets:
--   select id, name, public, file_size_limit from storage.buckets order by 1;

select table_name from information_schema.tables
where table_schema = 'public'
  and (table_name like 'cma_%' or table_name = 'community_creator_roles')
order by 1;

select routine_name from information_schema.routines
where routine_schema = 'public'
  and (routine_name like 'cma_%'
    or routine_name in ('claim_points', 'request_redeem',
      'decide_redeem', 'check_username_available',
      'get_email_for_username'))
order by 1;

select id, name, public, file_size_limit from storage.buckets order by 1;

-- END OF FILE. Next steps (outside SQL):
-- 1) Dashboard -> Table Editor: insert your own auth user id
--    into cma_admin_users and into community_creator_roles
--    (role 'admin').
-- 2) Point js/neaara-config.js at this project (URL +
--    publishable key) and deploy.
-- 3) Phone-test: sign up, feed post (photo + video), story,
--    comment + reactions, friend request, 1:1 chat (text,
--    photo, react, edit, delete), redeem flow, creator post.
