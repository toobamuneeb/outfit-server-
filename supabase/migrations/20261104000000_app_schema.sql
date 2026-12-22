-- App data, mirroring the Base44 web app entities so prompts and flows port as-is.

-- Style profile lives on profiles (Base44 kept it on User).
alter table public.profiles
  add column if not exists first_name text,
  add column if not exists location text,
  add column if not exists timezone text,
  add column if not exists daily_notification_enabled boolean not null default false,
  add column if not exists apple_calendar_ics_url text,
  add column if not exists body_shape text,
  add column if not exists color_season text,
  add column if not exists style_vibe text[] not null default '{}',
  add column if not exists style_icons text,
  add column if not exists fit_preference text,
  add column if not exists location_climate text[] not null default '{}',
  add column if not exists outfit_feel text[] not null default '{}',
  add column if not exists frankie_should_know text[] not null default '{}',
  add column if not exists your_rules text,
  add column if not exists repeat_tolerance text,
  add column if not exists adventurous integer,
  add column if not exists weekly_rhythm jsonb not null default '{}',
  add column if not exists typical_day text,
  add column if not exists style_profile_completed boolean not null default false;

create table if not exists public.wardrobe_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  brand text,
  category text not null default 'tops' check (category in (
    'tops', 'bottoms', 'dresses', 'co_ord', 'outerwear', 'shoes', 'bags',
    'jewellery', 'sunglasses', 'accessories', 'swimwear', 'movement_wear'
  )),
  is_co_ord boolean not null default false,
  garment_type text check (garment_type in ('top', 'bottom', 'one_piece')),
  color text,
  fit text,
  cost_price numeric,
  style_tags text[] not null default '{}',
  season text not null default 'all',
  image_url text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists wardrobe_items_user_idx on public.wardrobe_items (user_id, updated_at desc);

create table if not exists public.outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text,
  occasion text,
  prompt text,
  items jsonb not null default '[]',
  description text,
  stylist_reasoning text,
  styling_tips jsonb not null default '[]',
  easy_transition jsonb,
  saved boolean not null default false,
  is_the_one boolean not null default false,
  style_category text,
  feedback text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists outfits_user_idx on public.outfits (user_id, created_at desc);

create table if not exists public.scheduled_outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  outfit_id uuid references public.outfits (id) on delete set null,
  date date not null,
  outfit_title text,
  outfit_occasion text,
  outfit_items jsonb not null default '[]',
  outfit_description text,
  reminder_time text not null default '08:00',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists scheduled_outfits_user_idx on public.scheduled_outfits (user_id, date desc);

create table if not exists public.wardrobe_gaps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  summary text,
  gaps jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Owner-only access on every table.
do $$
declare t text;
begin
  foreach t in array array['wardrobe_items', 'outfits', 'scheduled_outfits', 'wardrobe_gaps'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "Owner full access" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t
    );
    execute format(
      'create trigger on_%1$s_updated before update on public.%1$I for each row execute function public.handle_updated_at()',
      t
    );
  end loop;
end $$;

create or replace function public.is_premium(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = p_user
      and s.plan = 'premium'
      and s.status in ('active', 'trialing')
      and (s.current_period_end is null or s.current_period_end > now())
  );
$$;

-- The free wardrobe limit is enforced here; a client check alone can be bypassed.
create or replace function public.enforce_wardrobe_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_premium(new.user_id)
    and (select count(*) from public.wardrobe_items where user_id = new.user_id) >= 50 then
    raise exception 'Your free closet is full — upgrade to keep adding!' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger on_wardrobe_item_insert
  before insert on public.wardrobe_items
  for each row execute function public.enforce_wardrobe_limit();

-- Per-day usage counters. No client policies, so only Edge Functions can touch them.
create table if not exists public.daily_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  kind text not null,
  count integer not null default 0,
  primary key (user_id, day, kind)
);
alter table public.daily_usage enable row level security;

create or replace function public.consume_usage(p_user uuid, p_day date, p_kind text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare used integer;
begin
  insert into public.daily_usage (user_id, day, kind, count)
  values (p_user, p_day, p_kind, 1)
  on conflict (user_id, day, kind) do update set count = public.daily_usage.count + 1
  returning count into used;

  if used > p_limit then
    update public.daily_usage set count = count - 1
    where user_id = p_user and day = p_day and kind = p_kind;
    return false;
  end if;
  return true;
end;
$$;

create or replace function public.refund_usage(p_user uuid, p_day date, p_kind text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.daily_usage set count = greatest(count - 1, 0)
  where user_id = p_user and day = p_day and kind = p_kind;
$$;

revoke execute on function public.consume_usage(uuid, date, text, integer) from public, anon, authenticated;
revoke execute on function public.refund_usage(uuid, date, text) from public, anon, authenticated;

-- Photos: public URLs under a per-user folder, like the web app's public uploads.
insert into storage.buckets (id, name, public)
values ('wardrobe', 'wardrobe', true)
on conflict (id) do nothing;

create policy "Wardrobe images are publicly readable"
  on storage.objects for select
  using (bucket_id = 'wardrobe');

create policy "Users upload to their own wardrobe folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users update their own wardrobe files"
  on storage.objects for update to authenticated
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users delete their own wardrobe files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text);
