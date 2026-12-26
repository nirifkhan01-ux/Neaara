-- Neaara Top 5 (2026-12-26): safety, repost credit, caption, view tracking
-- Admin panel nai: report shudhu record hoy, reporter nije chara keu porte pare na.
alter table public.cma_community_posts
  add column if not exists ai_generated boolean not null default false,
  add column if not exists caption_bn text,
  add column if not exists original_post_id uuid references public.cma_community_posts(id) on delete set null,
  add column if not exists repost_of uuid references public.cma_community_posts(id) on delete set null;

create table if not exists public.neaara_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('post','comment','user')),
  target_id uuid,
  target_user_id uuid,
  reason text not null check (char_length(reason) between 1 and 200),
  created_at timestamptz not null default now()
);
alter table public.neaara_reports enable row level security;
drop policy if exists neaara_reports_insert_own on public.neaara_reports;
create policy neaara_reports_insert_own on public.neaara_reports
  for insert to authenticated with check (reporter_id = auth.uid());
drop policy if exists neaara_reports_select_own on public.neaara_reports;
create policy neaara_reports_select_own on public.neaara_reports
  for select to authenticated using (reporter_id = auth.uid());

create table if not exists public.neaara_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null,
  kind text not null check (kind in ('block','mute')),
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id, kind)
);
alter table public.neaara_blocks enable row level security;
drop policy if exists neaara_blocks_all_own on public.neaara_blocks;
create policy neaara_blocks_all_own on public.neaara_blocks
  for all to authenticated
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

create table if not exists public.neaara_post_views (
  post_id uuid not null references public.cma_community_posts(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, viewer_id)
);
alter table public.neaara_post_views enable row level security;
drop policy if exists neaara_post_views_insert_own on public.neaara_post_views;
create policy neaara_post_views_insert_own on public.neaara_post_views
  for insert to authenticated with check (viewer_id = auth.uid());
drop policy if exists neaara_post_views_select_own_or_post_owner on public.neaara_post_views;
create policy neaara_post_views_select_own_or_post_owner on public.neaara_post_views
  for select to authenticated using (
    viewer_id = auth.uid()
    or exists (select 1 from public.cma_community_posts p
               where p.id = post_id and p.user_id = auth.uid())
  );
