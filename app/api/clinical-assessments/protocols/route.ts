import { NextResponse } from 'next/server'
import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { z } from 'zod'
import {
    listAllProtocolsForClinic,
    requireClinicalAssessmentAuth,
} from '@/lib/assessments/server-auth'
import { parseCustomProtocolCsv } from '@/lib/assessments/scoring'

export const dynamic = 'force-dynamic'

const createProtocolSchema = z.object({
    name: z.string().trim().min(3, 'Informe um nome com ao menos 3 caracteres').max(120),
    specialty: z.string().trim().min(2).max(40).default('custom'),
    description: z.string().trim().max(500).optional().default(''),
    default_reassessment_days: z.number().int().min(15).max(730).optional().default(90),
    csv_text: z.string().optional(),
    levels: z.array(z.object({ level: z.number().int().min(1).max(10), label: z.string().min(1), ageRange: z.string().optional() })).optional(),
    domains: z.array(z.object({ id: z.string().min(1), label: z.string().min(1), shortLabel: z.string().min(1) })).optional(),
    items: z
        .array(
            z.object({
                code: z.string().min(1),
                level: z.number().int().min(1).max(10),
                domainId: z.string().min(1),
                title: z.string().min(2),
                criterion: z.string().optional(),
            })
        )
        .optional(),
})

function buildSlug(name: string): string {
    const base = name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48)
    return `${base || 'protocolo'}-${Date.now().toString(36).slice(-4)}`
}

export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const auth = await requireClinicalAssessmentAuth()
        if (!auth.ok) {
            return NextResponse.json({ error: auth.error }, { status: auth.status })
        }

        const protocols = await listAllProtocolsForClinic(auth.ctx.serviceClient, auth.ctx.clinicId)
        return NextResponse.json({ success: true, data: protocols })
    } catch (err) {
        request.log.error('clinical-assessments/protocols:GET', {
            error: err instanceof Error ? err.message : String(err),
        })
        return NextResponse.json({ error: 'Erro ao carregar protocolos de avaliação.' }, { status: 500 })
    }
})

export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const auth = await requireClinicalAssessmentAuth()
        if (!auth.ok) {
            return NextResponse.json({ error: auth.error }, { status: auth.status })
        }

        let body: unknown
        try {
            body = await request.json()
        } catch {
            return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 })
        }

        const parsed = createProtocolSchema.safeParse(body)
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message || 'Dados inválidos para o protocolo.' },
                { status: 400 }
            )
        }

        let levels = parsed.data.levels || []
        let domains = parsed.data.domains || []
        let items = parsed.data.items || []

        if (parsed.data.csv_text && parsed.data.csv_text.trim().length > 0) {
            const csvResult = parseCustomProtocolCsv(parsed.data.csv_text)
            if (csvResult.items.length === 0) {
                return NextResponse.json(
                    {
                        error: csvResult.errors[0] || 'Não foi possível importar itens do CSV informado.',
                        details: csvResult.errors.slice(0, 10),
                    },
                    { status: 400 }
                )
            }
            levels = csvResult.levels
            domains = csvResult.domains
            items = csvResult.items
        }

        if (items.length === 0 || domains.length === 0) {
            return NextResponse.json(
                { error: 'O protocolo precisa ter ao menos 1 domínio e 1 item de avaliação.' },
                { status: 400 }
            )
        }

        if (levels.length === 0) {
            levels = [{ level: 1, label: 'Nível 1' }]
        }

        const slug = buildSlug(parsed.data.name)

        const { data: created, error } = await auth.ctx.serviceClient
            .from('clinical_assessment_protocols')
            .insert({
                clinic_id: auth.ctx.clinicId,
                slug,
                name: parsed.data.name,
                specialty: parsed.data.specialty,
                description: parsed.data.description || null,
                default_reassessment_days: parsed.data.default_reassessment_days,
                levels,
                domains,
                items,
                is_active: true,
                created_by: auth.ctx.userId,
            })
            .select('*')
            .single()

        if (error) {
            throw error
        }

        return NextResponse.json(
            {
                success: true,
                data: {
                    key: `custom:${created.id}`,
                    id: created.id,
                    name: created.name,
                    shortName: created.name,
                    specialty: created.specialty,
                    description: created.description || 'Protocolo personalizado da clínica.',
                    isNative: false,
                    defaultReassessmentDays: created.default_reassessment_days,
                    levels: created.levels,
                    domains: created.domains,
                    items: created.items,
                },
            },
            { status: 201 }
        )
    } catch (err) {
        request.log.error('clinical-assessments/protocols:POST', {
            error: err instanceof Error ? err.message : String(err),
        })
        return NextResponse.json({ error: 'Erro ao salvar protocolo personalizado.' }, { status: 500 })
    }
})
