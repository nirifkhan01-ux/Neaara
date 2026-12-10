-- Neaara video: description + custom thumbnail (2026-12-11).
-- Run on the NEW Supabase project (ref kwsermotidmkdhpnesoc, org Neara).
alter table public.cma_community_posts
  add column if not exists description text,
  add column if not exists thumbnail_url text;
