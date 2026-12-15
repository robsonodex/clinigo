'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
    Activity,
    ArrowUpRight,
    BookOpen,
    Brain,
    ClipboardList,
    GraduationCap,
    Hand,
    HeartHandshake,
    Mic,
    Shapes,
} from 'lucide-react'

interface SpecialtyMeta {
    slug: string
    title: string
    description: string
    href: (patientId: string) => string
    icon: React.ComponentType<{ className?: string }>
}

const SPECIALTY_CATALOG: SpecialtyMeta[] = [
    {
        slug: 'psicomotricidade',
        title: 'Psicomotricidade',
        description: 'Ficha capa, acompanhamento sensorial e 55 objetivos motores estruturados.',
        href: (patientId) => `/dashboard/pacientes/${patientId}/psicomotricidade`,
        icon: Brain,
    },
    {
        slug: 'fisioterapia',
        title: 'Fisioterapia',
        description: '14 categorias motoras com registro de mobilidade, postura e equilíbrio.',
        href: (patientId) => `/dashboard/pacientes/${patientId}/planos-sessao/fisioterapia`,
        icon: Activity,
    },
    {
        slug: 'fonoaudiologia',
        title: 'Fonoaudiologia',
        description: 'Linguagem, fala, motricidade orofacial e comunicação aumentativa.',
        href: (patientId) => `/dashboard/pacientes/${patientId}/planos-sessao/fonoaudiologia`,
        icon: Mic,
    },
    {
        slug: 'intervencao_precoce_aba',
        title: 'Intervenção Precoce (ABA)',
        description: 'Programas comportamentais, coleta DTT/NET e níveis de ajuda.',
        href: (patientId) => `/dashboard/pacientes/${patientId}/planos-sessao/intervencao-precoce-aba`,
        icon: Shapes,
    },
    {
        slug: 'psicologia',
        title: 'Psicologia',
        description: 'Plano terapêutico, metas emocionais, regulação e evolução clínica.',
        href: (patientId) => `/dashboard/pacientes/${patientId}/planos-sessao/psicologia`,
        icon: HeartHandshake,
    },
    {
        slug: 'psicopedagogia',
        title: 'Psicopedagogia',
        description: 'Habilidades acadêmicas, leitura, escrita, atenção e funções executivas.',
        href: (patientId) => `/dashboard/pacientes/${patientId}/planos-sessao/psicopedagogia`,
        icon: GraduationCap,
    },
    {
        slug: 'terapia_ocupacional',
        title: 'Terapia Ocupacional',
        description: 'Integração sensorial, AVDs, coordenação motora fina e autonomia.',
        href: (patientId) => `/dashboard/pacientes/${patientId}/planos-sessao/terapia-ocupacional`,
        icon: Hand,
    },
]

export function PatientSessionPlansHub({ patientId }: { patientId: string }) {
    const [specialties, setSpecialties] = useState<string[]>([])
    const [evolutionManualEnabled, setEvolutionManualEnabled] = useState(false)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        let active = true
        async function load() {
            setLoading(true)
            try {
                const res = await fetch('/api/planos-sessao/modulos-ativos')
                if (!res.ok) {
                    if (active) {
                        setSpecialties([])
                        setEvolutionManualEnabled(false)
                    }
                    return
                }
                const data = await res.json()
                if (active) {
                    setSpecialties(Array.isArray(data.specialties) ? data.specialties : [])
                    setEvolutionManualEnabled(Boolean(data.success && data.evolutionManualEnabled !== false))
                }
            } catch {
                if (active) {
                    setSpecialties([])
                    setEvolutionManualEnabled(false)
                }
            } finally {
                if (active) setLoading(false)
            }
        }
        load()
        return () => {
            active = false
        }
    }, [patientId])

    const visibleItems = SPECIALTY_CATALOG.filter((item) => specialties.includes(item.slug))

    return (
        <Card className="border-border bg-card shadow-xs">
            <CardHeader className="pb-4 border-b border-border/70">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <CardTitle className="text-base font-semibold text-foreground flex items-center gap-2">
                            <ClipboardList className="w-4 h-4 text-[#155E4B]" />
                            Planos de Sessão por Especialidade
                        </CardTitle>
                        <CardDescription className="text-xs mt-1">
                            Acesse as fichas especializadas e protocolos ativos da clínica para este paciente.
                        </CardDescription>
                    </div>
                    {evolutionManualEnabled && (
                        <Button variant="outline" size="sm" asChild className="h-9 min-h-[44px] sm:min-h-[36px] text-xs font-medium gap-1.5 shrink-0 shadow-none">
                            <Link href="/dashboard/manual-evolucao" prefetch={false}>
                                <BookOpen className="w-3.5 h-3.5 text-primary" />
                                Manual de Evolução
                            </Link>
                        </Button>
                    )}
                </div>
            </CardHeader>
            <CardContent className="pt-5">
                {loading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {[1, 2, 3].map((i) => (
                            <Skeleton key={i} className="h-28 rounded-xl" />
                        ))}
                    </div>
                ) : visibleItems.length === 0 ? (
                    <div className="text-center py-10 px-4 border border-dashed border-border rounded-xl bg-muted/20">
                        <ClipboardList className="w-9 h-9 text-muted-foreground/50 mx-auto mb-2.5" />
                        <p className="text-sm font-medium text-foreground">
                            Nenhum módulo de plano de sessão habilitado
                        </p>
                        <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                            Quando a clínica ativar especialidades de planos de sessão, os acessos deste paciente aparecerão organizados aqui.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {visibleItems.map((item) => {
                            const Icon = item.icon
                            return (
                                <Link
                                    key={item.slug}
                                    href={item.href(patientId)}
                                    prefetch={false}
                                    className="group rounded-xl border border-border bg-card hover:border-primary/40 hover:bg-muted/25 p-4 transition-colors flex flex-col justify-between gap-3"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="w-8 h-8 rounded-md bg-muted text-foreground/80 border border-border group-hover:bg-accent group-hover:text-primary group-hover:border-primary/25 flex items-center justify-center shrink-0 transition-colors">
                                            <Icon className="w-4 h-4" />
                                        </div>
                                        <ArrowUpRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">
                                            {item.title}
                                        </h3>
                                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                                            {item.description}
                                        </p>
                                    </div>
                                </Link>
                            )
                        })}
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
