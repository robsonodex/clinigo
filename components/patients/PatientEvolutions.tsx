'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
    History,
    FileText,
    Loader2,
    Activity,
    User,
    CalendarDays,
    TrendingUp,
    Plus,
    ExternalLink,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useRouter } from 'next/navigation'
import { format, formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Badge } from '@/components/ui/badge'

interface PatientEvolutionsProps {
    patientId: string
}

const SPECIALTY_URL_MAP: Record<string, { label: string; route: (patientId: string, sessionId: string) => string }> = {
    psicomotricidade: {
        label: 'Psicomotricidade',
        route: (pid) => `/dashboard/pacientes/${pid}/psicomotricidade`,
    },
    fisioterapia: {
        label: 'Fisioterapia',
        route: (pid, sid) => `/dashboard/pacientes/${pid}/planos-sessao/fisioterapia/sessao/${sid}`,
    },
    fonoaudiologia: {
        label: 'Fonoaudiologia',
        route: (pid, sid) => `/dashboard/pacientes/${pid}/planos-sessao/fonoaudiologia/sessao/${sid}`,
    },
    intervencao_precoce_aba: {
        label: 'Intervenção Precoce (ABA)',
        route: (pid, sid) => `/dashboard/pacientes/${pid}/planos-sessao/intervencao-precoce-aba/sessao/${sid}`,
    },
    psicologia: {
        label: 'Psicologia',
        route: (pid, sid) => `/dashboard/pacientes/${pid}/planos-sessao/psicologia/sessao/${sid}`,
    },
    psicopedagogia: {
        label: 'Psicopedagogia',
        route: (pid, sid) => `/dashboard/pacientes/${pid}/planos-sessao/psicopedagogia/sessao/${sid}`,
    },
    terapia_ocupacional: {
        label: 'Terapia Ocupacional',
        route: (pid, sid) => `/dashboard/pacientes/${pid}/planos-sessao/terapia-ocupacional/sessao/${sid}`,
    },
}

export function PatientEvolutions({ patientId }: PatientEvolutionsProps) {
    const [records, setRecords] = useState<any[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const supabase = createClient()
    const router = useRouter()

    useEffect(() => {
        const loadRecords = async () => {
            setIsLoading(true)

            const [
                { data: medicalData, error: medicalError },
                { data: sessionData, error: sessionError },
                { data: planosData, error: planosError },
            ] = await Promise.all([
                supabase
                    .from('medical_records')
                    .select(`
                        *,
                        appointment:appointments(appointment_date, status),
                        doctor:doctors(users(full_name), specialty)
                    `)
                    .eq('patient_id', patientId),
                supabase
                    .from('session_evolutions')
                    .select(`
                        *,
                        appointment:appointments(appointment_date, status),
                        doctor:doctors(users(full_name), specialty)
                    `)
                    .eq('patient_id', patientId),
                supabase
                    .from('planos_sessao')
                    .select(`
                        id,
                        especialidade,
                        data_sessao,
                        duracao_minutos,
                        status,
                        contexto,
                        created_at,
                        users:profissional_id(full_name)
                    `)
                    .eq('paciente_id', patientId),
            ])

            let combinedRecords: any[] = []
            const sessionAppointmentIds = new Set<string>()

            if (!sessionError && sessionData) {
                const mappedSessions = sessionData.map((r: any) => {
                    if (r.appointment_id) sessionAppointmentIds.add(r.appointment_id)
                    return {
                        ...r,
                        _type: 'session_evolution',
                        _sortDate: r.evolution_date
                            ? `${r.evolution_date}T12:00:00`
                            : r.appointment?.appointment_date
                              ? `${r.appointment.appointment_date}T12:00:00`
                              : r.created_at,
                    }
                })
                combinedRecords = [...combinedRecords, ...mappedSessions]
            }

            if (!medicalError && medicalData) {
                const mappedMedical = medicalData
                    .filter((r: any) => !r.appointment_id || !sessionAppointmentIds.has(r.appointment_id))
                    .map((r: any) => ({
                        ...r,
                        _type: 'medical_record',
                        _sortDate: r.appointment?.appointment_date
                            ? `${r.appointment.appointment_date}T12:00:00`
                            : r.created_at,
                    }))
                combinedRecords = [...combinedRecords, ...mappedMedical]
            }

            if (!planosError && planosData) {
                const mappedPlanos = planosData.map((p: any) => ({
                    ...p,
                    _type: 'plano_sessao',
                    _sortDate: p.data_sessao ? `${p.data_sessao}T12:00:00` : p.created_at,
                }))
                combinedRecords = [...combinedRecords, ...mappedPlanos]
            }

            combinedRecords.sort((a, b) => {
                const dateA = new Date(a._sortDate || a.created_at).getTime()
                const dateB = new Date(b._sortDate || b.created_at).getTime()
                return dateB - dateA
            })

            setRecords(combinedRecords)
            setIsLoading(false)
        }
        if (patientId) loadRecords()
    }, [patientId])

    const handleNewEvolution = () => {
        router.push(`/dashboard/evolucoes?patient_id=${patientId}&action=new`)
    }

    if (isLoading) {
        return (
            <Card className="rounded-xl border border-border shadow-none bg-card">
                <CardContent className="flex flex-col items-center justify-center py-12">
                    <Loader2 className="w-6 h-6 animate-spin text-primary mb-3" />
                    <p className="text-xs text-muted-foreground">Carregando histórico de evoluções...</p>
                </CardContent>
            </Card>
        )
    }

    if (records.length === 0) {
        return (
            <Card className="rounded-xl border border-dashed border-border shadow-none bg-card">
                <CardContent className="flex flex-col items-center justify-center py-12 px-4 text-center space-y-3">
                    <div className="w-11 h-11 bg-muted text-muted-foreground rounded-lg flex items-center justify-center">
                        <FileText className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                        <h3 className="text-sm font-semibold text-foreground">
                            Nenhuma evolução registrada
                        </h3>
                        <p className="text-xs text-muted-foreground max-w-md">
                            Registre a primeira evolução clínica deste paciente para construir a linha do tempo de acompanhamento.
                        </p>
                    </div>
                    <Button
                        type="button"
                        onClick={handleNewEvolution}
                        className="h-9 min-h-[44px] sm:min-h-[36px] px-4 rounded-md bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-medium gap-1.5 shadow-none"
                    >
                        <Plus className="w-3.5 h-3.5" />
                        Nova Evolução
                    </Button>
                </CardContent>
            </Card>
        )
    }

    const lastSessionDate = records[0]?._sortDate ? new Date(records[0]._sortDate) : null
    const firstSessionDate = records[records.length - 1]?._sortDate
        ? new Date(records[records.length - 1]._sortDate)
        : null

    return (
        <div className="space-y-4">
            {/* Resumo Sobrio */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Card className="rounded-xl bg-card border border-border shadow-none">
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                        <div>
                            <p className="text-xs text-muted-foreground font-medium">Registros Clínicos</p>
                            <h4 className="text-2xl font-semibold text-foreground tabular-nums mt-1">
                                {records.length}
                            </h4>
                        </div>
                        <Activity className="w-4 h-4 text-primary shrink-0" />
                    </CardContent>
                </Card>
                <Card className="rounded-xl bg-card border border-border shadow-none">
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                        <div>
                            <p className="text-xs text-muted-foreground font-medium">Início do Acompanhamento</p>
                            <h4 className="text-base font-semibold text-foreground mt-1 capitalize">
                                {firstSessionDate && !isNaN(firstSessionDate.getTime())
                                    ? format(firstSessionDate, 'MMM yyyy', { locale: ptBR })
                                    : '—'}
                            </h4>
                        </div>
                        <TrendingUp className="w-4 h-4 text-muted-foreground shrink-0" />
                    </CardContent>
                </Card>
                <Card className="rounded-xl bg-card border border-border shadow-none">
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                        <div>
                            <p className="text-xs text-muted-foreground font-medium">Último Registro</p>
                            <h4 className="text-base font-semibold text-foreground mt-1">
                                {lastSessionDate && !isNaN(lastSessionDate.getTime())
                                    ? formatDistanceToNow(lastSessionDate, { addSuffix: true, locale: ptBR })
                                    : '—'}
                            </h4>
                        </div>
                        <CalendarDays className="w-4 h-4 text-muted-foreground shrink-0" />
                    </CardContent>
                </Card>
            </div>

            {/* Linha do Tempo Clínica */}
            <Card className="rounded-xl border border-border shadow-none bg-card">
                <CardHeader className="pb-3 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                        <History className="w-4 h-4 text-primary" />
                        Linha do Tempo de Evoluções
                    </CardTitle>
                    <Button
                        type="button"
                        size="sm"
                        onClick={handleNewEvolution}
                        className="h-9 min-h-[44px] sm:min-h-[34px] px-3.5 rounded-md bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-medium gap-1.5 shadow-none self-start sm:self-auto"
                    >
                        <Plus className="w-3.5 h-3.5" />
                        Nova Evolução
                    </Button>
                </CardHeader>
                <CardContent className="pt-5 px-4 sm:px-6">
                    <div className="relative border-l border-border ml-2.5 space-y-4 pb-2">
                        {records.map((record, index) => {
                            const isPlanoSessao = record._type === 'plano_sessao'
                            let customData: any = {}
                            try {
                                if (record.follow_up_instructions) {
                                    customData = JSON.parse(record.follow_up_instructions)
                                }
                            } catch { }

                            const rawDate = record._sortDate || record.created_at
                            const recordDate = new Date(rawDate)
                            const validDate = !isNaN(recordDate.getTime()) ? recordDate : new Date()

                            const specInfo = isPlanoSessao
                                ? SPECIALTY_URL_MAP[record.especialidade] || {
                                      label: String(record.especialidade || 'Sessão'),
                                      route: (pid: string, sid: string) =>
                                          `/dashboard/pacientes/${pid}/planos-sessao/${String(record.especialidade || '').replace(/_/g, '-')}/sessao/${sid}`,
                                  }
                                : null

                            const doctorName = isPlanoSessao
                                ? record.users?.full_name || 'Equipe Clínica'
                                : record.doctor?.users?.full_name || 'Profissional'
                            const specialty = isPlanoSessao
                                ? specInfo?.label || 'Plano de Sessão'
                                : record.doctor?.specialty || 'Evolução Clínica'

                            const contentSnippet = isPlanoSessao
                                ? record.contexto ||
                                  `Sessão estruturada de ${specInfo?.label || 'terapia'}${record.duracao_minutos ? ` (${record.duracao_minutos} min)` : ''}.`
                                : record.history_present_illness ||
                                  customData.evolucao_psicologica ||
                                  customData.evolucao_funcional ||
                                  record.subjective ||
                                  record.objective ||
                                  record.content ||
                                  record.data_description ||
                                  record.patient_response ||
                                  record.chief_complaint ||
                                  'Evolução registrada no prontuário.'

                            const targetHref = isPlanoSessao
                                ? specInfo!.route(patientId, record.id)
                                : record.appointment_id
                                  ? `/dashboard/prontuarios/${record.appointment_id}`
                                  : `/dashboard/evolucoes?patient_id=${patientId}`

                            return (
                                <div key={`${record._type}-${record.id}`} className="relative pl-6">
                                    <div className="absolute w-2.5 h-2.5 bg-primary rounded-full left-[-5.5px] top-4 ring-4 ring-card" />

                                    <div className="rounded-xl border border-border bg-card p-4 space-y-3 hover:border-primary/30 transition-colors">
                                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                            <div className="space-y-1 min-w-0">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <Badge variant="outline" className="bg-muted/60 text-foreground border-border font-medium tabular-nums">
                                                        {format(validDate, 'dd/MM/yyyy', { locale: ptBR })}
                                                    </Badge>
                                                    <Badge variant="outline" className="bg-accent/70 text-accent-foreground border-primary/20 font-medium">
                                                        {isPlanoSessao ? `Plano de Sessão · ${specialty}` : specialty}
                                                    </Badge>
                                                    {index === 0 && (
                                                        <Badge variant="outline" className="text-[#114D3E] border-[#C4E1D7] bg-[#E6F2EE] font-medium">
                                                            Mais recente
                                                        </Badge>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground pt-0.5">
                                                    <User className="w-3.5 h-3.5 shrink-0" />
                                                    <span className="font-medium text-foreground">{doctorName}</span>
                                                </div>
                                            </div>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="h-8 px-3 text-xs font-medium border-border shrink-0 gap-1.5 w-full sm:w-auto shadow-none"
                                                onClick={() => router.push(targetHref)}
                                            >
                                                {isPlanoSessao ? (
                                                    <>
                                                        <ExternalLink className="w-3.5 h-3.5 text-primary" />
                                                        Abrir Sessão
                                                    </>
                                                ) : (
                                                    <>
                                                        <FileText className="w-3.5 h-3.5 text-primary" />
                                                        Abrir Prontuário
                                                    </>
                                                )}
                                            </Button>
                                        </div>

                                        <div className="bg-muted/35 rounded-lg p-3.5 text-sm leading-relaxed text-foreground/90 border border-border/60">
                                            {!isPlanoSessao && record.chief_complaint && record.chief_complaint !== contentSnippet && (
                                                <div className="mb-2 pb-2 border-b border-border/60">
                                                    <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground block mb-0.5">
                                                        Queixa Principal
                                                    </span>
                                                    <p className="text-xs text-foreground">{record.chief_complaint}</p>
                                                </div>
                                            )}
                                            <p className="whitespace-pre-wrap text-xs sm:text-sm">{contentSnippet}</p>
                                        </div>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
