-- Migration: Modo Tatame Offline-First (Idempotência), Fases Clínicas, Cronômetro, ABC e Metadados PEI IA
-- Data: 2026-12-15
-- 100% aditiva (zero remoção ou alteração destrutiva de colunas ou dados existentes).
-- As políticas RLS multi-tenant existentes em public.planos_sessao (clinica_id) e public.therapeutic_plan_goals
-- (via plan_id -> therapeutic_plans.clinic_id) continuam protegendo integralmente todas as novas colunas.
--
-- Script Reverso (DOWN):
-- ALTER TABLE public.planos_sessao DROP COLUMN IF EXISTS client_revision_id;
-- ALTER TABLE public.planos_sessao DROP COLUMN IF EXISTS abc_episodes;
-- ALTER TABLE public.therapeutic_plan_goals DROP COLUMN IF EXISTS metadata;
-- NOTIFY pgrst, 'reload schema';

ALTER TABLE public.planos_sessao
    ADD COLUMN IF NOT EXISTS client_revision_id BIGINT NOT NULL DEFAULT 0;

ALTER TABLE public.planos_sessao
    ADD COLUMN IF NOT EXISTS abc_episodes JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.therapeutic_plan_goals
    ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_planos_sessao_clinica_revision
    ON public.planos_sessao (clinica_id, id, client_revision_id);

NOTIFY pgrst, 'reload schema';
