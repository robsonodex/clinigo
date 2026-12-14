-- =============================================================================
-- Migration: Bloqueio Automático de Clínicas com Teste Grátis de 7 Dias Expirado
-- Data: 2026-12-14
-- Escopo:
--   Cria função SECURITY DEFINER trigger_expire_trials() + job pg_cron
--   executado às 00:05, 06:05, 12:05 e 18:05 BRT (03:05, 09:05, 15:05, 21:05 UTC).
--   Só dispara HTTP quando existir alguma clínica em trial cujo dia BRT de
--   vencimento já chegou (zero tráfego ocioso).
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.trigger_expire_trials()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, net
AS $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.clinics
        WHERE approval_status = 'trial'
          AND is_active = true
          AND COALESCE(is_demo, false) = false
          AND trial_ends_at IS NOT NULL
          AND (trial_ends_at AT TIME ZONE 'America/Sao_Paulo')::date <= (now() AT TIME ZONE 'America/Sao_Paulo')::date
    ) THEN
        PERFORM net.http_get(
            url := 'https://clinigo.app/api/cron/expire-trials',
            timeout_milliseconds := 25000
        );
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.trigger_expire_trials() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.trigger_expire_trials() TO postgres, service_role, supabase_admin;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'clinigo-expire-trials') THEN
        PERFORM cron.unschedule('clinigo-expire-trials');
    END IF;
END $$;

SELECT cron.schedule(
    'clinigo-expire-trials',
    '5 3,9,15,21 * * *',
    $$SELECT public.trigger_expire_trials();$$
);

COMMIT;

-- =============================================================================
-- SCRIPT REVERSO (DOWN / ROLLBACK):
-- BEGIN;
-- SELECT cron.unschedule('clinigo-expire-trials');
-- DROP FUNCTION IF EXISTS public.trigger_expire_trials();
-- COMMIT;
-- =============================================================================
