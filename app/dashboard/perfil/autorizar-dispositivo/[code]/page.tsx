'use client'

import { useState, useEffect, use } from 'react'
import Link from 'next/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
    ShieldCheck,
    MonitorSmartphone,
    Smartphone,
    Laptop,
    Tablet,
    CheckCircle2,
    AlertTriangle,
    Loader2,
    ArrowRight,
    Clock,
    User,
    Building2,
} from 'lucide-react'
import { toast } from 'sonner'

interface InviteDetails {
    device_id: string
    device_label: string
    device_platform: string
    status: string
    expired: boolean
    expires_at: string | null
    clinic_name: string
    assigned_user_name: string
    is_owner: boolean
    current_user_name: string
    current_browser: string
}

export default function AuthorizeStaffDevicePage({
    params,
}: {
    params: Promise<{ code: string }>
}) {
    const { code } = use(params)
    const [loading, setLoading] = useState(true)
    const [invite, setInvite] = useState<InviteDetails | null>(null)
    const [errorMsg, setErrorMsg] = useState<string | null>(null)
    const [activating, setActivating] = useState(false)
    const [activatedInfo, setActivatedInfo] = useState<{
        device_label: string
        user_agent_label: string
    } | null>(null)

    useEffect(() => {
        let active = true
        async function loadInvite() {
            try {
                setLoading(true)
                const res = await fetch(`/api/clinic-devices/activate?code=${encodeURIComponent(code)}`, {
                    cache: 'no-store',
                })
                const data = await res.json().catch(() => ({}))
                if (!active) return
                if (!res.ok) {
                    setErrorMsg(data.error || 'Link de autorização inválido ou expirado.')
                } else {
                    setInvite(data)
                }
            } catch {
                if (active) setErrorMsg('Falha de conexão ao consultar o convite de autorização.')
            } finally {
                if (active) setLoading(false)
            }
        }
        loadInvite()
        return () => {
            active = false
        }
    }, [code])

    const handleActivate = async () => {
        try {
            setActivating(true)
            const res = await fetch('/api/clinic-devices/activate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok || !data.success) {
                toast.error(data.error || 'Não foi possível autorizar este aparelho.')
                setErrorMsg(data.error || 'Não foi possível autorizar este aparelho.')
                return
            }

            setActivatedInfo({
                device_label: data.device_label,
                user_agent_label: data.user_agent_label,
            })
            toast.success('Aparelho autorizado com sucesso.')
        } catch {
            toast.error('Erro de conexão ao autorizar aparelho.')
        } finally {
            setActivating(false)
        }
    }

    const PlatformIcon =
        invite?.device_platform === 'mobile'
            ? Smartphone
            : invite?.device_platform === 'tablet'
                ? Tablet
                : Laptop

    return (
        <div className="max-w-lg mx-auto py-8 sm:py-12 px-4">
            <Card className="border-border shadow-md overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-6 py-4 bg-muted/40 border-b border-border">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[#E6F2EE] border border-[#C4E1D7] text-[#155E4B] flex items-center justify-center shrink-0">
                            <ShieldCheck className="w-4 h-4" />
                        </div>
                        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                            Autorização de Aparelho
                        </span>
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                        Uso único
                    </Badge>
                </div>

                <CardContent className="p-6 space-y-5">
                    {loading ? (
                        <div className="py-10 text-center space-y-3">
                            <Loader2 className="w-7 h-7 animate-spin text-[#155E4B] mx-auto" />
                            <p className="text-sm text-muted-foreground">Verificando convite de autorização...</p>
                        </div>
                    ) : activatedInfo ? (
                        <div className="space-y-5 text-center py-2">
                            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                                <CheckCircle2 className="w-6 h-6" />
                            </div>
                            <div className="space-y-1.5">
                                <h1 className="text-lg font-semibold text-foreground">
                                    Aparelho autorizado com sucesso
                                </h1>
                                <p className="text-sm text-muted-foreground">
                                    Este navegador agora está vinculado de forma segura à sua conta na clínica.
                                </p>
                            </div>
                            <div className="rounded-xl border border-border bg-muted/30 divide-y divide-border text-xs text-left">
                                <div className="flex items-center justify-between px-4 py-2.5">
                                    <span className="text-muted-foreground">Identificação</span>
                                    <span className="font-medium text-foreground">{activatedInfo.device_label}</span>
                                </div>
                                <div className="flex items-center justify-between px-4 py-2.5">
                                    <span className="text-muted-foreground">Navegador</span>
                                    <span className="font-medium text-foreground">{activatedInfo.user_agent_label}</span>
                                </div>
                            </div>
                            <Button asChild className="w-full min-h-[44px] bg-[#155E4B] hover:bg-[#114A3B] text-white">
                                <Link href="/dashboard">
                                    Ir para o Painel
                                    <ArrowRight className="w-4 h-4 ml-2" />
                                </Link>
                            </Button>
                        </div>
                    ) : errorMsg || !invite ? (
                        <div className="space-y-4 text-center py-3">
                            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                                <AlertTriangle className="w-6 h-6" />
                            </div>
                            <div className="space-y-1">
                                <h1 className="text-base font-semibold text-foreground">
                                    Não foi possível validar este convite
                                </h1>
                                <p className="text-sm text-muted-foreground">
                                    {errorMsg || 'Link de autorização inválido ou expirado.'}
                                </p>
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Peça ao administrador da clínica para gerar um novo link em Configurações → Dispositivos Pareados.
                            </p>
                            <Button asChild variant="outline" className="w-full min-h-[44px]">
                                <Link href="/dashboard">Voltar ao Painel</Link>
                            </Button>
                        </div>
                    ) : (
                        <>
                            <CardHeader className="p-0 space-y-1">
                                <CardTitle className="text-lg font-semibold text-foreground">
                                    Vincular este aparelho à sua conta
                                </CardTitle>
                                <CardDescription className="text-xs sm:text-sm">
                                    Ao confirmar, este navegador ficará autorizado pela clínica para realizar check-in facial e atendimentos.
                                </CardDescription>
                            </CardHeader>

                            <div className="rounded-xl border border-border bg-muted/30 divide-y divide-border text-xs">
                                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                                    <span className="flex items-center gap-2 text-muted-foreground">
                                        <Building2 className="w-3.5 h-3.5" />
                                        Clínica
                                    </span>
                                    <span className="font-medium text-foreground">{invite.clinic_name}</span>
                                </div>
                                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                                    <span className="flex items-center gap-2 text-muted-foreground">
                                        <User className="w-3.5 h-3.5" />
                                        Profissional autorizado
                                    </span>
                                    <span className="font-medium text-foreground">{invite.assigned_user_name}</span>
                                </div>
                                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                                    <span className="flex items-center gap-2 text-muted-foreground">
                                        <PlatformIcon className="w-3.5 h-3.5" />
                                        Aparelho
                                    </span>
                                    <span className="font-medium text-foreground">{invite.device_label}</span>
                                </div>
                                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                                    <span className="flex items-center gap-2 text-muted-foreground">
                                        <MonitorSmartphone className="w-3.5 h-3.5" />
                                        Navegador atual
                                    </span>
                                    <span className="font-medium text-foreground">{invite.current_browser}</span>
                                </div>
                            </div>

                            {invite.expired || invite.status !== 'pending_activation' ? (
                                <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-start gap-2.5">
                                    <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                                    <span>
                                        Este convite expirou ou já foi utilizado. Solicite um novo link ao administrador da clínica.
                                    </span>
                                </div>
                            ) : !invite.is_owner ? (
                                <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-start gap-2.5">
                                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                                    <span>
                                        Você está conectado como <strong>{invite.current_user_name}</strong>, mas este convite pertence a <strong>{invite.assigned_user_name}</strong>. Saia e entre com a conta correta neste aparelho para autorizá-lo.
                                    </span>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <p className="text-xs text-muted-foreground">
                                        Dica: evite limpar os cookies deste navegador ou usar aba anônima para manter a autorização ativa.
                                    </p>
                                    <Button
                                        type="button"
                                        onClick={handleActivate}
                                        disabled={activating}
                                        className="w-full min-h-[44px] bg-[#155E4B] hover:bg-[#114A3B] text-white font-medium"
                                    >
                                        {activating ? (
                                            <>
                                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                                Autorizando aparelho...
                                            </>
                                        ) : (
                                            <>
                                                <ShieldCheck className="w-4 h-4 mr-2" />
                                                Autorizar este aparelho
                                            </>
                                        )}
                                    </Button>
                                </div>
                            )}
                        </>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
