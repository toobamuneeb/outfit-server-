# Supabase setup

Run these once for each Supabase project.

## 1. Database

In the dashboard's **SQL Editor**, run the files in `migrations/` in filename order:

1. `20261016000000_initial_schema.sql`
2. `20261103000000_subscriptions.sql`
3. `20261104000000_app_schema.sql`
4. `20261105000000_outfit_weather_contingency.sql`
5. `20261222000000_admin_portal.sql` (then add an admin, see `server/README.md`)

Or with the CLI: `npx supabase link --project-ref <ref>`, then `npx supabase db push`.

## 2. App keys

Add to `.env` (or `.env.local` for local-only runs; EAS builds only see `.env`):

```
EXPO_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon or publishable key>
```

## 3. Email codes

**Authentication → Email Templates**: put `{{ .Token }}` in **Confirm signup** and **Reset password**.
**Authentication → Sign In / Providers → Email**: keep **Confirm email** on.

## 4. Server

The AI features run on the Next.js server in `server/`, not on Supabase Edge Functions. See `server/README.md` for its keys, deployment and the morning email schedule.

## Giving a user Premium for testing

Payments aren't connected yet. Only the service role or the SQL Editor can change a plan:

```sql
insert into public.subscriptions (user_id, plan, status)
values ('<user id>', 'premium', 'active')
on conflict (user_id) do update set plan = 'premium', status = 'active';
```
