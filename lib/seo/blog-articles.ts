import { EXTRA_BLOG_ARTICLES } from './blog-articles-extra'

export type BlogIconKey =
    | 'calendar'
    | 'clipboard'
    | 'lock'
    | 'spreadsheet'
    | 'trending'
    | 'smartphone'
    | 'shield'
    | 'layers'

export interface BlogSection {
    heading: string
    body?: string
    paragraphs?: string[]
    bullets?: string[]
}

export interface BlogComparisonTable {
    title: string
    headers: [string, string, string]
    rows: [string, string, string][]
}

export interface BlogFaq {
    question: string
    answer: string
}

export interface BlogArticle {
    id: string
    title: string
    excerpt: string
    directAnswer: string
    category: string
    date: string
    isoDate: string
    readTime: string
    iconKey: BlogIconKey
    keywords: string[]
    relatedSolutionSlug: string
    relatedToolHref?: string
    relatedToolLabel?: string
    takeaways: string[]
    sections: BlogSection[]
    comparisonTable?: BlogComparisonTable
    faqs: BlogFaq[]
}

const CORE_BLOG_ARTICLES: BlogArticle[] = [
    {
        id: 'agenda-recorrente-co-terapia',
        title: 'Agenda recorrente e co-terapia sem conflitos em clínicas multidisciplinares',
        excerpt:
            'Guia prático para estruturar séries semanais, salas sensoriais compartilhadas, co-terapia e reposições em Psicologia, ABA, Fonoaudiologia e Terapia Ocupacional.',
        directAnswer:
            'Para organizar uma agenda de clínica de terapias sem retrabalho, o sistema precisa suportar séries recorrentes minuto a minuto (40, 45, 50 ou 120 min), permitir co-terapia (dois profissionais no mesmo paciente sem falso conflito), bloquear salas sensoriais físicas automaticamente e registrar créditos de reposição dentro da própria série.',
        category: 'Agenda e Recorrência',
        date: '14 Dez 2026',
        isoDate: '2026-12-14',
        readTime: '9 min',
        iconKey: 'calendar',
        keywords: [
            'agenda recorrente clínica de terapias',
            'co-terapia agenda multidisciplinar',
            'gestão sala sensorial clínica',
            'reposição de sessões terapia',
            'software agenda clínica multidisciplinar',
        ],
        relatedSolutionSlug: 'clinica-multidisciplinar',
        relatedToolHref: '/ferramentas/calculadora-glosas-e-faltas',
        relatedToolLabel: 'Calcular prejuízo com faltas e horários ociosos',
        takeaways: [
            'Substitua grades fixas de 30 minutos por durações reais por modalidade (40, 45, 50 ou 120 min) para eliminar janelas mortas na grade.',
            'Vincule cada sessão recorrente a uma sala física (Sala Sensorial, AVD, Motora) para zerar choques de espaço entre especialidades.',
            'Use co-terapia nativa para sessões conjuntas ou supervisão em sala sem duplicar cadastros nem distorcer o repasse dos terapeutas.',
            'Controle faltas justificadas e créditos de reposição integrados à série para manter saldo real de pacotes e guias de convênio.',
        ],
        sections: [
            {
                heading: 'Por que agendas médicas genéricas quebram em clínicas de terapia',
                paragraphs: [
                    'Em um consultório médico tradicional, o paciente agenda uma consulta avulsa e só retorna meses depois. Já em uma clínica de terapias multidisciplinares ou de neurodesenvolvimento (TEA), uma única criança pode ter de 4 a 20 sessões por semana distribuídas entre Psicologia, ABA, Fonoaudiologia, Terapia Ocupacional, Psicopedagogia e Psicomotricidade.',
                    'Quando a clínica tenta administrar essa grade em softwares médicos genéricos ou planilhas, surgem três gargalos crônicos: blocos rígidos de 30 minutos que deixam lacunas de 15 minutos impossíveis de preencher em sessões de 45 minutos; edição manual de dezenas de datas sempre que ocorre um feriado ou mudança escolar; e ausência total de vínculo entre a agenda e o saldo de sessões contratadas ou autorizadas no convênio.',
                ],
                bullets: [
                    'Sessões de 45 minutos em grade de 30 minutos desperdiçam até 20% da capacidade semanal da sala.',
                    'Feriados e férias escolares exigem edição em lote da série sem apagar o histórico já realizado.',
                    'Remarcações fora de uma série rastreada geram divergência direta no fechamento mensal de repasse.',
                ],
            },
            {
                heading: 'Co-terapia e supervisão em sala sem falso conflito de horário',
                paragraphs: [
                    'Na rotina de intervenção precoce, integração sensorial e reabilitação infantil, é comum que dois profissionais atendam o mesmo paciente simultaneamente — por exemplo, uma fonoaudióloga e uma terapeuta ocupacional em sessão conjunta, ou uma supervisora ABA acompanhando a aplicadora na sala.',
                    'Sistemas não preparados para terapias bloqueiam o segundo agendamento com um erro de conflito de paciente. A equipe acaba improvisando anotações em observações de texto, o que faz a supervisão desaparecer dos indicadores de produção e do cálculo automático de repasse. A solução correta é o suporte nativo à co-terapia: o mesmo paciente pode estar vinculado a dois profissionais no mesmo horário, enquanto o sistema continua impedindo conflitos reais de sala física e de agenda individual de cada terapeuta.',
                ],
            },
            {
                heading: 'Gestão de salas sensoriais, AVD e salas motoras sem sobreposição',
                paragraphs: [
                    'Salas temáticas — como a Sala de Integração Sensorial, a Sala de Atividades de Vida Diária (AVD) e a Sala Motora de Psicomotricidade — são ativos caros e limitados. Se a recepção agenda a terapeuta ocupacional sem travar o recurso físico, duas crianças chegam para a mesma sala no mesmo horário, gerando desgaste com as famílias e improviso clínico.',
                    'Ao cadastrar as salas como recursos vinculados diretamente à série recorrente, o sistema valida simultaneamente três restrições no momento do agendamento: disponibilidade do profissional, disponibilidade do paciente (com exceção controlada para co-terapia) e ocupação real da sala temática.',
                ],
            },
            {
                heading: 'Faltas, créditos de reposição e preenchimento com fila de espera',
                paragraphs: [
                    'Faltas sem aviso prévio são um dos maiores ralos de margem em clínicas multidisciplinares. Quando a confirmação automática via WhatsApp atua 24 a 48 horas antes da sessão, cancelamentos acontecem com tempo hábil para acionar a fila de espera organizada por especialidade e turno.',
                    'Sempre que uma falta justificada gera direito a reposição segundo o contrato da clínica, o crédito deve ficar registrado na própria ficha do paciente e vinculado à série recorrente. Assim, a recepção sabe exatamente quantas reposições estão pendentes e o financeiro remunera exclusivamente sessões efetivamente realizadas.',
                ],
            },
        ],
        comparisonTable: {
            title: 'Comparativo prático: Planilha vs. Agenda Médica Genérica vs. Agenda para Terapias',
            headers: ['Rotina na Clínica', 'Planilha / Software Médico', 'CliniGo (Terapias Seriadas)'],
            rows: [
                ['Duração real (40, 45, 50, 120 min)', 'Blocos rígidos de 30 ou 60 min com tempo ocioso', 'Grade minuto a minuto com séries recorrentes flexíveis'],
                ['Co-terapia e supervisão em sala', 'Bloqueia por conflito ou exige gambiarra em texto', 'Co-terapia nativa contabilizada no repasse de ambos'],
                ['Sala Sensorial e Sala Motora', 'Conflitos descobertos na porta da sala', 'Bloqueio físico automático acoplado à recorrência'],
                ['Reposições e saldo de sessões', 'Contagem manual sujeita a erro e desgaste', 'Crédito de reposição e saldo rastreados na agenda'],
            ],
        },
        faqs: [
            {
                question: 'Como evitar que dois terapeutas reservem a Sala Sensorial no mesmo horário?',
                answer:
                    'Cadastre a Sala Sensorial como recurso físico vinculado à agenda. Em sistemas especializados como o CliniGo, a seleção da sala trava o horário em toda a série recorrente e impede sobreposições automaticamente.',
            },
            {
                question: 'É possível agendar aplicadora ABA e supervisora no mesmo paciente sem conflito?',
                answer:
                    'Sim. O recurso de co-terapia permite vincular mais de um profissional ao mesmo atendimento do paciente, preservando o registro de evolução e o cálculo correto de produção de cada profissional.',
            },
            {
                question: 'O que fazer quando a família altera o turno escolar da criança no meio do semestre?',
                answer:
                    'Com séries recorrentes nativas, basta editar a série a partir da data da mudança sem perder as sessões anteriores já realizadas, assinadas ou faturadas.',
            },
        ],
    },
    {
        id: 'como-escolher-sistema-clinica-aba',
        title: 'Como escolher um sistema para clínica ABA e neurodesenvolvimento (TEA)',
        excerpt:
            'Checklist técnico definitivo para gestores e coordenadores ABA: Modo Tatame Offline (IndexedDB), cronômetro monotônico, fases LB/INT/MAN/GEN, ficha ABC, 7 protocolos (406 marcos), Gerador de PEI IA e biometria facial TISS.',
        directAnswer:
            'O melhor sistema para clínica ABA e autismo (TEA) precisa unir seis pilares em uma única plataforma: Modo Tatame Offline-First (IndexedDB, zero PII local) com cronômetro monotônico, fases clínicas (LB/INT/MAN/GEN) e ficha rápida ABC (15s); catálogo de 7 protocolos nativos (406 marcos: Denver ESDM, Operantes Verbais ABA, Autonomia/AVDs, Desenvolvimento 0–6 + CSV) com Gerador Assistido de PEI via IA LGPD; curvas automáticas (>=80% x 3); co-terapia nativa; boletim familiar sem app; e faturamento TISS com biometria facial.',
        category: 'Prontuário e ABA',
        date: '15 Dez 2026',
        isoDate: '2026-12-15',
        readTime: '10 min',
        iconKey: 'layers',
        keywords: [
            'software aba',
            'sistema aba',
            'sistema para clínica ABA',
            'modo tatame offline aba',
            'registro comportamental abc software aba',
            'gerador de pei aba inteligencia artificial',
            'software para clínica de neurodesenvolvimento',
            'biometria facial TISS terapia ABA',
        ],
        relatedSolutionSlug: 'clinica-aba',
        relatedToolHref: '/ferramentas/modelos-prontuario-terapia',
        relatedToolLabel: 'Baixar modelo gratuito de registro ABA DTT/NET e Ficha ABC',
        takeaways: [
            'Exija Modo Tatame Offline-First (IndexedDB sem PII), cronômetro monotônico imune a bloqueio de tela, fases clínicas (LB/INT/MAN/GEN) e ficha rápida ABC (15s).',
            'Verifique se o software entrega protocolos nativos (Operantes Verbais ABA, Autonomia/AVDs, Desenvolvimento 0–6, Denver ESDM + CSV) e Gerador Assistido de PEI com Escudo LGPD.',
            'Confira curvas automáticas com linhas de mudança de fase (>=80% em 3 sessões) e alertas ABC de alta intensidade (30 dias) na Mesa de Supervisão.',
            'Para clínicas conveniadas, a dupla comprovação de presença por biometria facial vinculada ao lote XML TISS e Dossiê em 1 clique é decisiva contra glosas.',
        ],
        sections: [
            {
                heading: 'A armadilha dos softwares médicos adaptados (e das planilhas de ABA)',
                paragraphs: [
                    'Clínicas de Análise do Comportamento Aplicada (ABA) e centros de neurodesenvolvimento enfrentam um dilema recorrente ao crescer: softwares médicos genéricos não entendem programas de ensino, tentativas discretas (DTT), ensino naturalista (NET) nem hierarquia de dicas; por outro lado, planilhas no Google Sheets viram um caos quando a clínica passa de 15 crianças e 8 aplicadores.',
                    'O resultado dessa fragmentação é previsível: aplicadoras levam fichas em papel para casa e passam a noite digitando evoluções atrasadas; supervisoras só descobrem uma meta estagnada semanas depois; e a clínica perde receita em glosas de operadoras por falta de vínculo entre presença, evolução assinada e guia TISS.',
                ],
            },
            {
                heading: 'Os 5 requisitos clínicos indispensáveis em um software ABA moderno',
                paragraphs: [
                    'Antes de assinar qualquer plataforma para sua clínica de neurodesenvolvimento, valide na prática durante o teste grátis se o sistema resolve estes cinco pontos sem depender de arquivos externos:',
                ],
                bullets: [
                    'Modo Tatame Offline-First (IndexedDB) + Cronômetro Monotônico: botões de 1 toque no tablet ou celular que funcionam mesmo se o Wi-Fi cair (sem gravar PII local), além de cronômetro de duração imune a bloqueio de tela.',
                    'Linhas de Mudança de Fase (LB/INT/MAN/GEN) e Ficha Rápida ABC (15s): marcação visual automática de transição de fase nos gráficos evolutivos, sugestão de promoção (>=80% x 3) e registro ABC (Antecedente, Comportamento, Consequência e Hipótese Funcional) com alertas de alta intensidade na supervisão.',
                    '7 Protocolos Nativos (406 marcos + CSV) e Gerador Assistido de PEI via CliniGo IA: Denver ESDM (80), Operantes Verbais ABA (90), Autonomia/AVDs (96), Desenvolvimento Infantil 0–6 anos (90), Fono, Psico e Psicopedagogia gerando metas de PEI revisáveis sob o Escudo LGPD.',
                    'Engajamento familiar estruturado: envio de conquistas da semana e orientações de generalização em casa (CliniGo Família via link seguro LGPD sem exigir app).',
                    'Relatório de renovação de convênio em 1 clique: consolidação automática das fases, durações, resumo ABC e frequência biométrica para a operadora.',
                ],
            },
            {
                heading: 'Supervisão técnica, calibração e conformidade de evoluções',
                paragraphs: [
                    'Em equipes ABA com vários aplicadores atendendo o mesmo paciente ao longo da semana, a consistência da coleta é fundamental. Um painel de mesa de supervisão permite comparar o desempenho registrado entre diferentes aplicadores, acompanhar o esvanecimento de dicas (prompt fading) e identificar no mesmo dia quais sessões concluídas ainda não têm evolução assinada.',
                    'No lado jurídico e ético, o controle de acesso RBAC/RLS aplicado no servidor garante que a recepção e o financeiro nunca acessem dados clínicos sensíveis, enquanto cada terapeuta vê exclusivamente os pacientes sob sua responsabilidade.',
                ],
            },
            {
                heading: 'Blindagem financeira: TISS ANS + biometria facial + repasse por aplicador',
                paragraphs: [
                    'Uma criança em terapia intensiva ABA pode somar de 40 a 80 sessões por mês no plano de saúde. Uma única divergência na assinatura de presença em papel ou uma guia executada sem saldo disponível gera glosas que comprometem todo o faturamento do mês.',
                    'Ao acoplar o check-in biométrico facial (no totem da recepção, webcam da sala ou celular do responsável) diretamente à guia XML TISS padrão ANS 4.01/4.02 — e ligar o repasse dos terapeutas somente às sessões concluídas e evoluídas — a clínica fecha o mês com previsibilidade total e margem protegida.',
                ],
            },
        ],
        comparisonTable: {
            title: 'Checklist de decisão para clínicas ABA e neurodesenvolvimento',
            headers: ['Requisito Crítico', 'Sistema Genérico + Excel', 'CliniGo (ABA + Multidisciplinar)'],
            rows: [
                ['Coleta offline, cronômetro e ficha ABC', 'Papel na sala ou perda de dados sem Wi-Fi', 'Modo Tatame Offline (IndexedDB), cronômetro monotônico e ficha ABC (15s)'],
                ['Avaliações, PEI e mudança de fase', 'Planilhas manuais de protocolos e gráficos no Excel', '7 protocolos (406 marcos + CSV), Gerador de PEI IA e linhas de fase (LB/INT/MAN/GEN)'],
                ['Comprovação de presença TISS', 'Lista de papel sujeita a rasura e glosa', 'Biometria facial multi-superfície + Dossiê Probatório 1-clique'],
                ['Escala de licenças e preço transparente', 'Cobrança surpresa por profissional ou módulo', 'Avançado (até 5 lic. R$ 249) e Professional (até 30 lic. R$ 449)'],
            ],
        },
        faqs: [
            {
                question: 'Um software ABA também atende Fonoaudiologia, TO, Psicopedagogia e Psicomotricidade?',
                answer:
                    'Muitos softwares focados apenas em ABA deixam as outras especialidades improvisadas. O CliniGo oferece workspaces clínicos dedicados para todas as 7 especialidades multidisciplinares dentro do mesmo prontuário, preservando o sigilo por conselho.',
            },
            {
                question: 'Quanto custa um sistema completo para clínica ABA com TISS e biometria facial?',
                answer:
                    'No CliniGo, o plano Professional custa R$ 449/mês para até 30 licenças na mesma unidade, já incluindo planos ABA, Modo Tatame, Modelo Denver ESDM, faturamento TISS completo, biometria facial multi-superfície, Totem e Painel de TV.',
            },
            {
                question: 'É possível testar o fluxo ABA antes de migrar a clínica?',
                answer:
                    'Sim. Você pode testar gratuitamente por 7 dias sem cartão de crédito em clinigo.app/trial e importar seus cadastros via Excel ou CSV.',
            },
        ],
    },
    {
        id: 'planos-terapeuticos-aba-evolucoes',
        title: 'Planos terapêuticos estruturados e conformidade de evoluções clínicas',
        excerpt:
            'Como padronizar objetivos, fases clínicas (LB/INT/MAN/GEN), cronômetro de duração, ficha ABC, Gerador de PEI via IA e auditoria de evoluções nas 7 especialidades.',
        directAnswer:
            'A conformidade de evoluções clínicas em clínicas de terapias é alcançada combinando 7 protocolos nativos (406 marcos) conectados ao Gerador Assistido de PEI via IA LGPD, planos de sessão com coleta offline (IndexedDB), fases (LB/INT/MAN/GEN), cronômetro e ficha ABC, clonagem rápida da sessão anterior e um radar diário de sessões concluídas sem assinatura.',
        category: 'Prontuário e ABA',
        date: '15 Dez 2026',
        isoDate: '2026-12-15',
        readTime: '8 min',
        iconKey: 'clipboard',
        keywords: [
            'planos terapêuticos ABA',
            'conformidade de evoluções clínicas',
            'prontuário eletrônico por especialidade',
            'assinatura digital CRP CRFa CREFITO',
            'como agilizar evolução clínica terapia',
        ],
        relatedSolutionSlug: 'clinica-aba',
        relatedToolHref: '/ferramentas/modelos-prontuario-terapia',
        relatedToolLabel: 'Acessar modelos gratuitos de evolução clínica',
        takeaways: [
            'Adote estrutura própria por especialidade (ABA, SOAP Psicologia, Fono, TO, Psicopedagogia, Psicomotricidade e Fisioterapia).',
            'Reduza o tempo de registro de 15 minutos para menos de 1 minuto com clonagem de sessão e revisão técnica assistida.',
            'Acompanhe evoluções pendentes em tempo real no Radar Operacional e vincule o repasse à assinatura concluída.',
            'Assine cada registro com número de conselho (CRP, CRFa, CREFITO) e integridade verificável (Lei 14.063/2020).',
        ],
        sections: [
            {
                heading: 'Por que terapeutas atrasam evoluções — e o custo oculto desse atraso',
                paragraphs: [
                    'O acúmulo de evoluções em atraso raramente é falta de comprometimento da equipe; quase sempre é consequência de ferramentas lentas e formulários genéricos que obrigam o profissional a redigir tudo do zero após um dia inteiro de atendimentos intensivos.',
                    'Quando evoluções ficam sem assinar por semanas, a clínica perde precisão clínica nas reavaliações, fica vulnerável em auditorias de operadoras de saúde (glosa técnica por falta de registro da sessão) e enfrenta atritos no fechamento do repasse mensal.',
                ],
            },
            {
                heading: 'Continuidade clínica real entre sessões nas 7 especialidades',
                paragraphs: [
                    'Cada disciplina possui raciocínio e vocabulário próprios. Forçar uma fonoaudióloga ou psicomotricista a usar um formulário médico padrão compromete a qualidade do prontuário. Com planos de sessão estruturados por área, a profissional abre o atendimento já visualizando as metas ativas, o desempenho da sessão anterior e os critérios de progressão.',
                    'O recurso de Clonar Última Sessão (herdando automaticamente a fase clínica LB/INT/MAN/GEN e metas de duração) somado ao Modo Tatame Offline-First em IndexedDB, à ficha rápida ABC e à estruturação assistida com Escudo LGPD permite registrar uma evolução técnica completa, específica e livre de textos genéricos em menos de um minuto, logo após o encerramento da sessão.',
                ],
            },
            {
                heading: 'Auditoria de conformidade pela coordenação sem quebrar o sigilo',
                paragraphs: [
                    'A coordenação técnica e o administrativo precisam saber quais atendimentos concluídos ainda aguardam evolução assinada — mas sem ler o conteúdo sigiloso de sessões de psicoterapia protegido pelo CRP.',
                    'Um painel de conformidade bem arquitetado separa metadados operacionais (status assinado/pendente, prazo e profissional) do conteúdo clínico sigiloso, além de exibir no extrato Meu Repasse Ao Vivo quanto já está liberado e quanto aguarda apenas a assinatura da evolução.',
                ],
            },
        ],
        comparisonTable: {
            title: 'Impacto operacional na rotina de evoluções da clínica',
            headers: ['Indicador', 'Texto Livre Sem Padrão', 'Planos Estruturados + Radar'],
            rows: [
                ['Tempo médio por evolução', '10 a 20 min (muitas vezes fora do expediente)', 'Menos de 60 segundos com clonagem e estrutura'],
                ['Risco de texto genérico (glosa ANS)', 'Alto — facilita glosa técnica na auditoria', 'Baixo — metas, ajuda e conduta documentadas'],
                ['Visibilidade da coordenação', 'Descoberto apenas no fechamento do mês', 'Alerta em tempo real por profissional e paciente'],
            ],
        },
        faqs: [
            {
                question: 'Posso vincular a liberação do repasse do terapeuta à assinatura da evolução?',
                answer:
                    'Sim. No CliniGo, o painel Meu Repasse Ao Vivo mostra claramente para cada profissional o valor já liberado e o valor pendente de evolução assinada, estimulando a entrega em dia sem cobranças desgastantes.',
            },
            {
                question: 'Evoluções assinadas podem ser alteradas depois?',
                answer:
                    'Após a assinatura eletrônica, o registro é bloqueado para preservar integridade probatória, mantendo trilha completa de auditoria e data/hora.',
            },
        ],
    },
    {
        id: 'sigilo-prontuario-crp-crfa-crefito',
        title: 'Sigilo de prontuário para CRP, CRFa e CREFITO em clínicas multidisciplinares',
        excerpt:
            'Como conciliar trabalho em equipe multidisciplinar com o sigilo profissional exigido pelos conselhos de classe e pela LGPD sem travar a recepção.',
        directAnswer:
            'Para respeitar o sigilo exigido por CRP (Resolução CFP 01/2009), CRFa, CREFITO e LGPD (Art. 11) em clínicas multidisciplinares, o prontuário deve separar dados administrativos compartilhados (cadastro e agenda) de evoluções clínicas isoladas por perfil diretamente no servidor e banco de dados (RBAC + RLS), com sessão única auditada.',
        category: 'LGPD e Sigilo',
        date: '08 Dez 2026',
        isoDate: '2026-12-08',
        readTime: '8 min',
        iconKey: 'shield',
        keywords: [
            'sigilo prontuário psicologia CRP',
            'resolução cfp 01 2009 prontuário eletrônico',
            'LGPD clínica multidisciplinar',
            'RBAC RLS prontuário eletrônico',
            'prontuário separado CRP CRFa CREFITO',
        ],
        relatedSolutionSlug: 'psicologia',
        relatedToolHref: '/ferramentas/modelos-prontuario-terapia',
        relatedToolLabel: 'Baixar modelo de Termo LGPD e Evolução SOAP',
        takeaways: [
            'A Resolução CFP 01/2009 e o Art. 11 da LGPD exigem guarda sigilosa e registro documental restrito aos profissionais habilitados.',
            'Cadastro e agenda ficam acessíveis à recepção; evoluções clínicas permanecem isoladas por perfil no servidor (RBAC + RLS).',
            'Anexos sensíveis (laudos, áudios fonoaudiológicos, testes) exigem URLs temporárias assinadas em storage privado.',
            'Sessão única auditada bloqueia compartilhamento de login entre computadores da recepção e salas clínicas.',
        ],
        sections: [
            {
                heading: 'O dilema real do sigilo quando 4 especialistas atendem o mesmo paciente',
                paragraphs: [
                    'Em uma clínica multidisciplinar, o mesmo paciente passa pela recepção, faz psicoterapia semanal, realiza sessões de fonoaudiologia, terapia ocupacional e acompanhamento psicopedagógico. Administrativamente, a ficha cadastral, a carteirinha do convênio e a grade de horários precisam estar integradas para evitar retrabalho.',
                    'Contudo, o Código de Ética Profissional do Psicólogo e a Resolução CFP nº 01/2009 determinam que o registro documental e as anotações de psicoterapia pertencem exclusivamente ao sigilo profissional, não podendo ficar abertos à recepção, ao setor financeiro ou a colegas não autorizados.',
                ],
            },
            {
                heading: 'Por que esconder um botão na tela não garante sigilo jurídico',
                paragraphs: [
                    'Muitos sistemas baratos implementam controle de permissão apenas no front-end (escondendo um menu visualmente), enquanto a API continua devolvendo o prontuário completo caso alguém acesse o link direto ou gere um relatório amplo.',
                    'Na arquitetura segura, o isolamento acontece em duas camadas obrigatórias: RBAC (Role-Based Access Control) nas rotas de servidor e RLS (Row-Level Security) diretamente no banco PostgreSQL. Assim, cada terapeuta consulta exclusivamente seus pacientes e seu extrato individual de produção, enquanto a recepção opera check-in, agenda e pré-cadastro sem nunca receber conteúdo clínico sensível.',
                ],
            },
            {
                heading: 'Portabilidade LGPD, termos assinados e anexos com URLs temporárias',
                paragraphs: [
                    'Documentos como laudos neuropsicológicos, áudios de avaliação fonoaudiológica e termos assinados pelos responsáveis jamais devem ficar em links públicos permanentes ou grupos de WhatsApp.',
                    'Ao armazenar arquivos em buckets privados isolados por clínica e entregar acesso exclusivamente por URLs temporárias criptografadas, além de coletar consentimentos sob a Lei 14.063/2020 (com IP, carimbo de data e hash SHA-256), a clínica protege os pacientes e reduz drasticamente a exposição a sanções da ANPD.',
                ],
            },
        ],
        comparisonTable: {
            title: 'Matriz de acesso recomendada em clínicas multidisciplinares',
            headers: ['Perfil na Clínica', 'Pode Acessar', 'Bloqueado no Servidor (RBAC/RLS)'],
            rows: [
                ['Recepção', 'Agenda, fila, check-in, pré-cadastro e guias', 'Evoluções clínicas, prontuários e DRE/repasses'],
                ['Psicólogo / Terapeuta', 'Seus próprios pacientes, prontuário e seu extrato', 'Prontuários de colegas, financeiro da clínica e outros repasses'],
                ['Financeiro', 'Faturamento TISS, repasses, despesas e DRE', 'Conteúdo clínico sigiloso de psicoterapia'],
                ['Coordenação / Admin', 'Indicadores de conformidade, agenda e governança', 'Trilha auditada e respeito ao isolamento por clínica'],
            ],
        },
        faqs: [
            {
                question: 'A recepcionista consegue ver a evolução psicológica no CliniGo?',
                answer:
                    'Não. O perfil de Recepção tem acesso bloqueado às rotas e tabelas de evoluções clínicas diretamente no servidor e no banco de dados.',
            },
            {
                question: 'Como funciona o registro documental exigido pelo CRP?',
                answer:
                    'O psicólogo registra suas evoluções em formato SOAP com assinatura eletrônica contendo número de CRP, data e bloqueio após assinatura, mantendo acesso restrito ao profissional responsável.',
            },
        ],
    },
    {
        id: 'lgpd-sigilo-clinico-rbac',
        title: 'LGPD para clínicas de terapia: guia prático de adequação e RBAC/RLS',
        excerpt:
            'Checklist jurídico e técnico para adequar clínicas multidisciplinares à Lei 13.709/2018 (LGPD Art. 11) e à Lei 14.063/2020 sem burocratizar o atendimento.',
        directAnswer:
            'Dados de saúde são classificados como dados pessoais sensíveis pelo Art. 11 da LGPD (Lei 13.709/2018). Para adequar uma clínica de terapias, são necessários cinco controles práticos: termo de consentimento assinado com prova eletrônica (Lei 14.063/2020), isolamento por perfil no banco (RBAC/RLS), sessão única auditada, armazenamento privado com links temporários e rotina de exportação para portabilidade.',
        category: 'LGPD e Sigilo',
        date: '05 Dez 2026',
        isoDate: '2026-12-05',
        readTime: '9 min',
        iconKey: 'lock',
        keywords: [
            'LGPD clínicas de terapia',
            'adequação LGPD clínica de psicologia',
            'RBAC prontuário eletrônico',
            'assinatura eletrônica Lei 14.063/2020',
            'termo de consentimento LGPD clínica',
        ],
        relatedSolutionSlug: 'psicologia',
        relatedToolHref: '/ferramentas/modelos-prontuario-terapia',
        relatedToolLabel: 'Copiar modelo gratuito de Termo LGPD para clínica',
        takeaways: [
            'Dados de saúde e dados de crianças/adolescentes (Art. 14 da LGPD) exigem consentimento específico dos responsáveis legais.',
            'Elimine senhas compartilhadas na recepção e entre terapeutas usando sessão única auditada e usuários individuais.',
            'Colete contratos e consentimentos LGPD no celular do responsável com data, IP e hash criptográfico SHA-256.',
            'Evite enviar dados identificáveis de pacientes para chats de IA públicos; use apenas IA com anonimização prévia (Escudo LGPD).',
        ],
        sections: [
            {
                heading: 'Por que clínicas infantis e de terapias têm responsabilidade redobrada na LGPD',
                paragraphs: [
                    'Além de lidar com dados pessoais sensíveis de saúde (Art. 11 da Lei 13.709/2018), clínicas de neurodesenvolvimento, fonoaudiologia e psicopedagogia tratam diariamente dados de crianças e adolescentes (Art. 14), o que exige consentimento expresso de ao menos um dos pais ou responsável legal e registro claro da finalidade terapêutica.',
                    'Na prática, a maioria das brechas não vem de ataques sofisticados, mas de rotinas cotidianas: planilhas sem senha salvas em computadores compartilhados, envio de evoluções em PDF pelo WhatsApp pessoal de ex-colaboradores e colagem de nomes completos de pacientes em ferramentas públicas de inteligência artificial.',
                ],
            },
            {
                heading: 'Os 5 pilares técnicos de uma clínica blindada na LGPD',
                paragraphs: [
                    'A tecnologia correta resolve 90% do risco operacional de forma invisível para a equipe no dia a dia:',
                ],
                bullets: [
                    'Termos e contratos eletrônicos probatórios (Lei 14.063/2020): rubrica digital na tela do celular com carimbo de data/hora, endereço IP e integridade SHA-256 vinculados à ficha do paciente.',
                    'Isolamento multi-tenant e por perfil (RBAC + RLS): garantia de que cada usuário vê exclusivamente os dados necessários para seu papel dentro da sua unidade.',
                    'Sessão única e trilha de auditoria: impede uso simultâneo da mesma conta e registra eventos críticos para prestação de contas.',
                    'Minimização no compartilhamento externo: boletins para família ou escola enviados via links temporários (ex.: 7 dias) sem expor o prontuário integral.',
                    'Escudo LGPD em Inteligência Artificial: anonimização automática de nome, CPF e identificadores antes de qualquer apoio de IA na redação de evoluções ou laudos.',
                ],
            },
        ],
        comparisonTable: {
            title: 'Vulnerabilidades comuns vs. Governança nativa no CliniGo',
            headers: ['Ponto de Risco LGPD', 'Rotina Informal', 'CliniGo (LGPD Nativo)'],
            rows: [
                ['Consentimento de menores (Art. 14)', 'Papel solto ou ausência de assinatura', 'Assinatura digital no pré-cadastro (Lei 14.063/2020)'],
                ['Uso de IA para evoluções/laudos', 'Colar nome e CPF em chats abertos', 'CliniGo IA com anonimização prévia (Escudo LGPD)'],
                ['Saída de terapeuta da clínica', 'Arquivos ficam no celular/Drive pessoal', 'Desativação em 1 clique com histórico seguro na clínica'],
            ],
        },
        faqs: [
            {
                question: 'Assinatura eletrônica feita no celular tem validade jurídica para contrato de clínica?',
                answer:
                    'Sim. A Lei 14.063/2020 reconhece a assinatura eletrônica avançada para contratos privados e termos de consentimento quando há identificação do signatário, registro de data/hora, IP e integridade verificável (hash SHA-256).',
            },
            {
                question: 'Posso usar IA para ajudar a revisar evoluções sem violar a LGPD?',
                answer:
                    'Sim, desde que o sistema remova identificadores pessoais antes do processamento e não utilize dados dos pacientes para treinar modelos públicos — exatamente como opera o Escudo LGPD da CliniGo IA.',
            },
        ],
    },
    {
        id: 'faturamento-tiss-terapias-glosas',
        title: 'Faturamento TISS em terapias seriadas: como reduzir glosas evitáveis',
        excerpt:
            'Do controle de autorizações prévias à dupla comprovação por biometria facial, Score de Saúde do Lote XML ANS 4.01/4.02 e recurso de glosas.',
        directAnswer:
            'Para reduzir glosas TISS em clínicas de terapias seriadas (ABA, Fonoaudiologia, TO, Psicologia e Fisioterapia), é essencial controlar o saldo e a vigência da guia antes da sessão, comprovar a presença por biometria facial multi-superfície, validar o lote XML ANS 4.01/4.02 antes do envio e gerar dossiês probatórios completos para recursos dentro do prazo.',
        category: 'TISS e Convênios',
        date: '02 Dez 2026',
        isoDate: '2026-12-02',
        readTime: '9 min',
        iconKey: 'spreadsheet',
        keywords: [
            'faturamento TISS terapias seriadas',
            'como reduzir glosas convênios clínica',
            'lotes XML padrão ANS 4.01',
            'biometria facial presença TISS',
            'sistema tiss fisioterapia aba fonoaudiologia',
        ],
        relatedSolutionSlug: 'faturamento-tiss-terapias',
        relatedToolHref: '/ferramentas/calculadora-glosas-e-faltas',
        relatedToolLabel: 'Simular quanto sua clínica perde por ano com glosas TISS',
        takeaways: [
            'Mais de 70% das glosas em terapias seriadas são administrativas e 100% evitáveis antes do envio do lote XML.',
            'Valide número da carteirinha, vigência da senha, código TUSS e saldo de sessões autorizadas já na recepção.',
            'Vincule biometria facial do paciente ou responsável diretamente à guia para blindar contra contestação de presença.',
            'Use um Score de Saúde do Lote (0 a 100%) e monte recursos com dossiê probatório em 1 clique dentro do prazo da operadora.',
        ],
        sections: [
            {
                heading: 'Onde realmente nascem as glosas em terapias seriadas',
                paragraphs: [
                    'Clínicas conveniadas que atendem fisioterapia, psicologia, fonoaudiologia, terapia ocupacional e ABA convivem com uma taxa média de glosa entre 5% e 15% quando operam sem validação prévia. Em um faturamento mensal de R$ 60.000 em convênios, 8% de glosa significa R$ 57.600 perdidos no ano.',
                    'As causas campeãs se repetem em quase todas as operadoras: sessões executadas após o vencimento da guia ou acima do saldo autorizado, divergência no código TUSS ou CBO do executante, ausência de assinatura legível do beneficiário e falta de evolução clínica correspondente à data faturada.',
                ],
            },
            {
                heading: 'Prevenção na origem: Escudo Anti-Glosa + Biometria Facial',
                paragraphs: [
                    'Esperar o retorno da operadora 30 ou 45 dias depois para descobrir um erro na guia é caro e lento. A abordagem profissional antecipa a auditoria para dois momentos:',
                ],
                bullets: [
                    'Na chegada do paciente: conferência automática de validade da carteirinha, saldo restante da guia e captura da biometria facial no totem, webcam da sala ou celular do responsável.',
                    'Na Elaboração de Contas (antes do lote XML): verificação automática de pendências (valor zerado, falta de biometria, falta de evolução assinada ou conflito de horário) com bloqueio preventivo antes da liberação para remessa.',
                ],
            },
            {
                heading: 'Score de Saúde do Lote XML e Dossiê Probatório para recursos',
                paragraphs: [
                    'Antes de protocolar o arquivo XML no padrão TISS ANS (4.01.00 / 4.02.00), validar o lote por meio de um Score de Saúde (0 a 100%) evita a devolução inteira da remessa por um único campo inconsistente.',
                    'Quando mesmo assim a operadora aplica uma glosa indevida, a velocidade do recurso define se o valor é recuperado ou vira prejuízo definitivo. Reunir em um único PDF o comprovante biométrico, a evolução clínica assinada, os dados da guia e a carta técnica ANS acelera o protocolo e eleva a taxa de reversão.',
                ],
            },
        ],
        comparisonTable: {
            title: 'Fluxo de faturamento TISS: Manual vs. Blindado com CliniGo',
            headers: ['Etapa TISS', 'Faturamento Manual / Portal', 'CliniGo Professional (TISS + Biometria)'],
            rows: [
                ['Comprovação de presença', 'Guia física assinada suscetível a extravio', 'Biometria facial multi-superfície ligada à guia'],
                ['Conferência antes do envio', 'Manual, descobrindo erros após glosa', 'Escudo Anti-Glosa e Score de Saúde do Lote (0–100%)'],
                ['Recurso de glosa', 'Busca manual de documentos por horas', 'Dossiê Probatório em 1 clique + Carta Técnica ANS'],
                ['Análise de operadoras', 'Sem visão de qual convênio dá mais perda', 'BI de Perdas e Raio-X de rentabilidade por operadora'],
            ],
        },
        faqs: [
            {
                question: 'A biometria facial substitui a assinatura física em papel nas clínicas conveniadas?',
                answer:
                    'A biometria facial cria uma prova objetiva de comparecimento com data, hora e vínculo direto à guia TISS, fortalecendo drasticamente a defesa contra glosas e auditorias das operadoras (respeitando também eventuais exigências contratuais específicas de cada convênio).',
            },
            {
                question: 'O CliniGo gera arquivos XML compatíveis com o padrão TISS da ANS?',
                answer:
                    'Sim. O plano Professional gera guias e lotes XML no padrão TISS ANS 4.01.00 e 4.02.00 com validação prévia, controle de autorizações e gestão completa de glosas e recursos.',
            },
        ],
    },
    {
        id: 'repasse-profissional-regras-individuais',
        title: 'Fechamento de repasse por profissional sem planilhas manuais',
        excerpt:
            'Como parametrizar percentuais, valores fixos, regras por convênio e exceções por paciente em clínicas multidisciplinares com transparência e DRE.',
        directAnswer:
            'Para eliminar erros e horas perdidas no fechamento de repasse de terapeutas, o software precisa calcular automaticamente a produção a partir das sessões concluídas, suportar regras distintas por profissional, convênio ou paciente específico, integrar o resultado à DRE gerencial e disponibilizar um extrato individual sigiloso para cada terapeuta.',
        category: 'Gestão e Repasse',
        date: '28 Nov 2026',
        isoDate: '2026-11-28',
        readTime: '7 min',
        iconKey: 'trending',
        keywords: [
            'repasse por profissional clínica de terapia',
            'como calcular repasse de terapeutas',
            'fechamento de produção terapeutas',
            'DRE clínica multidisciplinar',
            'simulador de repasse clínica',
        ],
        relatedSolutionSlug: 'clinica-multidisciplinar',
        relatedToolHref: '/ferramentas/calculadora-repasse-terapeutas',
        relatedToolLabel: 'Usar o Simulador Gratuito de Repasse por Terapeuta',
        takeaways: [
            'Suporte regras mistas na mesma equipe: percentual por sessão, valor fixo por atendimento, tabela por convênio ou exceção por paciente.',
            'Remunere apenas atendimentos realizados ou reposições válidas, vinculando opcionalmente à entrega da evolução assinada.',
            'Ofereça o painel Meu Repasse Ao Vivo para cada profissional acompanhar seus ganhos sem ver dados de colegas ou da clínica.',
            'Conecte o fechamento de repasses à DRE gerencial para enxergar a margem líquida real por especialidade.',
        ],
        sections: [
            {
                heading: 'Por que o fechamento de repasses vira um pesadelo em planilhas',
                paragraphs: [
                    'Em clínicas multidisciplinares, raramente todos os profissionais ganham o mesmo percentual. A psicóloga sênior pode receber 65% em particular e valor fixo em convênio; a aplicadora ABA recebe por hora aplicada; um paciente antigo tem tabela diferenciada; e uma falta sem aviso não gera repasse.',
                    'Cruzar manualmente a agenda de 10 ou 20 profissionais com guias de convênios e faltas consome de 1 a 3 dias inteiros todo mês — e basta uma fórmula quebrada no Excel para gerar desconfiança na equipe ou prejuízo silencioso para a clínica.',
                ],
            },
            {
                heading: 'Motor de regras hierárquicas e Meu Repasse Ao Vivo',
                paragraphs: [
                    'A automação real opera por hierarquia clara de regras: regra específica por paciente prevalece sobre a regra por convênio/especialidade, que prevalece sobre o contrato padrão do profissional. Toda vez que uma sessão é concluída na recepção ou agenda, o cálculo já nasce pronto.',
                    'Com o extrato privado Meu Repasse Ao Vivo, cada profissional consulta sua produção acumulada em tempo real (separando o que já está liberado do que aguarda assinatura de evolução), reduzindo questionamentos no dia do pagamento e profissionalizando a relação com a equipe.',
                ],
            },
        ],
        comparisonTable: {
            title: 'Fechamento de repasse mensal: Planilha vs. Motor Automático',
            headers: ['Critério', 'Fechamento em Excel', 'Motor de Repasse CliniGo'],
            rows: [
                ['Exceções por paciente e convênio', 'Fórmulas manuais frágeis e lentas', 'Regras individuais nativas com prioridade automática'],
                ['Tempo de fechamento mensal', '8 a 24 horas de conferência manual', 'Fechamento em minutos com auditoria por sessão'],
                ['Sigilo e transparência com a equipe', 'PDF enviado um a um por WhatsApp', 'Extrato privado em tempo real no login do terapeuta'],
            ],
        },
        faqs: [
            {
                question: 'Posso configurar um valor diferente apenas para um paciente específico de um terapeuta?',
                answer:
                    'Sim. O CliniGo permite cadastrar regras personalizadas de repasse por paciente dentro da ficha de cada terapeuta, prevalecendo automaticamente sobre o contrato geral.',
            },
            {
                question: 'Um terapeuta consegue ver quanto outro colega produziu?',
                answer:
                    'Não. O isolamento RBAC/RLS garante que cada terapeuta visualize exclusivamente sua própria produção e seus próprios pacientes.',
            },
        ],
    },
    {
        id: 'confirmacao-whatsapp-reducao-faltas',
        title: 'Confirmação automática no WhatsApp e controle de evasão terapêutica',
        excerpt:
            'Como diminuir faltas recorrentes, preencher janelas com a fila de espera e usar o CliniGo Família para estancar o cancelamento de tratamentos.',
        directAnswer:
            'Reduzir faltas e evasão em clínicas de terapias exige combinar lembretes automáticos via WhatsApp (24h antes, refletidos na agenda), fila de espera organizada por especialidade para encaixe rápido e transparência semanal de evolução com os pais via portal da família sem app.',
        category: 'Teleatendimento',
        date: '24 Nov 2026',
        isoDate: '2026-11-24',
        readTime: '7 min',
        iconKey: 'smartphone',
        keywords: [
            'confirmação automática WhatsApp clínica',
            'reduzir faltas em clínica de terapia',
            'controle de evasão terapêutica BI',
            'portal da família terapia infantil',
            'teleconsulta WebRTC clínica',
        ],
        relatedSolutionSlug: 'clinica-multidisciplinar',
        relatedToolHref: '/ferramentas/calculadora-glosas-e-faltas',
        relatedToolLabel: 'Calcular quanto as faltas custam por ano na sua clínica',
        takeaways: [
            'Lembretes automáticos no WhatsApp com confirmação integrada liberam horários cancelados a tempo de acionar a fila de espera.',
            'Monitorar faltas consecutivas no BI de Terapia permite abordagem preventiva antes de a família abandonar o tratamento.',
            'Mostrar conquistas reais toda semana pelo CliniGo Família aumenta drasticamente a percepção de valor pelos pais.',
            'Em imprevistos climáticos ou de deslocamento, a teleconsulta WebRTC nativa preserva a continuidade da sessão elegível.',
        ],
        sections: [
            {
                heading: 'O verdadeiro impacto das faltas na margem da clínica',
                paragraphs: [
                    'Em uma clínica com 400 sessões mensais e ticket médio de R$ 150, uma taxa de falta de 12% representa 48 horários desperdiçados por mês — R$ 7.200 em receita perdida ou postergada em reposições que congestionam a agenda nas semanas seguintes.',
                    'Muitas dessas ausências não são desistência, mas esquecimento de famílias sobrecarregadas que administram escola, múltiplas terapias e trabalho. Automatizar lembretes claros no WhatsApp e atualizar automaticamente o status para Confirmado na agenda libera a recepção para encaixar pacientes da fila de espera nas janelas abertas.',
                ],
            },
            {
                heading: 'Por que famílias abandonam a terapia — e como o CliniGo Família reverte isso',
                paragraphs: [
                    'O principal motivo de cancelamento em terapia infantil após o terceiro ou quarto mês é a sensação dos pais de que não estão enxergando evolução concreta, porque toda a terapia acontece atrás de uma porta fechada.',
                    'Quando a clínica envia um boletim semanal empático por link seguro (CliniGo Família, sem exigir download de app) destacando conquistas da semana e uma atividade simples para casa — e acompanha o termômetro de engajamento no Radar Operacional —, a retenção cresce e a família passa a indicar a clínica para outros pais.',
                ],
            },
        ],
        comparisonTable: {
            title: 'Gestão de faltas e retenção: Reativa vs. Preventiva',
            headers: ['Situação', 'Recepção Manual', 'Fluxo Integrado CliniGo'],
            rows: [
                ['Confirmação de sessões', 'Mensagens manuais 1 a 1 todo fim de tarde', 'WhatsApp integrado refletindo confirmação na agenda'],
                ['Horário cancelado no dia anterior', 'Fica ocioso e derruba o faturamento', 'Acionamento rápido pela Fila de Espera multidisciplinar'],
                ['Família sem perceber evolução', 'Cancela de surpresa no fim do mês', 'Boletim semanal CliniGo Família + alerta anti-evasão'],
            ],
        },
        faqs: [
            {
                question: 'Os pais precisam baixar aplicativo para acompanhar o CliniGo Família?',
                answer:
                    'Não. O boletim abre diretamente no navegador do celular através de um link temporário seguro (7 dias) protegido pela LGPD.',
            },
            {
                question: 'A confirmação pelo WhatsApp aparece automaticamente na tela da recepção?',
                answer:
                    'Sim. As confirmações e o controle de presença se integram à agenda e à recepção da clínica em tempo real.',
            },
        ],
    },
]

export const BLOG_ARTICLES: BlogArticle[] = [...CORE_BLOG_ARTICLES, ...EXTRA_BLOG_ARTICLES]

export function getBlogArticleBySlug(slug: string): BlogArticle | undefined {
    return BLOG_ARTICLES.find((article) => article.id === slug)
}
