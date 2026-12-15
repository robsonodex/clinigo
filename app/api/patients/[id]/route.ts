import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import {
    formatPatientDbError,
    normalizePatientCpf,
    normalizePatientEmail,
    normalizePatientPhone,
} from '@/lib/patients/patient-input'

// GET - Get single patient
export const GET = withAxiom(async (request: AxiomRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
        const { id } = await params
        const supabase = await createClient()

        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) {
            return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
        }

        const { data: patient, error } = await supabase
            .from('patients')
            .select(`
                *,
                health_insurances:health_insurance_id (
                    id,
                    name,
                    code
                )
            `)
            .eq('id', id)
            .single()

        if (error || !patient) {
            return NextResponse.json({ error: 'Paciente não encontrado' }, { status: 404 })
        }

        const { data: userData } = await supabase
            .from('users')
            .select('role')
            .eq('id', user.id)
            .single()

        if (userData?.role === 'DOCTOR') {
            patient.billing_type = 'particular'
            patient.health_insurance_id = null
            patient.insurance_card_number = null
            patient.insurance_validity = null
            patient.insurance_plan_name = null
            patient.insurance_holder_name = null
            patient.insurance_holder_cpf = null
            patient.health_insurances = null
            patient.health_insurance = null
        }

        return NextResponse.json(patient)

    } catch (error) {
        request.log.error('patients/[id]', { error: error instanceof Error ? error.message : String(error) })
        console.error('Patient fetch error:', error)
        return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
    }
})

// PATCH - Update patient
export const PATCH = withAxiom(async (request: AxiomRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
        const { id } = await params
        const supabase = await createClient()

        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) {
            return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
        }

        const { data: userData } = await supabase
            .from('users')
            .select('role')
            .eq('id', user.id)
            .single()

        const isDoctor = userData?.role === 'DOCTOR'

        const body = await request.json()

        const updatePayload: any = { ...body }
        // Proteção contra mass assignment em campos sensíveis/imútaveis
        delete updatePayload.id
        delete updatePayload.clinic_id
        delete updatePayload.created_at
        delete updatePayload.deleted_at
        delete updatePayload.is_anonymized
        delete updatePayload.password_hash
        delete updatePayload.activation_status
        delete updatePayload.activation_token
        delete updatePayload.activation_token_expires_at
        if ('cpf' in body) updatePayload.cpf = normalizePatientCpf(body.cpf)
        if ('email' in body) updatePayload.email = normalizePatientEmail(body.email)
        if ('phone' in body) updatePayload.phone = normalizePatientPhone(body.phone)

        if (isDoctor) {
            // Profissionais não têm permissão para cadastrar ou modificar convênios
            delete updatePayload.billing_type
            delete updatePayload.health_insurance_id
            delete updatePayload.insurance_card_number
            delete updatePayload.insurance_validity
            delete updatePayload.insurance_plan_name
            delete updatePayload.insurance_holder_name
            delete updatePayload.insurance_holder_cpf
            delete updatePayload.health_insurance
        } else if (body.billing_type !== undefined) {
            const hasInsurance = body.billing_type === 'convenio' || body.billing_type === 'ambos'
            updatePayload.billing_type = ['particular', 'convenio', 'ambos'].includes(body.billing_type)
                ? body.billing_type
                : 'particular'

            if (!hasInsurance) {
                updatePayload.health_insurance_id = null
                updatePayload.insurance_card_number = null
                updatePayload.insurance_validity = null
                updatePayload.insurance_plan_name = null
            } else {
                if (body.health_insurance_id !== undefined) updatePayload.health_insurance_id = body.health_insurance_id || null
                if (body.insurance_card_number !== undefined) updatePayload.insurance_card_number = body.insurance_card_number?.trim() || null
                if (body.insurance_validity !== undefined) updatePayload.insurance_validity = body.insurance_validity || null
                if (body.insurance_plan_name !== undefined) updatePayload.insurance_plan_name = body.insurance_plan_name?.trim() || null
            }

            updatePayload.health_insurance = {
                billing_type: updatePayload.billing_type,
                health_insurance_id: hasInsurance ? (body.health_insurance_id || null) : null,
                insurance_card_number: hasInsurance ? (body.insurance_card_number || null) : null,
                insurance_validity: hasInsurance ? (body.insurance_validity || null) : null,
                insurance_plan_name: hasInsurance ? (body.insurance_plan_name || null) : null,
                insurance_holder_name: body.insurance_holder_name || null,
                insurance_holder_cpf: body.insurance_holder_cpf || null,
            }
        }

        // Tratamento seguro do endereço para nunca perder dados ao editar
        if (body.address !== undefined) {
            if (body.address && typeof body.address === 'object' && Object.keys(body.address).length > 0) {
                const addr = body.address
                updatePayload.address = addr
                if (addr.number) updatePayload.address_number = String(addr.number)
                if (addr.complement) updatePayload.address_complement = String(addr.complement)
                if (addr.neighborhood) updatePayload.neighborhood = String(addr.neighborhood)
                if (addr.city) updatePayload.city = String(addr.city)
                if (addr.state) updatePayload.state = String(addr.state).toUpperCase()
                if (addr.zip_code) updatePayload.zip_code = String(addr.zip_code).replace(/\D/g, '')
            } else if (typeof body.address === 'string' && body.address.trim()) {
                updatePayload.address = body.address.trim()
            } else if (body.address === null) {
                // Se mandou null mas não limpou explicitamente os dados, não anular o endereço existente
                delete updatePayload.address
            }
        }

        let updateQuery = supabase
            .from('patients')
            .update({
                ...updatePayload,
                updated_at: new Date().toISOString(),
            })
            .eq('id', id)

        if (userData?.role !== 'SUPER_ADMIN') {
            if (!userData?.clinic_id) {
                return NextResponse.json({ error: 'Clínica não identificada' }, { status: 403 })
            }
            updateQuery = updateQuery.eq('clinic_id', userData.clinic_id)
        }

        const { data: patient, error } = await updateQuery
            .select(`
                *,
                health_insurances:health_insurance_id (
                    id,
                    name,
                    code
                )
            `)
            .single()

        if (error) {
            console.error('Patient update error:', { code: error.code, message: error.message })
            const isConstraintError = error.code === '23505' || error.code === '23502' || error.code === '23514'
            return NextResponse.json(
                { error: isConstraintError ? formatPatientDbError(error) : 'Erro ao atualizar paciente' },
                { status: isConstraintError ? 400 : 500 }
            )
        }

        if (isDoctor && patient) {
            patient.billing_type = 'particular'
            patient.health_insurance_id = null
            patient.insurance_card_number = null
            patient.insurance_validity = null
            patient.insurance_plan_name = null
            patient.insurance_holder_name = null
            patient.insurance_holder_cpf = null
            patient.health_insurances = null
            patient.health_insurance = null
        }

        return NextResponse.json(patient)

    } catch (error) {
        request.log.error('patients/[id]', { error: error instanceof Error ? error.message : String(error) })
        console.error('Patient update error:', error)
        return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
    }
})

// DELETE - Hard delete if no medical history, or Soft delete (LGPD compliant)
export const DELETE = withAxiom(async (request: AxiomRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
        const { id } = await params
        const supabase = await createClient()

        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) {
            return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
        }

        // Get user role and clinic
        const { data: profile } = await supabase
            .from('users')
            .select('id, role, clinic_id')
            .eq('id', user.id)
            .single()

        if (!profile) {
            return NextResponse.json({ error: 'Perfil não encontrado' }, { status: 404 })
        }

        const allowedRoles = ['SUPER_ADMIN', 'CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST']
        if (!allowedRoles.includes(profile.role || '')) {
            return NextResponse.json({ error: 'Sem permissão para excluir pacientes' }, { status: 403 })
        }

        const serviceRole = createServiceRoleClient()

        // Buscar paciente para validação de clínica (multi-tenant isolation)
        const { data: patient, error: fetchError } = await serviceRole
            .from('patients')
            .select('id, clinic_id, full_name, cpf')
            .eq('id', id)
            .single()

        if (fetchError || !patient) {
            return NextResponse.json({ error: 'Paciente não encontrado' }, { status: 404 })
        }

        // Validação estrita de clínica
        if (profile.role !== 'SUPER_ADMIN' && profile.clinic_id !== patient.clinic_id) {
            return NextResponse.json({ error: 'Acesso negado: paciente pertence a outra clínica' }, { status: 403 })
        }

        // 1. Tenta exclusão direta (ideal para cadastros duplicados ou sem histórico clínico/financeiro)
        const { error: hardDeleteError } = await serviceRole
            .from('patients')
            .delete()
            .eq('id', id)

        if (!hardDeleteError) {
            return NextResponse.json({
                success: true,
                deleted: true,
                message: 'Paciente removido com sucesso.'
            })
        }

        // 2. Se a exclusão física falhar por chave estrangeira (histórico de consultas/financeiro),
        // realiza o Soft Delete e anonimização LGPD respeitando as constraints NOT NULL do banco
        const anonSuffix = id.replace(/-/g, '').slice(0, 8)
        const anonymizedCpf = `DEL_${anonSuffix}`
        const anonymizedEmail = `anon_${anonSuffix}@anonimizado.clinigo.app`
        const anonymizedPhone = '00000000000'

        const { error: softDeleteError } = await serviceRole
            .from('patients')
            .update({
                is_active: false,
                is_anonymized: true,
                deleted_at: new Date().toISOString(),
                full_name: 'Paciente Removido (LGPD)',
                email: anonymizedEmail,
                phone: anonymizedPhone,
                cpf: anonymizedCpf,
                address: null,
                updated_at: new Date().toISOString(),
            })
            .eq('id', id)

        if (softDeleteError) {
            console.error('Patient soft-delete error:', softDeleteError)
            return NextResponse.json({
                error: `Erro ao anonimizar paciente: ${softDeleteError.message}`
            }, { status: 500 })
        }

        return NextResponse.json({
            success: true,
            anonymized: true,
            message: 'Paciente inativado e dados anonimizados conforme LGPD.'
        })

    } catch (error: any) {
        request.log.error('patients/[id]', { error: error instanceof Error ? error.message : String(error) })
        console.error('Patient delete error:', error)
        return NextResponse.json({ error: error?.message || 'Erro interno ao excluir paciente' }, { status: 500 })
    }
})
