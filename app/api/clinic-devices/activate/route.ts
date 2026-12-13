import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
// app/api/clinic-devices/activate/route.ts
// Ativação de uso único de Aparelho Autorizado da Equipe (grava cookie HttpOnly assinado)

import { NextResponse } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import crypto from 'crypto'
import {
    STAFF_DEVICE_COOKIE_NAME,
    createStaffDeviceCookieValue,
    formatUserAgentLabel,
    getStaffDeviceCookieOptions,
    hashActivationCode,
} from '@/lib/auth/staff-device-auth'

export const dynamic = 'force-dynamic'

/**
 * GET /api/clinic-devices/activate?code=...
 * Consulta metadados do convite sem consumi-lo
 */
export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const code = request.nextUrl.searchParams.get('code')?.trim()
        if (!code) {
            return NextResponse.json({ error: 'Código de ativação ausente' }, { status: 400 })
        }

        const supabase = await createClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json({ error: 'Faça login na sua conta para autorizar este aparelho.' }, { status: 401 })
        }

        const adminDb = createServiceRoleClient()
        const { data: currentUser } = await (adminDb as any)
            .from('users')
            .select('id, clinic_id, full_name, role')
            .eq('id', user.id)
            .single()

        if (!currentUser?.clinic_id) {
            return NextResponse.json({ error: 'Clínica não vinculada ao usuário' }, { status: 403 })
        }

        const codeHash = hashActivationCode(code)

        const { data: device } = await (adminDb as any)
            .from('clinic_devices')
            .select('id, clinic_id, room_label, status, device_scope, assigned_user_id, device_platform, activation_expires_at')
            .eq('activation_code_hash', codeHash)
            .eq('device_scope', 'staff_device')
            .maybeSingle()

        if (!device || device.clinic_id !== currentUser.clinic_id) {
            return NextResponse.json(
                { error: 'Convite de autorização inválido, já utilizado ou de outra clínica.' },
                { status: 404 }
            )
        }

        const isExpired = Boolean(
            device.activation_expires_at && new Date(device.activation_expires_at).getTime() <= Date.now()
        )

        const [ownerRes, clinicRes] = await Promise.all([
            (adminDb as any)
                .from('users')
                .select('full_name')
                .eq('id', device.assigned_user_id)
                .maybeSingle(),
            (adminDb as any)
                .from('clinics')
                .select('name')
                .eq('id', device.clinic_id)
                .maybeSingle(),
        ])

        return NextResponse.json({
            device_id: device.id,
            device_label: device.room_label,
            device_platform: device.device_platform || 'desktop',
            status: device.status,
            expired: isExpired,
            expires_at: device.activation_expires_at,
            clinic_name: clinicRes.data?.name || 'Clínica',
            assigned_user_name: ownerRes.data?.full_name || 'Profissional',
            is_owner: device.assigned_user_id === currentUser.id,
            current_user_name: currentUser.full_name || 'Usuário',
            current_browser: formatUserAgentLabel(request.headers.get('user-agent')),
        })
    } catch (error: any) {
        request.log.error('clinic-devices/activate', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ error: 'Erro interno ao consultar convite' }, { status: 500 })
    }
})

/**
 * POST /api/clinic-devices/activate
 * Body: { code: string }
 * Consome o convite de uso único, vincula o aparelho ao profissional logado e grava o cookie HttpOnly assinado.
 */
export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
        }

        const body = await request.json().catch(() => ({}))
        const code = String(body.code || '').trim()

        if (!code || code.length < 10) {
            return NextResponse.json({ error: 'Código de ativação inválido.' }, { status: 400 })
        }

        const adminDb = createServiceRoleClient()
        const { data: currentUser } = await (adminDb as any)
            .from('users')
            .select('id, clinic_id, full_name, role')
            .eq('id', user.id)
            .single()

        if (!currentUser?.clinic_id) {
            return NextResponse.json({ error: 'Clínica não vinculada ao usuário.' }, { status: 403 })
        }

        const codeHash = hashActivationCode(code)

        const { data: device } = await (adminDb as any)
            .from('clinic_devices')
            .select('id, clinic_id, room_label, status, device_scope, assigned_user_id, activation_expires_at')
            .eq('activation_code_hash', codeHash)
            .eq('device_scope', 'staff_device')
            .maybeSingle()

        if (!device || device.clinic_id !== currentUser.clinic_id) {
            return NextResponse.json(
                { error: 'Link de autorização inválido ou já utilizado.' },
                { status: 404 }
            )
        }

        if (device.status !== 'pending_activation') {
            return NextResponse.json(
                { error: 'Este convite já foi utilizado ou revogado. Solicite um novo link ao administrador.' },
                { status: 409 }
            )
        }

        if (device.activation_expires_at && new Date(device.activation_expires_at).getTime() <= Date.now()) {
            return NextResponse.json(
                { error: 'Este link de autorização expirou (limite de 15 minutos). Peça um novo link ao administrador.' },
                { status: 410 }
            )
        }

        if (device.assigned_user_id !== currentUser.id) {
            return NextResponse.json(
                {
                    error: 'Este convite foi emitido para outro profissional. Faça login na conta correta neste aparelho para concluir a autorização.',
                },
                { status: 403 }
            )
        }

        const freshDeviceToken = crypto.randomBytes(32).toString('hex')
        const nowIso = new Date().toISOString()
        const uaLabel = formatUserAgentLabel(request.headers.get('user-agent'))

        const { error: updateError } = await (adminDb as any)
            .from('clinic_devices')
            .update({
                device_token: freshDeviceToken,
                status: 'active',
                activated_at: nowIso,
                last_seen_at: nowIso,
                user_agent_label: uaLabel,
                activation_code_hash: null,
                activation_expires_at: null,
            })
            .eq('id', device.id)
            .eq('clinic_id', currentUser.clinic_id)

        if (updateError) {
            console.error('[Clinic Devices Activate] Erro ao ativar:', updateError)
            return NextResponse.json({ error: 'Erro ao concluir autorização do aparelho.' }, { status: 500 })
        }

        const cookieValue = createStaffDeviceCookieValue(device.id, freshDeviceToken)
        const response = NextResponse.json({
            success: true,
            device_id: device.id,
            device_label: device.room_label,
            user_agent_label: uaLabel,
            activated_at: nowIso,
            message: `Aparelho "${device.room_label}" autorizado com sucesso.`,
        })

        response.cookies.set(STAFF_DEVICE_COOKIE_NAME, cookieValue, getStaffDeviceCookieOptions())
        return response
    } catch (error: any) {
        request.log.error('clinic-devices/activate', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ error: 'Erro interno no servidor' }, { status: 500 })
    }
})
