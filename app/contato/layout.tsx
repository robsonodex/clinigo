import type { Metadata } from 'next'

export const metadata: Metadata = {
    title: 'Contato, Demonstração e Suporte Técnico',
    description:
        'Fale com a equipe comercial ou suporte técnico do CliniGo por WhatsApp ou e-mail. Tire dúvidas sobre planos, implantação, migração de dados e demonstração para sua clínica de terapias.',
    alternates: {
        canonical: 'https://clinigo.app/contato',
    },
    openGraph: {
        title: 'Contato | CliniGo para Clínicas de Terapias',
        description:
            'Canais diretos do comercial, suporte técnico e DPO/LGPD do CliniGo para clínicas de terapias multidisciplinares.',
        url: 'https://clinigo.app/contato',
        siteName: 'CliniGo',
        type: 'website',
        locale: 'pt_BR',
    },
}

const contatoJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
        {
            '@type': 'BreadcrumbList',
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Início', item: 'https://clinigo.app' },
                { '@type': 'ListItem', position: 2, name: 'Contato', item: 'https://clinigo.app/contato' },
            ],
        },
        {
            '@type': 'ContactPage',
            name: 'Contato e Suporte Técnico CliniGo',
            url: 'https://clinigo.app/contato',
            description:
                'Canais diretos de atendimento comercial, demonstração, suporte técnico operacional e Encarregado de Proteção de Dados (DPO/LGPD) do CliniGo.',
        },
        {
            '@type': 'FAQPage',
            mainEntity: [
                {
                    '@type': 'Question',
                    name: 'Qual o prazo de retorno da equipe comercial e do suporte técnico?',
                    acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'Solicitações enviadas pelo formulário ou e-mail recebem retorno em até 1 dia útil. Clínicas ativas contam com atendimento prioritário pelo WhatsApp oficial para incidentes operacionais.',
                    },
                },
                {
                    '@type': 'Question',
                    name: 'O CliniGo atende clínicas fora do Rio de Janeiro?',
                    acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'Sim. Embora a sede administrativa esteja no Rio de Janeiro, a plataforma em nuvem, a implantação e o suporte técnico atendem clínicas de terapias multidisciplinares em todos os estados do Brasil.',
                    },
                },
                {
                    '@type': 'Question',
                    name: 'Como funciona a implantação e migração de dados de pacientes?',
                    acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'Nossa equipe orienta a configuração inicial de especialidades, salas, grade recorrente, regras de repasse e convênios TISS, além da importação assistida de cadastros de pacientes em planilhas estruturadas.',
                    },
                },
                {
                    '@type': 'Question',
                    name: 'Existe canal específico para solicitações de privacidade e LGPD?',
                    acceptedAnswer: {
                        '@type': 'Answer',
                        text: 'Sim. Requisições relacionadas à proteção de dados, termos de tratamento e auditoria de privacidade são tratadas diretamente pelo Encarregado (DPO) no endereço dpo.lgpd@clinigo.app.',
                    },
                },
            ],
        },
    ],
}

export default function ContatoLayout({ children }: { children: React.ReactNode }) {
    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(contatoJsonLd) }}
            />
            {children}
        </>
    )
}

