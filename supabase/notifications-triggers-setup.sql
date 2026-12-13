-- Neaara in-app notifications: writer triggers
-- Project: kwsermotidmkdhpnesoc (org Neara) ONLY.
-- Creates notification rows for: post reaction, comment reaction,
-- comment, reply, friend request, friend accept.
-- Self-actions never notify. Repeat reactions from the same person
-- on the same post/comment do not stack while one is still unread.

create or replace function public.cma_notify(
  p_recipient uuid,
  p_sender uuid,
  p_post uuid,
  p_type text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_recipient is null or p_sender is null or p_recipient = p_sender then
    return;
  end if;
  -- Dedupe: same unread notification already waiting -> skip.
  if exists (
    select 1 from public.cma_community_notifications
    where recipient_id = p_recipient
      and sender_id = p_sender
      and notification_type = p_type
      and coalesce(post_id, '00000000-0000-0000-0000-000000000000'::uuid)
          = coalesce(p_post, '00000000-0000-0000-0000-000000000000'::uuid)
      and is_read = false
      and created_at > now() - interval '1 hour'
  ) then
    return;
  end if;
  insert into public.cma_community_notifications
    (recipient_id, sender_id, post_id, notification_type)
  values (p_recipient, p_sender, p_post, p_type);
end;
$$;

-- 1) Post reaction -> post author
create or replace function public.cma_notify_post_reaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author uuid;
begin
  select user_id into v_author
  from public.cma_community_posts where id = new.post_id;
  perform public.cma_notify(v_author, new.user_id, new.post_id, 'reaction');
  return new;
end;
$$;

drop trigger if exists cma_notify_post_reaction_trg
  on public.cma_community_reactions;
create trigger cma_notify_post_reaction_trg
  after insert on public.cma_community_reactions
  for each row execute function public.cma_notify_post_reaction();

-- 2) Comment reaction -> comment author
create or replace function public.cma_notify_comment_reaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_author uuid;
  v_post uuid;
begin
  select user_id, post_id into v_author, v_post
  from public.cma_community_comments where id = new.comment_id;
  perform public.cma_notify(v_author, new.user_id, v_post, 'comment_reaction');
  return new;
end;
$$;

drop trigger if exists cma_notify_comment_reaction_trg
  on public.cma_community_comment_reactions;
create trigger cma_notify_comment_reaction_trg
  after insert on public.cma_community_comment_reactions
  for each row execute function public.cma_notify_comment_reaction();

-- 3) Comment -> post author; Reply -> parent comment author
--    (and post author too, if a different person)
create or replace function public.cma_notify_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_post_author uuid;
  v_parent_author uuid;
begin
  select user_id into v_post_author
  from public.cma_community_posts where id = new.post_id;

  if new.parent_id is null then
    perform public.cma_notify(v_post_author, new.user_id, new.post_id, 'comment');
  else
    select user_id into v_parent_author
    from public.cma_community_comments where id = new.parent_id;
    perform public.cma_notify(v_parent_author, new.user_id, new.post_id, 'reply');
    if v_post_author is distinct from v_parent_author then
      perform public.cma_notify(v_post_author, new.user_id, new.post_id, 'comment');
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists cma_notify_comment_trg
  on public.cma_community_comments;
create trigger cma_notify_comment_trg
  after insert on public.cma_community_comments
  for each row execute function public.cma_notify_comment();

-- 4) Friend request -> addressee
create or replace function public.cma_notify_friend_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'pending' then
    perform public.cma_notify(new.addressee_id, new.requester_id, null, 'friend_request');
  end if;
  return new;
end;
$$;

drop trigger if exists cma_notify_friend_request_trg
  on public.cma_community_friendships;
create trigger cma_notify_friend_request_trg
  after insert on public.cma_community_friendships
  for each row execute function public.cma_notify_friend_request();

-- 5) Friend accept -> requester
create or replace function public.cma_notify_friend_accept()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status = 'pending' and new.status = 'accepted' then
    perform public.cma_notify(new.requester_id, new.addressee_id, null, 'friend_accept');
  end if;
  return new;
end;
$$;

drop trigger if exists cma_notify_friend_accept_trg
  on public.cma_community_friendships;
create trigger cma_notify_friend_accept_trg
  after update of status on public.cma_community_friendships
  for each row execute function public.cma_notify_friend_accept();
