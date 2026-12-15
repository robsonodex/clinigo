'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import PatientSelector from '@/components/prontuarios/patient-selector'
import { useRole } from '@/lib/hooks/use-auth'
import {
    ClipboardList,
    Brain,
    Activity,
    Mic,
    Shapes,
    HeartHandshake,
    Hand,
    GraduationCap,
    BookOpen,
    ChevronDown,
} from 'lucide-react'

interface SessionPlansDropdownProps {
    patientId?: string
    clinicId?: string
    variant?: 'default' | 'outline' | 'secondary' | 'ghost'
    size?: 'default' | 'sm' | 'lg' | 'icon'
    className?: string
    align?: 'start' | 'end' | 'center'
}

const SESSION_PLAN_CLINICAL_ROLES = new Set(['CLINIC_ADMIN', 'DOCTOR', 'SUPER_ADMIN'])

interface ActiveSessionModules {
    hasAccess: boolean
    specialties: string[]
    evolutionManualEnabled: boolean
}

interface CachedSessionModulesEntry {
    data: ActiveSessionModules
    updatedAt: number
}

function readCachedModules(cacheKey: string): CachedSessionModulesEntry | undefined {
    if (typeof window === 'undefined') return undefined
    try {
        const raw = window.sessionStorage.getItem(`clinigo:session-plans:${cacheKey}`)
        if (!raw) return undefined
        const parsed = JSON.parse(raw)
        if (parsed?.data && Array.isArray(parsed.data.specialties) && typeof parsed.updatedAt === 'number') {
            return {
                data: {
                    hasAccess: Boolean(parsed.data.hasAccess),
                    specialties: parsed.data.specialties,
                    evolutionManualEnabled: parsed.data.evolutionManualEnabled !== false,
                },
                updatedAt: parsed.updatedAt,
            }
        }
        if (parsed && Array.isArray(parsed.specialties)) {
            return {
                data: {
                    hasAccess: Boolean(parsed.hasAccess),
                    specialties: parsed.specialties,
                    evolutionManualEnabled: parsed.evolutionManualEnabled !== false,
                },
                updatedAt: Date.now() - 4 * 60 * 1000,
            }
        }
    } catch {
        // Ignora erro de storage bloqueado
    }
    return undefined
}

function writeCachedModules(cacheKey: string, payload: ActiveSessionModules) {
    if (typeof window === 'undefined') return
    try {
        const entry: CachedSessionModulesEntry = { data: payload, updatedAt: Date.now() }
        window.sessionStorage.setItem(`clinigo:session-plans:${cacheKey}`, JSON.stringify(entry))
    } catch {
        // Ignora erro de cota/storage
    }
}

export function SessionPlansDropdown({
    patientId,
    clinicId,
    variant = 'outline',
    size = 'default',
    className = '',
    align = 'start',
}: SessionPlansDropdownProps) {
    const router = useRouter()
    const queryClient = useQueryClient()
    const { role, clinicId: authClinicId, isSuperAdmin, isImpersonating, isLoading: roleLoading } = useRole()
    const effectiveRole = isSuperAdmin && !isImpersonating ? 'SUPER_ADMIN' : (role || '').toUpperCase()
    const canAccessSessionPlans = !roleLoading && SESSION_PLAN_CLINICAL_ROLES.has(effectiveRole)
    const effectiveClinicKey = clinicId || authClinicId || 'default'

    const cachedInitial = useMemo(
        () => (canAccessSessionPlans ? readCachedModules(`${effectiveClinicKey}:${effectiveRole}`) : undefined),
        [canAccessSessionPlans, effectiveClinicKey, effectiveRole]
    )

    useEffect(() => {
        const handleModulesUpdated = () => {
            try {
                window.sessionStorage.removeItem(`clinigo:session-plans:${effectiveClinicKey}:${effectiveRole}`)
            } catch {
                // noop
            }
            queryClient.invalidateQueries({ queryKey: ['session-plans-active-modules'] })
        }
        window.addEventListener('clinic-modules-updated', handleModulesUpdated)
        return () => window.removeEventListener('clinic-modules-updated', handleModulesUpdated)
    }, [effectiveClinicKey, effectiveRole, queryClient])

    const { data: modulesData, isLoading: queryLoading } = useQuery<ActiveSessionModules>({
        queryKey: ['session-plans-active-modules', effectiveClinicKey, effectiveRole],
        enabled: canAccessSessionPlans,
        staleTime: 5 * 60 * 1000,
        gcTime: 15 * 60 * 1000,
        initialData: cachedInitial?.data,
        initialDataUpdatedAt: cachedInitial?.updatedAt,
        queryFn: async () => {
            const res = await fetch('/api/planos-sessao/modulos-ativos')
            if (!res.ok) {
                return { hasAccess: false, specialties: [], evolutionManualEnabled: false }
            }
            const data = await res.json()
            const specs = Array.isArray(data.specialties) ? data.specialties : []
            const manualOn = data.evolutionManualEnabled !== false
            const result: ActiveSessionModules = {
                hasAccess: Boolean(data.success && (specs.length > 0 || manualOn)),
                specialties: data.success ? specs : [],
                evolutionManualEnabled: manualOn,
            }
            writeCachedModules(`${effectiveClinicKey}:${effectiveRole}`, result)
            return result
        },
    })

    const specialties = modulesData?.specialties || []
    const evolutionManualEnabled = modulesData?.evolutionManualEnabled !== false
    const hasAccess = Boolean(modulesData?.hasAccess)
    const loading = canAccessSessionPlans && queryLoading && !modulesData

    // Estado do modal de seleção de paciente quando não há patientId
    const [selectedSpecialtyTarget, setSelectedSpecialtyTarget] = useState<string | null>(null)
    const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null)
    const [isPatientModalOpen, setIsPatientModalOpen] = useState(false)

    const handleSpecialtyClick = (e: React.MouseEvent, specialtyPath: string) => {
        if (!patientId) {
            e.preventDefault()
            setSelectedSpecialtyTarget(specialtyPath)
            setSelectedPatientId(null)
            setIsPatientModalOpen(true)
        }
    }

    const handleConfirmPatientSelection = () => {
        if (!selectedPatientId || !selectedSpecialtyTarget) return
        setIsPatientModalOpen(false)
        if (selectedSpecialtyTarget === 'psicomotricidade') {
            router.push(`/dashboard/pacientes/${selectedPatientId}/psicomotricidade`)
        } else {
            router.push(`/dashboard/pacientes/${selectedPatientId}/planos-sessao/${selectedSpecialtyTarget}`)
        }
    }

    // Se a clínica não tem acesso à Allowlist ou nenhuma especialidade está ativa, não renderiza absolutamente nada
    if (!canAccessSessionPlans || loading || !hasAccess || specialties.length === 0) {
        return null
    }

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        type="button"
                        variant={variant}
                        className={`h-9 min-h-[44px] sm:min-h-[36px] px-3 text-xs gap-1.5 font-medium border-border hover:bg-muted text-foreground rounded-md shadow-none transition-colors ${className}`}
                    >
                        <ClipboardList className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span>Planos de Sessão</span>
                        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                    align={align}
                    className="w-64 p-1.5 rounded-lg bg-popover border border-border shadow-lg z-50"
                >
                    <DropdownMenuLabel className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider px-2 py-1">
                        Especialidades Clínicas
                    </DropdownMenuLabel>

                    {/* 1. Psicomotricidade */}
                    {specialties.includes('psicomotricidade') && (
                        <DropdownMenuItem asChild className="cursor-pointer rounded-md p-2 hover:bg-muted">
                            <Link
                                href={patientId ? `/dashboard/pacientes/${patientId}/psicomotricidade` : '#'}
                                prefetch={false}
                                onClick={(e) => handleSpecialtyClick(e, 'psicomotricidade')}
                                className="flex items-start gap-2.5"
                            >
                                <Brain className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                                <div>
                                    <p className="font-medium text-xs text-foreground">Psicomotricidade</p>
                                    <p className="text-[11px] text-muted-foreground">
                                        Ficha Capa e 55 Objetivos Motores
                                    </p>
                                </div>
                            </Link>
                        </DropdownMenuItem>
                    )}

                    {/* 2. Fisioterapia */}
                    {specialties.includes('fisioterapia') && (
                        <DropdownMenuItem asChild className="cursor-pointer rounded-md p-2 hover:bg-muted">
                            <Link
                                href={patientId ? `/dashboard/pacientes/${patientId}/planos-sessao/fisioterapia` : '#'}
                                prefetch={false}
                                onClick={(e) => handleSpecialtyClick(e, 'fisioterapia')}
                                className="flex items-start gap-2.5"
                            >
                                <Activity className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                                <div>
                                    <p className="font-medium text-xs text-foreground">Fisioterapia</p>
                                    <p className="text-[11px] text-muted-foreground">
                                        14 Categorias Motoras (MOB, POS, EQU...)
                                    </p>
                                </div>
                            </Link>
                        </DropdownMenuItem>
                    )}

                    {/* 3. Fonoaudiologia */}
                    {specialties.includes('fonoaudiologia') && (
                        <DropdownMenuItem asChild className="cursor-pointer rounded-md p-2 hover:bg-muted">
                            <Link
                                href={patientId ? `/dashboard/pacientes/${patientId}/planos-sessao/fonoaudiologia` : '#'}
                                prefetch={false}
                                onClick={(e) => handleSpecialtyClick(e, 'fonoaudiologia')}
                                className="flex items-start gap-2.5"
                            >
                                <Mic className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                                <div>
                                    <p className="font-medium text-xs text-foreground">Fonoaudiologia</p>
                                    <p className="text-[11px] text-muted-foreground">
                                        Linguagem, Fala, MO e CAA
                                    </p>
                                </div>
                            </Link>
                        </DropdownMenuItem>
                    )}

                    {/* 4. Intervenção Precoce (ABA) */}
                    {specialties.includes('intervencao_precoce_aba') && (
                        <DropdownMenuItem asChild className="cursor-pointer rounded-md p-2 hover:bg-muted">
                            <Link
                                href={patientId ? `/dashboard/pacientes/${patientId}/planos-sessao/intervencao-precoce-aba` : '#'}
                                prefetch={false}
                                onClick={(e) => handleSpecialtyClick(e, 'intervencao-precoce-aba')}
                                className="flex items-start gap-2.5"
                            >
                                <Shapes className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                                <div>
                                    <p className="font-medium text-xs text-foreground">Intervenção Precoce (ABA)</p>
                                    <p className="text-[11px] text-muted-foreground">
                                        DTT, NET e Comunicação Funcional
                                    </p>
                                </div>
                            </Link>
                        </DropdownMenuItem>
                    )}

                    {/* 5. Psicologia */}
                    {specialties.includes('psicologia') && (
                        <DropdownMenuItem asChild className="cursor-pointer rounded-md p-2 hover:bg-muted">
                            <Link
                                href={patientId ? `/dashboard/pacientes/${patientId}/planos-sessao/psicologia` : '#'}
                                prefetch={false}
                                onClick={(e) => handleSpecialtyClick(e, 'psicologia')}
                                className="flex items-start gap-2.5"
                            >
                                <HeartHandshake className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                                <div>
                                    <p className="font-medium text-xs text-foreground">Psicologia</p>
                                    <p className="text-[11px] text-muted-foreground">
                                        Regulação, Emoções e Habilidades Sociais
                                    </p>
                                </div>
                            </Link>
                        </DropdownMenuItem>
                    )}

                    {/* 6. Psicopedagogia */}
                    {specialties.includes('psicopedagogia') && (
                        <DropdownMenuItem asChild className="cursor-pointer rounded-md p-2 hover:bg-muted">
                            <Link
                                href={patientId ? `/dashboard/pacientes/${patientId}/planos-sessao/psicopedagogia` : '#'}
                                prefetch={false}
                                onClick={(e) => handleSpecialtyClick(e, 'psicopedagogia')}
                                className="flex items-start gap-2.5"
                            >
                                <GraduationCap className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                                <div>
                                    <p className="font-medium text-xs text-foreground">Psicopedagogia</p>
                                    <p className="text-[11px] text-muted-foreground">
                                        Leitura, Escrita, Matemática e Funções Executivas
                                    </p>
                                </div>
                            </Link>
                        </DropdownMenuItem>
                    )}

                    {/* 7. Terapia Ocupacional */}
                    {specialties.includes('terapia_ocupacional') && (
                        <DropdownMenuItem asChild className="cursor-pointer rounded-md p-2 hover:bg-muted">
                            <Link
                                href={patientId ? `/dashboard/pacientes/${patientId}/planos-sessao/terapia-ocupacional` : '#'}
                                prefetch={false}
                                onClick={(e) => handleSpecialtyClick(e, 'terapia-ocupacional')}
                                className="flex items-start gap-2.5"
                            >
                                <Hand className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                                <div>
                                    <p className="font-medium text-xs text-foreground">Terapia Ocupacional</p>
                                    <p className="text-[11px] text-muted-foreground">
                                        Sensorial, AVDs e Coordenação Motora
                                    </p>
                                </div>
                            </Link>
                        </DropdownMenuItem>
                    )}

                    {evolutionManualEnabled && (
                        <>
                            <DropdownMenuSeparator className="my-1" />

                            {/* Manual de Evolução Terapêutica */}
                            <DropdownMenuItem asChild className="cursor-pointer rounded-md p-2 hover:bg-muted">
                                <Link href="/dashboard/manual-evolucao" prefetch={false} className="flex items-start gap-2.5">
                                    <BookOpen className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                                    <div>
                                        <p className="font-medium text-xs text-foreground">Manual de Evolução</p>
                                        <p className="text-[11px] text-muted-foreground">
                                            Diretrizes, 5 frases e Checklist Clínico
                                        </p>
                                    </div>
                                </Link>
                            </DropdownMenuItem>
                        </>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>

            {/* Modal de Seleção de Paciente quando acionado a partir de listagens gerais */}
            <Dialog open={isPatientModalOpen} onOpenChange={setIsPatientModalOpen}>
                <DialogContent className="max-w-lg w-[95vw] sm:w-full p-6">
                    <DialogHeader>
                        <DialogTitle className="text-base font-semibold text-foreground">
                            Selecionar Paciente para Plano de Sessão
                        </DialogTitle>
                        <DialogDescription className="text-xs text-muted-foreground">
                            Busque e selecione o paciente para abrir a Ficha Capa e os Planos de Sessão da especialidade.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="py-2">
                        <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                            Paciente
                        </label>
                        <PatientSelector
                            value={selectedPatientId}
                            onChange={(id) => setSelectedPatientId(id)}
                        />
                    </div>

                    <DialogFooter className="flex-col sm:flex-row gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            className="w-full sm:w-auto h-9 min-h-[44px] sm:min-h-[36px] rounded-md"
                            onClick={() => {
                                setIsPatientModalOpen(false)
                                setSelectedPatientId(null)
                                setSelectedSpecialtyTarget(null)
                            }}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            disabled={!selectedPatientId}
                            className="w-full sm:w-auto h-9 min-h-[44px] sm:min-h-[36px] rounded-md bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
                            onClick={handleConfirmPatientSelection}
                        >
                            Acessar Especialidade
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}

