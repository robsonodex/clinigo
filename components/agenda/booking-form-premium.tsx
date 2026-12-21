'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { useToast } from '@/components/ui/use-toast'
import {
    Clock,
    Lock,
    AlertTriangle,
    CheckCircle2,
    Loader2,
    TrendingUp,
    RefreshCw
} from 'lucide-react'

interface SlotLockIndicatorProps {
    lockId: string | null
    expiresInSeconds: number
    onExpire: () => void
    onConfirm: () => void
    isConfirming: boolean
}

export function SlotLockIndicator({
    lockId,
    expiresInSeconds: initialSeconds,
    onExpire,
    onConfirm,
    isConfirming
}: SlotLockIndicatorProps) {
    const [secondsLeft, setSecondsLeft] = useState(initialSeconds)
    const { toast } = useToast()

    useEffect(() => {
        if (!lockId) return

        const timer = setInterval(() => {
            setSecondsLeft((prev) => {
                if (prev <= 1) {
                    clearInterval(timer)
                    onExpire()
                    toast({
                        variant: 'destructive',
                        title: 'Tempo expirado',
                        description: 'O horário foi liberado. Selecione novamente se ainda estiver disponível.'
                    })
                    return 0
                }
                return prev - 1
            })
        }, 1000)

        return () => clearInterval(timer)
    }, [lockId, onExpire, toast])

    if (!lockId) return null

    const percentageLeft = (secondsLeft / initialSeconds) * 100
    const isUrgent = secondsLeft <= 10

    return (
        <Card className={`border ${isUrgent ? 'border-amber-500 dark:border-amber-600' : 'border-emerald-600 dark:border-emerald-700'}`}>
            <CardContent className="pt-6">
                <div className="space-y-4">
                    {/* Status Header */}
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <Lock className={`w-5 h-5 ${isUrgent ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`} />
                            <h4 className="font-semibold text-sm">
                                {isUrgent ? 'Últimos segundos de reserva' : 'Horário reservado'}
                            </h4>
                        </div>
                        <Badge variant={isUrgent ? 'destructive' : 'success'} className="tabular-nums">
                            <Clock className="w-3 h-3 mr-1" />
                            {secondsLeft}s
                        </Badge>
                    </div>

                    {/* Progress Bar */}
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div
                            className={`h-full transition-all duration-1000 ${isUrgent ? 'bg-amber-600' : 'bg-emerald-600'
                                }`}
                            style={{ width: `${percentageLeft}%` }}
                        />
                    </div>

                    {/* Action */}
                    <Button
                        onClick={onConfirm}
                        disabled={isConfirming}
                        className="w-full min-h-[44px] rounded-md"
                        size="lg"
                    >
                        {isConfirming ? (
                            <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                Confirmando...
                            </>
                        ) : (
                            <>
                                <CheckCircle2 className="w-4 h-4 mr-2" />
                                Confirmar agendamento
                            </>
                        )}
                    </Button>

                    <p className="text-xs text-muted-foreground text-center tabular-nums">
                        Este horário permanece reservado por {secondsLeft} segundos.
                    </p>
                </div>
            </CardContent>
        </Card>
    )
}

interface PlanLimitWarningProps {
    currentUsage: number
    limit: number
    planType: string
    onUpgrade: () => void
}

export function PlanLimitWarning({
    currentUsage,
    limit,
    planType,
    onUpgrade
}: PlanLimitWarningProps) {
    const percentageUsed = (currentUsage / limit) * 100
    const isNearLimit = percentageUsed >= 80
    const isAtLimit = percentageUsed >= 100

    if (percentageUsed < 80) return null

    return (
        <Alert variant={isAtLimit ? 'destructive' : 'default'} className="mb-4">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>
                {isAtLimit ? 'Limite do plano atingido' : 'Próximo do limite mensal'}
            </AlertTitle>
            <AlertDescription>
                <p className="mb-3 tabular-nums">
                    {isAtLimit
                        ? `Você atingiu o limite de ${limit} agendamentos por mês do plano ${planType}.`
                        : `Você utilizou ${currentUsage} de ${limit} agendamentos neste mês (${percentageUsed.toFixed(0)}%).`}
                </p>

                {/* Usage Bar */}
                <div className="h-2 bg-muted rounded-full overflow-hidden mb-3">
                    <div
                        className={`h-full ${isAtLimit ? 'bg-destructive' : 'bg-amber-600'}`}
                        style={{ width: `${Math.min(percentageUsed, 100)}%` }}
                    />
                </div>

                <Button
                    onClick={onUpgrade}
                    variant={isAtLimit ? 'destructive' : 'outline'}
                    size="sm"
                    className="w-full min-h-[44px] sm:min-h-[36px] rounded-md"
                >
                    <TrendingUp className="w-4 h-4 mr-2" />
                    {isAtLimit ? 'Atualizar plano' : 'Ver planos disponíveis'}
                </Button>
            </AlertDescription>
        </Alert>
    )
}

interface BookingFormState {
    status: 'idle' | 'checking' | 'locked' | 'confirming' | 'success' | 'error'
    lockId: string | null
    expiresIn: number
    errorMessage: string | null
    planUsage: {
        current: number
        limit: number
        planType: string
    } | null
}

interface BookingFormProps {
    doctorId: string
    selectedDateTime: string
    patientId?: string
    duration?: number
    onSuccess: (appointmentId: string) => void
    onCancel: () => void
}

export function BookingForm({
    doctorId,
    selectedDateTime,
    patientId,
    duration = 30,
    onSuccess,
    onCancel
}: BookingFormProps) {
    const { toast } = useToast()
    const [state, setState] = useState<BookingFormState>({
        status: 'idle',
        lockId: null,
        expiresIn: 30,
        errorMessage: null,
        planUsage: null
    })

    const hasInitialCheckedRef = useRef(false)

    const handleCheckAvailability = useCallback(async () => {
        setState(prev => ({ ...prev, status: 'checking' }))

        try {
            const response = await fetch('/api/appointments/check-availability', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    doctor_id: doctorId,
                    slot_datetime: selectedDateTime,
                    patient_id: patientId,
                    duration
                })
            })

            const data = await response.json()

            if (response.status === 402) {
                setState({
                    status: 'error',
                    lockId: null,
                    expiresIn: 0,
                    errorMessage: data.error,
                    planUsage: {
                        current: data.details.current_appointments,
                        limit: data.details.plan_limit,
                        planType: data.details.plan_type
                    }
                })
                return
            }

            if (!response.ok || !data.available) {
                setState({
                    status: 'error',
                    lockId: null,
                    expiresIn: 0,
                    errorMessage: data.message || data.error,
                    planUsage: null
                })

                toast({
                    variant: 'destructive',
                    title: 'Horário indisponível',
                    description: data.message
                })
                return
            }

            setState({
                status: 'locked',
                lockId: data.lock_id,
                expiresIn: data.expires_in_seconds,
                errorMessage: null,
                planUsage: data.plan_usage
            })

            toast({
                title: 'Horário reservado',
                description: `Você tem ${data.expires_in_seconds} segundos para confirmar.`
            })

        } catch {
            setState({
                status: 'error',
                lockId: null,
                expiresIn: 0,
                errorMessage: 'Erro ao verificar disponibilidade',
                planUsage: null
            })

            toast({
                variant: 'destructive',
                title: 'Erro',
                description: 'Não foi possível verificar a disponibilidade. Tente novamente.'
            })
        }
    }, [doctorId, selectedDateTime, patientId, duration, toast])

    useEffect(() => {
        if (hasInitialCheckedRef.current) return
        hasInitialCheckedRef.current = true
        handleCheckAvailability()
    }, [handleCheckAvailability])

    const handleConfirm = async () => {
        if (!state.lockId || state.status === 'confirming') return

        setState(prev => ({ ...prev, status: 'confirming' }))

        try {
            const [rawDate, rawTimePart] = selectedDateTime.split('T')
            const appointmentDate = rawDate || ''
            let appointmentTime = ''
            if (rawTimePart && /^\d{2}:\d{2}/.test(rawTimePart)) {
                appointmentTime = rawTimePart.slice(0, 5)
            } else {
                const parsedDate = new Date(selectedDateTime)
                if (!Number.isNaN(parsedDate.getTime())) {
                    appointmentTime = `${String(parsedDate.getHours()).padStart(2, '0')}:${String(parsedDate.getMinutes()).padStart(2, '0')}`
                }
            }

            const response = await fetch('/api/appointments/manual', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    patient_id: patientId,
                    doctor_id: doctorId,
                    appointment_date: appointmentDate,
                    appointment_time: appointmentTime,
                    duration_minutes: duration,
                    lock_id: state.lockId,
                    type: 'presencial',
                })
            })

            if (!response.ok) {
                const errorBody = await response.json().catch(() => ({}))
                throw new Error(errorBody.message || errorBody.error || 'Falha ao criar agendamento')
            }

            const data = await response.json()

            setState(prev => ({ ...prev, status: 'success' }))

            toast({
                title: 'Agendamento confirmado',
                description: 'O registro foi concluído com sucesso.'
            })

            setTimeout(() => {
                onSuccess(data.appointment.id)
            }, 1500)

        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Erro ao confirmar agendamento'
            setState(prev => ({ ...prev, status: 'error', errorMessage }))

            toast({
                variant: 'destructive',
                title: 'Não foi possível confirmar',
                description: errorMessage
            })
        }
    }

    const handleExpire = () => {
        setState({
            status: 'idle',
            lockId: null,
            expiresIn: 30,
            errorMessage: null,
            planUsage: state.planUsage
        })
    }

    const handleUpgrade = () => {
        window.location.href = '/dashboard/configuracoes/assinatura'
    }

    if (state.status === 'checking') {
        return (
            <Card>
                <CardContent className="pt-6">
                    <div className="flex flex-col items-center justify-center py-8">
                        <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
                        <p className="text-sm text-muted-foreground">Verificando disponibilidade...</p>
                    </div>
                </CardContent>
            </Card>
        )
    }

    if (state.status === 'error' && state.planUsage && state.planUsage.current >= state.planUsage.limit) {
        return (
            <div className="space-y-4">
                <PlanLimitWarning
                    currentUsage={state.planUsage.current}
                    limit={state.planUsage.limit}
                    planType={state.planUsage.planType}
                    onUpgrade={handleUpgrade}
                />
                <Button onClick={onCancel} variant="outline" className="w-full min-h-[44px] rounded-md">
                    Voltar
                </Button>
            </div>
        )
    }

    if (state.status === 'error') {
        return (
            <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Horário indisponível</AlertTitle>
                <AlertDescription>
                    <p className="mb-3">{state.errorMessage}</p>
                    <div className="flex flex-wrap gap-2">
                        <Button onClick={handleCheckAvailability} variant="outline" size="sm" className="min-h-[44px] sm:min-h-[36px] rounded-md">
                            <RefreshCw className="w-4 h-4 mr-2" />
                            Tentar novamente
                        </Button>
                        <Button onClick={onCancel} variant="ghost" size="sm" className="min-h-[44px] sm:min-h-[36px] rounded-md">
                            Cancelar
                        </Button>
                    </div>
                </AlertDescription>
            </Alert>
        )
    }

    if (state.status === 'locked' || state.status === 'confirming') {
        return (
            <div className="space-y-4">
                {state.planUsage && (
                    <PlanLimitWarning
                        currentUsage={state.planUsage.current}
                        limit={state.planUsage.limit}
                        planType={state.planUsage.planType}
                        onUpgrade={handleUpgrade}
                    />
                )}

                <SlotLockIndicator
                    lockId={state.lockId}
                    expiresInSeconds={state.expiresIn}
                    onExpire={handleExpire}
                    onConfirm={handleConfirm}
                    isConfirming={state.status === 'confirming'}
                />

                <Button onClick={onCancel} variant="ghost" className="w-full min-h-[44px] rounded-md" disabled={state.status === 'confirming'}>
                    Cancelar
                </Button>
            </div>
        )
    }

    if (state.status === 'success') {
        return (
            <Card className="border border-emerald-600 dark:border-emerald-700">
                <CardContent className="pt-6">
                    <div className="flex flex-col items-center justify-center py-8">
                        <CheckCircle2 className="w-12 h-12 text-emerald-700 dark:text-emerald-400 mb-4" />
                        <h3 className="text-lg font-semibold mb-2">Agendamento confirmado</h3>
                        <p className="text-sm text-muted-foreground">Redirecionando...</p>
                    </div>
                </CardContent>
            </Card>
        )
    }

    return null
}
