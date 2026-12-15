import type { Metadata } from 'next'

export const metadata: Metadata = {
    title: 'Teste Grátis 7 Dias — Sistema para Clínicas de Terapias',
    description:
        'Teste o CliniGo gratuitamente por 7 dias sem cartão: Modo Tatame Offline, cronômetro, fases LB/INT/MAN/GEN, ficha ABC, 7 protocolos (406 marcos), Gerador de PEI IA, agenda recorrente, TISS e repasse.',
    alternates: {
        canonical: 'https://clinigo.app/trial',
    },
    keywords: [
        'teste grátis sistema clínica de terapias',
        'testar software clínica multidisciplinar',
        'teste grátis sistema ABA modo tatame offline',
        'teste grátis gerador de pei ia lgpd',
        'teste grátis prontuário psicologia e fonoaudiologia',
        'agenda recorrente terapias teste grátis',
        'clinigo trial',
    ],
    openGraph: {
        title: 'Teste Grátis 7 Dias | CliniGo para Clínicas de Terapias',
        description:
            'Avalie na prática a plataforma operacional para clínicas de terapias multidisciplinares por 7 dias sem cartão de crédito.',
        type: 'website',
        url: 'https://clinigo.app/trial',
        siteName: 'CliniGo',
        locale: 'pt_BR',
    },
    robots: {
        index: true,
        follow: true,
    },
}

const trialJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
        {
            '@type': 'BreadcrumbList',
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Início', item: 'https://clinigo.app' },
                { '@type': 'ListItem', position: 2, name: 'Teste Grátis 7 Dias', item: 'https://clinigo.app/trial' },
            ],
        },
        {
            '@type': 'FAQPage',
            mainEntity: [
                {
                    '@type': 'Question',
                    name: 'É necessário cadastrar cartão de crédito para iniciar o teste de 7 dias?',
                    acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'Não. A avaliação de 7 dias é liberada imediatamente após o preenchimento do formulário, sem solicitação de cartão de crédito e sem renovação automática.',
                    },
                },
                {
                    '@type': 'Question',
                    name: 'Quais especialidades e recursos clínicos podem ser avaliados durante o período gratuito?',
                    acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'A clínica pode testar Psicologia, ABA e Neurodesenvolvimento, Modelo Denver (ESDM), Fonoaudiologia, Terapia Ocupacional, Psicopedagogia, Psicomotricidade e Fisioterapia — incluindo Modo Tatame Offline-First (IndexedDB), cronômetro monotônico, fases LB/INT/MAN/GEN, ficha ABC, 7 protocolos nativos (406 marcos), Gerador Assistido de PEI via CliniGo IA e agenda recorrente com co-terapia.',
                    },
                },
                {
                    '@type': 'Question',
                    name: 'Os dados cadastrados durante o teste ficam protegidos pela LGPD?',
                    acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'Sim. Cada conta de avaliação opera em ambiente isolado por clínica no banco de dados (RLS) e controle de acesso por perfil (RBAC), preservando o sigilo de evoluções clínicas.',
                    },
                },
                {
                    '@type': 'Question',
                    name: 'Posso convidar recepção e terapeutas da equipe durante os 7 dias?',
                    acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'Sim. O administrador da clínica pode cadastrar profissionais e recepcionistas com permissões individuais para validar a rotina real de agendamento, atendimento e repasse.',
                    },
                },
                {
                    '@type': 'Question',
                    name: 'O que acontece quando os 7 dias terminam?',
                    acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'Ao final do período de avaliação, o gestor escolhe o plano adequado ao número de licenças da unidade (Básico, Avançado ou Professional) mantendo todo o ambiente já configurado, ou encerra sem cobrança.',
                    },
                },
            ],
        },
    ],
}

export default function TrialLayout({ children }: { children: React.ReactNode }) {
    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(trialJsonLd) }}
            />
            {children}
        </>
    )
}
