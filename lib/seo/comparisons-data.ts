export interface ComparisonMatrixRow {
    criterion: string
    competitor: string
    clinigo: string
}

export interface ComparisonFaq {
    question: string
    answer: string
}

export interface ComparisonItem {
    slug: string
    competitorName: string
    shortLabel: string
    eyebrow: string
    seoTitle: string
    seoDescription: string
    h1Lead: string
    h1Accent: string
    h1End: string
    subtitle: string
    directAnswer: string
    whenCompetitorFitsTitle: string
    whenCompetitorFits: string[]
    whenClinigoFitsTitle: string
    whenClinigoFits: string[]
    matrixTitle: string
    matrix: ComparisonMatrixRow[]
    migrationSteps: string[]
    relatedSolutions: { slug: string; label: string }[]
    relatedToolHref: string
    relatedToolLabel: string
    faqs: ComparisonFaq[]
    keywords: string[]
    isoDate: string
}

export const COMPARISONS_DATA: ComparisonItem[] = [
    {
        slug: 'alternativa-software-medico-para-terapias',
        competitorName: 'Softwares Médicos Genéricos',
        shortLabel: 'Alternativa a Software Médico',
        eyebrow: 'GUIA DE MIGRAÇÃO · TERAPIAS SERIADAS VS. CONSULTA MÉDICA',
        seoTitle: 'Alternativa a Software Médico para Terapias',
        seoDescription:
            'Por que clínicas de Psicologia, ABA, Fono, TO, Psicopedagogia e Fisioterapia travam em softwares médicos genéricos e como migrar para o CliniGo.',
        h1Lead: 'Por que trocar um',
        h1Accent: 'software médico genérico',
        h1End: 'por uma arquitetura de terapias.',
        subtitle:
            'Sistemas projetados para consultas pontuais de 15 minutos quebram diante de sessões seriadas, co-terapia, salas sensoriais, planos longitudinais e glosas TISS de terapias.',
        directAnswer:
            'Softwares médicos tradicionais (focados em receituário, prescrição medicamentosa e consulta avulsa) falham em clínicas de terapias porque bloqueiam co-terapia, ignoram durações reais de 40 a 120 minutos em séries recorrentes, não oferecem Modo Tatame Offline-First, cronômetro, fases clínicas (LB/INT/MAN/GEN), ficha ABC, protocolos de neurodesenvolvimento ou Gerador Assistido de PEI via CliniGo IA com Escudo LGPD, e deixam descoberto o saldo de guias TISS seriadas com biometria facial. O CliniGo unifica toda a clínica de terapias, TISS, repasses e DRE Contábil por assinatura fixa (até 30 licenças por R$ 449/mês).',
        whenCompetitorFitsTitle: 'Quando um software médico tradicional é a ferramenta adequada',
        whenCompetitorFits: [
            'Clínicas estritamente médicas centradas em prescrição eletrônica de medicamentos, pedidos de exames laboratoriais e consultas esporádicas.',
            'Hospitais ou policlínicas sem rotina intensiva de terapias seriadas semanais ou acompanhamento longitudinal multidisciplinar.',
        ],
        whenClinigoFitsTitle: 'Sinais claros de que sua clínica de terapias precisa migrar agora',
        whenClinigoFits: [
            'A recepção usa planilhas paralelas para controlar créditos de reposição, pacotes de sessões ou reserva de Sala Sensorial.',
            'Dois terapeutas não conseguem ser agendados juntos no mesmo horário com o mesmo paciente (bloqueio de co-terapia).',
            'Psicólogos, fonoaudiólogos, terapeutas ocupacionais e psicopedagogos improvisam textos soltos num campo feito para receita médica.',
            'A clínica perde receita todo mês com glosas TISS por falta de prova biométrica, carteirinha vencida ou evolução atrasada.',
        ],
        matrixTitle: 'Onde o software médico trava vs. como o CliniGo resolve',
        matrix: [
            {
                criterion: 'Recorrência e créditos de reposição',
                competitor: 'Consulta avulsa; remarcações quebram a série',
                clinigo: 'Séries recorrentes minuto a minuto com saldo automático de pacotes e reposições',
            },
            {
                criterion: 'Co-terapia e supervisão em sala',
                competitor: 'Erro de conflito de horário para o paciente',
                clinigo: 'Múltiplos profissionais no mesmo atendimento sem bloqueios artificiais',
            },
            {
                criterion: 'Salas sensoriais e equipamentos',
                competitor: 'Sem vínculo entre sala temática e recorrência',
                clinigo: 'Reserva física de Sala Sensorial, AVD e Motora integrada à grade',
            },
            {
                criterion: 'Prontuário clínico, coleta offline e Gerador Assistido de PEI',
                competitor: 'Layout de consulta médica, receita e CID isolado',
                clinigo: '7 especialidades, Modo Tatame Offline (IndexedDB), cronômetro, fases LB/INT/MAN/GEN, ficha ABC, 7 protocolos (406 marcos) e Gerador Assistido de PEI via CliniGo IA',
            },
            {
                criterion: 'Sigilo entre conselhos (CRP, CRFa, CREFITO)',
                competitor: 'Visibilidade aberta para qualquer profissional da clínica',
                clinigo: 'Isolamento rigoroso RBAC + RLS no banco de dados e proteção de sessão única',
            },
            {
                criterion: 'Faturamento TISS de terapias seriadas',
                competitor: 'Desenhado para guia de consulta única',
                clinigo: 'Saldo de sessões por guia, Escudo Anti-Glosa, biometria facial e Dossiê em 1 clique',
            },
            {
                criterion: 'Repasse de equipe multidisciplinar',
                competitor: 'Percentual fixo único que não reflete contratos reais',
                clinigo: 'Regras individuais por profissional, convênio e paciente + extrato transparente',
            },
            {
                criterion: 'Engajamento da família e retenção',
                competitor: 'Apenas lembrete básico de horário',
                clinigo: 'CliniGo Família 2.0 (boletim semanal sem app) + BI de Terapia contra evasão',
            },
        ],
        migrationSteps: [
            'Mapeie quanto sua operação atual perde por mês em glosas TISS e faltas usando nossa calculadora gratuita.',
            'Crie uma conta de teste grátis de 7 dias em clinigo.app/trial sem cartão e recrie a agenda de 1 terapeuta real.',
            'Importe pacientes e convênios via Excel/CSV sem interromper o atendimento na semana de virada.',
            'Ative o Guia de Uso integrado por perfil e passe a operar agenda, prontuário, TISS e repasses em um único fluxo.',
        ],
        relatedSolutions: [
            { slug: 'clinica-multidisciplinar', label: 'Clínica Multidisciplinar' },
            { slug: 'fisioterapia', label: 'Clínica de Fisioterapia' },
            { slug: 'fonoaudiologia', label: 'Fonoaudiologia (CRFa)' },
        ],
        relatedToolHref: '/ferramentas/calculadora-glosas-e-faltas',
        relatedToolLabel: 'Calcular agora quanto o sistema genérico custa em glosas e faltas',
        faqs: [
            {
                question: 'Por que softwares médicos tradicionais voltados a consultas pontuais não bastam para clínicas de terapias?',
                answer:
                    'Porque o modelo de dados deles nasce da consulta médica pontual (1 médico, 1 receita, 1 guia de consulta). Clínicas de terapias precisam de recorrência seriada, co-terapia, salas sensoriais, planos terapêuticos de longo prazo (como ABA/ESDM e PEI), sigilo estrito por conselho e comprovação biométrica vinculada ao TISS seriado.',
            },
            {
                question: 'Quanto tempo leva para migrar de um software médico genérico para o CliniGo?',
                answer:
                    'A maioria das clínicas inicia os testes em minutos via clinigo.app/trial e conclui a importação da base de pacientes via Excel/CSV em poucos dias, com apoio do Guia de Uso integrado filtrado por perfil.',
            },
            {
                question: 'Quais são os planos disponíveis após os 7 dias de teste grátis?',
                answer:
                    'Básico (R$ 149/mês, 1 licença), Avançado (R$ 249/mês, até 5 licenças) e Professional (R$ 449/mês, até 30 licenças com TISS, biometria facial e IA clínica), todos para 1 unidade, com atendimentos ilimitados, vigência contratual de 12 meses e taxa única de implantação.',
            },
        ],
        keywords: [
            'alternativa software medico para clinica de terapias',
            'melhor sistema para clinica de psicologia e terapias',
            'software gestao clinica multidisciplinar terapias',
            'sistema especializado em terapias seriadas',
            'diferenca software medico e sistema para terapias',
        ],
        isoDate: '2026-12-25',
    },
]

export function getComparisonBySlug(slug: string): ComparisonItem | undefined {
    return COMPARISONS_DATA.find((item) => item.slug === slug)
}
