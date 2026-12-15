'use client'

import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api-client'
import { Skeleton } from '@/components/ui/skeleton'
import { AlertCircle } from 'lucide-react'

interface Schedule {
    id: string
    day_of_week: number
    start_time: string
    end_time: string
    slot_duration_minutes: number
    is_active: boolean
}

const DAYS_OF_WEEK = [
    { value: 0, label: 'Domingo', short: 'Dom' },
    { value: 1, label: 'Segunda-feira', short: 'Seg' },
    { value: 2, label: 'Terça-feira', short: 'Ter' },
    { value: 3, label: 'Quarta-feira', short: 'Qua' },
    { value: 4, label: 'Quinta-feira', short: 'Qui' },
    { value: 5, label: 'Sexta-feira', short: 'Sex' },
    { value: 6, label: 'Sábado', short: 'Sáb' },
]

interface SavedSchedulesListProps {
    doctorId: string
}

export function SavedSchedulesList({ doctorId }: SavedSchedulesListProps) {
    const { data: schedules, isLoading, error } = useQuery({
        queryKey: ['schedules-saved', doctorId],
        queryFn: async () => {
            const result = await api.get<Schedule[]>(`/doctors/detail?id=${doctorId}&action=schedules`)
            return result || []
        },
        enabled: !!doctorId,
        staleTime: 30_000,
    })

    const schedulesByDay =
        schedules?.reduce((acc, schedule) => {
            const day = schedule.day_of_week
            if (!acc[day]) acc[day] = []
            acc[day].push(schedule)
            return acc
        }, {} as Record<number, Schedule[]>) || {}

    const configuredDays = Object.keys(schedulesByDay).length
    const totalShifts = schedules?.length || 0
    const formatTime = (time: string) => time?.substring(0, 5) || time

    if (isLoading) {
        return (
            <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                    <Skeleton className="h-4 w-44" />
                    <Skeleton className="h-4 w-24" />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                    {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                        <Skeleton key={i} className="h-16 w-full rounded-lg" />
                    ))}
                </div>
            </div>
        )
    }

    if (error) {
        return (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>Não foi possível carregar o resumo de horários salvos. Tente recarregar a página.</span>
            </div>
        )
    }

    return (
        <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-foreground">
                    Resumo salvo na agenda
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                    {totalShifts === 0
                        ? 'Nenhum horário salvo'
                        : `${configuredDays} ${configuredDays === 1 ? 'dia ativo' : 'dias ativos'} · ${totalShifts} ${totalShifts === 1 ? 'turno' : 'turnos'}`}
                </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {DAYS_OF_WEEK.map((day) => {
                    const daySchedules = (schedulesByDay[day.value] || []).slice().sort((a, b) =>
                        a.start_time.localeCompare(b.start_time)
                    )
                    const hasSchedule = daySchedules.length > 0

                    return (
                        <div
                            key={day.value}
                            title={day.label}
                            className={`rounded-lg border px-2.5 py-2 transition-colors ${
                                hasSchedule
                                    ? 'bg-card border-border border-l-2 border-l-primary'
                                    : 'bg-muted/30 border-border/60'
                            }`}
                        >
                            <div className="flex items-center justify-between gap-1 mb-1">
                                <span
                                    className={`text-xs font-semibold ${
                                        hasSchedule ? 'text-foreground' : 'text-muted-foreground'
                                    }`}
                                >
                                    {day.short}
                                </span>
                                {hasSchedule && (
                                    <span className="text-[11px] text-muted-foreground tabular-nums">
                                        {daySchedules[0].slot_duration_minutes} min
                                    </span>
                                )}
                            </div>

                            {hasSchedule ? (
                                <div className="space-y-0.5">
                                    {daySchedules.slice(0, 2).map((schedule, idx) => (
                                        <p
                                            key={schedule.id || idx}
                                            className="text-xs text-foreground/85 tabular-nums whitespace-nowrap"
                                        >
                                            {formatTime(schedule.start_time)}–{formatTime(schedule.end_time)}
                                        </p>
                                    ))}
                                    {daySchedules.length > 2 && (
                                        <p className="text-[11px] text-muted-foreground tabular-nums">
                                            +{daySchedules.length - 2}{' '}
                                            {daySchedules.length - 2 === 1 ? 'turno' : 'turnos'}
                                        </p>
                                    )}
                                </div>
                            ) : (
                                <p className="text-xs text-muted-foreground/80">Folga</p>
                            )}
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
