-- =============================================================================
-- Migration: 20261213143000_staff_authorized_devices.sql
-- Descrição: Estende public.clinic_devices para suportar Aparelhos Autorizados
--            da Equipe (device_scope = 'staff_device') mantendo 100% de
--            retrocompatibilidade com os Terminais Quiosque ('kiosk').
-- =============================================================================

BEGIN;

-- 1. Ampliar constraint de status para suportar convite pendente de ativação
ALTER TABLE public.clinic_devices
    DROP CONSTRAINT IF EXISTS clinic_devices_status_check;

ALTER TABLE public.clinic_devices
    ADD CONSTRAINT clinic_devices_status_check
    CHECK (status = ANY (ARRAY['pending_activation'::text, 'active'::text, 'revoked'::text]));

-- 2. Adicionar colunas aditivas com valores padrão seguros
ALTER TABLE public.clinic_devices
    ADD COLUMN IF NOT EXISTS device_scope text NOT NULL DEFAULT 'kiosk',
    ADD COLUMN IF NOT EXISTS assigned_user_id uuid NULL REFERENCES public.users(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS device_platform text NULL,
    ADD COLUMN IF NOT EXISTS user_agent_label text NULL,
    ADD COLUMN IF NOT EXISTS activation_code_hash text NULL,
    ADD COLUMN IF NOT EXISTS activation_expires_at timestamptz NULL,
    ADD COLUMN IF NOT EXISTS activated_at timestamptz NULL,
    ADD COLUMN IF NOT EXISTS emergency_bypass_until timestamptz NULL;

-- 3. Constraint de domínio para device_scope
ALTER TABLE public.clinic_devices
    DROP CONSTRAINT IF EXISTS clinic_devices_scope_check;

ALTER TABLE public.clinic_devices
    ADD CONSTRAINT clinic_devices_scope_check
    CHECK (device_scope = ANY (ARRAY['kiosk'::text, 'staff_device'::text]));

-- 4. Índices de performance e unicidade do código de ativação
CREATE INDEX IF NOT EXISTS clinic_devices_scope_assigned_idx
    ON public.clinic_devices (clinic_id, device_scope, assigned_user_id, status);

CREATE UNIQUE INDEX IF NOT EXISTS clinic_devices_activation_code_hash_uidx
    ON public.clinic_devices (activation_code_hash)
    WHERE activation_code_hash IS NOT NULL;

COMMIT;

-- =============================================================================
-- SCRIPT REVERSO (DOWN — executar apenas em caso de rollback de esquema):
-- BEGIN;
--   DROP INDEX IF EXISTS public.clinic_devices_activation_code_hash_uidx;
--   DROP INDEX IF EXISTS public.clinic_devices_scope_assigned_idx;
--   DELETE FROM public.clinic_devices WHERE device_scope = 'staff_device';
--   UPDATE public.clinic_devices SET status = 'revoked' WHERE status = 'pending_activation';
--   ALTER TABLE public.clinic_devices DROP CONSTRAINT IF EXISTS clinic_devices_scope_check;
--   ALTER TABLE public.clinic_devices
--     DROP COLUMN IF EXISTS emergency_bypass_until,
--     DROP COLUMN IF EXISTS activated_at,
--     DROP COLUMN IF EXISTS activation_expires_at,
--     DROP COLUMN IF EXISTS activation_code_hash,
--     DROP COLUMN IF EXISTS user_agent_label,
--     DROP COLUMN IF EXISTS device_platform,
--     DROP COLUMN IF EXISTS assigned_user_id,
--     DROP COLUMN IF EXISTS device_scope;
--   ALTER TABLE public.clinic_devices DROP CONSTRAINT IF EXISTS clinic_devices_status_check;
--   ALTER TABLE public.clinic_devices ADD CONSTRAINT clinic_devices_status_check
--     CHECK (status = ANY (ARRAY['active'::text, 'revoked'::text]));
-- COMMIT;
-- =============================================================================
