-- =========================================
-- NEAARA — Profile views setup
-- TikTok-style profile viewers: ke profile
-- dekhlo, kokhon (Dhaka time UI-te dekhabe).
--
-- Kothay run korbe: NEW Neaara Supabase project-er
-- (kwsermotidmkdhpnesoc) SQL Editor-e.
-- Purano CMA project-e NA.
-- Table shuru-te khali thakbe — kono fake viewer nai.
-- =========================================

-- ---------- Profile views ----------
-- Ek viewer-er jonno ek row: notun view purano row-r
-- viewed_at update kore (upsert, onConflict).
create table if not exists public.cma_profile_views (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references auth.users (id) on delete cascade,
  viewer_id uuid not null references auth.users (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  unique (profile_id, viewer_id)
);

alter table public.cma_profile_views enable row level security;

-- Ke dekhlo (viewer list) shudhu profile-r malik dekhte
-- parbe. Count shob logged-in user RPC diye pabe.
drop policy if exists "Profile views read own" on public.cma_profile_views;
create policy "Profile views read own" on public.cma_profile_views
  for select using (auth.uid() = profile_id);

drop policy if exists "Profile views insert own" on public.cma_profile_views;
create policy "Profile views insert own" on public.cma_profile_views
  for insert with check (auth.uid() = viewer_id);

drop policy if exists "Profile views update own" on public.cma_profile_views;
create policy "Profile views update own" on public.cma_profile_views
  for update using (auth.uid() = viewer_id)
  with check (auth.uid() = viewer_id);

drop policy if exists "Profile views delete own" on public.cma_profile_views;
create policy "Profile views delete own" on public.cma_profile_views
  for delete using (auth.uid() = viewer_id);

-- ---------- Table privileges ----------
-- ASHOL BUG (2026-12-07): RLS policy thakleo table-level
-- GRANT na thakle authenticated user-er shob query
-- "permission denied for table cma_profile_views" (42501)
-- diye fail kore — RLS evaluate howar agei. Tai view
-- record hoto na, table khali thakto. Kintu count RPC
-- SECURITY DEFINER bole 0 dekhato, tai mone hoto shob thik.
-- Eijonno authenticated-ke GRANT ditei hobe.
grant select, insert, update, delete on public.cma_profile_views to authenticated;

-- ---------- View count (shudhu shongkha, list na) ----------
-- Jekono logged-in user jekono profile-er view count
-- pete parbe; ke dekhlo ta ei function dey na.
create or replace function public.cma_profile_view_count(p_profile_id uuid)
returns bigint
language sql
security definer
stable
as $$
  select count(*) from public.cma_profile_views where profile_id = p_profile_id;
$$;

grant execute on function public.cma_profile_view_count(uuid) to authenticated;

-- ---------- Indexes ----------
create index if not exists cma_profile_views_profile_idx
  on public.cma_profile_views (profile_id, viewed_at desc);
create index if not exists cma_profile_views_viewer_idx
  on public.cma_profile_views (viewer_id, viewed_at desc);
