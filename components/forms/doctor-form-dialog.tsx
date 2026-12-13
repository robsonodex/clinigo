'use client'

import { useState, useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useCreateDoctor, useUpdateDoctor } from '@/lib/hooks/use-doctors'
import { doctorFormSchema, type DoctorFormData } from '@/lib/validations'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Loader2, Eye, EyeOff, Clock, DollarSign, Star, Video, Shield, Dices, Copy, Plus, X } from 'lucide-react'
import type { Doctor } from '@/lib/api-client'
import { useProfessionalLabel } from '@/lib/hooks/use-professional-label'
import { useCouncilLabel } from '@/lib/hooks/use-council-label'
import { SeatOverageDialog, type SeatQuote } from '@/components/billing/seat-overage-dialog'

interface DoctorFormDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    doctorToEdit?: Doctor | null
}

const SPECIALTIES = [
    // Terapias e Multidisciplinares
    'Terapia Ocupacional',
    'Fonoaudiologia',
    'Fisioterapia',
    'Psicologia',
    'Psicopedagogia',
    'Musicoterapia',
    'Psicomotricidade',
    'Aplicador(a) ABA',
    'Nutrição',
    'Serviço Social',
    // Especialidades Médicas
    'Pediatria',
    'Neurologia',
    'Psiquiatria',
    'Clínica Geral',
    'Cardiologia',
    'Dermatologia',
    'Endocrinologia',
    'Gastroenterologia',
    'Ginecologia',
    'Oftalmologia',
    'Ortopedia',
    'Urologia',
]

const STATES = [
    'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG',
    'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
]

const COUNCIL_OPTIONS = [
    { value: 'CRFa', label: 'CRFa (Fonoaudiologia)' },
    { value: 'CRP', label: 'CRP (Psicologia)' },
    { value: 'CREFITO', label: 'CREFITO (Fisioterapia e Terapia Ocupacional)' },
    { value: 'CRM', label: 'CRM (Medicina)' },
    { value: 'CRN', label: 'CRN (Nutrição)' },
    { value: 'CRO', label: 'CRO (Odontologia)' },
    { value: 'CRESS', label: 'CRESS (Serviço Social)' },
    { value: 'CBO', label: 'CBO (Ocupação / Sem Conselho)' },
    { value: 'Conselho de Classe', label: 'Conselho de Classe (Genérico)' },
    { value: 'CUSTOM', label: 'Outro (Personalizado)...' },
]

// Extended schema with display settings
const extendedDoctorFormSchema = doctorFormSchema.extend({
    is_accepting_appointments: z.boolean().default(true),
    show_consultation_duration: z.boolean().default(true),
    show_consultation_price: z.boolean().default(true),
    show_rating: z.boolean().default(true),
    show_teleconsulta_badge: z.boolean().default(true),
    show_convenio_badge: z.boolean().default(false),
    consultation_duration: z.number().min(15).max(120).optional(),
    cnpj: z.string().max(18).optional().nullable(),
    area_of_expertise: z.string().max(100).optional().nullable(),
    allows_supervision: z.boolean().default(false).optional(),
})

type ExtendedDoctorFormData = z.infer<typeof extendedDoctorFormSchema>

export function DoctorFormDialog({
    open,
    onOpenChange,
    doctorToEdit,
}: DoctorFormDialogProps) {
    const createDoctor = useCreateDoctor()
    const updateDoctor = useUpdateDoctor()
    const isEditing = !!doctorToEdit
    const [showDisplaySettings, setShowDisplaySettings] = useState(false)
    const profLabel = useProfessionalLabel()
    const { councilLabel } = useCouncilLabel()

    const [selectedCouncil, setSelectedCouncil] = useState<string>('CRM')
    const [customCouncil, setCustomCouncil] = useState<string>('')

    // Seat Licensing Overage Confirmation State
    const [overageDialogOpen, setOverageDialogOpen] = useState(false)
    const [pendingQuote, setPendingQuote] = useState<SeatQuote | null>(null)
    const [pendingPayload, setPendingPayload] = useState<any | null>(null)
    const [overageError, setOverageError] = useState<string | null>(null)

    const extendedSchema = useMemo(() => {
        return extendedDoctorFormSchema.extend({
            password: isEditing
                ? z.string().optional().or(z.literal(''))
                : z.string()
                    .min(8, 'Senha deve ter pelo menos 8 caracteres')
                    .regex(
                        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
                        'Senha deve conter letras maiúsculas, minúsculas e números'
                    ),
        })
    }, [isEditing])

    const {
        register,
        handleSubmit,
        setValue,
        watch,
        reset,
        formState: { errors },
    } = useForm<ExtendedDoctorFormData>({
        resolver: zodResolver(extendedSchema),
        defaultValues: {
            full_name: doctorToEdit?.user.full_name || '',
            email: doctorToEdit?.user.email || '',
            password: '',
            crm: doctorToEdit?.crm || '',
            crm_state: doctorToEdit?.crm_state || '',
            specialty: doctorToEdit?.specialty || '',
            consultation_price: doctorToEdit?.consultation_price || 0,
            bio: doctorToEdit?.bio || '',
            is_accepting_appointments: doctorToEdit?.is_accepting_appointments ?? true,
            show_consultation_duration: (doctorToEdit as any)?.display_settings?.show_duration ?? true,
            show_consultation_price: (doctorToEdit as any)?.display_settings?.show_price ?? true,
            show_rating: (doctorToEdit as any)?.display_settings?.show_rating ?? true,
            show_teleconsulta_badge: (doctorToEdit as any)?.display_settings?.show_teleconsulta ?? true,
            show_convenio_badge: (doctorToEdit as any)?.display_settings?.show_convenio ?? false,
            consultation_duration: (doctorToEdit as any)?.consultation_duration || 30,
            cnpj: (doctorToEdit as any)?.cnpj || '',
            area_of_expertise: (doctorToEdit as any)?.area_of_expertise || '',
            allows_supervision: (doctorToEdit as any)?.allows_supervision ?? false,
        },
    })

    function generatePassword() {
        const length = 12
        const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*"
        let password = ""
        for (let i = 0, n = charset.length; i < length; ++i) {
            password += charset.charAt(Math.floor(Math.random() * n))
        }
        setValue('password', password)
    }

    function copyPassword() {
        const pass = watch('password')
        if (pass) {
            navigator.clipboard.writeText(pass)
        }
    }

    const [additionalSpecialties, setAdditionalSpecialties] = useState<string[]>([])
    const [newAdditionalSpecialty, setNewAdditionalSpecialty] = useState('')

    const handleAddAdditionalSpecialty = () => {
        const val = newAdditionalSpecialty.trim()
        if (!val) return
        if (!additionalSpecialties.includes(val)) {
            setAdditionalSpecialties(prev => [...prev, val])
        }
        setNewAdditionalSpecialty('')
    }

    const handleRemoveAdditionalSpecialty = (idx: number) => {
        setAdditionalSpecialties(prev => prev.filter((_, i) => i !== idx))
    }

    // Reset form when doctorToEdit changes
    useEffect(() => {
        if (open) {
            setAdditionalSpecialties((doctorToEdit as any)?.specialties_additional || [])
            setNewAdditionalSpecialty('')

            const existingCouncil = (doctorToEdit as any)?.council_name || ''
            const crmVal = doctorToEdit?.crm || ''
            const specVal = doctorToEdit?.specialty || ''

            let detectedCouncil = existingCouncil
            if (!detectedCouncil) {
                if (specVal.toLowerCase().includes('fono') || crmVal.toUpperCase().startsWith('CRFA')) detectedCouncil = 'CRFa'
                else if (specVal.toLowerCase().includes('psico') || crmVal.toUpperCase().startsWith('CRP')) detectedCouncil = 'CRP'
                else if (specVal.toLowerCase().includes('terapia ocupacional') || specVal.toLowerCase().includes('fisio') || crmVal.toUpperCase().startsWith('CREFI')) detectedCouncil = 'CREFITO'
                else if (specVal.toLowerCase().includes('nutri') || crmVal.toUpperCase().startsWith('CRN')) detectedCouncil = 'CRN'
                else if (specVal.toLowerCase().includes('aba') || crmVal.toUpperCase().includes('NÃO TEM')) detectedCouncil = 'CBO'
                else detectedCouncil = councilLabel || 'CRM'
            }

            const isKnown = COUNCIL_OPTIONS.some(c => c.value === detectedCouncil)
            if (isKnown) {
                setSelectedCouncil(detectedCouncil)
                setCustomCouncil('')
            } else if (detectedCouncil) {
                setSelectedCouncil('CUSTOM')
                setCustomCouncil(detectedCouncil)
            } else {
                setSelectedCouncil(councilLabel || 'CRM')
                setCustomCouncil('')
            }

            reset({
                full_name: doctorToEdit?.user.full_name || '',
                email: doctorToEdit?.user.email || '',
                password: '',
                crm: doctorToEdit?.crm || '',
                crm_state: doctorToEdit?.crm_state || '',
                specialty: doctorToEdit?.specialty || '',
                consultation_price: doctorToEdit?.consultation_price || 0,
                bio: doctorToEdit?.bio || '',
                is_accepting_appointments: doctorToEdit?.is_accepting_appointments ?? true,
                show_consultation_duration: (doctorToEdit as any)?.display_settings?.show_duration ?? true,
                show_consultation_price: (doctorToEdit as any)?.display_settings?.show_price ?? true,
                show_rating: (doctorToEdit as any)?.display_settings?.show_rating ?? true,
                show_teleconsulta_badge: (doctorToEdit as any)?.display_settings?.show_teleconsulta ?? true,
                show_convenio_badge: (doctorToEdit as any)?.display_settings?.show_convenio ?? false,
                consultation_duration: (doctorToEdit as any)?.consultation_duration || 30,
                cnpj: (doctorToEdit as any)?.cnpj || '',
                area_of_expertise: (doctorToEdit as any)?.area_of_expertise || '',
                allows_supervision: (doctorToEdit as any)?.allows_supervision ?? false,
            })
        }
    }, [open, doctorToEdit, reset, councilLabel])

    const onSubmit = (data: ExtendedDoctorFormData) => {
        // Build display settings object
        const displaySettings = {
            show_duration: data.show_consultation_duration,
            show_price: data.show_consultation_price,
            show_rating: data.show_rating,
            show_teleconsulta: data.show_teleconsulta_badge,
            show_convenio: data.show_convenio_badge,
        }

        const finalCouncil = selectedCouncil === 'CUSTOM' ? (customCouncil.trim() || 'Conselho') : selectedCouncil

        if (isEditing) {
            updateDoctor.mutate(
                {
                    doctorId: doctorToEdit!.id,
                    data: {
                        crm: data.crm,
                        crm_state: data.crm_state,
                        council_name: finalCouncil,
                        specialty: data.specialty,
                        specialties_additional: additionalSpecialties,
                        consultation_price: data.consultation_price,
                        bio: data.bio,
                        is_accepting_appointments: data.is_accepting_appointments,
                        consultation_duration: data.consultation_duration,
                        display_settings: displaySettings,
                        cnpj: data.cnpj || null,
                        area_of_expertise: data.area_of_expertise || null,
                        allows_supervision: data.allows_supervision ?? false,
                    } as any,
                },
                {
                    onSuccess: () => {
                        onOpenChange(false)
                        reset()
                    },
                }
            )
        } else {
            const payload = {
                ...data,
                council_name: finalCouncil,
                specialties_additional: additionalSpecialties,
                consultation_duration: data.consultation_duration as any,
                display_settings: displaySettings as any,
            }
            createDoctor.mutate(payload as any, {
                onSuccess: () => {
                    onOpenChange(false)
                    reset()
                },
                onError: (error: any) => {
                    if (error?.status === 409 && (error?.code === 'SEAT_LIMIT_CONFIRMATION_REQUIRED' || error?.data?.code === 'SEAT_LIMIT_CONFIRMATION_REQUIRED')) {
                        const quote = error.data?.quote || error.quote
                        if (quote) {
                            setPendingQuote(quote)
                            setPendingPayload(payload)
                            setOverageError(null)
                            setOverageDialogOpen(true)
                        }
                    }
                },
            })
        }
    }

    const handleConfirmSeatOverage = async (confirmedQuote: SeatQuote) => {
        if (!pendingPayload) return
        try {
            await createDoctor.mutateAsync({
                ...pendingPayload,
                quote: confirmedQuote,
            } as any)
            setOverageDialogOpen(false)
            onOpenChange(false)
            reset()
        } catch (error: any) {
            if (error?.status === 409 && (error?.data?.quote || error?.quote)) {
                const newQuote = error.data?.quote || error.quote
                if (newQuote) {
                    setPendingQuote(newQuote)
                }
                setOverageError('A cotação foi atualizada devido a alterações recentes no número de usuários ativos. Por favor, confirme novamente.')
                return
            }
            setOverageError(error.message || 'Erro ao confirmar adição de profissional com licença extra')
        }
    }

    const isLoading = createDoctor.isPending || updateDoctor.isPending
    const isAccepting = watch('is_accepting_appointments')

    return (
        <>
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
                    <DialogTitle>
                        {isEditing ? `Editar ${profLabel.singular}` : profLabel.cadastrarNovo}
                    </DialogTitle>
                    <DialogHeader>
                        <DialogDescription>
                            {isEditing
                                ? `Atualize as informações do ${profLabel.singular.toLowerCase()} e gerencie a disponibilidade para agendamentos.`
                                : `Preencha os dados para adicionar um novo ${profLabel.singular.toLowerCase()} à clínica.`}
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                        {/* ======= STATUS PRINCIPAL ======= */}
                        <div className="flex items-center justify-between p-4 bg-muted/50 rounded-xl border">
                            <div className="flex items-center gap-3">
                                <div className={`w-3 h-3 rounded-full ${isAccepting ? 'bg-emerald-500' : 'bg-red-500'}`} />
                                <div>
                                    <p className="font-medium">Disponibilidade para Agendamentos</p>
                                    <p className="text-sm text-muted-foreground">
                                        {isAccepting ? 'Disponível para agendamentos' : 'Indisponível para agendamentos'}
                                    </p>
                                </div>
                            </div>
                            <Switch
                                checked={isAccepting}
                                onCheckedChange={(val) => setValue('is_accepting_appointments', val)}
                            />
                        </div>

                        <div className="grid md:grid-cols-2 gap-4">
                            {/* Personal Info */}
                            <div className="space-y-2">
                                <Label htmlFor="full_name">Nome Completo</Label>
                                <Input
                                    id="full_name"
                                    {...register('full_name')}
                                    error={!!errors.full_name}
                                    disabled={isEditing}
                                />
                                {errors.full_name && (
                                    <p className="text-xs text-destructive">
                                        {errors.full_name.message}
                                    </p>
                                )}
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="email">Email</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    {...register('email')}
                                    error={!!errors.email}
                                    disabled={isEditing}
                                />
                                {errors.email && (
                                    <p className="text-xs text-destructive">{errors.email.message}</p>
                                )}
                            </div>

                            {!isEditing && (
                                <div className="space-y-2 md:col-span-2">
                                    <Label htmlFor="password">Senha Inicial</Label>
                                    <div className="flex gap-2">
                                        <Input
                                            id="password"
                                            type="text"
                                            {...register('password')}
                                            error={!!errors.password}
                                            placeholder="Senha de acesso"
                                        />
                                        <Button type="button" variant="outline" size="icon" onClick={generatePassword} title="Gerar Senha Aleatória">
                                            <Dices className="w-4 h-4" />
                                        </Button>
                                        <Button type="button" variant="outline" size="icon" onClick={copyPassword} disabled={!watch('password')} title="Copiar Senha">
                                            <Copy className="w-4 h-4" />
                                        </Button>
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        O {profLabel.singular.toLowerCase()} deverá alterar esta senha no primeiro acesso.
                                    </p>
                                    {errors.password && (
                                        <p className="text-xs text-destructive">
                                            {errors.password.message}
                                        </p>
                                    )}
                                </div>
                            )}

                            {/* Professional Info */}
                            <div className="grid md:grid-cols-3 gap-3 md:col-span-2 p-3 bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-xl">
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                        Conselho de Classe
                                    </Label>
                                    <Select
                                        value={selectedCouncil}
                                        onValueChange={(val) => {
                                            setSelectedCouncil(val)
                                            if (val !== 'CUSTOM') setCustomCouncil('')
                                        }}
                                    >
                                        <SelectTrigger className="min-h-[44px]">
                                            <SelectValue placeholder="Selecione..." />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {COUNCIL_OPTIONS.map((c) => (
                                                <SelectItem key={c.value} value={c.value}>
                                                    {c.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    {selectedCouncil === 'CUSTOM' && (
                                        <Input
                                            placeholder="Ex: CFF, CRBio, etc."
                                            value={customCouncil}
                                            onChange={(e) => setCustomCouncil(e.target.value)}
                                            className="mt-1 min-h-[44px]"
                                        />
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="crm" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                        Nº do Registro ({selectedCouncil === 'CUSTOM' ? (customCouncil || 'Conselho') : selectedCouncil})
                                    </Label>
                                    <Input
                                        id="crm"
                                        {...register('crm')}
                                        error={!!errors.crm}
                                        placeholder="Ex: 24300"
                                        className="min-h-[44px]"
                                        style={{ fontSize: '16px' }}
                                    />
                                    {errors.crm && (
                                        <p className="text-xs text-destructive">{errors.crm.message}</p>
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="crm_state" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                        UF do Registro
                                    </Label>
                                    <Select
                                        value={watch('crm_state')}
                                        onValueChange={(val) => setValue('crm_state', val)}
                                    >
                                        <SelectTrigger className="min-h-[44px]">
                                            <SelectValue placeholder="UF" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {STATES.map((uf) => (
                                                <SelectItem key={uf} value={uf}>
                                                    {uf}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    {errors.crm_state && (
                                        <p className="text-xs text-destructive">
                                            {errors.crm_state.message}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="specialty">Especialidade</Label>
                                <Select
                                    value={SPECIALTIES.includes(watch('specialty') || '') ? watch('specialty') : '__custom__'}
                                    onValueChange={(val) => {
                                        if (val === '__custom__') {
                                            setValue('specialty', '')
                                            return
                                        }
                                        setValue('specialty', val)
                                    }}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Selecione..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {SPECIALTIES.map((s) => (
                                            <SelectItem key={s} value={s}>
                                                {s}
                                            </SelectItem>
                                        ))}
                                        <SelectItem value="__custom__" className="text-primary font-medium">
                                            Cadastrar Nova Especialidade (Personalizada)...
                                        </SelectItem>
                                    </SelectContent>
                                </Select>

                                {/* Custom Specialty Input */}
                                {!SPECIALTIES.includes(watch('specialty') || '') && (
                                    <div className="mt-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                                        <Label htmlFor="custom_specialty" className="text-blue-900">
                                            Nova Especialidade (personalizada)
                                        </Label>
                                        <Input
                                            id="custom_specialty"
                                            value={watch('specialty')}
                                            onChange={(e) => setValue('specialty', e.target.value)}
                                            placeholder="Digite a especialidade..."
                                            className="mt-2"
                                        />
                                        <p className="text-xs text-blue-700 mt-1">
                                            Esta especialidade será salva e poderá ser usada para outros {profLabel.plural.toLowerCase()}.
                                        </p>
                                    </div>
                                )}

                                {errors.specialty && (
                                    <p className="text-xs text-destructive">
                                        {errors.specialty.message}
                                    </p>
                                )}
                            </div>

                            {/* ======= ÁREA DE ATUAÇÃO (AGRUPADOR / CLASSIFICAÇÃO) ======= */}
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <Label htmlFor="area_of_expertise">Área de Atuação</Label>
                                    <span className="text-[11px] text-muted-foreground">Classificação / Tag</span>
                                </div>
                                <Input
                                    id="area_of_expertise"
                                    value={watch('area_of_expertise') || ''}
                                    onChange={(e) => setValue('area_of_expertise', e.target.value)}
                                    placeholder="Ex: Equipe Multiprofissional"
                                    className="min-h-[44px]"
                                    style={{ fontSize: '16px' }}
                                />
                                <div className="flex gap-1.5 flex-wrap">
                                    <button
                                        type="button"
                                        onClick={() => setValue('area_of_expertise', 'Equipe Multiprofissional')}
                                        className="text-[11px] px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium transition-colors border border-slate-200 dark:border-slate-700 min-h-[32px]"
                                    >
                                        + Equipe Multiprofissional
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setValue('area_of_expertise', 'Corpo Clínico')}
                                        className="text-[11px] px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium transition-colors border border-slate-200 dark:border-slate-700 min-h-[32px]"
                                    >
                                        + Corpo Clínico
                                    </button>
                                </div>
                            </div>

                            {/* ======= OUTRAS ESPECIALIDADES & FORMAÇÕES ADICIONAIS ======= */}
                            <div className="space-y-2 md:col-span-2 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800">
                                <Label className="font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                                    <span>Especialidades e Formações Adicionais</span>
                                    <Badge variant="outline" className="text-[10px] font-semibold text-blue-600 bg-blue-50 dark:bg-blue-950 dark:text-blue-300">
                                        Múltiplas Formações
                                    </Badge>
                                </Label>
                                <p className="text-xs text-slate-500">
                                    Cadastre todas as especialidades, certificações e formações que este profissional atende (ex: TCC, ABA, Denver, TO, Psicopedagogia). Evita criar múltiplos cadastros do mesmo terapeuta.
                                </p>
                                <div className="flex gap-2 items-center mt-2">
                                    <Input
                                        value={newAdditionalSpecialty}
                                        onChange={(e) => setNewAdditionalSpecialty(e.target.value)}
                                        placeholder="Ex: TCC, ABA, Psicopedagogia, Denver..."
                                        className="min-h-[44px]"
                                        style={{ fontSize: '16px' }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault()
                                                handleAddAdditionalSpecialty()
                                            }
                                        }}
                                    />
                                    <Button type="button" variant="outline" onClick={handleAddAdditionalSpecialty} className="shrink-0 font-semibold min-h-[44px] px-4">
                                        <Plus className="w-4 h-4 mr-1 text-emerald-600" /> Adicionar
                                    </Button>
                                </div>
                                {additionalSpecialties.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 mt-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                                        {additionalSpecialties.map((spec, i) => (
                                            <Badge key={i} className="px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200 border border-blue-200 dark:border-blue-800 rounded-lg">
                                                {spec}
                                                <X className="w-3.5 h-3.5 cursor-pointer text-blue-600 dark:text-blue-400 hover:text-red-600 transition-colors" onClick={() => handleRemoveAdditionalSpecialty(i)} />
                                            </Badge>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* ======= SUPERVISÃO TÉCNICA / CLÍNICA ======= */}
                            <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800 md:col-span-2">
                                <div className="space-y-0.5 pr-4">
                                    <div className="flex items-center gap-2">
                                        <Label className="font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                                            Permite registrar Supervisão
                                        </Label>
                                        <Badge variant="outline" className="text-[10px] font-semibold text-teal-700 bg-teal-50 dark:bg-teal-950 dark:text-teal-300 border-teal-200">
                                            Supervisão Técnica
                                        </Badge>
                                    </div>
                                    <p className="text-xs text-slate-500">
                                        Habilita o registro de compromissos de &quot;Supervisão Técnica/Clínica&quot; na agenda deste profissional, vinculados a outro terapeuta (sem necessidade de vincular paciente).
                                    </p>
                                </div>
                                <Switch
                                    checked={watch('allows_supervision') ?? false}
                                    onCheckedChange={(val) => setValue('allows_supervision', val)}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="consultation_price">Preço da Consulta (R$)</Label>
                                <Input
                                    id="consultation_price"
                                    type="number"
                                    step="0.01"
                                    {...register('consultation_price', { valueAsNumber: true })}
                                    error={!!errors.consultation_price}
                                />
                                {errors.consultation_price && (
                                    <p className="text-xs text-destructive">
                                        {errors.consultation_price.message}
                                    </p>
                                )}
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="consultation_duration">Duração da Consulta (min)</Label>
                                <Select
                                    value={String(watch('consultation_duration') || 30)}
                                    onValueChange={(val) => setValue('consultation_duration', Number(val))}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Selecione..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="15">15 minutos</SelectItem>
                                        <SelectItem value="20">20 minutos</SelectItem>
                                        <SelectItem value="30">30 minutos</SelectItem>
                                        <SelectItem value="40">40 minutos (Terapia)</SelectItem>
                                        <SelectItem value="45">45 minutos</SelectItem>
                                        <SelectItem value="50">50 minutos (Terapia 2)</SelectItem>
                                        <SelectItem value="60">60 minutos (1h)</SelectItem>
                                        <SelectItem value="90">90 minutos (1h30)</SelectItem>
                                        <SelectItem value="120">120 minutos (2h)</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-2 md:col-span-2">
                                <Label htmlFor="bio">Biografia / Sobre</Label>
                                <Textarea
                                    id="bio"
                                    {...register('bio')}
                                    placeholder={`Breve descrição sobre o ${profLabel.singular.toLowerCase()}...`}
                                    className="h-24"
                                />
                                {errors.bio && (
                                    <p className="text-xs text-destructive">{errors.bio.message}</p>
                                )}
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="cnpj">CNPJ (Opcional)</Label>
                                <Input
                                    id="cnpj"
                                    {...register('cnpj')}
                                    placeholder="00.000.000/0000-00"
                                    maxLength={18}
                                />
                                <p className="text-xs text-muted-foreground">
                                    CNPJ da pessoa jurídica do {profLabel.singular.toLowerCase()}, se houver.
                                </p>
                                {errors.cnpj && (
                                    <p className="text-xs text-destructive">{errors.cnpj.message}</p>
                                )}
                            </div>
                        </div>

                        {/* ======= CONTROLE DE EXIBIÇÃO ======= */}
                        <div className="border rounded-xl overflow-hidden">
                            <button
                                type="button"
                                onClick={() => setShowDisplaySettings(!showDisplaySettings)}
                                className="w-full flex items-center justify-between p-4 bg-muted/30 hover:bg-muted/50 transition-colors"
                            >
                                <div className="flex items-center gap-3">
                                    {showDisplaySettings ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                    <div className="text-left">
                                        <p className="font-medium">Configurações de Exibição Pública</p>
                                        <p className="text-sm text-muted-foreground">
                                            Controle o que aparece no card do {profLabel.singular.toLowerCase()} na página de agendamento
                                        </p>
                                    </div>
                                </div>
                                <Badge variant="outline" className="ml-2">
                                    {showDisplaySettings ? 'Ocultar' : 'Configurar'}
                                </Badge>
                            </button>

                            {showDisplaySettings && (
                                <div className="p-4 space-y-4 border-t bg-background">
                                    <p className="text-sm text-muted-foreground mb-4">
                                        Escolha quais informações serão exibidas no card público deste {profLabel.singular.toLowerCase()}:
                                    </p>

                                    <div className="grid sm:grid-cols-2 gap-4">
                                        {/* Tempo de consulta */}
                                        <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                                            <div className="flex items-center gap-3">
                                                <Clock className="w-4 h-4 text-purple-500" />
                                                <div>
                                                    <p className="text-sm font-medium">Tempo de Consulta</p>
                                                    <p className="text-xs text-muted-foreground">Ex: "30 min"</p>
                                                </div>
                                            </div>
                                            <Switch
                                                checked={watch('show_consultation_duration')}
                                                onCheckedChange={(val) => setValue('show_consultation_duration', val)}
                                            />
                                        </div>

                                        {/* Preço */}
                                        <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                                            <div className="flex items-center gap-3">
                                                <DollarSign className="w-4 h-4 text-green-500" />
                                                <div>
                                                    <p className="text-sm font-medium">Preço da Consulta</p>
                                                    <p className="text-xs text-muted-foreground">Ex: "R$ 200,00"</p>
                                                </div>
                                            </div>
                                            <Switch
                                                checked={watch('show_consultation_price')}
                                                onCheckedChange={(val) => setValue('show_consultation_price', val)}
                                            />
                                        </div>

                                        {/* Rating */}
                                        <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                                            <div className="flex items-center gap-3">
                                                <Star className="w-4 h-4 text-amber-500" />
                                                <div>
                                                    <p className="text-sm font-medium">Badge "Top Rated"</p>
                                                    <p className="text-xs text-muted-foreground">Selo de destaque</p>
                                                </div>
                                            </div>
                                            <Switch
                                                checked={watch('show_rating')}
                                                onCheckedChange={(val) => setValue('show_rating', val)}
                                            />
                                        </div>

                                        {/* Teleconsulta */}
                                        <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                                            <div className="flex items-center gap-3">
                                                <Video className="w-4 h-4 text-blue-500" />
                                                <div>
                                                    <p className="text-sm font-medium">Badge "Teleconsulta"</p>
                                                    <p className="text-xs text-muted-foreground">Atende online</p>
                                                </div>
                                            </div>
                                            <Switch
                                                checked={watch('show_teleconsulta_badge')}
                                                onCheckedChange={(val) => setValue('show_teleconsulta_badge', val)}
                                            />
                                        </div>

                                        {/* Convênio */}
                                        <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg sm:col-span-2">
                                            <div className="flex items-center gap-3">
                                                <Shield className="w-4 h-4 text-indigo-500" />
                                                <div>
                                                    <p className="text-sm font-medium">Badge "Aceita Convênios"</p>
                                                    <p className="text-xs text-muted-foreground">Mostra que aceita planos de saúde</p>
                                                </div>
                                            </div>
                                            <Switch
                                                checked={watch('show_convenio_badge')}
                                                onCheckedChange={(val) => setValue('show_convenio_badge', val)}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => onOpenChange(false)}
                            >
                                Cancelar
                            </Button>
                            <Button type="submit" disabled={isLoading}>
                                {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                                {isEditing ? 'Salvar Alterações' : profLabel.cadastrar}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Modal de Confirmação de Licença Adicional de Assento */}
            <SeatOverageDialog
                open={overageDialogOpen}
                onOpenChange={setOverageDialogOpen}
                quote={pendingQuote}
                onConfirm={handleConfirmSeatOverage}
                errorMessage={overageError}
            />
        </>
    )
}
