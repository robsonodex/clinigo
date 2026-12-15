'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import {
    Activity,
    FileSignature,
    CreditCard,
    Users,
    ArrowRight,
    ChevronDown,
    ChevronUp,
    RefreshCw,
    CheckCircle2,
    HeartHandshake,
    CalendarClock,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/lib/hooks/use-auth'

export function ClinicOperationalRadar() {
    const [showCardAlerts, setShowCardAlerts] = useState(false)
    const { clinic, profile } = useAuth()
    const effectiveClinicId = clinic?.id || profile?.clinic_id || null

    const { data, isLoading, isFetching, refetch } = useQuery({
        queryKey: ['dashboard-operational-radar', effectiveClinicId],
        enabled: Boolean(effectiveClinicId),
        queryFn: async ({ signal }) => {
            const res = await fetch('/api/dashboard/operational-alerts', { signal })
            if (!res.ok) return null
            const json = await res.json()
            return json.success ? json.data : null
        },
        staleTime: 1000 * 60 * 3,
    })

    if (isLoading || !data) {
        return null
    }

    const cardAlerts: any[] = Array.isArray(data.insurance_card_alerts) ? data.insurance_card_alerts : []
    const familyChurnAlerts: any[] = Array.isArray(data.family_churn_alerts)
        ? data.family_churn_alerts
        : []
    const reassessmentAlerts: any[] = Array.isArray(data.reassessment_alerts)
        ? data.reassessment_alerts
        : []

    return (
        <Card className="border-border bg-card shadow-xs">
            <CardHeader className="pb-3 border-b border-border/60">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <CardTitle className="text-base font-semibold flex items-center gap-2 text-foreground">
                            <Activity className="w-4 h-4 text-[#155E4B]" />
                            Radar Operacional da Clínica
                        </CardTitle>
                        <CardDescription className="text-xs mt-0.5">
                            Ações práticas para acelerar faturamento, manter carteirinhas em dia antes da sessão e preencher janelas com a fila de espera.
                        </CardDescription>
                    </div>

                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => refetch()}
                        disabled={isFetching}
                        className="h-8 px-2.5 text-xs gap-1 self-start sm:self-auto"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
                        Atualizar
                    </Button>
                </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {/* 1. Evoluções para assinar (30 dias) */}
                    <div className="rounded-lg border border-border bg-[#FAFAF8] p-4 flex flex-col justify-between gap-3">
                        <div>
                            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                                <span>Evoluções para Assinar (30d)</span>
                                <FileSignature className="w-4 h-4 text-[#155E4B]" />
                            </div>
                            <p className="mt-1.5 text-2xl font-bold text-foreground tabular-nums">
                                {data.pending_evolutions_30d}
                            </p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                                em {data.completed_sessions_30d} atendimentos concluídos
                            </p>
                        </div>

                        <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="h-8 w-full justify-between text-xs bg-white"
                        >
                            <Link href="/dashboard/terapia/conformidade-evolucao">
                                <span>Ver conformidade</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                        </Button>
                    </div>

                    {/* 2. Semáforo de Carteirinhas (próximos 7 dias) */}
                    <div className="rounded-lg border border-border bg-[#FAFAF8] p-4 flex flex-col justify-between gap-3">
                        <div>
                            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                                <span>Carteirinhas (Próximos 7 dias)</span>
                                <CreditCard className="w-4 h-4 text-[#155E4B]" />
                            </div>
                            <div className="mt-1.5 flex items-center gap-2">
                                <p className="text-2xl font-bold text-foreground tabular-nums">
                                    {data.insurance_card_alerts_count}
                                </p>
                                {data.insurance_card_alerts_count === 0 ? (
                                    <Badge className="bg-[#E6F2EE] text-[#114D3E] hover:bg-[#E6F2EE] text-[10px] gap-1">
                                        <CheckCircle2 className="w-3 h-3" />
                                        Tudo em dia
                                    </Badge>
                                ) : (
                                    <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100 text-[10px]">
                                        Revisar antes da sessão
                                    </Badge>
                                )}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                                Vencidas, vencendo em 30d ou sem número
                            </p>
                        </div>

                        {cardAlerts.length > 0 ? (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setShowCardAlerts((v) => !v)}
                                className="h-8 w-full justify-between text-xs bg-white"
                            >
                                <span>{showCardAlerts ? 'Ocultar pacientes' : 'Listar pacientes'}</span>
                                {showCardAlerts ? (
                                    <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                )}
                            </Button>
                        ) : (
                            <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="h-8 w-full justify-between text-xs bg-white"
                            >
                                <Link href="/dashboard/tiss">
                                    <span>Abrir módulo TISS</span>
                                    <ArrowRight className="w-3.5 h-3.5" />
                                </Link>
                            </Button>
                        )}
                    </div>

                    {/* 3. Fila de Espera Ativa */}
                    <div className="rounded-lg border border-border bg-[#FAFAF8] p-4 flex flex-col justify-between gap-3">
                        <div>
                            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                                <span>Fila de Espera Ativa</span>
                                <Users className="w-4 h-4 text-[#155E4B]" />
                            </div>
                            <p className="mt-1.5 text-2xl font-bold text-foreground tabular-nums">
                                {data.waiting_list_active_count}
                            </p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                                Pacientes prontos para encaixe em janelas livres
                            </p>
                        </div>

                        <Button
                            asChild
                            variant="outline"
                            size="sm"
                            className="h-8 w-full justify-between text-xs bg-white"
                        >
                            <Link href="/dashboard/terapia/fila-espera">
                                <span>Abrir fila de espera</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                        </Button>
                    </div>
                </div>

                {/* Alerta de Reavaliações Clínicas (Denver/ESDM, Fono, Psico, Psicopedagogia) */}
                {reassessmentAlerts.length > 0 && (
                    <div className="rounded-lg border border-border border-l-2 border-l-amber-500 bg-muted/20 p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                                <CalendarClock className="w-3.5 h-3.5 text-primary" />
                                Controle de Reavaliações Clínicas ({reassessmentAlerts.length})
                            </p>
                            <span className="text-[11px] text-muted-foreground">
                                Vencidas ou nos próximos 15 dias
                            </span>
                        </div>
                        <div className="divide-y divide-border rounded-md border border-border bg-card overflow-hidden">
                            {reassessmentAlerts.map((alert: any) => (
                                <Link
                                    key={alert.assessment_id}
                                    href={`/dashboard/pacientes/${alert.patient_id}?tab=assessments`}
                                    prefetch={false}
                                    className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-muted/30 transition-colors group"
                                >
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-medium text-foreground group-hover:text-primary group-hover:underline">
                                                {alert.patient_name}
                                            </span>
                                            <Badge
                                                variant="outline"
                                                className={
                                                    alert.status === 'atrasada'
                                                        ? 'bg-rose-50 text-rose-700 border-rose-200/80 text-[11px] font-medium'
                                                        : 'bg-amber-50 text-amber-800 border-amber-200/80 text-[11px] font-medium'
                                                }
                                            >
                                                {alert.label}
                                            </Badge>
                                        </div>
                                        <p className="text-[11px] text-muted-foreground mt-0.5 truncate tabular-nums">
                                            {alert.protocol_name} · Última avaliação há {alert.days_since_last} dia(s) · Prevista: {String(alert.next_reassessment_date || '').split('-').reverse().join('/')}
                                        </p>
                                    </div>
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-primary shrink-0 whitespace-nowrap">
                                        Reavaliar
                                        <ArrowRight className="w-3.5 h-3.5" />
                                    </span>
                                </Link>
                            ))}
                        </div>
                    </div>
                )}

                {/* Alerta Silencioso Anti-Churn — Termômetro da Família (confiança <= 2/5) */}
                {familyChurnAlerts.length > 0 && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-rose-900 flex items-center gap-1.5">
                                <HeartHandshake className="w-4 h-4 text-rose-700" />
                                Atenção Preventiva de Retenção — Termômetro da Família ({familyChurnAlerts.length})
                            </p>
                            <Badge variant="outline" className="bg-white border-rose-200 text-rose-800 text-[10px]">
                                Contato da coordenação recomendado
                            </Badge>
                        </div>
                        <div className="space-y-1.5">
                            {familyChurnAlerts.map((alert: any) => (
                                <div
                                    key={alert.patient_id}
                                    className="rounded-md border border-rose-200/80 bg-white px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                                >
                                    <div className="min-w-0">
                                        <span className="font-semibold text-foreground mr-2">
                                            {alert.patient_name}
                                        </span>
                                        <Badge variant="outline" className="bg-rose-50 text-rose-800 border-rose-200 text-[10px]">
                                            Confiança {alert.confidence_score}/5
                                        </Badge>
                                        <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                                            {alert.note}
                                        </p>
                                    </div>
                                    <Button asChild variant="outline" size="sm" className="h-7 px-2.5 text-[11px] shrink-0">
                                        <Link href={`/dashboard/pacientes/${alert.patient_id}`}>
                                            Abrir ficha
                                        </Link>
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Lista expansível de pacientes com carteirinha para regularizar antes da sessão */}
                {showCardAlerts && cardAlerts.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-white divide-y divide-border overflow-hidden">
                        {cardAlerts.map((alert: any) => (
                            <div
                                key={alert.patient_id}
                                className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-semibold text-foreground">
                                        {alert.patient_name}
                                    </span>
                                    <Badge
                                        variant="outline"
                                        className={
                                            alert.issue_type === 'expired'
                                                ? 'bg-rose-50 text-rose-800 border-rose-200 text-[10px]'
                                                : 'bg-amber-50 text-amber-800 border-amber-200 text-[10px]'
                                        }
                                    >
                                        {alert.issue_label}
                                    </Badge>
                                    <span className="text-[11px] text-muted-foreground">
                                        Sessão em {alert.appointment_date.split('-').reverse().join('/')}
                                    </span>
                                </div>
                                <Button
                                    asChild
                                    variant="outline"
                                    size="sm"
                                    className="h-7 px-2.5 text-[11px] self-start sm:self-auto"
                                >
                                    <Link href={`/dashboard/pacientes/${alert.patient_id}`}>
                                        Abrir ficha
                                    </Link>
                                </Button>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    )
}

