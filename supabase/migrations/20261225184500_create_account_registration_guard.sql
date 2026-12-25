-- Migration: 20261225184500_create_account_registration_guard.sql
-- Objetivo: Trava permanente anti-recadastro por hash SHA-256 (e-mail, CPF/CNPJ e telefone)
--           preservando bloqueio mesmo após suspensão, encerramento ou exclusão física da clínica,
--           em conformidade com minimização de dados da LGPD.
--
-- Script reverso (DOWN):
--   DROP TABLE IF EXISTS public.account_registration_guard CASCADE;
--   NOTIFY pgrst, 'reload schema';

CREATE TABLE IF NOT EXISTS public.account_registration_guard (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    identifier_type TEXT NOT NULL CHECK (identifier_type IN ('EMAIL', 'DOCUMENT', 'PHONE')),
    identifier_hash TEXT NOT NULL,
    identifier_masked TEXT,
    status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'TRIAL_USED', 'SUSPENDED', 'TERMINATED', 'DELETED')),
    allow_reregistration BOOLEAN NOT NULL DEFAULT false,
    reason TEXT,
    source TEXT NOT NULL DEFAULT 'register',
    last_clinic_id UUID NULL,
    updated_by UUID NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT account_registration_guard_type_hash_unique UNIQUE (identifier_type, identifier_hash)
);

CREATE INDEX IF NOT EXISTS idx_account_registration_guard_clinic
    ON public.account_registration_guard (last_clinic_id)
    WHERE last_clinic_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_account_registration_guard_status
    ON public.account_registration_guard (status);

ALTER TABLE public.account_registration_guard ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.account_registration_guard FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.account_registration_guard TO service_role;

DROP POLICY IF EXISTS "super_admin_full_access_registration_guard" ON public.account_registration_guard;
CREATE POLICY "super_admin_full_access_registration_guard"
    ON public.account_registration_guard
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.users u
            WHERE u.id = auth.uid()
              AND u.role = 'SUPER_ADMIN'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.users u
            WHERE u.id = auth.uid()
              AND u.role = 'SUPER_ADMIN'
        )
    );

-- Backfill idempotente das clínicas e usuários existentes (exclui contas SUPER_ADMIN)
DO $$
DECLARE
    rec RECORD;
    v_status TEXT;
    v_raw_email TEXT;
    v_local TEXT;
    v_domain TEXT;
    v_canon TEXT;
    v_hash TEXT;
    v_masked TEXT;
    v_digits TEXT;
BEGIN
    -- 1. Clínicas existentes (email, cnpj/cpf, phone, responsible_phone)
    FOR rec IN
        SELECT id, email, cnpj, phone, responsible_phone, is_active, block_type, approval_status, blocked_reason
        FROM public.clinics
    LOOP
        IF rec.block_type = 'TERMINATED_LGPD' THEN
            v_status := 'TERMINATED';
        ELSIF rec.is_active = false
              AND COALESCE(rec.block_type, '') NOT IN ('TRIAL_EXPIRED', 'TERMINATED_LGPD')
              AND COALESCE(rec.approval_status, '') NOT IN ('expired') THEN
            v_status := 'SUSPENDED';
        ELSIF COALESCE(rec.approval_status, '') IN ('trial', 'expired')
              OR COALESCE(rec.block_type, '') = 'TRIAL_EXPIRED' THEN
            v_status := 'TRIAL_USED';
        ELSE
            v_status := 'ACTIVE';
        END IF;

        -- Email da clínica
        IF rec.email IS NOT NULL AND position('@' in btrim(rec.email)) > 1 THEN
            v_raw_email := lower(btrim(rec.email));
            v_local := split_part(split_part(v_raw_email, '@', 1), '+', 1);
            v_domain := split_part(v_raw_email, '@', 2);
            IF v_domain IN ('gmail.com', 'googlemail.com') THEN
                v_local := replace(v_local, '.', '');
                v_domain := 'gmail.com';
            END IF;
            v_canon := v_local || '@' || v_domain;
            IF v_local <> '' AND v_domain <> '' THEN
                v_hash := encode(extensions.digest('clinigo:guard:v1:email:' || v_canon, 'sha256'), 'hex');
                v_masked := left(v_local, 1) || '***@' || v_domain;
                INSERT INTO public.account_registration_guard (
                    identifier_type, identifier_hash, identifier_masked, status, allow_reregistration, reason, source, last_clinic_id
                ) VALUES (
                    'EMAIL', v_hash, v_masked, v_status, false, rec.blocked_reason, 'backfill_clinics', rec.id
                )
                ON CONFLICT (identifier_type, identifier_hash) DO UPDATE SET
                    status = CASE
                        WHEN public.account_registration_guard.status IN ('TERMINATED', 'DELETED') THEN public.account_registration_guard.status
                        WHEN EXCLUDED.status IN ('TERMINATED', 'DELETED') THEN EXCLUDED.status
                        WHEN public.account_registration_guard.status = 'SUSPENDED' OR EXCLUDED.status = 'SUSPENDED' THEN 'SUSPENDED'
                        WHEN public.account_registration_guard.status = 'TRIAL_USED' OR EXCLUDED.status = 'TRIAL_USED' THEN 'TRIAL_USED'
                        ELSE EXCLUDED.status
                    END,
                    updated_at = NOW();
            END IF;
        END IF;

        -- CPF / CNPJ da clínica
        IF rec.cnpj IS NOT NULL THEN
            v_digits := regexp_replace(rec.cnpj, '\D', '', 'g');
            IF length(v_digits) IN (11, 14) THEN
                v_hash := encode(extensions.digest('clinigo:guard:v1:doc:' || v_digits, 'sha256'), 'hex');
                v_masked := CASE
                    WHEN length(v_digits) = 11 THEN '***.***.*' || right(v_digits, 4)
                    ELSE '**.***.***/' || right(v_digits, 6)
                END;
                INSERT INTO public.account_registration_guard (
                    identifier_type, identifier_hash, identifier_masked, status, allow_reregistration, reason, source, last_clinic_id
                ) VALUES (
                    'DOCUMENT', v_hash, v_masked, v_status, false, rec.blocked_reason, 'backfill_clinics', rec.id
                )
                ON CONFLICT (identifier_type, identifier_hash) DO UPDATE SET
                    status = CASE
                        WHEN public.account_registration_guard.status IN ('TERMINATED', 'DELETED') THEN public.account_registration_guard.status
                        WHEN EXCLUDED.status IN ('TERMINATED', 'DELETED') THEN EXCLUDED.status
                        WHEN public.account_registration_guard.status = 'SUSPENDED' OR EXCLUDED.status = 'SUSPENDED' THEN 'SUSPENDED'
                        WHEN public.account_registration_guard.status = 'TRIAL_USED' OR EXCLUDED.status = 'TRIAL_USED' THEN 'TRIAL_USED'
                        ELSE EXCLUDED.status
                    END,
                    updated_at = NOW();
            END IF;
        END IF;

        -- Telefones da clínica (phone e responsible_phone)
        FOR v_digits IN
            SELECT DISTINCT regexp_replace(val, '\D', '', 'g')
            FROM unnest(ARRAY[rec.phone, rec.responsible_phone]) AS val
            WHERE val IS NOT NULL
        LOOP
            IF length(v_digits) IN (12, 13) AND left(v_digits, 2) = '55' THEN
                v_digits := substring(v_digits FROM 3);
            END IF;
            IF length(v_digits) >= 10 THEN
                v_hash := encode(extensions.digest('clinigo:guard:v1:phone:' || v_digits, 'sha256'), 'hex');
                v_masked := '(' || left(v_digits, 2) || ') *****-' || right(v_digits, 4);
                INSERT INTO public.account_registration_guard (
                    identifier_type, identifier_hash, identifier_masked, status, allow_reregistration, reason, source, last_clinic_id
                ) VALUES (
                    'PHONE', v_hash, v_masked, v_status, false, rec.blocked_reason, 'backfill_clinics', rec.id
                )
                ON CONFLICT (identifier_type, identifier_hash) DO UPDATE SET
                    status = CASE
                        WHEN public.account_registration_guard.status IN ('TERMINATED', 'DELETED') THEN public.account_registration_guard.status
                        WHEN EXCLUDED.status IN ('TERMINATED', 'DELETED') THEN EXCLUDED.status
                        WHEN public.account_registration_guard.status = 'SUSPENDED' OR EXCLUDED.status = 'SUSPENDED' THEN 'SUSPENDED'
                        WHEN public.account_registration_guard.status = 'TRIAL_USED' OR EXCLUDED.status = 'TRIAL_USED' THEN 'TRIAL_USED'
                        ELSE EXCLUDED.status
                    END,
                    updated_at = NOW();
            END IF;
        END LOOP;
    END LOOP;

    -- 2. Usuários vinculados a clínicas (exclui SUPER_ADMIN)
    FOR rec IN
        SELECT u.email, u.clinic_id, c.is_active, c.block_type, c.approval_status, c.blocked_reason
        FROM public.users u
        JOIN public.clinics c ON c.id = u.clinic_id
        WHERE COALESCE(u.role::text, '') <> 'SUPER_ADMIN'
          AND u.email IS NOT NULL
          AND position('@' in btrim(u.email)) > 1
    LOOP
        IF rec.block_type = 'TERMINATED_LGPD' THEN
            v_status := 'TERMINATED';
        ELSIF rec.is_active = false
              AND COALESCE(rec.block_type, '') NOT IN ('TRIAL_EXPIRED', 'TERMINATED_LGPD')
              AND COALESCE(rec.approval_status, '') NOT IN ('expired') THEN
            v_status := 'SUSPENDED';
        ELSIF COALESCE(rec.approval_status, '') IN ('trial', 'expired')
              OR COALESCE(rec.block_type, '') = 'TRIAL_EXPIRED' THEN
            v_status := 'TRIAL_USED';
        ELSE
            v_status := 'ACTIVE';
        END IF;

        v_raw_email := lower(btrim(rec.email));
        v_local := split_part(split_part(v_raw_email, '@', 1), '+', 1);
        v_domain := split_part(v_raw_email, '@', 2);
        IF v_domain IN ('gmail.com', 'googlemail.com') THEN
            v_local := replace(v_local, '.', '');
            v_domain := 'gmail.com';
        END IF;
        v_canon := v_local || '@' || v_domain;
        IF v_local <> '' AND v_domain <> '' THEN
            v_hash := encode(extensions.digest('clinigo:guard:v1:email:' || v_canon, 'sha256'), 'hex');
            v_masked := left(v_local, 1) || '***@' || v_domain;
            INSERT INTO public.account_registration_guard (
                identifier_type, identifier_hash, identifier_masked, status, allow_reregistration, reason, source, last_clinic_id
            ) VALUES (
                'EMAIL', v_hash, v_masked, v_status, false, rec.blocked_reason, 'backfill_users', rec.clinic_id
            )
            ON CONFLICT (identifier_type, identifier_hash) DO UPDATE SET
                status = CASE
                    WHEN public.account_registration_guard.status IN ('TERMINATED', 'DELETED') THEN public.account_registration_guard.status
                    WHEN EXCLUDED.status IN ('TERMINATED', 'DELETED') THEN EXCLUDED.status
                    WHEN public.account_registration_guard.status = 'SUSPENDED' OR EXCLUDED.status = 'SUSPENDED' THEN 'SUSPENDED'
                    WHEN public.account_registration_guard.status = 'TRIAL_USED' OR EXCLUDED.status = 'TRIAL_USED' THEN 'TRIAL_USED'
                    ELSE EXCLUDED.status
                END,
                updated_at = NOW();
        END IF;
    END LOOP;
END
$$;

NOTIFY pgrst, 'reload schema';
