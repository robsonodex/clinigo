import type { Metadata } from 'next'

export const metadata: Metadata = {
    title: 'Blog Técnico para Clínicas de Terapias Multidisciplinares',
    description:
        'Artigos e guias práticos sobre gestão de clínicas de terapias: agenda recorrente e co-terapia, planos ABA, sigilo clínico LGPD/RBAC, faturamento TISS ANS, biometria facial e repasse por profissional.',
    alternates: {
        canonical: 'https://clinigo.app/blog',
    },
    openGraph: {
        title: 'Blog Técnico | CliniGo para Clínicas de Terapias',
        description:
            'Guias práticos sobre agenda recorrente, ABA, Psicologia, Fonoaudiologia, TO, faturamento TISS, LGPD e gestão de repasses.',
        url: 'https://clinigo.app/blog',
        siteName: 'CliniGo',
        type: 'website',
        locale: 'pt_BR',
    },
}

const blogJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: 'Blog Técnico CliniGo — Gestão para Clínicas de Terapias',
    url: 'https://clinigo.app/blog',
    inLanguage: 'pt-BR',
    description:
        'Guias práticos e aprofundados sobre agenda recorrente, terapia ABA, Modelo Denver ESDM, sigilo CRP/LGPD, faturamento TISS sem glosas e repasse por profissional.',
    publisher: {
        '@type': 'Organization',
        name: 'CliniGo',
        url: 'https://clinigo.app',
    },
}

export default function BlogLayout({ children }: { children: React.ReactNode }) {
    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(blogJsonLd) }}
            />
            {children}
        </>
    )
}

