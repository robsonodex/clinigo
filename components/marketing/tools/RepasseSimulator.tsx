'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, Copy, Plus, RotateCcw, Trash2 } from 'lucide-react'

interface ProfessionalRow {
    id: string
    name: string
    specialty: string
    sessionsPerMonth: number
    ticket: number
    ruleType: 'percent' | 'fixed'
    ruleValue: number
}

const INITIAL_ROWS: ProfessionalRow[] = [
    {
        id: 'row-1',
        name: 'Psicologia / Supervisão ABA',
        specialty: 'Psicologia (CRP)',
        sessionsPerMonth: 90,
        ticket: 180,
        ruleType: 'percent',
        ruleValue: 60,
    },
    {
        id: 'row-2',
        name: 'Fonoaudiologia Clínica',
        specialty: 'Fonoaudiologia (CRFa)',
        sessionsPerMonth: 80,
        ticket: 150,
        ruleType: 'percent',
        ruleValue: 55,
    },
    {
        id: 'row-3',
        name: 'Aplicação ABA / Terapia Ocupacional',
        specialty: 'Terapia Ocupacional',
        sessionsPerMonth: 110,
        ticket: 130,
        ruleType: 'fixed',
        ruleValue: 65,
    },
]

function formatBRL(value: number): string {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(Math.max(0, value))
}

export function RepasseSimulator() {
    const [rows, setRows] = useState<ProfessionalRow[]>(INITIAL_ROWS)
    const [taxPercent, setTaxPercent] = useState(6)
    const [copied, setCopied] = useState(false)

    const calculated = useMemo(() => {
        const detailed = rows.map((row) => {
            const gross = row.sessionsPerMonth * row.ticket
            const payout =
                row.ruleType === 'percent'
                    ? gross * (Math.min(100, Math.max(0, row.ruleValue)) / 100)
                    : row.sessionsPerMonth * Math.max(0, row.ruleValue)
            const tax = gross * (taxPercent / 100)
            const clinicNet = gross - payout - tax
            const marginPct = gross > 0 ? (clinicNet / gross) * 100 : 0
            return { ...row, gross, payout, tax, clinicNet, marginPct }
        })

        const totals = detailed.reduce(
            (acc, item) => ({
                sessions: acc.sessions + item.sessionsPerMonth,
                gross: acc.gross + item.gross,
                payout: acc.payout + item.payout,
                tax: acc.tax + item.tax,
                clinicNet: acc.clinicNet + item.clinicNet,
            }),
            { sessions: 0, gross: 0, payout: 0, tax: 0, clinicNet: 0 }
        )

        const totalMarginPct = totals.gross > 0 ? (totals.clinicNet / totals.gross) * 100 : 0
        return { detailed, totals, totalMarginPct }
    }, [rows, taxPercent])

    const updateRow = <K extends keyof ProfessionalRow>(id: string, field: K, value: ProfessionalRow[K]) => {
        setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)))
    }

    const addRow = () => {
        setRows((prev) => [
            ...prev,
            {
                id: `row-${Date.now()}`,
                name: `Especialidade ${prev.length + 1}`,
                specialty: 'Psicopedagogia',
                sessionsPerMonth: 60,
                ticket: 140,
                ruleType: 'percent',
                ruleValue: 55,
            },
        ])
    }

    const removeRow = (id: string) => {
        if (rows.length <= 1) return
        setRows((prev) => prev.filter((r) => r.id !== id))
    }

    const resetAll = () => {
        setRows(INITIAL_ROWS)
        setTaxPercent(6)
        setCopied(false)
    }

    const copySummary = async () => {
        const lines = [
            'Simulação Mensal de Repasse por Terapeuta e Margem da Clínica (CliniGo)',
            `Imposto estimado sobre receita bruta: ${taxPercent}%`,
            '',
            ...calculated.detailed.map(
                (r) =>
                    `- ${r.name}: ${r.sessionsPerMonth} sessões x ${formatBRL(r.ticket)} | Repasse: ${formatBRL(r.payout)} | Margem clínica: ${formatBRL(r.clinicNet)} (${r.marginPct.toFixed(1)}%)`
            ),
            '',
            `Total de sessões/mês: ${calculated.totals.sessions}`,
            `Receita bruta mensal: ${formatBRL(calculated.totals.gross)}`,
            `Total de repasses à equipe: ${formatBRL(calculated.totals.payout)}`,
            `Margem líquida mensal da clínica (após repasse e imposto): ${formatBRL(calculated.totals.clinicNet)} (${calculated.totalMarginPct.toFixed(1)}%)`,
            'Simulado em: https://clinigo.app/ferramentas/calculadora-repasse-terapeutas',
        ].join('\n')

        try {
            await navigator.clipboard.writeText(lines)
            setCopied(true)
            setTimeout(() => setCopied(false), 2500)
        } catch {
            setCopied(false)
        }
    }

    return (
        <div className="space-y-6">
            {/* Resumo Executivo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E6E8E5] rounded-xl p-5">
                    <p className="font-tech-mono text-[11px] uppercase tracking-[0.12em] text-[#4B5B56] mb-1">
                        RECEITA BRUTA / MÊS
                    </p>
                    <p className="text-2xl font-semibold text-[#0F1F1B]">{formatBRL(calculated.totals.gross)}</p>
                    <p className="text-xs text-[#4B5B56] mt-1">{calculated.totals.sessions} sessões simuladas</p>
                </div>
                <div className="bg-white border border-[#E6E8E5] rounded-xl p-5">
                    <p className="font-tech-mono text-[11px] uppercase tracking-[0.12em] text-[#4B5B56] mb-1">
                        TOTAL DE REPASSES
                    </p>
                    <p className="text-2xl font-semibold text-[#0F1F1B]">{formatBRL(calculated.totals.payout)}</p>
                    <p className="text-xs text-[#4B5B56] mt-1">
                        {calculated.totals.gross > 0
                            ? `${((calculated.totals.payout / calculated.totals.gross) * 100).toFixed(1)}% da receita bruta`
                            : '0%'}
                    </p>
                </div>
                <div className="bg-white border border-[#E6E8E5] rounded-xl p-5">
                    <p className="font-tech-mono text-[11px] uppercase tracking-[0.12em] text-[#4B5B56] mb-1">
                        IMPOSTOS ESTIMADOS ({taxPercent}%)
                    </p>
                    <p className="text-2xl font-semibold text-[#0F1F1B]">{formatBRL(calculated.totals.tax)}</p>
                    <p className="text-xs text-[#4B5B56] mt-1">Ajustável conforme regime tributário</p>
                </div>
                <div className="bg-[#0D1F1B] text-white border border-[#1D3831] rounded-xl p-5">
                    <p className="font-tech-mono text-[11px] uppercase tracking-[0.12em] text-[#9ED3C2] mb-1">
                        MARGEM LÍQUIDA CLÍNICA
                    </p>
                    <p className="text-2xl font-semibold text-white">{formatBRL(calculated.totals.clinicNet)}</p>
                    <p className="text-xs text-[#9ED3C2] mt-1">
                        {calculated.totalMarginPct.toFixed(1)}% livre para despesas fixas e resultado
                    </p>
                </div>
            </div>

            {/* Tabela Editável */}
            <div className="bg-white border border-[#E6E8E5] rounded-xl overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-[#E6E8E5] flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#155E4B]">
                            GRADE DE REPASSES POR ESPECIALIDADE OU TERAPEUTA
                        </p>
                        <h2 className="text-lg font-semibold text-[#0F1F1B]">
                            Combine regras percentuais (%) e valores fixos (R$) por sessão
                        </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#4B5B56] bg-[#FAFAF8] border border-[#E6E8E5] rounded-md px-3 min-h-[40px]">
                            <span>Alíquota imposto (%):</span>
                            <input
                                type="number"
                                min={0}
                                max={35}
                                step={0.5}
                                value={taxPercent}
                                onChange={(e) => setTaxPercent(Math.min(35, Math.max(0, Number(e.target.value) || 0)))}
                                className="w-14 bg-white border border-[#E6E8E5] rounded px-1.5 py-0.5 text-right font-tech-mono text-xs font-semibold text-[#0F1F1B]"
                            />
                        </label>
                        <button
                            type="button"
                            onClick={addRow}
                            className="min-h-[40px] px-3.5 rounded-md bg-[#155E4B] hover:bg-[#0F493A] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            Adicionar linha
                        </button>
                        <button
                            type="button"
                            onClick={resetAll}
                            className="min-h-[40px] px-3 rounded-md border border-[#E6E8E5] hover:bg-[#F2F5F3] text-xs font-medium text-[#4B5B56] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Restaurar
                        </button>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[780px]">
                        <thead>
                            <tr className="bg-[#FAFAF8] border-b border-[#E6E8E5] text-[11px] font-tech-mono uppercase tracking-[0.08em] text-[#4B5B56]">
                                <th className="py-3 px-4">Profissional / Área</th>
                                <th className="py-3 px-3 w-28">Sessões/mês</th>
                                <th className="py-3 px-3 w-32">Valor sessão (R$)</th>
                                <th className="py-3 px-3 w-36">Modelo</th>
                                <th className="py-3 px-3 w-28">Regra</th>
                                <th className="py-3 px-4 text-right">Repasse/mês</th>
                                <th className="py-3 px-4 text-right">Margem clínica</th>
                                <th className="py-3 px-3 w-12 text-center">Ação</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6E8E5] text-sm">
                            {calculated.detailed.map((row) => (
                                <tr key={row.id}>
                                    <td className="py-3 px-4">
                                        <input
                                            type="text"
                                            aria-label="Nome do profissional ou área"
                                            value={row.name}
                                            onChange={(e) => updateRow(row.id, 'name', e.target.value)}
                                            className="w-full min-h-[38px] px-2.5 rounded-md border border-[#E6E8E5] bg-[#FAFAF8] text-sm font-medium text-[#0F1F1B] focus:outline-none focus:ring-2 focus:ring-[#155E4B]"
                                        />
                                    </td>
                                    <td className="py-3 px-3">
                                        <input
                                            type="number"
                                            aria-label="Sessões por mês"
                                            min={0}
                                            max={2000}
                                            value={row.sessionsPerMonth}
                                            onChange={(e) =>
                                                updateRow(row.id, 'sessionsPerMonth', Math.max(0, Number(e.target.value) || 0))
                                            }
                                            className="w-full min-h-[38px] px-2.5 rounded-md border border-[#E6E8E5] bg-[#FAFAF8] text-right font-tech-mono text-sm text-[#0F1F1B]"
                                        />
                                    </td>
                                    <td className="py-3 px-3">
                                        <input
                                            type="number"
                                            aria-label="Valor médio da sessão"
                                            min={0}
                                            max={2000}
                                            step={5}
                                            value={row.ticket}
                                            onChange={(e) =>
                                                updateRow(row.id, 'ticket', Math.max(0, Number(e.target.value) || 0))
                                            }
                                            className="w-full min-h-[38px] px-2.5 rounded-md border border-[#E6E8E5] bg-[#FAFAF8] text-right font-tech-mono text-sm text-[#0F1F1B]"
                                        />
                                    </td>
                                    <td className="py-3 px-3">
                                        <select
                                            aria-label="Modelo de repasse"
                                            value={row.ruleType}
                                            onChange={(e) =>
                                                updateRow(row.id, 'ruleType', e.target.value as 'percent' | 'fixed')
                                            }
                                            className="w-full min-h-[38px] px-2 rounded-md border border-[#E6E8E5] bg-[#FAFAF8] text-xs font-medium text-[#0F1F1B]"
                                        >
                                            <option value="percent">Percentual (%)</option>
                                            <option value="fixed">Fixo por sessão (R$)</option>
                                        </select>
                                    </td>
                                    <td className="py-3 px-3">
                                        <input
                                            type="number"
                                            aria-label="Valor da regra de repasse"
                                            min={0}
                                            max={row.ruleType === 'percent' ? 100 : 2000}
                                            step={1}
                                            value={row.ruleValue}
                                            onChange={(e) =>
                                                updateRow(row.id, 'ruleValue', Math.max(0, Number(e.target.value) || 0))
                                            }
                                            className="w-full min-h-[38px] px-2.5 rounded-md border border-[#E6E8E5] bg-[#FAFAF8] text-right font-tech-mono text-sm text-[#0F1F1B]"
                                        />
                                    </td>
                                    <td className="py-3 px-4 text-right font-tech-mono text-sm font-semibold text-[#0F1F1B]">
                                        {formatBRL(row.payout)}
                                    </td>
                                    <td className="py-3 px-4 text-right">
                                        <span className="font-tech-mono text-sm font-semibold text-[#155E4B] block">
                                            {formatBRL(row.clinicNet)}
                                        </span>
                                        <span className="text-[11px] text-[#4B5B56]">{row.marginPct.toFixed(1)}%</span>
                                    </td>
                                    <td className="py-3 px-3 text-center">
                                        <button
                                            type="button"
                                            disabled={rows.length <= 1}
                                            onClick={() => removeRow(row.id)}
                                            aria-label={`Remover ${row.name}`}
                                            className="min-w-[36px] min-h-[36px] rounded-md text-[#4B5B56] hover:text-red-700 hover:bg-red-50 disabled:opacity-30 inline-flex items-center justify-center transition-colors cursor-pointer"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="p-5 bg-[#FAFAF8] border-t border-[#E6E8E5] flex flex-wrap items-center justify-between gap-3">
                    <button
                        type="button"
                        onClick={copySummary}
                        className="min-h-[44px] px-4 rounded-md border border-[#E6E8E5] bg-white hover:bg-[#F2F5F3] text-sm font-medium text-[#0F1F1B] inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                        {copied ? <Check className="w-4 h-4 text-[#155E4B]" /> : <Copy className="w-4 h-4" />}
                        {copied ? 'Simulação copiada' : 'Copiar resumo da simulação'}
                    </button>

                    <Link
                        href="/trial"
                        className="min-h-[44px] px-5 rounded-md bg-[#155E4B] hover:bg-[#0F493A] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                    >
                        Automatizar repasses no CliniGo (7 dias grátis)
                        <ArrowRight className="w-4 h-4" />
                    </Link>
                </div>
            </div>
        </div>
    )
}
