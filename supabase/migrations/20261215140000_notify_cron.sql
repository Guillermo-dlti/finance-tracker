-- Hourly call to the notify Edge Function (phase 6, docs/notificaciones.md).
--
-- pg_cron runs in UTC and its time zone cannot be changed on Supabase, so it
-- calls notify every hour and the function decides, in Mexico City time, what
-- is due (budget 8:00–21:59, card reminders, Sunday summary, day 1).
--
-- The function URL and the cron token live in Supabase Vault (secrets
-- 'notify_url' and 'notify_cron_token'), never in this file or the repo. Until
-- both exist the job does nothing.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create or replace function public.notify_hourly()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_token text;
begin
  select decrypted_secret into v_url
  from vault.decrypted_secrets where name = 'notify_url';
  select decrypted_secret into v_token
  from vault.decrypted_secrets where name = 'notify_cron_token';

  if v_url is null or v_token is null then
    return;
  end if;

  -- Asynchronous: the response is in net._http_response, errors in the
  -- function logs.
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-token', v_token),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
end;
$$;

-- Only the cron (running as the database owner) calls it.
revoke all on function public.notify_hourly() from public, anon, authenticated;

-- Every hour on the hour. cron.schedule with an existing name updates it.
select cron.schedule('notify-hourly', '0 * * * *', 'select public.notify_hourly()');
