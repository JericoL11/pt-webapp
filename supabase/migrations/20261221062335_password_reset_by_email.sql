-- ===========================================================================
-- Password reset: ask by EMAIL ADDRESS only (not by username)
--
-- begin_password_reset() now takes the email address the person types and matches it against
-- the real email on their employee record. It returns the matched login's username, which the
-- server needs to create the recovery token for the hidden login email.
--
-- Changes from 20261221045250_password_reset.sql:
--  - input is an email address; a username is refused;
--  - rate limits count per account (user_id) as well as per typed address;
--  - a typed address that matches nobody is logged as a fingerprint (md5), never as the
--    address itself, so the reset log still holds no email addresses;
--  - if two or more active logins share the address, nothing is sent (outcome 'ambiguous'):
--    the link could not say which account it is for. Those users ask an Admin.
-- Nothing is ever sent for unknown addresses or inactive logins.
-- ===========================================================================

alter type public.password_reset_outcome add value if not exists 'ambiguous';

comment on column public.password_reset_requests.username is
  'The matched login''s username (lower-cased), or email:<md5> when the typed address matched nobody. Never an email address.';

drop function public.begin_password_reset(text, text);

create function public.begin_password_reset(p_email text, p_client_ip text)
returns table (
  request_id uuid,
  user_id    uuid,
  username   text,
  email      text,
  first_name text,
  outcome    text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_input      text := lower(trim(coalesce(p_email, '')));
  v_client_ip  text := nullif(trim(coalesce(p_client_ip, '')), '');  -- '' means unknown
  v_matches    integer;
  v_user_id    uuid;
  v_username   text;
  v_email      text;
  v_first_name text;
  v_log_key    text;
  v_outcome    public.password_reset_outcome;
  v_request_id uuid;
begin
  if v_input = '' or position('@' in v_input) = 0 then
    raise exception 'an email address is required' using errcode = '22023';
  end if;

  -- Find the login by its employee email. More than one active match means "ambiguous".
  select count(*), min(p.id::text)::uuid
    into v_matches, v_user_id
    from public.profiles p
    join public.employees e on e.id = p.employee_id
   where p.is_active
     and p.deleted_at is null
     and e.deleted_at is null
     and lower(trim(e.email)) = v_input;

  if v_matches = 1 then
    select p.username, nullif(trim(e.email), ''), e.first_name
      into v_username, v_email, v_first_name
      from public.profiles p
      join public.employees e on e.id = p.employee_id
     where p.id = v_user_id;
  else
    v_user_id := null;
  end if;

  -- The log key never holds an email address.
  v_log_key := coalesce(lower(v_username), 'email:' || md5(v_input));

  -- Rate limits: per account (or per typed address when nothing matched), and per client IP.
  if (select count(*) from public.password_reset_requests r
        where (r.username = v_log_key or (v_user_id is not null and r.user_id = v_user_id))
          and r.created_at > now() - interval '1 minute') >= 1
     or (select count(*) from public.password_reset_requests r
        where (r.username = v_log_key or (v_user_id is not null and r.user_id = v_user_id))
          and r.created_at > now() - interval '1 hour') >= 5
     or (v_client_ip is not null and (select count(*) from public.password_reset_requests r
        where r.client_ip = v_client_ip and r.created_at > now() - interval '1 hour') >= 20)
  then
    return query select null::uuid, null::uuid, null::text, null::text, null::text, 'rate_limited'::text;
    return;
  end if;

  v_outcome := case
    when v_matches > 1     then 'ambiguous'
    when v_user_id is null then 'no_account'
    when v_email   is null then 'no_email'
    else 'pending'
  end;

  insert into public.password_reset_requests (username, user_id, client_ip, outcome, finished_at)
  values (v_log_key, v_user_id, v_client_ip, v_outcome,
          case when v_outcome = 'pending' then null else now() end)
  returning id into v_request_id;

  -- Details are returned only when a link will be sent.
  return query select
    v_request_id,
    v_user_id,
    case when v_outcome = 'pending' then v_username end,
    case when v_outcome = 'pending' then v_email end,
    case when v_outcome = 'pending' then v_first_name end,
    v_outcome::text;
end;
$$;

revoke all on function public.begin_password_reset(text, text) from public, anon, authenticated;
grant execute on function public.begin_password_reset(text, text) to service_role;
