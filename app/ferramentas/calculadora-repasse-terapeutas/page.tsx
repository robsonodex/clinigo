import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react'
import { EditorialShell } from '@/components/marketing/EditorialShell'
import { RepasseSimulator } from '@/components/marketing/tools/RepasseSimulator'

export const metadata: Metadata = {
    title: 'Simulador de Repasse de Terapeutas (Grátis)',
    description:
        'Simule gratuitamente repasses percentuais ou fixos por sessão para Psicologia, ABA, Fonoaudiologia, TO e Fisioterapia e visualize a margem líquida da clínica.',
    alternates: {
        canonical: 'https://clinigo.app/ferramentas/calculadora-repasse-terapeutas',
    },
    keywords: [
        'calculadora de repasse de terapeutas',
        'simulador comissao clinica psicologia',
        'como calcular repasse profissional clinica multidisciplinar',
        'margem liquida clinica de terapias',
    ],
    openGraph: {
        title: 'Simulador de Repasse de Terapeutas (Grátis) | CliniGo',
        description:
            'Monte regras mistas de percentual e valor fixo por profissional e acompanhe em tempo real o total de repasses e a margem da clínica.',
        url: 'https://clinigo.app/ferramentas/calculadora-repasse-terapeutas',
        siteName: 'CliniGo',
        type: 'website',
        locale: 'pt_BR',
    },
}

const FAQS = [
    {
        question: 'Qual modelo de repasse funciona melhor em clínicas multidisciplinares: percentual ou valor fixo?',
        answer:
            'Clínicas maduras costumam combinar os dois modelos: valor fixo por sessão para atendimentos de convênio com tabela reduzida (evitando distorção de margem) e percentual sobre a sessão em atendimentos particulares ou supervisões especializadas.',
    },
    {
        question: 'Como o CliniGo automatiza o fechamento de repasses no dia a dia?',
        answer:
            'No CliniGo você configura regras individuais por profissional, especialidade, convênio e até exceções por paciente específico (overrides). Cada sessão realizada — incluindo atendimentos coletados no Modo Tatame Offline (IndexedDB) com fases LB/INT/MAN/GEN, ficha ABC e assinatura eletrônica — alimenta automaticamente o fechamento mensal, a DRE Contábil e o extrato privado Meu Repasse Ao Vivo do terapeuta.',
    },
    {
        question: 'A simulação salva ou compartilha meus números financeiros?',
        answer:
            'Não. Os cálculos rodam 100% no seu navegador com privacidade total. Você pode copiar o resumo apenas se desejar compartilhar com sócios ou contabilidade.',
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
                    name: 'Simulador de Repasse de Terapeutas',
                    item: 'https://clinigo.app/ferramentas/calculadora-repasse-terapeutas',
                },
            ],
        },
        {
            '@type': 'SoftwareApplication',
            name: 'Simulador Gratuito de Repasse de Terapeutas — CliniGo',
            applicationCategory: 'FinanceApplication',
            operatingSystem: 'Web',
            url: 'https://clinigo.app/ferramentas/calculadora-repasse-terapeutas',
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

export default function SimuladorRepassePage() {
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
                            <span className="text-[#0F1F1B] font-medium">Simulador de Repasse</span>
                        </nav>

                        <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#155E4B] mb-3">
                            FERRAMENTA GRATUITA · CONTROLADORIA E MARGEM
                        </p>
                        <h1 className="text-3xl sm:text-5xl font-semibold text-[#0F1F1B] tracking-tight leading-[1.08] mb-4 max-w-4xl">
                            Simulador de{' '}
                            <span className="font-serif-accent text-[#155E4B] font-normal">
                                Repasse de Terapeutas
                            </span>{' '}
                            e margem líquida.
                        </h1>
                        <p className="text-base sm:text-lg text-[#4B5B56] max-w-3xl leading-relaxed mb-10">
                            Teste cenários de repasse percentual (%) e valor fixo por sessão (R$) entre especialidades da clínica para projetar folha variável, impostos e margem operacional real.
                        </p>

                        <RepasseSimulator />
                    </div>
                </section>

                <section className="py-14 px-5 sm:px-8 bg-white">
                    <div className="max-w-4xl mx-auto">
                        <div className="bg-[#FAFAF8] border border-[#E6E8E5] rounded-xl p-6 mb-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                                <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#155E4B] mb-1">
                                    LEITURA COMPLEMENTAR
                                </p>
                                <p className="text-sm sm:text-base font-semibold text-[#0F1F1B]">
                                    Guia completo: como calcular repasse por profissional sem planilhas
                                </p>
                            </div>
                            <Link
                                href="/blog/repasse-profissional-regras-individuais"
                                className="min-h-[44px] px-4 rounded-md border border-[#155E4B] text-[#155E4B] hover:bg-[#155E4B] hover:text-white text-sm font-medium inline-flex items-center gap-2 transition-colors shrink-0"
                            >
                                Ler artigo
                                <ArrowRight className="w-4 h-4" />
                            </Link>
                        </div>

                        <h2 className="text-2xl font-semibold text-[#0F1F1B] mb-6">
                            Perguntas frequentes sobre repasse de terapeutas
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
