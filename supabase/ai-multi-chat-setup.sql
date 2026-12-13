-- Neaara AI multi-chat: chat list table + chat_id on messages.
-- Run in Supabase SQL editor (project kwsermotidmkdhpnesoc).
-- Requires supabase/ai-reply-setup.sql first.

create table if not exists public.cma_ai_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cma_ai_chats_user_idx
  on public.cma_ai_chats (user_id, updated_at desc);

alter table public.cma_ai_chats enable row level security;

drop policy if exists cma_ai_chats_own on public.cma_ai_chats;
create policy cma_ai_chats_own on public.cma_ai_chats
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete
  on public.cma_ai_chats to authenticated;

alter table public.cma_ai_messages
  add column if not exists chat_id uuid
  references public.cma_ai_chats(id) on delete cascade;
create index if not exists cma_ai_messages_chat_idx
  on public.cma_ai_messages (chat_id, created_at);

-- History for one chat (secret-gated). p_chat null = old single thread.
create or replace function public.cma_ai_history(
  p_secret text,
  p_user uuid,
  p_limit int default 16,
  p_chat uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
  v_rows jsonb;
begin
  select value into v_secret from public.cma_app_secrets
  where key = 'push_webhook_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    return jsonb_build_object('error', 'unauthorized');
  end if;
  select coalesce(jsonb_agg(row_to_json(t) order by t.created_at), '[]'::jsonb)
  into v_rows
  from (
    select role, content, created_at
    from public.cma_ai_messages
    where user_id = p_user
      and (p_chat is null or chat_id = p_chat)
    order by created_at desc
    limit greatest(1, least(coalesce(p_limit, 16), 40))
  ) t;
  return jsonb_build_object('messages', v_rows);
end;
$$;
grant execute on function public.cma_ai_history(text, uuid, int, uuid)
  to anon, authenticated;

-- Save assistant reply into the same chat (secret-gated)
create or replace function public.cma_ai_save_reply(
  p_secret text,
  p_user uuid,
  p_content text,
  p_chat uuid default null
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
  insert into public.cma_ai_messages (user_id, role, content, chat_id)
  values (p_user, 'assistant', p_content, p_chat);
  if p_chat is not null then
    update public.cma_ai_chats set updated_at = now() where id = p_chat;
  end if;
  return true;
end;
$$;
grant execute on function public.cma_ai_save_reply(text, uuid, text, uuid)
  to anon, authenticated;

-- Trigger now passes chat_id too
create or replace function public.cma_ai_on_user_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
begin
  if new.role <> 'user' then
    return new;
  end if;
  select value into v_secret from public.cma_app_secrets
  where key = 'push_webhook_secret';
  if v_secret is null then
    return new;
  end if;
  if new.chat_id is not null then
    update public.cma_ai_chats set updated_at = now()
    where id = new.chat_id;
  end if;
  perform net.http_post(
    url := 'https://neaara-orcin.vercel.app/api/neaara-reply',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', v_secret
    ),
    body := jsonb_build_object(
      'user_id', new.user_id,
      'chat_id', new.chat_id
    ),
    timeout_milliseconds := 60000
  );
  return new;
end;
$$;

-- Dedupe: app-e streaming answer agei save hole server reply/push skip
create or replace function public.cma_ai_save_reply(
  p_secret text,
  p_user uuid,
  p_content text,
  p_chat uuid default null
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
  v_last_user timestamptz;
begin
  select value into v_secret from public.cma_app_secrets
  where key = 'push_webhook_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    return false;
  end if;
  select max(created_at) into v_last_user
  from public.cma_ai_messages
  where user_id = p_user and role = 'user'
    and (p_chat is null or chat_id = p_chat);
  if v_last_user is not null and exists (
    select 1 from public.cma_ai_messages
    where user_id = p_user and role = 'assistant'
      and (p_chat is null or chat_id = p_chat)
      and created_at > v_last_user
  ) then
    return false;
  end if;
  insert into public.cma_ai_messages (user_id, role, content, chat_id)
  values (p_user, 'assistant', p_content, p_chat);
  if p_chat is not null then
    update public.cma_ai_chats set updated_at = now() where id = p_chat;
  end if;
  return true;
end;
$$;
grant execute on function public.cma_ai_save_reply(text, uuid, text, uuid)
  to anon, authenticated;
