import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextResponse } from 'next/server'
import { processClinicLogoUpload } from '@/lib/services/clinic-logo-upload'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST /api/clinics/logo
 * Endpoint REST dedicado para upload de logotipo da clínica (até 5 MB).
 * Substitui a Server Action no cliente para eliminar falhas de hash entre deploys ("Failed to find Server Action").
 */
export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        let formData: FormData
        try {
            formData = await request.formData()
        } catch {
            return NextResponse.json(
                {
                    success: false,
                    error: 'Formato de envio inválido. Selecione novamente a imagem do logotipo.',
                },
                { status: 400 }
            )
        }

        const result = await processClinicLogoUpload(formData)

        return NextResponse.json(
            {
                success: result.success,
                url: result.url,
                error: result.error,
            },
            { status: result.status }
        )
    } catch (error) {
        request.log.error('clinics/logo', {
            error: error instanceof Error ? error.message : String(error),
        })
        console.error('[POST /api/clinics/logo] Unexpected error:', error)
        return NextResponse.json(
            {
                success: false,
                error: 'Não foi possível processar o envio do logotipo. Tente novamente.',
            },
            { status: 500 }
        )
    }
})
