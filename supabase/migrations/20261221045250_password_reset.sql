-- ===========================================================================
-- Password reset by email
--
-- Logins use a hidden Auth email (<username>@users.ptcebu.local) that cannot receive mail,
-- so the reset link is sent by our server to the person's real address in employees.email.
-- The server (secret key, role service_role) calls begin_password_reset() to look up that
-- address and apply rate limits, sends the email, then calls finish_password_reset().
-- Neither function is callable by visitors or signed-in users.
--
-- password_reset_requests is an append-only log (no email addresses, no links) that
-- Admin can read. It is written only by these two functions.
-- ===========================================================================

create type public.password_reset_outcome as enum (
  'pending',      -- looked up, email about to be sent
  'sent',         -- email accepted by the mail server
  'send_failed',  -- the mail server refused or timed out
  'no_account',   -- unknown username, or the login is inactive
  'no_email'      -- the login has no email on file: ask an Admin
);

create table public.password_reset_requests (
  id          uuid primary key default gen_random_uuid(),
  username    text not null,                              -- as typed, lower-cased
  user_id     uuid references public.profiles (id),       -- null when no active login matched
  client_ip   text,
  outcome     public.password_reset_outcome not null,
  created_at  timestamptz not null default now(),
  finished_at timestamptz
);

create index password_reset_requests_username_idx on public.password_reset_requests (username, created_at desc);
create index password_reset_requests_ip_idx       on public.password_reset_requests (client_ip, created_at desc);
create index password_reset_requests_user_idx     on public.password_reset_requests (user_id);

-- ---------------------------------------------------------------------------
-- begin_password_reset(): rate limit, look up the login's real email, log the request.
-- Limits: one request per username per minute, five per username per hour,
-- twenty per client IP per hour. A rate-limited call is answered but not logged,
-- so a flood cannot fill the table.
-- ---------------------------------------------------------------------------
create function public.begin_password_reset(p_username text, p_client_ip text)
returns table (
  request_id uuid,
  user_id    uuid,
  email      text,
  first_name text,
  outcome    text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username   text := lower(trim(coalesce(p_username, '')));
  v_client_ip  text := nullif(trim(coalesce(p_client_ip, '')), '');  -- '' means unknown
  v_user_id    uuid;
  v_email      text;
  v_first_name text;
  v_outcome    public.password_reset_outcome;
  v_request_id uuid;
begin
  if v_username = '' then
    raise exception 'username is required' using errcode = '22023';
  end if;

  if (select count(*) from public.password_reset_requests r
        where r.username = v_username and r.created_at > now() - interval '1 minute') >= 1
     or (select count(*) from public.password_reset_requests r
        where r.username = v_username and r.created_at > now() - interval '1 hour') >= 5
     or (v_client_ip is not null and (select count(*) from public.password_reset_requests r
        where r.client_ip = v_client_ip and r.created_at > now() - interval '1 hour') >= 20)
  then
    return query select null::uuid, null::uuid, null::text, null::text, 'rate_limited'::text;
    return;
  end if;

  select p.id, nullif(trim(e.email), ''), e.first_name
    into v_user_id, v_email, v_first_name
    from public.profiles p
    join public.employees e on e.id = p.employee_id
   where lower(p.username) = v_username
     and p.is_active
     and p.deleted_at is null
     and e.deleted_at is null;

  v_outcome := case
    when v_user_id is null then 'no_account'
    when v_email   is null then 'no_email'
    else 'pending'
  end;

  insert into public.password_reset_requests (username, user_id, client_ip, outcome, finished_at)
  values (v_username, v_user_id, v_client_ip, v_outcome,
          case when v_outcome = 'pending' then null else now() end)
  returning id into v_request_id;

  -- The email address is returned only when a link will be sent.
  return query select
    v_request_id,
    v_user_id,
    case when v_outcome = 'pending' then v_email end,
    case when v_outcome = 'pending' then v_first_name end,
    v_outcome::text;
end;
$$;

-- ---------------------------------------------------------------------------
-- finish_password_reset(): record whether the email went out.
-- ---------------------------------------------------------------------------
create function public.finish_password_reset(p_request_id uuid, p_sent boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.password_reset_requests
     set outcome = case when p_sent then 'sent' else 'send_failed' end::public.password_reset_outcome,
         finished_at = now()
   where id = p_request_id
     and outcome = 'pending';
$$;

revoke all on function public.begin_password_reset(text, text)    from public, anon, authenticated;
revoke all on function public.finish_password_reset(uuid, boolean) from public, anon, authenticated;
grant execute on function public.begin_password_reset(text, text)    to service_role;
grant execute on function public.finish_password_reset(uuid, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- RLS: Admin reads the log. Nobody writes it except the functions above.
-- ---------------------------------------------------------------------------
alter table public.password_reset_requests enable row level security;

revoke all on public.password_reset_requests from public, anon, authenticated;
grant select on public.password_reset_requests to authenticated;

create policy password_reset_requests_select on public.password_reset_requests
  for select to authenticated
  using ((select public.auth_role()) = 'admin');
