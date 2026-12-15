import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Calculator, FileText, Percent, Shield } from 'lucide-react'
import { EditorialShell } from '@/components/marketing/EditorialShell'
import { WHATSAPP_URL } from '@/components/preview-home/content'

export const metadata: Metadata = {
    title: 'Ferramentas Gratuitas para Clínicas de Terapias',
    description:
        'Calculadoras gratuitas de glosas TISS, faltas e repasse de terapeutas, além de modelos prontos de evolução SOAP, folha ABA/ESDM com fases (LB/INT/MAN/GEN), cronômetro e ficha ABC, relatório TISS e termo LGPD.',
    alternates: {
        canonical: 'https://clinigo.app/ferramentas',
    },
    keywords: [
        'calculadora de glosas tiss',
        'simulador de repasse de terapeutas',
        'modelo prontuário psicologia soap crp',
        'modelo folha de registro aba esdm',
        'ferramentas gratuitas gestão clínica de terapias',
    ],
    openGraph: {
        title: 'Ferramentas Gratuitas para Clínicas de Terapias | CliniGo',
        description:
            'Calcule perdas por glosas e faltas, simule repasses por especialidade e copie modelos de prontuário SOAP, ABA/ESDM, renovação TISS e LGPD.',
        url: 'https://clinigo.app/ferramentas',
        siteName: 'CliniGo',
        type: 'website',
        locale: 'pt_BR',
    },
}

const TOOLS = [
    {
        href: '/ferramentas/calculadora-glosas-e-faltas',
        tag: 'FINANCEIRO E TISS',
        title: 'Calculadora de Glosas TISS e Faltas',
        description:
            'Descubra em segundos quanto sua clínica perde por mês e por ano com glosas de convênios e faltas não repostas, e veja o potencial de recuperação.',
        cta: 'Abrir calculadora',
        icon: Calculator,
    },
    {
        href: '/ferramentas/calculadora-repasse-terapeutas',
        tag: 'REPASSES E MARGEM',
        title: 'Simulador de Repasse de Terapeutas e Margem',
        description:
            'Combine regras percentuais (%) e valores fixos (R$) por especialidade para calcular automaticamente o total de repasses e a margem líquida da clínica.',
        cta: 'Abrir simulador',
        icon: Percent,
    },
    {
        href: '/ferramentas/modelos-prontuario-terapia',
        tag: 'PRONTUÁRIO E CONFORMIDADE',
        title: 'Biblioteca de Modelos Clínicos (SOAP, ABA/ABC/Fases, TISS e LGPD)',
        description:
            'Copie em 1 clique modelos prontos de Evolução SOAP (CRP), Folha ABA/ESDM com Fases (LB/INT/MAN/GEN), Cronômetro e Ficha ABC, Relatório de Renovação TISS e Termo LGPD.',
        cta: 'Acessar modelos',
        icon: FileText,
    },
] as const

const hubJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
        {
            '@type': 'BreadcrumbList',
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Início', item: 'https://clinigo.app' },
                { '@type': 'ListItem', position: 2, name: 'Ferramentas Gratuitas', item: 'https://clinigo.app/ferramentas' },
            ],
        },
        {
            '@type': 'CollectionPage',
            name: 'Ferramentas Gratuitas para Clínicas de Terapias | CliniGo',
            url: 'https://clinigo.app/ferramentas',
            inLanguage: 'pt-BR',
            description:
                'Conjunto gratuito de calculadoras financeiras e modelos clínicos para clínicas de Psicologia, ABA, Fonoaudiologia, TO, Psicopedagogia, Psicomotricidade e Fisioterapia.',
        },
    ],
}

export default function FerramentasHubPage() {
    return (
        <EditorialShell>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(hubJsonLd) }}
            />
            <main className="flex-1">
                <section className="py-12 sm:py-20 px-5 sm:px-8 border-b border-[#E6E8E5]">
                    <div className="max-w-5xl mx-auto">
                        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-xs text-[#4B5B56]">
                            <Link href="/" className="hover:text-[#0F1F1B] transition-colors">
                                Início
                            </Link>
                            <span aria-hidden="true">/</span>
                            <span className="text-[#0F1F1B] font-medium">Ferramentas Gratuitas</span>
                        </nav>

                        <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#155E4B] mb-3">
                            UTILIDADES PRÁTICAS · ACESSO LIVRE SEM CADASTRO
                        </p>
                        <h1 className="text-3xl sm:text-5xl font-semibold text-[#0F1F1B] tracking-tight leading-[1.08] mb-5 max-w-4xl">
                            Ferramentas gratuitas para{' '}
                            <span className="font-serif-accent text-[#155E4B] font-normal">
                                gestão e rotina clínica
                            </span>{' '}
                            de terapias.
                        </h1>
                        <p className="text-base sm:text-lg text-[#4B5B56] max-w-3xl leading-relaxed">
                            Use nossas calculadoras e modelos padronizados diretamente no navegador para diagnosticar perdas por glosas, estruturar repasses de terapeutas e padronizar prontuários com registro ABC, fases clínicas (LB/INT/MAN/GEN) e fluxo Avaliação → PEI → Plano de Sessão sob a LGPD.
                        </p>
                    </div>
                </section>

                <section className="py-14 px-5 sm:px-8 bg-white border-b border-[#E6E8E5]">
                    <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6">
                        {TOOLS.map((tool) => {
                            const Icon = tool.icon
                            return (
                                <Link
                                    key={tool.href}
                                    href={tool.href}
                                    className="group bg-[#FAFAF8] border border-[#E6E8E5] hover:border-[#155E4B] rounded-xl p-6 flex flex-col justify-between gap-6 transition-colors"
                                >
                                    <div>
                                        <div className="w-11 h-11 rounded-lg bg-[#E6F2EE] text-[#155E4B] flex items-center justify-center mb-4">
                                            <Icon className="w-5 h-5" />
                                        </div>
                                        <p className="font-tech-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#155E4B] mb-2">
                                            {tool.tag}
                                        </p>
                                        <h2 className="text-lg font-semibold text-[#0F1F1B] group-hover:text-[#155E4B] transition-colors mb-2.5 leading-snug">
                                            {tool.title}
                                        </h2>
                                        <p className="text-sm text-[#4B5B56] leading-relaxed">
                                            {tool.description}
                                        </p>
                                    </div>

                                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#155E4B]">
                                        {tool.cta}
                                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                                    </span>
                                </Link>
                            )
                        })}
                    </div>
                </section>

                <section className="py-14 px-5 sm:px-8 bg-[#FAFAF8]">
                    <div className="max-w-4xl mx-auto">
                        <div className="bg-[#0D1F1B] text-white rounded-xl p-7 sm:p-9 border border-[#1D3831] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
                            <div>
                                <div className="inline-flex items-center gap-2 font-tech-mono text-[11px] uppercase tracking-[0.14em] text-[#9ED3C2] mb-2">
                                    <Shield className="w-4 h-4" />
                                    TUDO AUTOMATIZADO NO DIA A DIA
                                </div>
                                <h2 className="text-xl sm:text-2xl font-semibold mb-1.5">
                                    Leve esses cálculos e modelos para dentro da sua agenda real
                                </h2>
                                <p className="text-sm text-white/80">
                                    Teste o CliniGo gratuitamente por 7 dias sem cartão de crédito.
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-3 shrink-0">
                                <Link
                                    href="/trial"
                                    className="min-h-[44px] px-5 rounded-md bg-[#155E4B] hover:bg-[#1B735C] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                                >
                                    Começar teste grátis
                                    <ArrowRight className="w-4 h-4" />
                                </Link>
                                <a
                                    href={WHATSAPP_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="min-h-[44px] px-4 rounded-md border border-white/20 hover:bg-white/10 text-white text-sm font-medium inline-flex items-center transition-colors"
                                >
                                    WhatsApp
                                </a>
                            </div>
                        </div>
                    </div>
                </section>
            </main>
        </EditorialShell>
    )
}
