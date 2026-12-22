-- Admin portal (server/app/admin). Everything here is for the service role only:
-- the app's own users can't read these tables or call these functions.

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- What each role may do is in server/lib/admin/roles.ts. No default, so it is always a choice.
  role text not null check (role in ('owner', 'admin', 'support')),
  -- Set while they still have the temporary password another admin gave them.
  must_change_password boolean not null default false,
  -- Portal sessions started before this are signed out.
  sessions_valid_from timestamptz not null default '-infinity',
  created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated;
grant select, insert, update, delete on public.admin_users to service_role;

-- The portal must always have an owner, or nobody could manage it.
create or replace function public.keep_one_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'owner' and (tg_op = 'DELETE' or new.role <> 'owner') then
    -- Locks the owners, so two of them can't remove each other at the same moment.
    perform 1 from public.admin_users a where a.role = 'owner' order by a.user_id for update;
    if not exists (
      select 1 from public.admin_users a where a.role = 'owner' and a.user_id <> old.user_id
    ) then
      raise exception 'The portal needs at least one owner' using errcode = 'P0001';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create or replace trigger on_admin_owner_change
  before update or delete on public.admin_users
  for each row execute function public.keep_one_owner();

-- Who did what. Ids and emails are copies, so entries outlive deleted accounts.
create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid,
  admin_email text,
  action text not null,
  status text not null default 'done' check (status in ('started', 'done', 'failed')),
  target_id uuid,
  target_email text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_log_created_idx on public.admin_audit_log (created_at desc);
alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;
grant select, insert, update, delete on public.admin_audit_log to service_role;

create or replace function public.admin_dashboard()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'users', (select count(*) from auth.users),
    'new_24h', (select count(*) from auth.users u where u.created_at > now() - interval '24 hours'),
    'new_7d', (select count(*) from auth.users u where u.created_at > now() - interval '7 days'),
    'blocked', (select count(*) from auth.users u where u.banned_until > now()),
    'premium', (select count(*) from public.subscriptions s where public.is_premium(s.user_id)),
    'active_7d', (
      select count(distinct d.user_id) from public.daily_usage d
      where d.kind = 'ai_call' and d.count > 0 and d.day > current_date - 7
    ),
    'ai_today', (
      select coalesce(sum(d.count), 0) from public.daily_usage d
      where d.kind = 'ai_call' and d.day = current_date
    ),
    'ai_7d', (
      select coalesce(sum(d.count), 0) from public.daily_usage d
      where d.kind = 'ai_call' and d.day > current_date - 7
    ),
    'looks', (select count(*) from public.outfits),
    'looks_7d', (select count(*) from public.outfits o where o.created_at > now() - interval '7 days'),
    'closet_items', (select count(*) from public.wardrobe_items)
  );
$$;

-- p_filter: all | premium | free | blocked | ended (had a plan that is no longer active)
create or replace function public.admin_list_users(
  p_search text default '',
  p_filter text default 'all',
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  id uuid,
  email text,
  name text,
  joined_at timestamptz,
  last_sign_in_at timestamptz,
  blocked boolean,
  premium boolean,
  period_end timestamptz,
  total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with people as (
    select
      u.id as uid,
      u.email::text as mail,
      coalesce(nullif(p.display_name, ''), nullif(p.full_name, ''), nullif(p.first_name, '')) as label,
      u.created_at as joined,
      u.last_sign_in_at as seen,
      coalesce(u.banned_until > now(), false) as is_blocked,
      public.is_premium(u.id) as has_premium,
      s.current_period_end as ends,
      s.status as plan_status,
      s.plan as plan_name
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.subscriptions s on s.user_id = u.id
  )
  select x.uid, x.mail, x.label, x.joined, x.seen, x.is_blocked, x.has_premium, x.ends, count(*) over ()
  from people x
  where (
      coalesce(p_search, '') = ''
      or position(lower(p_search) in lower(coalesce(x.mail, ''))) > 0
      or position(lower(p_search) in lower(coalesce(x.label, ''))) > 0
    )
    and case p_filter
      when 'premium' then x.has_premium
      when 'free' then not x.has_premium
      when 'blocked' then x.is_blocked
      when 'ended' then not x.has_premium
        and (x.plan_name = 'premium' or x.plan_status in ('canceled', 'expired'))
      else true
    end
  order by x.joined desc, x.uid
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

-- Counts only: the portal never reads a user's photos or looks.
create or replace function public.admin_user_detail(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', u.id,
    'email', u.email,
    'name', coalesce(nullif(p.display_name, ''), nullif(p.full_name, ''), nullif(p.first_name, '')),
    'joined_at', u.created_at,
    'last_sign_in_at', u.last_sign_in_at,
    'email_confirmed', u.email_confirmed_at is not null,
    'blocked', coalesce(u.banned_until > now(), false),
    'is_admin', exists (select 1 from public.admin_users a where a.user_id = u.id),
    'location', p.location,
    'timezone', p.timezone,
    'style_profile_completed', coalesce(p.style_profile_completed, false),
    'daily_email', coalesce(p.daily_notification_enabled, false),
    'premium', public.is_premium(u.id),
    'period_end', s.current_period_end,
    'closet_items', (select count(*) from public.wardrobe_items w where w.user_id = u.id),
    'looks', (select count(*) from public.outfits o where o.user_id = u.id),
    'saved_looks', (select count(*) from public.outfits o where o.user_id = u.id and o.saved),
    'planned_looks', (select count(*) from public.scheduled_outfits c where c.user_id = u.id),
    'ai_30d', (
      select coalesce(sum(d.count), 0) from public.daily_usage d
      where d.user_id = u.id and d.kind = 'ai_call' and d.day > current_date - 30
    )
  )
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.subscriptions s on s.user_id = u.id
  where u.id = p_user;
$$;

create or replace function public.admin_list_admins()
returns table (
  id uuid,
  email text,
  name text,
  role text,
  must_change_password boolean,
  last_sign_in_at timestamptz,
  blocked boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    a.user_id,
    u.email::text,
    coalesce(nullif(p.display_name, ''), nullif(p.full_name, ''), nullif(p.first_name, '')),
    a.role,
    a.must_change_password,
    u.last_sign_in_at,
    coalesce(u.banned_until > now(), false)
  from public.admin_users a
  join auth.users u on u.id = a.user_id
  left join public.profiles p on p.id = a.user_id
  order by array_position(array['owner', 'admin', 'support'], a.role), u.email;
$$;

-- An existing account with this email, or null.
create or replace function public.admin_find_account(p_email text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', u.id,
    'confirmed', u.email_confirmed_at is not null,
    'blocked', coalesce(u.banned_until > now(), false),
    'is_admin', exists (select 1 from public.admin_users a where a.user_id = u.id)
  )
  from auth.users u
  where lower(u.email) = lower(p_email)
  limit 1;
$$;

-- AI requests per day, per feature and per user. p_user null means everyone.
-- Feature counts are stored as kind 'fn:<name>', written by server/lib/shared/policy.ts.
create or replace function public.admin_ai_usage(p_days integer default 30, p_user uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with bounds as (
    select current_date - (least(greatest(p_days, 1), 90) - 1) as first_day
  ),
  usage as (
    select d.* from public.daily_usage d, bounds b
    where d.day >= b.first_day and d.count > 0 and (p_user is null or d.user_id = p_user)
  )
  select jsonb_build_object(
    'daily', (
      select jsonb_agg(jsonb_build_object('day', g.day::date, 'count', (
        select coalesce(sum(x.count), 0) from usage x where x.kind = 'ai_call' and x.day = g.day::date
      )) order by g.day)
      from bounds b,
        generate_series(b.first_day::timestamp, current_date::timestamp, interval '1 day') as g(day)
    ),
    'features', (
      select coalesce(jsonb_agg(jsonb_build_object('name', f.name, 'count', f.total) order by f.total desc), '[]')
      from (
        select substr(x.kind, 4) as name, sum(x.count) as total
        from usage x where x.kind like 'fn:%' group by x.kind
      ) f
    ),
    'top_users', (
      select coalesce(jsonb_agg(jsonb_build_object('id', t.user_id, 'email', t.email, 'count', t.total) order by t.total desc), '[]')
      from (
        select x.user_id, u.email::text as email, sum(x.count) as total
        from usage x join auth.users u on u.id = x.user_id
        where x.kind = 'ai_call'
        group by x.user_id, u.email
        order by total desc
        limit 20
      ) t
    )
  );
$$;

revoke execute on function public.keep_one_owner() from public, anon, authenticated;
revoke execute on function public.admin_list_admins() from public, anon, authenticated;
revoke execute on function public.admin_find_account(text) from public, anon, authenticated;
grant execute on function public.admin_list_admins() to service_role;
grant execute on function public.admin_find_account(text) to service_role;
revoke execute on function public.admin_dashboard() from public, anon, authenticated;
revoke execute on function public.admin_list_users(text, text, integer, integer) from public, anon, authenticated;
revoke execute on function public.admin_user_detail(uuid) from public, anon, authenticated;
revoke execute on function public.admin_ai_usage(integer, uuid) from public, anon, authenticated;
grant execute on function public.admin_dashboard() to service_role;
grant execute on function public.admin_list_users(text, text, integer, integer) to service_role;
grant execute on function public.admin_user_detail(uuid) to service_role;
grant execute on function public.admin_ai_usage(integer, uuid) to service_role;
