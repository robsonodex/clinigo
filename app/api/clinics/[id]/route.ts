import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
/**
 * GET /api/clinics/[clinicId] - Get clinic by ID
 * PATCH /api/clinics/[clinicId] - Update clinic
 * DELETE /api/clinics/[clinicId] - Soft delete clinic
 */
import { type NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'

interface RouteParams {
    params: Promise<{ id: string }>
}

export const GET = withAxiom(async (request: AxiomRequest, { params }: RouteParams) => {
    try {
        console.log('[GET /api/clinics/[clinicId]] HIT - Start of handler')

        const resolvedParams = await params
        const clinicId = resolvedParams.id

        // Autenticação real via Supabase Auth + perfil em public.users
        const sessionClient = await createClient()
        const { data: { user: authUser }, error: authError } = await sessionClient.auth.getUser()

        if (authError || !authUser) {
            return NextResponse.json(
                { success: false, error: { message: 'Não autorizado', code: 'UNAUTHORIZED' } },
                { status: 401 }
            )
        }

        const adminDb = createServiceRoleClient()
        const { data: callerProfile } = await adminDb
            .from('users')
            .select('id, role, clinic_id')
            .eq('id', authUser.id)
            .single()

        const userId = authUser.id
        const userRole = (callerProfile as any)?.role
        const callerClinicId = (callerProfile as any)?.clinic_id

        if (!userRole || (userRole !== 'SUPER_ADMIN' && (!['CLINIC_ADMIN', 'RECEPTIONIST'].includes(userRole) || callerClinicId !== clinicId))) {
            return NextResponse.json(
                { success: false, error: { message: 'Acesso negado', code: 'FORBIDDEN' } },
                { status: 403 }
            )
        }

        const supabase = (userRole === 'SUPER_ADMIN' || userRole === 'CLINIC_ADMIN')
            ? adminDb
            : sessionClient

        console.log('[GET /api/clinics/[clinicId]] Attempting to fetch clinic...', {
            clientType: (userRole === 'SUPER_ADMIN' || userRole === 'CLINIC_ADMIN') ? 'SERVICE_ROLE' : 'USER',
            clinicId
        })

        // Get clinic
        const { data: clinic, error } = await supabase
            .from('clinics')
            .select('*')
            .eq('id', clinicId)
            .single()

        console.log('[GET /api/clinics/[clinicId]] Result:', {
            found: !!clinic,
            error: error?.message,
            errorCode: error?.code,
            errorDetails: error?.details,
            clinicName: (clinic as any)?.name,
            clinicId: (clinic as any)?.id
        })

        if (error || !clinic) {
            console.error('[GET /api/clinics/[clinicId]] Clinic not found or error:', {
                error,
                clinicId,
                userRole,
                userId
            })
            return NextResponse.json(
                {
                    success: false,
                    error: {
                        message: 'Clínica não encontrada',
                        code: 'NOT_FOUND',
                        // EXPOSE DEBUG INFO FOR SUPER ADMINS IN PROD
                        ...(userRole === 'SUPER_ADMIN' ? {
                            debug: {
                                dbError: error,
                                dbErrorCode: error?.code,
                                dbErrorDetails: error?.details,
                                dbErrorMessage: error?.message,
                                resolvedParams,
                                clinicId,
                                requestHeaders: {
                                    'x-user-id': userId,
                                    'x-user-role': userRole
                                }
                            }
                        } : {})
                    }
                },
                { status: 404 }
            )
        }

        // Check authorization for non-super-admins
        if (userRole !== 'SUPER_ADMIN') {
            // Get user's clinic and role
            const { data: userProfile } = await supabase
                .from('users')
                .select('clinic_id, role')
                .eq('id', userId)
                .single()

            // CLINIC_ADMIN and RECEPTIONIST can only see their own clinic
            const userClinicId = (userProfile as any)?.clinic_id
            if (userClinicId !== clinicId) {
                console.log('[GET /api/clinics/[clinicId]] Access denied:', { userClinicId, clinicId, userRole })
                return NextResponse.json(
                    { success: false, error: { message: 'Acesso negado', code: 'FORBIDDEN' } },
                    { status: 403 }
                )
            }

            // Only CLINIC_ADMIN and RECEPTIONIST can view clinic settings
            if (!['CLINIC_ADMIN', 'RECEPTIONIST'].includes((userProfile as any)?.role)) {
                return NextResponse.json(
                    { success: false, error: { message: 'Acesso restrito ao perfil administrativo e recepção', code: 'FORBIDDEN' } },
                    { status: 403 }
                )
            }

            // Hide sensitive integration keys and credentials for non-super-admins
            delete (clinic as any).mercadopago_access_token
            delete (clinic as any).mercadopago_webhook_secret
            delete (clinic as any).inter_client_secret
            delete (clinic as any).inter_key_content
            delete (clinic as any).inter_cert_content
        }

        return NextResponse.json({ success: true, data: clinic })
    } catch (error) {
        request.log.error('clinics/[id]', { error: error instanceof Error ? error.message : String(error) })
        console.error('[GET /api/clinics/[clinicId]] Error:', error)
        return NextResponse.json(
            { success: false, error: { message: 'Erro interno', code: 'INTERNAL_ERROR' } },
            { status: 500 }
        )
    }
})

export const PATCH = withAxiom(async (request: AxiomRequest, { params }: RouteParams) => {
    try {
        const { id: clinicId } = await params
        const sessionClient = await createClient()
        const { data: { user: authUser }, error: authError } = await sessionClient.auth.getUser()

        if (authError || !authUser) {
            return NextResponse.json(
                { success: false, error: { message: 'Não autorizado', code: 'UNAUTHORIZED' } },
                { status: 401 }
            )
        }

        const adminDb = createServiceRoleClient()
        const { data: callerProfile } = await adminDb
            .from('users')
            .select('id, role, clinic_id')
            .eq('id', authUser.id)
            .single()

        const userId = authUser.id
        const userRole = (callerProfile as any)?.role

        if (!['SUPER_ADMIN', 'CLINIC_ADMIN', 'RECEPTIONIST'].includes(userRole || '')) {
            return NextResponse.json(
                { success: false, error: { message: 'Acesso negado para este perfil', code: 'FORBIDDEN' } },
                { status: 403 }
            )
        }

        const body = await request.json()

        if (userRole !== 'SUPER_ADMIN') {
            if ((callerProfile as any)?.clinic_id !== clinicId) {
                return NextResponse.json(
                    { success: false, error: { message: 'Acesso negado: clínica não pertence ao usuário', code: 'FORBIDDEN' } },
                    { status: 403 }
                )
            }

            if (userRole === 'RECEPTIONIST') {
                // Strict allowlist of basic clinic fields that a RECEPTIONIST is authorized to edit
                const ALLOWED_RECEPTIONIST_FIELDS = [
                    'name',
                    'slug',
                    'email',
                    'phone',
                    'address',
                    'primary_color',
                    'cnpj',
                    'whatsapp_number',
                    'professional_label',
                    'council_label',
                ]

                const receivedKeys = Object.keys(body).filter(k => k !== 'updated_at')
                const unauthorizedKeys = receivedKeys.filter(k => !ALLOWED_RECEPTIONIST_FIELDS.includes(k))

                if (unauthorizedKeys.length > 0) {
                    return NextResponse.json(
                        {
                            success: false,
                            error: {
                                message: `Recepcionistas não têm permissão para alterar os seguintes campos: ${unauthorizedKeys.join(', ')}`,
                                code: 'FORBIDDEN'
                            }
                        },
                        { status: 403 }
                    )
                }
            } else if (userRole === 'CLINIC_ADMIN') {
                // CLINIC_ADMIN cannot change administrative/plan/billing fields
                delete body.plan_type
                delete body.plan_limits
                delete body.is_active
                delete body.addons
                delete body.custom_price
                delete body.approval_status
            }
        }

        // Execute update with service role client following strict validation above
        const supabase = createServiceRoleClient()
        const { data: clinic, error } = await (supabase
            .from('clinics') as any)
            .update({ ...body, updated_at: new Date().toISOString() })
            .eq('id', clinicId)
            .select()
            .single()

        if (error) {
            if (error.code === 'PGRST116') {
                return NextResponse.json(
                    { success: false, error: { message: 'Clínica não encontrada', code: 'NOT_FOUND' } },
                    { status: 404 }
                )
            }
            throw error
        }

        // Registrar auditoria se alterou configurações críticas de faturamento/hash/repasse
        if (body.tiss_hash_algorithm || body.repasse_regime || body.glosa_policy) {
            await (supabase.from('audit_logs') as any).insert({
                user_id: userId,
                action: 'CLINIC_BILLING_SETTINGS_UPDATED',
                entity_type: 'clinics',
                entity_id: clinicId,
                metadata: {
                    tiss_hash_algorithm: body.tiss_hash_algorithm,
                    repasse_regime: body.repasse_regime,
                    glosa_policy: body.glosa_policy,
                    updated_by: userId,
                    updated_at: new Date().toISOString(),
                }
            });
        }

        return NextResponse.json({ success: true, data: clinic })
    } catch (error) {
        request.log.error('clinics/[id]', { error: error instanceof Error ? error.message : String(error) })
        console.error('[PATCH /api/clinics/[clinicId]] Error:', error)
        return NextResponse.json(
            { success: false, error: { message: 'Erro interno', code: 'INTERNAL_ERROR' } },
            { status: 500 }
        )
    }
})

export const DELETE = withAxiom(async (request: AxiomRequest, { params }: RouteParams) => {
    try {
        const { id: clinicId } = await params
        const sessionClient = await createClient()
        const { data: { user: authUser }, error: authError } = await sessionClient.auth.getUser()

        if (authError || !authUser) {
            return NextResponse.json(
                { success: false, error: { message: 'Não autorizado', code: 'UNAUTHORIZED' } },
                { status: 401 }
            )
        }

        const supabase = createServiceRoleClient()
        const { data: callerProfile } = await supabase
            .from('users')
            .select('role')
            .eq('id', authUser.id)
            .single()

        const { searchParams } = new URL(request.url)
        const hardDelete = searchParams.get('hard') === 'true'

        if ((callerProfile as any)?.role !== 'SUPER_ADMIN') {
            return NextResponse.json(
                { success: false, error: { message: 'Apenas super administradores podem excluir clínicas', code: 'FORBIDDEN' } },
                { status: 403 }
            )
        }

        // Get clinic info first
        const { data: clinic } = await supabase
            .from('clinics')
            .select('id, name, slug, email')
            .eq('id', clinicId)
            .single()

        if (!clinic) {
            return NextResponse.json(
                { success: false, error: { message: 'Clínica não encontrada', code: 'NOT_FOUND' } },
                { status: 404 }
            )
        }

        if (hardDelete) {
            // Hard delete - cascade delete all related data first
            console.log('[DELETE /api/clinics] Hard deleting clinic:', clinicId)

            // Delete in order to respect foreign keys
            await supabase.from('medical_records').delete().eq('clinic_id', clinicId)
            await supabase.from('payments').delete().eq('clinic_id', clinicId)
            await supabase.from('appointments').delete().eq('clinic_id', clinicId)
            await supabase.from('doctors').delete().eq('clinic_id', clinicId)
            await supabase.from('patients').delete().eq('clinic_id', clinicId)
            await supabase.from('users').delete().eq('clinic_id', clinicId)

            // Finally delete the clinic
            const { error } = await (supabase as any)
                .from('clinics')
                .delete()
                .eq('id', clinicId)

            if (error) {
                console.error('[DELETE /api/clinics] Error:', error)
                throw error
            }

            return NextResponse.json({
                success: true,
                message: 'Clínica excluída permanentemente'
            })
        } else {
            // Soft delete (deactivate)
            const { error } = await (supabase as any)
                .from('clinics')
                .update({ is_active: false, updated_at: new Date().toISOString() })
                .eq('id', clinicId)

            if (error) throw error

            return NextResponse.json({ success: true, message: 'Clínica desativada' }, { status: 200 })
        }
    } catch (error) {
        request.log.error('clinics/[id]', { error: error instanceof Error ? error.message : String(error) })
        console.error('[DELETE /api/clinics/[clinicId]] Error:', error)
        return NextResponse.json(
            { success: false, error: { message: 'Erro interno', code: 'INTERNAL_ERROR' } },
            { status: 500 }
        )
    }
})
