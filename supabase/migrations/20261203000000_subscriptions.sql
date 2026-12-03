-- Paid plans. A user without a row here is on the free plan.
--
-- Users can read their own row but never write it: rows come from the Stripe
-- webhook (server code with the secret key) or, for complimentary Pro, from
-- the SQL editor. The app reads the row to decide the plan.

create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'pro' check (plan in ('pro')),
  -- Stripe's subscription statuses, so the webhook can copy them as they are.
  status text not null check (status in (
    'active', 'trialing', 'past_due', 'canceled', 'unpaid',
    'incomplete', 'incomplete_expired', 'paused'
  )),
  -- 'stripe' for paying customers, 'comp' for Pro given for free.
  source text not null check (source in ('stripe', 'comp')),
  billing_interval text check (billing_interval in ('month', 'year')),
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A Stripe row always names its customer and subscription.
  check (source <> 'stripe' or (stripe_customer_id is not null and stripe_subscription_id is not null))
);

alter table public.subscriptions enable row level security;

revoke all on public.subscriptions from public, anon, authenticated;
grant select on public.subscriptions to authenticated;

create policy "Users can view their own subscription"
  on public.subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);
