'use client'

import React from 'react'
import {
    ResponsiveContainer,
    RadarChart,
    PolarGrid,
    PolarAngleAxis,
    PolarRadiusAxis,
    Radar,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
} from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { BarChart3, Compass, TrendingUp } from 'lucide-react'
import type { DomainComparisonPoint, DomainSummaryRow, LevelSummaryRow } from '@/lib/assessments/types'

interface AssessmentChartsProps {
    currentLabel: string
    baselineLabel?: string | null
    hasComparison: boolean
    domainSummary: DomainSummaryRow[]
    levelSummary: LevelSummaryRow[]
    comparisonData: DomainComparisonPoint[]
}

export function AssessmentCharts({
    currentLabel,
    baselineLabel,
    hasComparison,
    domainSummary,
    levelSummary,
    comparisonData,
}: AssessmentChartsProps) {
    const chartRows = hasComparison
        ? comparisonData.map((row) => ({
              domain: row.shortLabel,
              fullDomain: row.domainLabel,
              baseline: row.baselineAcquiredPct,
              current: row.currentAcquiredPct,
              delta: row.deltaAcquiredPct,
          }))
        : domainSummary.map((row) => ({
              domain: row.shortLabel,
              fullDomain: row.domainLabel,
              acquired: row.acquiredPct,
              emerging: row.emergingPct,
              progressIndex: row.progressIndexPct,
          }))

    const hasAnyEvaluated = domainSummary.some((d) => d.evaluatedItems > 0)

    if (!hasAnyEvaluated) {
        return (
            <Card className="border-border bg-card shadow-xs">
                <CardContent className="py-10 text-center space-y-2">
                    <Compass className="w-8 h-8 text-muted-foreground mx-auto" />
                    <p className="text-sm font-semibold text-foreground">
                        Nenhum item pontuado neste ciclo ainda
                    </p>
                    <p className="text-xs text-muted-foreground max-w-md mx-auto">
                        Abra a aba Checklist de Pontuação ao lado e marque as habilidades como Adquirido (+), Parcial (+/-) ou Não Adquirido (-) para gerar automaticamente o gráfico radar e as barras comparativas por domínio.
                    </p>
                </CardContent>
            </Card>
        )
    }

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {/* 1. Grafico Radar por Dominio */}
                <Card className="border-border bg-card shadow-xs">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
                            <Compass className="w-4 h-4 text-[#155E4B]" />
                            Perfil Desenvolvimental por Domínio (Radar)
                        </CardTitle>
                        <CardDescription className="text-xs">
                            {hasComparison
                                ? `Sobreposição automática: ${baselineLabel || 'Avaliação Anterior'} vs ${currentLabel} (% adquirido)`
                                : `Percentual de domínio pleno (+) e índice evolutivo no ciclo ${currentLabel}`}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-2">
                        <div className="w-full h-[320px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <RadarChart cx="50%" cy="50%" outerRadius="72%" data={chartRows}>
                                    <PolarGrid stroke="#CBD5E1" />
                                    <PolarAngleAxis
                                        dataKey="domain"
                                        tick={{ fill: '#334155', fontSize: 11 }}
                                    />
                                    <PolarRadiusAxis
                                        angle={30}
                                        domain={[0, 100]}
                                        tick={{ fill: '#64748B', fontSize: 10 }}
                                        tickFormatter={(v) => `${v}%`}
                                    />
                                    {hasComparison ? (
                                        <>
                                            <Radar
                                                name={baselineLabel || 'Linha de Base'}
                                                dataKey="baseline"
                                                stroke="#64748B"
                                                fill="#94A3B8"
                                                fillOpacity={0.22}
                                                strokeWidth={2}
                                            />
                                            <Radar
                                                name={currentLabel}
                                                dataKey="current"
                                                stroke="#155E4B"
                                                fill="#155E4B"
                                                fillOpacity={0.35}
                                                strokeWidth={2.5}
                                            />
                                        </>
                                    ) : (
                                        <>
                                            <Radar
                                                name="Índice Evolutivo (+ e +/-)"
                                                dataKey="progressIndex"
                                                stroke="#0369A1"
                                                fill="#0EA5E9"
                                                fillOpacity={0.18}
                                                strokeWidth={2}
                                            />
                                            <Radar
                                                name="Adquirido Pleno (+)"
                                                dataKey="acquired"
                                                stroke="#155E4B"
                                                fill="#155E4B"
                                                fillOpacity={0.35}
                                                strokeWidth={2.5}
                                            />
                                        </>
                                    )}
                                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                                    <Tooltip
                                        formatter={(value: any) => [`${value}%`, '']}
                                        labelFormatter={(_, payload) =>
                                            payload?.[0]?.payload?.fullDomain || ''
                                        }
                                    />
                                </RadarChart>
                            </ResponsiveContainer>
                        </div>
                    </CardContent>
                </Card>

                {/* 2. Grafico de Barras Comparativo */}
                <Card className="border-border bg-card shadow-xs">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
                            <BarChart3 className="w-4 h-4 text-[#155E4B]" />
                            {hasComparison
                                ? 'Comparativo Antes e Depois por Domínio'
                                : 'Distribuição Adquirido (+) vs Em Emergência (+/-)'}
                        </CardTitle>
                        <CardDescription className="text-xs">
                            {hasComparison
                                ? 'Evolução percentual de habilidades adquiridas em cada área avaliada'
                                : 'Habilidades em emergência (+/-) são candidatas prioritárias para o próximo ciclo'}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-2">
                        <div className="w-full h-[320px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={chartRows}
                                    margin={{ top: 10, right: 16, left: -12, bottom: 38 }}
                                >
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                                    <XAxis
                                        dataKey="domain"
                                        tick={{ fill: '#334155', fontSize: 10 }}
                                        angle={-25}
                                        textAnchor="end"
                                        interval={0}
                                        height={56}
                                    />
                                    <YAxis
                                        domain={[0, 100]}
                                        tick={{ fill: '#64748B', fontSize: 11 }}
                                        tickFormatter={(v) => `${v}%`}
                                    />
                                    <Tooltip
                                        formatter={(value: any) => [`${value}%`, '']}
                                        labelFormatter={(_, payload) =>
                                            payload?.[0]?.payload?.fullDomain || ''
                                        }
                                    />
                                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
                                    {hasComparison ? (
                                        <>
                                            <Bar
                                                dataKey="baseline"
                                                name={baselineLabel || 'Linha de Base'}
                                                fill="#94A3B8"
                                                radius={[4, 4, 0, 0]}
                                            />
                                            <Bar
                                                dataKey="current"
                                                name={currentLabel}
                                                fill="#155E4B"
                                                radius={[4, 4, 0, 0]}
                                            />
                                        </>
                                    ) : (
                                        <>
                                            <Bar
                                                dataKey="acquired"
                                                name="Adquirido (+)"
                                                fill="#155E4B"
                                                radius={[4, 4, 0, 0]}
                                            />
                                            <Bar
                                                dataKey="emerging"
                                                name="Em Emergência (+/-)"
                                                fill="#D97706"
                                                radius={[4, 4, 0, 0]}
                                            />
                                        </>
                                    )}
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* 3. Progresso por Nivel Desenvolvimental */}
            {levelSummary.length > 0 && (
                <Card className="border-border bg-card shadow-xs">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
                            <TrendingUp className="w-4 h-4 text-[#155E4B]" />
                            Resumo por Nível Desenvolvimental
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            {levelSummary.map((lvl) => (
                                <div
                                    key={lvl.level}
                                    className="rounded-lg border border-border bg-[#FAFAF8] dark:bg-slate-900/40 p-3.5 space-y-2"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <div>
                                            <p className="text-xs font-semibold text-foreground">{lvl.label}</p>
                                            {lvl.ageRange && (
                                                <p className="text-[11px] text-muted-foreground">{lvl.ageRange}</p>
                                            )}
                                        </div>
                                        <span className="text-base font-bold text-[#155E4B] tabular-nums">
                                            {lvl.acquiredPct}%
                                        </span>
                                    </div>
                                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
                                        <div
                                            className="h-full bg-[#155E4B]"
                                            style={{ width: `${Math.min(100, lvl.acquiredPct)}%` }}
                                        />
                                        <div
                                            className="h-full bg-amber-500"
                                            style={{
                                                width: `${Math.min(
                                                    100 - lvl.acquiredPct,
                                                    lvl.emergingPct
                                                )}%`,
                                            }}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                                        <span>+ {lvl.acquiredCount}</span>
                                        <span>+/- {lvl.emergingCount}</span>
                                        <span>- {lvl.notAcquiredCount}</span>
                                        <span>({lvl.evaluatedItems}/{lvl.totalItems})</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* 4. Tabela Detalhada por Dominio (com Delta quando ha comparacao) */}
            <Card className="border-border bg-card shadow-xs">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold text-foreground">
                        Detalhamento Quantitativo por Domínio
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                            <thead className="bg-muted/50 border-y border-border text-muted-foreground">
                                <tr>
                                    <th className="text-left font-medium px-4 py-2.5">Domínio</th>
                                    <th className="text-right font-medium px-3 py-2.5">Avaliados</th>
                                    <th className="text-right font-medium px-3 py-2.5">Adquirido (+)</th>
                                    <th className="text-right font-medium px-3 py-2.5">Parcial (+/-)</th>
                                    <th className="text-right font-medium px-3 py-2.5">Não Adq. (-)</th>
                                    <th className="text-right font-medium px-3 py-2.5">% Domínio</th>
                                    {hasComparison && (
                                        <th className="text-right font-medium px-4 py-2.5">Evolução</th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {domainSummary.map((row) => {
                                    const comp = comparisonData.find((c) => c.domainId === row.domainId)
                                    const delta = comp?.deltaAcquiredPct ?? 0
                                    return (
                                        <tr key={row.domainId} className="hover:bg-muted/20">
                                            <td className="px-4 py-2.5 font-medium text-foreground">
                                                {row.domainLabel}
                                            </td>
                                            <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                                                {row.evaluatedItems}/{row.totalItems}
                                            </td>
                                            <td className="px-3 py-2.5 text-right tabular-nums font-medium text-[#155E4B]">
                                                {row.acquiredCount}
                                            </td>
                                            <td className="px-3 py-2.5 text-right tabular-nums text-amber-700">
                                                {row.emergingCount}
                                            </td>
                                            <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                                                {row.notAcquiredCount}
                                            </td>
                                            <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-foreground">
                                                {row.acquiredPct}%
                                            </td>
                                            {hasComparison && (
                                                <td className="px-4 py-2.5 text-right tabular-nums">
                                                    <Badge
                                                        variant="outline"
                                                        className={
                                                            delta > 0
                                                                ? 'bg-[#E6F2EE] text-[#114D3E] border-[#B7DDD0] text-[10px]'
                                                                : delta < 0
                                                                  ? 'bg-rose-50 text-rose-800 border-rose-200 text-[10px]'
                                                                  : 'bg-slate-50 text-slate-600 border-slate-200 text-[10px]'
                                                        }
                                                    >
                                                        {delta > 0 ? `+${delta} p.p.` : `${delta} p.p.`}
                                                    </Badge>
                                                </td>
                                            )}
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
