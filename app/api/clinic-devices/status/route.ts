import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
// app/api/clinic-devices/status/route.ts
// Informa ao usuário autenticado se o aparelho atual está autorizado pela clínica

import { NextResponse } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import {
    extractClinicDevicePolicy,
    verifyAuthorizedStaffDevice,
} from '@/lib/auth/staff-device-auth'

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
            .select('id, clinic_id, role')
            .eq('id', user.id)
            .single()

        if (!currentUser?.clinic_id) {
            return NextResponse.json({ error: 'Clínica não vinculada' }, { status: 403 })
        }

        const [{ data: clinic }, { data: myDevices }] = await Promise.all([
            (adminDb as any)
                .from('clinics')
                .select('checkin_settings')
                .eq('id', currentUser.clinic_id)
                .maybeSingle(),
            (adminDb as any)
                .from('clinic_devices')
                .select('id, room_label, status, device_platform, user_agent_label, activated_at, last_seen_at, emergency_bypass_until')
                .eq('clinic_id', currentUser.clinic_id)
                .eq('device_scope', 'staff_device')
                .eq('assigned_user_id', currentUser.id)
                .order('created_at', { ascending: false }),
        ])

        const policy = extractClinicDevicePolicy(clinic?.checkin_settings)

        const checkinCheck = await verifyAuthorizedStaffDevice({
            adminDb,
            request,
            clinicId: currentUser.clinic_id,
            userId: currentUser.id,
            userRole: currentUser.role,
            requirement: 'checkin',
            checkinSettings: clinic?.checkin_settings || {},
        })

        const startCheck = await verifyAuthorizedStaffDevice({
            adminDb,
            request,
            clinicId: currentUser.clinic_id,
            userId: currentUser.id,
            userRole: currentUser.role,
            requirement: 'start',
            checkinSettings: clinic?.checkin_settings || {},
        })

        return NextResponse.json({
            policy,
            checkin_allowed: checkinCheck.allowed,
            checkin_reason: checkinCheck.reason,
            checkin_error: checkinCheck.errorMessage || null,
            start_allowed: startCheck.allowed,
            start_reason: startCheck.reason,
            start_error: startCheck.errorMessage || null,
            current_device_id: checkinCheck.deviceId || startCheck.deviceId || null,
            current_device_label: checkinCheck.deviceLabel || startCheck.deviceLabel || null,
            bypass_until: checkinCheck.bypassUntil || startCheck.bypassUntil || null,
            my_devices: (myDevices || []).map((d: any) => ({
                id: d.id,
                device_label: d.room_label,
                status: d.status,
                device_platform: d.device_platform || 'desktop',
                user_agent_label: d.user_agent_label,
                activated_at: d.activated_at,
                last_seen_at: d.last_seen_at,
            })),
        })
    } catch (error: any) {
        request.log.error('clinic-devices/status', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ error: 'Erro ao verificar status do aparelho' }, { status: 500 })
    }
})
