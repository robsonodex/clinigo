import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
/**
 * GET /api/schedule-price-ranges?doctor_id=xxx
 * POST /api/schedule-price-ranges
 * DELETE /api/schedule-price-ranges?id=xxx
 * 
 * Gerencia preços por faixa horária dos profissionais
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
            .from('schedule_price_ranges')
            .select('*, schedule:schedules(day_of_week, start_time, end_time)')
            .eq('clinic_id', (profile as any).clinic_id)
            .order('start_time')

        if (doctorId) {
            query = query.eq('doctor_id', doctorId)
        }

        const { data, error } = await query
        if (error) throw error

        return NextResponse.json({ data: data || [] })
    } catch (error) {
        request.log.error('schedule-price-ranges', { error: error instanceof Error ? error.message : String(error) })
        console.error('Schedule price ranges GET error:', error)
        return NextResponse.json({ error: 'Erro ao buscar preços' }, { status: 500 })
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
        const { schedule_id, doctor_id, start_time, end_time, price, label } = body

        if (!schedule_id || !doctor_id || !start_time || !end_time || price === undefined) {
            return NextResponse.json({ error: 'Campos obrigatórios: schedule_id, doctor_id, start_time, end_time, price' }, { status: 400 })
        }

        const { data, error } = await (supabase as any)
            .from('schedule_price_ranges')
            .insert({
                schedule_id,
                doctor_id,
                clinic_id: (profile as any).clinic_id,
                start_time,
                end_time,
                price,
                label: label || null,
            })
            .select()
            .single()

        if (error) throw error

        return NextResponse.json({ data, message: 'Preço por faixa horária criado' })
    } catch (error) {
        request.log.error('schedule-price-ranges', { error: error instanceof Error ? error.message : String(error) })
        console.error('Schedule price ranges POST error:', error)
        return NextResponse.json({ error: 'Erro ao criar preço' }, { status: 500 })
    }
})

export const DELETE = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

        const { searchParams } = new URL(request.url)
        const id = searchParams.get('id')
        if (!id) return NextResponse.json({ error: 'ID obrigatório' }, { status: 400 })

        const { data: profile } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single()

        if (!profile || !['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL'].includes((profile as any).role)) {
            return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
        }

        let deleteQuery = (supabase as any)
            .from('schedule_price_ranges')
            .delete()
            .eq('id', id)

        if ((profile as any).role !== 'SUPER_ADMIN') {
            if (!(profile as any).clinic_id) {
                return NextResponse.json({ error: 'Clínica não identificada' }, { status: 403 })
            }
            deleteQuery = deleteQuery.eq('clinic_id', (profile as any).clinic_id)
        }

        const { error } = await deleteQuery

        if (error) throw error

        return NextResponse.json({ message: 'Preço removido' })
    } catch (error) {
        request.log.error('schedule-price-ranges', { error: error instanceof Error ? error.message : String(error) })
        console.error('Schedule price ranges DELETE error:', error)
        return NextResponse.json({ error: 'Erro ao remover preço' }, { status: 500 })
    }
})
