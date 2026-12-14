'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
    AlertTriangle,
    ArrowRight,
    Building2,
    Check,
    CheckCircle2,
    ClipboardPaste,
    Clock,
    Copy,
    Download,
    ExternalLink,
    FileText,
    Loader2,
    LogIn,
    LogOut,
    MessageCircle,
    RefreshCw,
    ShieldCheck,
} from 'lucide-react'
import { PLANS, type PlanType, migrateLegacyPlan } from '@/lib/constants/plans'
import { toast } from 'sonner'

const COMMERCIAL_WHATSAPP = '5521975129005'

const SELECTABLE_PLANS: Array<{
    id: PlanType
    name: string
    price: number
    seatsLabel: string
    tagline: string
    recommended?: boolean
    highlights: string[]
}> = [
    {
        id: 'BASICO',
        name: PLANS.BASICO.name,
        price: PLANS.BASICO.price,
        seatsLabel: '1 profissional incluso',
        tagline: 'Consultórios individuais e atendimento autônomo',
        highlights: [
            'Agenda anti-overbooking e prontuário eletrônico',
            'Evoluções clínicas e documentos do paciente',
            'Financeiro essencial e suporte padrão',
        ],
    },
    {
        id: 'AVANCADO',
        name: PLANS.AVANCADO.name,
        price: PLANS.AVANCADO.price,
        seatsLabel: 'Até 5 profissionais inclusos',
        tagline: 'Clínicas multiprofissionais em crescimento',
        recommended: true,
        highlights: [
            'Tudo do Básico + Teleconsulta WebRTC',
            'DRE contábil, fechamento mensal e repasse',
            'Check-in QR Code e lembretes automáticos',
        ],
    },
    {
        id: 'PROFESSIONAL',
        name: PLANS.PROFESSIONAL.name,
        price: PLANS.PROFESSIONAL.price,
        seatsLabel: 'Até 30 profissionais inclusos',
        tagline: 'Clínicas multidisciplinares e centros consolidados',
        highlights: [
            'Tudo do Avançado + Faturamento TISS completo',
            'Check-in facial, totem e dispositivos autorizados',
            'BI terapêutico, auditoria e suporte prioritário',
        ],
    },
]

interface EmittedCheckoutBoleto {
    nosso_numero: string
    linha_digitavel: string
    pix_copia_e_cola?: string
    amount: number
    due_date?: string | null
    plan_type?: string | null
}

interface ClinicCheckoutMeta {
    id: string
    name: string
    plan_type: string
    approval_status: string | null
    is_active: boolean | null
    payment_confirmed: boolean | null
    trial_ends_at: string | null
    block_type: string | null
    has_valid_cnpj: boolean
}

function formatCpfCnpj(value: string): string {
    const digits = value.replace(/\D/g, '').slice(0, 14)
    if (digits.length <= 11) {
        return digits
            .replace(/(\d{3})(\d)/, '$1.$2')
            .replace(/(\d{3})(\d)/, '$1.$2')
            .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
    }
    return digits
        .replace(/^(\d{2})(\d)/, '$1.$2')
        .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
        .replace(/\.(\d{3})(\d)/, '.$1/$2')
        .replace(/(\d{4})(\d)/, '$1-$2')
}

async function copySafe(text: string): Promise<boolean> {
    if (!text) return false
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text)
            return true
        }
    } catch {
        // Fallback abaixo
    }
    try {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.left = '-9999px'
        ta.setAttribute('readonly', '')
        document.body.appendChild(ta)
        ta.select()
        const ok = document.execCommand('copy')
        document.body.removeChild(ta)
        return ok
    } catch {
        return false
    }
}

export function TrialExpiredCheckout({
    isStaffRoleParam,
    onLogout,
    isLoggingOut,
}: {
    isStaffRoleParam: boolean
    onLogout: () => Promise<void>
    isLoggingOut: boolean
}) {
    const [loading, setLoading] = useState(true)
    const [unauthenticated, setUnauthenticated] = useState(false)
    const [userRole, setUserRole] = useState<string | null>(null)
    const [clinic, setClinic] = useState<ClinicCheckoutMeta | null>(null)
    const [selectedPlan, setSelectedPlan] = useState<PlanType>('AVANCADO')
    const [activeBoleto, setActiveBoleto] = useState<EmittedCheckoutBoleto | null>(null)
    const [reactivated, setReactivated] = useState(false)
    const [nextDueDate, setNextDueDate] = useState<string | null>(null)

    const [generating, setGenerating] = useState(false)
    const [checkingPayment, setCheckingPayment] = useState(false)
    const [copiedPix, setCopiedPix] = useState(false)
    const [copiedBarcode, setCopiedBarcode] = useState(false)

    const [needCnpj, setNeedCnpj] = useState(false)
    const [cnpjInput, setCnpjInput] = useState('')
    const [errorMessage, setErrorMessage] = useState<string | null>(null)

    const loadStatus = useCallback(async (isManualCheck = false) => {
        if (isManualCheck) {
            setCheckingPayment(true)
        } else {
            setLoading(true)
        }
        setErrorMessage(null)

        try {
            const res = await fetch('/api/billing/generate-payment', { cache: 'no-store' })
            if (res.status === 401) {
                setUnauthenticated(true)
                return
            }

            const data = await res.json().catch(() => ({}))
            setUnauthenticated(false)
            setUserRole(data.user_role || null)

            if (data.clinic) {
                setClinic(data.clinic)
                const normalizedPlan = migrateLegacyPlan(data.clinic.plan_type || 'AVANCADO')
                if (!isManualCheck && ['BASICO', 'AVANCADO', 'PROFESSIONAL'].includes(normalizedPlan)) {
                    setSelectedPlan(normalizedPlan)
                }

                const alreadyActive =
                    data.payment_confirmed_just_now === true ||
                    (data.clinic.approval_status === 'active' &&
                        data.clinic.is_active !== false &&
                        data.clinic.payment_confirmed === true)

                if (alreadyActive) {
                    setReactivated(true)
                    setActiveBoleto(null)
                    if (data.next_due_date) setNextDueDate(data.next_due_date)
                    if (isManualCheck) {
                        toast.success('Pagamento confirmado! Sua clínica foi reativada.')
                    }
                    return
                }
            }

            if (data.pending_boleto?.nosso_numero) {
                setActiveBoleto({
                    nosso_numero: data.pending_boleto.nosso_numero,
                    linha_digitavel: data.pending_boleto.linha_digitavel || '',
                    pix_copia_e_cola: data.pending_boleto.pix_copia_e_cola || '',
                    amount: Number(data.pending_boleto.amount || 0),
                    due_date: data.pending_boleto.due_date || null,
                    plan_type: data.pending_boleto.plan_type || null,
                })
                if (isManualCheck) {
                    toast.info('Pagamento ainda em compensação no Banco Inter. Assim que confirmar, o acesso será liberado automaticamente.')
                }
            } else {
                setActiveBoleto(null)
                if (isManualCheck && data.previous_boleto_closed) {
                    toast.info('O boleto anterior venceu ou foi cancelado. Gere uma nova cobrança abaixo.')
                } else if (isManualCheck) {
                    toast.info('Nenhuma confirmação recebida ainda. Gere ou aguarde a compensação do boleto.')
                }
            }
        } catch {
            setErrorMessage('Falha de conexão ao verificar a assinatura. Tente novamente em instantes.')
        } finally {
            setLoading(false)
            setCheckingPayment(false)
        }
    }, [])

    useEffect(() => {
        if (!isStaffRoleParam) {
            loadStatus(false)
        } else {
            setLoading(false)
        }
    }, [isStaffRoleParam, loadStatus])

    const handleEmitBoleto = async (customCpfCnpj?: string) => {
        setGenerating(true)
        setErrorMessage(null)

        try {
            const cleanDoc = customCpfCnpj ? customCpfCnpj.replace(/\D/g, '') : ''
            const res = await fetch('/api/billing/generate-payment', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    plan_type: selectedPlan,
                    ...(clinic?.id ? { clinic_id: clinic.id } : {}),
                    ...(cleanDoc ? { cpf_cnpj: cleanDoc, save_cnpj: true } : {}),
                }),
            })

            const data = await res.json().catch(() => ({}))

            if (!res.ok) {
                if (data.code === 'INVALID_CPF_CNPJ') {
                    setNeedCnpj(true)
                    setErrorMessage(data.error || 'Informe um CPF ou CNPJ válido para emitir o boleto.')
                    return
                }
                throw new Error(data.error || data.details || 'Não foi possível gerar o boleto agora.')
            }

            setNeedCnpj(false)
            setActiveBoleto({
                nosso_numero: data.boleto?.nosso_numero || '',
                linha_digitavel: data.boleto?.linha_digitavel || '',
                pix_copia_e_cola: data.boleto?.pix_copia_e_cola || '',
                amount: Number(data.amount || 0),
                due_date: data.due_date || null,
                plan_type: selectedPlan,
            })
            toast.success('Boleto e PIX gerados com sucesso. Assim que pago, sua clínica será liberada automaticamente.')
        } catch (err: any) {
            setErrorMessage(err?.message || 'Erro ao gerar cobrança.')
        } finally {
            setGenerating(false)
        }
    }

    const handleCopyPix = async (code: string) => {
        const ok = await copySafe(code)
        if (ok) {
            setCopiedPix(true)
            toast.success('Código PIX Copia e Cola copiado.')
            setTimeout(() => setCopiedPix(false), 3000)
        }
    }

    const handleCopyBarcode = async (code: string) => {
        const ok = await copySafe(code)
        if (ok) {
            setCopiedBarcode(true)
            toast.success('Linha digitável copiada.')
            setTimeout(() => setCopiedBarcode(false), 3000)
        }
    }

    const handlePasteCnpj = async () => {
        try {
            const text = await navigator.clipboard.readText()
            if (text) {
                setCnpjInput(formatCpfCnpj(text))
                setErrorMessage(null)
            }
        } catch {
            toast.error('Não foi possível colar automaticamente.')
        }
    }

    const whatsappUrl = `https://wa.me/${COMMERCIAL_WHATSAPP}?text=${encodeURIComponent(
        `Olá, o período de teste grátis da minha clínica${clinic?.name ? ` (${clinic.name})` : ''} no CliniGo encerrou e gostaria de ajuda para concluir a contratação.`
    )}`

    // 1. Equipe (não administrador) — bloqueio limpo orientando acionar o gestor
    if (isStaffRoleParam || (userRole && userRole !== 'CLINIC_ADMIN' && userRole !== 'SUPER_ADMIN')) {
        return (
            <div>
                <div className="flex flex-col items-center text-center mb-6">
                    <div className="w-16 h-16 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center mb-4">
                        <Clock className="w-8 h-8 text-amber-700" strokeWidth={1.75} />
                    </div>
                    <span className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.14em] px-3 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 mb-3">
                        Teste Grátis Encerrado
                    </span>
                    <h1 className="text-2xl sm:text-3xl font-semibold text-[#0F1F1B] tracking-tight">
                        Período de avaliação concluído
                    </h1>
                    <p className="text-sm sm:text-base text-[#4B5B56] mt-2.5 max-w-md leading-relaxed">
                        O acesso de teste grátis de 7 dias desta clínica foi encerrado automaticamente. Todos os registros permanecem preservados.
                    </p>
                </div>

                <div className="bg-[#FAFAF8] border border-[#E6E8E5] rounded-xl p-4 sm:p-5 mb-6 text-sm text-[#4B5B56] flex items-start gap-3">
                    <Building2 className="w-5 h-5 text-[#155E4B] shrink-0 mt-0.5" />
                    <div>
                        <strong className="text-[#0F1F1B] block font-semibold mb-0.5">
                            Como liberar o acesso novamente?
                        </strong>
                        Solicite ao administrador responsável da clínica que entre na plataforma e conclua a escolha do plano. Assim que o pagamento for confirmado, o acesso de toda a equipe retorna automaticamente.
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Link
                        href="/clinica"
                        className="w-full min-h-[44px] px-4 py-2.5 bg-[#155E4B] hover:bg-[#0F493A] text-white font-semibold rounded-md flex items-center justify-center gap-2 transition-colors text-sm"
                    >
                        <LogIn className="w-4 h-4" />
                        Entrar como Administrador
                    </Link>
                    <button
                        type="button"
                        onClick={onLogout}
                        disabled={isLoggingOut}
                        className="w-full min-h-[44px] px-4 py-2.5 bg-white hover:bg-[#F2F5F3] border border-[#E6E8E5] text-[#4B5B56] font-medium rounded-md flex items-center justify-center gap-2 transition-colors text-sm cursor-pointer"
                    >
                        <LogOut className="w-4 h-4" />
                        {isLoggingOut ? 'Saindo...' : 'Sair'}
                    </button>
                </div>
            </div>
        )
    }

    // 2. Carregamento inicial
    if (loading) {
        return (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="w-8 h-8 animate-spin text-[#155E4B]" />
                <p className="text-sm text-[#4B5B56]">Verificando situação da assinatura...</p>
            </div>
        )
    }

    // 3. Reativada com sucesso após pagamento!
    if (reactivated) {
        return (
            <div className="py-4 text-center space-y-6">
                <div className="flex flex-col items-center">
                    <div className="w-16 h-16 rounded-full bg-[#E6F2EE] border border-[#C4E1D7] text-[#155E4B] flex items-center justify-center mb-4">
                        <CheckCircle2 className="w-9 h-9" />
                    </div>
                    <span className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.14em] px-3 py-1 rounded-md bg-[#E6F2EE] border border-[#C4E1D7] text-[#114D3E] mb-3">
                        Assinatura Ativa · Acesso Reabilitado
                    </span>
                    <h1 className="text-2xl sm:text-3xl font-semibold text-[#0F1F1B] tracking-tight">
                        Assinatura concluída com sucesso
                    </h1>
                    <p className="text-sm sm:text-base text-[#4B5B56] mt-2.5 max-w-md leading-relaxed">
                        Recebemos a confirmação do seu pagamento. O ambiente de{' '}
                        <strong className="text-[#0F1F1B]">{clinic?.name || 'sua clínica'}</strong> já está liberado com todos os cadastros preservados.
                    </p>
                    {nextDueDate && (
                        <p className="text-xs text-[#4B5B56] mt-2 tabular-nums">
                            Próximo vencimento: {nextDueDate.split('-').reverse().join('/')}
                        </p>
                    )}
                </div>

                <button
                    type="button"
                    onClick={() => window.location.replace('/dashboard')}
                    className="w-full max-w-sm mx-auto min-h-[48px] px-6 py-3 bg-[#155E4B] hover:bg-[#0F493A] text-white font-semibold rounded-md inline-flex items-center justify-center gap-2 transition-colors text-sm cursor-pointer"
                >
                    <span>Acessar minha clínica agora</span>
                    <ArrowRight className="w-4 h-4" />
                </button>
            </div>
        )
    }

    // 4. Não autenticado: orienta login do administrador para contratar aproveitando o cadastro
    if (unauthenticated) {
        return (
            <div>
                <div className="flex flex-col items-center text-center mb-6">
                    <div className="w-16 h-16 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center mb-4">
                        <Clock className="w-8 h-8 text-amber-700" strokeWidth={1.75} />
                    </div>
                    <span className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.14em] px-3 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 mb-3">
                        Teste Grátis de 7 Dias Encerrado
                    </span>
                    <h1 className="text-2xl sm:text-3xl font-semibold text-[#0F1F1B] tracking-tight">
                        Seu período de teste expirou
                    </h1>
                    <p className="text-sm sm:text-base text-[#4B5B56] mt-2.5 max-w-md leading-relaxed">
                        O acesso à sua clínica foi pausado automaticamente ao final dos 7 dias de avaliação. Seus dados continuam salvos — entre com a conta de administrador para escolher um plano e reativar automaticamente.
                    </p>
                </div>

                <div className="space-y-3">
                    <Link
                        href="/clinica"
                        className="w-full min-h-[48px] px-5 py-3 bg-[#155E4B] hover:bg-[#0F493A] text-white font-semibold rounded-md flex items-center justify-center gap-2 transition-colors text-sm"
                    >
                        <LogIn className="w-4 h-4" />
                        Entrar como Administrador para Contratar
                    </Link>

                    <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full min-h-[44px] px-4 py-2.5 bg-white hover:bg-[#F2F5F3] border border-[#E6E8E5] text-[#0F1F1B] font-medium rounded-md flex items-center justify-center gap-2 transition-colors text-sm"
                    >
                        <MessageCircle className="w-4 h-4 text-[#155E4B]" />
                        Falar com o Comercial no WhatsApp
                    </a>
                </div>
            </div>
        )
    }

    const currentSelectedPlanInfo =
        SELECTABLE_PLANS.find((p) => p.id === selectedPlan) || SELECTABLE_PLANS[1]

    // 5. Administrador autenticado com teste expirado — fluxo completo de contratação autônoma
    return (
        <div className="space-y-6">
            <div className="flex flex-col items-center text-center">
                <div className="w-14 h-14 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center mb-3.5">
                    <Clock className="w-7 h-7 text-amber-700" strokeWidth={1.75} />
                </div>
                <span className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.14em] px-3 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 mb-2.5">
                    Teste Grátis Encerrado · {clinic?.name || 'Sua Clínica'}
                </span>
                <h1 className="text-2xl sm:text-3xl font-semibold text-[#0F1F1B] tracking-tight">
                    O acesso da sua clínica foi desativado
                </h1>
                <p className="text-sm sm:text-base text-[#4B5B56] mt-2 max-w-xl leading-relaxed">
                    Seu período de teste grátis de 7 dias expirou. Todos os cadastros realizados continuam preservados — escolha o plano ideal abaixo para gerar o boleto ou PIX e liberar o acesso automaticamente.
                </p>
            </div>

            {errorMessage && (
                <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-sm flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                </div>
            )}

            {/* Se já existe boleto/PIX gerado, exibe o painel de pagamento + verificação instantânea */}
            {activeBoleto?.nosso_numero ? (
                <div className="rounded-xl border border-[#155E4B]/30 bg-[#F4FAF7] p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#D8E7E0]">
                        <div>
                            <span className="text-xs font-semibold uppercase tracking-wider text-[#155E4B] block">
                                Cobrança Pronta para Pagamento
                            </span>
                            <h2 className="text-base sm:text-lg font-semibold text-[#0F1F1B]">
                                {PLANS[(activeBoleto.plan_type as PlanType) || selectedPlan]?.name || 'Assinatura CliniGo'}
                            </h2>
                        </div>
                        <div className="text-left sm:text-right">
                            <span className="text-xl font-bold text-[#155E4B] tabular-nums block">
                                R$ {(activeBoleto.amount || currentSelectedPlanInfo.price).toFixed(2)}
                            </span>
                            {activeBoleto.due_date && (
                                <span className="text-xs text-[#4B5B56] tabular-nums">
                                    Vencimento: {activeBoleto.due_date.split('-').reverse().join('/')}
                                </span>
                            )}
                        </div>
                    </div>

                    {activeBoleto.pix_copia_e_cola && (
                        <div className="p-3.5 bg-white border border-[#155E4B]/25 rounded-lg space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-xs font-semibold uppercase tracking-wider text-[#155E4B]">
                                    PIX Copia e Cola (Liberação Rápida)
                                </span>
                                <button
                                    type="button"
                                    onClick={() => handleCopyPix(activeBoleto.pix_copia_e_cola!)}
                                    className="min-h-[38px] px-3 py-1.5 rounded-md border border-[#155E4B]/40 text-[#155E4B] hover:bg-[#E6F2EE] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                >
                                    {copiedPix ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                    {copiedPix ? 'PIX Copiado' : 'Copiar Código PIX'}
                                </button>
                            </div>
                            <code className="text-xs font-mono text-[#4B5B56] break-all block line-clamp-2 select-all">
                                {activeBoleto.pix_copia_e_cola}
                            </code>
                        </div>
                    )}

                    {activeBoleto.linha_digitavel && (
                        <div className="p-3.5 bg-white border border-[#E6E8E5] rounded-lg space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-xs font-semibold uppercase tracking-wider text-[#4B5B56]">
                                    Linha Digitável (Boleto Bancário)
                                </span>
                                <button
                                    type="button"
                                    onClick={() => handleCopyBarcode(activeBoleto.linha_digitavel)}
                                    className="min-h-[38px] px-3 py-1.5 rounded-md border border-[#E6E8E5] text-[#0F1F1B] hover:bg-[#F2F5F3] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                >
                                    {copiedBarcode ? <Check className="w-3.5 h-3.5 text-[#155E4B]" /> : <Copy className="w-3.5 h-3.5" />}
                                    {copiedBarcode ? 'Código Copiado' : 'Copiar Código'}
                                </button>
                            </div>
                            <code className="text-xs sm:text-sm font-mono text-[#0F1F1B] break-all block select-all">
                                {activeBoleto.linha_digitavel}
                            </code>
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <a
                            href={`/api/billing/boleto-pdf?nossoNumero=${encodeURIComponent(activeBoleto.nosso_numero)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full min-h-[44px] px-4 py-2.5 bg-white hover:bg-[#F2F5F3] border border-[#E6E8E5] text-[#0F1F1B] font-medium rounded-md flex items-center justify-center gap-2 transition-colors text-sm"
                        >
                            <ExternalLink className="w-4 h-4 text-[#155E4B]" />
                            Abrir Boleto (PDF)
                        </a>
                        <a
                            href={`/api/billing/boleto-pdf?nossoNumero=${encodeURIComponent(activeBoleto.nosso_numero)}&download=1`}
                            download={`boleto-clinigo-${activeBoleto.nosso_numero}.pdf`}
                            className="w-full min-h-[44px] px-4 py-2.5 bg-white hover:bg-[#F2F5F3] border border-[#E6E8E5] text-[#0F1F1B] font-medium rounded-md flex items-center justify-center gap-2 transition-colors text-sm"
                        >
                            <Download className="w-4 h-4 text-[#4B5B56]" />
                            Baixar PDF
                        </a>
                    </div>

                    <div className="pt-2 space-y-2.5">
                        <button
                            type="button"
                            onClick={() => loadStatus(true)}
                            disabled={checkingPayment}
                            className="w-full min-h-[48px] px-5 py-3 bg-[#155E4B] hover:bg-[#0F493A] text-white font-semibold rounded-md flex items-center justify-center gap-2 transition-colors text-sm cursor-pointer disabled:opacity-60"
                        >
                            {checkingPayment ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Confirmando pagamento no banco...
                                </>
                            ) : (
                                <>
                                    <RefreshCw className="w-4 h-4" />
                                    Já paguei — Liberar acesso agora
                                </>
                            )}
                        </button>

                        <div className="flex items-center justify-between gap-2 text-xs text-[#4B5B56] flex-wrap">
                            <span>A liberação também ocorre automaticamente assim que o banco confirmar.</span>
                            <button
                                type="button"
                                onClick={() => setActiveBoleto(null)}
                                className="text-[#155E4B] font-medium hover:underline cursor-pointer"
                            >
                                Escolher outro plano
                            </button>
                        </div>
                    </div>
                </div>
            ) : (
                <>
                    {/* Grade dos 3 Planos Oficiais */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                        {SELECTABLE_PLANS.map((plan) => {
                            const isSelected = selectedPlan === plan.id
                            return (
                                <button
                                    key={plan.id}
                                    type="button"
                                    onClick={() => {
                                        setSelectedPlan(plan.id)
                                        setErrorMessage(null)
                                    }}
                                    className={`text-left rounded-xl border p-4 transition-all cursor-pointer flex flex-col justify-between ${
                                        isSelected
                                            ? 'border-[#155E4B] bg-[#F4FAF7] ring-2 ring-[#155E4B]/20'
                                            : 'border-[#E6E8E5] bg-white hover:border-[#155E4B]/50'
                                    }`}
                                >
                                    <div>
                                        <div className="flex items-center justify-between gap-2 mb-2">
                                            <span className="text-sm font-semibold text-[#0F1F1B]">
                                                {plan.name}
                                            </span>
                                            {plan.recommended && (
                                                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#155E4B] text-white">
                                                    Mais escolhido
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-baseline gap-1 mb-1">
                                            <span className="text-2xl font-bold text-[#0F1F1B] tabular-nums">
                                                R$ {plan.price}
                                            </span>
                                            <span className="text-xs text-[#4B5B56]">/mês</span>
                                        </div>
                                        <p className="text-xs font-medium text-[#155E4B] mb-3">
                                            {plan.seatsLabel}
                                        </p>

                                        <ul className="space-y-1.5 text-xs text-[#4B5B56]">
                                            {plan.highlights.map((item) => (
                                                <li key={item} className="flex items-start gap-1.5">
                                                    <Check className="w-3.5 h-3.5 text-[#155E4B] shrink-0 mt-0.5" />
                                                    <span>{item}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>

                                    <div className="mt-4 pt-3 border-t border-[#E6E8E5]/80 flex items-center justify-between text-xs font-medium">
                                        <span className={isSelected ? 'text-[#155E4B]' : 'text-[#4B5B56]'}>
                                            {isSelected ? 'Plano selecionado' : 'Selecionar plano'}
                                        </span>
                                        <span
                                            className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                                isSelected
                                                    ? 'border-[#155E4B] bg-[#155E4B] text-white'
                                                    : 'border-[#C8D0CC]'
                                            }`}
                                        >
                                            {isSelected && <Check className="w-2.5 h-2.5" />}
                                        </span>
                                    </div>
                                </button>
                            )
                        })}
                    </div>

                    {/* Solicitação inline de CPF/CNPJ apenas se o cadastro não tiver documento válido */}
                    {(needCnpj || (clinic && !clinic.has_valid_cnpj)) && (
                        <div className="p-4 rounded-xl bg-[#FAFAF8] border border-[#E6E8E5] space-y-2.5">
                            <label htmlFor="trial-checkout-doc" className="text-xs font-semibold text-[#0F1F1B] block">
                                CPF ou CNPJ para emissão do boleto (obrigatório pelo banco)
                            </label>
                            <div className="flex gap-2">
                                <input
                                    id="trial-checkout-doc"
                                    type="text"
                                    inputMode="numeric"
                                    value={cnpjInput}
                                    onChange={(e) => {
                                        setCnpjInput(formatCpfCnpj(e.target.value))
                                        setErrorMessage(null)
                                    }}
                                    placeholder="00.000.000/0000-00 ou 000.000.000-00"
                                    className="flex-1 min-h-[44px] rounded-md border border-[#D8DFDC] bg-white px-3 text-sm font-mono text-[#0F1F1B] focus:outline-none focus:ring-2 focus:ring-[#155E4B]/30 focus:border-[#155E4B]"
                                />
                                <button
                                    type="button"
                                    onClick={handlePasteCnpj}
                                    className="min-h-[44px] px-3 rounded-md border border-[#D8DFDC] bg-white hover:bg-[#F2F5F3] text-xs font-medium text-[#0F1F1B] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                                >
                                    <ClipboardPaste className="w-4 h-4 text-[#4B5B56]" />
                                    Colar
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Nota de contrato 12 meses e preservação de dados */}
                    <div className="bg-[#FAFAF8] border border-[#E6E8E5] rounded-xl p-4 flex items-start gap-3 text-xs text-[#4B5B56]">
                        <ShieldCheck className="w-5 h-5 text-[#155E4B] shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <strong className="text-[#0F1F1B] block">
                                Contratação com aproveitamento imediato do cadastro e contrato de 12 meses
                            </strong>
                            <p className="leading-relaxed">
                                Todos os pacientes, agendamentos e configurações criados no período de teste são mantidos automaticamente. A assinatura segue vigência contratual de 12 meses com liberação imediata após a compensação do boleto ou PIX.
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => handleEmitBoleto(cnpjInput || undefined)}
                        disabled={generating}
                        className="w-full min-h-[48px] px-5 py-3 bg-[#155E4B] hover:bg-[#0F493A] text-white font-semibold rounded-md flex items-center justify-center gap-2 transition-colors text-sm cursor-pointer disabled:opacity-60"
                    >
                        {generating ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Gerando Boleto e PIX...
                            </>
                        ) : (
                            <>
                                <FileText className="w-4 h-4" />
                                Contratar {currentSelectedPlanInfo.name} (R$ {currentSelectedPlanInfo.price}/mês) e Gerar Boleto / PIX
                            </>
                        )}
                    </button>
                </>
            )}

            {/* Rodapé de suporte e saída */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E6E8E5]">
                <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[44px] px-4 py-2.5 bg-white hover:bg-[#F2F5F3] border border-[#E6E8E5] text-[#0F1F1B] font-medium rounded-md flex items-center justify-center gap-2 transition-colors text-sm"
                >
                    <MessageCircle className="w-4 h-4 text-[#155E4B]" />
                    Tirar Dúvida no WhatsApp
                </a>
                <button
                    type="button"
                    onClick={onLogout}
                    disabled={isLoggingOut}
                    className="w-full min-h-[44px] px-4 py-2.5 bg-white hover:bg-red-50 border border-[#E6E8E5] hover:border-red-200 text-[#4B5B56] hover:text-red-700 font-medium rounded-md flex items-center justify-center gap-2 transition-colors text-sm cursor-pointer"
                >
                    <LogOut className="w-4 h-4" />
                    {isLoggingOut ? 'Saindo...' : 'Sair da Conta'}
                </button>
            </div>
        </div>
    )
}
