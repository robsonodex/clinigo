/**
 * @jest-environment node
 */
import fs from 'fs'
import path from 'path'

describe('Isolamento multi-tenant, impersonacao de Super Admin e endurecimento RLS LGPD', () => {
    const read = (relPath: string) => fs.readFileSync(path.join(process.cwd(), relPath), 'utf8')

    it('GET e POST /api/patients resolvem clinic_id via resolveClinicId (impersonacao) e bloqueiam body.clinic_id arbitrario', () => {
        const src = read('app/api/patients/route.ts')
        expect(src).toContain("import { resolveClinicId } from '@/lib/utils/resolve-clinic-id'")
        expect(src).toContain('resolvePatientAccessContext')
        expect(src).toContain("impersonation_target_role")
        expect(src).toContain("impersonation_target_user_id")
        expect(src).toContain("const isGlobalSuperAdmin = access.realRole === 'SUPER_ADMIN' && !access.isImpersonating")
        expect(src).toContain("query = query.eq('clinic_id', access.effectiveClinicId)")
        expect(src).toContain('const clinicId = isGlobalSuperAdmin')
    })

    it('GET /api/patients/search aplica resolveClinicId e fail-closed quando clinic_id estiver ausente', () => {
        const src = read('app/api/patients/search/route.ts')
        expect(src).toContain("import { resolveClinicId } from '@/lib/utils/resolve-clinic-id'")
        expect(src).toContain("const isGlobalSuperAdmin = profile.role === 'SUPER_ADMIN' && !isImpersonating")
        expect(src).toContain("searchQuery = searchQuery.eq('clinic_id', resolvedClinicId)")
        expect(src).toContain('if (!resolvedClinicId && !isGlobalSuperAdmin)')
    })

    it('GET /api/patients/birthdays usa resolveClinicId com prioridade para impersonation_clinic_id', () => {
        const src = read('app/api/patients/birthdays/route.ts')
        expect(src).toContain("import { resolveClinicId } from '@/lib/utils/resolve-clinic-id'")
        expect(src).toContain("const isGlobalSuperAdmin = userData?.role === 'SUPER_ADMIN' && !isImpersonating")
        expect(src).toContain("query = query.eq('clinic_id', clinicId)")
    })

    it('Painel de Chamadas da Recepcao (/dashboard/recepcao/painel) aplica fail-closed e filtro estrito por clinic_id', () => {
        const src = read('app/dashboard/recepcao/painel/page.tsx')
        expect(src).toContain("useRole")
        expect(src).toContain('if (!effectiveClinicId)')
        expect(src).toContain(".eq('clinic_id', effectiveClinicId)")
        expect(src).toContain('filter: `clinic_id=eq.${effectiveClinicId}`')
    })

    it('Totem Facial (FaceCheckIn.tsx) e Painel TV nao consultam patients/appointments via anon key', () => {
        const faceSrc = read('components/face-recognition/FaceCheckIn.tsx')
        const tvSrc = read('app/painel-tv/[clinicId]/page.tsx')
        const totemApiSrc = read('app/api/totem/face-patients/route.ts')

        expect(faceSrc).toContain('/api/totem/face-patients?clinicId=')
        expect(faceSrc).not.toContain(".from('patients')")
        expect(faceSrc).not.toContain(".from('appointments')")

        expect(tvSrc).not.toContain(".from('appointments')")
        expect(tvSrc).toContain('/api/reception/queue?clinicId=')
        expect(tvSrc).toContain("event: 'tv_patient_call'")

        expect(totemApiSrc).toContain('UUID_REGEX.test(clinicId)')
        expect(totemApiSrc).toContain('isClinicEffectivelyBlocked')
        expect(totemApiSrc).toContain(".eq('clinic_id', clinicId)")
    })

    it('Migracao SQL remove todas as policies abertas qual=true de patients, appointments e consents', () => {
        const sql = read('supabase/migrations/20261209203000_hardening_rls_patients_appointments_consents.sql')
        expect(sql).toContain('DROP POLICY IF EXISTS public_view_own_by_cpf ON public.patients;')
        expect(sql).toContain('DROP POLICY IF EXISTS public_insert_patients ON public.patients;')
        expect(sql).toContain('DROP POLICY IF EXISTS public_view_appointments ON public.appointments;')
        expect(sql).toContain('DROP POLICY IF EXISTS patient_consents_authenticated ON public.patient_consents;')
        expect(sql).toContain('CREATE POLICY patient_consents_clinic_isolation')
        expect(sql).toContain('DROP POLICY IF EXISTS teleconsulta_consents_authenticated ON public.teleconsulta_consents;')
        expect(sql).toContain('CREATE POLICY teleconsulta_consents_clinic_isolation')
    })
})
