'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useRole } from '@/lib/hooks/use-auth'
import { Button } from '@/components/ui/button'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table'
import {
    Card,
    CardContent,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from 'sonner'
import {
    Plus,
    Search,
    ShieldAlert,
    ShieldCheck,
    Trash2,
    Pencil,
    Calendar,
    Users,
    DollarSign,
    Download,
    FileSpreadsheet,
    FileText,
    Loader2,
    Eye,
    ChevronRight,
    MoreHorizontal,
} from 'lucide-react'
import { DoctorFormDialog } from '@/components/forms/doctor-form-dialog'
import { type Doctor, api } from '@/lib/api-client'
import { formatCurrency, getInitials } from '@/lib/utils'
import { useProfessionalLabel } from '@/lib/hooks/use-professional-label'
import { exportDoctorsToExcel, exportDoctorsToCSV } from '@/lib/utils/export-doctors'

export default function DoctorsPage() {
    const router = useRouter()
    const { clinicId, role } = useRole()
    const queryClient = useQueryClient()
    const [isDialogOpen, setIsDialogOpen] = useState(false)
    const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null)
    const [page, setPage] = useState(1)
    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState<string>('all')
    const [selectedIds, setSelectedIds] = useState<string[]>([])
    const [doctorToDelete, setDoctorToDelete] = useState<Doctor | null>(null)
    const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
    const [isExporting, setIsExporting] = useState(false)
    const profLabel = useProfessionalLabel()
    const searchParams = useSearchParams()

    const handleExportExcel = async () => {
        if (!doctors || doctors.length === 0) {
            toast.error(`Nenhum ${profLabel.singular.toLowerCase()} para exportar.`)
            return
        }

        setIsExporting(true)
        try {
            await exportDoctorsToExcel(doctors, profLabel, `corpo_clinico_${profLabel.plural.toLowerCase()}`)
            toast.success(`Relação de ${doctors.length} ${profLabel.plural.toLowerCase()} exportada com sucesso em Excel.`)
        } catch (error: any) {
            toast.error(error.message || 'Erro ao exportar Excel')
        } finally {
            setIsExporting(false)
        }
    }

    const handleExportCSV = () => {
        if (!doctors || doctors.length === 0) {
            toast.error(`Nenhum ${profLabel.singular.toLowerCase()} para exportar.`)
            return
        }

        setIsExporting(true)
        try {
            exportDoctorsToCSV(doctors, profLabel, `corpo_clinico_${profLabel.plural.toLowerCase()}`)
            toast.success(`Relação de ${doctors.length} ${profLabel.plural.toLowerCase()} exportada com sucesso em CSV.`)
        } catch (error: any) {
            toast.error(error.message || 'Erro ao exportar CSV')
        } finally {
            setIsExporting(false)
        }
    }

    useEffect(() => {
        if (searchParams.get('action') === 'novo') {
            setEditingDoctor(null)
            setIsDialogOpen(true)
        }
    }, [searchParams])

    const { data: response, isLoading } = useQuery({
        queryKey: ['doctors', clinicId, page, search, statusFilter],
        queryFn: () =>
            api.getFull<Doctor[]>(`/doctors`, {
                page: page.toString(),
                pageSize: '100',
                search: search || undefined,
                is_accepting: statusFilter !== 'all' ? statusFilter : undefined,
            }),
        enabled: Boolean(clinicId) || role === 'SUPER_ADMIN',
        staleTime: 60_000,
        placeholderData: (prev) => prev,
    })

    const doctors = response?.data || []

    const updateStatusMutation = useMutation({
        mutationFn: ({ id, is_accepting_appointments }: { id: string; is_accepting_appointments: boolean }) =>
            api.patch(`/doctors/detail?id=${id}`, { is_accepting_appointments }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['doctors', clinicId] })
            toast.success(`Status do ${profLabel.singular.toLowerCase()} atualizado`)
        },
        onError: (err: any) => {
            toast.error(err.message || 'Erro ao atualizar status')
        },
    })

    const bulkUpdateMutation = useMutation({
        mutationFn: ({ ids, is_accepting_appointments }: { ids: string[]; is_accepting_appointments: boolean }) =>
            api.patch(`/clinics/${clinicId}/doctors/bulk`, { ids, is_accepting_appointments }),
        onSuccess: (data: any) => {
            queryClient.invalidateQueries({ queryKey: ['doctors', clinicId] })
            setSelectedIds([])
            toast.success(data.message || `${profLabel.plural} atualizados com sucesso`)
        },
        onError: (err: any) => {
            toast.error(err.message || `Erro ao atualizar ${profLabel.plural.toLowerCase()}`)
        },
    })

    const bulkDeleteMutation = useMutation({
        mutationFn: (ids: string[]) =>
            api.delete(`/clinics/${clinicId}/doctors/bulk`, { ids }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['doctors', clinicId] })
            setSelectedIds([])
            setBulkDeleteOpen(false)
            toast.success(`${profLabel.plural} removidos com sucesso`)
        },
        onError: (err: any) => {
            toast.error(err.message || `Erro ao remover ${profLabel.plural.toLowerCase()}`)
        },
    })

    const deleteMutation = useMutation({
        mutationFn: (id: string) =>
            api.delete(`/doctors/detail?id=${id}`),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['doctors', clinicId] })
            setDoctorToDelete(null)
            toast.success(`${profLabel.singular} excluído com sucesso`)
        },
        onError: (err: any) => {
            toast.error(err.message || `Erro ao excluir ${profLabel.singular.toLowerCase()}`)
        },
    })

    const handleEdit = (doctor: Doctor) => {
        setEditingDoctor(doctor)
        setIsDialogOpen(true)
    }

    const handleCreate = () => {
        setEditingDoctor(null)
        setIsDialogOpen(true)
    }

    const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSearch(e.target.value)
        setPage(1)
    }

    const toggleSelectAll = () => {
        if (selectedIds.length === (doctors?.length || 0)) {
            setSelectedIds([])
        } else {
            setSelectedIds(doctors?.map(d => d.id) || [])
        }
    }

    const toggleSelect = (id: string) => {
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        )
    }

    const isAdmin = role === 'CLINIC_ADMIN' || role === 'SUPER_ADMIN'

    return (
        <div className="space-y-5 max-w-[1600px] mx-auto px-1 sm:px-4 py-2">
            {/* Header Premium Internacional */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-border">
                <div>
                    <h1 className="text-xl font-semibold text-foreground tracking-tight">{profLabel.plural}</h1>
                    <p className="text-xs text-muted-foreground mt-0.5">Gerencie o corpo clínico e suas informações</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="outline"
                                disabled={isExporting || (doctors && doctors.length === 0)}
                                className="h-9 min-h-[44px] sm:min-h-[36px] rounded-md border-border text-foreground px-3 text-xs font-medium shadow-none"
                            >
                                {isExporting ? (
                                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin text-muted-foreground" />
                                ) : (
                                    <Download className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
                                )}
                                {isExporting ? 'Exportando...' : 'Exportar'}
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52 bg-popover border border-border shadow-md">
                            <DropdownMenuItem onClick={handleExportExcel} className="cursor-pointer text-xs py-2">
                                <FileSpreadsheet className="w-4 h-4 mr-2 text-emerald-600" />
                                Exportar Excel (.xlsx)
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={handleExportCSV} className="cursor-pointer text-xs py-2">
                                <FileText className="w-4 h-4 mr-2 text-blue-600" />
                                Exportar CSV (.csv)
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                    <Button onClick={handleCreate} className="rounded-md bg-primary hover:bg-primary/90 text-white shadow-none h-9 px-4 text-xs font-medium min-h-[44px] sm:min-h-[36px]">
                        <Plus className="w-3.5 h-3.5 mr-1.5" />
                        {profLabel.novo}
                    </Button>
                </div>
            </div>

            {selectedIds.length > 0 && (
                <Card className="rounded-md bg-muted/40 border border-border">
                    <CardContent className="py-2.5 px-4 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-foreground">
                            {selectedIds.length} selecionado(s)
                        </span>
                        <div className="flex flex-wrap gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => bulkUpdateMutation.mutate({ ids: selectedIds, is_accepting_appointments: true })}
                                disabled={bulkUpdateMutation.isPending}
                                className="rounded-md h-8 min-h-[36px] sm:min-h-[32px] text-xs"
                            >
                                <ShieldCheck className="h-3.5 w-3.5 mr-1.5" />
                                Reativar
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => bulkUpdateMutation.mutate({ ids: selectedIds, is_accepting_appointments: false })}
                                disabled={bulkUpdateMutation.isPending}
                                className="rounded-md h-8 min-h-[36px] sm:min-h-[32px] text-xs text-destructive hover:bg-destructive/10"
                            >
                                <ShieldAlert className="h-3.5 w-3.5 mr-1.5" />
                                Indisponibilizar
                            </Button>
                            {isAdmin && (
                                <Button
                                    variant="destructive"
                                    size="sm"
                                    onClick={() => setBulkDeleteOpen(true)}
                                    disabled={bulkDeleteMutation.isPending}
                                    className="rounded-md h-8 min-h-[36px] sm:min-h-[32px] text-xs"
                                >
                                    <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                                    Excluir Selecionados
                                </Button>
                            )}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Barra de Busca e Filtros */}
            <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                        placeholder="Buscar por nome, CRM ou especialidade..."
                        className="pl-9 pr-3 h-9 bg-background border-border rounded-md focus-visible:ring-1 focus-visible:ring-primary text-xs font-normal text-foreground placeholder:text-muted-foreground"
                        value={search}
                        onChange={handleSearch}
                    />
                </div>
                <Select
                    value={statusFilter}
                    onValueChange={(value) => {
                        setStatusFilter(value)
                        setPage(1)
                    }}
                >
                    <SelectTrigger className="w-full sm:w-[170px] h-9 rounded-md border-border bg-background text-xs font-normal">
                        <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent className="rounded-md">
                        <SelectItem value="all" className="text-xs">Todos os Status</SelectItem>
                        <SelectItem value="true" className="text-xs">Disponíveis</SelectItem>
                        <SelectItem value="false" className="text-xs">Indisponíveis</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            {/* Tabela Editorial — Enquadramento único sem rolagem horizontal no desktop */}
            <Card className="rounded-xl border border-border shadow-none overflow-hidden bg-card">
                <CardContent className="p-0">
                    <div className="overflow-x-auto lg:overflow-x-visible">
                        <Table className="w-full">
                            <TableHeader className="bg-muted/40 border-b border-border">
                                <TableRow className="hover:bg-transparent border-none">
                                    <TableHead className="w-9 py-2.5 px-3">
                                        <Checkbox
                                            checked={doctors.length > 0 && selectedIds.length === doctors.length}
                                            onCheckedChange={toggleSelectAll}
                                            aria-label="Selecionar todos os profissionais"
                                        />
                                    </TableHead>
                                    <TableHead className="py-2.5 px-3 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Nome</TableHead>
                                    <TableHead className="py-2.5 px-3 text-[11px] font-medium text-muted-foreground uppercase tracking-wider hidden md:table-cell">Especialidade e Registro</TableHead>
                                    <TableHead className="py-2.5 px-3 text-[11px] font-medium text-muted-foreground uppercase tracking-wider hidden lg:table-cell whitespace-nowrap">Valor Sessão</TableHead>
                                    <TableHead className="py-2.5 px-3 text-[11px] font-medium text-muted-foreground uppercase tracking-wider whitespace-nowrap">Status</TableHead>
                                    <TableHead className="py-2.5 px-3 text-[11px] font-medium text-muted-foreground uppercase tracking-wider text-right whitespace-nowrap">Ações</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {isLoading ? (
                                    Array.from({ length: 5 }).map((_, i) => (
                                        <TableRow key={i}>
                                            <TableCell className="py-3 px-3"><Skeleton className="h-4 w-4" /></TableCell>
                                            <TableCell className="py-3 px-3">
                                                <div className="flex items-center gap-2.5">
                                                    <Skeleton className="h-8 w-8 rounded-md" />
                                                    <div className="space-y-1">
                                                        <Skeleton className="h-3.5 w-[140px]" />
                                                        <Skeleton className="h-3 w-[95px]" />
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell className="hidden md:table-cell py-3 px-3">
                                                <div className="space-y-1">
                                                    <Skeleton className="h-3.5 w-[120px]" />
                                                    <Skeleton className="h-3 w-[80px]" />
                                                </div>
                                            </TableCell>
                                            <TableCell className="hidden lg:table-cell py-3 px-3"><Skeleton className="h-4 w-[70px]" /></TableCell>
                                            <TableCell className="py-3 px-3"><Skeleton className="h-5 w-[60px]" /></TableCell>
                                            <TableCell className="py-3 px-3 text-right"><Skeleton className="h-8 w-[195px] ml-auto" /></TableCell>
                                        </TableRow>
                                    ))
                                ) : doctors.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={6} className="h-32 text-center">
                                            <div className="flex flex-col items-center gap-1.5">
                                                <div className="w-10 h-10 rounded-md bg-muted/60 flex items-center justify-center">
                                                    <Users className="h-5 w-5 text-muted-foreground" />
                                                </div>
                                                <p className="text-xs font-medium text-foreground">Nenhum {profLabel.singular.toLowerCase()} encontrado</p>
                                                <p className="text-[11px] text-muted-foreground">Cadastre seu primeiro profissional para começar</p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    doctors.map((doctor: Doctor) => {
                                        const name = doctor.user?.full_name || ''
                                        const councilDisplay = (() => {
                                            if (!doctor.crm) return null
                                            const councilPrefix = (doctor as any).council_name ? `${(doctor as any).council_name} ` : ''
                                            const hasPrefix = /^[a-zA-Z]{3,7}/.test(doctor.crm.trim())
                                            const displayStr = hasPrefix ? doctor.crm : `${councilPrefix}${doctor.crm}`
                                            return `${displayStr}${doctor.crm_state ? `/${doctor.crm_state}` : ''}`
                                        })()
                                        return (
                                            <TableRow
                                                key={doctor.id}
                                                onClick={() => router.push(`/dashboard/medicos/${doctor.id}`)}
                                                className={`group hover:bg-[#FAFAF8] dark:hover:bg-slate-850/30 border-b border-border/60 transition-colors cursor-pointer ${selectedIds.includes(doctor.id) ? 'bg-primary/5' : ''}`}
                                            >
                                                <TableCell
                                                    className="py-2.5 px-3"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    <Checkbox
                                                        checked={selectedIds.includes(doctor.id)}
                                                        onCheckedChange={() => toggleSelect(doctor.id)}
                                                        aria-label={`Selecionar ${name}`}
                                                    />
                                                </TableCell>
                                                <TableCell className="py-2.5 px-3 font-normal max-w-[240px]">
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <div className="relative shrink-0">
                                                            <div className="w-8 h-8 rounded-md bg-muted text-foreground/80 border border-border flex items-center justify-center text-xs font-medium group-hover:border-primary/40 group-hover:bg-accent group-hover:text-accent-foreground transition-colors">
                                                                {getInitials(name)}
                                                            </div>
                                                            <span
                                                                className={`absolute -bottom-0.5 -right-0.5 block h-2 w-2 rounded-full ring-2 ring-background ${doctor.is_online ? 'bg-emerald-500' : 'bg-muted-foreground/35'}`}
                                                                title={doctor.is_online ? 'Online' : 'Offline'}
                                                            />
                                                        </div>
                                                        <div className="flex flex-col min-w-0">
                                                            <Link
                                                                href={`/dashboard/medicos/${doctor.id}`}
                                                                prefetch={false}
                                                                onClick={(e) => e.stopPropagation()}
                                                                className="font-medium text-foreground text-sm group-hover:text-primary transition-colors truncate"
                                                                title={doctor.user?.full_name || ''}
                                                            >
                                                                {doctor.user?.full_name}
                                                            </Link>
                                                            <span className="text-xs text-muted-foreground truncate" title={doctor.user?.email || ''}>
                                                                {doctor.user?.email}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="py-2.5 px-3 hidden md:table-cell max-w-[220px]">
                                                    <div className="flex flex-col min-w-0">
                                                        <span className="text-xs font-medium text-foreground/90 truncate" title={doctor.specialty || ''}>
                                                            {doctor.specialty || '—'}
                                                        </span>
                                                        {councilDisplay && (
                                                            <span className="text-[11px] text-muted-foreground tabular-nums truncate">
                                                                {councilDisplay}
                                                            </span>
                                                        )}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="py-2.5 px-3 text-xs font-medium text-foreground tabular-nums whitespace-nowrap hidden lg:table-cell">
                                                    {formatCurrency(doctor.consultation_price)}
                                                </TableCell>
                                                <TableCell className="py-2.5 px-3 whitespace-nowrap">
                                                    <Badge
                                                        variant={doctor.is_accepting_appointments ? 'outline' : 'secondary'}
                                                        className={doctor.is_accepting_appointments
                                                            ? 'rounded-md text-[11px] font-medium px-2 py-0.5 bg-[#E6F2EE] text-[#114D3E] border-[#C4E1D7]'
                                                            : 'rounded-md text-[11px] font-medium px-2 py-0.5'
                                                        }
                                                    >
                                                        {doctor.is_accepting_appointments ? 'Ativo' : 'Indisponível'}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell
                                                    className="py-2.5 px-3 text-right whitespace-nowrap"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    <div className="inline-flex items-center justify-end gap-1.5">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => router.push(`/dashboard/medicos/${doctor.id}`)}
                                                            className="h-8 min-h-[36px] sm:min-h-[32px] px-2.5 rounded-md border-border bg-card hover:bg-accent hover:text-accent-foreground hover:border-primary/30 text-xs font-medium gap-1.5 shadow-none whitespace-nowrap"
                                                            title={`Abrir ficha e valores de ${name}`}
                                                        >
                                                            <Eye className="w-3.5 h-3.5 text-primary shrink-0" />
                                                            <span>Abrir Ficha</span>
                                                        </Button>

                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => router.push(`/dashboard/horarios?doctor_id=${doctor.id}`)}
                                                            className="h-8 min-h-[36px] sm:min-h-[32px] px-2.5 rounded-md border-border bg-card hover:bg-muted text-foreground text-xs font-medium gap-1.5 shadow-none whitespace-nowrap hidden sm:inline-flex"
                                                            title="Gerenciar grade de horários"
                                                        >
                                                            <Calendar className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                                            <span>Horários</span>
                                                        </Button>

                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    className="h-8 w-8 min-h-[36px] sm:min-h-[32px] p-0 rounded-md border border-border hover:bg-muted shrink-0"
                                                                    title="Mais ações"
                                                                    aria-label={`Mais ações para ${name}`}
                                                                >
                                                                    <MoreHorizontal className="w-4 h-4 text-muted-foreground" />
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end" className="w-52 rounded-lg p-1.5 border-border shadow-md">
                                                                <DropdownMenuItem
                                                                    onClick={() => router.push(`/dashboard/horarios?doctor_id=${doctor.id}`)}
                                                                    className="rounded-md py-1.5 text-xs cursor-pointer sm:hidden"
                                                                >
                                                                    <Calendar className="w-4 h-4 mr-2 text-muted-foreground" />
                                                                    Grade de Horários
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    onClick={() => handleEdit(doctor)}
                                                                    className="rounded-md py-1.5 text-xs cursor-pointer"
                                                                >
                                                                    <Pencil className="w-4 h-4 mr-2 text-muted-foreground" />
                                                                    Editar Cadastro
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    onClick={() => router.push(`/dashboard/medicos/${doctor.id}`)}
                                                                    className="rounded-md py-1.5 text-xs cursor-pointer"
                                                                >
                                                                    <DollarSign className="w-4 h-4 mr-2 text-muted-foreground" />
                                                                    Valores e Repasses
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    onClick={() => router.push(`/dashboard/medicos/${doctor.id}?tab=contratos-termos`)}
                                                                    className="rounded-md py-1.5 text-xs cursor-pointer"
                                                                >
                                                                    <ShieldCheck className="w-4 h-4 mr-2 text-primary" />
                                                                    Contratos e Termos
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    disabled={updateStatusMutation.isPending}
                                                                    onClick={() =>
                                                                        updateStatusMutation.mutate({
                                                                            id: doctor.id,
                                                                            is_accepting_appointments: !doctor.is_accepting_appointments,
                                                                        })
                                                                    }
                                                                    className="rounded-md py-1.5 text-xs cursor-pointer"
                                                                >
                                                                    {doctor.is_accepting_appointments ? (
                                                                        <>
                                                                            <ShieldAlert className="w-4 h-4 mr-2 text-amber-700" />
                                                                            Indisponibilizar
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <ShieldCheck className="w-4 h-4 mr-2 text-primary" />
                                                                            Ativar Agenda
                                                                        </>
                                                                    )}
                                                                </DropdownMenuItem>
                                                                {isAdmin && (
                                                                    <>
                                                                        <DropdownMenuSeparator className="my-1" />
                                                                        <DropdownMenuItem
                                                                            onClick={() => setDoctorToDelete(doctor)}
                                                                            className="rounded-md py-1.5 text-xs cursor-pointer text-destructive focus:text-destructive"
                                                                        >
                                                                            <Trash2 className="w-4 h-4 mr-2" />
                                                                            Excluir {profLabel.singular}
                                                                        </DropdownMenuItem>
                                                                    </>
                                                                )}
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        )
                                    })
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            <DoctorFormDialog
                open={isDialogOpen}
                onOpenChange={setIsDialogOpen}
                doctorToEdit={editingDoctor}
            />

            {/* Modal de Confirmação de Exclusão Individual de Profissional */}
            <Dialog open={!!doctorToDelete} onOpenChange={(open) => !open && !deleteMutation.isPending && setDoctorToDelete(null)}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-red-600 dark:text-red-400">
                            <Trash2 className="w-5 h-5 text-red-600 dark:text-red-400" />
                            Excluir {profLabel.singular}
                        </DialogTitle>
                        <DialogDescription className="pt-2 text-sm text-foreground">
                            Tem certeza que deseja excluir permanentemente o {profLabel.singular.toLowerCase()} <strong>{doctorToDelete?.user?.full_name}</strong>?
                        </DialogDescription>
                    </DialogHeader>

                    <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-lg p-3 text-xs text-red-700 dark:text-red-300">
                        Esta ação é permanente e irreversível. O perfil profissional será removido, as dependências de agenda desvinculadas e o usuário correspondente será excluído do sistema.
                    </div>

                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button
                            variant="outline"
                            className="min-h-[44px]"
                            onClick={() => setDoctorToDelete(null)}
                            disabled={deleteMutation.isPending}
                        >
                            Cancelar
                        </Button>
                        <Button
                            variant="destructive"
                            className="min-h-[44px] bg-red-600 hover:bg-red-700 text-white"
                            onClick={() => doctorToDelete && deleteMutation.mutate(doctorToDelete.id)}
                            disabled={deleteMutation.isPending}
                        >
                            {deleteMutation.isPending ? 'Excluindo...' : 'Excluir Definitivamente'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal de Confirmação de Exclusão em Massa (diálogo formal) */}
            <Dialog open={bulkDeleteOpen} onOpenChange={(open) => !open && !bulkDeleteMutation.isPending && setBulkDeleteOpen(false)}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-red-600 dark:text-red-400">
                            <Trash2 className="w-5 h-5 text-red-600 dark:text-red-400" />
                            Excluir {selectedIds.length} {profLabel.plural}
                        </DialogTitle>
                        <DialogDescription className="pt-2 text-sm text-foreground">
                            Você selecionou <strong>{selectedIds.length}</strong> {profLabel.plural.toLowerCase()} para remover/desativar. Deseja confirmar esta operação?
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button
                            variant="outline"
                            className="min-h-[44px]"
                            onClick={() => setBulkDeleteOpen(false)}
                            disabled={bulkDeleteMutation.isPending}
                        >
                            Cancelar
                        </Button>
                        <Button
                            variant="destructive"
                            className="min-h-[44px] bg-red-600 hover:bg-red-700 text-white"
                            onClick={() => bulkDeleteMutation.mutate(selectedIds)}
                            disabled={bulkDeleteMutation.isPending}
                        >
                            {bulkDeleteMutation.isPending ? 'Excluindo...' : 'Confirmar Exclusão'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
