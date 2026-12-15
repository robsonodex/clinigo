'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useToast } from "@/components/ui/use-toast"
import { useAuth } from "@/lib/hooks/use-auth"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { Loader2, Plus, User, Stethoscope, Search, FileText, Calendar, Activity, FileSpreadsheet, RotateCw, Shield, X } from "lucide-react"
import PatientSelector, { type SelectedPatientSummary } from "@/components/prontuarios/patient-selector"
import PatientHistory from "@/components/prontuarios/patient-history"
import { MedicalRecord } from "@/lib/types/database"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { QuickPatientForm } from '@/components/appointments/QuickPatientForm'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

import { useProfessionalLabel } from '@/lib/hooks/use-professional-label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SessionPlansDropdown } from '@/components/session-plans/SessionPlansDropdown'

interface MonthOption {
    value: string
    label: string
}

function buildRecentMonthOptions(count = 12): MonthOption[] {
    const options: MonthOption[] = []
    const now = new Date()
    for (let i = 0; i < count; i++) {
        const ref = new Date(now.getFullYear(), now.getMonth() - i, 1)
        const year = ref.getFullYear()
        const month = String(ref.getMonth() + 1).padStart(2, '0')
        const formatted = format(ref, "MMMM 'de' yyyy", { locale: ptBR })
        const label = formatted.charAt(0).toUpperCase() + formatted.slice(1)
        options.push({ value: `${year}-${month}`, label })
    }
    return options
}

function getMonthDateRange(monthValue: string): { start: string; end: string } | null {
    if (!/^\d{4}-\d{2}$/.test(monthValue)) return null
    const [yearStr, monthStr] = monthValue.split('-')
    const year = Number(yearStr)
    const month = Number(monthStr)
    const lastDay = new Date(year, month, 0).getDate()
    return {
        start: `${yearStr}-${monthStr}-01`,
        end: `${yearStr}-${monthStr}-${String(lastDay).padStart(2, '0')}`,
    }
}

export default function ProntuariosPage() {
    const { toast } = useToast()
    const router = useRouter()
    const profLabel = useProfessionalLabel()
    const [search, setSearch] = useState('')
    const [selectedMonth, setSelectedMonth] = useState<string>('recent')
    const [startDate, setStartDate] = useState<string>('')
    const [endDate, setEndDate] = useState<string>('')
    const [filterDoctorId, setFilterDoctorId] = useState<string>('all')
    const [isLoading, setIsLoading] = useState(true)
    const [records, setRecords] = useState<any[]>([]) // Using any for transformed records
    const [totalRecords, setTotalRecords] = useState<number>(0)
    const [showNewRecordModal, setShowNewRecordModal] = useState(false)
    const [isCreating, setIsCreating] = useState(false)
    const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null)
    const [selectedPatientInfo, setSelectedPatientInfo] = useState<SelectedPatientSummary | null>(null)
    const [quickPatientData, setQuickPatientData] = useState<any>(null)
    const [isRegisteringPatient, setIsRegisteringPatient] = useState(false)
    const { user, profile, supabase } = useAuth()
    const [doctorId, setDoctorId] = useState<string | null>(null)
    const [hasPsicomotricidade, setHasPsicomotricidade] = useState(false)
    const [showPsicoModal, setShowPsicoModal] = useState(false)
    const [psicoPatientId, setPsicoPatientId] = useState<string | null>(null)
    const [clinicDoctors, setClinicDoctors] = useState<any[]>([])

    // Exportação Excel (exclusivo CLINIC_ADMIN / SUPER_ADMIN)
    const [showExportModal, setShowExportModal] = useState(false)
    const [exportMonth, setExportMonth] = useState<string>('all')
    const [exportStartDate, setExportStartDate] = useState<string>('')
    const [exportEndDate, setExportEndDate] = useState<string>('')
    const [exportDoctorId, setExportDoctorId] = useState<string>('all')
    const [exportPatientId, setExportPatientId] = useState<string | null>(null)
    const [isExporting, setIsExporting] = useState(false)

    const monthOptions = useMemo(() => buildRecentMonthOptions(12), [])
    const canExportExcel = profile?.role === 'CLINIC_ADMIN' || profile?.role === 'SUPER_ADMIN'
    const hasActiveFilters = Boolean(
        search.trim() || startDate || endDate || (filterDoctorId && filterDoctorId !== 'all')
    )
    
    const loadedDoctorsKeyRef = useRef<string | null>(null)
    const loadedPsicoClinicRef = useRef<string | null>(null)
    const userId = user?.id || null
    const profileRole = profile?.role || null
    const profileClinicId = profile?.clinic_id || null
    const effectiveClinicId = profileClinicId || (user?.user_metadata?.clinic_id as string | undefined) || null

    // Initialize doctorId from profile (apenas quando identidade/clínica mudam de fato)
    useEffect(() => {
        if (!userId || !profileRole) return
        if (profileRole === 'DOCTOR') {
            const key = `doctor:${userId}`
            if (loadedDoctorsKeyRef.current === key) return
            loadedDoctorsKeyRef.current = key
            fetchDoctorId()
        } else if (profileClinicId) {
            const key = `clinic:${profileClinicId}`
            if (loadedDoctorsKeyRef.current === key) return
            loadedDoctorsKeyRef.current = key
            fetchClinicDoctors()
        }
    }, [profileRole, profileClinicId, userId])

    // Verifica módulo de Psicomotricidade da clínica (uma única vez por clinicId)
    useEffect(() => {
        if (!effectiveClinicId || loadedPsicoClinicRef.current === effectiveClinicId) return
        loadedPsicoClinicRef.current = effectiveClinicId

        async function checkPsico(clinicId: string) {
            try {
                const { data } = await supabase
                    .from('clinica_modulos')
                    .select('ativo')
                    .eq('clinica_id', clinicId)
                    .eq('modulo_id', 'psicomotricidade_sensory')
                    .maybeSingle()
                if (data?.ativo) {
                    setHasPsicomotricidade(true)
                }
            } catch (e) {
                console.error('Error checking psicomotricidade module:', e)
            }
        }
        checkPsico(effectiveClinicId)
    }, [effectiveClinicId, supabase])

    async function fetchClinicDoctors() {
        if (!profile?.clinic_id) return
        try {
            const { data } = await supabase
                .from('doctors')
                .select('id, user:users(full_name)')
                .eq('clinic_id', profile.clinic_id)
            if (data) {
                setClinicDoctors(data)
                if (data.length === 1) {
                    setDoctorId((prev) => prev || data[0].id)
                }
            }
        } catch (e) {
            console.error('Error fetching clinic doctors:', e)
        }
    }

    async function fetchDoctorId() {
        if (!user) return
        try {
            const { data } = await supabase
                .from('doctors')
                .select('id')
                .eq('user_id', user.id)
                .maybeSingle()

            if (data) {
                setDoctorId(data.id)
            }
        } catch (e) {
            console.error('Error fetching doctor ID:', e)
        }
    }

    // Load Records com debounce ao buscar por paciente ou alteração de período
    const fetchRecords = useCallback(async (
        searchTerm: string = search,
        opts?: { start?: string; end?: string; docId?: string }
    ) => {
        const effectiveStart = opts?.start !== undefined ? opts.start : startDate
        const effectiveEnd = opts?.end !== undefined ? opts.end : endDate
        const effectiveDoctor = opts?.docId !== undefined ? opts.docId : filterDoctorId

        if (effectiveStart && effectiveEnd && effectiveStart > effectiveEnd) {
            toast({
                title: "Período inválido",
                description: "A data inicial não pode ser maior que a data final.",
                variant: "destructive"
            })
            return
        }

        setIsLoading(true)
        try {
            const params = new URLSearchParams()
            const trimmed = searchTerm.trim()
            if (trimmed) params.append('search', trimmed)
            if (effectiveStart) params.append('start_date', effectiveStart)
            if (effectiveEnd) params.append('end_date', effectiveEnd)
            if (effectiveDoctor && effectiveDoctor !== 'all') params.append('doctor_id', effectiveDoctor)

            const res = await fetch(`/api/medical-records?${params.toString()}`)
            if (res.ok) {
                const json = await res.json()
                const list = json?.data?.records || json?.records || []
                const total = json?.data?.total ?? list.length
                setRecords(list)
                setTotalRecords(total)
            } else {
                const err = await res.json().catch(() => null)
                toast({
                    title: "Erro ao carregar prontuários",
                    description: err?.error?.message || "Tente novamente.",
                    variant: "destructive"
                })
            }
        } catch (error) {
            console.error('Error fetching records:', error)
            toast({
                title: "Erro ao carregar prontuários",
                variant: "destructive"
            })
        } finally {
            setIsLoading(false)
        }
    }, [search, startDate, endDate, filterDoctorId, toast])

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchRecords(search)
        }, search ? 350 : 0)
        return () => clearTimeout(timer)
    }, [search, startDate, endDate, filterDoctorId, fetchRecords])

    const handleMonthChange = (value: string) => {
        setSelectedMonth(value)
        if (value === 'recent') {
            setStartDate('')
            setEndDate('')
            return
        }
        if (value === 'custom') return
        const range = getMonthDateRange(value)
        if (range) {
            setStartDate(range.start)
            setEndDate(range.end)
        }
    }

    const handleResetFilters = () => {
        setSearch('')
        setSelectedMonth('recent')
        setStartDate('')
        setEndDate('')
        setFilterDoctorId('all')
    }

    const handleOpenExportModal = () => {
        setExportMonth(selectedMonth === 'recent' ? 'all' : selectedMonth)
        setExportStartDate(startDate)
        setExportEndDate(endDate)
        setExportDoctorId(filterDoctorId)
        setExportPatientId(null)
        setShowExportModal(true)
    }

    const handleExportMonthChange = (value: string) => {
        setExportMonth(value)
        if (value === 'all') {
            setExportStartDate('')
            setExportEndDate('')
            return
        }
        if (value === 'custom') return
        const range = getMonthDateRange(value)
        if (range) {
            setExportStartDate(range.start)
            setExportEndDate(range.end)
        }
    }

    const handleDownloadExcel = async () => {
        if (exportStartDate && exportEndDate && exportStartDate > exportEndDate) {
            toast({
                title: "Período inválido",
                description: "A data inicial deve ser anterior ou igual à data final.",
                variant: "destructive"
            })
            return
        }

        setIsExporting(true)
        try {
            const params = new URLSearchParams()
            if (exportStartDate) params.append('start_date', exportStartDate)
            if (exportEndDate) params.append('end_date', exportEndDate)
            if (exportDoctorId && exportDoctorId !== 'all') params.append('doctor_id', exportDoctorId)
            if (exportPatientId) params.append('patient_id', exportPatientId)
            else if (search.trim()) params.append('search', search.trim())

            const res = await fetch(`/api/medical-records/export?${params.toString()}`, {
                method: 'GET',
                credentials: 'include',
            })

            if (!res.ok) {
                const err = await res.json().catch(() => null)
                const msg = err?.error?.message || err?.error || 'Não foi possível gerar a planilha.'
                toast({
                    title: "Exportação não concluída",
                    description: msg,
                    variant: "destructive"
                })
                return
            }

            const totalExported = res.headers.get('X-Total-Exported') || ''
            const contentDisp = res.headers.get('Content-Disposition') || ''
            const fileMatch = contentDisp.match(/filename="([^"]+)"/)
            const filename = fileMatch?.[1] || 'evolucoes_clinicas.xlsx'

            const blob = await res.blob()
            const url = URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = url
            link.download = filename
            document.body.appendChild(link)
            link.click()
            link.remove()
            URL.revokeObjectURL(url)

            setShowExportModal(false)
            toast({
                title: "Planilha gerada com sucesso",
                description: totalExported
                    ? `${totalExported} evoluções exportadas para Excel.`
                    : "Download do arquivo Excel iniciado.",
            })
        } catch (error) {
            console.error('Error exporting evolutions:', error)
            toast({
                title: "Erro ao exportar evoluções",
                description: "Falha de conexão ao gerar o arquivo Excel.",
                variant: "destructive"
            })
        } finally {
            setIsExporting(false)
        }
    }

    // Create new walk-in appointment and redirect to consultation
    const handleCreateRecord = async () => {
        if (!selectedPatientId && !quickPatientData) return

        setIsCreating(true)
        try {
            // If user is not a doctor, they might be a receptionist creating for a doctor.
            // But for now, let's assume current user is the doctor or we need to select one.
            // Simplification: If user is Doctor, use their ID.
            // If Receptionist, they might need to select a doctor.
            // For this fix, let's assume logged in doctor.
            // If doctorId is null, we might fail.
            const targetDoctorId = doctorId

            if (!targetDoctorId && profile?.role === 'DOCTOR') {
                // Try to fetch again or wait?
            }

            // Quick fix: if doctorId is missing and user is DOCTOR, we need it.
            // If user is RECEPTIONIST, they can't start "Atendimento" directly usually?
            // "Iniciar Atendimento" usually implies the doctor is doing it.
            // But if it's "Novo Prontuário" (New Record) -> implies creating an appointment.

            // Let's rely on the previously implemented logic.
            // If no doctorId (e.g. receptionist), we might need to prompt for doctor.
            // But let's restore the logic I wrote before.

            // 1. Create walk-in appointment (using manual API for direct creation)
            const payload: any = {
                clinic_id: profile?.clinic_id,
                doctor_id: targetDoctorId, // This might be null if not loaded!
                patient_id: selectedPatientId,
                quick_registration: quickPatientData,
                appointment_date: new Date().toISOString().split('T')[0],
                appointment_time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
                duration_minutes: 30,
                type: 'presencial',
                notes: 'Atendimento Prontuário Rápido (Avulso)',
                status: 'CONFIRMED',
                payment: {
                    type: 'courtesy',
                    notes: 'Atendimento via Prontuário'
                }
            }

            // If we don't have a doctor ID (e.g. reception), we can't create a 'presencial' appointment without a doctor.
            // This button "Iniciar Atendimento" suggests immediate action.
            // If doctorId is missing, we should probably throw or ask.
            // For now, if no doctorId, we can't proceed.
            if (!targetDoctorId) {
                toast({
                    title: "Selecione um profissional",
                    description: `Selecione um ${profLabel.singular.toLowerCase()} para iniciar o atendimento.`,
                    variant: "destructive"
                })
                setIsCreating(false)
                return
            }

            const response = await fetch('/api/appointments/manual', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            })

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || 'Erro ao criar agendamento')
            }

            toast({
                title: "Atendimento iniciado",
                description: "Redirecionando para o prontuário...",
            })

            // Redirect to the new appointment/consultation via new Prontuario UI
            router.push(`/dashboard/prontuarios/${data.appointment.id}`)

        } catch (error: any) {
            console.error('Error creating record:', error)
            toast({
                title: "Erro ao iniciar atendimento",
                description: error.message || "Tente novamente",
                variant: "destructive"
            })
            setIsCreating(false)
        }
    }

    // New handler for quick registration submit
    const handleQuickRegister = (data: any) => {
        setQuickPatientData(data)
        setIsRegisteringPatient(false)
    }

    // Reset states when modal closes
    const handleCloseModal = () => {
        setShowNewRecordModal(false)
        setSelectedPatientId(null)
        setSelectedPatientInfo(null)
        setQuickPatientData(null)
        setIsRegisteringPatient(false)
    }

    return (
        <div className="space-y-6 max-w-[1600px] mx-auto px-1 sm:px-4 py-2">
            {/* Cabeçalho Editorial */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-border">
                <div>
                    <h1 className="text-xl font-semibold text-foreground tracking-tight">Prontuários</h1>
                    <p className="text-xs text-muted-foreground mt-0.5">Gerencie prontuários e históricos clínicos de pacientes</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <SessionPlansDropdown className="h-9 min-h-[44px] sm:min-h-[36px]" />
                    {canExportExcel && (
                        <Button
                            type="button"
                            variant="outline"
                            onClick={handleOpenExportModal}
                            className="h-9 min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium gap-1.5 rounded-md border-border shadow-none"
                        >
                            <FileSpreadsheet className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                            <span>Exportar Excel</span>
                        </Button>
                    )}
                    <Button
                        type="button"
                        onClick={() => setShowNewRecordModal(true)}
                        className="h-9 min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium gap-1.5 rounded-md bg-primary hover:bg-primary/90 text-primary-foreground shadow-none border-0"
                    >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>Novo Prontuário</span>
                    </Button>
                </div>
            </div>

            {/* Barra de Filtros e Busca — Cantos uniformes 8px e sem texto cortado */}
            <div className="bg-card border border-border rounded-xl p-3.5 sm:p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                    <div className={clinicDoctors.length > 0 ? 'lg:col-span-4 space-y-1.5' : 'lg:col-span-6 space-y-1.5'}>
                        <Label className="text-xs font-medium text-muted-foreground">Paciente</Label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <Input
                                placeholder="Buscar paciente..."
                                className="pl-9 pr-3 min-h-[40px] sm:min-h-[36px] h-10 sm:h-9 rounded-md text-sm"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') fetchRecords(search)
                                }}
                            />
                        </div>
                    </div>

                    <div className="lg:col-span-2 space-y-1.5">
                        <Label className="text-xs font-medium text-muted-foreground">Mês de Referência</Label>
                        <Select value={selectedMonth} onValueChange={handleMonthChange}>
                            <SelectTrigger className="min-h-[40px] sm:min-h-[36px] h-10 sm:h-9 rounded-md text-xs sm:text-sm">
                                <SelectValue placeholder="Mais recentes" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="recent">Mais recentes</SelectItem>
                                {monthOptions.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </SelectItem>
                                ))}
                                <SelectItem value="custom">Personalizado</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="lg:col-span-2 space-y-1.5">
                        <Label className="text-xs font-medium text-muted-foreground">Data Inicial</Label>
                        <Input
                            type="date"
                            value={startDate}
                            onChange={(e) => {
                                setStartDate(e.target.value)
                                setSelectedMonth(e.target.value || endDate ? 'custom' : 'recent')
                            }}
                            className="min-h-[40px] sm:min-h-[36px] h-10 sm:h-9 rounded-md text-xs sm:text-sm tabular-nums"
                        />
                    </div>

                    <div className="lg:col-span-2 space-y-1.5">
                        <Label className="text-xs font-medium text-muted-foreground">Data Final</Label>
                        <Input
                            type="date"
                            value={endDate}
                            onChange={(e) => {
                                setEndDate(e.target.value)
                                setSelectedMonth(startDate || e.target.value ? 'custom' : 'recent')
                            }}
                            className="min-h-[40px] sm:min-h-[36px] h-10 sm:h-9 rounded-md text-xs sm:text-sm tabular-nums"
                        />
                    </div>

                    {clinicDoctors.length > 0 && (
                        <div className="sm:col-span-2 lg:col-span-2 space-y-1.5">
                            <Label className="text-xs font-medium text-muted-foreground">{profLabel.singular}</Label>
                            <Select value={filterDoctorId} onValueChange={setFilterDoctorId}>
                                <SelectTrigger className="min-h-[40px] sm:min-h-[36px] h-10 sm:h-9 rounded-md text-xs sm:text-sm">
                                    <SelectValue placeholder="Todos" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">Todos</SelectItem>
                                    {clinicDoctors.map((doc: any) => (
                                        <SelectItem key={doc.id} value={doc.id}>
                                            {doc.user?.full_name || 'Profissional'}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-12 pt-1 justify-between">
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => fetchRecords(search)}
                                disabled={isLoading}
                                className="min-h-[40px] sm:min-h-[34px] h-10 sm:h-8 px-3.5 rounded-md text-xs font-medium"
                            >
                                <Search className="w-3.5 h-3.5 mr-1.5" />
                                Buscar
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => fetchRecords(search)}
                                disabled={isLoading}
                                title="Atualizar lista"
                                className="min-h-[40px] sm:min-h-[34px] h-10 sm:h-8 px-3 rounded-md text-xs text-muted-foreground hover:text-foreground"
                            >
                                <RotateCw className={`w-3.5 h-3.5 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
                                Atualizar
                            </Button>
                            {hasActiveFilters && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={handleResetFilters}
                                    disabled={isLoading}
                                    className="min-h-[40px] sm:min-h-[34px] h-10 sm:h-8 px-3 rounded-md text-xs text-muted-foreground hover:text-foreground"
                                >
                                    <X className="w-3.5 h-3.5 mr-1" />
                                    Limpar filtros
                                </Button>
                            )}
                        </div>
                        {!isLoading && records.length > 0 && (
                            <p className="text-xs text-muted-foreground tabular-nums">
                                {totalRecords > records.length
                                    ? `Exibindo ${records.length} de ${totalRecords} registros${canExportExcel ? ' (use Exportar Excel para baixar todos)' : ''}.`
                                    : `${records.length} ${records.length === 1 ? 'registro exibido' : 'registros exibidos'}.`}
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {/* Tabela Editorial Limpa */}
            <Card className="rounded-xl border border-border shadow-none overflow-hidden bg-card">
                <CardContent className="p-0">
                    {isLoading ? (
                        <div className="flex justify-center p-12">
                            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                        </div>
                    ) : records.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-14 text-center">
                            <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center mb-3">
                                <FileText className="h-6 w-6 text-muted-foreground" />
                            </div>
                            <p className="text-sm font-medium text-foreground">Nenhum prontuário encontrado</p>
                            <p className="text-xs text-muted-foreground mt-1">Inicie um atendimento para registrar um prontuário</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                        <Table>
                            <TableHeader className="bg-muted/40 border-b border-border">
                                <TableRow className="hover:bg-transparent border-none">
                                    <TableHead className="py-3 px-5 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Paciente</TableHead>
                                    <TableHead className="py-3 px-5 text-[11px] font-medium text-muted-foreground uppercase tracking-wider whitespace-nowrap">Data</TableHead>
                                    <TableHead className="py-3 px-5 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">{profLabel.singular || 'Profissional'}</TableHead>
                                    <TableHead className="py-3 px-5 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Queixa</TableHead>
                                    <TableHead className="py-3 px-5 text-[11px] font-medium text-muted-foreground uppercase tracking-wider text-right whitespace-nowrap">Ações</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody className="divide-y divide-border/60">
                                {records.map((record) => {
                                    const pName = record.patient_name || ''
                                    const initials = pName.split(' ').filter(Boolean).map((n: string) => n[0]).slice(0, 2).join('').toUpperCase() || 'PA'
                                    return (
                                    <TableRow key={record.id} className="group cursor-pointer hover:bg-muted/35 border-none transition-colors" onClick={() => router.push(`/dashboard/prontuarios/${record.appointment_id || record.id}`)}>
                                        <TableCell className="py-3 px-5">
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-md bg-muted text-foreground/80 border border-border flex items-center justify-center text-xs font-medium shrink-0 group-hover:border-primary/40 group-hover:bg-accent group-hover:text-accent-foreground transition-colors">
                                                    {initials}
                                                </div>
                                                <span className="font-medium text-foreground text-sm group-hover:text-primary transition-colors">{record.patient_name}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="py-3 px-5 whitespace-nowrap">
                                            <div className="flex items-center gap-1.5 text-xs text-foreground/80 tabular-nums">
                                                <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                                <span>
                                                    {format(new Date(record.date || record.created_at), "dd/MM/yyyy", { locale: ptBR })}
                                                </span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="py-3 px-5 text-sm text-foreground/85">{record.doctor_name}</TableCell>
                                        <TableCell className="py-3 px-5 max-w-[260px] truncate text-sm text-muted-foreground">
                                            {record.chief_complaint || '—'}
                                        </TableCell>
                                        <TableCell className="py-3 px-5 text-right whitespace-nowrap">
                                            <div className="inline-flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-8 px-3 rounded-md border-border bg-card hover:bg-accent hover:text-accent-foreground hover:border-primary/30 text-xs font-medium gap-1.5 shadow-none"
                                                    onClick={() => router.push(`/dashboard/prontuarios/${record.appointment_id || record.id}`)}
                                                >
                                                    <FileText className="h-3.5 w-3.5 text-primary" />
                                                    Abrir
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                    )
                                })}
                            </TableBody>
                        </Table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Modal de Psicomotricidade Rápido */}
            <Dialog open={showPsicoModal} onOpenChange={setShowPsicoModal}>
                <DialogContent className="max-w-lg w-[95vw] sm:w-full p-6">
                    <DialogHeader>
                        <DialogTitle className="text-base font-semibold text-foreground">
                            Prontuário de Psicomotricidade
                        </DialogTitle>
                        <DialogDescription className="text-xs text-muted-foreground">
                            Selecione o paciente para abrir diretamente a Ficha de Avaliação e Evolução Psicomotora.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="py-2">
                        <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                            Paciente
                        </label>
                        <PatientSelector
                            value={psicoPatientId || null}
                            onChange={(id) => setPsicoPatientId(id)}
                        />
                    </div>

                    <DialogFooter className="flex-col sm:flex-row gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            className="w-full sm:w-auto h-9 min-h-[44px] sm:min-h-[36px] rounded-md"
                            onClick={() => {
                                setShowPsicoModal(false)
                                setPsicoPatientId(null)
                            }}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            disabled={!psicoPatientId}
                            className="w-full sm:w-auto h-9 min-h-[44px] sm:min-h-[36px] rounded-md bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
                            onClick={() => {
                                if (psicoPatientId) {
                                    setShowPsicoModal(false)
                                    router.push(`/dashboard/pacientes/${psicoPatientId}/psicomotricidade`)
                                }
                            }}
                        >
                            <Activity className="w-3.5 h-3.5 mr-1.5" />
                            Acessar Psicomotricidade
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showNewRecordModal} onOpenChange={(open) => {
                if (!open) handleCloseModal()
                else setShowNewRecordModal(true)
            }}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Novo Prontuário</DialogTitle>
                        <DialogDescription>
                            Para criar um prontuário, selecione um paciente para iniciar um atendimento imediato.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid gap-4 py-4">
                        {isRegisteringPatient ? (
                            <QuickPatientForm
                                onSubmit={handleQuickRegister}
                                onBack={() => setIsRegisteringPatient(false)}
                            />
                        ) : (
                            <div className="space-y-4">
                                <div className="bg-muted/50 border border-border rounded-lg p-3.5 flex gap-3">
                                    <Stethoscope className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                                    <div>
                                        <h4 className="text-xs font-semibold text-foreground">Novo Atendimento</h4>
                                        <p className="text-xs text-muted-foreground mt-0.5">
                                            Cria um atendimento avulso para agora e abre o prontuário imediatamente.
                                        </p>
                                    </div>
                                </div>

                                {/* Select Doctor Option if user is not a Doctor */}
                                {profile?.role !== 'DOCTOR' && (
                                    <div className="space-y-2">
                                        <Label>{profLabel.singular}</Label>
                                        <Select
                                            value={doctorId || ''}
                                            onValueChange={(val) => setDoctorId(val)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder={`Selecione o ${profLabel.singular.toLowerCase()}`} />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {clinicDoctors.map((doc: any) => (
                                                    <SelectItem key={doc.id} value={doc.id}>
                                                        {doc.user?.full_name || 'Profissional'}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                )}

                                {/* Show selected patient (either from search or quick reg) */}
                                {(selectedPatientId || quickPatientData) ? (
                                    <div className="p-3.5 border border-border rounded-lg bg-muted/40 flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-9 h-9 rounded-md bg-background border border-border flex items-center justify-center text-xs font-medium text-foreground/80 shrink-0">
                                                {(quickPatientData?.full_name || selectedPatientInfo?.full_name || 'PA')
                                                    .trim()
                                                    .split(/\s+/)
                                                    .slice(0, 2)
                                                    .map((p: string) => p[0]?.toUpperCase() || '')
                                                    .join('') || <User className="h-4 w-4 text-muted-foreground" />}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-medium text-foreground truncate">
                                                    {quickPatientData
                                                        ? quickPatientData.full_name
                                                        : selectedPatientInfo?.full_name || 'Paciente selecionado'}
                                                </p>
                                                <p className="text-xs text-muted-foreground tabular-nums truncate">
                                                    {quickPatientData
                                                        ? (quickPatientData.cpf || quickPatientData.phone || 'Novo cadastro rápido')
                                                        : ([
                                                            selectedPatientInfo?.cpf
                                                                ? `CPF ${selectedPatientInfo.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')}`
                                                                : null,
                                                            selectedPatientInfo?.phone || null,
                                                        ]
                                                            .filter(Boolean)
                                                            .join(' · ') || 'Cadastro confirmado')}
                                                </p>
                                                {quickPatientData && (
                                                    <Badge variant="secondary" className="mt-1 text-[11px] font-medium">Novo Cadastro</Badge>
                                                )}
                                            </div>
                                        </div>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-8 px-2.5 text-xs rounded-md shrink-0"
                                            onClick={() => {
                                                setSelectedPatientId(null)
                                                setSelectedPatientInfo(null)
                                                setQuickPatientData(null)
                                            }}
                                        >
                                            Trocar
                                        </Button>
                                    </div>
                                ) : (
                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-medium text-muted-foreground">Paciente</Label>
                                        <PatientSelector
                                            value={selectedPatientId}
                                            onChange={setSelectedPatientId}
                                            onSelectPatient={(patient) => setSelectedPatientInfo(patient)}
                                            onNewPatient={() => setIsRegisteringPatient(true)}
                                        />
                                    </div>
                                )}

                                {selectedPatientId && (
                                    <PatientHistory patientId={selectedPatientId} />
                                )}
                            </div>
                        )}
                    </div>

                    {!isRegisteringPatient && (
                        <DialogFooter>
                            <Button variant="outline" onClick={handleCloseModal}>
                                Cancelar
                            </Button>
                            <Button
                                onClick={handleCreateRecord}
                                disabled={(!selectedPatientId && !quickPatientData) || (profile?.role !== 'DOCTOR' && !doctorId) || isCreating}
                            >
                                {isCreating ? (
                                    <>
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                        Criando Atendimento...
                                    </>
                                ) : (
                                    <>
                                        <Plus className="w-4 h-4 mr-2" />
                                        Iniciar Atendimento
                                    </>
                                )}
                            </Button>
                        </DialogFooter>
                    )}
                </DialogContent>
            </Dialog>

            {/* Modal de Exportação de Evoluções em Excel (CLINIC_ADMIN / SUPER_ADMIN) */}
            {canExportExcel && (
                <Dialog
                    open={showExportModal}
                    onOpenChange={(open) => {
                        if (!isExporting) setShowExportModal(open)
                    }}
                >
                    <DialogContent className="max-w-lg w-[95vw] sm:w-full">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg font-semibold">
                                <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0" />
                                <span>Exportar Evoluções para Excel (.xlsx)</span>
                            </DialogTitle>
                            <DialogDescription className="text-xs text-muted-foreground">
                                Selecione o mês ou período desejado para baixar todas as evoluções e campos clínicos organizados em planilha.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-4 py-2">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-medium">Mês de Referência</Label>
                                <Select value={exportMonth} onValueChange={handleExportMonthChange}>
                                    <SelectTrigger className="min-h-[44px] h-11">
                                        <SelectValue placeholder="Selecione o mês" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Todo o histórico disponível</SelectItem>
                                        {monthOptions.map((opt) => (
                                            <SelectItem key={opt.value} value={opt.value}>
                                                {opt.label}
                                            </SelectItem>
                                        ))}
                                        <SelectItem value="custom">Período personalizado</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-medium">Data Inicial</Label>
                                    <Input
                                        type="date"
                                        value={exportStartDate}
                                        onChange={(e) => {
                                            setExportStartDate(e.target.value)
                                            setExportMonth(e.target.value || exportEndDate ? 'custom' : 'all')
                                        }}
                                        className="min-h-[44px] h-11"
                                        style={{ fontSize: '16px' }}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-medium">Data Final</Label>
                                    <Input
                                        type="date"
                                        value={exportEndDate}
                                        onChange={(e) => {
                                            setExportEndDate(e.target.value)
                                            setExportMonth(exportStartDate || e.target.value ? 'custom' : 'all')
                                        }}
                                        className="min-h-[44px] h-11"
                                        style={{ fontSize: '16px' }}
                                    />
                                </div>
                            </div>

                            {clinicDoctors.length > 0 && (
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-medium">{profLabel.singular} (Opcional)</Label>
                                    <Select value={exportDoctorId} onValueChange={setExportDoctorId}>
                                        <SelectTrigger className="min-h-[44px] h-11">
                                            <SelectValue placeholder="Todos os profissionais" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">Todos os profissionais</SelectItem>
                                            {clinicDoctors.map((doc: any) => (
                                                <SelectItem key={doc.id} value={doc.id}>
                                                    {doc.user?.full_name || 'Profissional'}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}

                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <Label className="text-xs font-medium">Paciente Específico (Opcional)</Label>
                                    {exportPatientId && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => setExportPatientId(null)}
                                            className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                                        >
                                            Limpar paciente
                                        </Button>
                                    )}
                                </div>
                                <PatientSelector
                                    value={exportPatientId}
                                    onChange={(id) => setExportPatientId(id)}
                                />
                            </div>

                            <div className="rounded-lg border border-border bg-muted/40 p-3 flex items-start gap-2.5 text-xs text-muted-foreground">
                                <Shield className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                <span>
                                    Acesso restrito a administradores. Este arquivo contém dados clínicos protegidos pela LGPD e o download é registrado na auditoria da clínica.
                                </span>
                            </div>
                        </div>

                        <DialogFooter className="flex-col sm:flex-row gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setShowExportModal(false)}
                                disabled={isExporting}
                                className="w-full sm:w-auto min-h-[44px]"
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="button"
                                onClick={handleDownloadExcel}
                                disabled={isExporting}
                                className="w-full sm:w-auto min-h-[44px] bg-primary hover:bg-primary/90 text-white"
                            >
                                {isExporting ? (
                                    <>
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                        Gerando planilha...
                                    </>
                                ) : (
                                    <>
                                        <FileSpreadsheet className="w-4 h-4 mr-2" />
                                        Baixar Planilha (.xlsx)
                                    </>
                                )}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
        </div>
    )
}
