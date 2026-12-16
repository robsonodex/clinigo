-- Migration: Add subscription cancellation tracking columns to public.clinics
-- Date: 2026-12-16
-- Mode: 100% additive (NULLABLE columns, zero impact on existing clinic rows or active sessions)
-- Fixes PGRST204: "Could not find the 'cancelled_at' column of 'clinics' in the schema cache"

ALTER TABLE public.clinics
    ADD COLUMN IF NOT EXISTS subscription_status TEXT,
    ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS cancellation_reason TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.clinics'::regclass
          AND conname = 'clinics_subscription_status_check'
    ) THEN
        ALTER TABLE public.clinics
            ADD CONSTRAINT clinics_subscription_status_check
            CHECK (
                subscription_status IS NULL
                OR subscription_status IN ('active', 'trial', 'cancelled', 'past_due', 'suspended', 'expired')
            );
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_clinics_subscription_status
    ON public.clinics (subscription_status)
    WHERE subscription_status IS NOT NULL;

COMMENT ON COLUMN public.clinics.subscription_status IS
    'Status explícito da assinatura (ex: cancelled quando o administrador solicita encerramento ao fim do ciclo/trial).';
COMMENT ON COLUMN public.clinics.cancelled_at IS
    'Timestamp UTC em que a assinatura ou período de teste foi cancelado pelo administrador.';
COMMENT ON COLUMN public.clinics.cancellation_reason IS
    'Motivo opcional informado no cancelamento da assinatura/teste.';

NOTIFY pgrst, 'reload schema';

-- =============================================================================
-- ROLLBACK SCRIPT (DOWN) — executar apenas em caso de reversão explícita:
-- DROP INDEX IF EXISTS public.idx_clinics_subscription_status;
-- ALTER TABLE public.clinics DROP CONSTRAINT IF EXISTS clinics_subscription_status_check;
-- ALTER TABLE public.clinics
--     DROP COLUMN IF EXISTS cancellation_reason,
--     DROP COLUMN IF EXISTS cancelled_at,
--     DROP COLUMN IF EXISTS subscription_status;
-- NOTIFY pgrst, 'reload schema';
-- =============================================================================
