import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import { EditorialShell } from '@/components/marketing/EditorialShell'
import { ClinicalTemplatesLibrary } from '@/components/marketing/tools/ClinicalTemplatesLibrary'

export const metadata: Metadata = {
    title: 'Modelos de Prontuário SOAP, ABA e TISS (Grátis)',
    description:
        'Copie gratuitamente modelos prontos de Evolução SOAP (CRP), Folha ABA/ESDM com Fases (LB/INT/MAN/GEN), Cronômetro e Ficha ABC, Relatório de Renovação TISS e Termo LGPD.',
    alternates: {
        canonical: 'https://clinigo.app/ferramentas/modelos-prontuario-terapia',
    },
    keywords: [
        'modelo evolução soap psicologia crp',
        'modelo folha de registro aba esdm',
        'modelo relatorio renovacao convenio tiss terapia',
        'modelo termo de consentimento lgpd clinica de terapias',
        'modelos de prontuario clinica multidisciplinar',
    ],
    openGraph: {
        title: 'Modelos de Prontuário SOAP, ABA e TISS (Grátis) | CliniGo',
        description:
            'Biblioteca gratuita de modelos clínicos prontos para copiar: SOAP Psicologia (CRP), Folha ABA/ESDM, Relatório TISS e Termo LGPD.',
        url: 'https://clinigo.app/ferramentas/modelos-prontuario-terapia',
        siteName: 'CliniGo',
        type: 'website',
        locale: 'pt_BR',
    },
}

const FAQS = [
    {
        question: 'Posso adaptar estes modelos para minha clínica de Psicologia, ABA ou Fonoaudiologia?',
        answer:
            'Sim. Os modelos possuem finalidade informativa e educacional e podem ser copiados e ajustados conforme o protocolo técnico da sua equipe e as normas vigentes do seu conselho profissional (CRP, CRFa, CREFITO). Para termos jurídicos específicos, recomenda-se validação final por assessoria jurídica.',
    },
    {
        question: 'Como funciona o preenchimento desses modelos dentro do CliniGo?',
        answer:
            'No CliniGo os registros SOAP, os planos ABA/ESDM com Modo Tatame Offline-First (IndexedDB), cronômetro monotônico, linhas de fase (LB/INT/MAN/GEN) e ficha rápida ABC (15s), os 7 protocolos nativos (406 marcos) com Gerador Assistido de PEI via CliniGo IA, os relatórios de renovação em 1 clique e os termos eletrônicos LGPD (Lei 14.063/2020) funcionam integrados ao prontuário sob sigilo RBAC/RLS.',
    },
    {
        question: 'O prontuário eletrônico ajuda a cumprir a Resolução CFP 01/2009 e a LGPD?',
        answer:
            'Sim, desde que o sistema isole o acesso às evoluções diretamente no servidor e no banco de dados (impedindo leitura por perfis não autorizados), registre autoria e data/hora de cada evolução e garanta guarda segura dos dados sensíveis de saúde.',
    },
]

const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
        {
            '@type': 'BreadcrumbList',
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Início', item: 'https://clinigo.app' },
                { '@type': 'ListItem', position: 2, name: 'Ferramentas', item: 'https://clinigo.app/ferramentas' },
                {
                    '@type': 'ListItem',
                    position: 3,
                    name: 'Modelos de Prontuário e LGPD',
                    item: 'https://clinigo.app/ferramentas/modelos-prontuario-terapia',
                },
            ],
        },
        {
            '@type': 'FAQPage',
            mainEntity: FAQS.map((faq) => ({
                '@type': 'Question',
                name: faq.question,
                acceptedAnswer: { '@type': 'Answer', text: faq.answer },
            })),
        },
    ],
}

export default function ModelosProntuarioPage() {
    return (
        <EditorialShell>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
            />
            <main className="flex-1">
                <section className="py-12 sm:py-16 px-5 sm:px-8 border-b border-[#E6E8E5]">
                    <div className="max-w-5xl mx-auto">
                        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-xs text-[#4B5B56]">
                            <Link href="/" className="hover:text-[#0F1F1B] transition-colors">
                                Início
                            </Link>
                            <span aria-hidden="true">/</span>
                            <Link href="/ferramentas" className="hover:text-[#0F1F1B] transition-colors">
                                Ferramentas
                            </Link>
                            <span aria-hidden="true">/</span>
                            <span className="text-[#0F1F1B] font-medium">Modelos de Prontuário</span>
                        </nav>

                        <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#155E4B] mb-3">
                            BIBLIOTECA GRATUITA · COPIAR EM 1 CLIQUE
                        </p>
                        <h1 className="text-3xl sm:text-5xl font-semibold text-[#0F1F1B] tracking-tight leading-[1.08] mb-4 max-w-4xl">
                            Modelos prontos de{' '}
                            <span className="font-serif-accent text-[#155E4B] font-normal">
                                Prontuário SOAP, ABA, TISS
                            </span>{' '}
                            e Termo LGPD.
                        </h1>
                        <p className="text-base sm:text-lg text-[#4B5B56] max-w-3xl leading-relaxed mb-10">
                            Estruturas objetivas prontas para copiar e aplicar na rotina de Psicologia, ABA, Modelo Denver (ESDM), Fonoaudiologia, Terapia Ocupacional, Psicopedagogia e Fisioterapia — incluindo Fases (LB/INT/MAN/GEN), Cronômetro de Duração, Ficha Comportamental ABC e o fluxo contínuo Avaliação → PEI → Plano de Sessão.
                        </p>

                        <ClinicalTemplatesLibrary />
                    </div>
                </section>

                <section className="py-14 px-5 sm:px-8 bg-white">
                    <div className="max-w-4xl mx-auto">
                        <h2 className="text-2xl font-semibold text-[#0F1F1B] mb-6">
                            Perguntas frequentes sobre documentação clínica
                        </h2>
                        <div className="space-y-3 mb-8">
                            {FAQS.map((faq, idx) => (
                                <details
                                    key={faq.question}
                                    open={idx === 0}
                                    className="group bg-[#FAFAF8] border border-[#E6E8E5] rounded-xl overflow-hidden"
                                >
                                    <summary className="list-none cursor-pointer px-5 py-4 min-h-[52px] flex items-center justify-between gap-4 text-sm sm:text-base font-semibold text-[#0F1F1B] hover:bg-[#F2F5F3] transition-colors">
                                        <span>{faq.question}</span>
                                        <ChevronDown className="w-4 h-4 text-[#155E4B] shrink-0 transition-transform group-open:rotate-180" />
                                    </summary>
                                    <div className="px-5 pb-5 pt-1 text-sm text-[#4B5B56] leading-relaxed border-t border-[#E6E8E5]/60">
                                        {faq.answer}
                                    </div>
                                </details>
                            ))}
                        </div>

                        <Link
                            href="/ferramentas"
                            className="inline-flex items-center gap-2 text-sm font-medium text-[#155E4B] hover:text-[#0F493A] min-h-[44px]"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            Ver todas as ferramentas gratuitas
                        </Link>
                    </div>
                </section>
            </main>
        </EditorialShell>
    )
}
