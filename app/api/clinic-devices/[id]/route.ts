import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
// app/api/clinic-devices/[id]/route.ts
// Modificação, revogação, regeneração de pareamento e contingência 24h de dispositivos

import { NextResponse } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import crypto from 'crypto'
import { generateActivationCode, hashActivationCode } from '@/lib/auth/staff-device-auth'

export const dynamic = 'force-dynamic'

/**
 * PATCH /api/clinic-devices/:id
 * Body: {
 *   room_label?: string,
 *   device_label?: string,
 *   status?: 'active' | 'revoked',
 *   action?: 'regenerate' | 'emergency_bypass' | 'clear_emergency_bypass'
 * }
 */
export const PATCH = withAxiom(async (request: AxiomRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
        const { id: deviceId } = await params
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

        // Garantir que o dispositivo pertence à clínica do usuário
        const { data: existingDevice, error: fetchError } = await (adminDb as any)
            .from('clinic_devices')
            .select('id, clinic_id, status, device_scope, room_label, assigned_user_id')
            .eq('id', deviceId)
            .eq('clinic_id', effectiveClinicId)
            .single()

        if (fetchError || !existingDevice) {
            return NextResponse.json({ error: 'Dispositivo não encontrado nesta clínica' }, { status: 404 })
        }

        const updates: Record<string, any> = {}
        const labelInput = body.device_label ?? body.room_label

        if (labelInput && typeof labelInput === 'string') {
            const trimmed = labelInput.trim()
            if (trimmed.length < 2) {
                return NextResponse.json({ error: 'Identificação inválida (mínimo 2 caracteres)' }, { status: 400 })
            }
            updates.room_label = trimmed
        }

        if (body.status && ['active', 'revoked'].includes(body.status)) {
            updates.status = body.status
            if (body.status === 'revoked') {
                updates.activation_code_hash = null
                updates.activation_expires_at = null
            }
        }

        let newDeviceToken: string | null = null
        let activationCode: string | null = null
        let activationUrl: string | null = null
        let activationExpiresAt: string | null = null

        if (body.action === 'regenerate') {
            if (existingDevice.device_scope === 'staff_device') {
                activationCode = generateActivationCode()
                activationExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()
                updates.activation_code_hash = hashActivationCode(activationCode)
                updates.activation_expires_at = activationExpiresAt
                updates.status = 'pending_activation'
                updates.device_token = crypto.randomBytes(24).toString('hex') // invalida cookie antigo imediatamente
                const origin = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl?.origin || 'https://clinigo.app'
                activationUrl = `${origin.replace(/\/$/, '')}/dashboard/perfil/autorizar-dispositivo/${activationCode}`
            } else {
                newDeviceToken = crypto.randomBytes(24).toString('hex')
                updates.device_token = newDeviceToken
                updates.status = 'active'
            }
        } else if (body.action === 'emergency_bypass') {
            if (existingDevice.device_scope !== 'staff_device') {
                return NextResponse.json(
                    { error: 'Liberação emergencial está disponível apenas para aparelhos da equipe.' },
                    { status: 400 }
                )
            }
            const hours = Number(body.hours) > 0 && Number(body.hours) <= 72 ? Number(body.hours) : 24
            updates.emergency_bypass_until = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()
        } else if (body.action === 'clear_emergency_bypass') {
            updates.emergency_bypass_until = null
        }

        if (Object.keys(updates).length === 0) {
            return NextResponse.json({ error: 'Nenhuma alteração informada' }, { status: 400 })
        }

        const { data: updatedDevice, error: updateError } = await (adminDb as any)
            .from('clinic_devices')
            .update(updates)
            .eq('id', deviceId)
            .eq('clinic_id', effectiveClinicId)
            .select('id, room_label, status, device_scope, assigned_user_id, device_platform, emergency_bypass_until, last_seen_at, created_at')
            .single()

        if (updateError) {
            console.error('[Clinic Devices PATCH] Erro ao atualizar:', updateError)
            return NextResponse.json({ error: 'Erro ao atualizar dispositivo' }, { status: 500 })
        }

        return NextResponse.json({
            success: true,
            device: {
                ...updatedDevice,
                device_label: updatedDevice.room_label,
                ...(newDeviceToken ? { device_token: newDeviceToken } : {}),
            },
            ...(activationCode ? { activation_code: activationCode, activation_url: activationUrl, activation_expires_at: activationExpiresAt } : {}),
            message: activationCode
                ? 'Novo link de autorização gerado (válido por 15 minutos). O pareamento anterior foi invalidado.'
                : newDeviceToken
                    ? 'Novo código gerado com sucesso. Atualize o tablet.'
                    : body.action === 'emergency_bypass'
                        ? 'Liberação emergencial ativada por 24 horas para este profissional.'
                        : body.action === 'clear_emergency_bypass'
                            ? 'Liberação emergencial encerrada.'
                            : 'Dispositivo atualizado com sucesso.',
        })
    } catch (error: any) {
        request.log.error('clinic-devices/[id]', { error: error instanceof Error ? error.message : String(error) })
        console.error('[Clinic Devices PATCH] Erro interno:', error)
        return NextResponse.json({ error: 'Erro interno no servidor' }, { status: 500 })
    }
})

/**
 * DELETE /api/clinic-devices/:id
 * Remove permanentemente o dispositivo da clínica
 */
export const DELETE = withAxiom(async (request: AxiomRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
        const { id: deviceId } = await params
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

        const { error } = await (adminDb as any)
            .from('clinic_devices')
            .delete()
            .eq('id', deviceId)
            .eq('clinic_id', effectiveClinicId)

        if (error) {
            console.error('[Clinic Devices DELETE] Erro:', error)
            return NextResponse.json({ error: 'Erro ao remover dispositivo' }, { status: 500 })
        }

        return NextResponse.json({ success: true, message: 'Dispositivo desvinculado com sucesso' })
    } catch (error: any) {
        request.log.error('clinic-devices/[id]', { error: error instanceof Error ? error.message : String(error) })
        console.error('[Clinic Devices DELETE] Erro interno:', error)
        return NextResponse.json({ error: 'Erro interno no servidor' }, { status: 500 })
    }
})
