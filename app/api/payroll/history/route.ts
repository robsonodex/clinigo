import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient()

        const { data: { user } } = await supabase.auth.getUser()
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

        if (!['CLINIC_ADMIN', 'SUPER_ADMIN', 'FINANCIAL', 'DOCTOR'].includes(profile.role)) {
            return NextResponse.json({ success: false, error: 'Sem permissão' }, { status: 403 })
        }

        const { searchParams } = new URL(request.url)
        let doctorId = searchParams.get('doctor_id')
        const year = searchParams.get('year') || new Date().getFullYear().toString()
        const statusParam = searchParams.get('status')

        if (profile.role === 'DOCTOR') {
            const { data: doctorRecord } = await supabase
                .from('doctors')
                .select('id')
                .eq('user_id', user.id)
                .eq('clinic_id', profile.clinic_id)
                .single()

            if (!doctorRecord) {
                return NextResponse.json({ success: false, error: 'Perfil não encontrado' }, { status: 403 })
            }
            doctorId = doctorRecord.id
        }

        const [{ data: clinicRow }, payrollResult] = await Promise.all([
            supabase.from('clinics').select('name').eq('id', profile.clinic_id).single(),
            (() => {
                let query = supabase
                    .from('medical_payroll')
                    .select(`
                        id, reference_month, status,
                        total_appointments, total_private_appointments, total_insurance_appointments,
                        gross_revenue, gross_payroll, net_payroll,
                        inss_retention, irrf_retention, iss_retention, other_deductions,
                        approved_at, paid_at, payment_date, payment_method, payment_reference,
                        created_at, updated_at,
                        doctor:doctors(id, crm, specialty, user:users(full_name))
                    `)
                    .eq('clinic_id', profile.clinic_id)
                    .gte('reference_month', `${year}-01-01`)
                    .lte('reference_month', `${year}-12-31`)
                    .order('reference_month', { ascending: false })

                if (doctorId) query = query.eq('doctor_id', doctorId)
                if (statusParam && statusParam !== 'ALL') query = query.eq('status', statusParam)
                return query
            })(),
        ])

        if (payrollResult.error) throw payrollResult.error
        const rows = payrollResult.data || []

        let totalGrossRevenue = 0
        let totalGrossPayroll = 0
        let totalDeductions = 0
        let totalNetPayroll = 0
        let totalPaid = 0
        let totalPending = 0
        let totalAppointments = 0
        const monthlyTotals: Record<string, number> = {}

        const processedData = rows.map((item: any) => {
            const grossRevenue = Number(item.gross_revenue || 0)
            const grossPayroll = Number(item.gross_payroll || 0)
            const netPayroll = Number(item.net_payroll || 0)
            const inss = Number(item.inss_retention || 0)
            const irrf = Number(item.irrf_retention || 0)
            const iss = Number(item.iss_retention || 0)
            const other = Number(item.other_deductions || 0)
            const deductions = inss + irrf + iss + other
            const clinicRetained = Math.max(0, grossRevenue - grossPayroll)
            const clinicMarginPct = grossRevenue > 0 ? (clinicRetained / grossRevenue) * 100 : 0
            const monthKey = typeof item.reference_month === 'string' ? item.reference_month.slice(0, 7) : String(item.reference_month)

            if (item.status !== 'CANCELLED') {
                totalGrossRevenue += grossRevenue
                totalGrossPayroll += grossPayroll
                totalDeductions += deductions
                totalNetPayroll += netPayroll
                totalAppointments += Number(item.total_appointments || 0)
                monthlyTotals[monthKey] = (monthlyTotals[monthKey] || 0) + netPayroll

                if (item.status === 'PAID') totalPaid += netPayroll
                else totalPending += netPayroll
            }

            return {
                id: item.id,
                month: monthKey,
                reference_month: item.reference_month,
                doctor_id: item.doctor?.id || null,
                doctor_name: item.doctor?.user?.full_name || 'Profissional',
                doctor_specialty: item.doctor?.specialty || '',
                doctor_crm: item.doctor?.crm || '',
                total_appointments: Number(item.total_appointments || 0),
                total_private_appointments: Number(item.total_private_appointments || 0),
                total_insurance_appointments: Number(item.total_insurance_appointments || 0),
                gross_revenue: grossRevenue,
                gross_production: grossPayroll,
                gross_payroll: grossPayroll,
                net_payroll: netPayroll,
                clinic_retained: clinicRetained,
                clinic_margin_pct: clinicMarginPct,
                deductions,
                retentions: {
                    inss,
                    irrf,
                    iss,
                    other,
                },
                status: item.status,
                approved_at: item.approved_at,
                paid_at: item.paid_at,
                payment_date: item.payment_date,
                payment_method: item.payment_method,
                payment_reference: item.payment_reference,
                created_at: item.created_at,
            }
        })

        const monthValues = Object.values(monthlyTotals)
        const maiorMes = monthValues.length > 0 ? Math.max(...monthValues) : 0
        const menorMes = monthValues.length > 0 ? Math.min(...monthValues) : 0
        const clinicRetainedTotal = Math.max(0, totalGrossRevenue - totalGrossPayroll)

        return NextResponse.json({
            success: true,
            clinic_name: clinicRow?.name || 'Clínica',
            data: processedData,
            summary: {
                total_ano: totalNetPayroll,
                maior_mes: maiorMes,
                menor_mes: menorMes,
                total_gross_revenue: totalGrossRevenue,
                total_gross_payroll: totalGrossPayroll,
                total_deductions: totalDeductions,
                total_net_payroll: totalNetPayroll,
                total_clinic_retained: clinicRetainedTotal,
                clinic_margin_pct: totalGrossRevenue > 0 ? (clinicRetainedTotal / totalGrossRevenue) * 100 : 0,
                total_paid: totalPaid,
                total_pending: totalPending,
                total_appointments: totalAppointments,
                months_count: monthValues.length,
            },
        })
    } catch (error: any) {
        request.log.error('payroll/history', { error: error instanceof Error ? error.message : String(error) })
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
})
