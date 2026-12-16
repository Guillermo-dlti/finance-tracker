-- Push notifications: RLS on subscriptions, preferences and the log, the
-- once-only claim, and the copy-forward the notify function uses.
-- Runs inside a transaction that is rolled back: it leaves no data behind.
-- Run: npx supabase test db --remote   (or the no-Docker method in CLAUDE.md)

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(17);

-- Two invented users. A trigger gives each one the default categories.
insert into auth.users (id, aud, role, email) values
  ('00000000-0000-4000-8000-00000000b101', 'authenticated', 'authenticated', 'pgtap-push-1@example.invalid'),
  ('00000000-0000-4000-8000-00000000b102', 'authenticated', 'authenticated', 'pgtap-push-2@example.invalid');

-- Act as user 1 through the API role.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000b101","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.push_subscriptions (endpoint, p256dh, auth, device)
     values ('https://push.example.invalid/sub-1', 'p256dh-key', 'auth-key', 'iPhone') $$,
  'a user can save a subscription for their device'
);

select lives_ok(
  $$ insert into public.push_subscriptions (endpoint, p256dh, auth)
     values ('https://push.example.invalid/sub-1', 'new-key', 'new-auth')
     on conflict (user_id, endpoint) do update
       set p256dh = excluded.p256dh, auth = excluded.auth, last_seen_at = now() $$,
  'saving the same endpoint again updates it'
);

select is(
  (select count(*) from public.push_subscriptions),
  1::bigint,
  'one subscription per user and endpoint'
);

select throws_ok(
  $$ insert into public.push_subscriptions (endpoint, p256dh, auth)
     values ('http://push.example.invalid/sub-2', 'k', 'a') $$,
  '23514',
  null,
  'the endpoint must be https'
);

select lives_ok(
  $$ insert into public.notification_preferences (user_id) values (auth.uid()) $$,
  'a user can create their preferences'
);

select results_eq(
  $$ select new_review, unrecognized_email, budget, card, weekly, month_start, hide_amounts
     from public.notification_preferences $$,
  $$ values (true, true, true, true, true, true, false) $$,
  'every notification is on by default and amounts are shown'
);

select throws_ok(
  $$ insert into public.notification_log (user_id, kind, period_key)
     values ('00000000-0000-4000-8000-00000000b101', 'budget_80', '2026-12') $$,
  '42501',
  null,
  'the app cannot write the notification log'
);

select throws_ok(
  $$ select public.ensure_budget_month_for_user('00000000-0000-4000-8000-00000000b101', '2026-12-01') $$,
  '42501',
  null,
  'the app cannot run the copy-forward for an arbitrary user'
);

select public.save_budget_month(
  '2026-10-01', 20::smallint, '[{"name":"Sueldo","amount_cents":3000000}]', '[]'
);

select is(
  public.ensure_budget_month('2026-11-01'),
  true,
  'ensure_budget_month keeps working for the signed-in user'
);

-- User 2 sees nothing of user 1 and cannot touch it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000b102","role":"authenticated"}', true);

select is_empty(
  $$ select 1 from public.push_subscriptions
     union all select 1 from public.notification_preferences
     union all select 1 from public.notification_log $$,
  'another user cannot read subscriptions, preferences or the log'
);

select throws_ok(
  $$ insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
     values ('00000000-0000-4000-8000-00000000b101', 'https://push.example.invalid/x', 'k', 'a') $$,
  '42501',
  null,
  'another user cannot save a subscription for someone else'
);

delete from public.push_subscriptions;
update public.notification_preferences set hide_amounts = true;

-- The notify function runs as service_role.
reset role;
set local role service_role;

select is(
  (select count(*) from public.push_subscriptions
   where user_id = '00000000-0000-4000-8000-00000000b101'),
  1::bigint,
  'another user cannot delete someone else''s subscription'
);

select is(
  (select hide_amounts from public.notification_preferences
   where user_id = '00000000-0000-4000-8000-00000000b101'),
  false,
  'another user cannot change someone else''s preferences'
);

insert into public.notification_log (user_id, kind, period_key)
values ('00000000-0000-4000-8000-00000000b101', 'budget_80', '2026-12')
on conflict (user_id, kind, period_key) do nothing;
insert into public.notification_log (user_id, kind, period_key)
values ('00000000-0000-4000-8000-00000000b101', 'budget_80', '2026-12')
on conflict (user_id, kind, period_key) do nothing;

select is(
  (select count(*) from public.notification_log
   where user_id = '00000000-0000-4000-8000-00000000b101'),
  1::bigint,
  'a notification is claimed only once per kind and period'
);

select is(
  public.ensure_budget_month_for_user('00000000-0000-4000-8000-00000000b101', '2026-12-01'),
  true,
  'the function copies the latest configuration into a new month'
);

select is(
  public.ensure_budget_month_for_user('00000000-0000-4000-8000-00000000b101', '2026-12-01'),
  false,
  'and does nothing when the month already exists'
);

-- User 1 can read their own log.
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000b101","role":"authenticated"}', true);

select is(
  (select count(*) from public.notification_log),
  1::bigint,
  'a user can read their own notification log'
);

select * from finish();

rollback;
