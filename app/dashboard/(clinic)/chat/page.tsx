'use client'

import { ChatLayout } from '@/components/chat/ChatLayout'
import { Button } from '@/components/ui/button'
import { usePlan } from '@/lib/hooks/use-plan'
import { useRouter } from 'next/navigation'
import { Lock } from 'lucide-react'

export default function ChatPage() {
    const { planType, isLoading, canAccess } = usePlan()
    const router = useRouter()

    // Check if plan supports chat (AVANCADO+)
    const hasAccess = !isLoading && planType && canAccess('chat_interno')

    if (isLoading) {
        return (
            <div className="space-y-4 max-w-[1600px] mx-auto px-1 sm:px-4 py-2">
                <div className="animate-pulse space-y-4">
                    <div className="space-y-2 pb-4 border-b border-border">
                        <div className="h-6 w-36 bg-muted rounded" />
                        <div className="h-3.5 w-72 bg-muted/70 rounded" />
                    </div>
                    <div className="h-[calc(100vh-12rem)] min-h-[480px] bg-card border border-border rounded-xl" />
                </div>
            </div>
        )
    }

    if (!hasAccess) {
        return (
            <div className="max-w-[1600px] mx-auto px-1 sm:px-4 py-12 flex items-center justify-center min-h-[60vh]">
                <div className="text-center max-w-md rounded-xl border border-border bg-card p-8">
                    <div className="w-11 h-11 rounded-lg bg-muted border border-border flex items-center justify-center mx-auto mb-4">
                        <Lock className="w-5 h-5 text-muted-foreground" />
                    </div>
                    <h2 className="text-base font-semibold text-foreground mb-1.5">
                        Chat Interno
                    </h2>
                    <p className="text-xs text-muted-foreground leading-relaxed mb-5">
                        O chat interno está disponível a partir do plano Avançado. Atualize seu plano para liberar a comunicação em tempo real com sua equipe.
                    </p>
                    <Button
                        type="button"
                        onClick={() => router.push('/dashboard/configuracoes/assinatura')}
                        className="h-9 min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium rounded-md bg-primary hover:bg-primary/90 text-primary-foreground"
                    >
                        Ver Planos
                    </Button>
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-4 max-w-[1600px] mx-auto px-1 sm:px-4 py-2">
            <div className="flex flex-col gap-1 pb-3 border-b border-border">
                <h1 className="text-xl font-semibold text-foreground tracking-tight">Chat Interno</h1>
                <p className="text-xs text-muted-foreground">
                    Comunicação segura em tempo real entre recepção, gestão e equipe clínica
                </p>
            </div>
            <ChatLayout />
        </div>
    )
}
