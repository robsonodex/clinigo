import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
/**
 * DELETE /api/super-admin/clinics/delete?id=xxx
 * Alternative route for deleting clinics (workaround for [id] routing issues)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import {
    recordClinicIdentifiersInGuard,
    snapshotClinicIdentifiers,
} from '@/lib/auth/registration-guard'

export const DELETE = withAxiom(async (request: AxiomRequest) => {
    console.log('[DELETE /api/super-admin/clinics/delete] HIT')

    try {
        const { searchParams } = new URL(request.url)
        const clinicId = searchParams.get('id')

        console.log('[DELETE /api/super-admin/clinics/delete] clinicId:', clinicId)

        if (!clinicId) {
            return NextResponse.json(
                { error: 'clinic ID is required' },
                { status: 400 }
            )
        }

        // Check SUPER_ADMIN access
        const supabase = await createClient()
        const {
            data: { user },
        } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        const { data: userData } = await supabase
            .from('users')
            .select('role')
            .eq('id', user.id)
            .single()

        if (!userData || (userData as { role: string }).role !== 'SUPER_ADMIN') {
            return NextResponse.json(
                { error: 'Forbidden - Super Admin only' },
                { status: 403 }
            )
        }

        // Get clinic name for audit log
        const { data: clinic } = await supabase
            .from('clinics')
            .select('name')
            .eq('id', clinicId)
            .single()

        const clinicData = clinic as { name: string } | null
        if (!clinicData) {
            return NextResponse.json(
                { error: 'Clinic not found' },
                { status: 404 }
            )
        }

        // Use service role client to delete (bypasses RLS)  
        console.log('[DELETE CLINIC] Checking service role key...')
        if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
            console.error('[DELETE CLINIC] SUPABASE_SERVICE_ROLE_KEY is missing!')
            return NextResponse.json(
                { error: 'Server configuration error - missing service role key' },
                { status: 500 }
            )
        }

        const serviceSupabase = createServiceRoleClient()
        console.log('[DELETE CLINIC] Service role client created')

        // STEP 0: Preservar hashes SHA-256 dos identificadores ANTES da exclusão física
        try {
            const snap = await snapshotClinicIdentifiers(serviceSupabase, clinicId)
            await recordClinicIdentifiersInGuard(serviceSupabase, {
                clinicId,
                status: 'DELETED',
                reason: 'Clínica excluída pelo Super Admin',
                source: 'super_admin_delete_alt',
                updatedBy: user.id,
                emails: snap.emails,
                document: snap.document,
                phones: snap.phones,
            })
        } catch (guardErr) {
            console.error('[DELETE CLINIC] Erro ao gravar trava anti-recadastro:', guardErr)
        }

        // STEP 1: Get all user IDs from this clinic
        const { data: clinicUsers, error: usersError } = await serviceSupabase
            .from('users')
            .select('id')
            .eq('clinic_id', clinicId)

        if (usersError) {
            console.error('Error fetching clinic users:', usersError)
        }

        // STEP 2: Delete users from auth.users (using Admin API)
        if (clinicUsers && clinicUsers.length > 0) {
            for (const clinicUser of clinicUsers) {
                try {
                    const { error: authDeleteError } = await serviceSupabase.auth.admin.deleteUser(
                        clinicUser.id
                    )

                    if (authDeleteError) {
                        console.error(`Failed to delete auth user ${clinicUser.id}:`, authDeleteError)
                    }
                } catch (err) {
        request.log.error('super-admin/clinics/delete', { error: err instanceof Error ? err.message : String(err) })
                    console.error(`Error deleting auth user ${clinicUser.id}:`, err)
                }
            }
        }

        // STEP 2.5: Pré-deletar registros filhos em ordem para evitar statement timeout (57014) no Postgres
        const childTables = [
            'task_projects',
            'scheduled_billings',
            'crm_pipelines',
            'campaigns',
            'prescriptions',
            'medical_records',
            'schedules',
            'appointments',
            'clinic_bulletins',
            'patients',
            'doctors',
            'audit_logs',
            'notifications',
            'users'
        ]

        // system_logs usa target_clinic_id (FK ON DELETE SET NULL): desvincula preservando a trilha do Super Admin
        try {
            await serviceSupabase.from('system_logs').update({ target_clinic_id: null }).eq('target_clinic_id', clinicId)
        } catch {
            // Não-bloqueante
        }

        for (const table of childTables) {
            try {
                await serviceSupabase.from(table).delete().eq('clinic_id', clinicId)
            } catch (err) {
        request.log.error('super-admin/clinics/delete', { error: err instanceof Error ? err.message : String(err) })
                // Silencioso caso a tabela não possua a coluna ou esteja vazia
            }
        }

        // STEP 3: Delete clinic (CASCADE will handle any remaining records)
        const { error: deleteError } = await serviceSupabase
            .from('clinics')
            .delete()
            .eq('id', clinicId)

        if (deleteError) {
            console.error('Error deleting clinic:', JSON.stringify(deleteError, null, 2))
            return NextResponse.json(
                {
                    error: 'Failed to delete clinic',
                    details: deleteError.message,
                    code: deleteError.code,
                    hint: deleteError.hint
                },
                { status: 500 }
            )
        }

        // Log deletion in audit_logs
        // NOTE: Do NOT include clinic_id here since the clinic was already deleted
        // The FK constraint would fail if we try to reference the deleted clinic
        await serviceSupabase.from('audit_logs').insert({
            user_id: user.id,
            action: 'CLINIC_DELETED',
            entity_type: 'clinics',
            entity_id: clinicId,
            severity: 'critical',
            // clinic_id is intentionally NOT set - clinic was deleted
            metadata: {
                clinic_name: clinicData.name,
                clinic_id: clinicId, // Store in metadata for reference
                deleted_at: new Date().toISOString(),
            },
            created_at: new Date().toISOString(),
        })

        return NextResponse.json({
            success: true,
            message: `Clínica "${clinicData.name}" deletada com sucesso`,
        })
    } catch (error) {
        request.log.error('super-admin/clinics/delete', { error: error instanceof Error ? error.message : String(error) })
        console.error('Error deleting clinic:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

export const OPTIONS = withAxiom(async (request: AxiomRequest) => {
    return new NextResponse(null, {
        status: 200,
        headers: {
            'Allow': 'DELETE, OPTIONS',
            'Access-Control-Allow-Methods': 'DELETE, OPTIONS',
        },
    })
})
