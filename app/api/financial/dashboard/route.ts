import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

// GET /api/financial/dashboard
export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        // Get clinic ID & validate financial role
        const { data: profile } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single()

        if (!profile || !['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL', 'RECEPTIONIST'].includes(profile.role)) {
            return NextResponse.json({ error: 'Acesso negado ao resumo financeiro' }, { status: 403 })
        }

        const clinicId = profile.role === 'SUPER_ADMIN'
            ? (request.headers.get('x-clinic-id') || profile.clinic_id)
            : profile.clinic_id

        if (!clinicId) {
            return NextResponse.json({ error: 'Clinic not found' }, { status: 404 })
        }

        // Datas em fuso horário de Brasília (America/Sao_Paulo)
        const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
        const [yearStr, monthStr] = todayStr.split('-')
        const startOfMonthStr = `${yearStr}-${monthStr}-01`
        const lastDayOfMonth = new Date(Number(yearStr), Number(monthStr), 0).getDate()
        const endOfMonthStr = `${yearStr}-${monthStr}-${String(lastDayOfMonth).padStart(2, '0')}`

        // Revenue today from financial_entries (somente pagos, da data de hoje, não cancelados)
        const { data: todayRevenue } = await supabase
            .from('financial_entries')
            .select('amount, amount_paid')
            .eq('clinic_id', clinicId)
            .eq('entry_type', 'INCOME')
            .eq('status', 'PAID')
            .eq('due_date', todayStr)
            .is('cancelled_at', null)

        let revenueToday = todayRevenue?.reduce((sum, entry: any) => sum + Number(entry.amount_paid ?? entry.amount ?? 0), 0) || 0

        // Revenue this month from financial_entries (somente pagos dentro do mês corrente, não cancelados)
        const { data: monthRevenue } = await supabase
            .from('financial_entries')
            .select('amount, amount_paid')
            .eq('clinic_id', clinicId)
            .eq('entry_type', 'INCOME')
            .eq('status', 'PAID')
            .gte('due_date', startOfMonthStr)
            .lte('due_date', endOfMonthStr)
            .is('cancelled_at', null)

        let revenueMonth = monthRevenue?.reduce((sum, entry: any) => sum + Number(entry.amount_paid ?? entry.amount ?? 0), 0) || 0

        // FALLBACK: If no financial_entries this month, calculate from reimbursement rules
        if (revenueMonth === 0) {
            const { data: completedAppts } = await supabase
                .from('appointments')
                .select('id, patient_id, appointment_type, appointment_date')
                .eq('clinic_id', clinicId)
                .eq('status', 'COMPLETED')
                .gte('appointment_date', startOfMonthStr)
                .lte('appointment_date', todayStr)

            if (completedAppts && completedAppts.length > 0) {
                const { data: rules } = await supabase
                    .from('patient_reimbursement_rules')
                    .select('patient_id, therapy_type, billing_amount')
                    .eq('clinic_id', clinicId)
                    .eq('is_active', true)

                if (rules && rules.length > 0) {
                    const rulesMap = new Map<string, any[]>()
                    for (const rule of rules) {
                        if (!rulesMap.has(rule.patient_id)) rulesMap.set(rule.patient_id, [])
                        rulesMap.get(rule.patient_id)!.push(rule)
                    }

                    for (const appt of completedAppts) {
                        const patientRules = rulesMap.get(appt.patient_id)
                        if (patientRules && patientRules.length > 0) {
                            const matchedRule = patientRules.find(
                                (r: any) => r.therapy_type?.toLowerCase() === (appt.appointment_type || '').toLowerCase()
                            ) || patientRules[0]
                            const amount = Number(matchedRule.billing_amount) || 0
                            revenueMonth += amount
                            if (appt.appointment_date === todayStr) {
                                revenueToday += amount
                            }
                        }
                    }
                }
            }
        }

        // Pending (appointments without payment)
        const { count: pendingCount } = await supabase
            .from('appointments')
            .select('*', { count: 'exact', head: true })
            .eq('clinic_id', clinicId)
            .eq('status', 'COMPLETED')
            .is('payment_status', null)

        // Revenue by payment method (this month — somente pagos e dentro do mês)
        const { data: byMethod } = await supabase
            .from('financial_entries')
            .select('payment_method, amount, amount_paid')
            .eq('clinic_id', clinicId)
            .eq('entry_type', 'INCOME')
            .eq('status', 'PAID')
            .gte('due_date', startOfMonthStr)
            .lte('due_date', endOfMonthStr)
            .is('cancelled_at', null)

        const revenueByMethod = byMethod?.reduce((acc, entry: any) => {
            const method = entry.payment_method || 'other'
            acc[method] = (acc[method] || 0) + Number(entry.amount_paid ?? entry.amount ?? 0)
            return acc
        }, {} as Record<string, number>)

        return NextResponse.json({
            revenueToday,
            revenueMonth,
            pendingCount: pendingCount || 0,
            revenueByMethod: revenueByMethod || {}
        })
    } catch (error) {
        request.log.error('financial/dashboard', { error: error instanceof Error ? error.message : String(error) })
        console.error('Error in financial dashboard API:', error)
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
    }
})
