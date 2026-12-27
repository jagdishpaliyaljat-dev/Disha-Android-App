-- Extends daily rolling telemetry retention to also prune battle_telemetry,
-- admob_request_telemetry, and older admob_daily_metrics rows so the database
-- stays comfortably inside Supabase Free's 500 MB cap.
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

  if to_regclass('public.battle_telemetry') is not null then
    execute $q$
      delete from public.battle_telemetry
      where created_at < now() - interval '14 days'
    $q$;
  end if;

  if to_regclass('public.admob_request_telemetry') is not null then
    execute $q$
      delete from public.admob_request_telemetry
      where metric_date < current_date - 30
    $q$;
  end if;

  if to_regclass('public.admob_daily_metrics') is not null then
    execute $q$
      delete from public.admob_daily_metrics
      where metric_date < current_date - 90
    $q$;
  end if;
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
