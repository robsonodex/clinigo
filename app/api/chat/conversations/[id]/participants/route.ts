import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'

export const POST = withAxiom(async (request: AxiomRequest, context: { params: Promise<{ id: string }> }) => {
    try {
        const { id: conversationId } = await context.params
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
        }

        const body = await request.json()
        const { participant_ids } = body

        if (!participant_ids || !Array.isArray(participant_ids) || participant_ids.length === 0) {
            return NextResponse.json({ error: 'Lista de participantes é obrigatória' }, { status: 400 })
        }

        const adminDb = createServiceRoleClient()

        // Verify if user is admin of the conversation + fetch conversation clinic_id for multi-tenant isolation
        const [{ data: participation }, { data: conversation }, { data: callerProfile }] = await Promise.all([
            adminDb
                .from('chat_participants')
                .select('role')
                .eq('conversation_id', conversationId)
                .eq('user_id', user.id)
                .single(),
            adminDb
                .from('chat_conversations')
                .select('clinic_id, type')
                .eq('id', conversationId)
                .single(),
            adminDb
                .from('users')
                .select('role, clinic_id')
                .eq('id', user.id)
                .single(),
        ])

        if (!participation || !conversation) {
            return NextResponse.json({ error: 'Não autorizado a modificar esta conversa' }, { status: 403 })
        }

        const isCallerSuperAdmin = callerProfile?.role === 'SUPER_ADMIN'
        if (!isCallerSuperAdmin && participation.role !== 'admin') {
            return NextResponse.json({ error: 'Apenas administradores da conversa podem adicionar participantes' }, { status: 403 })
        }

        const requestedIds = participant_ids.filter((pid: unknown): pid is string => typeof pid === 'string' && pid !== user.id)
        if (requestedIds.length === 0) {
            return NextResponse.json({ success: true }, { status: 200 })
        }

        // Garantir isolamento multi-tenant: participantes devem pertencer à mesma clínica da conversa
        const { data: candidateUsers } = await adminDb
            .from('users')
            .select('id, clinic_id, role')
            .in('id', requestedIds)

        const validIds = (candidateUsers || [])
            .filter((u: any) =>
                isCallerSuperAdmin ||
                (conversation.clinic_id && u.clinic_id === conversation.clinic_id) ||
                (conversation.type === 'support' && u.role === 'SUPER_ADMIN')
            )
            .map((u: any) => u.id)

        if (validIds.length !== requestedIds.length) {
            return NextResponse.json({ error: 'Um ou mais participantes não pertencem à clínica desta conversa' }, { status: 403 })
        }

        // Add new validated participants
        const participantsToAdd = validIds.map(pid => ({
            conversation_id: conversationId,
            user_id: pid,
            role: 'member'
        }))

        // Insert new participants, ignoring duplicates
        const { error: partError } = await adminDb
            .from('chat_participants')
            .upsert(participantsToAdd, { onConflict: 'conversation_id,user_id', ignoreDuplicates: true })

        if (partError) {
            console.error('[Chat] Error adding participants:', partError)
            return NextResponse.json({ error: 'Erro ao adicionar participantes' }, { status: 500 })
        }

        return NextResponse.json({ success: true }, { status: 201 })
    } catch (error) {
        request.log.error('chat/conversations/[id]/participants', { error: error instanceof Error ? error.message : String(error) })
        console.error('[Chat] Unexpected error:', error)
        return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
    }
})
