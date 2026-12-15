import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { isDoctorAllowedForDocument } from '../route'

export const dynamic = 'force-dynamic'

interface RouteParams {
    params: Promise<{ id: string }>
}

/**
 * GET /api/documents/[id]/download
 * Rota segura para visualização/download de documentos de pacientes.
 * Suporta Cloudflare R2 e Supabase Storage, redirecionando o navegador
 * para uma URL assinada (presigned URL) válida e temporária.
 */
export const GET = withAxiom(async (request: AxiomRequest, { params }: RouteParams) => {
    try {
        const { id: documentId } = await params
        const supabase = await createClient()

        // 1. Validar autenticacao
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) {
            return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
        }

        // 2. Obter perfil e clinica do usuario
        const { data: currentUser } = await supabase
            .from('users')
            .select('id, role, clinic_id')
            .eq('id', user.id)
            .single()

        if (!currentUser) {
            return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 401 })
        }

        // 3. Buscar documento e clinica do paciente
        const adminDb = createServiceRoleClient() as any
        const { data: document, error: docError } = await adminDb
            .from('patient_documents')
            .select(`
                id,
                file_name,
                file_url,
                file_type,
                category,
                patient_id,
                uploaded_by,
                patient:patients!patient_documents_patient_id_fkey(id, clinic_id, full_name)
            `)
            .eq('id', documentId)
            .single()

        if (docError || !document) {
            return NextResponse.json({ error: 'Documento não encontrado' }, { status: 404 })
        }

        const patientClinicId = (document.patient as any)?.clinic_id

        // 4. Validacao estrita de isolamento multi-tenant e RBAC (fail-closed)
        if (!['SUPER_ADMIN', 'CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST'].includes(currentUser.role)) {
            return NextResponse.json({ error: 'Acesso negado: perfil sem permissão para documentos clínicos' }, { status: 403 })
        }

        if (currentUser.role !== 'SUPER_ADMIN') {
            if (!currentUser.clinic_id || !patientClinicId || patientClinicId !== currentUser.clinic_id) {
                return NextResponse.json(
                    { error: 'Acesso negado: documento pertence a outra clínica' },
                    { status: 403 }
                )
            }

            // Restricao para documentos pessoais/administrativos sensiveis
            if (document.category === 'personal' && currentUser.role !== 'CLINIC_ADMIN') {
                return NextResponse.json(
                    { error: 'Acesso negado: apenas administradores podem visualizar documentos pessoais' },
                    { status: 403 }
                )
            }

            // Restricao para medicos/terapeutas
            if (currentUser.role === 'DOCTOR') {
                const allowed = await isDoctorAllowedForDocument(supabase, currentUser.id, document.patient_id)
                if (!allowed) {
                    return NextResponse.json(
                        { error: 'Acesso negado: paciente não vinculado aos seus atendimentos' },
                        { status: 403 }
                    )
                }
            }
        }

        // 5. Resolver caminho e obter Signed URL
        let storageFilePath = document.file_url || ''
        if (storageFilePath.includes('..') || storageFilePath.includes('\\')) {
            return NextResponse.json({ error: 'Caminho de arquivo inválido' }, { status: 400 })
        }
        const expiresInSeconds = 600
        let signedUrl = ''

        // Normalizar caso venha como URL estática http legada (apenas host Supabase confiável — evita open redirect)
        if (storageFilePath.startsWith('http://') || storageFilePath.startsWith('https://')) {
            const supabaseHost = (process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://db.clinigo.app').replace(/^https?:\/\//, '').split('/')[0]
            try {
                const parsed = new URL(storageFilePath)
                if (parsed.hostname !== supabaseHost) {
                    return NextResponse.json({ error: 'Origem de redirecionamento não autorizada' }, { status: 403 })
                }
            } catch {
                return NextResponse.json({ error: 'URL de documento inválida' }, { status: 400 })
            }
            return NextResponse.redirect(storageFilePath, { status: 302 })
        }

        const isExplicitR2 = storageFilePath.startsWith('r2://')

        // 1. Se estiver explicitamente prefixado com r2://, priorizar Cloudflare R2
        if (isExplicitR2) {
            try {
                const { R2StorageAdapter } = await import('@/lib/services/storage/adapters/r2-adapter')
                const r2Adapter = new R2StorageAdapter()
                signedUrl = await r2Adapter.getSignedReadUrl({ key: storageFilePath, expiresInSeconds })
            } catch (r2Err: any) {
        request.log.error('documents/[id]/download', { error: r2Err instanceof Error ? r2Err.message : String(r2Err) })
                console.warn('[R2_DOWNLOAD_FALLBACK_ATTEMPT]', r2Err?.message || r2Err)
            }
        }

        // 2. Se NÃO é explicitamente R2 (upload padrão no Supabase Storage) ou se falhou no R2: tenta no Supabase Storage
        if (!signedUrl) {
            let cleanPath = storageFilePath.replace(/^r2:\/\//, '').replace(/^supabase:\/\//, '')
            if (cleanPath.includes('patient-documents/')) {
                cleanPath = cleanPath.split('patient-documents/')[1].split('?')[0]
            }

            const { data: signedData, error: signError } = await adminDb
                .storage
                .from('patient-documents')
                .createSignedUrl(cleanPath, expiresInSeconds)

            if (!signError && signedData?.signedUrl) {
                signedUrl = signedData.signedUrl
            }
        }

        // 3. Fallback adicional: se não era explicitamente r2:// e falhou no Supabase Storage, verifica se existe no R2 antes de assinar
        if (!signedUrl && !isExplicitR2) {
            try {
                const { R2StorageAdapter } = await import('@/lib/services/storage/adapters/r2-adapter')
                const r2Adapter = new R2StorageAdapter()
                const existsInR2 = await r2Adapter.exists({ key: storageFilePath })
                if (existsInR2) {
                    signedUrl = await r2Adapter.getSignedReadUrl({ key: storageFilePath, expiresInSeconds })
                }
            } catch (err: any) {
        request.log.error('documents/[id]/download', { error: err instanceof Error ? err.message : String(err) })
                console.warn('[R2_FALLBACK_CHECK_FAILED]', err?.message || err)
            }
        }

        if (!signedUrl) {
            return NextResponse.json(
                { error: 'Arquivo do documento não encontrado no armazenamento seguro.' },
                { status: 404 }
            )
        }

        return NextResponse.redirect(signedUrl, { status: 302 })

    } catch (error: any) {
        request.log.error('documents/[id]/download', { error: error instanceof Error ? error.message : String(error) })
        console.error('[GET_DOWNLOAD_DOCUMENT]', error)
        return NextResponse.json(
            { error: error?.message || 'Erro interno ao acessar arquivo do documento' },
            { status: 500 }
        )
    }
})
