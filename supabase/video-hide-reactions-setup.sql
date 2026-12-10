-- Neaara video: hide reaction count (2026-12-11).
-- Run on the NEW Supabase project (ref kwsermotidmkdhpnesoc, org Neara).
alter table public.cma_community_posts
  add column if not exists hide_reactions boolean not null default false;
