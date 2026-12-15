import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { type NextRequest } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { handleApiError, ValidationError, ForbiddenError, UnauthorizedError } from '@/lib/utils/errors'
import { successResponse } from '@/lib/utils/responses'

export const runtime = 'nodejs'

interface QueueItem {
    id: string
    status: string
    entered_queue_at: string
    wait_time_minutes?: number
    position_in_queue?: number
    [key: string]: unknown
}

/**
 * GET /api/checkin/queue
 * Get queue for a doctor or clinic
 */
export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const sessionClient = await createClient()
        const { data: { user: authUser }, error: authError } = await sessionClient.auth.getUser()
        if (authError || !authUser) {
            throw new UnauthorizedError('Autenticação necessária')
        }

        const supabase = createServiceRoleClient()
        const { data: callerProfile } = await supabase
            .from('users')
            .select('role, clinic_id')
            .eq('id', authUser.id)
            .single()

        const callerRole = (callerProfile as any)?.role
        if (!['SUPER_ADMIN', 'CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST'].includes(callerRole || '')) {
            throw new ForbiddenError('Acesso negado')
        }

        const { searchParams } = new URL(request.url)
        const clinicId = callerRole === 'SUPER_ADMIN'
            ? (request.headers.get('x-clinic-id') || searchParams.get('clinic_id') || (callerProfile as any)?.clinic_id)
            : (callerProfile as any)?.clinic_id
        const doctorId = searchParams.get('doctor_id')

        if (!clinicId) {
            throw new ValidationError('clinic_id é obrigatório')
        }

        let query = supabase
            .from('appointment_queue')
            .select(`
                id,
                appointment_id,
                status,
                priority_score,
                priority_reason,
                queue_position,
                entered_queue_at,
                called_at,
                appointments:appointment_id (
                    appointment_date,
                    appointment_time,
                    patients:patient_id (full_name, phone)
                ),
                doctors:doctor_id (
                    users:user_id (full_name)
                )
            `)
            .eq('clinic_id', clinicId)
            .in('status', ['waiting', 'called', 'in_consultation'])
            .order('priority_score', { ascending: true })
            .order('entered_queue_at', { ascending: true })

        if (doctorId) {
            query = query.eq('doctor_id', doctorId)
        }

        const { data, error } = await query

        if (error) throw error

        // Calculate wait times
        const queueWithWaitTime = (data || []).map((item, index) => ({
            ...item,
            wait_time_minutes: Math.floor(
                (Date.now() - new Date(item.entered_queue_at as string).getTime()) / 60000
            ),
            position_in_queue: index + 1,
        })) as QueueItem[]

        // Get stats
        const stats = {
            total_waiting: queueWithWaitTime.filter(q => q.status === 'waiting').length,
            total_called: queueWithWaitTime.filter(q => q.status === 'called').length,
            total_in_consultation: queueWithWaitTime.filter(q => q.status === 'in_consultation').length,
            avg_wait_time: queueWithWaitTime.length > 0
                ? Math.round(queueWithWaitTime.reduce((acc, q) => acc + (q.wait_time_minutes || 0), 0) / queueWithWaitTime.length)
                : 0,
        }

        return successResponse({
            queue: queueWithWaitTime,
            stats,
        })

    } catch (error) {
        request.log.error('checkin/queue', { error: error instanceof Error ? error.message : String(error) })
        return handleApiError(error)
    }
})

/**
 * POST /api/checkin/queue
 * Update queue item status (call next, start consultation, etc.)
 */
export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const sessionClient = await createClient()
        const { data: { user: authUser }, error: authError } = await sessionClient.auth.getUser()
        if (authError || !authUser) {
            throw new UnauthorizedError('Autenticação necessária')
        }

        const supabase = createServiceRoleClient()
        const { data: callerProfile } = await supabase
            .from('users')
            .select('role, clinic_id')
            .eq('id', authUser.id)
            .single()

        const userRole = (callerProfile as any)?.role
        const callerClinicId = (callerProfile as any)?.clinic_id
        if (!userRole || !['SUPER_ADMIN', 'CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST'].includes(userRole)) {
            throw new ForbiddenError('Sem permissão para gerenciar a fila')
        }

        if (userRole !== 'SUPER_ADMIN' && !callerClinicId) {
            throw new ForbiddenError('Clínica não identificada')
        }

        const body = await request.json()
        const { action, queue_id, doctor_id } = body

        const scopeClinic = <T extends { eq: (col: string, val: any) => T }>(q: T): T =>
            userRole === 'SUPER_ADMIN' ? q : q.eq('clinic_id', callerClinicId)

        switch (action) {
            case 'call_next': {
                let nextQuery = supabase
                    .from('appointment_queue')
                    .select('*')
                    .eq('doctor_id', doctor_id)
                    .eq('status', 'waiting')
                    .order('priority_score', { ascending: true })
                    .order('entered_queue_at', { ascending: true })
                    .limit(1)
                if (userRole !== 'SUPER_ADMIN') nextQuery = nextQuery.eq('clinic_id', callerClinicId)
                const { data: nextPatient, error } = await nextQuery.single()

                if (error || !nextPatient) {
                    return successResponse({ message: 'Nenhum paciente na fila', called: false })
                }

                await scopeClinic(
                    (supabase.from('appointment_queue') as any)
                        .update({ status: 'called', called_at: new Date().toISOString() })
                        .eq('id', (nextPatient as any).id)
                )

                return successResponse({
                    message: 'Paciente chamado!',
                    called: true,
                    queue_item: nextPatient,
                })
            }

            case 'recall': {
                if (!queue_id) throw new ValidationError('queue_id é obrigatório')

                await scopeClinic(
                    (supabase.from('appointment_queue') as any)
                        .update({ called_at: new Date().toISOString() })
                        .eq('id', queue_id)
                )

                return successResponse({
                    message: 'Paciente chamado novamente!',
                    called: true,
                })
            }

            case 'start_consultation': {
                if (!queue_id) throw new ValidationError('queue_id é obrigatório')

                await scopeClinic(
                    (supabase.from('appointment_queue') as any)
                        .update({
                            status: 'in_consultation',
                            consultation_started_at: new Date().toISOString()
                        })
                        .eq('id', queue_id)
                )

                return successResponse({ message: 'Consulta iniciada' })
            }

            case 'end_consultation': {
                if (!queue_id) throw new ValidationError('queue_id é obrigatório')

                let itemQ = supabase.from('appointment_queue').select('appointment_id, clinic_id').eq('id', queue_id)
                if (userRole !== 'SUPER_ADMIN') itemQ = itemQ.eq('clinic_id', callerClinicId)
                const { data: queueItem } = await itemQ.single()
                if (!queueItem) throw new ForbiddenError('Item da fila não encontrado para esta clínica')

                await scopeClinic(
                    (supabase.from('appointment_queue') as any)
                        .update({
                            status: 'completed',
                            consultation_ended_at: new Date().toISOString()
                        })
                        .eq('id', queue_id)
                )

                await scopeClinic(
                    (supabase.from('appointments') as any)
                        .update({ status: 'COMPLETED' })
                        .eq('id', (queueItem as any).appointment_id)
                )

                return successResponse({ message: 'Consulta finalizada' })
            }

            case 'no_show': {
                if (!queue_id) throw new ValidationError('queue_id é obrigatório')

                let itemQ = supabase.from('appointment_queue').select('appointment_id, clinic_id').eq('id', queue_id)
                if (userRole !== 'SUPER_ADMIN') itemQ = itemQ.eq('clinic_id', callerClinicId)
                const { data: queueItem } = await itemQ.single()
                if (!queueItem) throw new ForbiddenError('Item da fila não encontrado para esta clínica')

                await scopeClinic(
                    (supabase.from('appointment_queue') as any)
                        .update({ status: 'no_show' })
                        .eq('id', queue_id)
                )

                await scopeClinic(
                    (supabase.from('appointments') as any)
                        .update({ status: 'NO_SHOW' })
                        .eq('id', (queueItem as any).appointment_id)
                )

                return successResponse({ message: 'Paciente marcado como não compareceu' })
            }

            default:
                throw new ValidationError('Ação inválida')
        }

    } catch (error) {
        request.log.error('checkin/queue', { error: error instanceof Error ? error.message : String(error) })
        return handleApiError(error)
    }
})

