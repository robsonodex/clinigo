import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
// app/api/clinic-devices/settings/route.ts
// Política da clínica para Aparelhos Autorizados e Alertas de Chegada em Tempo Real

import { NextResponse } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { extractClinicDevicePolicy } from '@/lib/auth/staff-device-auth'

export const dynamic = 'force-dynamic'

export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
        }

        const adminDb = createServiceRoleClient()
        const { data: currentUser } = await (adminDb as any)
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single()

        const headerClinicId = request.headers.get('x-clinic-id')
        const isImpersonation = request.headers.get('x-impersonation-active') === 'true'
        const effectiveClinicId =
            isImpersonation && headerClinicId ? headerClinicId : currentUser?.clinic_id

        if (!effectiveClinicId) {
            return NextResponse.json({ error: 'Clínica não vinculada' }, { status: 403 })
        }

        const { data: clinic } = await (adminDb as any)
            .from('clinics')
            .select('checkin_settings')
            .eq('id', effectiveClinicId)
            .maybeSingle()

        return NextResponse.json({
            policy: extractClinicDevicePolicy(clinic?.checkin_settings),
        })
    } catch (error: any) {
        request.log.error('clinic-devices/settings', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ error: 'Erro ao carregar configurações' }, { status: 500 })
    }
})

export const PATCH = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
        }

        const adminDb = createServiceRoleClient()
        const { data: currentUser } = await (adminDb as any)
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single()

        const headerClinicId = request.headers.get('x-clinic-id')
        const isImpersonation = request.headers.get('x-impersonation-active') === 'true'
        const effectiveClinicId =
            isImpersonation && headerClinicId ? headerClinicId : currentUser?.clinic_id
        const effectiveRole =
            isImpersonation && request.headers.get('x-user-role')
                ? String(request.headers.get('x-user-role'))
                : currentUser?.role

        if (!effectiveClinicId) {
            return NextResponse.json({ error: 'Clínica não vinculada' }, { status: 403 })
        }

        if (effectiveRole !== 'CLINIC_ADMIN' && effectiveRole !== 'SUPER_ADMIN') {
            return NextResponse.json({ error: 'Acesso restrito a administradores da clínica' }, { status: 403 })
        }

        const body = await request.json()

        const { data: clinic } = await (adminDb as any)
            .from('clinics')
            .select('checkin_settings')
            .eq('id', effectiveClinicId)
            .single()

        const currentSettings =
            clinic?.checkin_settings && typeof clinic.checkin_settings === 'object'
                ? { ...clinic.checkin_settings }
                : {}

        if (typeof body.require_authorized_device_for_checkin === 'boolean') {
            currentSettings.require_authorized_device_for_checkin = body.require_authorized_device_for_checkin
        }
        if (typeof body.require_authorized_device_for_start === 'boolean') {
            currentSettings.require_authorized_device_for_start = body.require_authorized_device_for_start
        }
        if (typeof body.patient_arrival_alerts_enabled === 'boolean') {
            currentSettings.patient_arrival_alerts_enabled = body.patient_arrival_alerts_enabled
        }

        const { error: updateError } = await (adminDb as any)
            .from('clinics')
            .update({ checkin_settings: currentSettings })
            .eq('id', effectiveClinicId)

        if (updateError) {
            console.error('[Clinic Devices Settings] Erro ao salvar política:', updateError)
            return NextResponse.json({ error: 'Erro ao atualizar política da clínica' }, { status: 500 })
        }

        return NextResponse.json({
            success: true,
            policy: extractClinicDevicePolicy(currentSettings),
            message: 'Política de segurança atualizada com sucesso.',
        })
    } catch (error: any) {
        request.log.error('clinic-devices/settings', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ error: 'Erro interno no servidor' }, { status: 500 })
    }
})
