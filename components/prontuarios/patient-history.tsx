'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Calendar, User, FileText, Clock } from 'lucide-react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface MedicalRecord {
    id: string
    chief_complaint: string
    diagnosis: string | null
    created_at: string
    doctor: {
        user: {
            full_name?: string
            name?: string
        }
    } | null
    appointment: {
        appointment_date: string
        status: string
    } | null
}

interface PatientHistoryProps {
    patientId: string | null
}

const APPOINTMENT_STATUS_LABELS: Record<string, string> = {
    COMPLETED: 'Concluído',
    CONFIRMED: 'Confirmado',
    SCHEDULED: 'Agendado',
    PENDING: 'Pendente',
    PENDING_PAYMENT: 'Aguardando pagamento',
    IN_PROGRESS: 'Em atendimento',
    CANCELLED: 'Cancelado',
    NO_SHOW: 'Faltou',
}

export default function PatientHistory({ patientId }: PatientHistoryProps) {
    const [records, setRecords] = useState<MedicalRecord[]>([])
    const [loading, setLoading] = useState(false)

    useEffect(() => {
        if (!patientId) {
            setRecords([])
            return
        }
        const controller = new AbortController()
        setLoading(true)
        fetch(`/api/patients/${patientId}/medical-records`, { signal: controller.signal })
            .then(async (res) => {
                if (res.ok && !controller.signal.aborted) {
                    const data = await res.json()
                    if (!controller.signal.aborted) {
                        setRecords(data.records || [])
                    }
                }
            })
            .catch((error: any) => {
                if (error?.name !== 'AbortError') {
                    console.error('Error loading patient history:', error)
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) {
                    setLoading(false)
                }
            })
        return () => controller.abort()
    }, [patientId])

    if (!patientId) {
        return (
            <Card className="rounded-lg border-border shadow-none">
                <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                        <Clock className="h-4 w-4 text-muted-foreground" />
                        Histórico do Paciente
                    </CardTitle>
                    <CardDescription className="text-xs">
                        Selecione um paciente para ver o histórico
                    </CardDescription>
                </CardHeader>
            </Card>
        )
    }

    if (loading) {
        return (
            <Card className="rounded-lg border-border shadow-none">
                <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                        <Clock className="h-4 w-4 text-muted-foreground" />
                        Histórico do Paciente
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5">
                    <div className="h-3.5 w-40 rounded bg-muted animate-pulse" />
                    <div className="h-3 w-full rounded bg-muted/70 animate-pulse" />
                    <div className="h-3 w-3/4 rounded bg-muted/60 animate-pulse" />
                </CardContent>
            </Card>
        )
    }

    if (records.length === 0) {
        return (
            <Card className="rounded-lg border-border shadow-none">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2">
                        <Clock className="h-4 w-4 text-muted-foreground" />
                        Histórico do Paciente
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="text-center py-5">
                        <FileText className="mx-auto h-6 w-6 text-muted-foreground/70 mb-2" />
                        <p className="text-xs text-muted-foreground">
                            Nenhum prontuário anterior encontrado para este paciente.
                        </p>
                    </div>
                </CardContent>
            </Card>
        )
    }

    return (
        <Card className="rounded-lg border-border shadow-none">
            <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    Histórico do Paciente
                </CardTitle>
                <CardDescription className="text-xs tabular-nums">
                    {records.length} {records.length === 1 ? 'prontuário encontrado' : 'prontuários encontrados'}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <ScrollArea className="max-h-[220px] pr-3">
                    <div className="space-y-3.5">
                        {records.map((record, index) => {
                            const statusKey = record.appointment?.status || ''
                            const statusLabel = APPOINTMENT_STATUS_LABELS[statusKey] || statusKey
                            return (
                                <div key={record.id}>
                                    {index > 0 && <Separator className="my-3" />}
                                    <div className="space-y-1.5">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex-1 space-y-0.5">
                                                <div className="flex items-center gap-1.5">
                                                    <Calendar className="h-3 w-3 text-muted-foreground shrink-0" />
                                                    <span className="text-xs font-medium text-foreground tabular-nums">
                                                        {format(new Date(record.created_at), "dd 'de' MMMM 'de' yyyy", {
                                                            locale: ptBR,
                                                        })}
                                                    </span>
                                                </div>
                                                {record.doctor?.user && (
                                                    <div className="flex items-center gap-1.5">
                                                        <User className="h-3 w-3 text-muted-foreground shrink-0" />
                                                        <span className="text-xs text-muted-foreground">
                                                            {record.doctor.user?.full_name || record.doctor.user?.name || 'Profissional'}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                            {statusLabel && (
                                                <Badge variant="outline" className="text-[11px] font-medium shrink-0">
                                                    {statusLabel}
                                                </Badge>
                                            )}
                                        </div>

                                        <div className="pl-4 space-y-1">
                                            <div>
                                                <span className="text-[11px] font-medium text-muted-foreground">
                                                    Queixa Principal:{' '}
                                                </span>
                                                <span className="text-xs text-foreground">
                                                    {record.chief_complaint || 'Não informada'}
                                                </span>
                                            </div>
                                            {record.diagnosis && (
                                                <div>
                                                    <span className="text-[11px] font-medium text-muted-foreground">
                                                        Diagnóstico:{' '}
                                                    </span>
                                                    <span className="text-xs text-foreground">{record.diagnosis}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </ScrollArea>
            </CardContent>
        </Card>
    )
}
