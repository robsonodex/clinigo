'use client'

import { useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import {
    Activity,
    ArrowRight,
    Building2,
    CalendarDays,
    Check,
    CheckCheck,
    Clock,
    DoorOpen,
    EyeOff,
    FileCheck2,
    Filter,
    Fingerprint,
    Layers,
    Lock,
    MessageSquare,
    RefreshCw,
    ShieldCheck,
    Users,
} from 'lucide-react'
import { HERO_CONTENT, MOCKUP_DISCLAIMER } from './content'

type StageTabId = 'recorrencia' | 'whatsapp' | 'sigilo'
type SpecialtyFilterId = 'todas' | 'aba-to' | 'psicologia' | 'fono-motora' | 'equipe'
type SpecialtyThemeKey = 'aba' | 'psi' | 'fono' | 'mot' | 'sup'

interface AgendaSlot {
    id: string
    day: string
    period: 'Manhã' | 'Tarde'
    time: string
    endTime: string
    duration: string
    patient: string
    patientContext: string
    specialty: string
    filterGroup: Exclude<SpecialtyFilterId, 'todas'>
    themeKey: SpecialtyThemeKey
    room: string
    roomEnvironment: string
    therapist: string
    therapistInitials: string[]
    isLoggedTherapist: boolean
    liveStatus: 'em-sessao' | 'confirmado' | 'sincronizado' | 'agendado'
    liveStatusLabel: string
    badges: string[]
    insurance: string
    cardCode: string
    clinicalSummary: string
    peiGoalLabel: string
    whatsappTarget?: boolean
}

interface RoomStatusItem {
    id: string
    name: string
    environment: string
    themeKey: SpecialtyThemeKey
    occupationLabel: string
    occupied: boolean
}

const SPECIALTY_THEMES: Record<
    SpecialtyThemeKey,
    {
        barStyle: string
        chipBgStyle: string
        chipInkStyle: string
        chipBorderStyle: string
        avatarBgStyle: string
    }
> = {
    aba: {
        barStyle: 'bg-[var(--ec-spec-aba-bar)]',
        chipBgStyle: 'bg-[var(--ec-spec-aba-bg)]',
        chipInkStyle: 'text-[var(--ec-spec-aba-ink)]',
        chipBorderStyle: 'border-[var(--ec-spec-aba-border)]',
        avatarBgStyle: 'bg-[var(--ec-spec-aba-bar)] text-white',
    },
    psi: {
        barStyle: 'bg-[var(--ec-spec-psi-bar)]',
        chipBgStyle: 'bg-[var(--ec-spec-psi-bg)]',
        chipInkStyle: 'text-[var(--ec-spec-psi-ink)]',
        chipBorderStyle: 'border-[var(--ec-spec-psi-border)]',
        avatarBgStyle: 'bg-[var(--ec-spec-psi-bar)] text-white',
    },
    fono: {
        barStyle: 'bg-[var(--ec-spec-fono-bar)]',
        chipBgStyle: 'bg-[var(--ec-spec-fono-bg)]',
        chipInkStyle: 'text-[var(--ec-spec-fono-ink)]',
        chipBorderStyle: 'border-[var(--ec-spec-fono-border)]',
        avatarBgStyle: 'bg-[var(--ec-spec-fono-bar)] text-white',
    },
    mot: {
        barStyle: 'bg-[var(--ec-spec-mot-bar)]',
        chipBgStyle: 'bg-[var(--ec-spec-mot-bg)]',
        chipInkStyle: 'text-[var(--ec-spec-mot-ink)]',
        chipBorderStyle: 'border-[var(--ec-spec-mot-border)]',
        avatarBgStyle: 'bg-[var(--ec-spec-mot-bar)] text-white',
    },
    sup: {
        barStyle: 'bg-[var(--ec-spec-sup-bar)]',
        chipBgStyle: 'bg-[var(--ec-spec-sup-bg)]',
        chipInkStyle: 'text-[var(--ec-spec-sup-ink)]',
        chipBorderStyle: 'border-[var(--ec-spec-sup-border)]',
        avatarBgStyle: 'bg-[var(--ec-spec-sup-bar)] text-white',
    },
}

const ROOM_OVERVIEW: RoomStatusItem[] = [
    {
        id: 'r1',
        name: 'Sala ABA 01',
        environment: 'Tatame e DTT',
        themeKey: 'aba',
        occupationLabel: 'Co-terapia em curso',
        occupied: true,
    },
    {
        id: 'r2',
        name: 'Sala 02',
        environment: 'Psicologia acústica',
        themeKey: 'psi',
        occupationLabel: 'Confirmada 08:45',
        occupied: true,
    },
    {
        id: 'r3',
        name: 'Sala 03',
        environment: 'Cabine Fono',
        themeKey: 'fono',
        occupationLabel: 'Sessão 09:40',
        occupied: true,
    },
    {
        id: 'r4',
        name: 'Sala Sensorial',
        environment: 'Circuito motor',
        themeKey: 'mot',
        occupationLabel: 'Reservada 14:00',
        occupied: true,
    },
    {
        id: 'r5',
        name: 'Coordenação',
        environment: 'Mesa PEI',
        themeKey: 'sup',
        occupationLabel: 'Supervisão 10:30',
        occupied: false,
    },
]

const SPECIALTY_FILTERS: { id: SpecialtyFilterId; label: string }[] = [
    { id: 'todas', label: 'Todas as salas' },
    { id: 'aba-to', label: 'ABA e TO' },
    { id: 'psicologia', label: 'Psicologia' },
    { id: 'fono-motora', label: 'Fono e Motora' },
    { id: 'equipe', label: 'Supervisão e Equipe' },
]

const AGENDA_SLOTS: AgendaSlot[] = [
    {
        id: 's1',
        day: 'Segunda',
        period: 'Manhã',
        time: '08:00',
        endTime: '08:45',
        duration: '45 min',
        patient: 'Lucas M. · 5 anos e 4 meses',
        patientContext: 'Plano intensivo TEA · 14/20 sessões no mês',
        specialty: 'ABA e Terapia Ocupacional',
        filterGroup: 'aba-to',
        themeKey: 'aba',
        room: 'Sala ABA 01',
        roomEnvironment: 'Tatame sensorial',
        therapist: 'Dra. Camila N. + Dra. Beatriz L.',
        therapistInitials: ['CN', 'BL'],
        isLoggedTherapist: true,
        liveStatus: 'em-sessao',
        liveStatusLabel: 'Biometria validada · Em sessão',
        badges: ['Série semanal', 'Co-terapia dupla'],
        insurance: 'Convênio Unimed',
        cardCode: 'Guia 0084 · 9912',
        clinicalSummary:
            'Duas profissionais vinculadas ao mesmo horário sem conflito de sala, com coleta simultânea no Modo Tatame e guia TISS validada na recepção.',
        peiGoalLabel: 'Meta PEI ativa: Comunicação funcional e regulação sensorial (82% nas últimas 3 sessões)',
    },
    {
        id: 's2',
        day: 'Segunda',
        period: 'Manhã',
        time: '08:45',
        endTime: '09:35',
        duration: '50 min',
        patient: 'Mariana C. · 14 anos',
        patientContext: 'Acompanhamento adolescente · Pacote ativo',
        specialty: 'Psicologia Clínica',
        filterGroup: 'psicologia',
        themeKey: 'psi',
        room: 'Sala 02',
        roomEnvironment: 'Consultório acústico',
        therapist: 'Dra. Camila N.',
        therapistInitials: ['CN'],
        isLoggedTherapist: true,
        liveStatus: 'confirmado',
        liveStatusLabel: 'Presença confirmada via WhatsApp',
        badges: ['Série quinzenal', 'Prontuário CRP'],
        insurance: 'Particular',
        cardCode: 'Pacote 08/12',
        clinicalSummary:
            'Confirmação recebida automaticamente no WhatsApp da família e refletida na fila da recepção sem intervenção manual.',
        peiGoalLabel: 'Plano terapêutico: Regulação emocional e repertório social escolar',
        whatsappTarget: true,
    },
    {
        id: 's3',
        day: 'Terça',
        period: 'Manhã',
        time: '09:40',
        endTime: '10:20',
        duration: '40 min',
        patient: 'Sofia R. · 6 anos e 2 meses',
        patientContext: 'Linguagem expressiva · Retorno escolar anexado',
        specialty: 'Fonoaudiologia',
        filterGroup: 'fono-motora',
        themeKey: 'fono',
        room: 'Sala 03',
        roomEnvironment: 'Cabine Fono',
        therapist: 'Dr. André V.',
        therapistInitials: ['AV'],
        isLoggedTherapist: false,
        liveStatus: 'confirmado',
        liveStatusLabel: 'Guia elegível · Sala reservada',
        badges: ['Série semanal', 'Fono infantil'],
        insurance: 'Convênio SulAmérica',
        cardCode: 'Guia 0042 · 3108',
        clinicalSummary:
            'Grade livre de 40 minutos sem buracos artificiais na agenda, com validação prévia de elegibilidade da carteira do convênio.',
        peiGoalLabel: 'Meta PEI ativa: Consciência fonológica e produção de encontros consonantais',
    },
    {
        id: 's4',
        day: 'Terça',
        period: 'Manhã',
        time: '10:30',
        endTime: '12:30',
        duration: '120 min',
        patient: 'Mesa de Supervisão ABA',
        patientContext: 'Revisão de 6 planos PEI · Calibração de equipe',
        specialty: 'Supervisão Técnica',
        filterGroup: 'equipe',
        themeKey: 'sup',
        room: 'Sala Coordenação',
        roomEnvironment: 'Painel de curvas PEI',
        therapist: 'Dra. Camila N. + 4 aplicadoras',
        therapistInitials: ['CN', 'EQ'],
        isLoggedTherapist: true,
        liveStatus: 'sincronizado',
        liveStatusLabel: '6 terapeutas bloqueadas na grade',
        badges: ['Bloco de equipe', 'Mensal recorrente'],
        insurance: 'Governança clínica',
        cardCode: 'Bloco interno',
        clinicalSummary:
            'Bloqueia automaticamente a agenda de toda a equipe participante por 120 minutos, evitando encaixes acidentais pela recepção.',
        peiGoalLabel: 'Pauta: 3 metas elegíveis para critério de domínio (>= 80% em 3 sessões consecutivas)',
    },
    {
        id: 's5',
        day: 'Quarta',
        period: 'Tarde',
        time: '14:00',
        endTime: '14:45',
        duration: '45 min',
        patient: 'Pedro H. · 7 anos e 8 meses',
        patientContext: 'Crédito de falta justificada aplicado',
        specialty: 'Psicomotricidade',
        filterGroup: 'fono-motora',
        themeKey: 'mot',
        room: 'Sala Sensorial',
        roomEnvironment: 'Circuito psicomotor',
        therapist: 'Dra. Helena P.',
        therapistInitials: ['HP'],
        isLoggedTherapist: false,
        liveStatus: 'agendado',
        liveStatusLabel: 'Reposição rastreada na série',
        badges: ['Série quinzenal', 'Reposição vinculada'],
        insurance: 'Convênio Bradesco',
        cardCode: 'Guia 0091 · 7724',
        clinicalSummary:
            'Sessão de reposição vinculada diretamente à falta justificada anterior, preservando a rastreabilidade do lote TISS e do repasse.',
        peiGoalLabel: 'Biblioteca A–K: Equilíbrio dinâmico, praxia global e organização espacial',
    },
    {
        id: 's6',
        day: 'Quinta',
        period: 'Tarde',
        time: '15:15',
        endTime: '16:05',
        duration: '50 min',
        patient: 'Estudo de Caso Multidisciplinar',
        patientContext: 'Integração Psicologia + Fono + Escola',
        specialty: 'Mentoria e Alinhamento',
        filterGroup: 'equipe',
        themeKey: 'sup',
        room: 'Sala 04',
        roomEnvironment: 'Reunião clínica',
        therapist: 'Dra. Camila N. + Dr. André V.',
        therapistInitials: ['CN', 'AV'],
        isLoggedTherapist: true,
        liveStatus: 'sincronizado',
        liveStatusLabel: 'Devolutiva familiar preparada',
        badges: ['Mentoria clínica', 'Devolutiva 360'],
        insurance: 'Governança clínica',
        cardCode: 'Bloco interno',
        clinicalSummary:
            'Consolida evoluções assinadas de múltiplas especialidades para emissão do relatório unificado de renovação e orientação escolar.',
        peiGoalLabel: 'Síntese integrada: Relatório multidisciplinar pronto para família e neuropediatra',
    },
]

export function HeroStageSection() {
    const [activeTab, setActiveTab] = useState<StageTabId>('recorrencia')
    const [specialtyFilter, setSpecialtyFilter] = useState<SpecialtyFilterId>('todas')
    const [selectedSlotId, setSelectedSlotId] = useState<string>('s1')
    const [waConfirmed, setWaConfirmed] = useState(true)

    const tabs = HERO_CONTENT.stageTabs

    const handleTabChange = (nextTab: StageTabId) => {
        setActiveTab(nextTab)
        if (nextTab === 'whatsapp') {
            setSpecialtyFilter('todas')
            setSelectedSlotId('s2')
        } else if (nextTab === 'sigilo') {
            setSpecialtyFilter('todas')
            setSelectedSlotId('s1')
        }
    }

    const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
        if (e.key === 'ArrowRight') {
            e.preventDefault()
            handleTabChange(tabs[(idx + 1) % tabs.length].id)
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault()
            handleTabChange(tabs[(idx - 1 + tabs.length) % tabs.length].id)
        }
    }

    const baseSlots =
        activeTab === 'sigilo'
            ? AGENDA_SLOTS.filter((slot) => slot.isLoggedTherapist)
            : AGENDA_SLOTS

    const visibleSlots =
        specialtyFilter === 'todas'
            ? baseSlots
            : baseSlots.filter((slot) => slot.filterGroup === specialtyFilter)

    const inspectedSlot =
        visibleSlots.length > 0
            ? visibleSlots.find((slot) => slot.id === selectedSlotId) || visibleSlots[0]
            : null

    return (
        <section id="topo" className="pt-28 sm:pt-32 pb-20 lg:pb-24">
            <div className="max-w-7xl mx-auto px-5 sm:px-8">
                {/* Cabeçalho Editorial Limpo */}
                <div className="max-w-4xl mx-auto text-center">
                    <div className="inline-flex items-center gap-2 rounded-md border border-[#E6E8E5] bg-white px-3 py-1.5 text-[11px] font-tech-mono font-medium tracking-[0.12em] uppercase text-[#114D3E]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#155E4B]" />
                        <span>{HERO_CONTENT.kicker}</span>
                    </div>

                    <h1 className="mt-6 text-[36px] sm:text-5xl lg:text-[62px] font-semibold tracking-[-0.035em] leading-[1.06] text-[#0F1F1B]">
                        {HERO_CONTENT.headlineBefore}
                        <span className="font-serif-accent text-[#155E4B] font-normal tracking-[-0.01em] text-[1.08em]">
                            {HERO_CONTENT.headlineAccent}
                        </span>
                        {HERO_CONTENT.headlineAfter}
                    </h1>

                    <p className="mt-5 mx-auto max-w-2xl text-base sm:text-lg text-[#4B5B56] leading-relaxed">
                        {HERO_CONTENT.subheadline}
                    </p>

                    <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                        <Link
                            href={HERO_CONTENT.primaryCta.href}
                            className="w-full sm:w-auto min-h-[48px] px-6 rounded-md bg-[#155E4B] hover:bg-[#0F493A] text-white text-sm sm:text-base font-medium transition-colors inline-flex items-center justify-center gap-2 group"
                        >
                            {HERO_CONTENT.primaryCta.label}
                            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
                        </Link>
                        <a
                            href={HERO_CONTENT.secondaryCta.href}
                            className="w-full sm:w-auto min-h-[48px] px-6 rounded-md border border-[#E6E8E5] bg-white hover:bg-[#F2F5F3] text-[#0F1F1B] text-sm sm:text-base font-medium transition-colors inline-flex items-center justify-center"
                        >
                            {HERO_CONTENT.secondaryCta.label}
                        </a>
                    </div>

                    {/* Linha factual de especialidades */}
                    <div className="mt-7 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-[#4B5B56]">
                        {HERO_CONTENT.specialtiesLine.map((spec, idx) => (
                            <span key={spec} className="inline-flex items-center gap-3">
                                <span>{spec}</span>
                                {idx < HERO_CONTENT.specialtiesLine.length - 1 && (
                                    <span className="text-[#C7CFCB]" aria-hidden="true">
                                        ·
                                    </span>
                                )}
                            </span>
                        ))}
                    </div>
                </div>

                {/* Stage Interativo do Hero (Agenda Multidisciplinar Viva) */}
                <div className="mt-12 sm:mt-14">
                    {/* Seletor das 3 visões interativas */}
                    <div
                        role="tablist"
                        aria-label="Modos de visualização da agenda multidisciplinar"
                        className="flex flex-wrap items-center justify-center gap-2 mb-4"
                    >
                        {tabs.map((tab, idx) => {
                            const selected = activeTab === tab.id
                            return (
                                <button
                                    key={tab.id}
                                    role="tab"
                                    type="button"
                                    id={`hero-stage-tab-${tab.id}`}
                                    aria-selected={selected}
                                    aria-controls="hero-stage-panel"
                                    onClick={() => handleTabChange(tab.id)}
                                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                                    className={`min-h-[44px] px-4 rounded-md border text-xs sm:text-sm font-medium transition-all duration-200 cursor-pointer inline-flex items-center gap-2 ${
                                        selected
                                            ? 'bg-[#0F1F1B] border-[#0F1F1B] text-white'
                                            : 'bg-white border-[#E6E8E5] text-[#4B5B56] hover:border-[#C7CFCB] hover:text-[#0F1F1B]'
                                    }`}
                                >
                                    {tab.id === 'recorrencia' && <CalendarDays className="w-4 h-4" strokeWidth={1.75} />}
                                    {tab.id === 'whatsapp' && <MessageSquare className="w-4 h-4" strokeWidth={1.75} />}
                                    {tab.id === 'sigilo' && <Lock className="w-4 h-4" strokeWidth={1.75} />}
                                    <span>{tab.label}</span>
                                </button>
                            )
                        })}
                    </div>

                    {/* Moldura de comando operacional da clínica */}
                    <div
                        id="hero-stage-panel"
                        role="tabpanel"
                        aria-labelledby={`hero-stage-tab-${activeTab}`}
                        className="rounded-xl border border-[#D4DDD9] bg-white shadow-[0_22px_56px_-30px_rgba(15,31,27,0.24)] overflow-hidden"
                    >
                        {/* Topbar escura de alto contraste (identidade CliniGo) */}
                        <div className="px-4 sm:px-6 py-3.5 bg-[var(--ec-dark-band)] border-b border-[var(--ec-dark-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-center gap-3">
                                <div className="flex items-center gap-1.5" aria-hidden="true">
                                    <span className="w-2.5 h-2.5 rounded-full bg-[#36554C]" />
                                    <span className="w-2.5 h-2.5 rounded-full bg-[#36554C]" />
                                    <span className="w-2.5 h-2.5 rounded-full bg-[#248F6E]" />
                                </div>
                                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#142C26] border border-[var(--ec-dark-border)]">
                                    <Building2 className="w-3.5 h-3.5 text-[#7CD4B8]" strokeWidth={1.75} />
                                    <span className="font-tech-mono text-[11px] text-[#E3ECE8]">
                                        clinigo.app/dashboard/agenda · Mapa de Salas e Equipe
                                    </span>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                {activeTab === 'sigilo' ? (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#16382E] border border-[#255C4B] text-[#A8E6CF] text-[11px] font-medium">
                                        <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                                        Sigilo RBAC ativo: agendas de colegas e financeiro ocultos
                                    </span>
                                ) : (
                                    <>
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#142C26] border border-[var(--ec-dark-border)] text-[#CFE2DC] font-tech-mono text-[11px]">
                                            <Clock className="w-3.5 h-3.5 text-[#7CD4B8]" strokeWidth={1.75} />
                                            Tempos reais: 40 · 45 · 50 · 120 min
                                        </span>
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#16382E] border border-[#255C4B] text-[#A8E6CF] font-tech-mono text-[11px]">
                                            <Activity className="w-3.5 h-3.5" strokeWidth={1.75} />
                                            Zero conflito de sala
                                        </span>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Faixa de indicadores vivos + ocupação física das salas */}
                        <div className="px-4 sm:px-6 py-4 bg-[#F4F7F5] border-b border-[#E2E8E5]">
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                                <div className="rounded-lg bg-white border border-[#E2E8E5] px-3.5 py-2.5 flex items-center justify-between gap-2">
                                    <div>
                                        <div className="text-[11px] font-medium text-[#4B5B56]">Ocupação de salas</div>
                                        <div className="mt-0.5 text-sm sm:text-base font-semibold text-[#0F1F1B] font-tech-mono">
                                            {activeTab === 'sigilo' ? '3 salas vinculadas' : '5 de 5 salas ativas'}
                                        </div>
                                    </div>
                                    <span className="w-8 h-8 rounded-md bg-[var(--ec-spec-aba-bg)] text-[var(--ec-spec-aba-ink)] inline-flex items-center justify-center shrink-0">
                                        <DoorOpen className="w-4 h-4" strokeWidth={1.75} />
                                    </span>
                                </div>

                                <div className="rounded-lg bg-white border border-[#E2E8E5] px-3.5 py-2.5 flex items-center justify-between gap-2">
                                    <div>
                                        <div className="text-[11px] font-medium text-[#4B5B56]">Presença auditada</div>
                                        <div className="mt-0.5 text-sm sm:text-base font-semibold text-[#0F1F1B] font-tech-mono">
                                            {waConfirmed ? '100% confirmada' : '1 aguardando'}
                                        </div>
                                    </div>
                                    <span className="w-8 h-8 rounded-md bg-[var(--ec-spec-psi-bg)] text-[var(--ec-spec-psi-ink)] inline-flex items-center justify-center shrink-0">
                                        <Fingerprint className="w-4 h-4" strokeWidth={1.75} />
                                    </span>
                                </div>

                                <div className="rounded-lg bg-white border border-[#E2E8E5] px-3.5 py-2.5 flex items-center justify-between gap-2">
                                    <div>
                                        <div className="text-[11px] font-medium text-[#4B5B56]">Co-terapia e equipe</div>
                                        <div className="mt-0.5 text-sm sm:text-base font-semibold text-[#0F1F1B] font-tech-mono">
                                            {activeTab === 'sigilo' ? 'Dra. Camila N.' : '5 especialidades'}
                                        </div>
                                    </div>
                                    <span className="w-8 h-8 rounded-md bg-[var(--ec-spec-sup-bg)] text-[var(--ec-spec-sup-ink)] inline-flex items-center justify-center shrink-0">
                                        <Layers className="w-4 h-4" strokeWidth={1.75} />
                                    </span>
                                </div>

                                <div className="rounded-lg bg-white border border-[#E2E8E5] px-3.5 py-2.5 flex items-center justify-between gap-2">
                                    <div>
                                        <div className="text-[11px] font-medium text-[#4B5B56]">Séries recorrentes</div>
                                        <div className="mt-0.5 text-sm sm:text-base font-semibold text-[#0F1F1B] font-tech-mono">
                                            Renovação contínua
                                        </div>
                                    </div>
                                    <span className="w-8 h-8 rounded-md bg-[var(--ec-spec-fono-bg)] text-[var(--ec-spec-fono-ink)] inline-flex items-center justify-center shrink-0">
                                        <RefreshCw className="w-4 h-4" strokeWidth={1.75} />
                                    </span>
                                </div>
                            </div>

                            {/* Mapa rápido das salas terapêuticas (oculto no Modo Sigilo para evidenciar privacidade) */}
                            {activeTab !== 'sigilo' && (
                                <div className="mt-3 pt-3 border-t border-[#E2E8E5] flex flex-wrap items-center gap-2">
                                    <span className="text-[11px] font-tech-mono uppercase tracking-wider text-[#4B5B56] mr-1">
                                        Salas agora:
                                    </span>
                                    {ROOM_OVERVIEW.map((room) => {
                                        const theme = SPECIALTY_THEMES[room.themeKey]
                                        return (
                                            <div
                                                key={room.id}
                                                className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-md border bg-white text-xs ${theme.chipBorderStyle}`}
                                            >
                                                <span className={`w-2 h-2 rounded-full ${theme.barStyle}`} aria-hidden="true" />
                                                <span className="font-semibold text-[#0F1F1B]">{room.name}</span>
                                                <span className="text-[#4B5B56] hidden sm:inline">· {room.environment}</span>
                                                <span className={`font-tech-mono text-[10px] px-1.5 py-0.5 rounded font-medium ${theme.chipBgStyle} ${theme.chipInkStyle}`}>
                                                    {room.occupationLabel}
                                                </span>
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Conteúdo principal do Stage */}
                        <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                            {/* Quadro multidisciplinar vivo */}
                            <div className={activeTab === 'whatsapp' ? 'lg:col-span-8' : 'lg:col-span-12'}>
                                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-[#E6E8E5]">
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h2 className="text-base sm:text-lg font-semibold text-[#0F1F1B]">
                                                {activeTab === 'sigilo'
                                                    ? 'Minha Agenda Clínica · Dra. Camila N. (CRP 06/00000)'
                                                    : 'Agenda Multidisciplinar · Salas e Equipe'}
                                            </h2>
                                            <span className="font-tech-mono text-[11px] font-medium px-2 py-0.5 rounded bg-[#E6F2EE] text-[#114D3E]">
                                                {visibleSlots.length} {visibleSlots.length === 1 ? 'bloco ativo' : 'blocos ativos'}
                                            </span>
                                        </div>
                                        <p className="text-xs text-[#4B5B56] mt-0.5">
                                            {activeTab === 'sigilo'
                                                ? 'Exibindo apenas atendimentos e blocos sob responsabilidade direta da profissional autenticada.'
                                                : 'Cores clínicas por especialidade, alocação física de salas, co-terapia sincronizada e vínculo direto com PEI e TISS.'}
                                        </p>
                                    </div>

                                    {/* Filtros rápidos de especialidade com área de toque >= 44px */}
                                    <div
                                        role="group"
                                        aria-label="Filtrar quadro por especialidade ou sala"
                                        className="flex flex-wrap items-center gap-1.5"
                                    >
                                        {SPECIALTY_FILTERS.map((filter) => {
                                            const active = specialtyFilter === filter.id
                                            return (
                                                <button
                                                    key={filter.id}
                                                    type="button"
                                                    aria-pressed={active}
                                                    onClick={() => setSpecialtyFilter(filter.id)}
                                                    className={`min-h-[44px] px-3 rounded-md border text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                                                        active
                                                            ? 'bg-[#155E4B] border-[#155E4B] text-white'
                                                            : 'bg-white border-[#E6E8E5] text-[#4B5B56] hover:bg-[#F2F5F3] hover:text-[#0F1F1B]'
                                                    }`}
                                                >
                                                    {filter.id === 'todas' && <Filter className="w-3.5 h-3.5" strokeWidth={1.75} />}
                                                    <span>{filter.label}</span>
                                                </button>
                                            )
                                        })}
                                    </div>
                                </div>

                                {/* Grade de cartões clínicos com barra vertical de especialidade ou estado vazio RBAC */}
                                {visibleSlots.length === 0 ? (
                                    <div className="mt-4 rounded-lg border border-[#DCE2DF] bg-[#FAFAF8] p-6 text-center">
                                        <div className="mx-auto w-10 h-10 rounded-md bg-[#E6F2EE] text-[#114D3E] inline-flex items-center justify-center">
                                            <ShieldCheck className="w-5 h-5" strokeWidth={1.75} />
                                        </div>
                                        <p className="mt-3 text-sm font-semibold text-[#0F1F1B]">
                                            Nenhum bloco desta especialidade sob responsabilidade de Dra. Camila N.
                                        </p>
                                        <p className="mt-1 text-xs text-[#4B5B56] max-w-md mx-auto">
                                            No Modo Sigilo, atendimentos conduzidos exclusivamente por outros profissionais permanecem ocultos pelo controle de acesso RBAC.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => setSpecialtyFilter('todas')}
                                            className="mt-4 min-h-[44px] px-4 rounded-md bg-[#155E4B] hover:bg-[#0F493A] text-white text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center"
                                        >
                                            Exibir todas as salas vinculadas
                                        </button>
                                    </div>
                                ) : (
                                <div
                                    className={`mt-4 grid grid-cols-1 sm:grid-cols-2 ${
                                        activeTab === 'whatsapp' ? 'xl:grid-cols-2' : 'lg:grid-cols-3'
                                    } gap-3.5`}
                                >
                                    {visibleSlots.map((slot) => {
                                        const theme = SPECIALTY_THEMES[slot.themeKey]
                                        const isWaHighlighted = activeTab === 'whatsapp' && slot.whatsappTarget
                                        const isSelected = inspectedSlot.id === slot.id

                                        const statusChip = (() => {
                                            if (isWaHighlighted) {
                                                return waConfirmed
                                                    ? {
                                                          label: 'Confirmado às 08:14',
                                                          cls: 'bg-[#155E4B] text-white border-[#155E4B]',
                                                      }
                                                    : {
                                                          label: 'Aguardando resposta',
                                                          cls: 'bg-[var(--ec-warn-bg)] text-[var(--ec-warn-ink)] border-[var(--ec-warn-border)]',
                                                      }
                                            }
                                            if (slot.liveStatus === 'em-sessao') {
                                                return {
                                                    label: slot.liveStatusLabel,
                                                    cls: 'bg-[#0F1F1B] text-white border-[#0F1F1B]',
                                                }
                                            }
                                            return {
                                                label: slot.liveStatusLabel,
                                                cls: `${theme.chipBgStyle} ${theme.chipInkStyle} ${theme.chipBorderStyle}`,
                                            }
                                        })()

                                        return (
                                            <button
                                                key={slot.id}
                                                type="button"
                                                onClick={() => setSelectedSlotId(slot.id)}
                                                aria-pressed={isSelected}
                                                className={`group relative text-left rounded-lg border overflow-hidden transition-all duration-150 cursor-pointer flex flex-col justify-between min-h-[212px] ${
                                                    isWaHighlighted
                                                        ? waConfirmed
                                                            ? 'border-[#155E4B] bg-[#F3FAF7] ring-1 ring-[#155E4B]'
                                                            : 'border-[var(--ec-warn-border)] bg-[var(--ec-warn-bg)] ring-1 ring-[var(--ec-warn-border)]'
                                                        : isSelected
                                                          ? 'border-[#155E4B] bg-white shadow-[0_10px_26px_-18px_rgba(15,31,27,0.35)] ring-1 ring-[#155E4B]/40'
                                                          : 'border-[#DCE2DF] bg-white hover:border-[#B6C4BE]'
                                                }`}
                                            >
                                                {/* Barra lateral sólida da especialidade */}
                                                <span
                                                    className={`absolute inset-y-0 left-0 w-1.5 ${theme.barStyle}`}
                                                    aria-hidden="true"
                                                />

                                                <div className="pl-4 pr-3.5 pt-3.5 pb-3 flex-1 flex flex-col justify-between">
                                                    <div>
                                                        {/* Linha 1: Dia/horário + sala física */}
                                                        <div className="flex items-center justify-between gap-2">
                                                            <div className="inline-flex items-center gap-1.5">
                                                                <span className="font-tech-mono text-xs font-semibold text-[#0F1F1B]">
                                                                    {slot.day} · {slot.time}–{slot.endTime}
                                                                </span>
                                                            </div>
                                                            <span className="font-tech-mono text-[11px] px-2 py-0.5 rounded bg-[#F2F5F3] border border-[#E2E8E5] text-[#0F1F1B] font-medium shrink-0">
                                                                {slot.duration}
                                                            </span>
                                                        </div>

                                                        {/* Linha 2: Especialidade colorida + Sala */}
                                                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                                            <span
                                                                className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${theme.chipBgStyle} ${theme.chipInkStyle} ${theme.chipBorderStyle}`}
                                                            >
                                                                {slot.specialty}
                                                            </span>
                                                            <span className="px-2 py-0.5 rounded bg-[#F4F7F5] border border-[#E2E8E5] text-[11px] font-medium text-[#0F1F1B]">
                                                                {slot.room}
                                                            </span>
                                                        </div>

                                                        {/* Linha 3: Paciente + contexto clínico */}
                                                        <div className="mt-2.5 text-sm font-semibold text-[#0F1F1B] leading-snug">
                                                            {slot.patient}
                                                        </div>
                                                        <div className="text-[11px] text-[#4B5B56] mt-0.5">
                                                            {slot.patientContext}
                                                        </div>

                                                        {/* Linha 4: Equipe com avatares de iniciais */}
                                                        <div className="mt-2.5 flex items-center gap-2">
                                                            <div className="flex items-center -space-x-1.5" aria-hidden="true">
                                                                {slot.therapistInitials.map((initials) => (
                                                                    <span
                                                                        key={initials}
                                                                        className={`w-6 h-6 rounded-full text-[10px] font-tech-mono font-semibold inline-flex items-center justify-center ring-2 ring-white ${theme.avatarBgStyle}`}
                                                                    >
                                                                        {initials}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                            <span className="text-xs font-medium text-[#0F1F1B] truncate">
                                                                {slot.therapist}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    {/* Linha 5: Status operacional + badges de recorrência */}
                                                    <div className="mt-3">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span
                                                                className={`px-2 py-0.5 rounded border text-[10px] font-tech-mono font-medium inline-flex items-center gap-1 ${statusChip.cls}`}
                                                            >
                                                                <Check className="w-3 h-3 shrink-0" strokeWidth={2} />
                                                                <span>{statusChip.label}</span>
                                                            </span>
                                                            {slot.badges.map((badge) => (
                                                                <span
                                                                    key={badge}
                                                                    className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#F2F5F3] text-[#4B5B56] border border-[#E6E8E5]"
                                                                >
                                                                    {badge}
                                                                </span>
                                                            ))}
                                                        </div>

                                                        {/* Rodapé do cartão: Convênio/TISS ou bloqueio RBAC */}
                                                        <div className="mt-2.5 pt-2 border-t border-[#ECEFED] flex items-center justify-between gap-2 text-[11px]">
                                                            {activeTab === 'sigilo' ? (
                                                                <span className="inline-flex items-center gap-1.5 text-[#114D3E] font-tech-mono font-medium">
                                                                    <EyeOff className="w-3.5 h-3.5 text-[#155E4B]" strokeWidth={1.75} />
                                                                    Convênio e valores ocultos pelo RBAC
                                                                </span>
                                                            ) : (
                                                                <>
                                                                    <span className="font-medium text-[#0F1F1B] truncate">
                                                                        {slot.insurance}
                                                                    </span>
                                                                    <span className="font-tech-mono text-[#4B5B56] shrink-0">
                                                                        {slot.cardCode}
                                                                    </span>
                                                                </>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </button>
                                        )
                                    })}
                                </div>
                                )}

                                {/* Barra viva de inspeção clínica do bloco selecionado */}
                                {inspectedSlot && (
                                    <div className="mt-4 rounded-lg border border-[#CFE0DA] bg-[#F4FAF7] p-3.5 sm:px-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                        <div className="flex items-start gap-3">
                                            <span className="w-8 h-8 rounded-md bg-[#155E4B] text-white inline-flex items-center justify-center shrink-0 mt-0.5">
                                                <FileCheck2 className="w-4 h-4" strokeWidth={1.75} />
                                            </span>
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0F1F1B]">
                                                    <span>
                                                        Inspeção do bloco: {inspectedSlot.patient} ({inspectedSlot.room} · {inspectedSlot.roomEnvironment})
                                                    </span>
                                                </div>
                                                <p className="mt-0.5 text-xs text-[#2D423C] leading-relaxed">
                                                    {inspectedSlot.clinicalSummary}
                                                </p>
                                                <p className="mt-1 font-tech-mono text-[11px] text-[#114D3E]">
                                                    {inspectedSlot.peiGoalLabel}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="font-tech-mono text-[11px] text-[#114D3E] bg-white border border-[#CFE0DA] px-3 py-1.5 rounded-md shrink-0 self-start lg:self-center">
                                            Clique em qualquer cartão para inspecionar
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Painel lateral interativo do WhatsApp Automático */}
                            {activeTab === 'whatsapp' && (
                                <div className="lg:col-span-4 rounded-xl border border-[#DCE2DF] bg-[#F4F7F5] p-4 sm:p-5 flex flex-col justify-between gap-4">
                                    <div>
                                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#DFE4E1]">
                                            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F1F1B]">
                                                <MessageSquare className="w-4 h-4 text-[#155E4B]" strokeWidth={1.75} />
                                                Confirmação WhatsApp
                                            </span>
                                            <span className="font-tech-mono text-[11px] text-[#114D3E] bg-[#E6F2EE] px-2 py-0.5 rounded">
                                                Setor Recepção
                                            </span>
                                        </div>

                                        <div className="mt-4 space-y-3 text-xs sm:text-sm">
                                            <div className="rounded-lg bg-white border border-[#E6E8E5] p-3 text-[#0F1F1B]">
                                                <p className="leading-relaxed">
                                                    Olá. Lembramos da sessão de Psicologia de Mariana C. na segunda-feira às 08:45 (50 min, Sala 02). Responda SIM para confirmar.
                                                </p>
                                                <div className="mt-1.5 font-tech-mono text-[10px] text-[#4B5B56] text-right">
                                                    08:00 · Enviado automaticamente
                                                </div>
                                            </div>

                                            {waConfirmed ? (
                                                <div className="ml-6 rounded-lg bg-[#E6F2EE] border border-[#C3DFD5] p-3 text-[#0F1F1B]">
                                                    <p className="font-medium">SIM, confirmo presença.</p>
                                                    <div className="mt-1 font-tech-mono text-[10px] text-[#114D3E] flex items-center justify-end gap-1">
                                                        <span>08:14</span>
                                                        <CheckCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="rounded-lg border border-dashed border-[var(--ec-warn-border)] bg-[var(--ec-warn-bg)] p-3 text-xs text-[var(--ec-warn-ink)]">
                                                    Aguardando resposta da família. Status atual na grade: Aguardando resposta.
                                                </div>
                                            )}

                                            <div className="rounded-lg bg-white border border-[#E6E8E5] p-3 text-xs flex items-center justify-between gap-2">
                                                <span className="text-[#4B5B56]">Fila da recepção</span>
                                                <span className="font-tech-mono font-semibold text-[#114D3E]">
                                                    {waConfirmed ? 'Confirmado · 08:14' : 'Pendente'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setWaConfirmed((v) => !v)}
                                        className="w-full min-h-[44px] px-4 rounded-md border border-[#155E4B] bg-white hover:bg-[#E6F2EE] text-[#114D3E] text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                                    >
                                        <Users className="w-3.5 h-3.5" strokeWidth={1.75} />
                                        <span>
                                            {waConfirmed
                                                ? 'Alternar para status Aguardando'
                                                : 'Simular resposta "SIM, confirmo"'}
                                        </span>
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Rodapé honesto do mockup */}
                        <div className="px-4 sm:px-6 py-2.5 border-t border-[#E6E8E5] bg-[#FAFAF8] flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] text-[#4B5B56]">
                            <span className="font-tech-mono">{MOCKUP_DISCLAIMER}</span>
                            <span>Filtre por especialidade, clique em um atendimento ou alterne as abas acima.</span>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    )
}
