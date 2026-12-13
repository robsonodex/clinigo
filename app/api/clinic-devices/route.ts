import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
// app/api/clinic-devices/route.ts
// Gestão de Terminais Quiosque (/terminal) e Aparelhos Autorizados da Equipe

import { NextResponse } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import crypto from 'crypto'
import {
    extractClinicDevicePolicy,
    generateActivationCode,
    hashActivationCode,
} from '@/lib/auth/staff-device-auth'

export const dynamic = 'force-dynamic'

/**
 * GET /api/clinic-devices
 * - Para DOCTOR / RECEPTIONIST / STAFF / NURSE: retorna apenas terminais quiosque ativos (id, room_label, status), sem tokens.
 * - Para CLINIC_ADMIN / SUPER_ADMIN: retorna terminais quiosque, aparelhos autorizados da equipe, lista de profissionais e política da clínica.
 */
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
        const effectiveRole =
            isImpersonation && request.headers.get('x-user-role')
                ? String(request.headers.get('x-user-role'))
                : currentUser?.role

        if (!effectiveClinicId) {
            return NextResponse.json({ error: 'Clínica não vinculada' }, { status: 403 })
        }

        const isAdmin = effectiveRole === 'CLINIC_ADMIN' || effectiveRole === 'SUPER_ADMIN'
        const isOperationalStaff = ['DOCTOR', 'RECEPTIONIST'].includes(effectiveRole || '')

        if (!isAdmin && !isOperationalStaff) {
            return NextResponse.json({ devices: [], staff_devices: [] }, { status: 200 })
        }

        // Perfis clínicos/recepção recebem apenas os terminais quiosque ativos (para acionar tablet da sala sem vazar tokens)
        if (!isAdmin) {
            const { data: kioskDevices, error: kioskError } = await (adminDb as any)
                .from('clinic_devices')
                .select('id, room_label, status')
                .eq('clinic_id', effectiveClinicId)
                .eq('device_scope', 'kiosk')
                .eq('status', 'active')
                .order('room_label', { ascending: true })

            if (kioskError) {
                console.error('[Clinic Devices] Erro ao listar terminais para equipe:', kioskError)
                return NextResponse.json({ devices: [] }, { status: 200 })
            }

            return NextResponse.json({
                devices: (kioskDevices || []).map((dev: any) => ({
                    id: dev.id,
                    room_label: dev.room_label,
                    status: dev.status,
                })),
            })
        }

        // Visão completa para CLINIC_ADMIN / SUPER_ADMIN
        const [devicesRes, clinicRes, staffUsersRes] = await Promise.all([
            (adminDb as any)
                .from('clinic_devices')
                .select(`
                    id,
                    room_label,
                    status,
                    device_scope,
                    assigned_user_id,
                    device_platform,
                    user_agent_label,
                    activation_expires_at,
                    activated_at,
                    emergency_bypass_until,
                    last_seen_at,
                    created_at,
                    device_token
                `)
                .eq('clinic_id', effectiveClinicId)
                .order('created_at', { ascending: false }),
            (adminDb as any)
                .from('clinics')
                .select('checkin_settings')
                .eq('id', effectiveClinicId)
                .maybeSingle(),
            (adminDb as any)
                .from('users')
                .select('id, full_name, email, role, is_active')
                .eq('clinic_id', effectiveClinicId)
                .in('role', ['DOCTOR', 'CLINIC_ADMIN', 'RECEPTIONIST'])
                .order('full_name', { ascending: true }),
        ])

        if (staffUsersRes.error) {
            console.error('[Clinic Devices] Erro ao listar profissionais da clínica:', staffUsersRes.error)
        }

        if (devicesRes.error) {
            console.error('[Clinic Devices] Erro ao listar dispositivos:', devicesRes.error)
            return NextResponse.json({ error: 'Erro ao consultar dispositivos' }, { status: 500 })
        }

        const staffUsersList = (staffUsersRes.data || []).filter((u: any) => u.is_active !== false)
        const userMap = new Map<string, { full_name: string; email: string; role: string }>()
        for (const u of staffUsersRes.data || []) {
            userMap.set(u.id, { full_name: u.full_name || 'Profissional', email: u.email || '', role: u.role || 'DOCTOR' })
        }

        const kioskDevices: any[] = []
        const staffDevices: any[] = []

        for (const dev of devicesRes.data || []) {
            const rawToken = dev.device_token || ''
            const last4 = rawToken.slice(-4)
            const scope = dev.device_scope || 'kiosk'

            if (scope === 'staff_device') {
                const owner = dev.assigned_user_id ? userMap.get(dev.assigned_user_id) : null
                const nowMs = Date.now()
                const bypassActive = Boolean(
                    dev.emergency_bypass_until && new Date(dev.emergency_bypass_until).getTime() > nowMs
                )
                const activationExpired = Boolean(
                    dev.status === 'pending_activation' &&
                    dev.activation_expires_at &&
                    new Date(dev.activation_expires_at).getTime() <= nowMs
                )

                staffDevices.push({
                    id: dev.id,
                    device_label: dev.room_label,
                    room_label: dev.room_label,
                    status: dev.status,
                    device_scope: 'staff_device',
                    assigned_user_id: dev.assigned_user_id,
                    assigned_user_name: owner?.full_name || 'Profissional',
                    assigned_user_role: owner?.role || 'DOCTOR',
                    device_platform: dev.device_platform || 'desktop',
                    user_agent_label: dev.user_agent_label || null,
                    activation_expires_at: dev.activation_expires_at || null,
                    activation_expired: activationExpired,
                    activated_at: dev.activated_at || null,
                    emergency_bypass_until: bypassActive ? dev.emergency_bypass_until : null,
                    last_seen_at: dev.last_seen_at,
                    created_at: dev.created_at,
                    token_last4: last4,
                })
            } else {
                kioskDevices.push({
                    id: dev.id,
                    room_label: dev.room_label,
                    status: dev.status,
                    device_scope: 'kiosk',
                    last_seen_at: dev.last_seen_at,
                    created_at: dev.created_at,
                    token_masked: rawToken.length > 4 ? `••••••••••••••••${last4}` : '••••',
                    token_last4: last4,
                })
            }
        }

        const policy = extractClinicDevicePolicy(clinicRes.data?.checkin_settings)

        return NextResponse.json({
            devices: kioskDevices,
            staff_devices: staffDevices,
            staff_users: staffUsersList.map((u: any) => ({
                id: u.id,
                full_name: u.full_name || 'Sem nome',
                role: u.role,
            })),
            policy,
        })
    } catch (error: any) {
        request.log.error('clinic-devices', { error: error instanceof Error ? error.message : String(error) })
        console.error('[Clinic Devices] Erro interno:', error)
        return NextResponse.json({ error: 'Erro interno no servidor' }, { status: 500 })
    }
})

/**
 * POST /api/clinic-devices
 * Cadastra:
 *  - device_scope = 'kiosk' (padrão): terminal fixo de sala (/terminal)
 *  - device_scope = 'staff_device': aparelho autorizado vinculado a um profissional (link/QR de ativação única de 15 min)
 */
export const POST = withAxiom(async (request: AxiomRequest) => {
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

        const allowedRoles = ['CLINIC_ADMIN', 'SUPER_ADMIN']
        if (!allowedRoles.includes(effectiveRole || '')) {
            return NextResponse.json({ error: 'Acesso restrito a administradores da clínica' }, { status: 403 })
        }

        const body = await request.json()
        const deviceScope = body.device_scope === 'staff_device' ? 'staff_device' : 'kiosk'

        if (deviceScope === 'staff_device') {
            const deviceLabel = String(body.device_label || body.room_label || '').trim()
            const assignedUserId = String(body.assigned_user_id || '').trim()
            const devicePlatform = ['desktop', 'mobile', 'tablet'].includes(body.device_platform)
                ? body.device_platform
                : 'desktop'

            if (!deviceLabel || deviceLabel.length < 2) {
                return NextResponse.json(
                    { error: 'Informe a identificação do aparelho (ex.: Notebook Dra. Ana, Celular Sala 2).' },
                    { status: 400 }
                )
            }

            if (!assignedUserId) {
                return NextResponse.json(
                    { error: 'Selecione o profissional que utilizará este aparelho.' },
                    { status: 400 }
                )
            }

            // Garante isolamento multi-tenant: profissional precisa pertencer à mesma clínica
            const { data: targetUser } = await (adminDb as any)
                .from('users')
                .select('id, full_name, clinic_id, role')
                .eq('id', assignedUserId)
                .eq('clinic_id', effectiveClinicId)
                .maybeSingle()

            if (!targetUser) {
                return NextResponse.json(
                    { error: 'Profissional não encontrado nesta clínica.' },
                    { status: 404 }
                )
            }

            const activationCode = generateActivationCode()
            const activationCodeHash = hashActivationCode(activationCode)
            const activationExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()
            const placeholderToken = crypto.randomBytes(24).toString('hex')

            const { data: newDevice, error } = await (adminDb as any)
                .from('clinic_devices')
                .insert({
                    clinic_id: effectiveClinicId,
                    room_label: deviceLabel,
                    device_token: placeholderToken,
                    status: 'pending_activation',
                    device_scope: 'staff_device',
                    assigned_user_id: targetUser.id,
                    device_platform: devicePlatform,
                    activation_code_hash: activationCodeHash,
                    activation_expires_at: activationExpiresAt,
                    created_by: user.id,
                })
                .select('id, room_label, status, device_scope, assigned_user_id, device_platform, activation_expires_at, created_at')
                .single()

            if (error || !newDevice) {
                console.error('[Clinic Devices] Erro ao criar aparelho autorizado:', error)
                return NextResponse.json({ error: 'Erro ao cadastrar aparelho autorizado' }, { status: 500 })
            }

            const origin = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl?.origin || 'https://clinigo.app'
            const activationUrl = `${origin.replace(/\/$/, '')}/dashboard/perfil/autorizar-dispositivo/${activationCode}`

            return NextResponse.json({
                success: true,
                device: {
                    ...newDevice,
                    device_label: newDevice.room_label,
                    assigned_user_name: targetUser.full_name,
                },
                activation_code: activationCode,
                activation_url: activationUrl,
                activation_expires_at: activationExpiresAt,
                message: 'Convite de autorização gerado. Envie o link ou QR Code ao profissional (válido por 15 minutos).',
            })
        }

        // Fluxo original: Terminal de Sala (Modo Quiosque)
        const roomLabel = String(body.room_label || '').trim()

        if (!roomLabel || roomLabel.length < 2) {
            return NextResponse.json(
                { error: 'Identificação da sala é obrigatória (mínimo 2 caracteres)' },
                { status: 400 }
            )
        }

        const deviceToken = crypto.randomBytes(24).toString('hex')

        const { data: newDevice, error } = await (adminDb as any)
            .from('clinic_devices')
            .insert({
                clinic_id: effectiveClinicId,
                room_label: roomLabel,
                device_token: deviceToken,
                status: 'active',
                device_scope: 'kiosk',
                created_by: user.id,
            })
            .select('id, room_label, status, last_seen_at, created_at')
            .single()

        if (error) {
            console.error('[Clinic Devices] Erro ao cadastrar dispositivo:', error)
            return NextResponse.json({ error: 'Erro ao cadastrar dispositivo' }, { status: 500 })
        }

        return NextResponse.json({
            success: true,
            device: {
                ...newDevice,
                device_token: deviceToken,
            },
            message: 'Dispositivo cadastrado com sucesso. Guarde o código de pareamento.',
        })
    } catch (error: any) {
        request.log.error('clinic-devices', { error: error instanceof Error ? error.message : String(error) })
        console.error('[Clinic Devices] Erro interno no cadastro:', error)
        return NextResponse.json({ error: 'Erro interno no servidor' }, { status: 500 })
    }
})
