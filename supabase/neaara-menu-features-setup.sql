-- =========================================
-- NEAARA — Menu features setup
-- Menu page-er notun feature-gulor jonno table:
-- Groups, Pages, Marketplace, Events, Ad center.
--
-- Kothay run korbe: NEW Neaara Supabase project-er
-- (kwsermotidmkdhpnesoc) SQL Editor-e.
-- Purano CMA project-e NA.
-- Table shuru-te khali thakbe — kono fake data nai.
-- =========================================

-- ---------- Groups ----------
create table if not exists public.cma_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.cma_groups enable row level security;

drop policy if exists "Groups read" on public.cma_groups;
create policy "Groups read" on public.cma_groups
  for select using (auth.role() = 'authenticated');

drop policy if exists "Groups create" on public.cma_groups;
create policy "Groups create" on public.cma_groups
  for insert with check (auth.uid() = created_by);

drop policy if exists "Groups update own" on public.cma_groups;
create policy "Groups update own" on public.cma_groups
  for update using (auth.uid() = created_by)
  with check (auth.uid() = created_by);

drop policy if exists "Groups delete own" on public.cma_groups;
create policy "Groups delete own" on public.cma_groups
  for delete using (auth.uid() = created_by);

-- ---------- Pages ----------
create table if not exists public.cma_pages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.cma_pages enable row level security;

drop policy if exists "Pages read" on public.cma_pages;
create policy "Pages read" on public.cma_pages
  for select using (auth.role() = 'authenticated');

drop policy if exists "Pages create" on public.cma_pages;
create policy "Pages create" on public.cma_pages
  for insert with check (auth.uid() = created_by);

drop policy if exists "Pages update own" on public.cma_pages;
create policy "Pages update own" on public.cma_pages
  for update using (auth.uid() = created_by)
  with check (auth.uid() = created_by);

drop policy if exists "Pages delete own" on public.cma_pages;
create policy "Pages delete own" on public.cma_pages
  for delete using (auth.uid() = created_by);

-- ---------- Marketplace items ----------
create table if not exists public.cma_marketplace_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  price numeric(12, 2) not null default 0 check (price >= 0),
  description text,
  image_url text,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.cma_marketplace_items enable row level security;

drop policy if exists "Marketplace read" on public.cma_marketplace_items;
create policy "Marketplace read" on public.cma_marketplace_items
  for select using (auth.role() = 'authenticated');

drop policy if exists "Marketplace create" on public.cma_marketplace_items;
create policy "Marketplace create" on public.cma_marketplace_items
  for insert with check (auth.uid() = created_by);

drop policy if exists "Marketplace update own" on public.cma_marketplace_items;
create policy "Marketplace update own" on public.cma_marketplace_items
  for update using (auth.uid() = created_by)
  with check (auth.uid() = created_by);

drop policy if exists "Marketplace delete own" on public.cma_marketplace_items;
create policy "Marketplace delete own" on public.cma_marketplace_items
  for delete using (auth.uid() = created_by);

-- ---------- Events ----------
create table if not exists public.cma_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  event_date date not null,
  description text,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.cma_events enable row level security;

drop policy if exists "Events read" on public.cma_events;
create policy "Events read" on public.cma_events
  for select using (auth.role() = 'authenticated');

drop policy if exists "Events create" on public.cma_events;
create policy "Events create" on public.cma_events
  for insert with check (auth.uid() = created_by);

drop policy if exists "Events update own" on public.cma_events;
create policy "Events update own" on public.cma_events
  for update using (auth.uid() = created_by)
  with check (auth.uid() = created_by);

drop policy if exists "Events delete own" on public.cma_events;
create policy "Events delete own" on public.cma_events
  for delete using (auth.uid() = created_by);

-- ---------- Ad center (promotion requests — admin review) ----------
-- Eta kono chalu ads system na: user request pathay,
-- admin pore review kore.
create table if not exists public.cma_ad_requests (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  ad_text text not null,
  budget numeric(12, 2) not null default 0 check (budget >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.cma_ad_requests enable row level security;

-- Shob logged-in user list dekhte parbe (read),
-- kintu nijer request-i banate/pariborton korte parbe.
drop policy if exists "Ad requests read" on public.cma_ad_requests;
create policy "Ad requests read" on public.cma_ad_requests
  for select using (auth.role() = 'authenticated');

drop policy if exists "Ad requests create" on public.cma_ad_requests;
create policy "Ad requests create" on public.cma_ad_requests
  for insert with check (auth.uid() = created_by);

drop policy if exists "Ad requests update own" on public.cma_ad_requests;
create policy "Ad requests update own" on public.cma_ad_requests
  for update using (auth.uid() = created_by)
  with check (auth.uid() = created_by);

drop policy if exists "Ad requests delete own" on public.cma_ad_requests;
create policy "Ad requests delete own" on public.cma_ad_requests
  for delete using (auth.uid() = created_by);

-- ---------- Indexes ----------
create index if not exists cma_groups_created_at_idx
  on public.cma_groups (created_at desc);
create index if not exists cma_pages_created_at_idx
  on public.cma_pages (created_at desc);
create index if not exists cma_marketplace_items_created_at_idx
  on public.cma_marketplace_items (created_at desc);
create index if not exists cma_events_event_date_idx
  on public.cma_events (event_date asc);
create index if not exists cma_ad_requests_created_by_idx
  on public.cma_ad_requests (created_by, created_at desc);
