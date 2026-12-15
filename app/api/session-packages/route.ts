import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

        const { data: userData } = await supabase.from('users').select('clinic_id').eq('id', user.id).single()
        if (!userData?.clinic_id) return NextResponse.json({ error: 'Clínica não encontrada' }, { status: 404 })

        const { searchParams } = new URL(request.url)
        const patientId = searchParams.get('patient_id')
        const status = searchParams.get('status')

        let query = supabase
            .from('session_packages')
            .select(`
                *,
                patients(id, full_name),
                doctors(id, specialty, users(full_name))
            `)
            .eq('clinic_id', userData.clinic_id)
            .order('created_at', { ascending: false })

        if (patientId) query = query.eq('patient_id', patientId)
        if (status) query = query.eq('status', status)

        const { data, error } = await query
        if (error) throw error
        return NextResponse.json({ data })
    } catch (error: any) {
        request.log.error('session-packages', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
})

export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

        const { data: userData } = await supabase.from('users').select('clinic_id, role').eq('id', user.id).single()
        if (!userData?.clinic_id) return NextResponse.json({ error: 'Clínica não encontrada' }, { status: 404 })
        if (!['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL', 'RECEPTIONIST'].includes((userData as any).role)) {
            return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
        }

        const body = await request.json()
        const safeInsert = { ...body }
        delete safeInsert.id
        delete safeInsert.created_at
        const { data, error } = await supabase
            .from('session_packages')
            .insert({ ...safeInsert, clinic_id: userData.clinic_id })
            .select()
            .single()

        if (error) throw error
        return NextResponse.json({ data }, { status: 201 })
    } catch (error: any) {
        request.log.error('session-packages', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
})

export const PUT = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

        const { data: userData } = await supabase.from('users').select('clinic_id, role').eq('id', user.id).single()
        if (!userData || !['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL', 'RECEPTIONIST'].includes((userData as any).role)) {
            return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
        }

        const body = await request.json()
        const { id, ...rawUpdate } = body
        if (!id) return NextResponse.json({ error: 'ID obrigatório' }, { status: 400 })
        delete rawUpdate.clinic_id
        delete rawUpdate.created_at

        let updateQuery = supabase
            .from('session_packages')
            .update({ ...rawUpdate, updated_at: new Date().toISOString() })
            .eq('id', id)

        if ((userData as any).role !== 'SUPER_ADMIN') {
            if (!userData.clinic_id) return NextResponse.json({ error: 'Clínica não encontrada' }, { status: 403 })
            updateQuery = updateQuery.eq('clinic_id', userData.clinic_id)
        }

        const { data, error } = await updateQuery
            .select()
            .single()

        if (error) throw error
        return NextResponse.json({ data })
    } catch (error: any) {
        request.log.error('session-packages', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
})
