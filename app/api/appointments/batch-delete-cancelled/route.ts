import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { handleApiError, ForbiddenError } from '@/lib/utils/errors'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
        }

        const { data: currentUser } = await supabase
            .from('users')
            .select('id, role, clinic_id')
            .eq('id', user.id)
            .single()

        if (!currentUser) {
            return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 401 })
        }

        if (!['SUPER_ADMIN', 'CLINIC_ADMIN', 'RECEPTIONIST'].includes(currentUser.role)) {
            return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
        }

        const effectiveClinicId = currentUser.role === 'SUPER_ADMIN'
            ? (request.headers.get('x-clinic-id') || currentUser.clinic_id)
            : currentUser.clinic_id

        if (!effectiveClinicId && currentUser.role !== 'SUPER_ADMIN') {
            return NextResponse.json({ error: 'Clínica não identificada' }, { status: 400 })
        }

        const body = await request.json()
        const { appointmentIds } = body

        if (!Array.isArray(appointmentIds) || appointmentIds.length === 0) {
            return NextResponse.json({ error: 'Nenhum agendamento fornecido' }, { status: 400 })
        }

        const adminDb = createServiceRoleClient() as any

        // 1. Validar PRIMEIRO quais IDs pertencem à clínica autenticada E estão realmente CANCELLED
        let eligibleQuery = adminDb
            .from('appointments')
            .select('id')
            .in('id', appointmentIds)
            .eq('status', 'CANCELLED')

        if (effectiveClinicId) {
            eligibleQuery = eligibleQuery.eq('clinic_id', effectiveClinicId)
        }

        const { data: eligibleAppointments, error: eligibleError } = await eligibleQuery
        if (eligibleError) {
            console.error('[BATCH_DELETE_CANCELLED] Eligibility error:', eligibleError)
            return NextResponse.json({ error: 'Erro ao validar agendamentos: ' + eligibleError.message }, { status: 500 })
        }

        const validatedIds = (eligibleAppointments || []).map((a: any) => a.id)
        if (validatedIds.length === 0) {
            return NextResponse.json({
                success: true,
                deletedCount: 0,
                message: '0 agendamento(s) cancelado(s) elegível(is) encontrado(s)'
            })
        }

        // 2. Limpar dependências SOMENTE dos IDs já validados para esta clínica
        await adminDb.from('patient_checkin_events').delete().in('appointment_id', validatedIds)
        await adminDb.from('appointment_qr_codes').delete().in('appointment_id', validatedIds)
        await adminDb.from('video_rooms').delete().in('appointment_id', validatedIds)

        // 3. Excluir agendamentos cancelados já validados
        let deleteQuery = adminDb
            .from('appointments')
            .delete()
            .in('id', validatedIds)
            .eq('status', 'CANCELLED')

        if (effectiveClinicId) {
            deleteQuery = deleteQuery.eq('clinic_id', effectiveClinicId)
        }

        const { data, error } = await deleteQuery.select('id')

        if (error) {
            console.error('[BATCH_DELETE_CANCELLED] Error:', error)
            return NextResponse.json({ error: 'Erro ao excluir agendamentos: ' + error.message }, { status: 500 })
        }

        return NextResponse.json({
            success: true,
            deletedCount: data?.length || 0,
            message: `${data?.length || 0} agendamento(s) cancelado(s) removido(s) com sucesso`
        })
    } catch (error) {
        request.log.error('appointments/batch-delete-cancelled', { error: error instanceof Error ? error.message : String(error) })
        return handleApiError(error)
    }
})
