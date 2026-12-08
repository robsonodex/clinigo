/**
 * Configuracao Oficial do Plano de Sessao: Psicopedagogia Clinica
 * CliniGo Multidisciplinar
 */

import { SpecialtyTemplateConfig } from '../types'

export const PSICOPEDAGOGIA_TEMPLATE: SpecialtyTemplateConfig = {
    id: 'psicopedagogia',
    name: 'Psicopedagogia',
    professionalRole: 'Psicopedagogo(a)',
    councilName: 'ABPp',
    minObjectives: 2,
    maxObjectives: 4,
    categories: [
        {
            id: 'CFO',
            label: 'CFO · CONSCIÊNCIA FONOLÓGICA E ALFABETIZAÇÃO',
            objectives: [
                {
                    code: 'CFO01',
                    title: 'Identificar e produzir rimas e aliterações em palavras familiares.',
                    category: 'CFO',
                    categoryLabel: 'CFO · CONSCIÊNCIA FONOLÓGICA E ALFABETIZAÇÃO',
                    templateText: 'identificar corretamente {param_1} de {param_2} pares de rimas/aliterações em atividade lúdica',
                    fields: [
                        { id: 'param_1', label: 'Acertos', type: 'text', placeholder: 'Ex: 8' },
                        { id: 'param_2', label: 'Oportunidades', type: 'text', placeholder: 'Ex: 10' },
                    ],
                },
                {
                    code: 'CFO02',
                    title: 'Segmentar e sintetizar palavras em sílabas e fonemas.',
                    category: 'CFO',
                    categoryLabel: 'CFO · CONSCIÊNCIA FONOLÓGICA E ALFABETIZAÇÃO',
                    templateText: 'segmentar e sintetizar {param_1} de {param_2} palavras dissílabas/trissílabas com precisão',
                    fields: [
                        { id: 'param_1', label: 'Acertos', type: 'text', placeholder: 'Ex: 7' },
                        { id: 'param_2', label: 'Palavras', type: 'text', placeholder: 'Ex: 10' },
                    ],
                },
                {
                    code: 'CFO03',
                    title: 'Estabelecer correspondência grafema-fonema em sílabas simples e complexas.',
                    category: 'CFO',
                    categoryLabel: 'CFO · CONSCIÊNCIA FONOLÓGICA E ALFABETIZAÇÃO',
                    templateText: 'associar grafema e fonema com {param_1}% de precisão em {param_2} tentativas',
                    fields: [
                        { id: 'param_1', label: 'Precisão (%)', type: 'text', placeholder: 'Ex: 80' },
                        { id: 'param_2', label: 'Tentativas', type: 'text', placeholder: 'Ex: 10' },
                    ],
                },
                {
                    code: 'CFO04',
                    title: 'Manipular fonemas (adição, subtração ou substituição) em palavras alvo.',
                    category: 'CFO',
                    categoryLabel: 'CFO · CONSCIÊNCIA FONOLÓGICA E ALFABETIZAÇÃO',
                    templateText: 'realizar manipulação fonêmica correta em {param_1} de {param_2} itens propostos',
                    fields: [
                        { id: 'param_1', label: 'Acertos', type: 'text', placeholder: 'Ex: 6' },
                        { id: 'param_2', label: 'Itens', type: 'text', placeholder: 'Ex: 8' },
                    ],
                },
            ],
        },
        {
            id: 'LEI',
            label: 'LEI · LEITURA, FLUÊNCIA E COMPREENSÃO TEXTUAL',
            objectives: [
                {
                    code: 'LEI01',
                    title: 'Decodificar palavras e frases curtas com apoio mínimo.',
                    category: 'LEI',
                    categoryLabel: 'LEI · LEITURA, FLUÊNCIA E COMPREENSÃO TEXTUAL',
                    templateText: 'ler corretamente {param_1} de {param_2} palavras/frases curtas sem soletração excessiva',
                    fields: [
                        { id: 'param_1', label: 'Acertos', type: 'text', placeholder: 'Ex: 8' },
                        { id: 'param_2', label: 'Total', type: 'text', placeholder: 'Ex: 10' },
                    ],
                },
                {
                    code: 'LEI02',
                    title: 'Responder perguntas literais após leitura de texto curto.',
                    category: 'LEI',
                    categoryLabel: 'LEI · LEITURA, FLUÊNCIA E COMPREENSÃO TEXTUAL',
                    templateText: 'responder corretamente {param_1} de {param_2} questões literais sobre o texto lido',
                    fields: [
                        { id: 'param_1', label: 'Respostas corretas', type: 'text', placeholder: 'Ex: 4' },
                        { id: 'param_2', label: 'Questões', type: 'text', placeholder: 'Ex: 5' },
                    ],
                },
                {
                    code: 'LEI03',
                    title: 'Realizar compreensão inferencial e identificar ideia principal do texto.',
                    category: 'LEI',
                    categoryLabel: 'LEI · LEITURA, FLUÊNCIA E COMPREENSÃO TEXTUAL',
                    templateText: 'identificar ideia central e {param_1} inferências coerentes a partir do texto trabalhado',
                    fields: [
                        { id: 'param_1', label: 'Inferências', type: 'text', placeholder: 'Ex: 2' },
                    ],
                },
                {
                    code: 'LEI04',
                    title: 'Ler em voz alta respeitando pontuação básica e ritmo prosódico.',
                    category: 'LEI',
                    categoryLabel: 'LEI · LEITURA, FLUÊNCIA E COMPREENSÃO TEXTUAL',
                    templateText: 'manter leitura fluente de {param_1} linhas respeitando pausas e entonação',
                    fields: [
                        { id: 'param_1', label: 'Linhas/Parágrafos', type: 'text', placeholder: 'Ex: 6' },
                    ],
                },
            ],
        },
        {
            id: 'ESC',
            label: 'ESC · ESCRITA FUNCIONAL E ORTOGRAFIA',
            objectives: [
                {
                    code: 'ESC01',
                    title: 'Produzir escrita alfabética sob ditado com segmentação adequada.',
                    category: 'ESC',
                    categoryLabel: 'ESC · ESCRITA FUNCIONAL E ORTOGRAFIA',
                    templateText: 'escrever corretamente {param_1} de {param_2} palavras/frases ditadas com espaçamento funcional',
                    fields: [
                        { id: 'param_1', label: 'Acertos', type: 'text', placeholder: 'Ex: 8' },
                        { id: 'param_2', label: 'Total', type: 'text', placeholder: 'Ex: 10' },
                    ],
                },
                {
                    code: 'ESC02',
                    title: 'Aplicar regras ortográficas regulares em produção escrita guiada.',
                    category: 'ESC',
                    categoryLabel: 'ESC · ESCRITA FUNCIONAL E ORTOGRAFIA',
                    templateText: 'aplicar convenção ortográfica alvo com {param_1}% de acerto após revisão orientada',
                    fields: [
                        { id: 'param_1', label: 'Acerto (%)', type: 'text', placeholder: 'Ex: 80' },
                    ],
                },
                {
                    code: 'ESC03',
                    title: 'Elaborar narrativa escrita curta com início, meio e fim.',
                    category: 'ESC',
                    categoryLabel: 'ESC · ESCRITA FUNCIONAL E ORTOGRAFIA',
                    templateText: 'estruturar pequeno texto de {param_1} frases mantendo sequência lógica e coesão',
                    fields: [
                        { id: 'param_1', label: 'Frases', type: 'text', placeholder: 'Ex: 4' },
                    ],
                },
                {
                    code: 'ESC04',
                    title: 'Revisar a própria escrita utilizando checklist visual de autocorreção.',
                    category: 'ESC',
                    categoryLabel: 'ESC · ESCRITA FUNCIONAL E ORTOGRAFIA',
                    templateText: 'identificar e corrigir {param_1} de {param_2} pontos no texto com apoio do checklist',
                    fields: [
                        { id: 'param_1', label: 'Corrigidos', type: 'text', placeholder: 'Ex: 3' },
                        { id: 'param_2', label: 'Apontados', type: 'text', placeholder: 'Ex: 4' },
                    ],
                },
            ],
        },
        {
            id: 'MAT',
            label: 'MAT · RACIOCÍNIO LÓGICO-MATEMÁTICO',
            objectives: [
                {
                    code: 'MAT01',
                    title: 'Associar numeral à quantidade com correspondência um a um.',
                    category: 'MAT',
                    categoryLabel: 'MAT · RACIOCÍNIO LÓGICO-MATEMÁTICO',
                    templateText: 'relacionar corretamente numerais e quantidades até {param_1} em {param_2} tentativas',
                    fields: [
                        { id: 'param_1', label: 'Limite numérico', type: 'text', placeholder: 'Ex: 20' },
                        { id: 'param_2', label: 'Tentativas', type: 'text', placeholder: 'Ex: 10' },
                    ],
                },
                {
                    code: 'MAT02',
                    title: 'Compreender valor posicional (unidade, dezena e centena) com material concreto.',
                    category: 'MAT',
                    categoryLabel: 'MAT · RACIOCÍNIO LÓGICO-MATEMÁTICO',
                    templateText: 'compor e decompor {param_1} de {param_2} números usando material dourado ou fichas',
                    fields: [
                        { id: 'param_1', label: 'Acertos', type: 'text', placeholder: 'Ex: 6' },
                        { id: 'param_2', label: 'Números', type: 'text', placeholder: 'Ex: 8' },
                    ],
                },
                {
                    code: 'MAT03',
                    title: 'Resolver operações aritméticas básicas com apoio visual ou cálculo mental.',
                    category: 'MAT',
                    categoryLabel: 'MAT · RACIOCÍNIO LÓGICO-MATEMÁTICO',
                    templateText: 'resolver corretamente {param_1} de {param_2} operações propostas',
                    fields: [
                        { id: 'param_1', label: 'Acertos', type: 'text', placeholder: 'Ex: 8' },
                        { id: 'param_2', label: 'Operações', type: 'text', placeholder: 'Ex: 10' },
                    ],
                },
                {
                    code: 'MAT04',
                    title: 'Interpretar situação-problema matemática selecionando operação adequada.',
                    category: 'MAT',
                    categoryLabel: 'MAT · RACIOCÍNIO LÓGICO-MATEMÁTICO',
                    templateText: 'identificar dados relevantes e resolver {param_1} de {param_2} problemas contextualizados',
                    fields: [
                        { id: 'param_1', label: 'Acertos', type: 'text', placeholder: 'Ex: 3' },
                        { id: 'param_2', label: 'Problemas', type: 'text', placeholder: 'Ex: 4' },
                    ],
                },
            ],
        },
        {
            id: 'FEX',
            label: 'FEX · FUNÇÕES EXECUTIVAS, ATENÇÃO E MEMÓRIA DE TRABALHO',
            objectives: [
                {
                    code: 'FEX01',
                    title: 'Manter atenção sustentada e seletiva em tarefa acadêmica estruturada.',
                    category: 'FEX',
                    categoryLabel: 'FEX · FUNÇÕES EXECUTIVAS, ATENÇÃO E MEMÓRIA DE TRABALHO',
                    templateText: 'permanecer engajado na atividade por {param_1} min com no máximo {param_2} redirecionamentos',
                    fields: [
                        { id: 'param_1', label: 'Minutos', type: 'text', placeholder: 'Ex: 15' },
                        { id: 'param_2', label: 'Redirecionamentos', type: 'text', placeholder: 'Ex: 2' },
                    ],
                },
                {
                    code: 'FEX02',
                    title: 'Reter e executar instruções sequenciais utilizando memória de trabalho.',
                    category: 'FEX',
                    categoryLabel: 'FEX · FUNÇÕES EXECUTIVAS, ATENÇÃO E MEMÓRIA DE TRABALHO',
                    templateText: 'executar sequências de {param_1} passos em {param_2} de {param_3} oportunidades',
                    fields: [
                        { id: 'param_1', label: 'Passos', type: 'text', placeholder: 'Ex: 3' },
                        { id: 'param_2', label: 'Acertos', type: 'text', placeholder: 'Ex: 4' },
                        { id: 'param_3', label: 'Oportunidades', type: 'text', placeholder: 'Ex: 5' },
                    ],
                },
                {
                    code: 'FEX03',
                    title: 'Planejar etapas da tarefa escolar e organizar rotina de estudo.',
                    category: 'FEX',
                    categoryLabel: 'FEX · FUNÇÕES EXECUTIVAS, ATENÇÃO E MEMÓRIA DE TRABALHO',
                    templateText: 'organizar agenda/checklist visual concluindo {param_1} de {param_2} etapas propostas',
                    fields: [
                        { id: 'param_1', label: 'Concluídas', type: 'text', placeholder: 'Ex: 4' },
                        { id: 'param_2', label: 'Etapas', type: 'text', placeholder: 'Ex: 4' },
                    ],
                },
                {
                    code: 'FEX04',
                    title: 'Aplicar flexibilidade cognitiva trocando estratégia diante de erro ou bloqueio.',
                    category: 'FEX',
                    categoryLabel: 'FEX · FUNÇÕES EXECUTIVAS, ATENÇÃO E MEMÓRIA DE TRABALHO',
                    templateText: 'aceitar correção e testar alternativa funcional em {param_1} de {param_2} situações',
                    fields: [
                        { id: 'param_1', label: 'Acertos', type: 'text', placeholder: 'Ex: 3' },
                        { id: 'param_2', label: 'Situações', type: 'text', placeholder: 'Ex: 4' },
                    ],
                },
            ],
        },
    ],
    initialConditions: {
        generalStates: [
            'Alerta e engajado',
            'Disperso / oscilação atencional',
            'Cansado após turno escolar',
            'Ansioso frente a demandas acadêmicas',
            'Resistente / evitativo à leitura ou escrita',
            'Motivado e cooperativo',
        ],
        recentChanges: [
            'Semana de provas escolares',
            'Mudança de professora / turma',
            'Ajuste medicamentoso recente',
            'Dificuldade relatada pela escola',
            'Boa evolução nas tarefas de casa',
            'Sem intercorrências relevantes',
        ],
    },
    assistanceLevels: [
        {
            id: 'independente',
            label: 'Independente',
            description: 'Realiza a atividade acadêmica/cognitiva de forma autônoma.',
        },
        {
            id: 'dica_visual_pista',
            label: 'Pista visual / organizador',
            description: 'Necessita apoio de cartões, régua de leitura, tabela ou checklist.',
        },
        {
            id: 'mediacao_verbal',
            label: 'Mediação verbal estruturada',
            description: 'Terapeuta guia raciocínio passo a passo com perguntas mediadoras.',
        },
        {
            id: 'modelagem_direta',
            label: 'Modelagem direta',
            description: 'Necessita demonstração prévia do modelo antes de reproduzir a tarefa.',
        },
    ],
    strategies: [
        {
            category: 'Intervenção em Leitura e Escrita',
            items: [
                'Jogos de consciência fonológica',
                'Leitura compartilhada e guia visual',
                'Ditado interativo e banco de palavras',
                'Mapa mental e organizador gráfico de texto',
                'Checklist de autocorreção ortográfica',
                'Outro',
            ],
        },
        {
            category: 'Raciocínio Lógico e Funções Executivas',
            items: [
                'Material concreto (material dourado, ábaco, blocos lógicos)',
                'Jogos de memória de trabalho e atenção seletiva',
                'Timer visual e fracionamento de tarefas',
                'Planejamento visual passo a passo',
                'Adaptação curricular e orientação escolar',
                'Outro',
            ],
        },
    ],
    sessionStages: [
        { id: 1, name: 'Acolhimento e aquecimento cognitivo', defaultMinutes: 10 },
        { id: 2, name: 'Intervenção estruturada (leitura, escrita ou matemática)', defaultMinutes: 25 },
        { id: 3, name: 'Jogos de funções executivas e consolidação', defaultMinutes: 10 },
        { id: 4, name: 'Fechamento e orientações para família/escola', defaultMinutes: 5 },
    ],
    nextSessionDecisions: [
        'Manter consolidação dos objetivos atuais',
        'Avançar complexidade da leitura/escrita',
        'Reduzir pistas visuais visando autonomia',
        'Enviar devolutiva ou adaptação à coordenação escolar',
        'Programar reavaliação psicopedagógica',
    ],
    generalizationContexts: [
        'Sala de aula',
        'Lição de casa',
        'Provas e avaliações escolares',
        'Leitura cotidiana',
        'Rotina familiar',
        'Outro',
    ],
    movementQualityOptions: [
        'Raciocínio fluido e autônomo',
        'Precisa de pistas visuais pontuais',
        'Leitura silabada / decodificação lenta',
        'Oscilação atencional moderada',
        'Fadiga cognitiva ao final da sessão',
        'Insegurança frente ao erro',
        'Boa autocorreção com mediação',
        'Adequada',
        'Outro',
    ],
    clinicalLimiters: [
        'Atenção sustentada / Distratores',
        'Memória de trabalho',
        'Consciência fonológica / Decodificação',
        'Grafomotricidade / Fadiga na escrita',
        'Ansiedade de desempenho',
        'Fadiga pós-turno escolar',
        'Compreensão de enunciados',
        'Rigidez diante de correção',
        'Outro',
    ],
}
