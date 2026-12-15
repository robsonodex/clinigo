'use client'

import { useState, useEffect, useRef } from 'react'
import { Check, Plus, Search, User, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export interface SelectedPatientSummary {
    id: string
    full_name: string
    cpf: string | null
    birth_date: string | null
    phone: string | null
    email: string | null
}

interface PatientSelectorProps {
    value: string | null
    onChange: (patientId: string | null) => void
    onSelectPatient?: (patient: SelectedPatientSummary | null) => void
    onNewPatient?: () => void
}

function getInitials(name: string): string {
    return (
        name
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0]?.toUpperCase() || '')
            .join('') || 'PA'
    )
}

function calculateAge(birthDate: string | null): number | null {
    if (!birthDate) return null
    const today = new Date()
    const birth = new Date(birthDate)
    if (Number.isNaN(birth.getTime())) return null
    let age = today.getFullYear() - birth.getFullYear()
    const monthDiff = today.getMonth() - birth.getMonth()
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
        age--
    }
    return age >= 0 ? age : null
}

function formatCPF(cpf: string | null): string {
    if (!cpf) return ''
    const digits = cpf.replace(/\D/g, '')
    if (digits.length === 11) {
        return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
    }
    return cpf
}

export default function PatientSelector({
    value,
    onChange,
    onSelectPatient,
    onNewPatient,
}: PatientSelectorProps) {
    const [search, setSearch] = useState('')
    const [patients, setPatients] = useState<SelectedPatientSummary[]>([])
    const [loading, setLoading] = useState(true)
    const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
    const [selectedPatient, setSelectedPatient] = useState<SelectedPatientSummary | null>(null)
    const [isChanging, setIsChanging] = useState(!value)
    const abortRef = useRef<AbortController | null>(null)

    useEffect(() => {
        if (!value) {
            setSelectedPatient(null)
            setIsChanging(true)
            return
        }
        const match = patients.find((p) => p.id === value)
        if (match) {
            setSelectedPatient(match)
            setIsChanging(false)
        }
    }, [value, patients])

    useEffect(() => {
        if (!isChanging && selectedPatient) return

        const timer = setTimeout(async () => {
            if (abortRef.current) {
                abortRef.current.abort()
            }
            const controller = new AbortController()
            abortRef.current = controller

            setLoading(true)
            try {
                const params = new URLSearchParams()
                const trimmed = search.trim()
                if (trimmed) params.append('search', trimmed)
                params.append('limit', '30')

                const res = await fetch(`/api/patients?${params.toString()}`, {
                    signal: controller.signal,
                })
                if (res.ok) {
                    const data = await res.json()
                    const list: SelectedPatientSummary[] = Array.isArray(data?.patients)
                        ? data.patients
                        : Array.isArray(data?.data)
                          ? data.data
                          : []
                    setPatients(list)
                }
            } catch (error: any) {
                if (error?.name !== 'AbortError') {
                    console.error('Error loading patients:', error)
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false)
                    setHasLoadedOnce(true)
                }
            }
        }, hasLoadedOnce ? 250 : 0)

        return () => clearTimeout(timer)
    }, [search, isChanging])

    const handleSelect = (patient: SelectedPatientSummary) => {
        setSelectedPatient(patient)
        setIsChanging(false)
        onChange(patient.id)
        onSelectPatient?.(patient)
    }

    const handleClearSelection = () => {
        setSelectedPatient(null)
        setIsChanging(true)
        onChange(null)
        onSelectPatient?.(null)
    }

    if (selectedPatient && !isChanging) {
        const age = calculateAge(selectedPatient.birth_date)
        return (
            <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/40 px-3 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-md bg-background border border-border text-foreground/80 flex items-center justify-center text-xs font-medium shrink-0">
                        {getInitials(selectedPatient.full_name)}
                    </div>
                    <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">
                            {selectedPatient.full_name}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
                            {selectedPatient.cpf && <span>CPF {formatCPF(selectedPatient.cpf)}</span>}
                            {selectedPatient.phone && <span>{selectedPatient.phone}</span>}
                            {age !== null && <span>{age} anos</span>}
                        </div>
                    </div>
                </div>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleClearSelection}
                    className="h-8 px-2.5 text-xs font-medium rounded-md shrink-0"
                >
                    Trocar
                </Button>
            </div>
        )
    }

    return (
        <div className="space-y-2">
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar paciente por nome ou CPF..."
                    className="h-9 min-h-[44px] sm:min-h-[36px] pl-9 pr-8 text-sm rounded-md"
                />
                {search && (
                    <button
                        type="button"
                        onClick={() => setSearch('')}
                        aria-label="Limpar busca"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                )}
            </div>

            <div className="rounded-md border border-border bg-card overflow-hidden">
                {loading ? (
                    <div className="divide-y divide-border/60 p-1">
                        {[1, 2, 3].map((row) => (
                            <div key={row} className="flex items-center gap-2.5 px-2.5 py-2.5">
                                <div className="w-8 h-8 rounded-md bg-muted animate-pulse shrink-0" />
                                <div className="flex-1 space-y-1.5">
                                    <div className="h-3.5 w-36 rounded bg-muted animate-pulse" />
                                    <div className="h-3 w-24 rounded bg-muted/70 animate-pulse" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : patients.length === 0 ? (
                    <div className="py-7 px-4 text-center">
                        <User className="mx-auto h-6 w-6 text-muted-foreground/70 mb-2" />
                        <p className="text-sm font-medium text-foreground">
                            Nenhum paciente encontrado
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            {search.trim()
                                ? 'Tente buscar por outro nome ou CPF.'
                                : 'Nenhum paciente cadastrado nesta clínica.'}
                        </p>
                        {onNewPatient && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="mt-3 h-8 px-3 text-xs rounded-md"
                                onClick={onNewPatient}
                            >
                                <Plus className="mr-1.5 h-3.5 w-3.5" />
                                Cadastrar Novo Paciente
                            </Button>
                        )}
                    </div>
                ) : (
                    <div className="max-h-56 overflow-y-auto divide-y divide-border/60">
                        {patients.map((patient) => {
                            const isSelected = value === patient.id
                            const age = calculateAge(patient.birth_date)
                            return (
                                <button
                                    key={patient.id}
                                    type="button"
                                    onClick={() => handleSelect(patient)}
                                    className={cn(
                                        'w-full flex items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-muted/50 focus:outline-none focus:bg-muted/60',
                                        isSelected && 'bg-accent/60'
                                    )}
                                >
                                    <div className="w-8 h-8 rounded-md bg-muted border border-border text-foreground/80 flex items-center justify-center text-xs font-medium shrink-0">
                                        {getInitials(patient.full_name)}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-foreground truncate">
                                            {patient.full_name}
                                        </p>
                                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground tabular-nums">
                                            {patient.cpf && <span>CPF {formatCPF(patient.cpf)}</span>}
                                            {age !== null && <span>{age} anos</span>}
                                        </div>
                                    </div>
                                    <Check
                                        className={cn(
                                            'h-4 w-4 text-primary shrink-0',
                                            isSelected ? 'opacity-100' : 'opacity-0'
                                        )}
                                    />
                                </button>
                            )
                        })}
                    </div>
                )}

                {onNewPatient && !loading && patients.length > 0 && (
                    <div className="border-t border-border bg-muted/20 p-1.5">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="w-full justify-start h-8 text-xs font-medium text-foreground hover:bg-muted"
                            onClick={onNewPatient}
                        >
                            <Plus className="mr-1.5 h-3.5 w-3.5" />
                            Cadastrar Novo Paciente
                        </Button>
                    </div>
                )}
            </div>
        </div>
    )
}
