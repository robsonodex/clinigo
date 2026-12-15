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
        slug: 'clinigo-vs-psicomanager',
        competitorName: 'PsicoManager',
        shortLabel: 'CliniGo vs PsicoManager',
        eyebrow: 'COMPARATIVO TÉCNICO · PSICOLOGIA E CLÍNICAS MULTIDISCIPLINARES',
        seoTitle: 'CliniGo vs PsicoManager: Qual escolher em 2026',
        seoDescription:
            'Compare CliniGo e PsicoManager em prontuário CRP, agenda recorrente, ABA, faturamento TISS, biometria facial, repasses e escala multidisciplinar.',
        h1Lead: 'CliniGo vs PsicoManager:',
        h1Accent: 'qual sistema escolher',
        h1End: 'para Psicologia e terapias.',
        subtitle:
            'Análise técnica transparente entre uma plataforma voltada à psicologia individual e uma arquitetura construída para psicólogos e clínicas multidisciplinares em crescimento.',
        directAnswer:
            'O PsicoManager é uma ferramenta conhecida por psicólogos com rotina individual de consultório. O CliniGo é a alternativa mais indicada tanto para psicólogos autônomos que buscam prontuário SOAP com sigilo no servidor e teleconsulta WebRTC nativa (a partir de R$ 149/mês) quanto para clínicas que operam equipe multidisciplinar (Psicologia, ABA, Fonoaudiologia, TO, Psicopedagogia, Psicomotricidade e Fisioterapia), co-terapia, salas sensoriais, faturamento TISS ANS e repasse por profissional.',
        whenCompetitorFitsTitle: 'Quando uma ferramenta focada apenas em psicologia individual pode atender',
        whenCompetitorFits: [
            'Consultório exclusivamente individual de psicologia que nunca pretende incorporar outras especialidades terapêuticas.',
            'Operações sem convênios TISS seriados, sem necessidade de biometria facial ou sem reservas de salas temáticas compartilhadas.',
            'Equipes que já possuem fluxos simples consolidados e não utilizam protocolos de neurodesenvolvimento (ABA ou Modelo Denver ESDM).',
        ],
        whenClinigoFitsTitle: 'Quando o CliniGo entrega superioridade operacional e clínica',
        whenClinigoFits: [
            'Clínicas de Psicologia em expansão para equipe multidisciplinar (Fonoaudiologia, Terapia Ocupacional, Psicopedagogia, Psicomotricidade e Fisioterapia).',
            'Clínicas de neurodesenvolvimento que precisam de Modo Tatame Offline-First (IndexedDB), cronômetro monotônico, fases (LB/INT/MAN/GEN), ficha ABC, 7 protocolos nativos (406 marcos) e Gerador Assistido de PEI via CliniGo IA.',
            'Operações com alto volume de convênios que dependem de faturamento TISS ANS 4.01/4.02, Biometria Facial, Dossiê Anti-Glosa em 1 clique e Carta ANS IA.',
            'Gestores que precisam calcular repasses individuais por profissional/paciente e acompanhar DRE Contábil por assinatura fixa (até 30 licenças por R$ 449/mês).',
        ],
        matrixTitle: 'Comparativo direto por critério clínico e operacional',
        matrix: [
            {
                criterion: 'Foco arquitetural',
                competitor: 'Consultório de psicologia',
                clinigo: 'Consultório de psicologia e clínicas de terapias multidisciplinares',
            },
            {
                criterion: 'Prontuário e sigilo CRP/LGPD',
                competitor: 'Prontuário voltado à psicologia',
                clinigo: 'Workspaces por conselho (CRP, CRFa, CREFITO) com isolamento RBAC + RLS no banco',
            },
            {
                criterion: 'ABA, 7 protocolos nativos e Gerador de PEI IA',
                competitor: 'Não é o foco nativo da plataforma',
                clinigo: 'Modo Tatame Offline (IndexedDB), cronômetro, fases LB/INT/MAN/GEN, ficha ABC, 7 protocolos (406 marcos + CSV) e Gerador de PEI IA (LGPD)',
            },
            {
                criterion: 'Agenda recorrente e co-terapia',
                competitor: 'Agenda de consultas tradicionais',
                clinigo: 'Séries minuto a minuto, co-terapia com dois terapeutas e reserva de salas sensoriais',
            },
            {
                criterion: 'Faturamento TISS ANS e glosas',
                competitor: 'Foco predominante em atendimentos particulares',
                clinigo: 'TISS ANS 4.01/4.02 completo, Escudo Anti-Glosa, Score de Lote e Dossiê em 1 clique',
            },
            {
                criterion: 'Comprovação de presença biométrica',
                competitor: 'Confirmação manual ou assinatura tradicional',
                clinigo: 'Biometria facial multi-superfície (totem, sala, webcam ou celular) ligada ao TISS',
            },
            {
                criterion: 'Teleconsulta e comunicação familiar',
                competitor: 'Recursos focados na sessão de psicologia',
                clinigo: 'Teleconsulta WebRTC nativa + CliniGo Família 2.0 (boletim semanal sem app)',
            },
            {
                criterion: 'Preços transparentes e escala',
                competitor: 'Planos dimensionados para psicologia',
                clinigo: 'Básico R$ 149/mês (1 lic.), Avançado R$ 249/mês (5 lic.), Professional R$ 449/mês (30 lic.)',
            },
        ],
        migrationSteps: [
            'Crie uma conta de teste gratuito de 7 dias sem cartão em clinigo.app/trial e valide o fluxo de Psicologia com casos fictícios ou reais.',
            'Exporte seus cadastros de pacientes e profissionais em planilha Excel/CSV (importação em lote nativa a partir do plano Avançado).',
            'Configure os perfis de acesso RBAC/RLS para separar recepção, psicólogos e coordenação com sigilo real no banco de dados.',
            'Utilize o Guia de Uso integrado filtrado por perfil para ativar a rotina da equipe sem parar os atendimentos.',
        ],
        relatedSolutions: [
            { slug: 'consultorio-psicologia', label: 'Consultório de Psicologia' },
            { slug: 'psicologia', label: 'Clínica de Psicologia (CRP)' },
            { slug: 'clinica-multidisciplinar', label: 'Clínica Multidisciplinar' },
        ],
        relatedToolHref: '/ferramentas/modelos-prontuario-terapia',
        relatedToolLabel: 'Copiar modelos gratuitos de Evolução SOAP (CRP) e Termo LGPD',
        faqs: [
            {
                question: 'Um psicólogo autônomo consegue começar no CliniGo sem pagar por módulos de clínica grande?',
                answer:
                    'Sim. O plano Básico custa R$ 149/mês para 1 licença (1 unidade), com pacientes e atendimentos ilimitados, prontuário SOAP com sigilo CRP/LGPD, teleconsulta WebRTC nativa, agenda recorrente e assinatura eletrônica de termos. A assinatura segue vigência contratual de 12 meses com taxa única de implantação.',
            },
            {
                question: 'Se meu consultório de psicologia virar uma clínica multidisciplinar, preciso migrar de sistema?',
                answer:
                    'Não. Basta fazer o upgrade de plano dentro da mesma conta do CliniGo (Avançado até 5 licenças ou Professional até 30 licenças) para ativar workspaces de Fonoaudiologia, ABA, TO, Psicopedagogia, repasses por profissional e faturamento TISS.',
            },
            {
                question: 'Posso testar o CliniGo antes de decidir a migração?',
                answer:
                    'Sim. Você tem 7 dias de avaliação gratuita sem cartão de crédito em clinigo.app/trial para testar agenda, prontuário SOAP, teleconsulta e relatórios.',
            },
        ],
        keywords: [
            'clinigo vs psicomanager',
            'alternativa ao psicomanager',
            'psicomanager ou clinigo',
            'melhor sistema para clínica de psicologia multidisciplinar',
            'software psicologia com tiss e repasse',
        ],
        isoDate: '2026-12-15',
    },
    {
        slug: 'clinigo-vs-bluesmiles',
        competitorName: 'BlueSmiles',
        shortLabel: 'CliniGo vs BlueSmiles',
        eyebrow: 'COMPARATIVO TÉCNICO · CLÍNICAS ABA E NEURODESENVOLVIMENTO',
        seoTitle: 'CliniGo vs BlueSmiles: Clínicas ABA e Terapias',
        seoDescription:
            'Compare CliniGo e BlueSmiles para clínicas de TEA, ABA e Modelo Denver: coleta no tatame, agenda de co-terapia, TISS ANS, biometria facial e financeiro.',
        h1Lead: 'CliniGo vs BlueSmiles:',
        h1Accent: 'gestão completa para ABA',
        h1End: 'e neurodesenvolvimento.',
        subtitle:
            'Entenda a diferença entre uma ferramenta focada no registro clínico ABA e uma plataforma ponta a ponta que une Modo Tatame, ESDM, agenda multidisciplinar, TISS e DRE.',
        directAnswer:
            'Clínicas de neurodesenvolvimento e TEA frequentemente sofrem quando o registro clínico ABA fica isolado da agenda recorrente, da recepção, do faturamento de convênios TISS e do repasse dos terapeutas. O CliniGo integra em um único ambiente o Modo Tatame Offline-First em IndexedDB (zero PII local), cronômetro monotônico de duração, linhas de mudança de fase (LB/INT/MAN/GEN), ficha rápida ABC (15s), 7 protocolos nativos (406 marcos: Denver ESDM, Operantes Verbais ABA, Autonomia/AVDs, Desenvolvimento 0–6 e mais), Gerador Assistido de PEI via CliniGo IA com Escudo LGPD, biometria facial, TISS ANS 4.01/4.02, Dossiê Anti-Glosa 1-Clique, repasses e DRE Contábil por assinatura fixa (até 30 licenças por R$ 449/mês).',
        whenCompetitorFitsTitle: 'Quando uma ferramenta focada somente em registro ABA pode fazer sentido',
        whenCompetitorFits: [
            'Supervisores ABA independentes que prestam consultoria externa e não administram recepção, agenda de salas ou convênios próprios.',
            'Clínicas que optam por manter dois ou três softwares separados (um para ABA, outro para agenda/recepção e um terceiro para TISS e financeiro).',
        ],
        whenClinigoFitsTitle: 'Quando o CliniGo elimina retrabalho e vazamento de receita na clínica ABA',
        whenClinigoFits: [
            'Clínicas de TEA/neurodesenvolvimento que querem unificar ABA, Modelo Denver (ESDM), Fonoaudiologia, TO, Psicopedagogia e Psicomotricidade com 7 protocolos nativos (406 marcos) e Gerador de PEI IA no mesmo prontuário.',
            'Equipes que precisam do Modo Tatame Offline-First (IndexedDB) mesmo sem Wi-Fi, com cronômetro monotônico, linhas de fase (LB/INT/MAN/GEN) e ficha ABC (15s) alimentando alertas na Mesa de Supervisão.',
            'Clínicas com convênios TISS que precisam vincular cada sessão registrada à biometria facial, ao Escudo Anti-Glosa e ao Dossiê Probatório em 1 clique.',
            'Diretores clínicos que desejam fechar repasses e DRE Contábil por assinatura fixa transparente (até 30 licenças por R$ 449/mês) sem cruzar planilhas manuais.',
        ],
        matrixTitle: 'Comparativo operacional para clínicas de ABA e TEA',
        matrix: [
            {
                criterion: 'Coleta offline, cronômetro, fases e ficha ABC',
                competitor: 'Foco em registro comportamental dependente de conexão ou módulo isolado',
                clinigo: 'Modo Tatame Offline-First (IndexedDB), cronômetro monotônico, linhas de fase (LB/INT/MAN/GEN), ficha ABC (15s) e curvas (>=80% x 3)',
            },
            {
                criterion: 'Protocolos de avaliação e Gerador de PEI IA',
                competitor: 'Avaliações separadas ou montagem manual do plano individualizado',
                clinigo: '7 protocolos nativos (406 marcos: Denver ESDM, Operantes ABA, Autonomia/AVDs, 0–6 anos + CSV) e Gerador Assistido de PEI via CliniGo IA (LGPD)',
            },
            {
                criterion: 'Outras especialidades da criança',
                competitor: 'Operação frequentemente separada em outro sistema',
                clinigo: 'Psicologia, Fono, TO, Psicopedagogia, Psicomotricidade e Fisioterapia integradas',
            },
            {
                criterion: 'Agenda recorrente e co-terapia',
                competitor: 'Dependente de gestão externa ou agenda básica',
                clinigo: 'Séries recorrentes minuto a minuto, dupla de terapeutas e reserva de salas sensoriais',
            },
            {
                criterion: 'Comunicação semanal com os pais',
                competitor: 'Envios avulsos ou aplicativo separado',
                clinigo: 'CliniGo Família 2.0 via link temporário sem app, com micro-retorno gravado no prontuário',
            },
            {
                criterion: 'Faturamento TISS ANS e glosas',
                competitor: 'Exige segundo sistema ou digitação manual em portais',
                clinigo: 'TISS ANS 4.01/4.02 nativo, Escudo Anti-Glosa, BI de Perdas e Dossiê em 1 clique',
            },
            {
                criterion: 'Comprovação biométrica de presença',
                competitor: 'Assinatura física ou controle paralelo',
                clinigo: 'Biometria facial multi-superfície vinculada diretamente às guias de convênio',
            },
            {
                criterion: 'Repasse de aplicadores e supervisores',
                competitor: 'Fechamento manual em planilhas',
                clinigo: 'Motor de repasse individual por profissional, convênio e paciente + DRE Gerencial',
            },
            {
                criterion: 'Estrutura de planos',
                competitor: 'Precificação focada em módulo clínico',
                clinigo: 'Tudo incluso: Básico R$ 149, Avançado R$ 249 (5 lic.) e Professional R$ 449 (30 lic.)',
            },
        ],
        migrationSteps: [
            'Ative o teste grátis de 7 dias em clinigo.app/trial e teste o Modo Tatame e o prontuário multidisciplinar com um caso modelo.',
            'Importe sua base de pacientes e terapeutas via Excel/CSV e configure as salas sensoriais e a grade recorrente.',
            'Cadastre os programas ABA/ESDM ativos no plano de sessão para acompanhar curvas automáticas e alertas de reavaliação.',
            'Ative a biometria facial e o fluxo TISS para vincular presença, evolução assinada e faturamento em um único processo.',
        ],
        relatedSolutions: [
            { slug: 'clinica-aba', label: 'Clínica ABA e TEA' },
            { slug: 'modelo-denver-esdm', label: 'Modelo Denver (ESDM)' },
            { slug: 'faturamento-tiss-terapias', label: 'TISS e Biometria Facial' },
        ],
        relatedToolHref: '/ferramentas/calculadora-glosas-e-faltas',
        relatedToolLabel: 'Calcular quanto sua clínica perde por ano com glosas e faltas',
        faqs: [
            {
                question: 'O CliniGo substitui ter um sistema só para ABA e outro para agenda e TISS?',
                answer:
                    'Sim. Toda a operação — da grade recorrente com co-terapia e salas sensoriais até o Modo Tatame ABA/ESDM, CliniGo Família, biometria facial, TISS ANS e repasses — roda de forma integrada no mesmo sistema e banco de dados.',
            },
            {
                question: 'Os terapeutas conseguem registrar tentativas durante a sessão sem atrapalhar a criança?',
                answer:
                    'Sim. O Modo Tatame foi projetado com botões táteis de 1 toque para tablet e celular, alimentando automaticamente os gráficos de evolução e o indicador de domínio (>=80% em 3 sessões consecutivas).',
            },
            {
                question: 'Quantos profissionais posso cadastrar no plano Professional?',
                answer:
                    'O plano Professional custa R$ 449/mês (1 unidade, vigência contratual de 12 meses e taxa única de implantação) e inclui até 30 licenças, faturamento TISS completo, biometria facial e IA clínica. Licenças extras avulsas custam R$ 49,90/mês.',
            },
        ],
        keywords: [
            'clinigo vs bluesmiles',
            'alternativa ao bluesmiles',
            'software clinica aba com tiss',
            'sistema aba e modelo denver esdm',
            'melhor software clinica neurodesenvolvimento tea',
        ],
        isoDate: '2026-12-15',
    },
    {
        slug: 'clinigo-vs-cliniconect',
        competitorName: 'CliniConect',
        shortLabel: 'CliniGo vs CliniConect',
        eyebrow: 'COMPARATIVO TÉCNICO · TERAPIAS MULTIDISCIPLINARES E CONVÊNIOS',
        seoTitle: 'CliniGo vs CliniConect: Terapias e TISS ANS',
        seoDescription:
            'Compare CliniGo e CliniConect em prontuário multidisciplinar, ABA/ESDM, Escudo Anti-Glosa TISS, biometria facial, CliniGo Família, IA LGPD e repasses.',
        h1Lead: 'CliniGo vs CliniConect:',
        h1Accent: 'arquitetura para terapias',
        h1End: 'e blindagem de glosas.',
        subtitle:
            'Compare ponto a ponto o que faz diferença na rotina diária de clínicas multidisciplinares com sessões seriadas, convênios TISS e exigência de sigilo por conselho.',
        directAnswer:
            'Ao comparar sistemas para clínicas multidisciplinares como CliniGo e CliniConect, os maiores diferenciais operacionais aparecem na profundidade clínica e financeira unificada por assinatura fixa (até 30 licenças por R$ 449/mês): o CliniGo reúne Modo Tatame Offline-First em IndexedDB, cronômetro monotônico, linhas de mudança de fase (LB/INT/MAN/GEN), ficha rápida ABC (15s), 7 protocolos nativos (406 marcos + CSV), Gerador Assistido de PEI via CliniGo IA com Escudo LGPD, Escudo Anti-Glosa com Score do Lote TISS ANS 4.01/4.02, biometria facial multi-superfície, Dossiê em 1 clique, repasses e DRE Contábil.',
        whenCompetitorFitsTitle: 'Pontos para observar ao avaliar qualquer plataforma concorrente',
        whenCompetitorFits: [
            'Verifique se o sistema suporta co-terapia real sem acusar conflito de horário quando dois terapeutas atendem o mesmo paciente juntos.',
            'Confirme se o sigilo clínico entre especialidades (Psicologia CRP vs. recepção/outros profissionais) é garantido no banco de dados e não apenas ocultado na tela.',
            'Valide se o custo mensal cresce de forma previsível ao adicionar aplicadores e estagiários ou se cobra por volume de pacientes/guias.',
        ],
        whenClinigoFitsTitle: 'Diferenciais verificáveis do CliniGo na operação diária',
        whenClinigoFits: [
            'Escudo Anti-Glosa e Score de Saúde do Lote TISS antes de transmitir o XML ANS, somados ao Dossiê Probatório em 1 clique para recursos.',
            'Biometria facial multi-superfície (totem da recepção, webcam da sala ou celular) vinculada diretamente à comprovação de presença das terapias seriadas.',
            'CliniGo IA com Escudo LGPD: Estruturador Instantâneo de Evolução, Gerador Assistido de PEI a partir dos 7 protocolos nativos (406 marcos), Tradutor CliniGo Família, Redator em 3 Tons e Carta Técnica ANS com anonimização prévia.',
            'Modo Tatame Offline-First (IndexedDB) com cronômetro monotônico, linhas de mudança de fase (LB/INT/MAN/GEN) e ficha ABC (15s) incluídos nos 3 planos fixos: Básico R$ 149/mês (1 lic.), Avançado R$ 249/mês (até 5 lic.) e Professional R$ 449/mês (até 30 lic.).',
        ],
        matrixTitle: 'Critérios decisivos para clínicas multidisciplinares com convênios',
        matrix: [
            {
                criterion: 'Co-terapia e reserva de salas sensoriais',
                competitor: 'Avaliar limites de dupla alocação e salas temáticas',
                clinigo: 'Nativo na grade recorrente com bloqueio físico de Sala Sensorial, AVD e Motora',
            },
            {
                criterion: 'Prevenção de glosas TISS ANS',
                competitor: 'Geração de guias e lotes padrão',
                clinigo: 'Radar de carteirinhas + Escudo Anti-Glosa + Score de Lote + Dossiê em 1 clique',
            },
            {
                criterion: 'Comprovação biométrica de presença',
                competitor: 'Checar necessidade de hardware dedicado',
                clinigo: 'Biometria facial na webcam, tablet/totem ou celular sem comprar leitor dedicado',
            },
            {
                criterion: 'Protocolos ABA, Modo Tatame Offline, Fases e ABC',
                competitor: 'Prontuário estruturado geral',
                clinigo: 'Modo Tatame Offline (IndexedDB), cronômetro monotônico, fases LB/INT/MAN/GEN, ficha ABC (15s), 7 protocolos (406 marcos) e Gerador de PEI IA',
            },
            {
                criterion: 'Portal de retorno para famílias',
                competitor: 'Envio manual de mensagens ou documentos',
                clinigo: 'CliniGo Família 2.0 via link temporário sem app, com boletim semanal e micro-retorno',
            },
            {
                criterion: 'Inteligência Artificial com LGPD',
                competitor: 'Avaliar presença de escudo de anonimização',
                clinigo: 'CliniGo IA com Escudo LGPD: pseudonimização antes do processamento de linguagem',
            },
            {
                criterion: 'Repasse de terapeutas e controladoria',
                competitor: 'Relatórios básicos de comissão',
                clinigo: 'Regras individuais por terapeuta/convênio/paciente + extrato privado + DRE Gerencial',
            },
            {
                criterion: 'Implantação e treinamento da equipe',
                competitor: 'Dependente de agenda de suporte externo',
                clinigo: 'Guia de Uso integrado filtrado por perfil + importação Excel/CSV + teste grátis 7 dias',
            },
        ],
        migrationSteps: [
            'Abra sua conta de avaliação gratuita de 7 dias em clinigo.app/trial sem cartão de crédito.',
            'Teste na prática a agenda recorrente com co-terapia, o prontuário da sua especialidade e o simulador de repasse.',
            'Importe sua base de pacientes e convênios por planilha Excel/CSV e configure suas regras individuais de repasse.',
            'Acione o Guia de Uso integrado por perfil para alinhar recepção, faturamento e equipe clínica em poucos dias.',
        ],
        relatedSolutions: [
            { slug: 'clinica-multidisciplinar', label: 'Clínica Multidisciplinar' },
            { slug: 'faturamento-tiss-terapias', label: 'TISS e Biometria Facial' },
            { slug: 'psicopedagogia', label: 'Psicopedagogia Clínica' },
        ],
        relatedToolHref: '/ferramentas/calculadora-repasse-terapeutas',
        relatedToolLabel: 'Simular repasse de terapeutas e margem líquida da clínica',
        faqs: [
            {
                question: 'O CliniGo cobra por paciente cadastrado ou por quantidade de guias TISS emitidas?',
                answer:
                    'Não. Todos os planos possuem pacientes, atendimentos e evoluções ilimitados. O módulo TISS completo e a biometria facial fazem parte do plano Professional (R$ 449/mês para até 30 licenças, 1 unidade, contrato de 12 meses e taxa única de implantação).',
            },
            {
                question: 'Como funciona o treinamento da equipe ao migrar para o CliniGo?',
                answer:
                    'O treinamento é feito pelo Guia de Uso interativo integrado diretamente dentro do sistema, filtrado automaticamente pelo perfil de cada colaborador (Recepção, Terapeuta, Faturamento e Diretoria), permitindo consulta imediata sem depender de agenda de aulas ao vivo.',
            },
            {
                question: 'Consigo testar o sistema com minha equipe antes de contratar?',
                answer:
                    'Sim. O teste grátis de 7 dias em clinigo.app/trial é liberado sem cartão de crédito para validação real da rotina da clínica.',
            },
        ],
        keywords: [
            'clinigo vs cliniconect',
            'alternativa ao cliniconect',
            'sistema para clinica multidisciplinar terapias tiss',
            'software gestao clinica terapias biometria facial',
            'comparativo software clinica infantil',
        ],
        isoDate: '2026-12-15',
    },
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
            'Softwares médicos tradicionais (focados em receituário, prescrição medicamentosa e consulta avulsa) falham em clínicas de terapias porque bloqueiam co-terapia, ignoram durações reais de 40 a 120 minutos em séries recorrentes, não oferecem Modo Tatame Offline-First, cronômetro, fases clínicas (LB/INT/MAN/GEN), ficha ABC, protocolos de neurodesenvolvimento ou Gerador de PEI com IA LGPD, e deixam descoberto o saldo de guias TISS seriadas com biometria facial. O CliniGo unifica toda a clínica de terapias, TISS, repasses e DRE Contábil por assinatura fixa (até 30 licenças por R$ 449/mês).',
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
                criterion: 'Prontuário clínico, coleta offline e Gerador de PEI IA',
                competitor: 'Layout de consulta médica, receita e CID isolado',
                clinigo: '7 especialidades, Modo Tatame Offline (IndexedDB), cronômetro, fases LB/INT/MAN/GEN, ficha ABC, 7 protocolos (406 marcos) e Gerador de PEI IA',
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
                question: 'Por que softwares médicos populares (como iClinic, Doctoralia ou Feegow) não bastam para clínicas de terapias?',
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
            'melhor alternativa iclinic para clinica de psicologia e terapias',
            'alternativa feegow para clinica multidisciplinar terapias',
            'sistema especializado em terapias seriadas',
            'diferenca software medico e sistema para terapias',
        ],
        isoDate: '2026-12-15',
    },
]

export function getComparisonBySlug(slug: string): ComparisonItem | undefined {
    return COMPARISONS_DATA.find((item) => item.slug === slug)
}
