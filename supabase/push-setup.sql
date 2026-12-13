-- Neaara phone push notifications: tokens, webhook secret, RPCs, triggers.
-- Run in Supabase SQL editor (project kwsermotidmkdhpnesoc).
-- Replace __PUSH_SECRET__ with the real webhook secret before running.
-- The real secret also lives in Vercel env PUSH_WEBHOOK_SECRET.
-- Never commit the real secret to the repo.

create extension if not exists pg_net;

-- ---------- Push tokens (one row per device) ----------
create table if not exists public.cma_push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique,
  platform text not null default 'android',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cma_push_tokens_user_idx
  on public.cma_push_tokens (user_id);

alter table public.cma_push_tokens enable row level security;

drop policy if exists cma_push_tokens_own on public.cma_push_tokens;
create policy cma_push_tokens_own on public.cma_push_tokens
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete
  on public.cma_push_tokens to authenticated;

-- ---------- App secrets (no policies: only definer functions read) ----------
create table if not exists public.cma_app_secrets (
  key text primary key,
  value text not null
);
alter table public.cma_app_secrets enable row level security;

insert into public.cma_app_secrets (key, value)
values ('push_webhook_secret', '__PUSH_SECRET__')
on conflict (key) do update set value = excluded.value;

-- ---------- RPC: tokens + sender name for the push sender ----------
create or replace function public.cma_push_context(
  p_secret text,
  p_recipient uuid,
  p_sender uuid
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
  v_tokens jsonb;
  v_sender_name text;
begin
  select value into v_secret from public.cma_app_secrets
  where key = 'push_webhook_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    return jsonb_build_object('error', 'unauthorized');
  end if;
  select coalesce(jsonb_agg(token), '[]'::jsonb) into v_tokens
  from public.cma_push_tokens where user_id = p_recipient;
  select full_name into v_sender_name
  from public.cma_community_profiles where user_id = p_sender;
  return jsonb_build_object(
    'tokens', v_tokens,
    'sender_name', coalesce(nullif(v_sender_name, ''), 'Neaara')
  );
end;
$$;
grant execute on function public.cma_push_context(text, uuid, uuid)
  to anon, authenticated;

-- ---------- RPC: prune dead tokens ----------
create or replace function public.cma_push_prune(
  p_secret text,
  p_tokens text[]
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
begin
  select value into v_secret from public.cma_app_secrets
  where key = 'push_webhook_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    return;
  end if;
  delete from public.cma_push_tokens where token = any(p_tokens);
end;
$$;
grant execute on function public.cma_push_prune(text, text[])
  to anon, authenticated;

-- ---------- Webhook sender ----------
create or replace function public.cma_push_webhook(payload jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
begin
  select value into v_secret from public.cma_app_secrets
  where key = 'push_webhook_secret';
  if v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := 'https://neaara-orcin.vercel.app/api/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', v_secret
    ),
    body := payload,
    timeout_milliseconds := 60000
  );
end;
$$;

-- Message insert -> push to every other participant
create or replace function public.cma_push_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  for r in
    select user_id from public.cma_conversation_participants
    where conversation_id = new.conversation_id
      and user_id <> new.sender_id
  loop
    perform public.cma_push_webhook(jsonb_build_object(
      'kind', 'message',
      'recipient_id', r.user_id,
      'sender_id', new.sender_id,
      'conversation_id', new.conversation_id,
      'message_type', new.message_type,
      'content', left(coalesce(new.content, ''), 200)
    ));
  end loop;
  return new;
end;
$$;

drop trigger if exists cma_push_on_message_trg on public.cma_messages;
create trigger cma_push_on_message_trg
  after insert on public.cma_messages
  for each row execute function public.cma_push_on_message();

-- Notification insert -> push to recipient
create or replace function public.cma_push_on_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.cma_push_webhook(jsonb_build_object(
    'kind', 'notification',
    'recipient_id', new.recipient_id,
    'sender_id', new.sender_id,
    'notification_type', new.notification_type,
    'post_id', new.post_id
  ));
  return new;
end;
$$;

drop trigger if exists cma_push_on_notification_trg
  on public.cma_community_notifications;
create trigger cma_push_on_notification_trg
  after insert on public.cma_community_notifications
  for each row execute function public.cma_push_on_notification();

-- ---------- Secret RPCs (webhook secret gates everything) ----------
create or replace function public.cma_verify_push_secret(p_secret text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
begin
  select value into v_secret from public.cma_app_secrets
  where key = 'push_webhook_secret';
  return v_secret is not null and p_secret is not distinct from v_secret;
end;
$$;
grant execute on function public.cma_verify_push_secret(text)
  to anon, authenticated;

create or replace function public.cma_get_app_secret(
  p_secret text,
  p_key text
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
  v_value text;
begin
  select value into v_secret from public.cma_app_secrets
  where key = 'push_webhook_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    return null;
  end if;
  select value into v_value from public.cma_app_secrets
  where key = p_key;
  return v_value;
end;
$$;
grant execute on function public.cma_get_app_secret(text, text)
  to anon, authenticated;

create or replace function public.cma_set_app_secret(
  p_secret text,
  p_key text,
  p_value text
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
begin
  select value into v_secret from public.cma_app_secrets
  where key = 'push_webhook_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    return false;
  end if;
  insert into public.cma_app_secrets (key, value)
  values (p_key, p_value)
  on conflict (key) do update set value = excluded.value;
  return true;
end;
$$;
grant execute on function public.cma_set_app_secret(text, text, text)
  to anon, authenticated;
