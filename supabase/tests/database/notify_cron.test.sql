-- Hourly notify job: schedule, no secrets in the command, not callable by the app.
-- Runs inside a transaction that is rolled back. It never runs the job (that
-- would call the real function).
-- Run: npx supabase test db --remote   (or the no-Docker method in CLAUDE.md)

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(4);

select is(
  (select schedule from cron.job where jobname = 'notify-hourly'),
  '0 * * * *',
  'notify runs every hour on the hour'
);

select is(
  (select command from cron.job where jobname = 'notify-hourly'),
  'select public.notify_hourly()',
  'the job command holds no URL or token (they come from Vault)'
);

select ok(
  not has_function_privilege('authenticated', 'public.notify_hourly()', 'execute'),
  'the app cannot trigger the hourly run'
);

select ok(
  not has_function_privilege('anon', 'public.notify_hourly()', 'execute'),
  'nor can anonymous callers'
);

select * from finish();

rollback;
