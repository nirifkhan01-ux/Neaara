-- Neaara AI server-side replies: message table, RPCs, webhook trigger.
-- Run in Supabase SQL editor (project kwsermotidmkdhpnesoc).
-- Requires supabase/push-setup.sql first (cma_app_secrets + pg_net).

create table if not exists public.cma_ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists cma_ai_messages_user_idx
  on public.cma_ai_messages (user_id, created_at);

alter table public.cma_ai_messages enable row level security;

drop policy if exists cma_ai_messages_own on public.cma_ai_messages;
create policy cma_ai_messages_own on public.cma_ai_messages
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete
  on public.cma_ai_messages to authenticated;

-- History for the reply generator (secret-gated)
create or replace function public.cma_ai_history(
  p_secret text,
  p_user uuid,
  p_limit int default 16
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
    order by created_at desc
    limit greatest(1, least(coalesce(p_limit, 16), 40))
  ) t;
  return jsonb_build_object('messages', v_rows);
end;
$$;
grant execute on function public.cma_ai_history(text, uuid, int)
  to anon, authenticated;

-- Save the assistant reply (secret-gated)
create or replace function public.cma_ai_save_reply(
  p_secret text,
  p_user uuid,
  p_content text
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
  insert into public.cma_ai_messages (user_id, role, content)
  values (p_user, 'assistant', p_content);
  return true;
end;
$$;
grant execute on function public.cma_ai_save_reply(text, uuid, text)
  to anon, authenticated;

-- User message -> ask the server to generate a reply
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
  perform net.http_post(
    url := 'https://neaara-orcin.vercel.app/api/neaara-reply',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', v_secret
    ),
    body := jsonb_build_object('user_id', new.user_id),
    timeout_milliseconds := 30000
  );
  return new;
end;
$$;

drop trigger if exists cma_ai_on_user_message_trg
  on public.cma_ai_messages;
create trigger cma_ai_on_user_message_trg
  after insert on public.cma_ai_messages
  for each row execute function public.cma_ai_on_user_message();
