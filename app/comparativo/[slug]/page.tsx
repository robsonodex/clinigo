import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowRight, Calculator, Check, ChevronDown, Minus, Shield } from 'lucide-react'
import { EditorialShell } from '@/components/marketing/EditorialShell'
import { COMPARISONS_DATA, getComparisonBySlug } from '@/lib/seo/comparisons-data'
import { WHATSAPP_URL } from '@/components/preview-home/content'

interface PageProps {
    params: Promise<{ slug: string }>
}

export const dynamicParams = false

export function generateStaticParams() {
    return COMPARISONS_DATA.map((item) => ({ slug: item.slug }))
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const { slug } = await params
    const item = getComparisonBySlug(slug)
    if (!item) {
        return { title: 'Comparativo não encontrado' }
    }

    const url = `https://clinigo.app/comparativo/${item.slug}`

    return {
        title: item.seoTitle,
        description: item.seoDescription,
        keywords: item.keywords,
        alternates: {
            canonical: url,
        },
        openGraph: {
            title: `${item.seoTitle} | CliniGo`,
            description: item.seoDescription,
            url,
            siteName: 'CliniGo',
            type: 'article',
            locale: 'pt_BR',
        },
        twitter: {
            card: 'summary_large_image',
            title: `${item.seoTitle} | CliniGo`,
            description: item.seoDescription,
        },
    }
}

export default async function ComparisonDetailPage({ params }: PageProps) {
    const { slug } = await params
    const item = getComparisonBySlug(slug)
    if (!item) notFound()

    const url = `https://clinigo.app/comparativo/${item.slug}`
    const otherComparisons = COMPARISONS_DATA.filter((c) => c.slug !== item.slug)

    const jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'BreadcrumbList',
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'Início', item: 'https://clinigo.app' },
                    { '@type': 'ListItem', position: 2, name: 'Comparativo Técnico', item: 'https://clinigo.app/comparativo' },
                    { '@type': 'ListItem', position: 3, name: item.shortLabel, item: url },
                ],
            },
            {
                '@type': 'WebPage',
                name: item.seoTitle,
                description: item.seoDescription,
                url,
                inLanguage: 'pt-BR',
                datePublished: item.isoDate,
                dateModified: item.isoDate,
                publisher: {
                    '@type': 'Organization',
                    name: 'CliniGo',
                    url: 'https://clinigo.app',
                },
            },
            {
                '@type': 'FAQPage',
                mainEntity: item.faqs.map((faq) => ({
                    '@type': 'Question',
                    name: faq.question,
                    acceptedAnswer: {
                        '@type': 'Answer',
                        text: faq.answer,
                    },
                })),
            },
        ],
    }

    return (
        <EditorialShell>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
            />
            <main className="flex-1">
                {/* Hero */}
                <section className="py-12 sm:py-16 px-5 sm:px-8 border-b border-[#E6E8E5]">
                    <div className="max-w-5xl mx-auto">
                        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-xs text-[#4B5B56]">
                            <Link href="/" className="hover:text-[#0F1F1B] transition-colors">
                                Início
                            </Link>
                            <span aria-hidden="true">/</span>
                            <Link href="/comparativo" className="hover:text-[#0F1F1B] transition-colors">
                                Comparativo Técnico
                            </Link>
                            <span aria-hidden="true">/</span>
                            <span className="text-[#0F1F1B] font-medium">{item.shortLabel}</span>
                        </nav>

                        <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#155E4B] mb-3">
                            {item.eyebrow}
                        </p>
                        <h1 className="text-3xl sm:text-5xl font-semibold text-[#0F1F1B] tracking-tight leading-[1.08] mb-5 max-w-4xl">
                            {item.h1Lead}{' '}
                            <span className="font-serif-accent text-[#155E4B] font-normal">
                                {item.h1Accent}
                            </span>{' '}
                            {item.h1End}
                        </h1>
                        <p className="text-base sm:text-lg text-[#4B5B56] max-w-3xl leading-relaxed mb-8">
                            {item.subtitle}
                        </p>

                        {/* Answer-First Summary */}
                        <div className="bg-white border border-[#E6E8E5] border-l-4 border-l-[#155E4B] rounded-xl p-5 sm:p-6 mb-8">
                            <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#155E4B] mb-2">
                                RESPOSTA DIRETA
                            </p>
                            <p className="text-sm sm:text-base text-[#0F1F1B] leading-relaxed">
                                {item.directAnswer}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <Link
                                href="/trial"
                                className="min-h-[44px] px-5 rounded-md bg-[#155E4B] hover:bg-[#0F493A] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
                            >
                                Testar CliniGo grátis por 7 dias
                                <ArrowRight className="w-4 h-4" />
                            </Link>
                            <Link
                                href="/planos"
                                className="min-h-[44px] px-5 rounded-md border border-[#E6E8E5] bg-white hover:bg-[#F2F5F3] text-[#0F1F1B] text-sm font-medium inline-flex items-center transition-colors"
                            >
                                Ver planos e preços
                            </Link>
                        </div>
                    </div>
                </section>

                {/* Quando cada escolha faz sentido */}
                <section className="py-12 sm:py-14 px-5 sm:px-8 bg-[#FAFAF8] border-b border-[#E6E8E5]">
                    <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="bg-white border border-[#E6E8E5] rounded-xl p-6">
                            <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4B5B56] mb-2">
                                ANÁLISE IMPARCIAL · {item.competitorName.toUpperCase()}
                            </p>
                            <h2 className="text-lg font-semibold text-[#0F1F1B] mb-4">
                                {item.whenCompetitorFitsTitle}
                            </h2>
                            <ul className="space-y-3 text-sm text-[#4B5B56] leading-relaxed">
                                {item.whenCompetitorFits.map((point) => (
                                    <li key={point} className="flex items-start gap-2.5">
                                        <Minus className="w-4 h-4 text-[#4B5B56]/70 shrink-0 mt-0.5" />
                                        <span>{point}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="bg-white border border-[#155E4B]/30 rounded-xl p-6">
                            <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#155E4B] mb-2">
                                ARQUITETURA ESPECIALIZADA · CLINIGO
                            </p>
                            <h2 className="text-lg font-semibold text-[#0F1F1B] mb-4">
                                {item.whenClinigoFitsTitle}
                            </h2>
                            <ul className="space-y-3 text-sm text-[#0F1F1B] leading-relaxed">
                                {item.whenClinigoFits.map((point) => (
                                    <li key={point} className="flex items-start gap-2.5">
                                        <Check className="w-4 h-4 text-[#155E4B] shrink-0 mt-0.5" strokeWidth={2.25} />
                                        <span>{point}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </section>

                {/* Matriz Comparativa */}
                <section className="py-14 px-5 sm:px-8 bg-white border-b border-[#E6E8E5]">
                    <div className="max-w-5xl mx-auto">
                        <div className="mb-7">
                            <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#155E4B] mb-2">
                                MATRIZ PONTO A PONTO
                            </p>
                            <h2 className="text-2xl sm:text-3xl font-semibold text-[#0F1F1B] tracking-tight">
                                {item.matrixTitle}
                            </h2>
                        </div>

                        <div className="overflow-x-auto border border-[#E6E8E5] rounded-xl">
                            <table className="w-full text-left border-collapse min-w-[680px]">
                                <thead>
                                    <tr className="bg-[#FAFAF8] border-b border-[#E6E8E5]">
                                        <th className="py-4 px-4 text-xs font-tech-mono uppercase tracking-[0.1em] text-[#4B5B56] w-[28%]">
                                            Critério
                                        </th>
                                        <th className="py-4 px-4 text-xs font-tech-mono uppercase tracking-[0.1em] text-[#4B5B56] w-[32%]">
                                            {item.competitorName}
                                        </th>
                                        <th className="py-4 px-4 text-xs font-tech-mono uppercase tracking-[0.1em] text-[#114D3E] bg-[#E6F2EE]/60 w-[40%]">
                                            CliniGo
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#E6E8E5] text-sm">
                                    {item.matrix.map((row) => (
                                        <tr key={row.criterion}>
                                            <td className="py-4 px-4 font-semibold text-[#0F1F1B] align-top">
                                                {row.criterion}
                                            </td>
                                            <td className="py-4 px-4 text-[#4B5B56] align-top leading-relaxed">
                                                {row.competitor}
                                            </td>
                                            <td className="py-4 px-4 text-[#0F1F1B] bg-[#E6F2EE]/25 align-top leading-relaxed font-medium">
                                                <span className="inline-flex items-start gap-2">
                                                    <Check className="w-4 h-4 text-[#155E4B] shrink-0 mt-0.5" strokeWidth={2.25} />
                                                    <span>{row.clinigo}</span>
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </section>

                {/* Roteiro de Migração + Ferramenta */}
                <section className="py-14 px-5 sm:px-8 border-b border-[#E6E8E5]">
                    <div className="max-w-5xl mx-auto">
                        <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#155E4B] mb-2">
                            TRANSIÇÃO SEGURA SEM PARAR ATENDIMENTOS
                        </p>
                        <h2 className="text-2xl font-semibold text-[#0F1F1B] mb-6">
                            Como avaliar e migrar sua clínica em 4 passos
                        </h2>

                        <ol className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
                            {item.migrationSteps.map((step, index) => (
                                <li
                                    key={step}
                                    className="bg-white border border-[#E6E8E5] rounded-xl p-5 flex items-start gap-3.5"
                                >
                                    <span className="w-7 h-7 rounded-md bg-[#E6F2EE] text-[#114D3E] font-tech-mono text-xs font-semibold flex items-center justify-center shrink-0">
                                        0{index + 1}
                                    </span>
                                    <p className="text-sm text-[#0F1F1B] leading-relaxed">{step}</p>
                                </li>
                            ))}
                        </ol>

                        <div className="bg-white border border-[#E6E8E5] rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                            <div className="flex items-start gap-3">
                                <div className="w-10 h-10 rounded-lg bg-[#E6F2EE] text-[#155E4B] flex items-center justify-center shrink-0">
                                    <Calculator className="w-5 h-5" />
                                </div>
                                <div>
                                    <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#155E4B] mb-1">
                                        FERRAMENTA GRATUITA
                                    </p>
                                    <p className="text-sm sm:text-base font-semibold text-[#0F1F1B]">
                                        {item.relatedToolLabel}
                                    </p>
                                </div>
                            </div>
                            <Link
                                href={item.relatedToolHref}
                                className="min-h-[44px] px-4 rounded-md border border-[#155E4B] text-[#155E4B] hover:bg-[#155E4B] hover:text-white text-sm font-medium inline-flex items-center gap-2 transition-colors shrink-0"
                            >
                                Abrir ferramenta
                                <ArrowRight className="w-4 h-4" />
                            </Link>
                        </div>
                    </div>
                </section>

                {/* Links Relacionados */}
                <section className="py-12 px-5 sm:px-8 bg-white border-b border-[#E6E8E5]">
                    <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div>
                            <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#155E4B] mb-3">
                                SOLUÇÕES RELACIONADAS
                            </p>
                            <div className="space-y-2.5">
                                {item.relatedSolutions.map((sol) => (
                                    <Link
                                        key={sol.slug}
                                        href={`/solucoes/${sol.slug}`}
                                        className="min-h-[48px] px-4 py-2.5 rounded-lg border border-[#E6E8E5] hover:border-[#155E4B] bg-[#FAFAF8] flex items-center justify-between text-sm font-medium text-[#0F1F1B] transition-colors"
                                    >
                                        <span>{sol.label}</span>
                                        <ArrowRight className="w-4 h-4 text-[#155E4B]" />
                                    </Link>
                                ))}
                            </div>
                        </div>

                        <div>
                            <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#155E4B] mb-3">
                                {otherComparisons.length > 0 ? 'OUTROS COMPARATIVOS TÉCNICOS' : 'RECURSOS COMPLEMENTARES'}
                            </p>
                            <div className="space-y-2.5">
                                {otherComparisons.length > 0 ? (
                                    otherComparisons.map((comp) => (
                                        <Link
                                            key={comp.slug}
                                            href={`/comparativo/${comp.slug}`}
                                            className="min-h-[48px] px-4 py-2.5 rounded-lg border border-[#E6E8E5] hover:border-[#155E4B] bg-[#FAFAF8] flex items-center justify-between text-sm font-medium text-[#0F1F1B] transition-colors"
                                        >
                                            <span>{comp.shortLabel}</span>
                                            <ArrowRight className="w-4 h-4 text-[#155E4B]" />
                                        </Link>
                                    ))
                                ) : (
                                    <>
                                        <Link
                                            href="/comparativo"
                                            className="min-h-[48px] px-4 py-2.5 rounded-lg border border-[#E6E8E5] hover:border-[#155E4B] bg-[#FAFAF8] flex items-center justify-between text-sm font-medium text-[#0F1F1B] transition-colors"
                                        >
                                            <span>Matriz completa de 12 critérios</span>
                                            <ArrowRight className="w-4 h-4 text-[#155E4B]" />
                                        </Link>
                                        <Link
                                            href="/solucoes"
                                            className="min-h-[48px] px-4 py-2.5 rounded-lg border border-[#E6E8E5] hover:border-[#155E4B] bg-[#FAFAF8] flex items-center justify-between text-sm font-medium text-[#0F1F1B] transition-colors"
                                        >
                                            <span>Todas as soluções por especialidade</span>
                                            <ArrowRight className="w-4 h-4 text-[#155E4B]" />
                                        </Link>
                                        <Link
                                            href="/ferramentas"
                                            className="min-h-[48px] px-4 py-2.5 rounded-lg border border-[#E6E8E5] hover:border-[#155E4B] bg-[#FAFAF8] flex items-center justify-between text-sm font-medium text-[#0F1F1B] transition-colors"
                                        >
                                            <span>Calculadoras e modelos gratuitos</span>
                                            <ArrowRight className="w-4 h-4 text-[#155E4B]" />
                                        </Link>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                </section>

                {/* FAQ + CTA */}
                <section className="py-14 px-5 sm:px-8 bg-[#FAFAF8]">
                    <div className="max-w-4xl mx-auto">
                        <p className="font-tech-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#155E4B] mb-2">
                            PERGUNTAS FREQUENTES
                        </p>
                        <h2 className="text-2xl sm:text-3xl font-semibold text-[#0F1F1B] tracking-tight mb-8">
                            Dúvidas sobre {item.shortLabel}
                        </h2>

                        <div className="space-y-3 mb-10">
                            {item.faqs.map((faq, idx) => (
                                <details
                                    key={faq.question}
                                    open={idx === 0}
                                    className="group bg-white border border-[#E6E8E5] rounded-xl overflow-hidden"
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

                        <div className="bg-[#0D1F1B] text-white rounded-xl p-7 sm:p-9 border border-[#1D3831] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 mb-6">
                            <div>
                                <div className="inline-flex items-center gap-2 font-tech-mono text-[11px] uppercase tracking-[0.14em] text-[#9ED3C2] mb-2">
                                    <Shield className="w-4 h-4" />
                                    TESTE REAL SEM CARTÃO
                                </div>
                                <h3 className="text-xl sm:text-2xl font-semibold mb-1.5">
                                    Valide o CliniGo na rotina real da sua clínica
                                </h3>
                                <p className="text-sm text-white/80">
                                    7 dias gratuitos para testar agenda recorrente, prontuário por especialidade, TISS e repasses.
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

                        <Link
                            href="/comparativo"
                            className="inline-flex items-center gap-2 text-sm font-medium text-[#155E4B] hover:text-[#0F493A] min-h-[44px]"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            Voltar ao comparativo geral
                        </Link>
                    </div>
                </section>
            </main>
        </EditorialShell>
    )
}
