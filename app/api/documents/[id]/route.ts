import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { requireRole } from '@/lib/middlewares/auth'

export const dynamic = 'force-dynamic'

/**
 * SECURITY HELPER: Verifica se um DOCTOR não-coordenador tem acesso
 * ao paciente dono do documento (via appointments).
 * Retorna true se permitido, false se bloqueado.
 */
export async function isDoctorAllowedForDocument(
    supabase: any,
    userId: string,
    patientId: string
): Promise<boolean> {
    // Verificar se é coordenador
    const { data: userFull } = await supabase
        .from('users')
        .select('is_coordinator')
        .eq('id', userId)
        .single()

    if ((userFull as any)?.is_coordinator) {
        return true // Coordenador tem acesso total na clínica
    }

    // Não-coordenador: verificar se tem appointment com este paciente
    const { data: doctor } = await supabase
        .from('doctors')
        .select('id')
        .eq('user_id', userId)
        .single()

    if (!doctor) return false

    const { data: appointment } = await supabase
        .from('appointments')
        .select('id')
        .eq('doctor_id', doctor.id)
        .eq('patient_id', patientId)
        .limit(1)
        .single()

    return !!appointment
}

// DELETE /api/documents/:id
export const DELETE = withAxiom(async (request: AxiomRequest, props: { params: Promise<{ id: string }> }) => {
    try {
        const authResult = await requireRole(['DOCTOR', 'RECEPTIONIST', 'CLINIC_ADMIN', 'SUPER_ADMIN'])
        if (!authResult.authorized) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }
        
        const user = authResult.user!
        const role = user.role
        const supabase = await createClient()
        const adminDb = createServiceRoleClient() as any

        const { id: documentId } = await props.params

        // Get document info first (include patient_id for security check)
        const { data: document } = await adminDb
            .from('patient_documents')
            .select(`
                id,
                file_url,
                uploaded_by,
                patient_id,
                category,
                patient:patients!patient_documents_patient_id_fkey(id, clinic_id)
            `)
            .eq('id', documentId)
            .single()

        if (!document) {
            return NextResponse.json({ error: 'Document not found' }, { status: 404 })
        }

        const patientClinicId = (document.patient as any)?.clinic_id

        // SECURITY: Isolamento multi-tenant estrito (fail-closed)
        if (role !== 'SUPER_ADMIN' && (!user.clinic_id || !patientClinicId || patientClinicId !== user.clinic_id)) {
            return NextResponse.json({ error: 'Acesso negado: documento pertence a outra clínica' }, { status: 403 })
        }

        // SECURITY: Se o documento for do tipo 'personal', apenas administradores podem ter acesso (deletar)
        if (document.category === 'personal' && role !== 'CLINIC_ADMIN' && role !== 'SUPER_ADMIN') {
            return NextResponse.json({ error: 'Acesso negado - apenas administradores podem gerenciar documentos pessoais' }, { status: 403 })
        }

        // Permissões:
        // - CLINIC_ADMIN e SUPER_ADMIN podem excluir qualquer documento da clínica.
        // - RECEPTIONIST pode excluir documentos de prontuário dos pacientes da sua clínica (para fins operacionais).
        // - DOCTOR pode excluir se for o autor do upload ou se for coordenador/médico vinculado ao paciente.
        if (role === 'DOCTOR') {
            if (document.uploaded_by !== user.id) {
                const allowed = await isDoctorAllowedForDocument(supabase, user.id, document.patient_id)
                if (!allowed) {
                    return NextResponse.json({ error: 'Acesso negado - documento não pertence aos seus pacientes' }, { status: 403 })
                }
            }
        }

        // Delete from storage (R2 ou Supabase Storage — validando ausência de traversal e pertencimento de prefixo)
        if (document.file_url && !document.file_url.includes('..') && !document.file_url.includes('\\')) {
            try {
                const normalizedKey = document.file_url.replace(/^r2:\/\//, '').replace(/^supabase:\/\//, '').replace(/^\/+/, '')
                const belongsToPatientOrClinic =
                    !patientClinicId ||
                    normalizedKey.startsWith(`${patientClinicId}/`) ||
                    normalizedKey.startsWith(`${document.patient_id}/`) ||
                    normalizedKey.includes(`patient-documents/${patientClinicId}/`)

                if (belongsToPatientOrClinic) {
                    if (document.file_url.startsWith('r2://')) {
                        const { R2StorageAdapter } = await import('@/lib/services/storage/adapters/r2-adapter')
                        const r2Adapter = new R2StorageAdapter()
                        await r2Adapter.delete({ key: document.file_url })
                    } else {
                        let cleanPath = document.file_url.replace(/^supabase:\/\//, '')
                        if (cleanPath.includes('patient-documents/')) {
                            cleanPath = cleanPath.split('patient-documents/')[1].split('?')[0]
                        }
                        if (cleanPath && !cleanPath.includes('..')) {
                            await adminDb.storage.from('patient-documents').remove([cleanPath])
                        }
                    }
                }
            } catch (storageDelErr) {
        request.log.error('documents/[id]', { error: storageDelErr instanceof Error ? storageDelErr.message : String(storageDelErr) })
                console.warn('[STORAGE_DELETE_WARN] Falha ao remover arquivo fisico do storage (ou já inexistente):', storageDelErr)
            }
        }

        // Delete from database via adminDb para garantir exclusão definitiva após todas as checagens
        const { error } = await adminDb
            .from('patient_documents')
            .delete()
            .eq('id', documentId)

        if (error) {
            console.error('Error deleting document:', error)
            return NextResponse.json({ error: error.message }, { status: 500 })
        }

        return NextResponse.json({ success: true })
    } catch (error) {
        request.log.error('documents/[id]', { error: error instanceof Error ? error.message : String(error) })
        console.error('Error in delete document API:', error)
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
    }
})

// PATCH /api/documents/:id - Edit document
export const PATCH = withAxiom(async (request: AxiomRequest, props: { params: Promise<{ id: string }> }) => {
    try {
        const authResult = await requireRole(['DOCTOR', 'RECEPTIONIST', 'CLINIC_ADMIN', 'SUPER_ADMIN'])
        if (!authResult.authorized) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const user = authResult.user!
        const role = user.role
        const supabase = await createClient()
        const { id: documentId } = await props.params

        // SECURITY: Buscar o documento primeiro para verificar acesso
        const { data: existingDoc } = await supabase
            .from('patient_documents')
            .select('patient_id, category')
            .eq('id', documentId)
            .single() as { data: { patient_id: string; category: string } | null }

        if (!existingDoc) {
            return NextResponse.json({ error: 'Document not found' }, { status: 404 })
        }

        // SECURITY: DOCTOR não-coordenador só pode editar documentos dos seus pacientes
        if (role === 'DOCTOR') {
            const allowed = await isDoctorAllowedForDocument(supabase, user!.id, existingDoc.patient_id)
            if (!allowed) {
                return NextResponse.json({ error: 'Acesso negado - documento não pertence aos seus pacientes' }, { status: 403 })
            }
        }

        const body = await request.json()

        // SECURITY: Se o documento for 'personal' ou se o usuário estiver tentando mudar para 'personal'
        const isTryingToSetPersonal = body.category === 'personal' || body.document_type === 'personal'
        if ((existingDoc.category === 'personal' || isTryingToSetPersonal) && role !== 'CLINIC_ADMIN' && role !== 'SUPER_ADMIN') {
            return NextResponse.json({ error: 'Acesso negado - apenas administradores podem gerenciar documentos pessoais' }, { status: 403 })
        }

        const { name, category, document_type, description, tags, notes, doc_group } = body

        const updates: any = {}
        if (name !== undefined) updates.file_name = name
        if (category !== undefined) updates.category = category
        if (document_type !== undefined) {
            updates.category = document_type  // category é o campo real no banco
        }
        if (description !== undefined) updates.description = description
        if (tags !== undefined) updates.tags = tags
        if (notes !== undefined) updates.description = notes  // notes mapeia para description
        if (doc_group !== undefined) updates.doc_group = doc_group

        const { data, error } = await supabase
            .from('patient_documents')
            .update(updates as any)
            .eq('id', documentId)
            .select()
            .single()

        if (error) {
            console.error('Error updating document:', error)
            return NextResponse.json({ error: error.message }, { status: 500 })
        }

        return NextResponse.json({ success: true, document: data })
    } catch (error) {
        request.log.error('documents/[id]', { error: error instanceof Error ? error.message : String(error) })
        console.error('Error in update document API:', error)
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
    }
})
