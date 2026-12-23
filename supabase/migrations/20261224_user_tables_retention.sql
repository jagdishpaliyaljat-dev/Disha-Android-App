-- Daily rolling retention cleanup so telemetry/log tables stay well inside
-- Supabase Free's 500 MB DB cap even at high MAU.
-- Leaves profiles, user_subscriptions, orders, attempts, and user_progress untouched.

create schema if not exists private;

create or replace function private.cleanup_old_telemetry_logs()
returns void
language plpgsql
security definer
set search_path = public, private
as $$
begin
  delete from public.user_sessions
  where started_at < now() - interval '7 days';

  delete from public.ai_telemetry
  where created_at < now() - interval '7 days';

  delete from public.user_activity_logs
  where started_at < now() - interval '14 days';

  delete from public.user_direct_notifications
  where created_at < now() - interval '14 days';

  delete from public.notification_delivery_queue
  where created_at < now() - interval '14 days';
end;
$$;

revoke all on function private.cleanup_old_telemetry_logs() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('disha_daily_telemetry_retention')
    where exists (
      select 1 from cron.job where jobname = 'disha_daily_telemetry_retention'
    );

    perform cron.schedule(
      'disha_daily_telemetry_retention',
      '30 3 * * *',
      'select private.cleanup_old_telemetry_logs();'
    );
  end if;
end $$;
