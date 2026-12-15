'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, Copy, RotateCcw } from 'lucide-react'

const DEFAULTS = {
    monthlySessions: 420,
    avgTicket: 150,
    insuranceShare: 60,
    glosaRate: 8,
    noShowRate: 11,
}

function formatBRL(value: number): string {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
        maximumFractionDigits: 0,
    }).format(Math.max(0, Math.round(value)))
}

export function GlosasFaltasCalculator() {
    const [monthlySessions, setMonthlySessions] = useState(DEFAULTS.monthlySessions)
    const [avgTicket, setAvgTicket] = useState(DEFAULTS.avgTicket)
    const [insuranceShare, setInsuranceShare] = useState(DEFAULTS.insuranceShare)
    const [glosaRate, setGlosaRate] = useState(DEFAULTS.glosaRate)
    const [noShowRate, setNoShowRate] = useState(DEFAULTS.noShowRate)
    const [copied, setCopied] = useState(false)

    const metrics = useMemo(() => {
        const grossMonthlyRevenue = monthlySessions * avgTicket
        const insuranceRevenue = grossMonthlyRevenue * (insuranceShare / 100)
        const monthlyGlosaLoss = insuranceRevenue * (glosaRate / 100)
        const monthlyNoShowLoss = grossMonthlyRevenue * (noShowRate / 100)
        const totalMonthlyLoss = monthlyGlosaLoss + monthlyNoShowLoss
        const totalAnnualLoss = totalMonthlyLoss * 12

        // Estimativa conservadora com Escudo Anti-Glosa + Biometria + Confirmação WhatsApp
        const recoverableGlosa = monthlyGlosaLoss * 0.78
        const recoverableNoShow = monthlyNoShowLoss * 0.45
        const estimatedAnnualRecovery = (recoverableGlosa + recoverableNoShow) * 12

        return {
            grossMonthlyRevenue,
            insuranceRevenue,
            monthlyGlosaLoss,
            monthlyNoShowLoss,
            totalMonthlyLoss,
            totalAnnualLoss,
            estimatedAnnualRecovery,
        }
    }, [monthlySessions, avgTicket, insuranceShare, glosaRate, noShowRate])

    const handleReset = () => {
        setMonthlySessions(DEFAULTS.monthlySessions)
        setAvgTicket(DEFAULTS.avgTicket)
        setInsuranceShare(DEFAULTS.insuranceShare)
        setGlosaRate(DEFAULTS.glosaRate)
        setNoShowRate(DEFAULTS.noShowRate)
        setCopied(false)
    }

    const handleCopySummary = async () => {
        const text = [
            'Diagnóstico de Perdas por Glosas TISS e Faltas (CliniGo)',
            `Sessões/mês: ${monthlySessions} | Valor médio: ${formatBRL(avgTicket)} | Convênios: ${insuranceShare}%`,
            `Taxa de glosa estimada: ${glosaRate}% | Taxa de faltas: ${noShowRate}%`,
            `Perda mensal com glosas TISS: ${formatBRL(metrics.monthlyGlosaLoss)}`,
            `Perda mensal com faltas sem reposição: ${formatBRL(metrics.monthlyNoShowLoss)}`,
            `Impacto anual total em risco: ${formatBRL(metrics.totalAnnualLoss)}`,
            `Potencial conservador de receita preservada/ano: ${formatBRL(metrics.estimatedAnnualRecovery)}`,
            'Simulado em: https://clinigo.app/ferramentas/calculadora-glosas-e-faltas',
        ].join('\n')

        try {
            await navigator.clipboard.writeText(text)
            setCopied(true)
            setTimeout(() => setCopied(false), 2500)
        } catch {
            setCopied(false)
        }
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Inputs */}
            <div className="lg:col-span-7 bg-white border border-[#E6E8E5] rounded-xl p-6 sm:p-7 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E6E8E5]">
                    <div>
                        <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#155E4B]">
                            PARÂMETROS DA SUA CLÍNICA
                        </p>
                        <h2 className="text-lg font-semibold text-[#0F1F1B]">
                            Ajuste os números reais da sua operação
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={handleReset}
                        className="min-h-[40px] px-3.5 rounded-md border border-[#E6E8E5] hover:bg-[#F2F5F3] text-xs font-medium text-[#4B5B56] hover:text-[#0F1F1B] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restaurar padrão
                    </button>
                </div>

                {/* Sessões por mês */}
                <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                        <label htmlFor="calc-sessions" className="text-sm font-medium text-[#0F1F1B]">
                            Sessões realizadas por mês
                        </label>
                        <input
                            id="calc-sessions"
                            type="number"
                            min={20}
                            max={15000}
                            step={10}
                            value={monthlySessions}
                            onChange={(e) => setMonthlySessions(Math.max(0, Number(e.target.value) || 0))}
                            className="w-28 min-h-[40px] px-3 rounded-md border border-[#E6E8E5] bg-[#FAFAF8] text-right font-tech-mono text-sm font-semibold text-[#0F1F1B] focus:outline-none focus:ring-2 focus:ring-[#155E4B]"
                        />
                    </div>
                    <input
                        type="range"
                        aria-label="Controle deslizante de sessões por mês"
                        min={40}
                        max={3000}
                        step={20}
                        value={Math.min(3000, monthlySessions)}
                        onChange={(e) => setMonthlySessions(Number(e.target.value))}
                        className="w-full accent-[#155E4B] cursor-pointer"
                    />
                    <div className="flex justify-between text-[11px] text-[#4B5B56] mt-1 font-tech-mono">
                        <span>40 sessões</span>
                        <span>3.000+ sessões</span>
                    </div>
                </div>

                {/* Valor médio por sessão */}
                <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                        <label htmlFor="calc-ticket" className="text-sm font-medium text-[#0F1F1B]">
                            Valor médio por sessão (R$)
                        </label>
                        <input
                            id="calc-ticket"
                            type="number"
                            min={30}
                            max={1500}
                            step={5}
                            value={avgTicket}
                            onChange={(e) => setAvgTicket(Math.max(0, Number(e.target.value) || 0))}
                            className="w-28 min-h-[40px] px-3 rounded-md border border-[#E6E8E5] bg-[#FAFAF8] text-right font-tech-mono text-sm font-semibold text-[#0F1F1B] focus:outline-none focus:ring-2 focus:ring-[#155E4B]"
                        />
                    </div>
                    <input
                        type="range"
                        aria-label="Controle deslizante de valor médio por sessão"
                        min={50}
                        max={450}
                        step={10}
                        value={Math.min(450, avgTicket)}
                        onChange={(e) => setAvgTicket(Number(e.target.value))}
                        className="w-full accent-[#155E4B] cursor-pointer"
                    />
                    <div className="flex justify-between text-[11px] text-[#4B5B56] mt-1 font-tech-mono">
                        <span>R$ 50</span>
                        <span>R$ 450+</span>
                    </div>
                </div>

                {/* Percentual de convênios */}
                <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                        <label htmlFor="calc-insurance" className="text-sm font-medium text-[#0F1F1B]">
                            Parcela de atendimentos via convênio TISS (%)
                        </label>
                        <span className="font-tech-mono text-sm font-semibold text-[#155E4B] bg-[#E6F2EE] px-2.5 py-1 rounded-md">
                            {insuranceShare}%
                        </span>
                    </div>
                    <input
                        id="calc-insurance"
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={insuranceShare}
                        onChange={(e) => setInsuranceShare(Number(e.target.value))}
                        className="w-full accent-[#155E4B] cursor-pointer"
                    />
                    <div className="flex justify-between text-[11px] text-[#4B5B56] mt-1 font-tech-mono">
                        <span>0% (100% particular)</span>
                        <span>100% convênios</span>
                    </div>
                </div>

                {/* Taxa de glosa */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-[#E6E8E5]">
                    <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                            <label htmlFor="calc-glosa" className="text-sm font-medium text-[#0F1F1B]">
                                Taxa de glosa TISS (%)
                            </label>
                            <span className="font-tech-mono text-xs font-semibold text-[#0F1F1B] bg-[#FAFAF8] border border-[#E6E8E5] px-2 py-0.5 rounded">
                                {glosaRate}%
                            </span>
                        </div>
                        <input
                            id="calc-glosa"
                            type="range"
                            min={0}
                            max={25}
                            step={0.5}
                            value={glosaRate}
                            onChange={(e) => setGlosaRate(Number(e.target.value))}
                            className="w-full accent-[#155E4B] cursor-pointer"
                        />
                        <p className="text-xs text-[#4B5B56] mt-1">
                            Média de mercado sem conferência prévia: 6% a 12%.
                        </p>
                    </div>

                    <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                            <label htmlFor="calc-noshow" className="text-sm font-medium text-[#0F1F1B]">
                                Taxa de faltas não repostas (%)
                            </label>
                            <span className="font-tech-mono text-xs font-semibold text-[#0F1F1B] bg-[#FAFAF8] border border-[#E6E8E5] px-2 py-0.5 rounded">
                                {noShowRate}%
                            </span>
                        </div>
                        <input
                            id="calc-noshow"
                            type="range"
                            min={0}
                            max={30}
                            step={1}
                            value={noShowRate}
                            onChange={(e) => setNoShowRate(Number(e.target.value))}
                            className="w-full accent-[#155E4B] cursor-pointer"
                        />
                        <p className="text-xs text-[#4B5B56] mt-1">
                            Média sem lembrete automático e fila de espera: 10% a 15%.
                        </p>
                    </div>
                </div>
            </div>

            {/* Resultado */}
            <div className="lg:col-span-5 bg-[#0D1F1B] text-white rounded-xl p-6 sm:p-7 border border-[#1D3831] space-y-5">
                <div>
                    <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9ED3C2] mb-1">
                        IMPACTO FINANCEIRO ESTIMADO
                    </p>
                    <p className="text-xs text-white/75">
                        Receita bruta estimada: {formatBRL(metrics.grossMonthlyRevenue)}/mês
                    </p>
                </div>

                <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                    <p className="text-xs text-white/75 mb-1">Receita anual em risco (glosas + faltas)</p>
                    <p className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
                        {formatBRL(metrics.totalAnnualLoss)}
                        <span className="text-sm font-normal text-white/70"> /ano</span>
                    </p>
                    <p className="text-xs text-[#9ED3C2] mt-1.5 font-tech-mono">
                        Equivalente a {formatBRL(metrics.totalMonthlyLoss)} perdidos todos os meses
                    </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div className="bg-white/5 border border-white/10 rounded-lg p-3.5">
                        <p className="text-[11px] text-white/70 mb-1">Perda mensal TISS</p>
                        <p className="text-lg font-semibold text-white">{formatBRL(metrics.monthlyGlosaLoss)}</p>
                    </div>
                    <div className="bg-white/5 border border-white/10 rounded-lg p-3.5">
                        <p className="text-[11px] text-white/70 mb-1">Perda mensal faltas</p>
                        <p className="text-lg font-semibold text-white">{formatBRL(metrics.monthlyNoShowLoss)}</p>
                    </div>
                </div>

                <div className="bg-[#155E4B]/30 border border-[#9ED3C2]/30 rounded-lg p-4">
                    <p className="font-tech-mono text-[11px] uppercase tracking-[0.12em] text-[#9ED3C2] mb-1">
                        POTENCIAL CONSERVADOR DE RECUPERAÇÃO
                    </p>
                    <p className="text-2xl font-semibold text-white">
                        {formatBRL(metrics.estimatedAnnualRecovery)}
                        <span className="text-xs font-normal text-white/80"> preservados/ano</span>
                    </p>
                    <p className="text-xs text-white/80 mt-1.5 leading-relaxed">
                        Considerando redução de 78% nas glosas com Escudo Anti-Glosa e biometria facial e redução de 45% nas faltas com confirmação no WhatsApp.
                    </p>
                </div>

                <div className="flex flex-col gap-2.5 pt-1">
                    <Link
                        href="/trial"
                        className="min-h-[44px] px-5 rounded-md bg-[#155E4B] hover:bg-[#1B735C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                        Estancar essas perdas no teste grátis (7 dias)
                        <ArrowRight className="w-4 h-4" />
                    </Link>
                    <button
                        type="button"
                        onClick={handleCopySummary}
                        className="min-h-[44px] px-4 rounded-md border border-white/20 hover:bg-white/10 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                        {copied ? <Check className="w-4 h-4 text-[#9ED3C2]" /> : <Copy className="w-4 h-4" />}
                        {copied ? 'Resumo copiado' : 'Copiar diagnóstico para diretoria'}
                    </button>
                </div>
            </div>
        </div>
    )
}
