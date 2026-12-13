'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Loader2, ShieldCheck, Laptop, Smartphone, Tablet, AlertCircle } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface StaffDeviceStatusResponse {
    policy: {
        require_authorized_device_for_checkin: boolean
        require_authorized_device_for_start: boolean
    }
    checkin_allowed: boolean
    checkin_reason: string
    current_device_label: string | null
    my_devices: Array<{
        id: string
        device_label: string
        status: string
        device_platform: string
        user_agent_label: string | null
        activated_at: string | null
        last_seen_at: string | null
    }>
}

export default function DevicesTab() {
    const [loading, setLoading] = useState(true)
    const [status, setStatus] = useState<StaffDeviceStatusResponse | null>(null)

    useEffect(() => {
        let active = true
        async function load() {
            try {
                const res = await fetch('/api/clinic-devices/status', { cache: 'no-store' })
                if (res.ok && active) {
                    setStatus(await res.json())
                }
            } finally {
                if (active) setLoading(false)
            }
        }
        load()
        return () => {
            active = false
        }
    }, [])

    if (loading) {
        return (
            <Card>
                <CardContent className="py-10 flex justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                </CardContent>
            </Card>
        )
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-base">Meus Aparelhos Autorizados</CardTitle>
                <CardDescription>
                    Equipamentos vinculados à sua conta pela administração da clínica
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                {status?.current_device_label ? (
                    <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50/70 flex items-center gap-3 text-xs text-emerald-900">
                        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>
                            Este navegador está autorizado como <strong>{status.current_device_label}</strong>.
                        </span>
                    </div>
                ) : status?.policy?.require_authorized_device_for_checkin ? (
                    <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50/70 flex items-center gap-3 text-xs text-amber-900">
                        <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>
                            Sua clínica exige aparelho autorizado. Solicite um link de ativação ao administrador para vincular este navegador.
                        </span>
                    </div>
                ) : null}

                {!status?.my_devices?.length ? (
                    <p className="text-sm text-muted-foreground">
                        Nenhum aparelho vinculado individualmente à sua conta no momento.
                    </p>
                ) : (
                    <div className="divide-y divide-border border border-border rounded-lg">
                        {status.my_devices.map((dev) => {
                            const Icon =
                                dev.device_platform === 'mobile'
                                    ? Smartphone
                                    : dev.device_platform === 'tablet'
                                        ? Tablet
                                        : Laptop
                            return (
                                <div key={dev.id} className="flex items-center justify-between gap-3 p-3.5">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-8 h-8 rounded-md bg-muted flex items-center justify-center shrink-0">
                                            <Icon className="w-4 h-4 text-muted-foreground" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-sm font-medium text-foreground truncate">{dev.device_label}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {dev.user_agent_label || 'Aguardando primeira ativação'}
                                                {dev.last_seen_at
                                                    ? ` • Usado ${formatDistanceToNow(new Date(dev.last_seen_at), { addSuffix: true, locale: ptBR })}`
                                                    : ''}
                                            </p>
                                        </div>
                                    </div>
                                    <Badge
                                        variant="outline"
                                        className={
                                            dev.status === 'active'
                                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 text-xs'
                                                : dev.status === 'pending_activation'
                                                    ? 'border-amber-200 bg-amber-50 text-amber-800 text-xs'
                                                    : 'border-red-200 bg-red-50 text-red-700 text-xs'
                                        }
                                    >
                                        {dev.status === 'active'
                                            ? 'Autorizado'
                                            : dev.status === 'pending_activation'
                                                ? 'Pendente'
                                                : 'Revogado'}
                                    </Badge>
                                </div>
                            )
                        })}
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
