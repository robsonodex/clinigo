import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
/**
 * GET /api/reimbursement-configs?doctor_id=xxx
 * POST /api/reimbursement-configs
 * PUT /api/reimbursement-configs (update)
 * DELETE /api/reimbursement-configs?id=xxx
 * 
 * Gerencia configurações de reembolso (múltiplas guias por atendimento)
 */
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

        const { searchParams } = new URL(request.url)
        const doctorId = searchParams.get('doctor_id')

        const { data: profile } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single()

        if (!profile) return NextResponse.json({ error: 'Perfil não encontrado' }, { status: 404 })
        if (!['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL', 'RECEPTIONIST'].includes((profile as any).role)) {
            return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
        }

        let query = (supabase as any)
            .from('reimbursement_configs')
            .select('*, doctor:doctors(id, user:users(full_name), specialty)')
            .eq('clinic_id', (profile as any).clinic_id)
            .eq('is_active', true)
            .order('created_at', { ascending: false })

        if (doctorId) {
            query = query.eq('doctor_id', doctorId)
        }

        const { data, error } = await query
        if (error) throw error

        return NextResponse.json({ data: data || [] })
    } catch (error) {
        request.log.error('reimbursement-configs', { error: error instanceof Error ? error.message : String(error) })
        console.error('Reimbursement configs GET error:', error)
        return NextResponse.json({ error: 'Erro ao buscar configurações' }, { status: 500 })
    }
})

export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

        const { data: profile } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single()

        if (!profile) return NextResponse.json({ error: 'Perfil não encontrado' }, { status: 404 })
        if (!['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL', 'RECEPTIONIST'].includes((profile as any).role)) {
            return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
        }

        const body = await request.json()
        const { name, doctor_id, sessions_per_appointment, billing_price, real_price, notes } = body

        if (!name || !sessions_per_appointment) {
            return NextResponse.json({ error: 'Nome e sessões por atendimento são obrigatórios' }, { status: 400 })
        }

        const { data, error } = await (supabase as any)
            .from('reimbursement_configs')
            .insert({
                clinic_id: (profile as any).clinic_id,
                doctor_id: doctor_id || null,
                name,
                sessions_per_appointment,
                billing_price: billing_price || null,
                real_price: real_price || null,
                notes: notes || null,
            })
            .select()
            .single()

        if (error) throw error

        return NextResponse.json({ data, message: 'Configuração de reembolso criada' })
    } catch (error) {
        request.log.error('reimbursement-configs', { error: error instanceof Error ? error.message : String(error) })
        console.error('Reimbursement configs POST error:', error)
        return NextResponse.json({ error: 'Erro ao criar configuração' }, { status: 500 })
    }
})

export const PUT = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

        const { data: profile } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single()

        if (!profile || !['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL'].includes((profile as any).role)) {
            return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
        }

        const body = await request.json()
        const { id, ...rawUpdate } = body
        if (!id) return NextResponse.json({ error: 'ID obrigatório' }, { status: 400 })
        delete rawUpdate.clinic_id
        delete rawUpdate.created_at

        let updateQuery = (supabase as any)
            .from('reimbursement_configs')
            .update({ ...rawUpdate, updated_at: new Date().toISOString() })
            .eq('id', id)

        if ((profile as any).role !== 'SUPER_ADMIN') {
            if (!(profile as any).clinic_id) return NextResponse.json({ error: 'Clínica não identificada' }, { status: 403 })
            updateQuery = updateQuery.eq('clinic_id', (profile as any).clinic_id)
        }

        const { data, error } = await updateQuery
            .select()
            .single()

        if (error) throw error

        return NextResponse.json({ data, message: 'Configuração atualizada' })
    } catch (error) {
        request.log.error('reimbursement-configs', { error: error instanceof Error ? error.message : String(error) })
        console.error('Reimbursement configs PUT error:', error)
        return NextResponse.json({ error: 'Erro ao atualizar configuração' }, { status: 500 })
    }
})

export const DELETE = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

        const { data: profile } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single()

        if (!profile || !['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL'].includes((profile as any).role)) {
            return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
        }

        const { searchParams } = new URL(request.url)
        const id = searchParams.get('id')
        if (!id) return NextResponse.json({ error: 'ID obrigatório' }, { status: 400 })

        // Soft delete com isolamento multi-tenant
        let delQuery = (supabase as any)
            .from('reimbursement_configs')
            .update({ is_active: false, updated_at: new Date().toISOString() })
            .eq('id', id)

        if ((profile as any).role !== 'SUPER_ADMIN') {
            if (!(profile as any).clinic_id) return NextResponse.json({ error: 'Clínica não identificada' }, { status: 403 })
            delQuery = delQuery.eq('clinic_id', (profile as any).clinic_id)
        }

        const { error } = await delQuery

        if (error) throw error

        return NextResponse.json({ message: 'Configuração desativada' })
    } catch (error) {
        request.log.error('reimbursement-configs', { error: error instanceof Error ? error.message : String(error) })
        console.error('Reimbursement configs DELETE error:', error)
        return NextResponse.json({ error: 'Erro ao desativar configuração' }, { status: 500 })
    }
})
