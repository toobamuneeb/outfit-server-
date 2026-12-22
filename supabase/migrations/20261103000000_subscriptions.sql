-- Free vs Premium. No row means the user is on the free plan.
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'premium')),
  status text not null default 'active'
    check (status in ('active', 'trialing', 'canceled', 'expired')),
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

-- Users can read their plan but never change it: with no insert/update/delete
-- policies, only the service role (the future payment webhook) can write here.
create policy "Users can view their own subscription"
  on public.subscriptions for select
  using (auth.uid() = user_id);

create trigger on_subscriptions_updated
  before update on public.subscriptions
  for each row execute function public.handle_updated_at();
