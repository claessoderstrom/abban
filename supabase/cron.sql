-- =====================================================================
--  Daglig påminnelse till gäster dagen före ankomst.
--  Kör i SQL Editor EFTER att edge-funktionen "notify" är deployad.
--  Byt ut <PROJEKT-ID> och <CRON_SECRET> (samma värde som ni satte med
--  supabase secrets set CRON_SECRET=...).
--  Körs kl. 07:00 UTC = 08:00 (vinter) / 09:00 (sommar) svensk tid.
-- =====================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('stugan-paminnelser')
where exists (select 1 from cron.job where jobname = 'stugan-paminnelser');

select cron.schedule(
  'stugan-paminnelser',
  '0 7 * * *',
  $$
  select net.http_post(
    url     := 'https://<PROJEKT-ID>.supabase.co/functions/v1/notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '<CRON_SECRET>'),
    body    := '{"type":"reminders"}'::jsonb
  );
  $$
);
