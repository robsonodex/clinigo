import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

// Interface para audit logs (tabela pode não existir)
interface AuditLogRow {
    id: string
    user_id: string | null
    user_name: string | null
    user_email: string | null
    action: string
    entity_type: string | null
    entity_id: string | null
    clinic_id: string | null
    ip_address: string | null
    user_agent: string | null
    severity: string
    created_at: string
}

export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient() as any
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const { data: profile } = await supabase
            .from('users')
            .select('role, clinic_id')
            .eq('id', user.id)
            .single()

        if (!profile || (profile.role !== 'SUPER_ADMIN' && profile.role !== 'CLINIC_ADMIN')) {
            return NextResponse.json({ error: 'Acesso negado. Apenas administradores podem consultar logs de auditoria.' }, { status: 403 })
        }

        if (profile.role !== 'SUPER_ADMIN' && !profile.clinic_id) {
            return NextResponse.json({ error: 'Clínica não identificada' }, { status: 403 })
        }

        const { searchParams } = new URL(request.url)
        const action = searchParams.get('action') || 'all'
        const limit = parseInt(searchParams.get('limit') || '50')
        const offset = parseInt(searchParams.get('offset') || '0')
        const userId = searchParams.get('user_id')
        const dateFrom = searchParams.get('date_from')
        const dateTo = searchParams.get('date_to')
        const severity = searchParams.get('severity')
        const entityType = searchParams.get('entity_type')

        try {
            // Build query - using type assertion since table may not exist
            let query = supabase
                .from('audit_logs')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(limit)

            // Non-super admins can only see their clinic's logs (fail-closed)
            if (profile.role !== 'SUPER_ADMIN') {
                query = query.eq('clinic_id', profile.clinic_id)
            } else {
                const impClinicId = request.headers.get('x-clinic-id')
                if (impClinicId) {
                    query = query.eq('clinic_id', impClinicId)
                }
            }

            // Filter by action if specified
            if (action !== 'all') {
                query = query.ilike('action', `%${action}%`)
            }

            // Filter by user_id
            if (userId) {
                query = query.eq('user_id', userId)
            }

            // Filter by date range
            if (dateFrom) {
                query = query.gte('created_at', dateFrom)
            }
            if (dateTo) {
                query = query.lte('created_at', dateTo + 'T23:59:59.999Z')
            }

            // Filter by severity
            if (severity) {
                query = query.eq('severity', severity)
            }

            // Filter by entity_type
            if (entityType) {
                query = query.eq('entity_type', entityType)
            }

            // Apply pagination
            query = query.range(offset, offset + limit - 1)

            const { data: logs, error } = await query as { data: AuditLogRow[] | null, error: unknown }

            if (error) {
                return NextResponse.json({ data: [] })
            }

            // Transform for frontend
            const formattedLogs = (logs || []).map(log => ({
                id: log.id,
                user_name: log.user_name || 'Sistema',
                user_email: log.user_email || '',
                action: log.action,
                entity_type: log.entity_type || 'SYSTEM',
                entity_id: log.entity_id,
                ip_address: log.ip_address || '0.0.0.0',
                user_agent: log.user_agent || '',
                created_at: log.created_at,
                severity: log.severity || 'low',
            }))

            return NextResponse.json({ data: formattedLogs })
        } catch (_catchErr) {
        request.log.error('audit-logs', { error: _catchErr instanceof Error ? _catchErr.message : String(_catchErr) })
            return NextResponse.json({ data: [] })
        }
    } catch (error) {
        request.log.error('audit-logs', { error: error instanceof Error ? error.message : String(error) })
        console.error('Audit logs API error:', error)
        return NextResponse.json({ data: [] })
    }
})

export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient() as any
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const { data: profile } = await supabase
            .from('users')
            .select('role, clinic_id, full_name, email')
            .eq('id', user.id)
            .single()

        if (!profile) {
            return NextResponse.json({ error: 'Perfil não encontrado' }, { status: 403 })
        }

        const body = await request.json()

        const {
            action,
            entity_type,
            entity_id,
            severity = 'info'
        } = body

        if (!action || typeof action !== 'string') {
            return NextResponse.json({ error: 'action é obrigatório' }, { status: 400 })
        }

        const validSeverities = new Set(['debug', 'info', 'warning', 'error', 'critical'])
        const rawSeverity = typeof severity === 'string' ? severity.toLowerCase() : 'info'
        const safeSeverity = validSeverities.has(rawSeverity) ? rawSeverity : 'info'
        const clientIp = (request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || '').split(',')[0].trim() || null
        const userAgent = request.headers.get('user-agent') || null

        const resolvedClinicId = profile.role === 'SUPER_ADMIN'
            ? (request.headers.get('x-clinic-id') || profile.clinic_id || null)
            : profile.clinic_id

        try {
            const { error } = await supabase
                .from('audit_logs')
                .insert({
                    user_id: user.id,
                    user_name: profile.full_name || user.email || 'Usuário',
                    user_email: profile.email || user.email || null,
                    action: action.slice(0, 200),
                    entity_type: typeof entity_type === 'string' ? entity_type.slice(0, 100) : null,
                    entity_id: typeof entity_id === 'string' ? entity_id.slice(0, 100) : null,
                    clinic_id: resolvedClinicId,
                    ip_address: clientIp,
                    user_agent: userAgent,
                    severity: safeSeverity,
                } as Record<string, unknown>)

            if (error) {
                console.error('Audit log insert error:', error)
                return NextResponse.json({ error: 'Failed to create log' }, { status: 500 })
            }

            return NextResponse.json({ success: true })
        } catch (_catchErr) {
        request.log.error('audit-logs', { error: _catchErr instanceof Error ? _catchErr.message : String(_catchErr) })
            return NextResponse.json({ error: 'Table not available' }, { status: 500 })
        }
    } catch (error) {
        request.log.error('audit-logs', { error: error instanceof Error ? error.message : String(error) })
        console.error('Audit log create error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})
