import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
/**
 * GET /api/patients/[id]/noshow-stats
 * Get patient no-show statistics for reputation badge
 */
import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { handleApiError, NotFoundError, UnauthorizedError, ForbiddenError } from '@/lib/utils/errors'
import { successResponse } from '@/lib/utils/responses'

export const GET = withAxiom(async (request: AxiomRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
        const { id: patientId } = await params
        const supabase = await createClient() as any

        // Validar autenticação e pertencimento do paciente à clínica do usuário (views ignoram RLS se sem security_invoker)
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) {
            throw new UnauthorizedError('Autenticação necessária')
        }

        const [{ data: profile }, { data: patient }] = await Promise.all([
            supabase.from('users').select('role, clinic_id').eq('id', user.id).single(),
            supabase.from('patients').select('id, clinic_id').eq('id', patientId).maybeSingle(),
        ])

        if (!patient) {
            throw new NotFoundError('Paciente')
        }
        if (profile?.role !== 'SUPER_ADMIN' && (!profile?.clinic_id || patient.clinic_id !== profile.clinic_id)) {
            throw new ForbiddenError('Acesso negado a este paciente')
        }

        // Query patient no-show stats view
        const { data: stats, error } = await supabase
            .from('vw_patient_noshow_stats')
            .select('*')
            .eq('patient_id', patientId)
            .maybeSingle()

        if (error) {
            console.error('Error fetching patient stats:', error)
            throw error
        }

        // If no stats found, patient has no no-shows
        if (!stats) {
            return successResponse({
                patient_id: patientId,
                total_no_shows: 0,
                recent_no_shows_6m: 0,
                recent_no_shows_3m: 0,
                is_frequent_no_show: false,
                last_no_show_date: null,
            })
        }

        return successResponse(stats)

    } catch (error) {
        request.log.error('patients/[id]/noshow-stats', { error: error instanceof Error ? error.message : String(error) })
        return handleApiError(error)
    }
})
