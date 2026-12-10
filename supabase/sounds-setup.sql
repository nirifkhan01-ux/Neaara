-- ==================================================
-- NEAARA "USE THIS SOUND" — SOUNDS SETUP
-- Run once in the Supabase SQL editor.
-- Project: kwsermotidmkdhpnesoc (org "Neara")
-- ==================================================
-- cma_sounds: prottek sound-er ekta row.
--   source_type 'library' = alada kore upload kora gan/audio
--   source_type 'reel'    = kono video post-er nijer audio
--                             (post korlei auto toiri hoy)
-- cma_community_posts.sound_id: reel-ta kon sound use kore.
-- Use count alada column-e rakha hoy na — post count
-- kore ber kora hoy, jate kokhono vul na hoy.
-- ==================================================

create table if not exists public.cma_sounds (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    audio_url text not null,
    cover_url text,
    source_type text not null default 'library'
        check (source_type in ('library', 'reel')),
    source_post_id uuid references public.cma_community_posts(id) on delete set null,
    author_id uuid,
    created_at timestamptz not null default now()
);

alter table public.cma_sounds enable row level security;

drop policy if exists "sounds read" on public.cma_sounds;
create policy "sounds read" on public.cma_sounds
    for select using (true);

drop policy if exists "sounds insert own" on public.cma_sounds;
create policy "sounds insert own" on public.cma_sounds
    for insert with check (auth.uid() = author_id);

drop policy if exists "sounds update own" on public.cma_sounds;
create policy "sounds update own" on public.cma_sounds
    for update using (auth.uid() = author_id)
    with check (auth.uid() = author_id);

drop policy if exists "sounds delete own" on public.cma_sounds;
create policy "sounds delete own" on public.cma_sounds
    for delete using (auth.uid() = author_id);

grant select on public.cma_sounds to anon, authenticated;
grant insert, update, delete on public.cma_sounds to authenticated;

alter table public.cma_community_posts
    add column if not exists sound_id uuid
    references public.cma_sounds(id) on delete set null;

create index if not exists cma_sounds_source_post_idx
    on public.cma_sounds (source_post_id);
create index if not exists cma_posts_sound_idx
    on public.cma_community_posts (sound_id);
