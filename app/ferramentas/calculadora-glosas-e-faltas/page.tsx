import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react'
import { EditorialShell } from '@/components/marketing/EditorialShell'
import { GlosasFaltasCalculator } from '@/components/marketing/tools/GlosasFaltasCalculator'

export const metadata: Metadata = {
    title: 'Calculadora de Glosas TISS e Faltas (Grátis)',
    description:
        'Calcule gratuitamente quanto sua clínica de terapias ou fisioterapia perde por mês e por ano com glosas de convênios TISS e faltas não repostas.',
    alternates: {
        canonical: 'https://clinigo.app/ferramentas/calculadora-glosas-e-faltas',
    },
    keywords: [
        'calculadora de glosas tiss',
        'calcular prejuizo glosa convenio clinica',
        'calculadora taxa de faltas clinica terapias',
        'como reduzir glosas tiss fisioterapia aba',
    ],
    openGraph: {
        title: 'Calculadora de Glosas TISS e Faltas (Grátis) | CliniGo',
        description:
            'Simule o impacto financeiro anual de glosas TISS e faltas de pacientes na sua clínica de terapias multidisciplinares.',
        url: 'https://clinigo.app/ferramentas/calculadora-glosas-e-faltas',
        siteName: 'CliniGo',
        type: 'website',
        locale: 'pt_BR',
    },
}

const FAQS = [
    {
        question: 'Como calcular o impacto real das glosas TISS em uma clínica de terapias?',
        answer:
            'Multiplique o total mensal de sessões pelo valor médio da sessão para obter a receita bruta. Aplique o percentual de atendimentos por convênio e, sobre essa parcela, multiplique pela taxa média de glosas (em clínicas sem conferência prévia e sem biometria, costuma variar entre 6% e 12%).',
    },
    {
        question: 'Como o CliniGo ajuda a reduzir glosas TISS e faltas na prática?',
        answer:
            'O CliniGo bloqueia erros antes do envio com o Escudo Anti-Glosa e o Score de Saúde do Lote XML ANS 4.01/4.02, vincula comprovação de presença por biometria facial multi-superfície a cada guia, conecta coleta offline no Modo Tatame (fases LB/INT/MAN/GEN, duração e síntese ABC) ao Relatório de Renovação e ao Dossiê Probatório em 1 clique, e envia lembretes automáticos via WhatsApp com confirmação direta na agenda.',
    },
    {
        question: 'Os dados digitados nesta calculadora são enviados para algum servidor?',
        answer:
            'Não. Todo o cálculo acontece localmente no seu navegador, sem cadastro obrigatório e sem armazenamento dos seus valores.',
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
                    name: 'Calculadora de Glosas TISS e Faltas',
                    item: 'https://clinigo.app/ferramentas/calculadora-glosas-e-faltas',
                },
            ],
        },
        {
            '@type': 'SoftwareApplication',
            name: 'Calculadora Gratuita de Glosas TISS e Faltas — CliniGo',
            applicationCategory: 'BusinessApplication',
            operatingSystem: 'Web',
            url: 'https://clinigo.app/ferramentas/calculadora-glosas-e-faltas',
            offers: {
                '@type': 'Offer',
                price: '0',
                priceCurrency: 'BRL',
            },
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

export default function CalculadoraGlosasPage() {
    return (
        <EditorialShell>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
            />
            <main className="flex-1">
                <section className="py-12 sm:py-16 px-5 sm:px-8 border-b border-[#E6E8E5]">
                    <div className="max-w-6xl mx-auto">
                        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-xs text-[#4B5B56]">
                            <Link href="/" className="hover:text-[#0F1F1B] transition-colors">
                                Início
                            </Link>
                            <span aria-hidden="true">/</span>
                            <Link href="/ferramentas" className="hover:text-[#0F1F1B] transition-colors">
                                Ferramentas
                            </Link>
                            <span aria-hidden="true">/</span>
                            <span className="text-[#0F1F1B] font-medium">Calculadora de Glosas e Faltas</span>
                        </nav>

                        <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#155E4B] mb-3">
                            FERRAMENTA GRATUITA · DIAGNÓSTICO DE RECEITA
                        </p>
                        <h1 className="text-3xl sm:text-5xl font-semibold text-[#0F1F1B] tracking-tight leading-[1.08] mb-4 max-w-4xl">
                            Calculadora de{' '}
                            <span className="font-serif-accent text-[#155E4B] font-normal">
                                Glosas TISS e Faltas
                            </span>{' '}
                            para clínicas de terapias.
                        </h1>
                        <p className="text-base sm:text-lg text-[#4B5B56] max-w-3xl leading-relaxed mb-10">
                            Simule gratuitamente o volume anual de receita comprometido por glosas administrativas de convênios e faltas não repostas na agenda da sua clínica.
                        </p>

                        <GlosasFaltasCalculator />
                    </div>
                </section>

                <section className="py-14 px-5 sm:px-8 bg-white">
                    <div className="max-w-4xl mx-auto">
                        <div className="bg-[#FAFAF8] border border-[#E6E8E5] rounded-xl p-6 mb-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                                <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#155E4B] mb-1">
                                    APROFUNDE O DIAGNÓSTICO
                                </p>
                                <p className="text-sm sm:text-base font-semibold text-[#0F1F1B]">
                                    Conheça o módulo TISS ANS com Escudo Anti-Glosa e Biometria Facial
                                </p>
                            </div>
                            <Link
                                href="/solucoes/faturamento-tiss-terapias"
                                className="min-h-[44px] px-4 rounded-md border border-[#155E4B] text-[#155E4B] hover:bg-[#155E4B] hover:text-white text-sm font-medium inline-flex items-center gap-2 transition-colors shrink-0"
                            >
                                Ver solução TISS
                                <ArrowRight className="w-4 h-4" />
                            </Link>
                        </div>

                        <h2 className="text-2xl font-semibold text-[#0F1F1B] mb-6">
                            Perguntas frequentes sobre o cálculo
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
