'use client'

import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toast } from 'sonner'
import { Save, CreditCard, Building, ShieldCheck, Mail, Building2, Users, ShieldAlert, ArrowLeft, Sliders, Stethoscope } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

import { SMTPSettings } from './components/SMTPSettings'
import { ConsultingRoomsSettings } from './components/ConsultingRoomsSettings'
import { ClinicalModulesSettings } from './components/ClinicalModulesSettings'
import TerapiasPage from './terapias/page'
import { createClient } from '@/lib/supabase/client'
import { PROFESSIONAL_LABEL_OPTIONS } from '@/lib/hooks/use-professional-label'
import { COUNCIL_LABEL_OPTIONS } from '@/lib/hooks/use-council-label'
import { useAuth, useRole } from '@/lib/hooks/use-auth'

const clinicSettingsSchema = z.object({
    name: z.string().min(3, 'Nome muito curto'),
    slug: z.string()
        .min(3, 'Slug deve ter no mínimo 3 caracteres')
        .max(50, 'Slug deve ter no máximo 50 caracteres')
        .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Slug inválido. Use apenas letras minúsculas, números e hífens'),
    email: z.string().email(),
    phone: z.string().min(10, 'Telefone inválido'),
    address: z.string().min(5, 'Endereço muito curto'),
    primary_color: z.string().regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, 'Cor inválida'),
    logo_url: z.string().optional().nullable(),
    cnpj: z.string()
        .optional()
        .refine(
            (val) => !val || /^\d{14}$/.test(val.replace(/\D/g, '')),
            'CNPJ inválido. Use apenas números (14 dígitos)'
        ),
    whatsapp_number: z.string()
        .optional()
        .refine(
            (val) => !val || /^55\d{10,11}$/.test(val.replace(/\D/g, '')),
            'Formato inválido. Use: 5511999999999'
        ),
})

type ClinicSettingsData = z.infer<typeof clinicSettingsSchema>

export default function SettingsPage() {
    const router = useRouter()
    const [activeTab, setActiveTab] = useState('general')
    const [uploadingLogo, setUploadingLogo] = useState(false)
    const [previewLogo, setPreviewLogo] = useState<string | null>(null)
    const { isLoading: authLoading } = useAuth()
    const { clinicId: roleClinicId, isClinicAdmin, isSuperAdmin, isReceptionist } = useRole()
    const isAuthorized = isClinicAdmin || isSuperAdmin
    const canAccess = isAuthorized || isReceptionist

    // Permite abrir diretamente na aba solicitada via query string (ex: ?tab=consultorios vindo da Recepção)
    useEffect(() => {
        if (typeof window === 'undefined' || !isAuthorized) return
        const requestedTab = new URLSearchParams(window.location.search).get('tab')
        if (requestedTab === 'plan') {
            router.replace('/dashboard/configuracoes/assinatura')
            return
        }
        if (requestedTab && ['general', 'modulos', 'consultorios', 'terapias', 'smtp'].includes(requestedTab)) {
            setActiveTab(requestedTab)
        }
    }, [isAuthorized, router])
    const [clinicId, setClinicId] = useState<string | null>(null)
    const [loading, setLoading] = useState(true)
    const [professionalLabel, setProfessionalLabel] = useState('Médico(a)')
    const [customLabel, setCustomLabel] = useState('')
    const [initialProfessionalLabel, setInitialProfessionalLabel] = useState('Médico(a)')
    const [initialCustomLabel, setInitialCustomLabel] = useState('')

    const [councilLabel, setCouncilLabel] = useState('CRM')
    const [customCouncilLabel, setCustomCouncilLabel] = useState('')
    const [initialCouncilLabel, setInitialCouncilLabel] = useState('CRM')
    const [initialCustomCouncilLabel, setInitialCustomCouncilLabel] = useState('')

    const {
        register,
        handleSubmit,
        watch,
        setValue,
        reset,
        formState: { errors, isDirty },
    } = useForm<ClinicSettingsData>({
        resolver: zodResolver(clinicSettingsSchema),
        defaultValues: {
            name: '',
            slug: '',
            email: '',
            phone: '',
            address: '',
            primary_color: '#155E4B',
            cnpj: '',
            whatsapp_number: '',
            logo_url: null,
        },
    })

    const activeColor = watch('primary_color')

    // Load clinic data from database
    useEffect(() => {
        async function loadClinicData() {
            if (!roleClinicId) {
                if (!authLoading) setLoading(false)
                return
            }

            try {
                const supabase = createClient()
                
                setClinicId(roleClinicId)

                // Fetch clinic data
                const { data: clinicData, error } = await supabase
                    .from('clinics')
                    .select('name, slug, email, phone, address, primary_color, logo_url, cnpj, whatsapp_number, professional_label, council_label')
                    .eq('id', roleClinicId)
                    .single()

                if (error) {
                    console.error('Error loading clinic:', error)
                    toast.error('Erro ao carregar dados da clínica')
                    return
                }

                if (clinicData) {
                    // Handle address that might be stored as JSON object
                    let addressValue = ''
                    if (clinicData.address) {
                        if (typeof clinicData.address === 'string') {
                            addressValue = clinicData.address
                        } else if (typeof clinicData.address === 'object') {
                            // Convert address object to readable string
                            const addr = clinicData.address as Record<string, string>
                            addressValue = [
                                addr.street || addr.rua,
                                addr.number || addr.numero,
                                addr.complement || addr.complemento,
                                addr.neighborhood || addr.bairro,
                                addr.city || addr.cidade,
                                addr.state || addr.estado,
                                addr.zipCode || addr.cep
                            ].filter(Boolean).join(', ')
                        }
                    }

                    // Update form with real data
                    reset({
                        name: clinicData.name || '',
                        slug: clinicData.slug || '',
                        email: clinicData.email || '',
                        phone: clinicData.phone || '',
                        address: addressValue,
                        primary_color: clinicData.primary_color || '#155E4B',
                        cnpj: (clinicData as any).cnpj || '',
                        whatsapp_number: clinicData.whatsapp_number || '',
                        logo_url: clinicData.logo_url || null,
                    })

                    // Set professional label
                    const label = (clinicData as any).professional_label || 'Médico(a)'
                    const isPreset = PROFESSIONAL_LABEL_OPTIONS.some(opt => opt.value === label)
                    if (isPreset) {
                        setProfessionalLabel(label)
                        setInitialProfessionalLabel(label)
                        setCustomLabel('')
                        setInitialCustomLabel('')
                    } else {
                        setProfessionalLabel('CUSTOM')
                        setInitialProfessionalLabel('CUSTOM')
                        setCustomLabel(label)
                        setInitialCustomLabel(label)
                    }

                    // Set council label
                    const confCouncilLabel = (clinicData as any).council_label || 'CRM'
                    const isCouncilPreset = COUNCIL_LABEL_OPTIONS.some(opt => opt.value === confCouncilLabel)
                    if (isCouncilPreset) {
                        setCouncilLabel(confCouncilLabel)
                        setInitialCouncilLabel(confCouncilLabel)
                        setCustomCouncilLabel('')
                        setInitialCustomCouncilLabel('')
                    } else {
                        setCouncilLabel('CUSTOM')
                        setInitialCouncilLabel('CUSTOM')
                        setCustomCouncilLabel(confCouncilLabel)
                        setInitialCustomCouncilLabel(confCouncilLabel)
                    }

                    // Set logo preview if exists
                    if (clinicData.logo_url) {
                        setPreviewLogo(clinicData.logo_url)
                    }
                }
            } catch (error) {
                console.error('Error loading clinic:', error)
                toast.error('Erro ao carregar dados da clínica')
            } finally {
                setLoading(false)
            }
        }

        loadClinicData()
    }, [reset, roleClinicId, authLoading])

    // Sincroniza a prévia do logotipo caso o usuário envie ou remova pela barra lateral
    useEffect(() => {
        const handleClinicUpdated = (event: Event) => {
            const customEvent = event as CustomEvent<{ logo_url?: string | null }>
            if (customEvent.detail && 'logo_url' in customEvent.detail) {
                const nextUrl = customEvent.detail.logo_url ?? null
                setPreviewLogo(nextUrl)
                setValue('logo_url', nextUrl, { shouldDirty: false })
            }
        }
        window.addEventListener('clinic-profile-updated', handleClinicUpdated)
        return () => window.removeEventListener('clinic-profile-updated', handleClinicUpdated)
    }, [setValue])

    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        if (!isAuthorized) {
            toast.error('Apenas administradores podem alterar o logo da clínica.')
            return
        }

        if (!clinicId) {
            toast.error('ID da clínica não encontrado')
            return
        }

        if (!file.type.startsWith('image/')) {
            toast.error('Selecione um arquivo de imagem válido (PNG, JPG, WebP ou SVG).')
            e.target.value = ''
            return
        }

        if (file.size > 5 * 1024 * 1024) {
            toast.error('A imagem deve ter no máximo 5MB.')
            e.target.value = ''
            return
        }

        try {
            setUploadingLogo(true)
            const formData = new FormData()
            formData.append('file', file)
            formData.append('clinicId', clinicId)

            const response = await fetch('/api/clinics/logo', {
                method: 'POST',
                body: formData,
            })
            const result = await response.json().catch(() => ({}))

            if (response.ok && result.success && result.url) {
                setPreviewLogo(result.url)
                setValue('logo_url', result.url, { shouldDirty: true })
                toast.success('Logotipo enviado com sucesso.')
                if (typeof window !== 'undefined') {
                    window.dispatchEvent(
                        new CustomEvent('clinic-profile-updated', {
                            detail: { logo_url: result.url },
                        })
                    )
                }
            } else {
                toast.error(result.error || 'Não foi possível enviar o logotipo. Tente novamente.')
            }
        } catch {
            toast.error('Não foi possível processar a imagem. Tente novamente.')
        } finally {
            setUploadingLogo(false)
            e.target.value = ''
        }
    }

    const onSubmit = async (data: ClinicSettingsData) => {
        if (!canAccess) {
            toast.error('Você não tem permissão para alterar as configurações da clínica.')
            return
        }

        if (!clinicId) {
            toast.error('ID da clínica não encontrado')
            return
        }

        try {
            const payload: Record<string, any> = {
                name: data.name,
                slug: data.slug,
                email: data.email,
                phone: data.phone,
                address: data.address,
                primary_color: data.primary_color,
                cnpj: data.cnpj ? data.cnpj.replace(/\D/g, '') : null,
                whatsapp_number: data.whatsapp_number,
                professional_label: professionalLabel === 'CUSTOM' ? customLabel : professionalLabel,
                council_label: councilLabel === 'CUSTOM' ? customCouncilLabel : councilLabel,
            }

            if (isAuthorized && data.logo_url !== undefined) {
                payload.logo_url = data.logo_url
            }

            const response = await fetch(`/api/clinics/${clinicId}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(payload),
            })

            const result = await response.json()

            if (!response.ok || !result.success) {
                console.error('Error updating clinic:', result.error)
                toast.error(result.error?.message || 'Erro ao salvar configurações')
                return
            }

            toast.success('Configurações salvas com sucesso!')
            reset(data) // Reset form with new values to clear dirty state
            setInitialProfessionalLabel(professionalLabel)
            setInitialCustomLabel(customLabel)
            setInitialCouncilLabel(councilLabel)
            setInitialCustomCouncilLabel(customCouncilLabel)
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('clinic-profile-updated'))
            }
        } catch (error) {
            console.error('Error:', error)
            toast.error('Erro ao salvar configurações')
        }
    }

    if (loading || authLoading) {
        return (
            <div className="space-y-6 max-w-4xl">
                <div>
                    <h1 className="text-2xl font-bold">Configurações da Clínica</h1>
                    <p className="text-muted-foreground">Carregando...</p>
                </div>
            </div>
        )
    }

    if (!canAccess) {
        return (
            <div className="space-y-6 max-w-2xl py-8">
                <Card className="border-red-200 dark:border-red-900/50 bg-red-50/30 dark:bg-red-950/10">
                    <CardHeader className="text-center pb-2">
                        <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto mb-3">
                            <ShieldAlert className="w-6 h-6" />
                        </div>
                        <CardTitle className="text-xl text-red-950 dark:text-red-100">
                            Acesso Restrito ao Administrador
                        </CardTitle>
                        <CardDescription className="text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                            Esta área é de acesso exclusivo para administradores da clínica. Alterações cadastrais, identidade visual e nomenclatura institucional só podem ser realizadas por perfis autorizados.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="flex justify-center pt-4">
                        <Button asChild variant="outline" className="gap-2">
                            <Link href="/dashboard">
                                <ArrowLeft className="w-4 h-4" />
                                Voltar ao Painel
                            </Link>
                        </Button>
                    </CardContent>
                </Card>
            </div>
        )
    }

    return (
        <div className="space-y-6 max-w-5xl">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold">Configurações da Clínica</h1>
                    <p className="text-muted-foreground">
                        Gerencie as informações e preferências da sua clínica
                    </p>
                </div>
                {isAuthorized && (
                    <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 self-start sm:self-auto">
                        <Link href="/dashboard/configuracoes/assinatura">
                            <CreditCard className="w-4 h-4" />
                            Plano e Assinatura
                        </Link>
                    </Button>
                )}
            </div>

            <Tabs value={activeTab} onValueChange={(tab) => {
                if (isReceptionist && tab !== 'general') {
                    toast.error('Acesso restrito ao administrador para outras abas.')
                    return
                }
                setActiveTab(tab)
            }}>
                <TabsList className={`grid w-full h-auto gap-1 ${isAuthorized ? 'grid-cols-2 sm:grid-cols-5 lg:w-[880px]' : 'grid-cols-1 lg:w-[220px]'}`}>
                    <TabsTrigger value="general" className="py-2">Minha Clínica</TabsTrigger>
                    {isAuthorized && (
                        <>
                            <TabsTrigger value="modulos" className="flex items-center gap-1.5 py-2">
                                <Sliders className="h-3.5 w-3.5" />
                                Módulos Clínicos
                            </TabsTrigger>
                            <TabsTrigger value="consultorios" className="flex items-center gap-1.5 py-2">
                                <Building className="h-3.5 w-3.5" />
                                Consultórios e TV
                            </TabsTrigger>
                            <TabsTrigger value="terapias" className="flex items-center gap-1.5 py-2">
                                <Stethoscope className="h-3.5 w-3.5" />
                                Tipos de Terapia
                            </TabsTrigger>
                            <TabsTrigger value="smtp" className="flex items-center gap-1.5 py-2">
                                <Mail className="h-3.5 w-3.5" />
                                E-mail (SMTP)
                            </TabsTrigger>
                        </>
                    )}
                </TabsList>


                <TabsContent value="general" className="mt-6">
                    <form onSubmit={handleSubmit(onSubmit)}>
                        <Card>
                            <CardHeader>
                                <div className="flex items-center justify-between">
                                    <div>
                                        <CardTitle>Informações Gerais</CardTitle>
                                        <CardDescription>
                                            Estes dados serão exibidos na página de agendamento.
                                        </CardDescription>
                                    </div>
                                    <Building className="w-8 h-8 text-primary/50" />
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                {/* Brand Identity Section */}
                                <div className="p-4 bg-muted/30 rounded-lg space-y-4 border">
                                    <h3 className="font-semibold flex items-center gap-2 text-foreground">
                                        <Building2 className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                                        Identidade Visual
                                    </h3>
                                    <div className="grid md:grid-cols-2 gap-6">
                                        <div className="space-y-2">
                                            <Label>Logo da Clínica</Label>
                                            <div className="flex items-center gap-4">
                                                <div className="relative w-24 h-24 border rounded-lg overflow-hidden bg-background flex items-center justify-center">
                                                    {previewLogo ? (
                                                        <img src={previewLogo} alt="Logo Preview" className="w-full h-full object-contain" />
                                                    ) : (
                                                        <span className="text-xs text-muted-foreground text-center p-2">Sem Logo</span>
                                                    )}
                                                </div>
                                                <div className="space-y-2">
                                                    <Input
                                                        type="file"
                                                        accept="image/*"
                                                        className="w-full max-w-xs"
                                                        onChange={handleLogoUpload}
                                                        disabled={uploadingLogo || !isAuthorized}
                                                    />
                                                    <p className="text-xs text-muted-foreground">
                                                        {isAuthorized
                                                            ? 'Recomendado: 500x500px, máx. 5MB (PNG/JPG/WebP)'
                                                            : 'Apenas administradores podem alterar o logotipo da clínica.'}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="space-y-2">
                                            <Label htmlFor="primary_color">Cor Principal da Marca</Label>
                                            <div className="flex gap-3 items-center">
                                                <div className="relative">
                                                    <Input
                                                        type="color"
                                                        id="primary_color_picker"
                                                        className="w-12 h-12 p-1 absolute opacity-0 cursor-pointer"
                                                        {...register('primary_color')}
                                                    />
                                                    <div
                                                        className="w-12 h-12 rounded-lg border shadow-sm cursor-pointer"
                                                        style={{ backgroundColor: activeColor }}
                                                    />
                                                </div>
                                                <div className="flex-1 space-y-1">
                                                    <Input
                                                        id="primary_color"
                                                        {...register('primary_color')}
                                                        className="font-mono"
                                                        placeholder="#000000"
                                                        maxLength={7}
                                                    />
                                                    <p className="text-xs text-muted-foreground">
                                                        Utilizada em botões, cabeçalhos e relatórios da clínica.
                                                    </p>
                                                </div>
                                            </div>
                                            {errors.primary_color && (
                                                <p className="text-xs text-destructive">{errors.primary_color.message}</p>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Professional Label Section */}
                                <div className="p-4 bg-muted/30 rounded-lg space-y-4 border">
                                    <h3 className="font-semibold flex items-center gap-2 text-foreground">
                                        <Users className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                                        Nomenclatura Profissional
                                    </h3>
                                    <p className="text-sm text-muted-foreground">
                                        Defina como os profissionais da sua clínica são chamados no sistema.
                                    </p>
                                    <div className="grid md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label>Tipo de Profissional</Label>
                                            <Select
                                                value={professionalLabel}
                                                onValueChange={(v) => {
                                                    setProfessionalLabel(v)
                                                    if (v !== 'CUSTOM') setCustomLabel('')
                                                }}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Selecione..." />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {PROFESSIONAL_LABEL_OPTIONS.map((opt) => (
                                                        <SelectItem key={opt.value} value={opt.value}>
                                                            {opt.label}
                                                        </SelectItem>
                                                    ))}
                                                    <SelectItem value="CUSTOM">Cadastrar novo termo...</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        {professionalLabel === 'CUSTOM' && (
                                            <div className="space-y-2">
                                                <Label>Termo Personalizado</Label>
                                                <Input
                                                    value={customLabel}
                                                    onChange={(e) => setCustomLabel(e.target.value)}
                                                    placeholder="Ex: Nutricionista, Fonoaudiólogo(a)..."
                                                />
                                                <p className="text-xs text-muted-foreground">
                                                    Este termo será usado em todo o sistema para se referir aos seus profissionais.
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Council Label Section */}
                                <div className="p-4 bg-muted/30 rounded-lg space-y-4 border">
                                    <h3 className="font-semibold flex items-center gap-2">
                                        <ShieldCheck className="w-4 h-4 text-primary" />
                                        Nomenclatura do Registro Profissional
                                    </h3>
                                    <p className="text-sm text-muted-foreground">
                                        Defina o termo utilizado para o registro do conselho de classe (CRM, CRP, etc).
                                    </p>
                                    <div className="grid md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label>Conselho de Classe</Label>
                                            <Select
                                                value={councilLabel}
                                                onValueChange={(v) => {
                                                    setCouncilLabel(v)
                                                    if (v !== 'CUSTOM') setCustomCouncilLabel('')
                                                }}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Selecione..." />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {COUNCIL_LABEL_OPTIONS.map((opt) => (
                                                        <SelectItem key={opt.value} value={opt.value}>
                                                            {opt.label}
                                                        </SelectItem>
                                                    ))}
                                                    <SelectItem value="CUSTOM">Cadastrar novo termo...</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        {councilLabel === 'CUSTOM' && (
                                            <div className="space-y-2">
                                                <Label>Termo Personalizado</Label>
                                                <Input
                                                    value={customCouncilLabel}
                                                    onChange={(e) => setCustomCouncilLabel(e.target.value)}
                                                    placeholder="Ex: Conselho de Classe"
                                                />
                                                <p className="text-xs text-muted-foreground">
                                                    Este termo substituirá o &quot;CRM&quot; em toda a plataforma.
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="grid md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="name">Nome da Clínica</Label>
                                        <Input id="name" {...register('name')} error={!!errors.name} />
                                        {errors.name && (
                                            <p className="text-xs text-destructive">{errors.name.message}</p>
                                        )}
                                    </div>

                                    <input type="hidden" {...register('slug')} />

                                    <div className="space-y-2">
                                        <Label htmlFor="email">Email de Contato</Label>
                                        <Input id="email" {...register('email')} error={!!errors.email} />
                                        {errors.email && (
                                            <p className="text-xs text-destructive">{errors.email.message}</p>
                                        )}
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="phone">Telefone / WhatsApp</Label>
                                        <Input id="phone" {...register('phone')} error={!!errors.phone} />
                                        {errors.phone && (
                                            <p className="text-xs text-destructive">{errors.phone.message}</p>
                                        )}
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="cnpj">CNPJ da Clínica</Label>
                                        <Input
                                            id="cnpj"
                                            {...register('cnpj')}
                                            placeholder="00.000.000/0000-00"
                                            maxLength={18}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            Necessário para geração de boletos. Apenas números.
                                        </p>
                                        {errors.cnpj && (
                                            <p className="text-xs text-destructive">{errors.cnpj.message}</p>
                                        )}
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="whatsapp_number">WhatsApp da Clínica</Label>
                                        <Input
                                            id="whatsapp_number"
                                            {...register('whatsapp_number')}
                                            placeholder="5511999999999"
                                            maxLength={13}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            Formato: 55 + DDD + Número. Usado nos botões de compartilhamento WhatsApp.
                                        </p>
                                        {errors.whatsapp_number && (
                                            <p className="text-xs text-destructive">{errors.whatsapp_number.message}</p>
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="address">Endereço Completo</Label>
                                    <Textarea id="address" {...register('address')} />
                                    {errors.address && (
                                        <p className="text-xs text-destructive">{errors.address.message}</p>
                                    )}
                                </div>

                                <div className="pt-4 flex justify-end">
                                    <Button 
                                      type="submit" 
                                      disabled={!isDirty && professionalLabel === initialProfessionalLabel && customLabel === initialCustomLabel && councilLabel === initialCouncilLabel && customCouncilLabel === initialCustomCouncilLabel}
                                    >
                                        <Save className="w-4 h-4 mr-2" />
                                        Salvar Alterações
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </form>
                </TabsContent>

                {isAuthorized && (
                    <>
                        <TabsContent value="modulos" className="mt-6">
                            <ClinicalModulesSettings />
                        </TabsContent>

                        <TabsContent value="consultorios" className="mt-6">
                            <ConsultingRoomsSettings />
                        </TabsContent>

                        <TabsContent value="terapias" className="mt-6">
                            <TerapiasPage />
                        </TabsContent>

                        <TabsContent value="smtp" className="mt-6">
                            <SMTPSettings />
                        </TabsContent>
                    </>
                )}
            </Tabs>
        </div>
    )
}

