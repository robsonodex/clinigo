import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { issueQuickRoomTokens } from '@/lib/video/quick-room-token'

export const dynamic = 'force-dynamic'

const ALLOWED_ROLES = ['CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'SUPER_ADMIN']

/**
 * POST /api/video/quick-room
 * Emite sala instantânea assinada criptograficamente (HMAC-SHA256) com expiração.
 */
export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const {
            data: { user },
        } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
        }

        const { data: profile } = await supabase
            .from('users')
            .select('clinic_id, role, full_name')
            .eq('id', user.id)
            .single()

        if (!profile?.clinic_id || !ALLOWED_ROLES.includes(profile.role)) {
            return NextResponse.json({ error: 'Sem permissão para criar sala de teleconsulta' }, { status: 403 })
        }

        const { data: clinic } = await supabase
            .from('clinics')
            .select('name, slug')
            .eq('id', profile.clinic_id)
            .single()

        const body = await request.json().catch(() => ({}))
        const patientName = typeof body?.patientName === 'string' ? body.patientName : undefined

        const { roomId, patientToken, doctorToken, expiresAt } = issueQuickRoomTokens({
            clinicId: profile.clinic_id,
            clinicName: clinic?.name || 'Teleatendimento',
            clinicSlug: clinic?.slug || 'teleatendimento',
            patientName,
            doctorName: profile.full_name || 'Profissional de Saúde',
            ttlHours: 12,
        })

        const origin =
            request.headers.get('origin') ||
            process.env.NEXT_PUBLIC_APP_URL ||
            'https://www.clinigo.app'

        const patientUrl = `${origin}/video/${roomId}?role=patient&token=${encodeURIComponent(patientToken)}`
        const doctorUrl = `${origin}/video/${roomId}?role=doctor&token=${encodeURIComponent(doctorToken)}`

        return NextResponse.json({
            roomId,
            patientUrl,
            doctorUrl,
            expiresAt,
        })
    } catch (error) {
        request.log.error('video/quick-room', {
            error: error instanceof Error ? error.message : String(error),
        })
        return NextResponse.json({ error: 'Erro ao gerar sala instantânea' }, { status: 500 })
    }
})
