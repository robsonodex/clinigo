'use client'

import { useState, useEffect, useMemo, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api-client'
import { useDoctors, useUpdateSchedules } from '@/lib/hooks/use-doctors'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectSeparator,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Loader2, Save, Plus, Trash2, Clock, Copy, RotateCcw, CalendarDays } from 'lucide-react'
import { toast } from 'sonner'
import { useRole } from '@/lib/hooks/use-auth'
import { SavedSchedulesList } from '@/components/doctors/SavedSchedulesList'
import { useProfessionalLabel } from '@/lib/hooks/use-professional-label'

const DAYS_OF_WEEK = [
    { value: 0, label: 'Domingo', short: 'Dom' },
    { value: 1, label: 'Segunda-feira', short: 'Seg' },
    { value: 2, label: 'Terça-feira', short: 'Ter' },
    { value: 3, label: 'Quarta-feira', short: 'Qua' },
    { value: 4, label: 'Quinta-feira', short: 'Qui' },
    { value: 5, label: 'Sexta-feira', short: 'Sex' },
    { value: 6, label: 'Sábado', short: 'Sáb' },
]

const STANDARD_DURATIONS = [
    { value: 15, label: '15 min (Triagem rápida)' },
    { value: 20, label: '20 min (Avaliação breve)' },
    { value: 30, label: '30 min (Consulta padrão)' },
    { value: 40, label: '40 min (Terapia)' },
    { value: 45, label: '45 min (Atendimento clínico)' },
    { value: 50, label: '50 min (Terapia 2)' },
    { value: 60, label: '60 min (1 hora padrão)' },
    { value: 75, label: '75 min (1h15 estendida)' },
    { value: 80, label: '80 min (1h20 sessão)' },
    { value: 90, label: '90 min (1h30 integração sensorial)' },
    { value: 120, label: '120 min (2h - Programa ABA)' },
    { value: 150, label: '150 min (2h30 intensivo)' },
    { value: 180, label: '180 min (3h - Turno ABA intensivo)' },
    { value: 240, label: '240 min (4h - Meio período ABA)' },
]

interface ShiftBlock {
    id: string
    day_of_week: number
    start_time: string
    end_time: string
    slot_duration_minutes: number
    is_custom_duration?: boolean
}

let shiftIdCounter = 0
function generateShiftId(): string {
    return `shift-${Date.now()}-${++shiftIdCounter}`
}

function calculateSlotPreview(start: string, end: string, duration: number): { count: number; slots: string[] } {
    if (!start || !end || !duration || duration <= 0) return { count: 0, slots: [] }
    const [sh, sm] = start.split(':').map(Number)
    const [eh, em] = end.split(':').map(Number)
    if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return { count: 0, slots: [] }
    const startMin = sh * 60 + sm
    const endMin = eh * 60 + em
    if (startMin >= endMin) return { count: 0, slots: [] }

    const slots: string[] = []
    let current = startMin
    while (current + duration <= endMin) {
        const h = Math.floor(current / 60).toString().padStart(2, '0')
        const m = (current % 60).toString().padStart(2, '0')
        slots.push(`${h}:${m}`)
        current += duration
    }
    return { count: slots.length, slots }
}

function serializeShifts(items: Array<{ day_of_week: number; start_time: string; end_time: string; slot_duration_minutes: number }>): string {
    return JSON.stringify(
        items
            .map((s) => ({
                d: s.day_of_week,
                s: s.start_time.substring(0, 5),
                e: s.end_time.substring(0, 5),
                m: Number(s.slot_duration_minutes),
            }))
            .sort((a, b) => a.d - b.d || a.s.localeCompare(b.s) || a.e.localeCompare(b.e))
    )
}

function mapRawSchedulesToShifts(raw: any[] | null | undefined): ShiftBlock[] {
    if (!raw || raw.length === 0) return []
    return raw.map((s: any) => {
        const duration = s.slot_duration_minutes || 30
        const isStandard = STANDARD_DURATIONS.some((d) => d.value === duration)
        return {
            id: generateShiftId(),
            day_of_week: s.day_of_week,
            start_time: s.start_time?.substring(0, 5) || '09:00',
            end_time: s.end_time?.substring(0, 5) || '18:00',
            slot_duration_minutes: duration,
            is_custom_duration: !isStandard,
        }
    })
}

function SchedulePageContent() {
    const searchParams = useSearchParams()
    const doctorIdFromUrl = searchParams.get('doctor_id')
    const { clinicId } = useRole()
    const { data: doctors } = useDoctors(clinicId)
    const updateSchedules = useUpdateSchedules()
    const profLabel = useProfessionalLabel()

    const [selectedDoctorId, setSelectedDoctorId] = useState<string | null>(doctorIdFromUrl)
    const [shifts, setShifts] = useState<ShiftBlock[]>([])

    useEffect(() => {
        if (!doctorIdFromUrl) return
        if (!doctors || doctors.some((d) => d.id === doctorIdFromUrl)) {
            setSelectedDoctorId(doctorIdFromUrl)
        }
    }, [doctorIdFromUrl, doctors])

    const { data: currentSchedules, isLoading: isLoadingSchedules } = useQuery({
        queryKey: ['schedules', selectedDoctorId],
        queryFn: async () => {
            if (!selectedDoctorId) return null
            const doctor = await api.get<any>(`/doctors/detail?id=${selectedDoctorId}&action=profile`)
            return doctor.schedules as any[]
        },
        enabled: !!selectedDoctorId,
        staleTime: 30_000,
    })

    useEffect(() => {
        setShifts(mapRawSchedulesToShifts(currentSchedules))
    }, [currentSchedules])

    const shiftsByDay = useMemo(
        () =>
            DAYS_OF_WEEK.map((day) => {
                const dayShifts = shifts
                    .filter((s) => s.day_of_week === day.value)
                    .sort((a, b) => a.start_time.localeCompare(b.start_time))
                const daySlots = dayShifts.reduce(
                    (sum, s) => sum + calculateSlotPreview(s.start_time, s.end_time, s.slot_duration_minutes).count,
                    0
                )
                return {
                    ...day,
                    shifts: dayShifts,
                    totalSlots: daySlots,
                }
            }),
        [shifts]
    )

    const summaryStats = useMemo(() => {
        const activeDays = shiftsByDay.filter((d) => d.shifts.length > 0).length
        const totalShifts = shifts.length
        const weeklySlots = shiftsByDay.reduce((sum, d) => sum + d.totalSlots, 0)
        return { activeDays, totalShifts, weeklySlots }
    }, [shiftsByDay, shifts.length])

    const hasUnsavedChanges = useMemo(() => {
        if (!selectedDoctorId || isLoadingSchedules) return false
        const savedList = (currentSchedules || []).map((s: any) => ({
            day_of_week: s.day_of_week,
            start_time: s.start_time?.substring(0, 5) || '09:00',
            end_time: s.end_time?.substring(0, 5) || '18:00',
            slot_duration_minutes: s.slot_duration_minutes || 30,
        }))
        return serializeShifts(shifts) !== serializeShifts(savedList)
    }, [selectedDoctorId, isLoadingSchedules, currentSchedules, shifts])

    const handleDiscardChanges = () => {
        setShifts(mapRawSchedulesToShifts(currentSchedules))
        toast.info('Alterações descartadas')
    }

    const addShift = (dayOfWeek: number) => {
        const dayShifts = shifts.filter((s) => s.day_of_week === dayOfWeek)
        if (dayShifts.length >= 10) {
            toast.error('Limite de 10 turnos por dia atingido')
            return
        }

        let defaultStart = '09:00'
        let defaultEnd = '18:00'
        if (dayShifts.length > 0) {
            const lastShift = dayShifts.sort((a, b) => a.end_time.localeCompare(b.end_time))[dayShifts.length - 1]
            const [h, m] = lastShift.end_time.split(':').map(Number)
            const newStartMinutes = h * 60 + m + 15
            if (newStartMinutes < 23 * 60) {
                defaultStart = `${Math.floor(newStartMinutes / 60).toString().padStart(2, '0')}:${(newStartMinutes % 60).toString().padStart(2, '0')}`
                const newEndMinutes = Math.min(newStartMinutes + 240, 23 * 60)
                defaultEnd = `${Math.floor(newEndMinutes / 60).toString().padStart(2, '0')}:${(newEndMinutes % 60).toString().padStart(2, '0')}`
            }
        }

        setShifts((prev) => [
            ...prev,
            {
                id: generateShiftId(),
                day_of_week: dayOfWeek,
                start_time: defaultStart,
                end_time: defaultEnd,
                slot_duration_minutes: 50,
            },
        ])
    }

    const removeShift = (shiftId: string) => {
        setShifts((prev) => prev.filter((s) => s.id !== shiftId))
    }

    const clearDayShifts = (dayOfWeek: number) => {
        setShifts((prev) => prev.filter((s) => s.day_of_week !== dayOfWeek))
        const dayName = DAYS_OF_WEEK.find((d) => d.value === dayOfWeek)?.label
        toast.success(`Turnos de ${dayName} limpos`)
    }

    const copyDayShifts = (sourceDay: number, targetDays: number[]) => {
        const sourceShifts = shifts.filter((s) => s.day_of_week === sourceDay)
        if (sourceShifts.length === 0) {
            toast.error('O dia selecionado não possui turnos para copiar')
            return
        }

        setShifts((prev) => {
            const filtered = prev.filter((s) => !targetDays.includes(s.day_of_week))
            const cloned: ShiftBlock[] = []
            for (const targetDay of targetDays) {
                for (const s of sourceShifts) {
                    cloned.push({
                        id: generateShiftId(),
                        day_of_week: targetDay,
                        start_time: s.start_time,
                        end_time: s.end_time,
                        slot_duration_minutes: s.slot_duration_minutes,
                        is_custom_duration: s.is_custom_duration,
                    })
                }
            }
            return [...filtered, ...cloned]
        })

        const targetLabels = targetDays.map((d) => DAYS_OF_WEEK.find((dw) => dw.value === d)?.short).join(', ')
        toast.success(`Turnos replicados com sucesso para: ${targetLabels}`)
    }

    const updateShift = (shiftId: string, field: keyof ShiftBlock, value: any) => {
        setShifts((prev) =>
            prev.map((s) => {
                if (s.id !== shiftId) return s
                if (field === 'slot_duration_minutes') {
                    if (value === 'custom') {
                        return { ...s, is_custom_duration: true }
                    }
                    return { ...s, slot_duration_minutes: Number(value), is_custom_duration: false }
                }
                return { ...s, [field]: value }
            })
        )
    }

    const onSubmit = () => {
        if (!selectedDoctorId) {
            toast.error(`Selecione um ${profLabel.singular.toLowerCase()}`)
            return
        }

        for (const shift of shifts) {
            const [sh, sm] = shift.start_time.split(':').map(Number)
            const [eh, em] = shift.end_time.split(':').map(Number)
            if (sh * 60 + sm >= eh * 60 + em) {
                const dayLabel = DAYS_OF_WEEK.find((d) => d.value === shift.day_of_week)?.label
                toast.error(`${dayLabel}: Hora de início deve ser anterior à hora de término`)
                return
            }
            if (!shift.slot_duration_minutes || shift.slot_duration_minutes < 5 || shift.slot_duration_minutes > 480) {
                const dayLabel = DAYS_OF_WEEK.find((d) => d.value === shift.day_of_week)?.label
                toast.error(`${dayLabel}: Duração do slot deve ser entre 5 e 480 minutos`)
                return
            }
        }

        for (const day of DAYS_OF_WEEK) {
            const dayShifts = shifts.filter((s) => s.day_of_week === day.value)
            for (let i = 0; i < dayShifts.length; i++) {
                for (let j = i + 1; j < dayShifts.length; j++) {
                    const a = dayShifts[i]
                    const b = dayShifts[j]
                    const [ash, asm] = a.start_time.split(':').map(Number)
                    const [aeh, aem] = a.end_time.split(':').map(Number)
                    const [bsh, bsm] = b.start_time.split(':').map(Number)
                    const [beh, bem] = b.end_time.split(':').map(Number)
                    const aStart = ash * 60 + asm
                    const aEnd = aeh * 60 + aem
                    const bStart = bsh * 60 + bsm
                    const bEnd = beh * 60 + bem

                    if (aStart < bEnd && aEnd > bStart) {
                        toast.error(`${day.label}: Turnos não podem se sobrepor`)
                        return
                    }
                }
            }
        }

        const schedulesToSave = shifts.map((s) => ({
            day_of_week: s.day_of_week,
            start_time: s.start_time,
            end_time: s.end_time,
            slot_duration_minutes: Number(s.slot_duration_minutes),
        }))

        updateSchedules.mutate({
            doctorId: selectedDoctorId,
            schedules: schedulesToSave,
        })
    }

    return (
        <div className="space-y-5 max-w-[1600px] mx-auto px-1 sm:px-4 py-2 pb-10">
            {/* Cabeçalho Editorial Padronizado */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-border">
                <div>
                    <h1 className="text-xl font-semibold text-foreground tracking-tight whitespace-nowrap">
                        Configurar Horários
                    </h1>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Defina a disponibilidade semanal e a capacidade de agenda dos {profLabel.plural.toLowerCase()}
                    </p>
                </div>

                {selectedDoctorId && (
                    <div className="flex items-center gap-2 shrink-0">
                        {hasUnsavedChanges && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleDiscardChanges}
                                disabled={updateSchedules.isPending}
                                className="h-9 min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium border-border bg-card shadow-none whitespace-nowrap"
                            >
                                <RotateCcw className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
                                Descartar
                            </Button>
                        )}
                        <Button
                            type="button"
                            size="sm"
                            disabled={updateSchedules.isPending || isLoadingSchedules}
                            onClick={onSubmit}
                            className="h-9 min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium bg-primary hover:bg-primary/90 text-primary-foreground shadow-none whitespace-nowrap"
                        >
                            {updateSchedules.isPending ? (
                                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                            ) : (
                                <Save className="w-3.5 h-3.5 mr-1.5" />
                            )}
                            Salvar Horários
                        </Button>
                    </div>
                )}
            </div>

            {/* Painel de Seleção + Capacidade + Resumo Semanal Compacto */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
                        <span className="text-xs font-medium text-muted-foreground whitespace-nowrap shrink-0">
                            {profLabel.singular}
                        </span>
                        <Select
                            value={selectedDoctorId || ''}
                            onValueChange={setSelectedDoctorId}
                        >
                            <SelectTrigger
                                aria-label={`Selecionar ${profLabel.singular.toLowerCase()}`}
                                className="w-full sm:w-[440px] max-w-full h-9 min-h-[44px] sm:min-h-[36px] rounded-md border-input bg-card text-sm shadow-none"
                            >
                                <SelectValue placeholder={`Selecione um ${profLabel.singular.toLowerCase()}`} />
                            </SelectTrigger>
                            <SelectContent>
                                {doctors?.map((d) => (
                                    <SelectItem key={d.id} value={d.id}>
                                        {d.user.full_name} — {d.specialty}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {selectedDoctorId && !isLoadingSchedules && (
                        <div className="flex flex-wrap items-center gap-4 sm:gap-5 text-xs shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-border">
                            <div>
                                <span className="text-muted-foreground block text-[11px]">Dias ativos</span>
                                <span className="font-semibold text-foreground tabular-nums">
                                    {summaryStats.activeDays} de 7
                                </span>
                            </div>
                            <div className="h-7 w-px bg-border hidden sm:block" />
                            <div>
                                <span className="text-muted-foreground block text-[11px]">Turnos</span>
                                <span className="font-semibold text-foreground tabular-nums">
                                    {summaryStats.totalShifts}
                                </span>
                            </div>
                            <div className="h-7 w-px bg-border hidden sm:block" />
                            <div>
                                <span className="text-muted-foreground block text-[11px]">Capacidade semanal</span>
                                <span className="font-semibold text-primary tabular-nums">
                                    {summaryStats.weeklySlots} {summaryStats.weeklySlots === 1 ? 'vaga' : 'vagas'}
                                </span>
                            </div>
                        </div>
                    )}
                </div>

                {selectedDoctorId && (
                    <div className="pt-3.5 border-t border-border">
                        <SavedSchedulesList doctorId={selectedDoctorId} />
                    </div>
                )}
            </div>

            {/* Estado vazio quando nenhum terapeuta está selecionado */}
            {!selectedDoctorId && (
                <div className="rounded-xl border border-border bg-card px-6 py-12 text-center">
                    <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <Clock className="h-5 w-5" />
                    </div>
                    <h2 className="text-sm font-semibold text-foreground">
                        Selecione um {profLabel.singular.toLowerCase()}
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground max-w-md mx-auto">
                        Escolha um profissional no campo acima para visualizar o resumo salvo e editar os turnos semanais de atendimento.
                    </p>
                </div>
            )}

            {/* Editor de Agenda Semanal em Grade Editorial */}
            {selectedDoctorId && (
                <div className="rounded-xl border border-border bg-card overflow-hidden">
                    <div className="px-4 sm:px-5 py-3.5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                            <h2 className="text-sm font-semibold text-foreground">Agenda Semanal</h2>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Configure múltiplos turnos por dia com durações de 15 a 240 minutos ou personalizadas.
                            </p>
                        </div>
                        {hasUnsavedChanges && (
                            <span className="inline-flex items-center self-start sm:self-center rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 whitespace-nowrap">
                                Alterações não salvas
                            </span>
                        )}
                    </div>

                    {isLoadingSchedules ? (
                        <div className="flex items-center justify-center py-12">
                            <Loader2 className="w-6 h-6 animate-spin text-primary" />
                        </div>
                    ) : (
                        <>
                            <div className="divide-y divide-border">
                                {shiftsByDay.map((day) => {
                                    const hasShifts = day.shifts.length > 0
                                    return (
                                        <div
                                            key={day.value}
                                            className={`px-4 sm:px-5 py-3.5 space-y-2.5 transition-colors ${
                                                hasShifts ? 'bg-card' : 'bg-muted/20'
                                            }`}
                                        >
                                            {/* Linha 1: Cabeçalho do Dia + Ações */}
                                            <div className="flex items-center justify-between gap-3">
                                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span
                                                            className={`w-2 h-2 rounded-full shrink-0 ${
                                                                hasShifts ? 'bg-primary' : 'bg-border'
                                                            }`}
                                                        />
                                                        <span
                                                            className={`text-sm font-medium ${
                                                                hasShifts ? 'text-foreground' : 'text-muted-foreground'
                                                            }`}
                                                        >
                                                            {day.label}
                                                        </span>
                                                    </div>
                                                    <span className="text-xs text-muted-foreground tabular-nums">
                                                        {hasShifts
                                                            ? `${day.shifts.length} ${day.shifts.length === 1 ? 'turno' : 'turnos'} · ${day.totalSlots} ${day.totalSlots === 1 ? 'vaga' : 'vagas'}`
                                                            : 'Sem atendimento'}
                                                    </span>
                                                </div>

                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    {hasShifts && (
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <Button
                                                                    type="button"
                                                                    variant="outline"
                                                                    size="sm"
                                                                    className="h-9 min-h-[44px] sm:min-h-[36px] px-2.5 text-xs font-medium border-border bg-card shadow-none whitespace-nowrap"
                                                                >
                                                                    <Copy className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
                                                                    Copiar
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end">
                                                                <DropdownMenuItem onClick={() => copyDayShifts(day.value, [1, 2, 3, 4, 5])}>
                                                                    <CalendarDays className="w-3.5 h-3.5 mr-2 text-muted-foreground" />
                                                                    Copiar para Seg a Sex
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    onClick={() =>
                                                                        copyDayShifts(
                                                                            day.value,
                                                                            [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== day.value)
                                                                        )
                                                                    }
                                                                >
                                                                    <CalendarDays className="w-3.5 h-3.5 mr-2 text-muted-foreground" />
                                                                    Copiar para todos os outros dias
                                                                </DropdownMenuItem>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem
                                                                    onClick={() => clearDayShifts(day.value)}
                                                                    className="text-destructive focus:text-destructive"
                                                                >
                                                                    <RotateCcw className="w-3.5 h-3.5 mr-2" />
                                                                    Limpar turnos deste dia
                                                                </DropdownMenuItem>
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    )}
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => addShift(day.value)}
                                                        disabled={day.shifts.length >= 10}
                                                        className="h-9 min-h-[44px] sm:min-h-[36px] px-2.5 text-xs font-medium border-border bg-card shadow-none whitespace-nowrap"
                                                    >
                                                        <Plus className="w-3.5 h-3.5 mr-1 text-muted-foreground" />
                                                        Turno
                                                    </Button>
                                                </div>
                                            </div>

                                            {/* Linha 2: Turnos do Dia em largura total (nunca comprime ou corta) */}
                                            {!hasShifts ? (
                                                <p className="text-xs text-muted-foreground pl-4">
                                                    Nenhum turno configurado para este dia.
                                                </p>
                                            ) : (
                                                <div className="space-y-2 pl-0 sm:pl-4">
                                                    {day.shifts.map((shift, idx) => {
                                                        const preview = calculateSlotPreview(
                                                            shift.start_time,
                                                            shift.end_time,
                                                            shift.slot_duration_minutes
                                                        )
                                                        const slotsTooltip =
                                                            preview.count > 0
                                                                ? `Horários gerados: ${preview.slots.join(', ')}`
                                                                : undefined

                                                        return (
                                                            <div
                                                                key={shift.id}
                                                                className="rounded-lg border border-border/80 bg-muted/20 px-3 py-2 space-y-1.5"
                                                            >
                                                                <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                                                                    <span className="text-xs font-medium text-muted-foreground w-14 shrink-0 tabular-nums">
                                                                        Turno {idx + 1}
                                                                    </span>

                                                                    <div className="flex items-center gap-1.5">
                                                                        <Input
                                                                            type="time"
                                                                            aria-label={`Início do turno ${idx + 1} de ${day.label}`}
                                                                            value={shift.start_time}
                                                                            onChange={(e) => updateShift(shift.id, 'start_time', e.target.value)}
                                                                            className="w-[106px] h-9 min-h-[44px] sm:min-h-[36px] text-xs tabular-nums bg-card border-input rounded-md shadow-none"
                                                                        />
                                                                        <span className="text-xs text-muted-foreground">até</span>
                                                                        <Input
                                                                            type="time"
                                                                            aria-label={`Término do turno ${idx + 1} de ${day.label}`}
                                                                            value={shift.end_time}
                                                                            onChange={(e) => updateShift(shift.id, 'end_time', e.target.value)}
                                                                            className="w-[106px] h-9 min-h-[44px] sm:min-h-[36px] text-xs tabular-nums bg-card border-input rounded-md shadow-none"
                                                                        />
                                                                    </div>

                                                                    {!shift.is_custom_duration ? (
                                                                        <Select
                                                                            value={String(shift.slot_duration_minutes)}
                                                                            onValueChange={(val) => updateShift(shift.id, 'slot_duration_minutes', val)}
                                                                        >
                                                                            <SelectTrigger
                                                                                aria-label={`Duração do turno ${idx + 1} de ${day.label}`}
                                                                                className="w-full sm:w-[220px] h-9 min-h-[44px] sm:min-h-[36px] text-xs bg-card border-input rounded-md shadow-none"
                                                                            >
                                                                                <SelectValue />
                                                                            </SelectTrigger>
                                                                            <SelectContent>
                                                                                {STANDARD_DURATIONS.map((dur) => (
                                                                                    <SelectItem key={dur.value} value={String(dur.value)}>
                                                                                        {dur.label}
                                                                                    </SelectItem>
                                                                                ))}
                                                                                <SelectSeparator />
                                                                                <SelectItem value="custom">
                                                                                    Personalizado (digitar minutos)
                                                                                </SelectItem>
                                                                            </SelectContent>
                                                                        </Select>
                                                                    ) : (
                                                                        <div className="flex items-center gap-1.5">
                                                                            <Input
                                                                                type="number"
                                                                                min={5}
                                                                                max={480}
                                                                                aria-label="Duração personalizada em minutos"
                                                                                value={shift.slot_duration_minutes}
                                                                                onChange={(e) =>
                                                                                    updateShift(shift.id, 'slot_duration_minutes', Number(e.target.value))
                                                                                }
                                                                                className="w-20 h-9 min-h-[44px] sm:min-h-[36px] text-xs tabular-nums bg-card border-input rounded-md shadow-none"
                                                                                placeholder="Min"
                                                                            />
                                                                            <span className="text-xs text-muted-foreground">min</span>
                                                                            <Button
                                                                                type="button"
                                                                                variant="outline"
                                                                                size="sm"
                                                                                className="h-9 min-h-[44px] sm:min-h-[36px] px-2.5 text-xs font-medium border-border bg-card shadow-none"
                                                                                onClick={() => updateShift(shift.id, 'slot_duration_minutes', 50)}
                                                                            >
                                                                                Padrões
                                                                            </Button>
                                                                        </div>
                                                                    )}

                                                                    {preview.count > 0 && (
                                                                        <span
                                                                            title={slotsTooltip}
                                                                            className="text-xs text-muted-foreground tabular-nums hidden md:inline-flex items-center gap-1 ml-1 whitespace-nowrap"
                                                                        >
                                                                            <span className="font-medium text-foreground">{preview.count}</span>
                                                                            <span>{preview.count === 1 ? 'vaga' : 'vagas'}</span>
                                                                            <span className="text-muted-foreground/70">
                                                                                ({preview.slots[0]}–{preview.slots[preview.slots.length - 1]})
                                                                            </span>
                                                                        </span>
                                                                    )}

                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        aria-label={`Remover turno ${idx + 1} de ${day.label}`}
                                                                        className="h-9 w-9 min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] text-muted-foreground hover:text-destructive hover:bg-destructive/10 ml-auto shrink-0 rounded-md"
                                                                        onClick={() => removeShift(shift.id)}
                                                                    >
                                                                        <Trash2 className="w-4 h-4" />
                                                                    </Button>
                                                                </div>

                                                                {preview.count > 0 ? (
                                                                    <p className="text-[11px] text-muted-foreground tabular-nums md:hidden">
                                                                        {preview.count} {preview.count === 1 ? 'vaga' : 'vagas'} ({preview.slots[0]}–{preview.slots[preview.slots.length - 1]})
                                                                    </p>
                                                                ) : (
                                                                    <p className="text-xs text-amber-700 dark:text-amber-400">
                                                                        A duração selecionada ({shift.slot_duration_minutes} min) excede o intervalo entre início e término.
                                                                    </p>
                                                                )}
                                                            </div>
                                                        )
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    )
                                })}
                            </div>

                            {/* Rodapé de confirmação rápida */}
                            <div className="px-4 sm:px-5 py-3.5 border-t border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <span className="text-xs text-muted-foreground tabular-nums">
                                    {summaryStats.activeDays} {summaryStats.activeDays === 1 ? 'dia ativo' : 'dias ativos'} ·{' '}
                                    {summaryStats.totalShifts} {summaryStats.totalShifts === 1 ? 'turno' : 'turnos'} ·{' '}
                                    {summaryStats.weeklySlots} {summaryStats.weeklySlots === 1 ? 'vaga semanal' : 'vagas semanais'}
                                </span>
                                <div className="flex items-center gap-2 self-end sm:self-auto">
                                    {hasUnsavedChanges && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={handleDiscardChanges}
                                            disabled={updateSchedules.isPending}
                                            className="h-9 min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium border-border bg-card shadow-none"
                                        >
                                            Descartar
                                        </Button>
                                    )}
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={updateSchedules.isPending}
                                        onClick={onSubmit}
                                        className="h-9 min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium bg-primary hover:bg-primary/90 text-primary-foreground shadow-none"
                                    >
                                        {updateSchedules.isPending ? (
                                            <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                                        ) : (
                                            <Save className="w-3.5 h-3.5 mr-1.5" />
                                        )}
                                        Salvar Horários
                                    </Button>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            )}
        </div>
    )
}

export default function SchedulePage() {
    return (
        <Suspense
            fallback={
                <div className="flex items-center justify-center p-12">
                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
            }
        >
            <SchedulePageContent />
        </Suspense>
    )
}
