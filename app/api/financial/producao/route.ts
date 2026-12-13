import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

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

        if (!['CLINIC_ADMIN', 'SUPER_ADMIN', 'FINANCIAL', 'DOCTOR'].includes(profile.role)) {
            return NextResponse.json({ success: false, error: 'Sem permissão' }, { status: 403 });
        }

        const { searchParams } = new URL(request.url);
        let doctorId = searchParams.get('doctor_id');
        const periodStart = searchParams.get('period_start');
        const periodEnd = searchParams.get('period_end');

        // Se for DOCTOR, obriga a usar o seu próprio ID
        if (profile.role === 'DOCTOR') {
            const { data: doctorRecord } = await supabase
                .from('doctors')
                .select('id')
                .eq('user_id', user.id)
                .eq('clinic_id', profile.clinic_id)
                .single();

            if (!doctorRecord) {
                return NextResponse.json({ success: false, error: 'Perfil não encontrado' }, { status: 403 });
            }
            doctorId = doctorRecord.id;
        }

        if (!periodStart || !periodEnd) {
            return NextResponse.json({ success: false, error: 'Período é obrigatório' }, { status: 400 });
        }

        // 1. Buscar todos os doctors relevantes com dados de usuário
        let doctorQuery = supabase
            .from('doctors')
            .select(`
                id,
                specialty,
                consultation_price,
                user:users (
                    full_name,
                    email
                )
            `)
            .eq('clinic_id', profile.clinic_id)
            .eq('is_active', true);

        if (doctorId) {
            doctorQuery = doctorQuery.eq('id', doctorId);
        }

        const { data: doctorsData, error: docErr } = await doctorQuery;

        if (docErr) {
            console.error('[FinancialProducao] Erro ao buscar profissionais:', docErr);
            throw docErr;
        }

        if (!doctorsData || doctorsData.length === 0) {
            return NextResponse.json({ success: true, data: [] });
        }

        // 1. Buscar todos os agendamentos do período com paginação (evita truncamento no limite de 1000 do PostgREST)
        const appointments: any[] = [];
        const PAGE_SIZE = 1000;
        let from = 0;
        while (true) {
            let aptQuery = supabase
                .from('appointments')
                .select(`
                    id,
                    doctor_id,
                    status,
                    session_status,
                    patient_id,
                    appointment_type,
                    health_insurance_plan_id,
                    no_show
                `)
                .eq('clinic_id', profile.clinic_id)
                .gte('appointment_date', periodStart)
                .lte('appointment_date', periodEnd)
                .range(from, from + PAGE_SIZE - 1);
                
            if (doctorId) {
                aptQuery = aptQuery.eq('doctor_id', doctorId);
            }
            
            const { data: pageApts, error: aptErr } = await aptQuery;
            if (aptErr) {
                console.error('[FinancialProducao] Erro ao buscar agendamentos:', aptErr);
                throw aptErr;
            }

            if (pageApts && pageApts.length > 0) {
                appointments.push(...pageApts);
            }

            if (!pageApts || pageApts.length < PAGE_SIZE) {
                break;
            }
            from += PAGE_SIZE;
        }

        const aptIds = (appointments || []).map((a: any) => a.id).filter(Boolean);
        const patientIds = Array.from(new Set((appointments || []).map((a: any) => a.patient_id).filter(Boolean)));

        // 2. Buscar lançamentos financeiros vinculados SOMENTE aos agendamentos do período
        const financialMap = new Map<string, number>();
        if (aptIds.length > 0) {
            // Se houver muitos IDs, busca em lotes ou busca por período
            const batchSize = 100;
            for (let i = 0; i < aptIds.length; i += batchSize) {
                const batch = aptIds.slice(i, i + batchSize);
                const { data: financialEntries } = await supabase
                    .from('financial_entries')
                    .select('appointment_id, amount')
                    .eq('clinic_id', profile.clinic_id)
                    .eq('entry_type', 'INCOME')
                    .in('appointment_id', batch);

                financialEntries?.forEach((e: any) => {
                    if (e.appointment_id) {
                        financialMap.set(e.appointment_id, Number(e.amount) || 0);
                    }
                });
            }
        }

        // 3. Buscar taxas específicas por paciente (filtrando por doctor_id se especificado)
        let ratesQuery = supabase
            .from('doctor_patient_rates')
            .select('doctor_id, patient_id, rate_type, fixed_value, percentage')
            .eq('clinic_id', profile.clinic_id)
            .eq('active', true);

        if (doctorId) {
            ratesQuery = ratesQuery.eq('doctor_id', doctorId);
        }

        const { data: customPatientRates } = await ratesQuery;

        const customRatesMap = new Map<string, any>();
        customPatientRates?.forEach((r: any) => {
            const key = `${r.doctor_id}_${r.patient_id}`;
            customRatesMap.set(key, r);
        });

        // 4. Buscar regras de reembolso apenas para os pacientes envolvidos nos agendamentos
        const rulesMap = new Map<string, any[]>();
        for (let i = 0; i < patientIds.length; i += 100) {
            const { data: reimbursementRules } = await supabase
                .from('patient_reimbursement_rules')
                .select('patient_id, therapy_type, billing_amount')
                .eq('clinic_id', profile.clinic_id)
                .eq('is_active', true)
                .in('patient_id', patientIds.slice(i, i + 100));

            for (const rule of reimbursementRules || []) {
                if (!rulesMap.has(rule.patient_id)) rulesMap.set(rule.patient_id, []);
                rulesMap.get(rule.patient_id)!.push(rule);
            }
        }

        // 3. Buscar contratos vigentes para repasse estimado
        let contractQuery = supabase
            .from('doctor_contracts')
            .select('doctor_id, percentage_private, percentage_insurance, fixed_value_private, fixed_value_insurance, contract_type')
            .eq('clinic_id', profile.clinic_id)
            .eq('is_active', true);
            
        if (doctorId) {
            contractQuery = contractQuery.eq('doctor_id', doctorId);
        }
        const { data: contracts } = await contractQuery;
        const contractMap = new Map<string, any>();
        contracts?.forEach(c => contractMap.set(c.doctor_id, c));

        // 4. Calcular métricas por doctor
        const results = doctorsData.map((doc: any) => {
            const docApts = (appointments || []).filter((a: any) => a.doctor_id === doc.id);
            
            const completedApts = docApts.filter((a: any) => {
                if (a.no_show) return false;
                const statusLower = (a.status || '').toLowerCase();
                const sessionLower = (a.session_status || '').toLowerCase();
                if (statusLower.includes('cancel') || statusLower.includes('desmarcad') || statusLower.includes('falt')) return false;
                return a.status === 'COMPLETED' || sessionLower === 'presente' || sessionLower === 'reposição' || sessionLower === 'reposicao';
            });

            const total_atendimentos = completedApts.length;
            const total_faltas = docApts.filter((a: any) => a.status === 'NO_SHOW' || a.no_show === true).length;
            
            let receita_total = 0;
            let receita_particular = 0;
            let receita_convenio = 0;
            let repasse_calculado = 0;

            const contract = contractMap.get(doc.id);
            const defaultPrice = Number(doc.consultation_price) || 120.0;
            const contractPercentage = contract ? Number(contract.percentage_private || 60) : 60;
            const contractFixed = contract?.fixed_value_private ? Number(contract.fixed_value_private) : null;
            
            completedApts.forEach((a: any) => {
                // Determinar valor bruto do atendimento
                let val = 0;
                if (financialMap.has(a.id)) {
                    val = financialMap.get(a.id)!;
                } else {
                    const patientRules = rulesMap.get(a.patient_id);
                    if (patientRules && patientRules.length > 0) {
                        const matchedRule = patientRules.find(
                            (r: any) => r.therapy_type?.toLowerCase() === (a.appointment_type || '').toLowerCase()
                        ) || patientRules[0];
                        val = Number(matchedRule.billing_amount) || defaultPrice;
                    } else {
                        val = defaultPrice;
                    }
                }

                receita_total += val;
                if (a.health_insurance_plan_id) {
                    receita_convenio += val;
                } else {
                    receita_particular += val;
                }

                // Cálculo do repasse para este atendimento
                const customRateKey = `${doc.id}_${a.patient_id}`;
                const customRate = customRatesMap.get(customRateKey);

                if (customRate) {
                    if (customRate.rate_type === 'FIXED' && customRate.fixed_value != null) {
                        repasse_calculado += Number(customRate.fixed_value);
                    } else if (customRate.rate_type === 'PERCENTAGE' && customRate.percentage != null) {
                        repasse_calculado += (val * Number(customRate.percentage)) / 100;
                    } else {
                        repasse_calculado += (val * contractPercentage) / 100;
                    }
                } else if (contractFixed != null && contractFixed > 0) {
                    repasse_calculado += contractFixed;
                } else {
                    repasse_calculado += (val * contractPercentage) / 100;
                }
            });
            
            const taxa_noshow = (total_atendimentos + total_faltas) > 0 
                ? (total_faltas / (total_atendimentos + total_faltas)) * 100 
                : 0;
                
            const ticket_medio = total_atendimentos > 0 ? receita_total / total_atendimentos : 0;

            const docUser = Array.isArray(doc.user) ? doc.user[0] : doc.user;
            const docName = docUser?.full_name || docUser?.email || 'Profissional';

            return {
                doctor_id: doc.id,
                doctor_name: docName,
                specialty: doc.specialty || 'Não informada',
                total_atendimentos,
                total_faltas,
                taxa_noshow,
                receita_total,
                receita_particular,
                receita_convenio,
                ticket_medio,
                repasse_calculado
            };
        });

        // Ordenar por maior número de atendimentos / receita
        results.sort((a, b) => b.total_atendimentos - a.total_atendimentos || b.repasse_calculado - a.repasse_calculado);

        // Sumarização global (Apenas se for CLINIC_ADMIN, caso contrário null)
        let globalSummary = null;
        if (profile.role === 'CLINIC_ADMIN' || profile.role === 'SUPER_ADMIN') {
            const totalRepasse = results.reduce((sum, r) => sum + r.repasse_calculado, 0);
            globalSummary = {
                total_atendimentos: results.reduce((sum, r) => sum + r.total_atendimentos, 0),
                receita_total: results.reduce((sum, r) => sum + r.receita_total, 0),
                total_repasse: totalRepasse,
                ticket_medio_geral: 0
            };
            if (globalSummary.total_atendimentos > 0) {
                globalSummary.ticket_medio_geral = globalSummary.receita_total / globalSummary.total_atendimentos;
            }
        }

        return NextResponse.json({
            success: true,
            data: results,
            summary: globalSummary
        });

    } catch (error: any) {
        request.log.error('financial/producao', { error: error instanceof Error ? error.message : String(error) })
        console.error('[FinancialProducao] Erro:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
})
