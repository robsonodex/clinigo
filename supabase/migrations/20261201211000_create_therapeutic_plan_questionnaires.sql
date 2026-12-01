-- Espelho da migração aplicada via MCP Supabase (01/12/2026):
-- create_therapeutic_plan_questionnaires
-- Cria as tabelas de templates e respostas dos questionários/folhas de registro clínico ABA
-- com template_id TEXT (suportando IDs padrão 'default-*' e UUIDs customizados) e RLS multi-tenant otimizada.

CREATE TABLE IF NOT EXISTS public.therapeutic_plan_questionnaire_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'aba_attempts',
    description TEXT,
    structure JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_default BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.therapeutic_plan_questionnaire_responses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
    plan_id UUID REFERENCES public.therapeutic_plans(id) ON DELETE SET NULL,
    goal_id UUID REFERENCES public.therapeutic_plan_goals(id) ON DELETE SET NULL,
    patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
    doctor_id UUID REFERENCES public.doctors(id) ON DELETE SET NULL,
    template_id TEXT,
    template_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    program_name TEXT,
    application_date DATE NOT NULL DEFAULT CURRENT_DATE,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    summary_metrics JSONB DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'completed',
    notes TEXT,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tpqt_clinic ON public.therapeutic_plan_questionnaire_templates(clinic_id);
CREATE INDEX IF NOT EXISTS idx_tpqr_clinic ON public.therapeutic_plan_questionnaire_responses(clinic_id);
CREATE INDEX IF NOT EXISTS idx_tpqr_patient ON public.therapeutic_plan_questionnaire_responses(patient_id);
CREATE INDEX IF NOT EXISTS idx_tpqr_plan ON public.therapeutic_plan_questionnaire_responses(plan_id);
CREATE INDEX IF NOT EXISTS idx_tpqr_goal ON public.therapeutic_plan_questionnaire_responses(goal_id);
CREATE INDEX IF NOT EXISTS idx_tpqr_doctor ON public.therapeutic_plan_questionnaire_responses(doctor_id);

GRANT ALL ON TABLE public.therapeutic_plan_questionnaire_templates TO authenticated, service_role;
GRANT ALL ON TABLE public.therapeutic_plan_questionnaire_responses TO authenticated, service_role;

ALTER TABLE public.therapeutic_plan_questionnaire_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.therapeutic_plan_questionnaire_responses ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'therapeutic_plan_questionnaire_templates'
          AND policyname = 'tpqt_clinic_isolation'
    ) THEN
        CREATE POLICY tpqt_clinic_isolation ON public.therapeutic_plan_questionnaire_templates
            FOR ALL
            TO authenticated
            USING (clinic_id IN (SELECT u.clinic_id FROM public.users u WHERE u.id = (SELECT auth.uid())))
            WITH CHECK (clinic_id IN (SELECT u.clinic_id FROM public.users u WHERE u.id = (SELECT auth.uid())));
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'therapeutic_plan_questionnaire_responses'
          AND policyname = 'tpqr_clinic_isolation'
    ) THEN
        CREATE POLICY tpqr_clinic_isolation ON public.therapeutic_plan_questionnaire_responses
            FOR ALL
            TO authenticated
            USING (clinic_id IN (SELECT u.clinic_id FROM public.users u WHERE u.id = (SELECT auth.uid())))
            WITH CHECK (clinic_id IN (SELECT u.clinic_id FROM public.users u WHERE u.id = (SELECT auth.uid())));
    END IF;
END $$;

NOTIFY pgrst, 'reload schema';
