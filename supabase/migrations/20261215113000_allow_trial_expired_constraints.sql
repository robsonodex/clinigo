-- =============================================================================
-- Migration: Liberar valores 'expired' e 'TRIAL_EXPIRED' nos CHECK constraints de public.clinics
-- Data: 2026-12-15
-- Escopo: Global (public.clinics — todas as clínicas em teste grátis de 7 dias)
-- Causa raiz:
--   GET /api/cron/expire-trials localizava clínicas com teste grátis vencido
--   (found_expired = 1), mas o UPDATE falhava com SQLSTATE 23514 porque:
--   - clinics_approval_status_check não permitia 'expired'
--   - clinics_block_type_check não permitia 'TRIAL_EXPIRED'
-- =============================================================================

BEGIN;

ALTER TABLE public.clinics
    DROP CONSTRAINT IF EXISTS clinics_approval_status_check;

ALTER TABLE public.clinics
    ADD CONSTRAINT clinics_approval_status_check
    CHECK (
        approval_status = ANY (
            ARRAY[
                'pending_approval'::text,
                'active'::text,
                'suspended'::text,
                'rejected'::text,
                'trial'::text,
                'expired'::text
            ]
        )
    );

ALTER TABLE public.clinics
    DROP CONSTRAINT IF EXISTS clinics_block_type_check;

ALTER TABLE public.clinics
    ADD CONSTRAINT clinics_block_type_check
    CHECK (
        block_type IS NULL
        OR block_type = ANY (
            ARRAY[
                'SUSPENDED_BILLING'::text,
                'TERMINATED_LGPD'::text,
                'MANUAL_LOCK'::text,
                'TRIAL_EXPIRED'::text
            ]
        )
    );

COMMIT;

-- =============================================================================
-- SCRIPT REVERSO (DOWN / ROLLBACK):
-- BEGIN;
-- UPDATE public.clinics
-- SET approval_status = 'trial', is_active = true, block_type = NULL, blocked_at = NULL, blocked_reason = NULL
-- WHERE id = '365c1732-5ac5-4cc8-b390-99864610b42e' AND block_type = 'TRIAL_EXPIRED';
-- ALTER TABLE public.clinics DROP CONSTRAINT IF EXISTS clinics_approval_status_check;
-- ALTER TABLE public.clinics ADD CONSTRAINT clinics_approval_status_check
--     CHECK (approval_status = ANY (ARRAY['pending_approval'::text, 'active'::text, 'suspended'::text, 'rejected'::text, 'trial'::text]));
-- ALTER TABLE public.clinics DROP CONSTRAINT IF EXISTS clinics_block_type_check;
-- ALTER TABLE public.clinics ADD CONSTRAINT clinics_block_type_check
--     CHECK (block_type IS NULL OR block_type = ANY (ARRAY['SUSPENDED_BILLING'::text, 'TERMINATED_LGPD'::text, 'MANUAL_LOCK'::text]));
-- COMMIT;
-- =============================================================================
