import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const {
            data: { user },
        } = await supabase.auth.getUser()
        if (!user) {
            return NextResponse.json({ success: false, error: 'Não autenticado' }, { status: 401 })
        }

        const { data: profile } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single()

        if (!profile?.clinic_id) {
            return NextResponse.json({ success: false, error: 'Clínica não encontrada' }, { status: 403 })
        }
        if (!['CLINIC_ADMIN', 'SUPER_ADMIN', 'FINANCIAL'].includes(profile.role)) {
            return NextResponse.json({ success: false, error: 'Sem permissão' }, { status: 403 })
        }

        const { searchParams } = new URL(request.url)
        const periodStart = searchParams.get('period_start')
        const periodEnd = searchParams.get('period_end')

        if (!periodStart || !periodEnd) {
            return NextResponse.json({ success: false, error: 'Período obrigatório' }, { status: 400 })
        }

        const [entriesRes, appointmentsRes, insurancesRes, rulesRes] = await Promise.all([
            supabase
                .from('financial_entries')
                .select(
                    'amount, appointment_id, description, category:financial_categories(name), appointment:appointments(health_insurance_plan_id, payment_type, plan:health_insurance_plans(health_insurance_id))'
                )
                .eq('clinic_id', profile.clinic_id)
                .eq('entry_type', 'INCOME')
                .neq('status', 'CANCELLED')
                .gte('due_date', periodStart)
                .lte('due_date', periodEnd),
            supabase
                .from('appointments')
                .select(
                    'id, patient_id, appointment_type, health_insurance_plan_id, payment_type, doctor:doctors!appointments_doctor_id_fkey(consultation_price), plan:health_insurance_plans(health_insurance_id)'
                )
                .eq('clinic_id', profile.clinic_id)
                .eq('status', 'COMPLETED')
                .gte('appointment_date', periodStart)
                .lte('appointment_date', periodEnd),
            supabase
                .from('health_insurances')
                .select('id, name')
                .eq('clinic_id', profile.clinic_id),
            supabase
                .from('patient_reimbursement_rules')
                .select('patient_id, therapy_type, billing_amount')
                .eq('clinic_id', profile.clinic_id)
                .eq('is_active', true),
        ])

        if (entriesRes.error) throw entriesRes.error

        const insuranceMap: Record<string, string> = {}
        for (const ins of insurancesRes.data || []) {
            insuranceMap[ins.id] = ins.name
        }

        const rulesMap = new Map<string, any[]>()
        for (const rule of rulesRes.data || []) {
            if (!rulesMap.has(rule.patient_id)) rulesMap.set(rule.patient_id, [])
            rulesMap.get(rule.patient_id)!.push(rule)
        }

        // Agrupar por fonte (particular / cada convênio)
        const mixMap: Record<string, { label: string; value: number; count: number }> = {}

        const processItem = (amount: number, insuranceId: string | null, forceInsuranceLabel = false) => {
            const numericAmount = Number(amount) || 0
            const key = insuranceId || (forceInsuranceLabel ? 'convenio_generico' : 'particular')
            const label = insuranceId
                ? insuranceMap[insuranceId] || 'Convênio'
                : forceInsuranceLabel
                  ? 'Convênio'
                  : 'Particular'
            if (!mixMap[key]) mixMap[key] = { label, value: 0, count: 0 }
            mixMap[key].value += numericAmount
            mixMap[key].count += 1
        }

        const billedAppointmentIds = new Set<string>()
        for (const e of entriesRes.data || []) {
            if (e.appointment_id) billedAppointmentIds.add(e.appointment_id)
            const linkedAppt = Array.isArray((e as any).appointment)
                ? (e as any).appointment[0]
                : (e as any).appointment
            const linkedPlan = Array.isArray(linkedAppt?.plan) ? linkedAppt.plan[0] : linkedAppt?.plan
            const insuranceId = linkedPlan?.health_insurance_id || null
            const catName = String((e.category as any)?.name || '').toLowerCase()
            const desc = String(e.description || '').toLowerCase()
            const isInsuranceText =
                linkedAppt?.payment_type === 'CONVENIO' ||
                Boolean(linkedAppt?.health_insurance_plan_id) ||
                catName.includes('convênio') ||
                catName.includes('convenio') ||
                catName.includes('tiss') ||
                desc.includes('convênio') ||
                desc.includes('convenio') ||
                desc.includes('tiss')

            processItem(Number(e.amount) || 0, insuranceId, !insuranceId && isInsuranceText)
        }

        // Complementa com sessões concluídas que ainda não possuem lançamento financeiro vinculado
        for (const a of appointmentsRes.data || []) {
            if (billedAppointmentIds.has(a.id)) continue
            const linkedPlan = Array.isArray((a as any).plan) ? (a as any).plan[0] : (a as any).plan
            const linkedDoctor = Array.isArray((a as any).doctor) ? (a as any).doctor[0] : (a as any).doctor
            const insuranceId = linkedPlan?.health_insurance_id || null
            const patientRules = rulesMap.get(a.patient_id)
            let amount = 0
            if (patientRules && patientRules.length > 0) {
                const matchedRule =
                    patientRules.find(
                        (r: any) =>
                            r.therapy_type?.toLowerCase() === (a.appointment_type || '').toLowerCase()
                    ) || patientRules[0]
                amount = Number(matchedRule.billing_amount) || 0
            } else {
                amount = Number(linkedDoctor?.consultation_price) || 0
            }

            if (amount > 0) {
                const isInsurance =
                    Boolean(insuranceId) ||
                    Boolean(a.health_insurance_plan_id) ||
                    a.payment_type === 'CONVENIO'
                processItem(amount, insuranceId, !insuranceId && isInsurance)
            }
        }

        const totalValue = Object.values(mixMap).reduce((s, m) => s + m.value, 0)
        const totalCount = Object.values(mixMap).reduce((s, m) => s + m.count, 0)

        const mix = Object.values(mixMap)
            .map((m) => ({
                ...m,
                percentage: totalValue > 0 ? Math.round((m.value / totalValue) * 1000) / 10 : 0,
                ticket_medio: m.count > 0 ? m.value / m.count : 0,
            }))
            .sort((a, b) => b.value - a.value)

        return NextResponse.json({
            success: true,
            data: mix,
            summary: {
                total_value: totalValue,
                total_count: totalCount,
                sources: mix.length,
            },
        })
    } catch (error: any) {
        request.log.error('financial/revenue-mix', {
            error: error instanceof Error ? error.message : String(error),
        })
        console.error('[RevenueMix] Erro:', error)
        return NextResponse.json({ success: false, error: 'Erro ao calcular mix de receita' }, { status: 500 })
    }
})
