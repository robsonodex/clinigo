-- Motor de Avaliacoes Clinicas Estruturadas (Modelo Denver / ESDM, Fonoaudiologia, Psicologia, Psicopedagogia e Protocolos Customizados)
-- 100% aditivo (zero alteracao em tabelas existentes) com isolamento multi-tenant RLS estrito por clinic_id.
--
-- Script Reverso (DOWN):
-- DROP TABLE IF EXISTS public.patient_clinical_assessments CASCADE;
-- DROP TABLE IF EXISTS public.clinical_assessment_protocols CASCADE;

CREATE TABLE IF NOT EXISTS public.clinical_assessment_protocols (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
    slug TEXT NOT NULL,
    name TEXT NOT NULL,
    specialty TEXT NOT NULL DEFAULT 'custom',
    description TEXT,
    default_reassessment_days INTEGER NOT NULL DEFAULT 90 CHECK (default_reassessment_days >= 15 AND default_reassessment_days <= 730),
    levels JSONB NOT NULL DEFAULT '[]'::jsonb,
    domains JSONB NOT NULL DEFAULT '[]'::jsonb,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT clinical_assessment_protocols_clinic_slug_unique UNIQUE (clinic_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_clinical_assessment_protocols_clinic
    ON public.clinical_assessment_protocols (clinic_id, is_active, created_at DESC);

ALTER TABLE public.clinical_assessment_protocols ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cap_clinic_isolation ON public.clinical_assessment_protocols;
CREATE POLICY cap_clinic_isolation
    ON public.clinical_assessment_protocols
    FOR ALL
    USING (
        clinic_id IN (
            SELECT u.clinic_id
            FROM public.users u
            WHERE u.id = (SELECT auth.uid())
              AND UPPER(COALESCE(u.role::text, '')) IN ('CLINIC_ADMIN', 'DOCTOR', 'SUPER_ADMIN')
        )
    )
    WITH CHECK (
        clinic_id IN (
            SELECT u.clinic_id
            FROM public.users u
            WHERE u.id = (SELECT auth.uid())
              AND UPPER(COALESCE(u.role::text, '')) IN ('CLINIC_ADMIN', 'DOCTOR', 'SUPER_ADMIN')
        )
    );

CREATE TABLE IF NOT EXISTS public.patient_clinical_assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
    patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
    protocol_key TEXT NOT NULL,
    protocol_name TEXT NOT NULL,
    specialty TEXT NOT NULL DEFAULT 'denver_esdm',
    assessment_type TEXT NOT NULL DEFAULT 'baseline' CHECK (assessment_type IN ('baseline', 'reassessment')),
    cycle_number INTEGER NOT NULL DEFAULT 1 CHECK (cycle_number >= 1),
    assessment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    reassessment_interval_days INTEGER NOT NULL DEFAULT 90 CHECK (reassessment_interval_days >= 15 AND reassessment_interval_days <= 730),
    next_reassessment_date DATE,
    selected_levels INTEGER[] NOT NULL DEFAULT ARRAY[1, 2, 3, 4],
    evaluator_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    evaluator_name TEXT,
    evaluator_council TEXT,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'completed')),
    scores JSONB NOT NULL DEFAULT '{}'::jsonb,
    domain_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
    overall_acquired_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
    overall_emerging_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
    clinical_notes TEXT,
    promoted_goals_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_patient_clinical_assessments_patient
    ON public.patient_clinical_assessments (clinic_id, patient_id, protocol_key, assessment_date DESC, cycle_number DESC);

CREATE INDEX IF NOT EXISTS idx_patient_clinical_assessments_reassessment
    ON public.patient_clinical_assessments (clinic_id, next_reassessment_date)
    WHERE next_reassessment_date IS NOT NULL;

ALTER TABLE public.patient_clinical_assessments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pca_clinic_isolation ON public.patient_clinical_assessments;
CREATE POLICY pca_clinic_isolation
    ON public.patient_clinical_assessments
    FOR ALL
    USING (
        clinic_id IN (
            SELECT u.clinic_id
            FROM public.users u
            WHERE u.id = (SELECT auth.uid())
              AND UPPER(COALESCE(u.role::text, '')) IN ('CLINIC_ADMIN', 'DOCTOR', 'SUPER_ADMIN')
        )
    )
    WITH CHECK (
        clinic_id IN (
            SELECT u.clinic_id
            FROM public.users u
            WHERE u.id = (SELECT auth.uid())
              AND UPPER(COALESCE(u.role::text, '')) IN ('CLINIC_ADMIN', 'DOCTOR', 'SUPER_ADMIN')
        )
    );
