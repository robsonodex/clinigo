-- =============================================================================
-- Migration: Sentinela Automática de Conciliação de Boletos/PIX Banco Inter
-- Data: 2026-12-14
-- Escopo:
--   Cria função SECURITY DEFINER trigger_inter_payment_reconciler() + job pg_cron
--   a cada 10 minutos que aciona https://clinigo.app/api/cron/reconcile-inter-payments
--   SOMENTE quando houver cobrança com status = 'PENDING' em public.payment_requests.
--   Zero tráfego ocioso quando não há cobranças em aberto.
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.trigger_inter_payment_reconciler()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, net
AS $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.payment_requests
        WHERE status = 'PENDING'
          AND mercadopago_preference_id IS NOT NULL
    ) THEN
        PERFORM net.http_get(
            url := 'https://clinigo.app/api/cron/reconcile-inter-payments',
            timeout_milliseconds := 25000
        );
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.trigger_inter_payment_reconciler() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.trigger_inter_payment_reconciler() TO postgres, service_role, supabase_admin;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'clinigo-reconcile-inter-payments') THEN
        PERFORM cron.unschedule('clinigo-reconcile-inter-payments');
    END IF;
END $$;

SELECT cron.schedule(
    'clinigo-reconcile-inter-payments',
    '*/10 * * * *',
    $$SELECT public.trigger_inter_payment_reconciler();$$
);

COMMIT;

-- =============================================================================
-- SCRIPT REVERSO (DOWN / ROLLBACK):
-- BEGIN;
-- SELECT cron.unschedule('clinigo-reconcile-inter-payments');
-- DROP FUNCTION IF EXISTS public.trigger_inter_payment_reconciler();
-- COMMIT;
-- =============================================================================
