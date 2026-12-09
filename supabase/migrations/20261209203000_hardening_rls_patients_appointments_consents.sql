-- Endurecimento LGPD e isolamento multi-tenant estrito em patients, appointments e consentimentos.
-- Remove políticas RLS abertas (USING (true) / WITH CHECK (true) para public/authenticated)
-- após migração das leituras do Totem Facial e Painel TV para rotas server-side (/api/totem/face-patients e /api/reception/queue).

-- 1. public.patients: remove leitura e inserção pública sem filtro de clínica
DROP POLICY IF EXISTS public_view_own_by_cpf ON public.patients;
DROP POLICY IF EXISTS public_insert_patients ON public.patients;

-- 2. public.appointments: remove leitura pública sem filtro de clínica
DROP POLICY IF EXISTS public_view_appointments ON public.appointments;

-- 3. public.patient_consents: substitui política permissiva authenticated (qual=true) por isolamento por clinic_id
DROP POLICY IF EXISTS patient_consents_authenticated ON public.patient_consents;
DROP POLICY IF EXISTS patient_consents_clinic_isolation ON public.patient_consents;
CREATE POLICY patient_consents_clinic_isolation
ON public.patient_consents
FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.id = (SELECT auth.uid())
          AND (
              u.role = 'SUPER_ADMIN'::public.user_role
              OR u.clinic_id = patient_consents.clinic_id
          )
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.id = (SELECT auth.uid())
          AND (
              u.role = 'SUPER_ADMIN'::public.user_role
              OR u.clinic_id = patient_consents.clinic_id
          )
    )
);

-- 4. public.teleconsulta_consents: substitui política permissiva authenticated (qual=true) por isolamento por clinic_id
DROP POLICY IF EXISTS teleconsulta_consents_authenticated ON public.teleconsulta_consents;
DROP POLICY IF EXISTS teleconsulta_consents_clinic_isolation ON public.teleconsulta_consents;
CREATE POLICY teleconsulta_consents_clinic_isolation
ON public.teleconsulta_consents
FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.id = (SELECT auth.uid())
          AND (
              u.role = 'SUPER_ADMIN'::public.user_role
              OR u.clinic_id = teleconsulta_consents.clinic_id
          )
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.id = (SELECT auth.uid())
          AND (
              u.role = 'SUPER_ADMIN'::public.user_role
              OR u.clinic_id = teleconsulta_consents.clinic_id
          )
    )
);
