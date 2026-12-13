import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
// app/api/payroll/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * GET /api/payroll - Lista folhas de pagamento
 * Query params:
 *   - month: YYYY-MM (obrigatório)
 *   - doctor_id: UUID (opcional)
 *   - status: string (opcional)
 */
export const GET = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient();

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            return NextResponse.json({ success: false, error: 'Não autenticado' }, { status: 401 });
        }

        const { data: profile } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single();

        if (!profile?.clinic_id) {
            return NextResponse.json({ success: false, error: 'Clínica não encontrada' }, { status: 403 });
        }

        // RBAC: médico só pode ver a própria folha
        const isDoctor = profile.role === 'DOCTOR';
        let resolvedDoctorId: string | null = null;

        if (isDoctor) {
            const { data: doctorRecord } = await supabase
                .from('doctors')
                .select('id')
                .eq('user_id', user.id)
                .eq('clinic_id', profile.clinic_id)
                .single();

            if (!doctorRecord) {
                return NextResponse.json({ success: false, error: 'Perfil de profissional não encontrado' }, { status: 403 });
            }
            resolvedDoctorId = doctorRecord.id;
        }

        const { searchParams } = new URL(request.url);
        const month = searchParams.get('month'); // 2026-01
        const doctorId = isDoctor ? resolvedDoctorId : searchParams.get('doctor_id');
        const status = searchParams.get('status');

        let query = supabase
            .from('medical_payroll')
            .select(`
        *,
        doctor:doctors(id, crm, specialty, user:users(full_name, email, avatar_url))
      `)
            .eq('clinic_id', profile.clinic_id)
            .order('reference_month', { ascending: false });

        if (month) {
            const referenceMonth = `${month}-01`;
            query = query.eq('reference_month', referenceMonth);
        }

        if (doctorId) {
            query = query.eq('doctor_id', doctorId);
        }

        if (status) {
            query = query.eq('status', status);
        }

        const { data, error } = await query;

        if (error) throw error;

        // Calcular resumo
        const summary = {
            total_payroll: data?.reduce((sum, p) => sum + (p.net_payroll || 0), 0) || 0,
            total_doctors: new Set(data?.map(p => p.doctor_id)).size,
            pending_count: data?.filter(p => p.status === 'PENDING_APPROVAL').length || 0,
            approved_count: data?.filter(p => p.status === 'APPROVED').length || 0,
            paid_count: data?.filter(p => p.status === 'PAID').length || 0,
        };

        return NextResponse.json({
            success: true,
            data,
            summary,
        });

    } catch (error: any) {
        request.log.error('payroll', { error: error instanceof Error ? error.message : String(error) })
        console.error('[Payroll] Erro ao listar folhas:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
})

/**
 * POST /api/payroll - Calcular/recalcular repasses de um período
 * Body: { month: "2026-01", doctor_id?: UUID }
 */
export const POST = withAxiom(async (request: AxiomRequest) => {
    try {
        const supabase = await createClient();

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            return NextResponse.json({ success: false, error: 'Não autenticado' }, { status: 401 });
        }

        const { data: profile } = await supabase
            .from('users')
            .select('clinic_id, role')
            .eq('id', user.id)
            .single();

        if (!profile?.clinic_id || !['CLINIC_ADMIN', 'SUPER_ADMIN', 'FINANCIAL'].includes(profile.role)) {
            return NextResponse.json({ success: false, error: 'Sem permissão — apenas administradores podem calcular repasses' }, { status: 403 });
        }

        const body = await request.json();
        const { month, doctor_id } = body;

        if (!month) {
            return NextResponse.json({ success: false, error: 'Mês obrigatório' }, { status: 400 });
        }

        // Buscar dia de corte financeiro da clínica
        const { data: clinicConfig } = await supabase
            .from('clinics')
            .select('financial_cutoff_day')
            .eq('id', profile.clinic_id)
            .single();

        const cutoffDay = clinicConfig?.financial_cutoff_day || 1;
        const [year, monthNum] = month.split('-').map(Number);

        let startDate: string;
        let endDateStr: string;

        if (cutoffDay === 1) {
            // Período calendário padrão
            startDate = `${month}-01`;
            const endDate = new Date(year, monthNum, 0); // último dia do mês
            endDateStr = endDate.toISOString().split('T')[0];
        } else {
            // Período customizado: dia [cutoff] do mês anterior ao dia [cutoff-1] do mês atual
            const start = new Date(year, monthNum - 2, cutoffDay);
            const end = new Date(year, monthNum - 1, cutoffDay - 1);
            startDate = start.toISOString().split('T')[0];
            endDateStr = end.toISOString().split('T')[0];
        }

        // Buscar appointments concluídos ou com presença confirmada do período
        let query = supabase
            .from('appointments')
            .select('id, status, session_status, no_show')
            .eq('clinic_id', profile.clinic_id)
            .gte('appointment_date', startDate)
            .lte('appointment_date', endDateStr);

        if (doctor_id) {
            query = query.eq('doctor_id', doctor_id);
        }

        const { data: rawAppointments } = await query;
        const appointments = (rawAppointments || []).filter((a: any) => {
            if (a.no_show) return false;
            const statusLower = String(a.status || '').toLowerCase();
            const sessionLower = String(a.session_status || '').toLowerCase();
            if (statusLower.includes('cancel') || statusLower.includes('desmarcad') || statusLower.includes('falt') || a.status === 'NO_SHOW') {
                return false;
            }
            return a.status === 'COMPLETED' || sessionLower === 'presente' || sessionLower === 'reposição' || sessionLower === 'reposicao';
        });

        if (!appointments || appointments.length === 0) {
            return NextResponse.json({
                success: true,
                message: 'Nenhum agendamento encontrado para o período',
                processed: 0,
            });
        }

        // Calcular repasse para cada appointment
        let processed = 0;
        let errors: string[] = [];

        for (const apt of appointments) {
            const { data: result } = await supabase.rpc('calculate_payroll_item', {
                p_appointment_id: apt.id,
            });

            if (result?.success) {
                processed++;
            } else {
                errors.push(`Appointment ${apt.id}: ${result?.error || 'Erro desconhecido'}`);
            }
        }

        return NextResponse.json({
            success: true,
            message: `Repasses calculados para ${processed} de ${appointments.length} agendamentos`,
            processed,
            errors: errors.length > 0 ? errors : undefined,
        });

    } catch (error: any) {
        request.log.error('payroll', { error: error instanceof Error ? error.message : String(error) })
        console.error('[Payroll] Erro ao calcular repasses:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
})
