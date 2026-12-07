-- Neaara Reels share count (2026-12-07)
-- Reels-er Share button-er niche ashol share count dekhay.
-- Run this once in the NEW Supabase project (kwsermotidmkdhpnesoc).
-- Idempotent: safe to re-run.
-- NOTE: SQL na chalano porjonto share count shudhu lukano thakbe
-- (Like/Comment count age thekei kaj kore); Reels cholbe, kichu
-- vangbe na.

create table if not exists public.cma_community_shares (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.cma_community_posts(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists cma_community_shares_post_idx
  on public.cma_community_shares (post_id);

alter table public.cma_community_shares enable row level security;

drop policy if exists "cma_community_shares_select" on public.cma_community_shares;
create policy "cma_community_shares_select" on public.cma_community_shares
  for select using (auth.role() = 'authenticated');

drop policy if exists "cma_community_shares_insert_own" on public.cma_community_shares;
create policy "cma_community_shares_insert_own" on public.cma_community_shares
  for insert with check (auth.uid() = user_id or user_id is null);

-- RLS policy eka jothesto na — table GRANT-o lagbe (naile 42501).
grant select, insert on public.cma_community_shares to authenticated;
