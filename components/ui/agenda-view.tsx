'use client'

import { useState, useMemo, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
    Calendar as CalendarIcon,
    CalendarPlus,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Columns3,
    Video,
    Clock,
    User,
    MoreHorizontal,
    MoreVertical,
    QrCode,
    X,
    CreditCard,
    PlusCircle,
    Loader2,
    Repeat,
    UserX,
    Lightbulb,
    LayoutGrid,
    List,
    Stethoscope,
    Users,
    UserPlus,
    Eye,
    EyeOff,
    Search,
    SlidersHorizontal,
    Megaphone,
    Pin,
    Edit3,
    Trash2,
    Plus,
    HelpCircle,
    UserCheck,
    CheckCircle2,
    Check,
    ArrowRight,
    Undo2,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import {
    format,
    addDays,
    startOfWeek,
    endOfWeek,
    eachDayOfInterval,
    isSameDay,
    isSameMonth,
    addWeeks,
    subWeeks,
    startOfDay,
    parseISO,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, type Appointment } from '@/lib/api-client'
import { cn, formatDate, formatCurrency } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import { toast } from 'sonner'
import { useRole, useAuth } from '@/lib/hooks/use-auth'
import { useProfessionalLabel } from '@/lib/hooks/use-professional-label'
import { ManualAppointmentModal } from '@/components/appointments/ManualAppointmentModal'
import { RecurringAppointmentModal } from '@/components/appointments/RecurringAppointmentModal'
import { RecurringSeriesListModal } from '@/components/appointments/RecurringSeriesListModal'
import { EditSeriesModal } from '@/components/appointments/EditSeriesModal'
import { TherapistAbsenceModal } from '@/components/appointments/TherapistAbsenceModal'
import { SlotSuggestionModal } from '@/components/appointments/SlotSuggestionModal'
import { AppointmentDetailsDrawer } from '@/components/dashboard/AppointmentDetailsDrawer'
import { BlockScheduleModal } from '@/components/appointments/BlockScheduleModal'
import { RoomQrModal } from '@/components/appointments/RoomQrModal'
import { AlertTriangle, Lock, GraduationCap, BookOpen } from 'lucide-react'
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/tooltip'

const TIME_SLOTS = Array.from({ length: 17 }, (_, i) => {
    const hour = i + 7 // Start at 07:00, end at 23:00
    return `${String(hour).padStart(2, '0')}:00`
})

// Doctor color palette for visual distinction
const DOCTOR_COLORS = [
    // Tons claros (100)
    { bg: 'bg-emerald-100', border: 'border-emerald-400', text: 'text-emerald-800', accent: 'bg-emerald-500', hex: '#10b981' },
    { bg: 'bg-sky-100', border: 'border-sky-400', text: 'text-sky-800', accent: 'bg-sky-500', hex: '#0ea5e9' },
    { bg: 'bg-amber-100', border: 'border-amber-400', text: 'text-amber-800', accent: 'bg-amber-500', hex: '#f59e0b' },
    { bg: 'bg-rose-100', border: 'border-rose-400', text: 'text-rose-800', accent: 'bg-rose-500', hex: '#f43f5e' },
    { bg: 'bg-violet-100', border: 'border-violet-400', text: 'text-violet-800', accent: 'bg-violet-500', hex: '#8b5cf6' },
    { bg: 'bg-orange-100', border: 'border-orange-400', text: 'text-orange-800', accent: 'bg-orange-500', hex: '#f97316' },
    { bg: 'bg-cyan-100', border: 'border-cyan-400', text: 'text-cyan-800', accent: 'bg-cyan-500', hex: '#06b6d4' },
    { bg: 'bg-pink-100', border: 'border-pink-400', text: 'text-pink-800', accent: 'bg-pink-500', hex: '#ec4899' },
    { bg: 'bg-blue-100', border: 'border-blue-400', text: 'text-blue-800', accent: 'bg-blue-500', hex: '#3b82f6' },
    { bg: 'bg-teal-100', border: 'border-teal-400', text: 'text-teal-800', accent: 'bg-teal-500', hex: '#14b8a6' },
    { bg: 'bg-indigo-100', border: 'border-indigo-400', text: 'text-indigo-800', accent: 'bg-indigo-500', hex: '#6366f1' },
    { bg: 'bg-red-100', border: 'border-red-400', text: 'text-red-800', accent: 'bg-red-500', hex: '#ef4444' },
    { bg: 'bg-fuchsia-100', border: 'border-fuchsia-400', text: 'text-fuchsia-800', accent: 'bg-fuchsia-500', hex: '#d946ef' },
    { bg: 'bg-lime-100', border: 'border-lime-400', text: 'text-lime-800', accent: 'bg-lime-500', hex: '#84cc16' },
    { bg: 'bg-green-100', border: 'border-green-400', text: 'text-green-800', accent: 'bg-green-500', hex: '#22c55e' },
    { bg: 'bg-yellow-100', border: 'border-yellow-400', text: 'text-yellow-800', accent: 'bg-yellow-500', hex: '#eab308' },
    // Cores cinzas removidas a pedido do usuário
    // Tons um pouco mais fortes (200) para garantir até 35 médicos
    { bg: 'bg-emerald-200', border: 'border-emerald-500', text: 'text-emerald-900', accent: 'bg-emerald-600', hex: '#10b981' },
    { bg: 'bg-sky-200', border: 'border-sky-500', text: 'text-sky-900', accent: 'bg-sky-600', hex: '#0ea5e9' },
    { bg: 'bg-amber-200', border: 'border-amber-500', text: 'text-amber-900', accent: 'bg-amber-600', hex: '#f59e0b' },
    { bg: 'bg-rose-200', border: 'border-rose-500', text: 'text-rose-900', accent: 'bg-rose-600', hex: '#f43f5e' },
    { bg: 'bg-violet-200', border: 'border-violet-500', text: 'text-violet-900', accent: 'bg-violet-600', hex: '#8b5cf6' },
    { bg: 'bg-orange-200', border: 'border-orange-500', text: 'text-orange-900', accent: 'bg-orange-600', hex: '#f97316' },
    { bg: 'bg-cyan-200', border: 'border-cyan-500', text: 'text-cyan-900', accent: 'bg-cyan-600', hex: '#06b6d4' },
    { bg: 'bg-pink-200', border: 'border-pink-500', text: 'text-pink-900', accent: 'bg-pink-600', hex: '#ec4899' },
    { bg: 'bg-blue-200', border: 'border-blue-500', text: 'text-blue-900', accent: 'bg-blue-600', hex: '#3b82f6' },
    { bg: 'bg-teal-200', border: 'border-teal-500', text: 'text-teal-900', accent: 'bg-teal-600', hex: '#14b8a6' },
    { bg: 'bg-indigo-200', border: 'border-indigo-500', text: 'text-indigo-900', accent: 'bg-indigo-600', hex: '#6366f1' },
    { bg: 'bg-red-200', border: 'border-red-500', text: 'text-red-900', accent: 'bg-red-600', hex: '#ef4444' },
    { bg: 'bg-fuchsia-200', border: 'border-fuchsia-500', text: 'text-fuchsia-900', accent: 'bg-fuchsia-600', hex: '#d946ef' },
    { bg: 'bg-lime-200', border: 'border-lime-500', text: 'text-lime-900', accent: 'bg-lime-600', hex: '#84cc16' },
    { bg: 'bg-green-200', border: 'border-green-500', text: 'text-green-900', accent: 'bg-green-600', hex: '#22c55e' }
]

// Timeline solid colors for Google Calendar style
const TIMELINE_COLORS = [
    // Padrão (600/500)
    'bg-blue-600', 'bg-emerald-600', 'bg-purple-600', 'bg-red-500',
    'bg-indigo-600', 'bg-teal-600', 'bg-orange-500', 'bg-pink-600',
    'bg-sky-600', 'bg-amber-500', 'bg-rose-500', 'bg-violet-600',
    'bg-cyan-600', 'bg-fuchsia-600', 'bg-lime-600', 'bg-green-600',
    'bg-yellow-500',
    // Tons mais escuros (700) para diferenciar
    'bg-emerald-700', 'bg-sky-700', 'bg-amber-600', 'bg-rose-700',
    'bg-violet-700', 'bg-orange-600', 'bg-cyan-700', 'bg-pink-700',
    'bg-blue-700', 'bg-teal-700', 'bg-indigo-700', 'bg-red-600',
    'bg-fuchsia-700', 'bg-lime-700', 'bg-green-700'
]

// Map doctor IDs to colors (cached per render)
const doctorColorMap = new Map<string, typeof DOCTOR_COLORS[0]>()
let colorIndex = 0

function getDoctorColor(doctorId: string) {
    if (!doctorColorMap.has(doctorId)) {
        doctorColorMap.set(doctorId, DOCTOR_COLORS[colorIndex % DOCTOR_COLORS.length])
        colorIndex++
    }
    return doctorColorMap.get(doctorId)!
}

function getTimelineColor(doctorId: string): string {
    const keys = Array.from(doctorColorMap.keys())
    let idx = keys.indexOf(doctorId)
    if (idx === -1) {
        getDoctorColor(doctorId) // ensure it's registered
        idx = Array.from(doctorColorMap.keys()).indexOf(doctorId)
    }
    return TIMELINE_COLORS[idx % TIMELINE_COLORS.length]
}

// Helper to resolve exact appointment duration from appointment record, schedule shifts or doctor settings
function getAppointmentDuration(appointment: any, schedulesData?: any[]): number {
    if (!appointment) return 60

    // 1. Explicit duration on appointment
    if (appointment.duration_minutes && typeof appointment.duration_minutes === 'number' && appointment.duration_minutes > 0) {
        return appointment.duration_minutes
    }

    const doctorId = appointment.doctor?.id || appointment.doctor_id
    const appTime = appointment.appointment_time?.substring(0, 5)
    const appDateStr = appointment.appointment_date

    // 2. Schedule shift matching professional, day of week, and time window
    if (schedulesData && Array.isArray(schedulesData) && doctorId && appDateStr && appTime) {
        try {
            const [y, m, d] = appDateStr.split('-').map(Number)
            const dateObj = new Date(y, m - 1, d)
            const dayOfWeek = dateObj.getDay()

            // Find matching active shift that covers appTime
            const matchingShift = schedulesData.find((s: any) => {
                if (s.doctor_id !== doctorId || s.day_of_week !== dayOfWeek || !s.is_active) return false
                const start = s.start_time?.substring(0, 5)
                const end = s.end_time?.substring(0, 5)
                if (start && end) {
                    return appTime >= start && appTime < end
                }
                return true
            })

            if (matchingShift?.slot_duration_minutes && matchingShift.slot_duration_minutes > 0) {
                return Number(matchingShift.slot_duration_minutes)
            }

            // Fallback to any active shift for this doctor on this day
            const anyDayShift = schedulesData.find((s: any) => s.doctor_id === doctorId && s.day_of_week === dayOfWeek && s.is_active && s.slot_duration_minutes)
            if (anyDayShift?.slot_duration_minutes && anyDayShift.slot_duration_minutes > 0) {
                return Number(anyDayShift.slot_duration_minutes)
            }

            // Fallback to any active shift for this doctor
            const anyDocShift = schedulesData.find((s: any) => s.doctor_id === doctorId && s.is_active && s.slot_duration_minutes)
            if (anyDocShift?.slot_duration_minutes && anyDocShift.slot_duration_minutes > 0) {
                return Number(anyDocShift.slot_duration_minutes)
            }
        } catch {
            // Ignore date parsing errors and fallback
        }
    }

    // 3. Doctor consultation_duration field
    if (appointment.doctor?.consultation_duration && typeof appointment.doctor.consultation_duration === 'number' && appointment.doctor.consultation_duration > 0) {
        return appointment.doctor.consultation_duration
    }

    // 4. Default 60 minutes
    return 60
}

// Calculate end time from start time and duration in minutes
function calcEndTime(startTime: string, durationMinutes: number = 60): string {
    const [hours, minutes] = startTime.split(':').map(Number)
    const totalMinutes = hours * 60 + minutes + durationMinutes
    const endHours = Math.floor(totalMinutes / 60) % 24
    const endMins = totalMinutes % 60
    return `${String(endHours).padStart(2, '0')}:${String(endMins).padStart(2, '0')}`
}


export default function AgendaPage() {
    const profLabel = useProfessionalLabel()
    const router = useRouter()
    const { isDoctor, isCoordinator, isClinicAdmin, isReceptionist, isSuperAdmin } = useRole()
    const { user, profile } = useAuth()
    const [selectedDate, setSelectedDate] = useState(new Date())
    const [view, setView] = useState<'week' | 'day'>('week')
    const [calendarStyle, setCalendarStyle] = useState<'standard' | 'timeline' | 'therapist_timeline'>('standard')
    const [qrModalOpen, setQrModalOpen] = useState(false)
    const [manualAppointmentOpen, setManualAppointmentOpen] = useState(false)
    const [blockModalOpen, setBlockModalOpen] = useState(false)
    const [isEncaixeMode, setIsEncaixeMode] = useState(false)
    const [recurringAppointmentOpen, setRecurringAppointmentOpen] = useState(false)
    const [recurringSeriesListOpen, setRecurringSeriesListOpen] = useState(false)
    const [absenceModalOpen, setAbsenceModalOpen] = useState(false)
    const [suggestionModalOpen, setSuggestionModalOpen] = useState(false)
    const [preselectedSlot, setPreselectedSlot] = useState<{ date: string; time: string; doctorId?: string } | null>(null)

    // Details Drawer
    const [selectedAppointmentId, setSelectedAppointmentId] = useState<string | null>(null)
    const [detailsDrawerOpen, setDetailsDrawerOpen] = useState(false)
    const [expandedSlots, setExpandedSlots] = useState<Set<string>>(new Set())

    // Doctor filter (suporta multi-seleção de terapeutas)
    const [selectedDoctorIds, setSelectedDoctorIds] = useState<string[]>([])
    // Patient search filter
    const [patientSearch, setPatientSearch] = useState('')
    // Free slots toggle (Agenda Inversa)
    const [showFreeSlots, setShowFreeSlots] = useState(false)
    // Filtro de confirmacao de agendamento (Todos, Confirmados, A Confirmar)
    const [confirmationFilter, setConfirmationFilter] = useState<'ALL' | 'CONFIRMED' | 'PENDING'>('ALL')

    // Preferência persistente do estilo de visualização da grade (Cards | Paralelo | Timeline por Terapeuta)
    useEffect(() => {
        if (typeof window === 'undefined') return
        const savedStyle = localStorage.getItem('clinigo_agenda_calendar_style')
        if (savedStyle === 'standard' || savedStyle === 'timeline' || savedStyle === 'therapist_timeline') {
            setCalendarStyle(savedStyle)
        }
    }, [])

    const handleChangeCalendarStyle = (nextStyle: 'standard' | 'timeline' | 'therapist_timeline') => {
        setCalendarStyle(nextStyle)
        if (typeof window !== 'undefined') {
            localStorage.setItem('clinigo_agenda_calendar_style', nextStyle)
        }
    }

    // Ocultar agendamentos cancelados da grade (salvo no localStorage)
    const [hideCancelled, setHideCancelled] = useState<boolean>(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('clinigo_agenda_hide_cancelled')
            return saved !== null ? saved === 'true' : false
        }
        return false
    })

    const toggleHideCancelled = () => {
        setHideCancelled(prev => {
            const next = !prev
            if (typeof window !== 'undefined') {
                localStorage.setItem('clinigo_agenda_hide_cancelled', String(next))
            }
            return next
        })
    }

    // Exclusão de agendamento cancelado
    const [deletingAppointmentId, setDeletingAppointmentId] = useState<string | null>(null)
    const [batchCleaningOpen, setBatchCleaningOpen] = useState(false)

    // Mural de Recados States
    const [isMuralOpen, setIsMuralOpen] = useState(false)
    const [isCreateOpen, setIsCreateOpen] = useState(false)
    const [editingBulletin, setEditingBulletin] = useState<any | null>(null)
    const [bulletinTitle, setBulletinTitle] = useState('')
    const [bulletinContent, setBulletinContent] = useState('')
    const [bulletinType, setBulletinType] = useState<'info' | 'success' | 'warning' | 'alert'>('info')
    const [bulletinTarget, setBulletinTarget] = useState<'internal' | 'patients' | 'all'>('internal')
    const [bulletinPinned, setBulletinPinned] = useState(false)
    const [isSubmittingBulletin, setIsSubmittingBulletin] = useState(false)
    const [unreadBulletinsCount, setUnreadBulletinsCount] = useState(0)
    const [deletingBulletinId, setDeletingBulletinId] = useState<string | null>(null)
    const [confirmClearBulletinOpen, setConfirmClearBulletinOpen] = useState(false)

    const canDeleteAppointment = Boolean(
        isClinicAdmin ||
        isReceptionist ||
        isSuperAdmin ||
        profile?.role === 'CLINIC_ADMIN' ||
        profile?.role === 'RECEPTIONIST' ||
        profile?.role === 'SUPER_ADMIN'
    )
    const canManageBulletins = isClinicAdmin || isReceptionist || isDoctor || isCoordinator || !!user

    // Fetch Bulletins (Mural)
    const { data: rawBulletinsData, isLoading: bulletinsLoading, refetch: refetchBulletins } = useQuery({
        queryKey: ['clinic-bulletins'],
        queryFn: async () => {
            const res = await fetch('/api/bulletins')
            if (!res.ok) throw new Error('Falha ao carregar mural')
            const json = await res.json()
            return Array.isArray(json) ? json : (json.bulletins || [])
        },
        staleTime: 30 * 1000,
    })
    const bulletins = Array.isArray(rawBulletinsData) ? rawBulletinsData : (rawBulletinsData?.bulletins || [])

    // Monitoramento de novos recados (Notificação ativa)
    useEffect(() => {
        if (bulletins && Array.isArray(bulletins)) {
            try {
                const readIdsString = localStorage.getItem('clinigo_read_bulletins') || '[]'
                const readIds = JSON.parse(readIdsString) as string[]
                const unread = bulletins.filter((b: any) => !readIds.includes(b.id))
                setUnreadBulletinsCount(unread.length)
            } catch (err) {
                console.error(err)
            }
        }
    }, [bulletins])

    const handleOpenMural = () => {
        setIsMuralOpen(true)
        if (bulletins && Array.isArray(bulletins)) {
            try {
                const allIds = bulletins.map((b: any) => b.id)
                localStorage.setItem('clinigo_read_bulletins', JSON.stringify(allIds))
                setUnreadBulletinsCount(0)
            } catch (err) {
                console.error(err)
            }
        }
    }

    const handleSaveBulletin = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!bulletinTitle.trim() || !bulletinContent.trim()) {
            toast.error('Preencha todos os campos obrigatórios')
            return
        }

        setIsSubmittingBulletin(true)
        try {
            const payload = {
                title: bulletinTitle,
                content: bulletinContent,
                type: bulletinType,
                target: bulletinTarget,
                is_pinned: bulletinPinned,
            }

            const url = editingBulletin ? `/api/bulletins` : `/api/bulletins`
            const method = editingBulletin ? 'PUT' : 'POST'
            
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(editingBulletin ? { id: editingBulletin.id, ...payload } : payload)
            })

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}))
                throw new Error(errData.error || 'Erro ao salvar comunicado')
            }

            toast.success(editingBulletin ? 'Comunicado atualizado com sucesso!' : 'Comunicado publicado com sucesso!')
            refetchBulletins()
            setIsCreateOpen(false)
            setEditingBulletin(null)
            setBulletinTitle('')
            setBulletinContent('')
            setBulletinType('info')
            setBulletinTarget('internal')
            setBulletinPinned(false)
        } catch (error: any) {
            toast.error(error.message || 'Erro inesperado ao salvar comunicado')
        } finally {
            setIsSubmittingBulletin(false)
        }
    }

    const handleTogglePin = async (bulletin: any) => {
        try {
            const res = await fetch(`/api/bulletins`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: bulletin.id,
                    title: bulletin.title,
                    content: bulletin.content,
                    type: bulletin.type,
                    target: bulletin.target,
                    is_pinned: !bulletin.is_pinned
                })
            })

            if (!res.ok) throw new Error('Falha ao alterar fixação')
            toast.success(bulletin.is_pinned ? 'Comunicado desafixado!' : 'Comunicado fixado no topo!')
            refetchBulletins()
        } catch (error: any) {
            toast.error(error.message || 'Erro ao alterar fixação')
        }
    }

    const handleDeleteBulletin = async (id: string) => {
        try {
            const res = await fetch(`/api/bulletins?id=${id}`, {
                method: 'DELETE'
            })

            if (!res.ok) throw new Error('Falha ao excluir comunicado')
            toast.success('Comunicado removido do mural!')
            setDeletingBulletinId(null)
            refetchBulletins()
        } catch (error: any) {
            toast.error(error.message || 'Erro ao excluir comunicado')
        }
    }

    const handleStartEdit = (bulletin: any) => {
        setEditingBulletin(bulletin)
        setBulletinTitle(bulletin.title)
        setBulletinContent(bulletin.content)
        setBulletinType(bulletin.type || 'info')
        setBulletinTarget(bulletin.target || 'internal')
        setBulletinPinned(bulletin.is_pinned || false)
        setIsCreateOpen(true)
    }


    // Fetch doctors for filter
    const { data: doctorsList } = useQuery({
        queryKey: ['doctors-for-agenda-filter'],
        queryFn: () => api.get<any[]>('/doctors'),
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
    })

    // Auto-lock filter to own agenda when logged in as DOCTOR
    const doctorUserId = user?.id
    useEffect(() => {
        if (isDoctor && doctorUserId && doctorsList && Array.isArray(doctorsList)) {
            const myDoctor = doctorsList.find((d: any) => d.user_id === doctorUserId)
            if (myDoctor) {
                if (isCoordinator) {
                    setSelectedDoctorIds(prev => prev.length === 0 ? [myDoctor.id] : prev)
                } else {
                    setSelectedDoctorIds([myDoctor.id])
                }
            }
        }
    }, [isDoctor, isCoordinator, doctorUserId, doctorsList])

    // Fetch schedules for free slots view (Agenda Inversa)
    const { data: schedulesData } = useQuery({
        queryKey: ['schedules-for-agenda'],
        queryFn: async () => {
            const res = await fetch('/api/doctors/schedules')
            if (!res.ok) return []
            const data = await res.json()
            return data.schedules || data || []
        },
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
        enabled: true,
    })

    // Drag and Drop
    const [draggedAppointment, setDraggedAppointment] = useState<Appointment | null>(null)
    const [dropTarget, setDropTarget] = useState<{ date: Date; time: string } | null>(null)
    const [rescheduleConfirmOpen, setRescheduleConfirmOpen] = useState(false)

    // Date navigation
    const currentDate = startOfDay(selectedDate)
    const weekStart = startOfWeek(currentDate, { weekStartsOn: 0 })
    const weekEnd = endOfWeek(currentDate, { weekStartsOn: 0 })
    const days = eachDayOfInterval({ start: weekStart, end: weekEnd })

    const nextPeriod = () => {
        if (view === 'week') setSelectedDate(addWeeks(currentDate, 1))
        else setSelectedDate(addDays(currentDate, 1))
    }

    const prevPeriod = () => {
        if (view === 'week') setSelectedDate(subWeeks(currentDate, 1))
        else setSelectedDate(addDays(currentDate, -1))
    }

    const goToToday = () => {
        setSelectedDate(new Date())
        // Scroll to current time
        setTimeout(() => {
            let currentHour = new Date().getHours()
            const currentMinute = new Date().getMinutes()
            
            // Adjust for out-of-bounds hours (calendar starts at 07:00 and ends at 23:00)
            if (currentHour < 7) currentHour = 7
            else if (currentHour > 23) currentHour = 23
                
            const timeId = `time-slot-${String(currentHour).padStart(2, '0')}:00`
            
            // Fallback to exactly 07:00 if somehow timeId is not found
            const el = document.getElementById(timeId) || document.getElementById('time-slot-07:00')
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' })
            }
        }, 100)
    }

    // Fetch appointments keyed by full week so Dia <-> Semana switches are instant (0ms, zero empty flicker)
    const weekFromStr = format(weekStart, 'yyyy-MM-dd')
    const weekToStr = format(weekEnd, 'yyyy-MM-dd')

    const { data: appointments, isLoading, isFetching } = useQuery({
        queryKey: ['appointments', weekFromStr, weekToStr],
        queryFn: ({ signal }) =>
            api.get<Appointment[]>('/appointments', {
                date_from: weekFromStr,
                date_to: weekToStr,
                pageSize: 1000, // Ensure we get all appointments for the entire week
            }, { signal }),
        staleTime: 15 * 1000,
        refetchOnWindowFocus: false,
        placeholderData: (previousData) => previousData,
    })

    // Check if a time slot is within working hours for any (or filtered) doctor (Agenda Inversa)
    // Returns which specific therapists are free at each slot, and if all selected are simultaneously free
    const getSlotFreeStatus = useMemo(() => {
        if (!showFreeSlots || !schedulesData) return () => ({ isWorking: false, isFree: false, isAllSelectedFree: false, freeDoctors: [] as { id: string; name: string }[] })
        return (day: Date, time: string) => {
            const dayOfWeek = day.getDay() // 0=Sunday
            const timeMinutes = parseInt(time.split(':')[0]) * 60 + parseInt(time.split(':')[1])
            const relevantSchedules = (schedulesData as any[]).filter((s: any) => {
                if (!s.is_active) return false
                if (s.day_of_week !== dayOfWeek) return false
                if (selectedDoctorIds.length > 0 && !selectedDoctorIds.includes(s.doctor_id)) return false
                const startMin = parseInt(s.start_time.split(':')[0]) * 60 + parseInt(s.start_time.split(':')[1])
                const endMin = parseInt(s.end_time.split(':')[0]) * 60 + parseInt(s.end_time.split(':')[1])
                return timeMinutes >= startMin && timeMinutes < endMin
            })
            if (relevantSchedules.length === 0) return { isWorking: false, isFree: false, isAllSelectedFree: false, freeDoctors: [] as { id: string; name: string }[] }
            
            // For each schedule in this slot, check which doctors are free
            const dateStr = format(day, 'yyyy-MM-dd')
            const freeDoctors: { id: string; name: string }[] = []
            const seenDoctorIds = new Set<string>()
            for (const schedule of relevantSchedules) {
                if (seenDoctorIds.has(schedule.doctor_id)) continue
                seenDoctorIds.add(schedule.doctor_id)
                const slotHour = parseInt(time.split(':')[0], 10)
                const doctorHasAppointment = appointments && Array.isArray(appointments) && appointments.some(
                    (a: any) => a.appointment_date === dateStr &&
                        parseInt(a.appointment_time?.substring(0, 2) || '-1', 10) === slotHour &&
                        a.status !== 'CANCELLED' &&
                        a.doctor?.id === schedule.doctor_id
                )
                if (!doctorHasAppointment) {
                    const doctorInfo = doctorsList?.find((d: any) => d.id === schedule.doctor_id)
                    const name = doctorInfo?.user?.full_name || 'Profissional'
                    freeDoctors.push({ id: schedule.doctor_id, name })
                }
            }

            const isAllSelectedFree = selectedDoctorIds.length > 1
                ? selectedDoctorIds.every(reqId => freeDoctors.some(fd => fd.id === reqId))
                : freeDoctors.length > 0

            return { isWorking: true, isFree: freeDoctors.length > 0, isAllSelectedFree, freeDoctors }
        }
    }, [showFreeSlots, schedulesData, appointments, selectedDoctorIds, doctorsList])

    // Group appointments by date and time
    // Exclude cancelled appointments that are part of a cancelled recurring series
    // COMPLETED and NO_SHOW are shown (greyed out) so users can see their history
    const getAppointmentsForSlot = (date: Date, time: string): Appointment[] => {
        if (!appointments || !Array.isArray(appointments)) return []
        const dateStr = format(date, 'yyyy-MM-dd')
        const searchLower = patientSearch.trim().toLowerCase()
        const slotHour = parseInt(time.split(':')[0], 10)
        return appointments.filter(
            (a) => {
                if (a.appointment_date !== dateStr) return false
                const apptHour = parseInt(a.appointment_time?.substring(0, 2) || '-1', 10)
                if (apptHour !== slotHour) return false
                if (selectedDoctorIds.length > 0 && !selectedDoctorIds.includes(a.doctor?.id) && !selectedDoctorIds.includes((a as any).co_doctor?.id)) return false
                if (searchLower && !a.patient?.full_name?.toLowerCase().includes(searchLower)) return false
                if (confirmationFilter === 'CONFIRMED' && !(a.status === 'CONFIRMED' || a.status === 'CHECKED_IN' || a.status === 'COMPLETED' || a.status === 'WAITING' || (a as any).checkin_confirmed_at)) return false
                if (confirmationFilter === 'PENDING' && !(a.status === 'SCHEDULED' || a.status === 'PENDING_PAYMENT' || a.status === 'PENDING')) return false
                // Se ocultar cancelados estiver ativo, não exibe agendamentos cancelados na grade
                if (hideCancelled && a.status === 'CANCELLED') return false
                // Oculta cancelamentos que foram decorrentes da exclusão de uma série recorrente
                if (a.status === 'CANCELLED' && (a as any).cancellation_reason === 'Série recorrente cancelada') return false
                return true
            }
        ).sort((a, b) => (a.appointment_time || '').localeCompare(b.appointment_time || ''))
    }

    // Get all appointments for a given day (for timeline view)
    const getAppointmentsForDay = (date: Date): Appointment[] => {
        if (!appointments || !Array.isArray(appointments)) return []
        const dateStr = format(date, 'yyyy-MM-dd')
        const searchLower = patientSearch.trim().toLowerCase()
        return appointments.filter(
            (a) => a.appointment_date === dateStr &&
                (selectedDoctorIds.length === 0 || selectedDoctorIds.includes(a.doctor?.id) || selectedDoctorIds.includes((a as any).co_doctor?.id)) &&
                (!searchLower || a.patient?.full_name?.toLowerCase().includes(searchLower)) &&
                (confirmationFilter === 'ALL' ||
                    (confirmationFilter === 'CONFIRMED' && (a.status === 'CONFIRMED' || a.status === 'CHECKED_IN' || a.status === 'COMPLETED' || a.status === 'WAITING' || (a as any).checkin_confirmed_at)) ||
                    (confirmationFilter === 'PENDING' && (a.status === 'SCHEDULED' || a.status === 'PENDING_PAYMENT' || a.status === 'PENDING'))) &&
                (!hideCancelled || a.status !== 'CANCELLED') &&
                // Oculta cancelamentos que foram decorrentes da exclusão de uma série recorrente
                !(a.status === 'CANCELLED' && (a as any).cancellation_reason === 'Série recorrente cancelada')
        ).sort((a, b) => (a.appointment_time || '').localeCompare(b.appointment_time || ''))
    }

    // Professional availability for current time
    const professionalAvailability = useMemo(() => {
        if (!doctorsList || !appointments || !Array.isArray(appointments)) return []
        const now = new Date()
        const todayStr = format(now, 'yyyy-MM-dd')
        const currentTime = `${String(now.getHours()).padStart(2, '0')}:00`
        return doctorsList.filter((d: any) => d.id && d.user).map((doctor: any) => {
            const hasAppointmentNow = appointments.some(
                (a: any) =>
                    a.appointment_date === todayStr &&
                    (a.doctor?.id === doctor.id || a.co_doctor?.id === doctor.id) &&
                    a.status !== 'CANCELLED' &&
                    a.status !== 'NO_SHOW' &&
                    a.appointment_time?.substring(0, 5) <= currentTime &&
                    calcEndTime(a.appointment_time?.substring(0, 5), getAppointmentDuration(a, schedulesData)) > currentTime
            )
            return {
                id: doctor.id,
                name: doctor.user?.full_name?.split(' ')[0] || 'N/A',
                fullName: doctor.user?.full_name || 'N/A',
                specialty: doctor.specialty || '',
                isBusy: hasAppointmentNow,
            }
        })
    }, [doctorsList, appointments, schedulesData])

    // Calculate cell height based on duration (1 slot = 1 hour)
    // For now we just show slot by slot. 

    // Cancellation logic
    const [cancellingId, setCancellingId] = useState<string | null>(null)
    const [cancelReason, setCancelReason] = useState('')
    const queryClient = useQueryClient()

    const cancelMutation = useMutation({
        mutationFn: async () => {
            if (!cancellingId) return
            await api.post(`/appointments/${cancellingId}/cancel`, {
                cancellation_reason: cancelReason,
            })
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['appointments'], exact: false })
            setCancellingId(null)
            setCancelReason('')
            toast.success('Agendamento cancelado')
        },
        onError: (error: Error) => toast.error(error.message),
    })

    // Sincronização de eventos globais de atualização de agendamentos
    useEffect(() => {
        const handleAppointmentUpdated = () => {
            queryClient.invalidateQueries({ queryKey: ['appointments'], exact: false })
        }
        window.addEventListener('appointment-updated', handleAppointmentUpdated)
        return () => window.removeEventListener('appointment-updated', handleAppointmentUpdated)
    }, [queryClient])

    // Exclusão individual de agendamento cancelado
    const deleteAppointmentMutation = useMutation({
        mutationFn: async (id: string) => {
            const res = await fetch(`/api/appointments/${id}`, {
                method: 'DELETE',
                headers: {
                    'Accept': 'application/json',
                },
            })
            const text = await res.text()
            let data: any = {}
            try {
                data = text ? JSON.parse(text) : {}
            } catch {
                data = { error: text || 'Falha ao processar resposta do servidor' }
            }

            if (!res.ok) {
                const errorMessage = (typeof data?.error === 'object' ? data?.error?.message : data?.error) ||
                    data?.message ||
                    `Erro ${res.status} ao excluir agendamento`
                throw new Error(errorMessage)
            }
            return data
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['appointments'], exact: false })
            setDeletingAppointmentId(null)
            toast.success(data?.message || 'Agendamento removido da grade com sucesso')
        },
        onError: (error: Error) => {
            toast.error(error.message)
            setDeletingAppointmentId(null)
        },
    })

    // Desfazer falta ou ocorrência e restaurar atendimento para CONFIRMED
    const revertStatusMutation = useMutation({
        mutationFn: async (appointmentId: string) => {
            const res = await fetch(`/api/appointments/${appointmentId}/clinical-status`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'REVERT_STATUS' })
            })
            const data = await res.json()
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Falha ao desfazer falta do agendamento')
            }
            return data
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['appointments'], exact: false })
            toast.success(data?.message || 'Agendamento retornado para Confirmado com sucesso!')
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('appointment-updated'))
            }
        },
        onError: (error: Error) => {
            toast.error(error.message || 'Erro ao desfazer falta')
        }
    })

    // Cancelados visíveis no período selecionado
    const cancelledInCurrentPeriod = useMemo(() => {
        if (!appointments || !Array.isArray(appointments)) return []
        const currentDates = (view === 'week' ? days : [currentDate]).map(d => format(d, 'yyyy-MM-dd'))
        return appointments.filter(a => 
            a.status === 'CANCELLED' && 
            currentDates.includes(a.appointment_date) &&
            (selectedDoctorIds.length === 0 || selectedDoctorIds.includes(a.doctor?.id) || selectedDoctorIds.includes((a as any).co_doctor?.id))
        )
    }, [appointments, view, days, currentDate, selectedDoctorIds])

    // Exclusão em lote de cancelados do período
    const batchDeleteCancelledMutation = useMutation({
        mutationFn: async (ids: string[]) => {
            const res = await fetch('/api/appointments/batch-delete-cancelled', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
                body: JSON.stringify({ appointmentIds: ids }),
            })
            const text = await res.text()
            let data: any = {}
            try {
                data = text ? JSON.parse(text) : {}
            } catch {
                data = { error: text || 'Falha ao processar resposta do servidor' }
            }

            if (!res.ok) {
                const errorMessage = (typeof data?.error === 'object' ? data?.error?.message : data?.error) ||
                    data?.message ||
                    `Erro ${res.status} ao excluir agendamentos`
                throw new Error(errorMessage)
            }
            return data
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['appointments'], exact: false })
            setBatchCleaningOpen(false)
            toast.success(data?.message || 'Agendamentos cancelados removidos com sucesso')
        },
        onError: (error: Error) => {
            toast.error(error.message)
            setBatchCleaningOpen(false)
        }
    })

    // Cancel recurring series logic (double confirmation)
    const [cancellingSeriesId, setCancellingSeriesId] = useState<string | null>(null)
    const [cancelSeriesStep, setCancelSeriesStep] = useState<1 | 2>(1)

    // Edit recurring series
    const [editingSeriesId, setEditingSeriesId] = useState<string | null>(null)

    const cancelSeriesMutation = useMutation({
        mutationFn: async () => {
            if (!cancellingSeriesId) return
            const res = await fetch(`/api/appointments/recurring/${cancellingSeriesId}?permanent=true`, {
                method: 'DELETE',
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || 'Erro ao excluir série')
            return data
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['appointments'], exact: false })
            queryClient.invalidateQueries({ queryKey: ['recurring-series-list'], exact: false })
            setCancellingSeriesId(null)
            setCancelSeriesStep(1)
            toast.success(data?.message || 'Série recorrente excluída com sucesso')
        },
        onError: (error: Error) => {
            toast.error(error.message)
            setCancellingSeriesId(null)
            setCancelSeriesStep(1)
        },
    })

    // Reschedule Mutation
    const rescheduleMutation = useMutation({
        mutationFn: async () => {
            if (!draggedAppointment || !dropTarget) return

            const newDate = format(dropTarget.date, 'yyyy-MM-dd')

            await api.patch(`/appointments/${draggedAppointment.id}`, {
                appointment_date: newDate,
                appointment_time: dropTarget.time
            })
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['appointments'], exact: false })
            setRescheduleConfirmOpen(false)
            setDraggedAppointment(null)
            setDropTarget(null)
            toast.success('Agendamento remarcado com sucesso')
        },
        onError: (error: Error) => {
            toast.error('Erro ao remarcar: ' + error.message)
            setRescheduleConfirmOpen(false)
        },
    })

    // Drag Handlers
    const handleDragStart = (e: React.DragEvent, appointment: Appointment) => {
        e.dataTransfer.setData('appointmentId', appointment.id)
        e.dataTransfer.effectAllowed = 'move'
        setDraggedAppointment(appointment)
    }

    const handleDragOver = (e: React.DragEvent, date: Date, time: string) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
    }

    const handleDrop = (e: React.DragEvent, date: Date, time: string) => {
        e.preventDefault()
        if (!draggedAppointment) return

        // Check if dropping on same slot
        if (draggedAppointment.appointment_date === format(date, 'yyyy-MM-dd') &&
            draggedAppointment.appointment_time.substring(0, 5) === time) {
            setDraggedAppointment(null)
            return
        }

        setDropTarget({ date, time })
        setRescheduleConfirmOpen(true)
    }

    const [filtersPopoverOpen, setFiltersPopoverOpen] = useState(false)
    const filtersPopoverRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!filtersPopoverOpen) return
        const handleClickOutside = (event: MouseEvent) => {
            if (filtersPopoverRef.current && !filtersPopoverRef.current.contains(event.target as Node)) {
                setFiltersPopoverOpen(false)
            }
        }
        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setFiltersPopoverOpen(false)
        }
        document.addEventListener('mousedown', handleClickOutside)
        document.addEventListener('keydown', handleEscape)
        return () => {
            document.removeEventListener('mousedown', handleClickOutside)
            document.removeEventListener('keydown', handleEscape)
        }
    }, [filtersPopoverOpen])

    const activeFiltersCount =
        (confirmationFilter !== 'ALL' ? 1 : 0) +
        (showFreeSlots ? 1 : 0) +
        (hideCancelled ? 1 : 0) +
        (patientSearch.trim() ? 1 : 0)

    const clearAgendaFilters = () => {
        setConfirmationFilter('ALL')
        setShowFreeSlots(false)
        if (hideCancelled) toggleHideCancelled()
        setPatientSearch('')
    }

    const prefetchRecurringSeries = () => {
        queryClient.prefetchQuery({
            queryKey: ['recurring-series-list'],
            queryFn: async () => {
                const res = await fetch('/api/appointments/recurring?active=false')
                if (!res.ok) throw new Error('Erro ao carregar séries recorrentes')
                const data = await res.json()
                return Array.isArray(data) ? data : (data?.series || data?.data || [])
            },
            staleTime: 60 * 1000,
        })
    }

    const activeTherapistsForTimeline = useMemo(() => {
        const list = (doctorsList || []).filter((d: any) => d.id && d.user)
        if (selectedDoctorIds.length > 0) {
            return list.filter((d: any) => selectedDoctorIds.includes(d.id))
        }
        return list
    }, [doctorsList, selectedDoctorIds])

    const selectedTherapistLabel = useMemo(() => {
        if (selectedDoctorIds.length === 0) return 'Todos os profissionais'
        if (selectedDoctorIds.length === 1) {
            const doc = doctorsList?.find((d: any) => d.id === selectedDoctorIds[0])
            return doc?.user?.full_name || '1 profissional'
        }
        return `${selectedDoctorIds.length} profissionais`
    }, [selectedDoctorIds, doctorsList])

    return (
        <div className="flex flex-col h-[calc(100vh-8.5rem)] md:h-[calc(100vh-5rem)] gap-2">
            {/* Barra Editorial Unificada — Proposta A (CliniGo) */}
            <div className="shrink-0 relative z-30">
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-xl border border-[#DCE3DF] dark:border-slate-800 bg-white dark:bg-slate-950 px-3 sm:px-4 min-h-[52px] py-1.5 shadow-sm">
                    {/* ZONA ESQUERDA: Período, Hoje e Seletor Rápido de Profissionais */}
                    <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                        <div className="flex items-center gap-0.5 shrink-0">
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={prevPeriod}
                                aria-label="Período anterior"
                                title="Período anterior"
                                className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-8 sm:w-8 rounded-lg text-[#526660] hover:text-[#0F1F1B] hover:bg-[#F2F5F3] dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 shrink-0"
                            >
                                <ChevronLeft className="h-4 w-4" />
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={nextPeriod}
                                aria-label="Próximo período"
                                title="Próximo período"
                                className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-8 sm:w-8 rounded-lg text-[#526660] hover:text-[#0F1F1B] hover:bg-[#F2F5F3] dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 shrink-0"
                            >
                                <ChevronRight className="h-4 w-4" />
                            </Button>
                        </div>

                        <h1 className="text-[15px] font-semibold tracking-tight text-[#0F1F1B] dark:text-slate-100 whitespace-nowrap tabular-nums inline-flex items-center gap-1.5">
                            {view === 'week' ? (
                                <>
                                    {format(weekStart, 'd MMM', { locale: ptBR })} –{' '}
                                    {format(weekEnd, 'd MMM', { locale: ptBR })}
                                </>
                            ) : (
                                format(currentDate, "EEE, d 'de' MMM", { locale: ptBR })
                            )}
                            {isFetching && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#155E4B] shrink-0" aria-label="Atualizando agenda" />
                            )}
                        </h1>

                        <Button
                            type="button"
                            variant="ghost"
                            onClick={goToToday}
                            className="agenda-premium-btn min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 text-xs font-medium text-[#526660] hover:text-[#0F1F1B] hover:bg-[#F2F5F3] dark:text-slate-300 dark:hover:bg-slate-800 border border-transparent hover:border-[#E3EAE6] dark:hover:border-slate-700 shrink-0"
                        >
                            Hoje
                        </Button>

                        <div className="hidden md:block w-px h-5 bg-[#E3EAE6] dark:bg-slate-800 mx-0.5 shrink-0" />

                        {/* Filtro Rápido de Profissionais (1 clique no desktop) */}
                        <div className="hidden md:block min-w-0">
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild disabled={isDoctor && !isCoordinator}>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        title={selectedTherapistLabel}
                                        className={cn(
                                            'h-8 px-2.5 text-xs font-medium rounded-lg gap-1.5 border transition-colors max-w-[260px]',
                                            selectedDoctorIds.length > 0
                                                ? 'bg-[#E6F2EE] border-[#B6D9CE] text-[#155E4B] hover:bg-[#D9ECE5] dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300'
                                                : 'border-transparent text-[#3A4F48] hover:bg-[#F2F5F3] hover:text-[#0F1F1B] dark:text-slate-300 dark:hover:bg-slate-800'
                                        )}
                                    >
                                        <Stethoscope className="h-3.5 w-3.5 shrink-0" />
                                        <span className="truncate">{selectedTherapistLabel}</span>
                                        {selectedDoctorIds.length > 1 ? (
                                            <Badge variant="secondary" className="ml-0.5 px-1.5 py-0 text-[10px] h-4 bg-[#155E4B] text-white font-semibold shrink-0">
                                                {selectedDoctorIds.length}
                                            </Badge>
                                        ) : (
                                            <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
                                        )}
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="start" className="w-[350px] max-w-[calc(100vw-2rem)] max-h-[420px] overflow-y-auto p-1.5 space-y-1">
                                    <div className="flex items-center justify-between px-2 py-1.5 border-b mb-1">
                                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Filtrar profissionais</span>
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setSelectedDoctorIds([])}
                                                className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                                            >
                                                Limpar
                                            </button>
                                            <span className="text-slate-300">|</span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (doctorsList) {
                                                        setSelectedDoctorIds(doctorsList.filter((d: any) => d.id).map((d: any) => d.id))
                                                    }
                                                }}
                                                className="text-[11px] font-semibold text-[#155E4B] hover:underline dark:text-emerald-400"
                                            >
                                                Todos
                                            </button>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setSelectedDoctorIds([])}
                                        className={cn(
                                            'w-full flex items-center justify-between p-2 rounded-md text-left text-xs font-medium transition-colors',
                                            selectedDoctorIds.length === 0
                                                ? 'bg-[#E6F2EE] dark:bg-emerald-950/50 text-[#155E4B] dark:text-emerald-200 font-semibold'
                                                : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                                        )}
                                    >
                                        <span>Ver todos os profissionais</span>
                                        {selectedDoctorIds.length === 0 && <Check className="h-4 w-4 text-[#155E4B]" />}
                                    </button>

                                    {doctorsList?.filter((d: any) => d.id && d.user).map((doctor: any) => {
                                        const isSelected = selectedDoctorIds.includes(doctor.id)
                                        const avail = professionalAvailability.find((p) => p.id === doctor.id)
                                        return (
                                            <button
                                                key={doctor.id}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedDoctorIds(prev => (
                                                        prev.includes(doctor.id)
                                                            ? prev.filter(id => id !== doctor.id)
                                                            : [...prev, doctor.id]
                                                    ))
                                                }}
                                                className={cn(
                                                    'w-full flex items-start justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors',
                                                    isSelected
                                                        ? 'bg-[#E6F2EE] dark:bg-emerald-950/50 text-[#0F3D31] dark:text-emerald-200'
                                                        : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                                                )}
                                            >
                                                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                                    <span
                                                        className={cn(
                                                            'w-2 h-2 rounded-full shrink-0 mt-1.5',
                                                            avail?.isBusy ? 'bg-rose-500' : 'bg-[#155E4B]'
                                                        )}
                                                        title={avail?.isBusy ? 'Em atendimento' : 'Livre agora'}
                                                    />
                                                    <div className="min-w-0 flex-1">
                                                        <div className="text-xs font-semibold leading-snug break-words text-[#0F1F1B] dark:text-slate-100">
                                                            {doctor.user?.full_name || 'Profissional'}
                                                        </div>
                                                        <div className="text-[11px] text-muted-foreground font-normal leading-tight mt-0.5 break-words">
                                                            {doctor.specialty || 'Geral'} · {avail?.isBusy ? 'Em atendimento' : 'Livre agora'}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div
                                                    className={cn(
                                                        'w-4 h-4 rounded flex items-center justify-center border shrink-0 mt-0.5',
                                                        isSelected ? 'bg-[#155E4B] border-[#155E4B] text-white' : 'border-slate-300 dark:border-slate-600'
                                                    )}
                                                >
                                                    {isSelected && <Check className="w-3 h-3 text-white" />}
                                                </div>
                                            </button>
                                        )
                                    })}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>

                    {/* ZONA DIREITA: Controles Neutros + Popover de Filtros + Utilidades + 1 Único CTA Verde */}
                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                        {/* Dia | Semana (neutro, funciona instantaneamente em Cards, Paralelo e Timeline por Terapeuta) */}
                        <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F2F5F3] dark:bg-slate-900 border border-[#E3EAE6] dark:border-slate-800 min-h-[44px] sm:min-h-0 sm:h-9 shrink-0">
                            <button
                                type="button"
                                onClick={() => setView('day')}
                                className={cn(
                                    'px-2.5 h-8 sm:h-7 rounded-md text-xs transition-all cursor-pointer',
                                    view === 'day'
                                        ? 'bg-white dark:bg-slate-800 text-[#0F1F1B] dark:text-white shadow-sm font-semibold'
                                        : 'text-[#526660] dark:text-slate-400 hover:text-[#0F1F1B] dark:hover:text-slate-200 font-medium'
                                )}
                            >
                                Dia
                            </button>
                            <button
                                type="button"
                                onClick={() => setView('week')}
                                className={cn(
                                    'px-2.5 h-8 sm:h-7 rounded-md text-xs transition-all cursor-pointer',
                                    view === 'week'
                                        ? 'bg-white dark:bg-slate-800 text-[#0F1F1B] dark:text-white shadow-sm font-semibold'
                                        : 'text-[#526660] dark:text-slate-400 hover:text-[#0F1F1B] dark:hover:text-slate-200 font-medium'
                                )}
                            >
                                Semana
                            </button>
                        </div>

                        {/* Seletor Persistente da Grade: Cards Completos | Paralelo Compacto | Timeline por Terapeuta */}
                        <TooltipProvider>
                            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F2F5F3] dark:bg-slate-900 border border-[#E3EAE6] dark:border-slate-800 min-h-[44px] sm:min-h-0 sm:h-9 shrink-0">
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <button
                                            type="button"
                                            onClick={() => handleChangeCalendarStyle('standard')}
                                            aria-label="Cards Completos"
                                            className={cn(
                                                'px-2 h-8 sm:h-7 rounded-md inline-flex items-center gap-1 text-xs transition-all cursor-pointer',
                                                calendarStyle === 'standard'
                                                    ? 'bg-white dark:bg-slate-800 text-[#155E4B] dark:text-emerald-300 shadow-sm font-semibold'
                                                    : 'text-[#526660] dark:text-slate-400 hover:text-[#0F1F1B] dark:hover:text-slate-200'
                                            )}
                                        >
                                            <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                                            <span className="hidden xl:inline text-[11px]">Cards</span>
                                        </button>
                                    </TooltipTrigger>
                                    <TooltipContent>Cards Completos — tudo visível sem passar o mouse</TooltipContent>
                                </Tooltip>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <button
                                            type="button"
                                            onClick={() => handleChangeCalendarStyle('timeline')}
                                            aria-label="Paralelo Compacto"
                                            className={cn(
                                                'px-2 h-8 sm:h-7 rounded-md inline-flex items-center gap-1 text-xs transition-all cursor-pointer',
                                                calendarStyle === 'timeline'
                                                    ? 'bg-white dark:bg-slate-800 text-[#155E4B] dark:text-emerald-300 shadow-sm font-semibold'
                                                    : 'text-[#526660] dark:text-slate-400 hover:text-[#0F1F1B] dark:hover:text-slate-200'
                                            )}
                                        >
                                            <Columns3 className="h-3.5 w-3.5 shrink-0" />
                                            <span className="hidden xl:inline text-[11px]">Paralelo</span>
                                        </button>
                                    </TooltipTrigger>
                                    <TooltipContent>Paralelo Compacto — múltiplos atendimentos lado a lado</TooltipContent>
                                </Tooltip>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <button
                                            type="button"
                                            onClick={() => handleChangeCalendarStyle('therapist_timeline')}
                                            aria-label="Timeline por Terapeuta"
                                            className={cn(
                                                'px-2 h-8 sm:h-7 rounded-md inline-flex items-center gap-1 text-xs transition-all cursor-pointer',
                                                calendarStyle === 'therapist_timeline'
                                                    ? 'bg-white dark:bg-slate-800 text-[#155E4B] dark:text-emerald-300 shadow-sm font-semibold'
                                                    : 'text-[#526660] dark:text-slate-400 hover:text-[#0F1F1B] dark:hover:text-slate-200'
                                            )}
                                        >
                                            <List className="h-3.5 w-3.5 shrink-0" />
                                            <span className="hidden 2xl:inline text-[11px]">Timeline</span>
                                        </button>
                                    </TooltipTrigger>
                                    <TooltipContent>Timeline por Terapeuta — cada profissional em sua faixa</TooltipContent>
                                </Tooltip>
                            </div>
                        </TooltipProvider>

                        {/* Popover Flutuante de Filtros (sem empurrar a grade verticalmente) */}
                        <div className="relative" ref={filtersPopoverRef}>
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setFiltersPopoverOpen(prev => !prev)}
                                aria-expanded={filtersPopoverOpen}
                                aria-label="Filtros da agenda"
                                className={cn(
                                    'min-h-[44px] sm:min-h-0 sm:h-9 px-2.5 rounded-lg gap-1.5 text-xs font-medium border transition-colors shrink-0',
                                    activeFiltersCount > 0 || filtersPopoverOpen
                                        ? 'bg-[#E6F2EE] border-[#B6D9CE] text-[#155E4B] hover:bg-[#D9ECE5] dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300'
                                        : 'border-transparent text-[#526660] hover:text-[#0F1F1B] hover:bg-[#F2F5F3] hover:border-[#E3EAE6] dark:text-slate-300 dark:hover:bg-slate-800'
                                )}
                            >
                                <SlidersHorizontal className="h-4 w-4 shrink-0" />
                                <span className="hidden lg:inline">Filtros</span>
                                {activeFiltersCount > 0 && (
                                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#155E4B] text-white text-[10px] font-semibold inline-flex items-center justify-center">
                                        {activeFiltersCount}
                                    </span>
                                )}
                            </Button>

                            {filtersPopoverOpen && (
                                <div className="fixed inset-x-3 top-28 sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[320px] rounded-xl border border-[#DCE3DF] dark:border-slate-800 bg-white dark:bg-slate-950 shadow-xl p-3.5 z-50 space-y-3.5">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold text-[#0F1F1B] dark:text-slate-100">Filtros da agenda</span>
                                        <div className="flex items-center gap-2">
                                            {activeFiltersCount > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={clearAgendaFilters}
                                                    className="text-[11px] font-medium text-[#155E4B] hover:underline dark:text-emerald-400"
                                                >
                                                    Limpar tudo
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setFiltersPopoverOpen(false)}
                                                aria-label="Fechar filtros"
                                                className="w-7 h-7 rounded-md inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>

                                    {/* Buscar paciente */}
                                    <div className="relative">
                                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                                        <input
                                            type="text"
                                            placeholder="Buscar paciente..."
                                            value={patientSearch}
                                            onChange={(e) => setPatientSearch(e.target.value)}
                                            className="h-10 sm:h-9 w-full pl-8 pr-8 text-base sm:text-xs rounded-lg border border-[#DCE3DF] dark:border-slate-800 bg-[#FAFAF8] dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-[#155E4B]/30 focus:border-[#155E4B]"
                                        />
                                        {patientSearch && (
                                            <button
                                                type="button"
                                                onClick={() => setPatientSearch('')}
                                                aria-label="Limpar busca de paciente"
                                                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                    </div>

                                    {/* Seletor de Profissionais no Mobile (< md) */}
                                    {!(isDoctor && !isCoordinator) && (
                                        <div className="md:hidden space-y-1.5">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[11px] font-medium text-[#526660] dark:text-slate-400">Profissionais</span>
                                                {selectedDoctorIds.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelectedDoctorIds([])}
                                                        className="text-[11px] font-medium text-[#155E4B] hover:underline"
                                                    >
                                                        Todos
                                                    </button>
                                                )}
                                            </div>
                                            <div className="max-h-36 overflow-y-auto space-y-1 pr-0.5">
                                                {doctorsList?.filter((d: any) => d.id && d.user).map((doctor: any) => {
                                                    const isSelected = selectedDoctorIds.includes(doctor.id)
                                                    return (
                                                        <button
                                                            key={doctor.id}
                                                            type="button"
                                                            onClick={() => {
                                                                setSelectedDoctorIds(prev => (
                                                                    prev.includes(doctor.id)
                                                                        ? prev.filter(id => id !== doctor.id)
                                                                        : [...prev, doctor.id]
                                                                ))
                                                            }}
                                                            className={cn(
                                                                'w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-lg text-left border transition-colors',
                                                                isSelected
                                                                    ? 'bg-[#E6F2EE] border-[#B6D9CE] text-[#0F3D31]'
                                                                    : 'bg-white dark:bg-slate-900 border-[#E3EAE6] dark:border-slate-800 text-slate-700 dark:text-slate-300'
                                                            )}
                                                        >
                                                            <div className="min-w-0 flex-1">
                                                                <div className="text-xs font-semibold leading-snug break-words">
                                                                    {doctor.user?.full_name || 'Profissional'}
                                                                </div>
                                                                <div className="text-[11px] text-muted-foreground leading-tight mt-0.5 break-words">
                                                                    {doctor.specialty || 'Geral'}
                                                                </div>
                                                            </div>
                                                            {isSelected && <Check className="h-3.5 w-3.5 text-[#155E4B] shrink-0 mt-0.5" />}
                                                        </button>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {/* Status de confirmação */}
                                    <div>
                                        <span className="text-[11px] font-medium text-[#526660] dark:text-slate-400 block mb-1.5">
                                            Confirmação
                                        </span>
                                        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#F2F5F3] dark:bg-slate-900 border border-[#E3EAE6] dark:border-slate-800">
                                            <button
                                                type="button"
                                                onClick={() => setConfirmationFilter('ALL')}
                                                className={cn(
                                                    'py-1.5 rounded-md text-xs transition-all cursor-pointer',
                                                    confirmationFilter === 'ALL'
                                                        ? 'bg-white dark:bg-slate-800 text-[#0F1F1B] dark:text-white font-semibold shadow-sm'
                                                        : 'text-[#526660] dark:text-slate-400'
                                                )}
                                            >
                                                Todos
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setConfirmationFilter('CONFIRMED')}
                                                className={cn(
                                                    'py-1.5 rounded-md text-xs transition-all cursor-pointer',
                                                    confirmationFilter === 'CONFIRMED'
                                                        ? 'bg-white dark:bg-slate-800 text-[#155E4B] dark:text-emerald-300 font-semibold shadow-sm'
                                                        : 'text-[#526660] dark:text-slate-400'
                                                )}
                                            >
                                                Confirmados
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setConfirmationFilter('PENDING')}
                                                className={cn(
                                                    'py-1.5 rounded-md text-xs transition-all cursor-pointer',
                                                    confirmationFilter === 'PENDING'
                                                        ? 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-300 font-semibold shadow-sm'
                                                        : 'text-[#526660] dark:text-slate-400'
                                                )}
                                            >
                                                A Confirmar
                                            </button>
                                        </div>
                                    </div>

                                    {/* Toggles: Horários Livres e Ocultar Cancelados */}
                                    <div className="space-y-2 pt-2 border-t border-[#EBF0ED] dark:border-slate-800">
                                        <button
                                            type="button"
                                            onClick={() => setShowFreeSlots(prev => !prev)}
                                            className="w-full flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg hover:bg-[#F2F5F3] dark:hover:bg-slate-900 text-left transition-colors cursor-pointer"
                                        >
                                            <div>
                                                <div className="text-xs font-medium text-[#0F1F1B] dark:text-slate-100">Horários livres</div>
                                                <div className="text-[11px] text-[#6A7F78] dark:text-slate-400">Destaca vagas disponíveis por profissional</div>
                                            </div>
                                            <span
                                                className={cn(
                                                    'w-9 h-5 rounded-full transition-colors p-0.5 flex items-center shrink-0',
                                                    showFreeSlots ? 'bg-[#155E4B] justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
                                                )}
                                            >
                                                <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
                                            </span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={toggleHideCancelled}
                                            className="w-full flex items-center justify-between gap-2 py-1.5 px-2 rounded-lg hover:bg-[#F2F5F3] dark:hover:bg-slate-900 text-left transition-colors cursor-pointer"
                                        >
                                            <div>
                                                <div className="text-xs font-medium text-[#0F1F1B] dark:text-slate-100">
                                                    {hideCancelled ? 'Cancelados ocultos' : 'Ocultar cancelados'}
                                                </div>
                                                <div className="text-[11px] text-[#6A7F78] dark:text-slate-400">Limpa visualmente horários desmarcados</div>
                                            </div>
                                            <span
                                                className={cn(
                                                    'w-9 h-5 rounded-full transition-colors p-0.5 flex items-center shrink-0',
                                                    hideCancelled ? 'bg-[#155E4B] justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
                                                )}
                                            >
                                                <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
                                            </span>
                                        </button>
                                    </div>

                                    {cancelledInCurrentPeriod.length > 0 && (
                                        <div className="pt-2 border-t border-[#EBF0ED] dark:border-slate-800">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                className="w-full min-h-[40px] gap-1.5 text-xs border-red-200 bg-red-50/70 text-red-700 hover:bg-red-100/80 hover:border-red-300 dark:bg-red-950/30 dark:border-red-900 dark:text-red-300 font-semibold"
                                                onClick={() => {
                                                    setFiltersPopoverOpen(false)
                                                    setBatchCleaningOpen(true)
                                                }}
                                            >
                                                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                                                <span>Limpar cancelados do período ({cancelledInCurrentPeriod.length})</span>
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Mural de Recados (discreto, sem amarelo gritante nem animação pulando) */}
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        onClick={handleOpenMural}
                                        aria-label="Mural de Recados"
                                        className="relative min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-9 sm:w-9 rounded-lg border border-transparent hover:bg-[#F2F5F3] hover:border-[#E3EAE6] dark:hover:bg-slate-800 text-[#526660] hover:text-[#0F1F1B] dark:text-slate-300 shrink-0"
                                    >
                                        <Megaphone className="h-4 w-4 shrink-0" />
                                        {unreadBulletinsCount > 0 && (
                                            <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#C94A4A] text-[10px] text-white font-bold inline-flex items-center justify-center ring-2 ring-white dark:ring-slate-950">
                                                {unreadBulletinsCount}
                                            </span>
                                        )}
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent side="bottom">
                                    Mural de Recados — Comunicados internos da clínica
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>

                        {/* Menu Ferramentas da Agenda (4 ferramentas de gestão, zero duplicação com + Novo) */}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onPointerEnter={prefetchRecurringSeries}
                                    onFocus={prefetchRecurringSeries}
                                    aria-label="Ferramentas da agenda"
                                    title="Ferramentas da agenda (Gerenciar séries, Sugerir horário, Ausência, QR da Sala)"
                                    className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-9 sm:w-9 rounded-lg border border-transparent hover:bg-[#F2F5F3] hover:border-[#E3EAE6] dark:hover:bg-slate-800 text-[#526660] hover:text-[#0F1F1B] dark:text-slate-300 shrink-0"
                                >
                                    <MoreHorizontal className="h-4 w-4 shrink-0" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-64 p-1.5">
                                <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold px-2 py-1">
                                    Ferramentas da agenda
                                </DropdownMenuLabel>
                                <DropdownMenuItem onClick={() => setRecurringSeriesListOpen(true)} className="items-start py-2">
                                    <Repeat className="h-4 w-4 text-[#155E4B] mt-0.5 shrink-0" />
                                    <div className="flex flex-col">
                                        <span className="text-xs font-semibold">Gerenciar séries recorrentes</span>
                                        <span className="text-[11px] text-muted-foreground">Consultar, editar ou cancelar séries ativas</span>
                                    </div>
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setSuggestionModalOpen(true)} className="items-start py-2">
                                    <Lightbulb className="h-4 w-4 text-[#155E4B] mt-0.5 shrink-0" />
                                    <div className="flex flex-col">
                                        <span className="text-xs font-semibold">Sugerir horário livre</span>
                                        <span className="text-[11px] text-muted-foreground">Encontrar a melhor vaga disponível</span>
                                    </div>
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setAbsenceModalOpen(true)} className="items-start py-2">
                                    <UserX className="h-4 w-4 text-slate-600 mt-0.5 shrink-0" />
                                    <div className="flex flex-col">
                                        <span className="text-xs font-semibold">Registrar ausência</span>
                                        <span className="text-[11px] text-muted-foreground">Folga, férias ou afastamento de profissional</span>
                                    </div>
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => setQrModalOpen(true)} className="items-start py-2">
                                    <QrCode className="h-4 w-4 text-[#155E4B] mt-0.5 shrink-0" />
                                    <div className="flex flex-col">
                                        <span className="text-xs font-semibold">QR Code da Sala</span>
                                        <span className="text-[11px] text-muted-foreground">Check-in presencial por celular ou tablet</span>
                                    </div>
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>

                        <div className="hidden sm:block w-px h-5 bg-[#E3EAE6] dark:bg-slate-800 mx-0.5 shrink-0" />

                        {/* ÚNICO BOTÃO DE DESTAQUE PRIMÁRIO (#155E4B): Split Button + Novo (4 ações de criação/bloqueio, zero redundância) */}
                        <div className="inline-flex items-stretch shrink-0">
                            <Button
                                type="button"
                                className="bg-[#155E4B] hover:bg-[#114D3D] text-white min-h-[44px] sm:min-h-0 sm:h-9 px-3 sm:px-3.5 text-xs sm:text-sm font-semibold gap-1.5 rounded-l-lg rounded-r-none border-0 shadow-sm whitespace-nowrap"
                                onClick={() => {
                                    setPreselectedSlot(null)
                                    setIsEncaixeMode(false)
                                    setManualAppointmentOpen(true)
                                }}
                                title="Novo Agendamento"
                            >
                                <Plus className="h-4 w-4 shrink-0" />
                                <span>Novo</span>
                            </Button>

                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        type="button"
                                        aria-label="Mais opções de criação e bloqueio"
                                        title="Novo agendamento, Encaixe rápido, Nova série recorrente e Bloquear horário"
                                        className="bg-[#155E4B] hover:bg-[#114D3D] text-white min-h-[44px] sm:min-h-0 sm:h-9 w-9 sm:w-8 px-0 rounded-r-lg rounded-l-none border-l border-white/20 shadow-sm shrink-0"
                                    >
                                        <ChevronDown className="h-3.5 w-3.5" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-64 p-1.5">
                                    <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold px-2 py-1">
                                        Agendar
                                    </DropdownMenuLabel>
                                    <DropdownMenuItem
                                        onClick={() => {
                                            setPreselectedSlot(null)
                                            setIsEncaixeMode(false)
                                            setManualAppointmentOpen(true)
                                        }}
                                        className="items-start py-2"
                                    >
                                        <CalendarPlus className="h-4 w-4 text-[#155E4B] mt-0.5 shrink-0" />
                                        <div className="flex flex-col">
                                            <span className="text-xs font-semibold">Novo agendamento</span>
                                            <span className="text-[11px] text-muted-foreground">Consulta ou sessão individual</span>
                                        </div>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                        onClick={() => {
                                            setPreselectedSlot(null)
                                            setIsEncaixeMode(true)
                                            setManualAppointmentOpen(true)
                                        }}
                                        className="items-start py-2"
                                    >
                                        <UserPlus className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" />
                                        <div className="flex flex-col">
                                            <span className="text-xs font-semibold">Encaixe rápido</span>
                                            <span className="text-[11px] text-muted-foreground">Inserir fora da grade padrão</span>
                                        </div>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                        onClick={() => setRecurringAppointmentOpen(true)}
                                        className="items-start py-2"
                                    >
                                        <Repeat className="h-4 w-4 text-[#155E4B] mt-0.5 shrink-0" />
                                        <div className="flex flex-col">
                                            <span className="text-xs font-semibold">Nova série recorrente</span>
                                            <span className="text-[11px] text-muted-foreground">Criar grade semanal ou quinzenal</span>
                                        </div>
                                    </DropdownMenuItem>

                                    <DropdownMenuSeparator />

                                    <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold px-2 py-1">
                                        Bloquear
                                    </DropdownMenuLabel>
                                    <DropdownMenuItem
                                        onClick={() => {
                                            setPreselectedSlot({
                                                date: format(currentDate, 'yyyy-MM-dd'),
                                                time: '08:00'
                                            })
                                            setBlockModalOpen(true)
                                        }}
                                        className="items-start py-2"
                                    >
                                        <Lock className="h-4 w-4 text-slate-600 mt-0.5 shrink-0" />
                                        <div className="flex flex-col">
                                            <span className="text-xs font-semibold">Bloquear horário</span>
                                            <span className="text-[11px] text-muted-foreground">Reunião, supervisão ou sala fechada</span>
                                        </div>
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                </div>

                {/* Micro-faixa discreta de chips ativos (só aparece quando algum filtro está ligado) */}
                {activeFiltersCount > 0 && (
                    <div className="mt-1.5 px-3 py-1.5 rounded-lg bg-[#FAFAF8] dark:bg-slate-900/60 border border-[#E3EAE6] dark:border-slate-800 flex items-center flex-wrap gap-1.5 text-[11px]">
                        <span className="text-[#6A7F78] dark:text-slate-400 mr-0.5">Filtros ativos:</span>
                        {confirmationFilter === 'CONFIRMED' && (
                            <button
                                type="button"
                                onClick={() => setConfirmationFilter('ALL')}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F2EE] text-[#155E4B] font-medium hover:bg-[#D5EAE3] cursor-pointer"
                            >
                                <span>Somente confirmados</span>
                                <X className="h-3 w-3" />
                            </button>
                        )}
                        {confirmationFilter === 'PENDING' && (
                            <button
                                type="button"
                                onClick={() => setConfirmationFilter('ALL')}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium hover:bg-amber-200/80 cursor-pointer"
                            >
                                <span>A confirmar</span>
                                <X className="h-3 w-3" />
                            </button>
                        )}
                        {showFreeSlots && (
                            <button
                                type="button"
                                onClick={() => setShowFreeSlots(false)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F2EE] text-[#155E4B] font-medium hover:bg-[#D5EAE3] cursor-pointer"
                            >
                                <span>Horários livres destacados</span>
                                <X className="h-3 w-3" />
                            </button>
                        )}
                        {hideCancelled && (
                            <button
                                type="button"
                                onClick={toggleHideCancelled}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-800 dark:bg-slate-800 dark:text-slate-200 font-medium hover:bg-slate-300/70 cursor-pointer"
                            >
                                <span>Cancelados ocultos</span>
                                <X className="h-3 w-3" />
                            </button>
                        )}
                        {patientSearch.trim() && (
                            <button
                                type="button"
                                onClick={() => setPatientSearch('')}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F2EE] text-[#155E4B] font-medium hover:bg-[#D5EAE3] cursor-pointer"
                            >
                                <span>Paciente: {patientSearch.trim()}</span>
                                <X className="h-3 w-3" />
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={clearAgendaFilters}
                            className="text-[#526660] hover:text-[#0F1F1B] dark:text-slate-400 dark:hover:text-slate-200 underline ml-1 cursor-pointer"
                        >
                            Limpar
                        </button>
                    </div>
                )}
            </div>

            {/* Calendar Grid */}
            <Card className="flex-1 overflow-x-auto overflow-y-auto scrollbar-thin select-none touch-pan-x touch-pan-y relative rounded-xl border border-[#DCE3DF] dark:border-slate-800 bg-white dark:bg-slate-950 shadow-sm">
                {calendarStyle === 'standard' ? (
                <div className={view === 'week' ? 'min-w-[950px] md:min-w-[1000px]' : 'w-full'}>
                    {/* Header Row com Layout Original e Fundo Acetinado Discreto */}
                    <div className={cn(
                        'grid border-b sticky top-0 bg-slate-50/90 backdrop-blur-md dark:bg-slate-900/90 z-10 shadow-sm border-slate-200/50 transition-all duration-300',
                        view === 'week' ? 'grid-cols-8' : 'grid-cols-[88px_1fr]'
                    )}>
                        <div className="py-2 px-3 text-xs font-medium text-muted-foreground border-r text-center flex items-center justify-center h-full uppercase tracking-wider">
                            Horário
                        </div>
                        {(view === 'week' ? days : [currentDate]).map((day) => (
                            <div
                                key={day.toISOString()}
                                className={cn(
                                    'py-2 px-3 text-center border-r last:border-r-0 transition-colors duration-200',
                                    isSameDay(day, new Date()) && 'bg-blue-50 dark:bg-blue-950/20'
                                )}
                            >
                                <div className="text-xs font-medium text-muted-foreground uppercase">
                                    {format(day, 'EEE', { locale: ptBR })}
                                </div>
                                <div
                                    className={cn(
                                        'text-lg font-bold w-8 h-8 rounded-full flex items-center justify-center mx-auto mt-1 transition-all duration-300',
                                        isSameDay(day, new Date())
                                            ? 'bg-primary text-primary-foreground shadow-sm'
                                            : 'text-foreground hover:bg-slate-200/50'
                                    )}
                                >
                                    {format(day, 'd')}
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Time Slots */}
                    <div className="relative">
                        {isLoading && (
                            <div className="absolute inset-0 bg-white/50 z-20 flex items-center justify-center">
                                <Skeleton className="w-full h-full" />
                            </div>
                        )}

                        {TIME_SLOTS.map((time) => (
                            <div
                                key={time}
                                id={`time-slot-${time}`}
                                className={cn(
                                    'grid border-b min-h-[80px]',
                                    view === 'week' ? 'grid-cols-8' : 'grid-cols-[88px_1fr]'
                                )}
                            >
                                {/* Time Label */}
                                <div className="p-2 text-xs text-muted-foreground text-center border-r font-medium -mt-2">
                                    {time}
                                </div>

                                {/* Day Columns */}
                                {(view === 'week' ? days : [currentDate]).map((day) => {
                                    const slotAppointments = getAppointmentsForSlot(day, time)
                                    const hasAppointments = slotAppointments.length > 0

                                    return (
                                        <div
                                            key={day.toISOString()}
                                            className={cn(
                                                'border-r last:border-r-0 p-1 relative group transition-all duration-200 cursor-pointer',
                                                isSameDay(day, new Date()) ? 'bg-emerald-50/[0.03] dark:bg-emerald-950/[0.01]' : '',
                                                'hover:bg-emerald-50/25 dark:hover:bg-emerald-950/5 hover:shadow-[inset_0_0_8px_rgba(16,185,129,0.04)]',
                                                !isSameMonth(day, currentDate) && 'bg-gray-50/50',
                                                showFreeSlots && (() => {
                                                    const status = getSlotFreeStatus(day, time)
                                                    if (status.isFree) return 'bg-emerald-50/80 hover:bg-emerald-100/80 ring-1 ring-inset ring-emerald-200'
                                                    if (status.isWorking) return 'bg-orange-50/40'
                                                    return 'bg-gray-50/60'
                                                })()
                                            )}
                                            onClick={() => {
                                                if (!hasAppointments) {
                                                    setPreselectedSlot({
                                                        date: format(day, 'yyyy-MM-dd'),
                                                        time: time
                                                    })
                                                    setManualAppointmentOpen(true)
                                                }
                                            }}
                                            onDragOver={(e) => !hasAppointments && handleDragOver(e, day, time)}
                                            onDrop={(e) => !hasAppointments && handleDrop(e, day, time)}
                                        >
                                            {/* Free slot indicator - shows which therapists are free */}
                                            {showFreeSlots && (() => {
                                                const status = getSlotFreeStatus(day, time)
                                                if (!status.isFree) return null
                                                return (
                                                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none p-0.5 overflow-hidden">
                                                        <div className="flex flex-wrap gap-0.5 justify-center items-center max-w-full">
                                                            {status.freeDoctors.slice(0, 3).map((doc) => {
                                                                const color = getDoctorColor(doc.id)
                                                                const firstName = doc.name.split(' ')[0]
                                                                return (
                                                                    <span
                                                                        key={doc.id}
                                                                        className={cn(
                                                                            'text-[9px] font-semibold px-1.5 py-0.5 rounded-full truncate max-w-[80px]',
                                                                            color.bg, color.text
                                                                        )}
                                                                        title={doc.name}
                                                                    >
                                                                        {firstName}
                                                                    </span>
                                                                )
                                                            })}
                                                            {status.freeDoctors.length > 3 && (
                                                                <span className="text-[9px] font-medium text-muted-foreground">
                                                                    +{status.freeDoctors.length - 3}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                )
                                            })()}
                                            {!showFreeSlots && hasAppointments ? (
                                                <div className="flex flex-col gap-1 h-full">
                                                    {(expandedSlots.has(`${day.toISOString()}-${time}`) ? slotAppointments : slotAppointments.slice(0, 2)).map((appointment) => {
                                                        const doctorColor = getDoctorColor(appointment.doctor?.id || 'default')
                                                        const isOnline = (appointment as any).appointment_type === 'online'
                                                        const isCancelled = appointment.status === 'CANCELLED'
                                                        const isCompleted = appointment.status === 'COMPLETED'
                                                        const duration = getAppointmentDuration(appointment, schedulesData)
                                                        const endTime = calcEndTime(appointment.appointment_time.substring(0, 5), duration)

                                                        return (
                                                            <TooltipProvider key={appointment.id}>
                                                                <Tooltip delayDuration={200}>
                                                                    <TooltipTrigger asChild>
                                                                        <div
                                                                            draggable={!isCancelled && !isCompleted}
                                                                            onDragStart={(e) => handleDragStart(e, appointment)}
                                                                            className={cn(
                                                                                'w-full rounded-lg border-l-4 p-1.5 text-xs flex flex-col shadow-sm cursor-pointer hover:shadow-lg transition-all',
                                                                                isCancelled
                                                                                    ? 'bg-red-50/90 dark:bg-red-950/20 border-l-red-500 text-red-700 dark:text-red-400 opacity-75 border-red-200/50'
                                                                                    : isCompleted
                                                                                        ? 'bg-gray-100 border-l-gray-400 text-gray-500 opacity-60'
                                                                                        : `${doctorColor.bg} ${doctorColor.text}`,
                                                                                (!isCancelled && !isCompleted) && doctorColor.border.replace('border-', 'border-l-'),
                                                                                isOnline && !isCancelled && !isCompleted && 'ring-2 ring-green-400 ring-offset-1',
                                                                                draggedAppointment?.id === appointment.id && 'opacity-50 border-dashed'
                                                                            )}
                                                                            onClick={(e) => {
                                                                                e.stopPropagation()
                                                                                setSelectedAppointmentId(appointment.id)
                                                                                setDetailsDrawerOpen(true)
                                                                            }}
                                                                        >
                                                                            {/* Patient Name / Block Title / Supervision / Student */}
                                                                            <div className={cn("font-bold truncate text-sm leading-tight", isCancelled && "line-through opacity-70")}>
                                                                                {(appointment as any).appointment_type === 'STUDENT'
                                                                                    ? `Mentoria: ${(appointment as any).student?.full_name || (appointment as any).mentoring_notes || 'Mentoria / Formação'}`
                                                                                    : (appointment as any).appointment_type === 'SUPERVISION'
                                                                                        ? `Supervisão: ${(appointment as any).professional_supervised?.user?.full_name || (appointment as any).supervision_notes || 'Supervisão Técnica'}`
                                                                                        : ((appointment as any).appointment_type === 'BLOCK' || !appointment.patient || !(appointment as any).patient_id)
                                                                                            ? `[Bloqueio] ${(appointment as any).schedule_overrides?.block_title || (appointment as any).waiting_room_notes?.split(' • ')[0]?.split(' (Equipe')[0] || 'Compromisso Interno'}`
                                                                                            : (appointment.patient?.full_name || 'Paciente')}
                                                                            </div>

                                                                            {/* Subtítulo com Observação / Motivo do Bloqueio */}
                                                                            {((appointment as any).appointment_type === 'BLOCK' || !appointment.patient || !(appointment as any).patient_id) && ((appointment as any).schedule_overrides?.block_notes || (appointment as any).reception_notes || (appointment as any).waiting_room_notes?.includes(' • ')) && (
                                                                                <div className="text-[10px] text-amber-900/90 dark:text-amber-200 font-medium truncate mt-0.5">
                                                                                    Obs: {(appointment as any).schedule_overrides?.block_notes || (appointment as any).reception_notes || (appointment as any).waiting_room_notes?.split(' • ').slice(1).join(' • ').split(' (Equipe')[0]}
                                                                                </div>
                                                                            )}

                                                                            {/* Start Time - End Time */}
                                                                            <div className="flex items-center gap-1 mt-0.5 text-[11px] font-medium opacity-90">
                                                                                <Clock className="h-3 w-3 flex-shrink-0" />
                                                                                {appointment.appointment_time.substring(0, 5)} - {endTime}
                                                                                {(appointment as any).series_id && (
                                                                                    <Repeat className="h-3 w-3 ml-1 text-blue-600" />
                                                                                )}
                                                                                {isOnline && (
                                                                                    <Video className="h-3 w-3 ml-1 text-green-600" />
                                                                                )}
                                                                            </div>

                                                                            {/* Doctor Name */}
                                                                            <div className="text-[10px] font-medium mt-0.5 truncate opacity-80">
                                                                                {profLabel.singular === 'Médico' ? 'Dr. ' : ''}{appointment.doctor?.user?.full_name?.split(' ')[0] || (appointment.doctor as any)?.full_name || 'Profissional'}
                                                                                {(appointment as any).co_doctor?.user?.full_name && (
                                                                                    <span className="text-[9px] font-semibold text-teal-800 dark:text-teal-300 ml-1">
                                                                                        + {((appointment as any).co_doctor?.user?.full_name || '').split(' ')[0]}
                                                                                    </span>
                                                                                )}
                                                                            </div>

                                                                            {/* Status de Confirmacao */}
                                                                            <div className="flex items-center gap-1 mt-1 flex-wrap">
                                                                                {(appointment as any).appointment_type === 'STUDENT' && (
                                                                                    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100/90 dark:bg-emerald-950/70 px-1.5 py-0.5 rounded">
                                                                                        <BookOpen className="w-2.5 h-2.5" />
                                                                                        Mentoria
                                                                                    </span>
                                                                                )}
                                                                                {(appointment as any).appointment_type === 'SUPERVISION' && (
                                                                                    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-indigo-800 dark:text-indigo-300 bg-indigo-100/90 dark:bg-indigo-950/70 px-1.5 py-0.5 rounded">
                                                                                        <GraduationCap className="w-2.5 h-2.5" />
                                                                                        Supervisão
                                                                                    </span>
                                                                                )}
                                                                                {(appointment as any).co_doctor && (
                                                                                    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-teal-800 dark:text-teal-300 bg-teal-100/90 dark:bg-teal-950/70 px-1.5 py-0.5 rounded">
                                                                                        <Users className="w-2.5 h-2.5" />
                                                                                        Co-atendimento
                                                                                    </span>
                                                                                )}
                                                                                {(appointment.status === 'WAITING' || (appointment as any).checkin_confirmed_at) && (
                                                                                    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-teal-800 dark:text-teal-300 bg-teal-100/90 dark:bg-teal-950/70 px-1.5 py-0.5 rounded">
                                                                                        <UserCheck className="w-2.5 h-2.5" />
                                                                                        Presente (Biometria)
                                                                                    </span>
                                                                                )}
                                                                                {appointment.status === 'CONFIRMED' && !(appointment as any).checkin_confirmed_at && (
                                                                                    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100/90 dark:bg-emerald-950/70 px-1.5 py-0.5 rounded">
                                                                                        <CheckCircle2 className="w-2.5 h-2.5" />
                                                                                        Confirmado
                                                                                    </span>
                                                                                )}
                                                                                {(appointment.status === 'SCHEDULED' || appointment.status === 'PENDING_PAYMENT' || appointment.status === 'PENDING') && (
                                                                                    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-800 dark:text-amber-300 bg-amber-100/90 dark:bg-amber-950/70 px-1.5 py-0.5 rounded">
                                                                                        <Clock className="w-2.5 h-2.5" />
                                                                                        A Confirmar
                                                                                    </span>
                                                                                )}
                                                                                {appointment.status === 'CHECKED_IN' && !(appointment as any).checkin_confirmed_at && (
                                                                                    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-blue-800 dark:text-blue-300 bg-blue-100/90 dark:bg-blue-950/70 px-1.5 py-0.5 rounded">
                                                                                        <UserCheck className="w-2.5 h-2.5" />
                                                                                        Na Recepção
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            {/* No Show Reason */}
                                                                            {appointment.status === 'NO_SHOW' && (appointment as any).no_show_reason && (
                                                                                <div className="text-[9px] mt-0.5 px-1 py-0.5 bg-red-200 text-red-800 rounded truncate">
                                                                                    [Falta] {(appointment as any).no_show_reason}
                                                                                </div>
                                                                            )}

                                                                            <div className="flex items-center justify-end mt-1">
                                                                                {canDeleteAppointment && isCancelled && (
                                                                                    <Button
                                                                                        variant="ghost"
                                                                                        size="icon"
                                                                                        className="h-5 w-5 mr-0.5 text-red-600 hover:text-red-700 hover:bg-red-100 dark:hover:bg-red-950/60"
                                                                                        title="Excluir agendamento cancelado da grade"
                                                                                        onClick={(e) => {
                                                                                            e.stopPropagation()
                                                                                            setDeletingAppointmentId(appointment.id)
                                                                                        }}
                                                                                    >
                                                                                        <Trash2 className="w-3 h-3" />
                                                                                    </Button>
                                                                                )}
                                                                                <DropdownMenu>
                                                                                    <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                                                                        <Button variant="ghost" size="icon" className="h-5 w-5 -mr-1 hover:bg-black/10">
                                                                                            <MoreVertical className="w-3 h-3" />
                                                                                        </Button>
                                                                                    </DropdownMenuTrigger>
                                                                                    <DropdownMenuContent align="end">
                                                                                        <DropdownMenuItem onClick={() => {
                                                                                            setSelectedAppointmentId(appointment.id)
                                                                                            setDetailsDrawerOpen(true)
                                                                                        }}>
                                                                                            <User className="w-4 h-4 mr-2" />
                                                                                            Ver Detalhes
                                                                                        </DropdownMenuItem>
                                                                                        {appointment.status !== 'CANCELLED' && (
                                                                                            <DropdownMenuItem 
                                                                                                onClick={() => {
                                                                                                    setSelectedAppointmentId(appointment.id)
                                                                                                    setDetailsDrawerOpen(true)
                                                                                                }}
                                                                                                className="text-emerald-700 dark:text-emerald-400 font-semibold"
                                                                                            >
                                                                                                <UserCheck className="w-4 h-4 mr-2 text-emerald-600" />
                                                                                                {appointment.status === 'IN_PROGRESS' || (appointment as any).doctor_checked_in_at || (appointment as any).checkin_confirmed_at || appointment.status === 'WAITING' ? 'Ver Atendimento / Prontuário' : 'Paciente Compareceu (Check-in)'}
                                                                                            </DropdownMenuItem>
                                                                                        )}
                                                                                        {appointment.status === 'NO_SHOW' && (
                                                                                            <DropdownMenuItem
                                                                                                className="text-emerald-700 dark:text-emerald-400 font-semibold"
                                                                                                onClick={() => revertStatusMutation.mutate(appointment.id)}
                                                                                            >
                                                                                                <Undo2 className="w-4 h-4 mr-2 text-emerald-600" />
                                                                                                Desfazer Falta (Retornar)
                                                                                            </DropdownMenuItem>
                                                                                        )}
                                                                                        {(appointment.status === 'CONFIRMED' || appointment.status === 'PENDING_PAYMENT') && (
                                                                                            <DropdownMenuItem
                                                                                                className="text-amber-700 dark:text-amber-400 font-medium"
                                                                                                onClick={() => setCancellingId(appointment.id)}
                                                                                            >
                                                                                                <X className="w-4 h-4 mr-2" />
                                                                                                Cancelar
                                                                                            </DropdownMenuItem>
                                                                                        )}
                                                                                        {(appointment as any).series_id && (appointment.status === 'CONFIRMED' || appointment.status === 'PENDING_PAYMENT') && (
                                                                                            <>
                                                                                                <DropdownMenuItem
                                                                                                    onClick={() => setEditingSeriesId((appointment as any).series_id)}
                                                                                                >
                                                                                                    <Repeat className="w-4 h-4 mr-2" />
                                                                                                    Editar Série
                                                                                                </DropdownMenuItem>
                                                                                                <DropdownMenuItem
                                                                                                    className="text-amber-700 dark:text-amber-400 font-medium"
                                                                                                    onClick={() => {
                                                                                                        setCancellingSeriesId((appointment as any).series_id)
                                                                                                        setCancelSeriesStep(1)
                                                                                                    }}
                                                                                                >
                                                                                                    <Repeat className="w-4 h-4 mr-2" />
                                                                                                    Cancelar Série
                                                                                                </DropdownMenuItem>
                                                                                            </>
                                                                                        )}
                                                                                        {canDeleteAppointment && (
                                                                                            <>
                                                                                                <DropdownMenuSeparator />
                                                                                                <DropdownMenuItem
                                                                                                    className="text-destructive focus:text-destructive font-semibold"
                                                                                                    onClick={() => setDeletingAppointmentId(appointment.id)}
                                                                                                >
                                                                                                    <Trash2 className="w-4 h-4 mr-2" />
                                                                                                    Excluir da Grade
                                                                                                </DropdownMenuItem>
                                                                                            </>
                                                                                        )}
                                                                                    </DropdownMenuContent>
                                                                                </DropdownMenu>
                                                                            </div>
                                                                        </div>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent side="right" className="max-w-xs">
                                                                        <div className="space-y-2">
                                                                            <div>
                                                                                <p className="font-semibold text-sm">
                                                                                    {((appointment as any).appointment_type === 'BLOCK' || !appointment.patient || !(appointment as any).patient_id)
                                                                                        ? `Bloqueio: ${(appointment as any).schedule_overrides?.block_title || (appointment as any).waiting_room_notes?.split(' • ')[0] || 'Compromisso Interno'}`
                                                                                        : (appointment.patient?.full_name || 'Paciente')}
                                                                                </p>
                                                                                {((appointment as any).appointment_type === 'BLOCK' || !appointment.patient || !(appointment as any).patient_id) && ((appointment as any).schedule_overrides?.block_notes || (appointment as any).reception_notes || (appointment as any).waiting_room_notes?.includes(' • ')) && (
                                                                                    <p className="text-xs text-amber-800 dark:text-amber-300 font-medium mt-0.5">
                                                                                        <strong>Motivo:</strong> {(appointment as any).schedule_overrides?.block_notes || (appointment as any).reception_notes || (appointment as any).waiting_room_notes?.split(' • ').slice(1).join(' • ').split(' (Equipe')[0]}
                                                                                    </p>
                                                                                )}
                                                                                <p className="text-xs text-muted-foreground mt-0.5">
                                                                                    {appointment.patient?.phone ? `Tel: ${appointment.patient.phone}` : 'Compromisso Interno'}
                                                                                </p>
                                                                            </div>
                                                                            <div className="text-xs space-y-1">
                                                                                <p><strong>{profLabel.singular}:</strong> {profLabel.singular === 'Médico' ? 'Dr(a). ' : ''}{appointment.doctor?.user?.full_name || (appointment.doctor as any)?.full_name || 'Profissional'}</p>
                                                                                {(appointment as any).co_doctor && (
                                                                                    <p><strong>Co-Terapeuta:</strong> {(appointment as any).co_doctor?.user?.full_name || (appointment as any).co_doctor?.full_name || 'Profissional'}</p>
                                                                                )}
                                                                                <p><strong>Horário:</strong> {appointment.appointment_time.substring(0, 5)} - {endTime}</p>
                                                                                <p><strong>Status:</strong> <span className="capitalize">{appointment.status.replace('_', ' ').toLowerCase()}</span></p>
                                                                                {appointment.status === 'NO_SHOW' && (appointment as any).no_show_reason && (
                                                                                    <p className="text-red-600"><strong>Motivo falta:</strong> {(appointment as any).no_show_reason}</p>
                                                                                )}
                                                                                {appointment.status === 'CANCELLED' && (appointment as any).cancellation_reason && (
                                                                                    <p className="text-red-600"><strong>Motivo cancelamento:</strong> {(appointment as any).cancellation_reason}</p>
                                                                                )}
                                                                                {(appointment as any).type && (
                                                                                    <p><strong>Tipo:</strong> {(appointment as any).type === 'TELEMEDICINA' ? 'Telemedicina' : 'Presencial'}</p>
                                                                                )}
                                                                                {(appointment as any).payment_type && (
                                                                                    <p><strong>Pagamento:</strong> {(appointment as any).payment_type === 'CONVENIO' ? 'Convênio' : 'Particular'}</p>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                    </TooltipContent>
                                                                </Tooltip>
                                                            </TooltipProvider>
                                                        )
                                                    })}
                                                    {slotAppointments.length > 2 && (
                                                        <button
                                                            className="text-[10px] text-primary font-semibold hover:underline text-left px-1"
                                                            onClick={(e) => {
                                                                e.stopPropagation()
                                                                const key = `${day.toISOString()}-${time}`
                                                                setExpandedSlots(prev => {
                                                                    const next = new Set(prev)
                                                                    if (next.has(key)) next.delete(key)
                                                                    else next.add(key)
                                                                    return next
                                                                })
                                                            }}
                                                        >
                                                            {expandedSlots.has(`${day.toISOString()}-${time}`)
                                                                ? '− mostrar menos'
                                                                : `+${slotAppointments.length - 2} mais`
                                                            }
                                                        </button>
                                                    )}
                                                </div>
                                            ) : null}
                                        </div>
                                    )
                                })}
                            </div>
                        ))}
                    </div>
                </div>
                ) : calendarStyle === 'timeline' ? (
                /* ============ TIMELINE / GOOGLE CALENDAR STYLE ============ */
                <div className="min-w-[800px]">
                    <table className="w-full table-fixed border-collapse">
                        {/* Header Row */}
                        <thead className="sticky top-0 bg-white z-10">
                            <tr className="border-b">
                                <th className="w-[56px] p-2 text-xs font-medium text-muted-foreground border-r" />
                                {(view === 'week' ? days : [currentDate]).map((day) => (
                                    <th
                                        key={day.toISOString()}
                                        className={cn(
                                            'p-2 text-center border-r last:border-r-0',
                                            isSameDay(day, new Date()) && 'bg-blue-50'
                                        )}
                                    >
                                        <div className="text-xs font-medium text-muted-foreground uppercase">
                                            {format(day, 'EEE', { locale: ptBR })}
                                        </div>
                                        <div
                                            className={cn(
                                                'text-lg font-bold w-8 h-8 rounded-full flex items-center justify-center mx-auto mt-1',
                                                isSameDay(day, new Date())
                                                    ? 'bg-primary text-primary-foreground'
                                                    : 'text-foreground'
                                            )}
                                        >
                                            {format(day, 'd')}
                                        </div>
                                    </th>
                                ))}
                            </tr>
                        </thead>

                        {/* Timeline Body */}
                        <tbody className="relative">
                            {TIME_SLOTS.map((time) => {
                                const daysToRender = view === 'week' ? days : [currentDate]
                                const hasAnyAppointment = daysToRender.some(day => getAppointmentsForSlot(day, time).length > 0)

                                return (
                                    <tr key={time} id={`time-slot-${time}`} className="border-b" style={{ height: '40px' }}>
                                        {/* Time Label */}
                                        <td className="w-[56px] py-1 px-1 text-[11px] text-muted-foreground text-right pr-2 border-r font-medium align-middle">
                                            {time}
                                        </td>

                                        {/* Day Columns */}
                                        {daysToRender.map((day) => {
                                            const slotAppointments = getAppointmentsForSlot(day, time)

                                            return (
                                                <td
                                                    key={day.toISOString()}
                                                    className={cn(
                                                        'border-r last:border-r-0 p-0 cursor-pointer overflow-hidden h-full relative transition-colors',
                                                        isSameDay(day, new Date()) && 'bg-blue-50/30',
                                                        showFreeSlots && (() => {
                                                            const status = getSlotFreeStatus(day, time)
                                                            if (status.isAllSelectedFree && selectedDoctorIds.length > 1) return 'bg-emerald-200/80 dark:bg-emerald-950/80 ring-1 ring-inset ring-emerald-500/80'
                                                            if (status.isFree) return 'bg-emerald-50/80 dark:bg-emerald-950/30'
                                                            if (status.isWorking) return 'bg-orange-50/40'
                                                            return 'bg-gray-50/60'
                                                        })()
                                                    )}
                                                    onClick={() => {
                                                        if (slotAppointments.length === 0) {
                                                            setPreselectedSlot({
                                                                date: format(day, 'yyyy-MM-dd'),
                                                                time: time
                                                            })
                                                            setManualAppointmentOpen(true)
                                                        }
                                                    }}
                                                    onDragOver={(e) => slotAppointments.length === 0 && handleDragOver(e, day, time)}
                                                    onDrop={(e) => slotAppointments.length === 0 && handleDrop(e, day, time)}
                                                >
                                                    {slotAppointments.length === 0 && showFreeSlots && (() => {
                                                        const status = getSlotFreeStatus(day, time)
                                                        if (!status.isFree) return null
                                                        return (
                                                            <div className="w-full h-full flex items-center justify-center p-0.5 pointer-events-none">
                                                                <span className={cn(
                                                                    "text-[10px] px-1.5 py-0.5 rounded font-semibold truncate leading-none",
                                                                    status.isAllSelectedFree && selectedDoctorIds.length > 1
                                                                        ? "bg-emerald-600 text-white shadow-xs"
                                                                        : "text-emerald-700 dark:text-emerald-300"
                                                                )}>
                                                                    {status.isAllSelectedFree && selectedDoctorIds.length > 1
                                                                        ? 'Todas Livres'
                                                                        : `${status.freeDoctors.length} livre(s)`}
                                                                </span>
                                                            </div>
                                                        )
                                                    })()}
                                                    {slotAppointments.length > 0 && (
                                                        <div className="flex items-start gap-0.5 p-0.5 flex-wrap">
                                                            {slotAppointments.map((appointment) => {
                                                                const timelineColor = getTimelineColor(appointment.doctor?.id || 'default')
                                                                const isCancelled = appointment.status === 'CANCELLED'
                                                                const isCompleted = appointment.status === 'COMPLETED'
                                                                const duration = getAppointmentDuration(appointment, schedulesData)
                                                                const endTime = calcEndTime(appointment.appointment_time.substring(0, 5), duration)
                                                                const doctorName = appointment.doctor?.user?.full_name?.split(' ')[0] || 'Profissional'
                                                                const coDoctorName = (appointment as any).co_doctor?.user?.full_name?.split(' ')[0]
                                                                const specialty = appointment.reception_notes?.startsWith('[ESP:')
                                                                    ? appointment.reception_notes.match(/^\[ESP:([^\]]+)\]/)?.[1]
                                                                    : ((appointment.doctor as any).specialty || '')
                                                                const specShort = specialty ? specialty.substring(0, 4).toUpperCase() : ''

                                                                return (
                                                                    <TooltipProvider key={appointment.id}>
                                                                        <Tooltip delayDuration={200}>
                                                                            <TooltipTrigger asChild>
                                                                                <div
                                                                                    draggable={!isCancelled && !isCompleted}
                                                                                    onDragStart={(e) => handleDragStart(e, appointment)}
                                                                                    className={cn(
                                                                                        'px-2 py-0.5 text-white cursor-pointer hover:brightness-110 transition-all flex flex-col justify-center overflow-hidden rounded-sm relative group/item',
                                                                                        isCancelled
                                                                                            ? 'bg-red-100 dark:bg-red-950/40 border border-red-300 dark:border-red-900 text-red-800 dark:text-red-400 line-through font-medium opacity-80'
                                                                                            : isCompleted
                                                                                                ? 'bg-gray-400 opacity-60'
                                                                                                : timelineColor,
                                                                                        draggedAppointment?.id === appointment.id && 'opacity-50 border-dashed'
                                                                                    )}
                                                                                    onClick={(e) => {
                                                                                        e.stopPropagation()
                                                                                        setSelectedAppointmentId(appointment.id)
                                                                                        setDetailsDrawerOpen(true)
                                                                                    }}
                                                                                >
                                                                                    <div className="text-[11px] font-bold leading-tight whitespace-nowrap overflow-hidden text-ellipsis flex items-center gap-1">
                                                                                        {(appointment as any).appointment_type === 'STUDENT' && <BookOpen className="w-3 h-3 shrink-0" />}
                                                                                        {(appointment as any).appointment_type === 'SUPERVISION' && <GraduationCap className="w-3 h-3 shrink-0" />}
                                                                                        {(appointment as any).appointment_type === 'STUDENT'
                                                                                            ? `MENTORIA: ${((appointment as any).student?.full_name || (appointment as any).mentoring_notes || 'MENTORIA').toUpperCase()} (${doctorName.toUpperCase()})`
                                                                                            : (appointment as any).appointment_type === 'SUPERVISION'
                                                                                                ? `SUPERVISÃO: ${((appointment as any).professional_supervised?.user?.full_name || (appointment as any).supervision_notes || 'TÉCNICA').toUpperCase()} (${doctorName.toUpperCase()})`
                                                                                                : ((appointment as any).appointment_type === 'BLOCK' || !appointment.patient_id)
                                                                                                    ? `BLOQUEIO: ${((appointment as any).schedule_overrides?.block_title || (appointment as any).waiting_room_notes?.split(' • ')[0] || 'COMPROMISSO INTERNO').toUpperCase()} (${doctorName.toUpperCase()})`
                                                                                                    : `${(appointment.patient?.full_name || 'PACIENTE').toUpperCase()} (${doctorName.toUpperCase()}${coDoctorName ? ` + ${coDoctorName.toUpperCase()}` : ''}${specShort ? `-${specShort}` : ''})`}
                                                                                    </div>
                                                                                    <div className="text-[11px] opacity-90 leading-tight">
                                                                                        {appointment.appointment_time.substring(0, 5)} – {endTime}
                                                                                    </div>
                                                                                    {((appointment as any).appointment_type === 'BLOCK' || !appointment.patient_id) && ((appointment as any).schedule_overrides?.block_notes || (appointment as any).reception_notes || (appointment as any).waiting_room_notes?.includes(' • ')) && (
                                                                                        <div className="text-[10px] opacity-95 truncate max-w-[200px] font-medium text-amber-200">
                                                                                            Obs: {(appointment as any).schedule_overrides?.block_notes || (appointment as any).reception_notes || (appointment as any).waiting_room_notes?.split(' • ').slice(1).join(' • ').split(' (Equipe')[0]}
                                                                                        </div>
                                                                                    )}
                                                                                    {/* Menu de ações */}
                                                                                    <div className="absolute top-0 right-0 opacity-0 group-hover/item:opacity-100 transition-opacity flex items-center">
                                                                                        {canDeleteAppointment && isCancelled && (
                                                                                            <Button
                                                                                                variant="ghost"
                                                                                                size="icon"
                                                                                                className="h-5 w-5 hover:bg-red-600/80 text-white"
                                                                                                title="Excluir agendamento cancelado"
                                                                                                onClick={(e) => {
                                                                                                    e.stopPropagation()
                                                                                                    setDeletingAppointmentId(appointment.id)
                                                                                                }}
                                                                                            >
                                                                                                <Trash2 className="w-3 h-3" />
                                                                                            </Button>
                                                                                        )}
                                                                                        <DropdownMenu>
                                                                                            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                                                                                <Button variant="ghost" size="icon" className="h-5 w-5 hover:bg-black/20 text-white">
                                                                                                    <MoreVertical className="w-3 h-3" />
                                                                                                </Button>
                                                                                            </DropdownMenuTrigger>
                                                                                            <DropdownMenuContent align="end">
                                                                                                <DropdownMenuItem onClick={() => {
                                                                                                    setSelectedAppointmentId(appointment.id)
                                                                                                    setDetailsDrawerOpen(true)
                                                                                                }}>
                                                                                                    <User className="w-4 h-4 mr-2" />
                                                                                                    Ver Detalhes
                                                                                                </DropdownMenuItem>
                                                                                                {appointment.status !== 'CANCELLED' && (
                                                                                                    <DropdownMenuItem 
                                                                                                        onClick={() => {
                                                                                                            setSelectedAppointmentId(appointment.id)
                                                                                                            setDetailsDrawerOpen(true)
                                                                                                        }}
                                                                                                        className="text-emerald-700 dark:text-emerald-400 font-semibold"
                                                                                                    >
                                                                                                        <UserCheck className="w-4 h-4 mr-2 text-emerald-600" />
                                                                                                        {appointment.status === 'IN_PROGRESS' || (appointment as any).doctor_checked_in_at || (appointment as any).checkin_confirmed_at || appointment.status === 'WAITING' ? 'Ver Atendimento / Prontuário' : 'Paciente Compareceu (Check-in)'}
                                                                                                    </DropdownMenuItem>
                                                                                                )}
                                                                                                {(appointment.status === 'CONFIRMED' || appointment.status === 'PENDING_PAYMENT') && (
                                                                                                    <DropdownMenuItem
                                                                                                        className="text-amber-700 dark:text-amber-400 font-medium"
                                                                                                        onClick={() => setCancellingId(appointment.id)}
                                                                                                    >
                                                                                                        <X className="w-4 h-4 mr-2" />
                                                                                                        Cancelar
                                                                                                    </DropdownMenuItem>
                                                                                                )}
                                                                                                {appointment.status === 'NO_SHOW' && (
                                                                                                    <DropdownMenuItem
                                                                                                        className="text-emerald-700 dark:text-emerald-400 font-semibold"
                                                                                                        onClick={() => revertStatusMutation.mutate(appointment.id)}
                                                                                                    >
                                                                                                        <Undo2 className="w-4 h-4 mr-2 text-emerald-600" />
                                                                                                        Desfazer Falta (Retornar)
                                                                                                    </DropdownMenuItem>
                                                                                                )}
                                                                                                {(appointment as any).series_id && (appointment.status === 'CONFIRMED' || appointment.status === 'PENDING_PAYMENT') && (
                                                                                                    <>
                                                                                                        <DropdownMenuItem
                                                                                                            onClick={() => setEditingSeriesId((appointment as any).series_id)}
                                                                                                        >
                                                                                                            <Repeat className="w-4 h-4 mr-2" />
                                                                                                            Editar Série
                                                                                                        </DropdownMenuItem>
                                                                                                        <DropdownMenuItem
                                                                                                            className="text-amber-700 dark:text-amber-400 font-medium"
                                                                                                            onClick={() => {
                                                                                                                setCancellingSeriesId((appointment as any).series_id)
                                                                                                                setCancelSeriesStep(1)
                                                                                                            }}
                                                                                                        >
                                                                                                            <Repeat className="w-4 h-4 mr-2" />
                                                                                                            Cancelar Série
                                                                                                        </DropdownMenuItem>
                                                                                                    </>
                                                                                                )}
                                                                                                {canDeleteAppointment && (
                                                                                                    <>
                                                                                                        <DropdownMenuSeparator />
                                                                                                        <DropdownMenuItem
                                                                                                            className="text-destructive focus:text-destructive font-semibold"
                                                                                                            onClick={() => setDeletingAppointmentId(appointment.id)}
                                                                                                        >
                                                                                                            <Trash2 className="w-4 h-4 mr-2" />
                                                                                                            Excluir da Grade
                                                                                                        </DropdownMenuItem>
                                                                                                    </>
                                                                                                )}
                                                                                            </DropdownMenuContent>
                                                                                        </DropdownMenu>
                                                                                    </div>
                                                                                </div>
                                                                            </TooltipTrigger>
                                                                            <TooltipContent side="top" className="max-w-xs">
                                                                                <div className="space-y-2">
                                                                                    <div>
                                                                                        <p className="font-semibold text-sm">
                                                                                            {((appointment as any).appointment_type === 'BLOCK' || !appointment.patient_id)
                                                                                                ? `Bloqueio: ${(appointment as any).schedule_overrides?.block_title || (appointment as any).waiting_room_notes?.split(' • ')[0] || 'Compromisso Interno'}`
                                                                                                : (appointment.patient?.full_name || 'Paciente')}
                                                                                        </p>
                                                                                        {((appointment as any).appointment_type === 'BLOCK' || !appointment.patient_id) && ((appointment as any).schedule_overrides?.block_notes || (appointment as any).reception_notes || (appointment as any).waiting_room_notes?.includes(' • ')) && (
                                                                                            <p className="text-xs text-amber-300 font-medium mt-0.5">
                                                                                                <strong>Motivo:</strong> {(appointment as any).schedule_overrides?.block_notes || (appointment as any).reception_notes || (appointment as any).waiting_room_notes?.split(' • ').slice(1).join(' • ').split(' (Equipe')[0]}
                                                                                            </p>
                                                                                        )}
                                                                                        <p className="text-xs text-muted-foreground mt-0.5">
                                                                                            {appointment.patient?.phone ? `Tel: ${appointment.patient.phone}` : 'Compromisso Interno'}
                                                                                        </p>
                                                                                    </div>
                                                                                    <div className="text-xs space-y-1">
                                                                                        <p><strong>{profLabel.singular}:</strong> {profLabel.singular === 'Médico' ? 'Dr(a). ' : ''}{appointment.doctor?.user?.full_name || (appointment.doctor as any)?.full_name || 'Profissional'}</p>
                                                                                        {(appointment as any).co_doctor && (
                                                                                            <p><strong>Co-Terapeuta:</strong> {(appointment as any).co_doctor?.user?.full_name || (appointment as any).co_doctor?.full_name || 'Profissional'}</p>
                                                                                        )}
                                                                                        <p><strong>Horário:</strong> {appointment.appointment_time.substring(0, 5)} - {endTime}</p>
                                                                                        <p><strong>Status:</strong> <span className="capitalize">{appointment.status.replace('_', ' ').toLowerCase()}</span></p>
                                                                                        {appointment.status === 'NO_SHOW' && (appointment as any).no_show_reason && (
                                                                                            <p className="text-red-600"><strong>Motivo falta:</strong> {(appointment as any).no_show_reason}</p>
                                                                                        )}
                                                                                        {appointment.status === 'CANCELLED' && (appointment as any).cancellation_reason && (
                                                                                            <p className="text-red-600"><strong>Motivo cancelamento:</strong> {(appointment as any).cancellation_reason}</p>
                                                                                        )}
                                                                                        {(appointment as any).type && (
                                                                                            <p><strong>Tipo:</strong> {(appointment as any).type === 'TELEMEDICINA' ? 'Telemedicina' : 'Presencial'}</p>
                                                                                        )}
                                                                                        {(appointment as any).payment_type && (
                                                                                            <p><strong>Pagamento:</strong> {(appointment as any).payment_type === 'CONVENIO' ? 'Convênio' : 'Particular'}</p>
                                                                                        )}
                                                                                    </div>
                                                                                </div>
                                                                            </TooltipContent>
                                                                        </Tooltip>
                                                                    </TooltipProvider>
                                                                )
                                                            })}
                                                        </div>
                                                    )}
                                                </td>
                                            )
                                        })}
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
                ) : (
                /* ============ TIMELINE PARALELA POR TERAPEUTA (DIA E SEMANA) ============ */
                (() => {
                    const isWeekTimeline = view === 'week'
                    const isViewingToday = isSameDay(currentDate, new Date())
                    const currentHourSlot = !isWeekTimeline && isViewingToday
                        ? `${String(new Date().getHours()).padStart(2, '0')}:00`
                        : null
                    const gridColumns = isWeekTimeline
                        ? '224px repeat(7, minmax(156px, 1fr))'
                        : `224px repeat(${TIME_SLOTS.length}, minmax(136px, 1fr))`

                    const renderTherapistCard = (appointment: Appointment, doctor: any, doctorColor: typeof DOCTOR_COLORS[0]) => {
                        const apptStatus = String(appointment.status)
                        const isOnline = (appointment as any).appointment_type === 'online'
                        const isCancelled = apptStatus === 'CANCELLED'
                        const isCompleted = apptStatus === 'COMPLETED'
                        const duration = getAppointmentDuration(appointment, schedulesData)
                        const endTime = calcEndTime(appointment.appointment_time.substring(0, 5), duration)
                        const displayTitle = (appointment as any).appointment_type === 'STUDENT'
                            ? `Mentoria: ${(appointment as any).student?.full_name || (appointment as any).mentoring_notes || 'Mentoria'}`
                            : (appointment as any).appointment_type === 'SUPERVISION'
                                ? `Supervisão: ${(appointment as any).professional_supervised?.user?.full_name || (appointment as any).supervision_notes || 'Supervisão'}`
                                : ((appointment as any).appointment_type === 'BLOCK' || !appointment.patient)
                                    ? `[Bloqueio] ${(appointment as any).schedule_overrides?.block_title || 'Compromisso Interno'}`
                                    : appointment.patient.full_name

                        return (
                            <TooltipProvider key={appointment.id}>
                                <Tooltip delayDuration={200}>
                                    <TooltipTrigger asChild>
                                        <div
                                            draggable={!isCancelled && !isCompleted}
                                            onDragStart={(e) => handleDragStart(e, appointment)}
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                setSelectedAppointmentId(appointment.id)
                                                setDetailsDrawerOpen(true)
                                            }}
                                            className={cn(
                                                'w-full rounded-lg border-l-4 p-1.5 text-xs flex flex-col shadow-sm hover:shadow-md transition-all cursor-pointer',
                                                isCancelled
                                                    ? 'bg-red-50/90 dark:bg-red-950/20 border-l-red-500 text-red-700 dark:text-red-400 opacity-75'
                                                    : isCompleted
                                                        ? 'bg-gray-100 dark:bg-slate-800 border-l-gray-400 text-gray-500 opacity-70'
                                                        : `${doctorColor.bg} ${doctorColor.text} ${doctorColor.border.replace('border-', 'border-l-')}`,
                                                draggedAppointment?.id === appointment.id && 'opacity-50 border-dashed'
                                            )}
                                        >
                                            <div className={cn('font-bold truncate text-xs leading-tight', isCancelled && 'line-through')}>
                                                {displayTitle}
                                            </div>
                                            <div className="flex items-center gap-1 mt-0.5 text-[10px] font-medium opacity-90 tabular-nums">
                                                <Clock className="h-2.5 w-2.5 shrink-0" />
                                                <span>{appointment.appointment_time.substring(0, 5)} – {endTime}</span>
                                                {(appointment as any).series_id && (
                                                    <Repeat className="h-2.5 w-2.5 ml-0.5 text-blue-600 shrink-0" />
                                                )}
                                                {isOnline && (
                                                    <Video className="h-2.5 w-2.5 ml-0.5 text-emerald-700 shrink-0" />
                                                )}
                                            </div>

                                            <div className="flex items-center justify-between gap-1 mt-1.5">
                                                <div className="flex flex-wrap items-center gap-1 min-w-0">
                                                    {(appointment as any).co_doctor && (
                                                        <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-teal-800 bg-teal-100/90 px-1 py-0.5 rounded">
                                                            <Users className="w-2.5 h-2.5" />
                                                            Co
                                                        </span>
                                                    )}
                                                    {(apptStatus === 'WAITING' || (appointment as any).checkin_confirmed_at) && (
                                                        <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-teal-800 bg-teal-100/90 px-1.5 py-0.5 rounded">
                                                            <UserCheck className="w-2.5 h-2.5" />
                                                            Presente
                                                        </span>
                                                    )}
                                                    {apptStatus === 'CONFIRMED' && !(appointment as any).checkin_confirmed_at && (
                                                        <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-800 bg-emerald-100/90 px-1.5 py-0.5 rounded">
                                                            <CheckCircle2 className="w-2.5 h-2.5" />
                                                            Confirmado
                                                        </span>
                                                    )}
                                                    {(apptStatus === 'SCHEDULED' || apptStatus === 'PENDING_PAYMENT' || apptStatus === 'PENDING') && (
                                                        <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-800 bg-amber-100/90 px-1.5 py-0.5 rounded">
                                                            <Clock className="w-2.5 h-2.5" />
                                                            A Confirmar
                                                        </span>
                                                    )}
                                                    {apptStatus === 'CHECKED_IN' && !(appointment as any).checkin_confirmed_at && (
                                                        <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-blue-800 bg-blue-100/90 px-1.5 py-0.5 rounded">
                                                            Recepção
                                                        </span>
                                                    )}
                                                    {isCompleted && (
                                                        <span className="text-[9px] font-medium text-slate-500">Concluído</span>
                                                    )}
                                                </div>

                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                                        <Button variant="ghost" size="icon" className="h-5 w-5 -mr-1 hover:bg-black/10 shrink-0">
                                                            <MoreVertical className="w-3 h-3" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                                                        <DropdownMenuItem onClick={() => {
                                                            setSelectedAppointmentId(appointment.id)
                                                            setDetailsDrawerOpen(true)
                                                        }}>
                                                            <User className="w-4 h-4 mr-2" />
                                                            Ver Detalhes
                                                        </DropdownMenuItem>
                                                        {!isCancelled && (
                                                            <DropdownMenuItem
                                                                onClick={() => {
                                                                    setSelectedAppointmentId(appointment.id)
                                                                    setDetailsDrawerOpen(true)
                                                                }}
                                                                className="text-emerald-700 dark:text-emerald-400 font-semibold"
                                                            >
                                                                <UserCheck className="w-4 h-4 mr-2 text-emerald-600" />
                                                                {apptStatus === 'IN_PROGRESS' || (appointment as any).doctor_checked_in_at || (appointment as any).checkin_confirmed_at || apptStatus === 'WAITING' ? 'Ver Atendimento / Prontuário' : 'Paciente Compareceu (Check-in)'}
                                                            </DropdownMenuItem>
                                                        )}
                                                        {apptStatus === 'NO_SHOW' && (
                                                            <DropdownMenuItem
                                                                className="text-emerald-700 dark:text-emerald-400 font-semibold"
                                                                onClick={() => revertStatusMutation.mutate(appointment.id)}
                                                            >
                                                                <Undo2 className="w-4 h-4 mr-2 text-emerald-600" />
                                                                Desfazer Falta (Retornar)
                                                            </DropdownMenuItem>
                                                        )}
                                                        {(apptStatus === 'CONFIRMED' || apptStatus === 'PENDING_PAYMENT') && (
                                                            <DropdownMenuItem
                                                                className="text-amber-700 dark:text-amber-400 font-medium"
                                                                onClick={() => setCancellingId(appointment.id)}
                                                            >
                                                                <X className="w-4 h-4 mr-2" />
                                                                Cancelar
                                                            </DropdownMenuItem>
                                                        )}
                                                        {(appointment as any).series_id && (apptStatus === 'CONFIRMED' || apptStatus === 'PENDING_PAYMENT') && (
                                                            <>
                                                                <DropdownMenuItem onClick={() => setEditingSeriesId((appointment as any).series_id)}>
                                                                    <Repeat className="w-4 h-4 mr-2" />
                                                                    Editar Série
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    className="text-amber-700 dark:text-amber-400 font-medium"
                                                                    onClick={() => {
                                                                        setCancellingSeriesId((appointment as any).series_id)
                                                                        setCancelSeriesStep(1)
                                                                    }}
                                                                >
                                                                    <Repeat className="w-4 h-4 mr-2" />
                                                                    Cancelar Série
                                                                </DropdownMenuItem>
                                                            </>
                                                        )}
                                                        {canDeleteAppointment && (
                                                            <>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem
                                                                    className="text-destructive focus:text-destructive font-semibold"
                                                                    onClick={() => setDeletingAppointmentId(appointment.id)}
                                                                >
                                                                    <Trash2 className="w-4 h-4 mr-2" />
                                                                    Excluir da Grade
                                                                </DropdownMenuItem>
                                                            </>
                                                        )}
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </div>
                                        </div>
                                    </TooltipTrigger>
                                    <TooltipContent side="top" className="max-w-xs">
                                        <div className="space-y-1 text-xs">
                                            <p className="font-semibold text-sm">{displayTitle}</p>
                                            <p><strong>{profLabel.singular}:</strong> {doctor.user?.full_name || 'Profissional'}</p>
                                            {(appointment as any).co_doctor && (
                                                <p><strong>Co-Terapeuta:</strong> {(appointment as any).co_doctor?.user?.full_name || 'Profissional'}</p>
                                            )}
                                            <p><strong>Horário:</strong> {appointment.appointment_time.substring(0, 5)} – {endTime}</p>
                                            <p><strong>Status:</strong> <span className="capitalize">{apptStatus.replace('_', ' ').toLowerCase()}</span></p>
                                        </div>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        )
                    }

                    return (
                <div className={isWeekTimeline ? 'min-w-[1160px]' : 'min-w-[1260px]'}>
                    <div
                        className="grid border-b border-[#E3EAE6] dark:border-slate-800 sticky top-0 bg-[#FAFAF8]/95 dark:bg-slate-900/95 backdrop-blur-sm z-10"
                        style={{ gridTemplateColumns: gridColumns }}
                    >
                        <div className="py-2.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-r border-[#E3EAE6] dark:border-slate-800 flex items-center justify-between sticky left-0 bg-[#FAFAF8]/95 dark:bg-slate-900/95 z-20">
                            <span>{profLabel.singular}</span>
                            <span className="text-[10px] font-medium normal-case text-[#155E4B] dark:text-emerald-300 bg-[#E6F2EE] dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
                                {isWeekTimeline ? 'Semana' : format(currentDate, 'dd/MM', { locale: ptBR })}
                            </span>
                        </div>
                        {isWeekTimeline ? (
                            days.map((day) => {
                                const todayCol = isSameDay(day, new Date())
                                return (
                                    <button
                                        key={day.toISOString()}
                                        type="button"
                                        onClick={() => {
                                            setSelectedDate(day)
                                            setView('day')
                                        }}
                                        title={`Abrir horários detalhados de ${format(day, "EEEE, d 'de' MMMM", { locale: ptBR })}`}
                                        className={cn(
                                            'py-2 px-2 text-center border-r last:border-r-0 border-[#EEF2F0] dark:border-slate-800 transition-colors hover:bg-[#F2F5F3] dark:hover:bg-slate-800/70 cursor-pointer',
                                            todayCol && 'bg-[#E6F2EE]/55 dark:bg-emerald-950/30'
                                        )}
                                    >
                                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                            {format(day, 'EEE', { locale: ptBR })}
                                        </div>
                                        <div
                                            className={cn(
                                                'mt-0.5 inline-flex items-center justify-center w-7 h-7 rounded-full text-sm font-bold tabular-nums',
                                                todayCol ? 'bg-[#155E4B] text-white' : 'text-foreground'
                                            )}
                                        >
                                            {format(day, 'd')}
                                        </div>
                                    </button>
                                )
                            })
                        ) : (
                            TIME_SLOTS.map((time) => {
                                const isCurrentHour = currentHourSlot === time
                                return (
                                    <div
                                        key={time}
                                        className={cn(
                                            'py-2 px-2 text-center text-xs font-medium border-r last:border-r-0 border-[#EEF2F0] dark:border-slate-800 tabular-nums flex items-center justify-center gap-1',
                                            isCurrentHour
                                                ? 'bg-[#E6F2EE]/80 dark:bg-emerald-950/40 text-[#155E4B] dark:text-emerald-300 font-semibold'
                                                : 'text-muted-foreground'
                                        )}
                                    >
                                        <span>{time}</span>
                                        {isCurrentHour && (
                                            <span className="w-1.5 h-1.5 rounded-full bg-[#155E4B] shrink-0" title="Horário atual" />
                                        )}
                                    </div>
                                )
                            })
                        )}
                    </div>

                    {activeTherapistsForTimeline.length === 0 ? (
                        <div className="py-16 text-center text-sm text-muted-foreground">
                            Nenhum profissional disponível para o filtro selecionado.
                        </div>
                    ) : (
                        activeTherapistsForTimeline.map((doctor: any) => {
                            const doctorColor = getDoctorColor(doctor.id)
                            const avail = professionalAvailability.find((p) => p.id === doctor.id)
                            const periodAppointments = isWeekTimeline
                                ? days.flatMap((d) => getAppointmentsForDay(d)).filter(
                                    (a) => a.doctor?.id === doctor.id || (a as any).co_doctor?.id === doctor.id
                                )
                                : getAppointmentsForDay(currentDate).filter(
                                    (a) => a.doctor?.id === doctor.id || (a as any).co_doctor?.id === doctor.id
                                )
                            const activePeriodCount = periodAppointments.filter((a) => String(a.status) !== 'CANCELLED').length

                            return (
                                <div
                                    key={doctor.id}
                                    className="grid border-b border-[#EEF2F0] dark:border-slate-800 min-h-[104px]"
                                    style={{ gridTemplateColumns: gridColumns }}
                                >
                                    <div className="p-3 border-r border-[#E3EAE6] dark:border-slate-800 bg-[#FAFAF8]/95 dark:bg-slate-900/80 flex flex-col justify-center sticky left-0 z-[5]">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span
                                                className={cn(
                                                    'w-2 h-2 rounded-full shrink-0',
                                                    avail?.isBusy ? 'bg-rose-500' : 'bg-[#155E4B]'
                                                )}
                                                title={avail?.isBusy ? 'Em atendimento agora' : 'Livre agora'}
                                            />
                                            <span className="text-xs font-semibold text-foreground truncate">
                                                {doctor.user?.full_name || 'Profissional'}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between gap-2 pl-4 mt-1">
                                            <span className="text-[11px] text-muted-foreground truncate">
                                                {doctor.specialty || 'Geral'}
                                            </span>
                                            <span className="text-[10px] font-medium text-[#526660] dark:text-slate-400 bg-white dark:bg-slate-800 border border-[#E3EAE6] dark:border-slate-700 px-1.5 py-0.5 rounded-full shrink-0 tabular-nums">
                                                {activePeriodCount === 0
                                                    ? 'Livre'
                                                    : activePeriodCount === 1
                                                        ? '1 sessão'
                                                        : `${activePeriodCount} sessões`}
                                            </span>
                                        </div>
                                    </div>

                                    {isWeekTimeline ? (
                                        days.map((day) => {
                                            const todayCol = isSameDay(day, new Date())
                                            const dayStr = format(day, 'yyyy-MM-dd')
                                            const dayCellAppointments = periodAppointments.filter(
                                                (a) => a.appointment_date === dayStr
                                            )

                                            return (
                                                <div
                                                    key={`${doctor.id}-${dayStr}`}
                                                    onClick={() => {
                                                        if (dayCellAppointments.length === 0) {
                                                            setPreselectedSlot({
                                                                date: dayStr,
                                                                time: '08:00',
                                                                doctorId: doctor.id,
                                                            })
                                                            setIsEncaixeMode(false)
                                                            setManualAppointmentOpen(true)
                                                        }
                                                    }}
                                                    onDragOver={(e) => {
                                                        if (draggedAppointment?.doctor?.id === doctor.id) {
                                                            handleDragOver(e, day, draggedAppointment.appointment_time?.substring(0, 5) || '08:00')
                                                        }
                                                    }}
                                                    onDrop={(e) => {
                                                        if (draggedAppointment?.doctor?.id === doctor.id) {
                                                            handleDrop(e, day, draggedAppointment.appointment_time?.substring(0, 5) || '08:00')
                                                        }
                                                    }}
                                                    className={cn(
                                                        'p-1.5 border-r last:border-r-0 border-[#F1F5F3] dark:border-slate-800/80 transition-colors cursor-pointer relative',
                                                        todayCol && 'bg-[#E6F2EE]/15 dark:bg-emerald-950/10',
                                                        'hover:bg-slate-50/80 dark:hover:bg-slate-900/40'
                                                    )}
                                                >
                                                    {dayCellAppointments.length > 0 && (
                                                        <div className="flex flex-col gap-1.5">
                                                            {dayCellAppointments.map((appointment) =>
                                                                renderTherapistCard(appointment, doctor, doctorColor)
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            )
                                        })
                                    ) : (
                                        TIME_SLOTS.map((time) => {
                                            const slotHour = parseInt(time.split(':')[0], 10)
                                            const isCurrentHour = currentHourSlot === time
                                            const cellAppointments = periodAppointments.filter(
                                                (a) => parseInt(a.appointment_time?.substring(0, 2) || '-1', 10) === slotHour
                                            )
                                            const freeStatus = showFreeSlots ? getSlotFreeStatus(currentDate, time) : null
                                            const isDoctorFreeHere = Boolean(freeStatus?.freeDoctors?.some((fd) => fd.id === doctor.id))

                                            return (
                                                <div
                                                    key={`${doctor.id}-${time}`}
                                                    onClick={() => {
                                                        if (cellAppointments.length === 0) {
                                                            setPreselectedSlot({
                                                                date: format(currentDate, 'yyyy-MM-dd'),
                                                                time,
                                                                doctorId: doctor.id,
                                                            })
                                                            setIsEncaixeMode(false)
                                                            setManualAppointmentOpen(true)
                                                        }
                                                    }}
                                                    onDragOver={(e) => cellAppointments.length === 0 && draggedAppointment?.doctor?.id === doctor.id && handleDragOver(e, currentDate, time)}
                                                    onDrop={(e) => cellAppointments.length === 0 && draggedAppointment?.doctor?.id === doctor.id && handleDrop(e, currentDate, time)}
                                                    className={cn(
                                                        'p-1.5 border-r last:border-r-0 border-[#F1F5F3] dark:border-slate-800/80 transition-colors cursor-pointer relative',
                                                        isCurrentHour && !showFreeSlots && 'bg-[#E6F2EE]/20 dark:bg-emerald-950/10',
                                                        showFreeSlots && isDoctorFreeHere
                                                            ? 'bg-[#E6F2EE]/70 hover:bg-[#D5EAE3] dark:bg-emerald-950/30'
                                                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-900/40'
                                                    )}
                                                >
                                                    {cellAppointments.length > 0 ? (
                                                        <div className="flex flex-col gap-1.5">
                                                            {cellAppointments.map((appointment) =>
                                                                renderTherapistCard(appointment, doctor, doctorColor)
                                                            )}
                                                        </div>
                                                    ) : showFreeSlots && isDoctorFreeHere ? (
                                                        <div className="h-full min-h-[72px] flex items-center justify-center">
                                                            <span className="text-[10px] font-medium text-[#155E4B] bg-white/90 px-2 py-0.5 rounded-full border border-[#C6E1D7]">
                                                                Livre
                                                            </span>
                                                        </div>
                                                    ) : null}
                                                </div>
                                            )
                                        })
                                    )}
                                </div>
                            )
                        })
                    )}
                </div>
                    )
                })()
                )}
            </Card>

            {/* Cancel Dialog */}
            <Dialog open={!!cancellingId} onOpenChange={(open) => !open && setCancellingId(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Cancelar Agendamento</DialogTitle>
                        <DialogDescription>
                            O paciente será notificado e o reembolso será processado se aplicável.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <Label>Motivo do cancelamento</Label>
                            <Textarea
                                placeholder="Informe o motivo do cancelamento (mínimo de 3 caracteres)..."
                                value={cancelReason}
                                onChange={(e) => setCancelReason(e.target.value)}
                                rows={3}
                            />
                            {cancelReason.length > 0 && cancelReason.trim().length < 3 && (
                                <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                                    O motivo deve ter pelo menos 3 caracteres ({cancelReason.trim().length}/3).
                                </p>
                            )}
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setCancellingId(null)}>Voltar</Button>
                        <Button
                            variant="destructive"
                            onClick={() => cancelMutation.mutate()}
                            disabled={cancelMutation.isPending || cancelReason.trim().length < 3}
                        >
                            {cancelMutation.isPending && (
                                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                            )}
                            Confirmar Cancelamento
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Dialog de Exclusão Individual de Agendamento da Grade */}
            <Dialog open={!!deletingAppointmentId} onOpenChange={(open) => !open && setDeletingAppointmentId(null)}>
                <DialogContent className="max-w-md rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-destructive">
                            <Trash2 className="h-5 w-5" />
                            <span>Excluir Agendamento da Grade</span>
                        </DialogTitle>
                        <DialogDescription>
                            Tem certeza que deseja remover este agendamento da grade? Esta ação liberará permanentemente o horário na agenda e não pode ser desfeita.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-2">
                        <div className="bg-red-50 dark:bg-red-950/30 p-3.5 rounded-xl border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300">
                            O agendamento será apagado do sistema e o horário voltará a ficar disponível para novos atendimentos.
                        </div>
                    </div>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button variant="outline" onClick={() => setDeletingAppointmentId(null)}>
                            Voltar
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() => deletingAppointmentId && deleteAppointmentMutation.mutate(deletingAppointmentId)}
                            disabled={deleteAppointmentMutation.isPending}
                            className="font-semibold"
                        >
                            {deleteAppointmentMutation.isPending && (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            )}
                            Confirmar Exclusão
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Dialog de Exclusão em Lote de Cancelados */}
            <Dialog open={batchCleaningOpen} onOpenChange={setBatchCleaningOpen}>
                <DialogContent className="max-w-md rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-destructive">
                            <Trash2 className="h-5 w-5" />
                            <span>Limpar Agendamentos Cancelados</span>
                        </DialogTitle>
                        <DialogDescription>
                            Você selecionou limpar todos os agendamentos cancelados deste período.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-2">
                        <div className="bg-red-50 dark:bg-red-950/30 p-3.5 rounded-xl border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300">
                            ATENÇÃO: Serão excluídos permanentemente <strong>{cancelledInCurrentPeriod.length}</strong> agendamento(s) cancelado(s) visíveis na grade deste período.
                        </div>
                    </div>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button variant="outline" onClick={() => setBatchCleaningOpen(false)}>
                            Voltar
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() => batchDeleteCancelledMutation.mutate(cancelledInCurrentPeriod.map(a => a.id))}
                            disabled={batchDeleteCancelledMutation.isPending}
                            className="font-semibold"
                        >
                            {batchDeleteCancelledMutation.isPending && (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            )}
                            Excluir Todos os Cancelados
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Cancel Series - Step 1: First Confirmation */}
            <Dialog open={!!cancellingSeriesId && cancelSeriesStep === 1} onOpenChange={(open) => {
                if (!open) {
                    setCancellingSeriesId(null)
                    setCancelSeriesStep(1)
                }
            }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Repeat className="h-5 w-5 text-destructive" />
                            Cancelar Série Recorrente
                        </DialogTitle>
                        <DialogDescription>
                            Deseja cancelar a série recorrente inteira? Todos os agendamentos futuros desta série serão cancelados.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <div className="bg-yellow-50 p-3 rounded-lg flex gap-3 border border-yellow-200">
                            <AlertTriangle className="h-5 w-5 text-yellow-600 flex-shrink-0" />
                            <p className="text-sm text-yellow-800">
                                Apenas os agendamentos futuros com status &quot;Confirmado&quot; ou &quot;Pendente&quot; serão cancelados. Atendimentos já realizados não serão afetados.
                            </p>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => {
                            setCancellingSeriesId(null)
                            setCancelSeriesStep(1)
                        }}>Voltar</Button>
                        <Button variant="destructive" onClick={() => setCancelSeriesStep(2)}>
                            Sim, cancelar série
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Cancel Series - Step 2: Final Confirmation */}
            <Dialog open={!!cancellingSeriesId && cancelSeriesStep === 2} onOpenChange={(open) => {
                if (!open) {
                    setCancellingSeriesId(null)
                    setCancelSeriesStep(1)
                }
            }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-destructive">
                            <AlertTriangle className="h-5 w-5" />
                            Confirmação Final
                        </DialogTitle>
                        <DialogDescription>
                            Esta ação é irreversível. Todos os agendamentos futuros desta série serão cancelados permanentemente.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <div className="bg-red-50 p-4 rounded-lg border border-red-200">
                            <p className="text-sm text-red-800 font-medium">
                                Tem certeza absoluta que deseja prosseguir com o cancelamento de toda a série recorrente?
                            </p>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setCancelSeriesStep(1)}>Voltar</Button>
                        <Button
                            variant="destructive"
                            onClick={() => cancelSeriesMutation.mutate()}
                            disabled={cancelSeriesMutation.isPending}
                        >
                            {cancelSeriesMutation.isPending && (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            )}
                            Confirmar Cancelamento da Série
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Manual Appointment Modal */}
            <ManualAppointmentModal
                open={manualAppointmentOpen}
                isEncaixe={isEncaixeMode}
                onOpenChange={(open) => {
                    setManualAppointmentOpen(open)
                    if (!open) {
                        setPreselectedSlot(null)
                        setIsEncaixeMode(false)
                    }
                }}
                preselectedDoctorId={preselectedSlot?.doctorId || (selectedDoctorIds.length === 1 ? selectedDoctorIds[0] : (isDoctor && user ? doctorsList?.find((d: any) => d.user_id === user.id)?.id : undefined))}
                preselectedDate={preselectedSlot?.date}
                preselectedTime={preselectedSlot?.time}
                onSuccess={(appointmentDate) => {
                    // Navigate agenda to created appointment date so it appears immediately
                    setSelectedDate(parseISO(appointmentDate))
                }}
                onOpenBlockSchedule={() => {
                    setManualAppointmentOpen(false)
                    setBlockModalOpen(true)
                }}
            />

            {/* Modal de Bloqueio / Compromisso Interno */}
            <BlockScheduleModal
                open={blockModalOpen}
                onOpenChange={setBlockModalOpen}
                preselectedDate={preselectedSlot?.date}
                preselectedTime={preselectedSlot?.time}
                preselectedDoctorId={preselectedSlot?.doctorId || (selectedDoctorIds.length === 1 ? selectedDoctorIds[0] : (isDoctor && user ? doctorsList?.find((d: any) => d.user_id === user.id)?.id : undefined))}
                doctors={doctorsList}
                onSuccess={(appointmentDate) => {
                    setSelectedDate(parseISO(appointmentDate))
                }}
            />

            <RecurringSeriesListModal
                open={recurringSeriesListOpen}
                onOpenChange={setRecurringSeriesListOpen}
                initialDoctorId={selectedDoctorIds.length === 1 ? selectedDoctorIds[0] : undefined}
                doctors={doctorsList}
                onNewSeries={() => {
                    setRecurringSeriesListOpen(false)
                    setRecurringAppointmentOpen(true)
                }}
                onEditSeries={(seriesId) => {
                    setRecurringSeriesListOpen(false)
                    setEditingSeriesId(seriesId)
                }}
                onNavigateToDate={(dateStr, doctorId) => {
                    try {
                        const targetDate = parseISO(dateStr)
                        if (!isNaN(targetDate.getTime())) {
                            setSelectedDate(targetDate)
                        }
                    } catch (e) {
                        console.error('Erro ao navegar data:', e)
                    }
                    if (doctorId) {
                        setSelectedDoctorIds([doctorId])
                    }
                    setRecurringSeriesListOpen(false)
                    toast.info(`Navegando para ${format(parseISO(dateStr), 'dd/MM/yyyy')} na agenda.`)
                }}
            />

            <RecurringAppointmentModal
                open={recurringAppointmentOpen}
                onOpenChange={setRecurringAppointmentOpen}
                defaultDoctorId={selectedDoctorIds.length === 1 ? selectedDoctorIds[0] : (isDoctor && user ? doctorsList?.find((d: any) => d.user_id === user.id)?.id : undefined)}
                onSuccess={(details) => {
                    queryClient.invalidateQueries({ queryKey: ['appointments'], exact: false })
                    queryClient.invalidateQueries({ queryKey: ['recurring-series-list'], exact: false })
                    if (details?.startDate) {
                        try {
                            const targetDate = parseISO(details.startDate)
                            if (!isNaN(targetDate.getTime())) {
                                setSelectedDate(targetDate)
                            }
                        } catch (e) {
                            console.error('Erro ao navegar data:', e)
                        }
                    }
                    if (details?.doctorId) {
                        setSelectedDoctorIds([details.doctorId])
                    }
                }}
            />

            <EditSeriesModal
                open={!!editingSeriesId}
                onOpenChange={(open) => !open && setEditingSeriesId(null)}
                seriesId={editingSeriesId}
                onSuccess={() => {
                    queryClient.invalidateQueries({ queryKey: ['appointments'], exact: false })
                }}
            />

            <TherapistAbsenceModal
                open={absenceModalOpen}
                onOpenChange={setAbsenceModalOpen}
                onSuccess={() => {
                    queryClient.invalidateQueries({ queryKey: ['appointments'], exact: false })
                }}
            />

            <SlotSuggestionModal
                open={suggestionModalOpen}
                onOpenChange={setSuggestionModalOpen}
            />

            <AppointmentDetailsDrawer
                appointmentId={selectedAppointmentId}
                isOpen={detailsDrawerOpen}
                onClose={() => {
                    setDetailsDrawerOpen(false)
                    setSelectedAppointmentId(null)
                }}
            />

            <RoomQrModal
                open={qrModalOpen}
                onOpenChange={setQrModalOpen}
                hideTrigger
            />

            {/* Reschedule Confirmation Dialog */}
            <Dialog open={rescheduleConfirmOpen} onOpenChange={setRescheduleConfirmOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Clock className="h-5 w-5 text-primary" />
                            Confirmar Reagendamento
                        </DialogTitle>
                        <DialogDescription>
                            Você está movendo o agendamento de <strong>{draggedAppointment?.patient.full_name}</strong>.
                        </DialogDescription>
                    </DialogHeader>

                    {draggedAppointment && dropTarget && (
                        <div className="py-4 space-y-4">
                            <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                                <div className="text-sm">
                                    <p className="text-muted-foreground">Original</p>
                                    <p className="font-medium">
                                        {format(new Date(draggedAppointment.appointment_date), "dd/MM 'às' ")}
                                        {draggedAppointment.appointment_time.substring(0, 5)}
                                    </p>
                                </div>
                                <ArrowRight className="h-4 w-4 text-primary" />
                                <div className="text-sm text-right">
                                    <p className="text-muted-foreground">Novo Horário</p>
                                    <p className="font-medium text-primary">
                                        {format(dropTarget.date, "dd/MM 'às' ")}
                                        {dropTarget.time}
                                    </p>
                                </div>
                            </div>

                            <div className="bg-yellow-50 p-3 rounded-lg flex gap-3 border border-yellow-200">
                                <AlertTriangle className="h-5 w-5 text-yellow-600 flex-shrink-0" />
                                <p className="text-sm text-yellow-800">
                                    O paciente receberá uma notificação sobre a alteração do horário.
                                </p>
                            </div>
                        </div>
                    )}

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setRescheduleConfirmOpen(false)}>
                            Cancelar
                        </Button>
                        <Button onClick={() => rescheduleMutation.mutate()} disabled={rescheduleMutation.isPending}>
                            {rescheduleMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Confirmar Mudança
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal/Drawer de Visualização Geral do Mural de Recados */}
            {isMuralOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/60 backdrop-blur-sm transition-all duration-300">
                    <div className="w-full max-w-2xl h-full bg-slate-50 dark:bg-slate-950 border-l border-white/10 dark:border-slate-800 shadow-2xl p-6 flex flex-col justify-between animate-in slide-in-from-right duration-300">
                        <div className="flex-1 flex flex-col min-h-0">
                            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
                                <div className="flex items-center gap-2">
                                    <Megaphone className="w-5 h-5 text-[#155E4B]" />
                                    <h3 className="text-lg font-bold text-slate-950 dark:text-slate-50">Mural de Recados</h3>
                                    <Link 
                                        href="/dashboard/help#mural-de-recados" 
                                        target="_blank"
                                        className="text-slate-400 hover:text-[#155E4B] transition-colors"
                                        title="Para que serve? Clique para abrir o guia de ajuda."
                                    >
                                        <HelpCircle className="w-4 h-4" />
                                    </Link>
                                </div>
                                <div className="flex items-center gap-2">
                                    {canManageBulletins && (
                                        <Button
                                            onClick={() => {
                                                setEditingBulletin(null)
                                                setBulletinTitle('')
                                                setBulletinContent('')
                                                setBulletinType('info')
                                                setBulletinTarget('internal')
                                                setBulletinPinned(false)
                                                setIsCreateOpen(true)
                                            }}
                                            size="sm"
                                            className="bg-[#155E4B] hover:bg-[#114D3D] text-white rounded-lg flex items-center gap-1.5 shadow-sm font-semibold"
                                        >
                                            <Plus className="w-4 h-4" />
                                            Novo Comunicado
                                        </Button>
                                    )}
                                    <Button 
                                        onClick={() => setIsMuralOpen(false)}
                                        variant="ghost" 
                                        size="icon" 
                                        className="rounded-full hover:bg-slate-200 dark:hover:bg-slate-800"
                                    >
                                        <X className="w-4 h-4" />
                                    </Button>
                                </div>
                            </div>

                            {/* Conteúdo do Mural */}
                            <div className="flex-1 overflow-y-auto py-6 pr-1 space-y-4" style={{ scrollbarWidth: 'thin' }}>
                                {bulletinsLoading ? (
                                    <div className="flex flex-col items-center justify-center py-20">
                                        <Loader2 className="w-8 h-8 text-amber-500 animate-spin mb-2" />
                                        <span className="text-sm text-muted-foreground">Carregando mural de comunicados...</span>
                                    </div>
                                ) : bulletins.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-20 text-center bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8">
                                        <Megaphone className="w-12 h-12 text-slate-400 mb-3 opacity-40" />
                                        <p className="font-semibold text-slate-700 dark:text-slate-300">Nenhum recado cadastrado</p>
                                        <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                                            Avisos importantes, comunicados internos e notas da clínica aparecerão aqui.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="grid gap-4 sm:grid-cols-1 md:grid-cols-2">
                                        {bulletins.map((b: any) => {
                                            const typeStyles = {
                                                info: 'bg-blue-50/80 dark:bg-blue-950/20 border-blue-200/50 dark:border-blue-800/30 text-blue-950 dark:text-blue-200',
                                                success: 'bg-emerald-50/80 dark:bg-emerald-950/20 border-emerald-200/50 dark:border-emerald-800/30 text-emerald-950 dark:text-emerald-200',
                                                warning: 'bg-amber-50/80 dark:bg-amber-950/20 border-amber-200/50 dark:border-amber-800/30 text-amber-950 dark:text-amber-200',
                                                alert: 'bg-rose-50/80 dark:bg-rose-950/20 border-rose-200/50 dark:border-rose-800/30 text-rose-950 dark:text-rose-200',
                                            }[b.type || 'info'] || 'bg-white dark:bg-slate-900 border-slate-200 text-slate-950'

                                            const badgeTarget = {
                                                internal: { label: 'Interno', style: 'bg-slate-200/60 dark:bg-slate-800 text-slate-800 dark:text-slate-300' },
                                                patients: { label: 'Pacientes', style: 'bg-blue-100/60 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300' },
                                                all: { label: 'Todos', style: 'bg-indigo-100/60 dark:bg-indigo-900/30 text-indigo-800 dark:text-indigo-300' },
                                            }[b.target || 'internal'] || { label: 'Interno', style: 'bg-slate-200/60 dark:bg-slate-800 text-slate-800 dark:text-slate-350' }

                                            return (
                                                <div 
                                                    key={b.id} 
                                                    className={`relative group p-5 rounded-2xl border backdrop-blur-md transition-all duration-300 hover:shadow-md flex flex-col justify-between bg-white dark:bg-slate-900/90 ${typeStyles} ${b.is_pinned ? 'ring-1.5 ring-amber-500/30' : ''}`}
                                                >
                                                    <div>
                                                        <div className="flex items-start justify-between gap-2 mb-2">
                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                                <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold uppercase tracking-wider ${badgeTarget.style}`}>
                                                                    {badgeTarget.label}
                                                                </span>
                                                                {b.is_pinned && (
                                                                    <span className="flex items-center gap-0.5 text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                                                                        <Pin className="w-3.5 h-3.5 fill-current rotate-45" />
                                                                        Fixado
                                                                    </span>
                                                                )}
                                                            </div>
                                                            
                                                            {/* Ações Rápidas (Apenas Admin/Recepção) */}
                                                            {canManageBulletins && (
                                                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                                                                    <button 
                                                                        onClick={() => handleTogglePin(b)}
                                                                        className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/5 text-muted-foreground transition-colors"
                                                                        title={b.is_pinned ? "Desfixar recado" : "Fixar no topo"}
                                                                    >
                                                                        <Pin className={`w-3.5 h-3.5 ${b.is_pinned ? 'fill-current rotate-45 text-amber-500' : ''}`} />
                                                                    </button>
                                                                    <button 
                                                                        onClick={() => handleStartEdit(b)}
                                                                        className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/5 text-muted-foreground transition-colors"
                                                                        title="Editar comunicado"
                                                                    >
                                                                        <Edit3 className="w-3.5 h-3.5" />
                                                                    </button>
                                                                    <button 
                                                                        onClick={() => setDeletingBulletinId(b.id)}
                                                                        className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/5 text-rose-600 hover:text-rose-700 transition-colors"
                                                                        title="Excluir comunicado"
                                                                    >
                                                                        <Trash2 className="w-3.5 h-3.5" />
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>

                                                        <h3 className="font-semibold text-sm mb-1 leading-snug">{b.title}</h3>
                                                        <p className="text-xs opacity-90 leading-relaxed whitespace-pre-line">{b.content}</p>
                                                    </div>

                                                    <div className="mt-4 pt-3 border-t border-black/5 dark:border-white/5 flex items-center justify-between text-[10px] opacity-75">
                                                        <span>Por: {b.author_name || 'Equipe CliniGo'}</span>
                                                        <span>{new Date(b.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</span>
                                                    </div>
                                                </div>
                                            )
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                            <Button
                                onClick={() => setIsMuralOpen(false)}
                                variant="outline"
                                className="rounded-md border-slate-200"
                            >
                                Fechar
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de Criação e Edição de Recados (Sobreposição) */}
            {isCreateOpen && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm transition-all duration-300">
                    <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-6 flex flex-col justify-between animate-in zoom-in-95 duration-200">
                        <div>
                            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                                <h3 className="text-base font-bold flex items-center gap-2">
                                    <Megaphone className="w-5 h-5 text-amber-500" />
                                    {editingBulletin ? 'Editar Comunicado' : 'Novo Comunicado'}
                                </h3>
                                <Button 
                                    onClick={() => {
                                        setIsCreateOpen(false)
                                        setEditingBulletin(null)
                                    }}
                                    variant="ghost" 
                                    size="icon" 
                                    className="rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                    <X className="w-4 h-4" />
                                </Button>
                            </div>

                            <form onSubmit={handleSaveBulletin} className="space-y-4 mt-6">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-semibold text-slate-500">Título do Comunicado</label>
                                    <Input
                                        value={bulletinTitle}
                                        onChange={(e) => setBulletinTitle(e.target.value)}
                                        placeholder="Ex: Reunião Geral de Equipe"
                                        required
                                        maxLength={100}
                                        className="rounded-xl"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-xs font-semibold text-slate-500">Conteúdo / Descrição</label>
                                    <Textarea
                                        value={bulletinContent}
                                        onChange={(e) => setBulletinContent(e.target.value)}
                                        placeholder="Digite a mensagem completa que deseja transmitir..."
                                        rows={4}
                                        required
                                        className="rounded-xl resize-none"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <label className="text-xs font-semibold text-slate-500">Visualização / Destino</label>
                                        <select
                                            value={bulletinTarget}
                                            onChange={(e: any) => setBulletinTarget(e.target.value as any)}
                                            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            <option value="internal">Apenas Interno (Equipe)</option>
                                            <option value="patients">Apenas Pacientes (Portal)</option>
                                            <option value="all">Todos (Equipe e Portal)</option>
                                        </select>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="text-xs font-semibold text-slate-500">Tipo de Alerta</label>
                                        <select
                                            value={bulletinType}
                                            onChange={(e: any) => setBulletinType(e.target.value as any)}
                                            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            <option value="info">Informativo (Azul)</option>
                                            <option value="success">Positivo (Verde)</option>
                                            <option value="warning">Atenção (Amarelo)</option>
                                            <option value="alert">Urgente (Vermelho)</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 pt-2">
                                    <input
                                        type="checkbox"
                                        id="pinned"
                                        checked={bulletinPinned}
                                        onChange={(e) => setBulletinPinned(e.target.checked)}
                                        className="rounded border-slate-300 text-amber-500 focus:ring-amber-500 cursor-pointer"
                                    />
                                    <label htmlFor="pinned" className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1 cursor-pointer select-none">
                                        <Pin className="w-3.5 h-3.5 rotate-45 fill-current text-amber-500" />
                                        Fixar no topo do mural
                                    </label>
                                </div>
                            </form>
                        </div>

                        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 mt-6">
                            <Button
                                type="button"
                                onClick={() => setConfirmClearBulletinOpen(true)}
                                variant="outline"
                                size="sm"
                                className="rounded-md border-slate-200 text-slate-600"
                            >
                                Limpar
                            </Button>
                            
                            <div className="flex items-center gap-2">
                                <Button
                                    onClick={() => {
                                        setIsCreateOpen(false)
                                        setEditingBulletin(null)
                                    }}
                                    variant="ghost"
                                    size="sm"
                                    className="rounded-md text-slate-500"
                                >
                                    Cancelar
                                </Button>
                                <Button
                                    onClick={handleSaveBulletin}
                                    disabled={isSubmittingBulletin || !bulletinTitle.trim() || !bulletinContent.trim()}
                                    size="sm"
                                    className="bg-[#155E4B] hover:bg-[#114D3D] text-white rounded-md px-5 shadow-sm font-semibold"
                                >
                                    {isSubmittingBulletin ? (
                                        <>
                                            <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                                            Salvando...
                                        </>
                                    ) : (
                                        'Salvar'
                                    )}
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Confirmação editorial de exclusão de comunicado do Mural */}
            <Dialog open={!!deletingBulletinId} onOpenChange={(open) => !open && setDeletingBulletinId(null)}>
                <DialogContent className="max-w-md rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-destructive">
                            <Trash2 className="h-5 w-5" />
                            <span>Excluir comunicado</span>
                        </DialogTitle>
                        <DialogDescription>
                            Tem certeza que deseja excluir este comunicado do mural? Esta ação não pode ser desfeita.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button variant="outline" onClick={() => setDeletingBulletinId(null)}>
                            Voltar
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() => deletingBulletinId && handleDeleteBulletin(deletingBulletinId)}
                        >
                            Confirmar exclusão
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Confirmação editorial para limpar formulário de comunicado */}
            <Dialog open={confirmClearBulletinOpen} onOpenChange={setConfirmClearBulletinOpen}>
                <DialogContent className="max-w-md rounded-2xl">
                    <DialogHeader>
                        <DialogTitle>Limpar formulário</DialogTitle>
                        <DialogDescription>
                            Deseja limpar todos os campos preenchidos deste comunicado?
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button variant="outline" onClick={() => setConfirmClearBulletinOpen(false)}>
                            Cancelar
                        </Button>
                        <Button
                            className="bg-[#155E4B] hover:bg-[#114D3D] text-white"
                            onClick={() => {
                                setBulletinTitle('')
                                setBulletinContent('')
                                setBulletinType('info')
                                setBulletinTarget('internal')
                                setBulletinPinned(false)
                                setConfirmClearBulletinOpen(false)
                            }}
                        >
                            Limpar campos
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
