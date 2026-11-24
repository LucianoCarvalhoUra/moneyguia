# Agendamento diário

Implante `notify-maintenances` e configure os secrets SMTP já usados por `send-email-smtp`. Configure `app.settings.service_role_key` no ambiente do banco, sem salvar a chave no repositório, e substitua `<PROJECT_REF>` pela referência do projeto.

Execute no SQL Editor do Supabase:

```sql
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

SELECT cron.schedule(
  'notify-maintenances-daily',
  '0 12 * * *',
  $$
  SELECT net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/notify-maintenances',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key', true)
    ),
    body := '{}'::jsonb
  );
  $$
);
```

O horário do cron é UTC. Para conferir ou remover a rotina:

```sql
SELECT * FROM cron.job WHERE jobname = 'notify-maintenances-daily';
SELECT cron.unschedule('notify-maintenances-daily');
```
