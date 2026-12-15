import type { ClinicalAssessmentProtocol } from '../types'

/**
 * Matriz Funcional de Comunicação Verbal e Operantes Comportamentais (ABA)
 * 3 Níveis · 10 Domínios · 90 Marcos Autorais em Português Clínico.
 */
export const ABA_COMUNICACAO_OPERANTES_PROTOCOL: ClinicalAssessmentProtocol = {
    key: 'aba-comunicacao-operantes',
    name: 'Matriz Funcional de Comunicação Verbal e Operantes Comportamentais (ABA)',
    shortName: 'Operantes Verbais (ABA)',
    specialty: 'aba_operantes',
    description:
        'Avaliação funcional autoral em 3 níveis e 10 domínios dos operantes verbais e pré-requisitos comportamentais (mandos, tatos, ouvinte, emparelhamento visual MTS, imitação, ecoico, intraverbal, brincar, interação social com pares e redução de barreiras).',
    isNative: true,
    defaultReassessmentDays: 90,
    levels: [
        { level: 1, label: 'Nível 1', ageRange: 'Iniciante (Base Funcional)' },
        { level: 2, label: 'Nível 2', ageRange: 'Intermediário (Expansão)' },
        { level: 3, label: 'Nível 3', ageRange: 'Avançado (Generalização)' },
    ],
    domains: [
        { id: 'mandos', label: 'Mandos e Pedidos Funcionais', shortLabel: 'Mandos' },
        { id: 'tatos', label: 'Tato e Nomeação Ambiental', shortLabel: 'Tato' },
        { id: 'ouvinte', label: 'Comportamento de Ouvinte e Instruções', shortLabel: 'Ouvinte' },
        { id: 'percepcao_mts', label: 'Percepção Visual e Emparelhamento (MTS)', shortLabel: 'Visual / MTS' },
        { id: 'imitacao_motora', label: 'Imitação Motora e com Objetos', shortLabel: 'Imitação' },
        { id: 'ecoico_vocal', label: 'Ecoico e Repertório Vocal', shortLabel: 'Ecoico' },
        { id: 'intraverbal', label: 'Intraverbal e Diálogo', shortLabel: 'Intraverbal' },
        { id: 'brincar_simbolico', label: 'Brincar Independente e Simbólico', shortLabel: 'Brincar' },
        { id: 'interacao_pares', label: 'Interação Social com Pares', shortLabel: 'Social / Pares' },
        { id: 'regulacao_barreiras', label: 'Regulação e Redução de Barreiras à Aprendizagem', shortLabel: 'Regulação' },
    ],
    items: [
        // 1. Mandos e Pedidos Funcionais (9 marcos)
        { code: 'AB1-MN01', level: 1, domainId: 'mandos', title: 'Emite pedido funcional (vocal, gesto ou CAA) para 5 itens altamente motivadores presentes no campo visual', criterion: 'Resposta espontânea sem dica verbal em 4 de 5 oportunidades' },
        { code: 'AB1-MN02', level: 1, domainId: 'mandos', title: 'Solicita repetição ou continuidade de atividade sensorial ou lúdica após pausa breve', criterion: 'Mantém intenção comunicativa dirigida ao interlocutor' },
        { code: 'AB1-MN03', level: 1, domainId: 'mandos', title: 'Sinaliza recusa funcional para item ou atividade indesejada substituindo fuga ou choro', criterion: 'Usa sinal ou palavra de recusa em ao menos 3 situações distintas' },
        { code: 'AB2-MN01', level: 2, domainId: 'mandos', title: 'Solicita itens ausentes do campo visual imediato quando existe motivação estabelecida', criterion: 'Emite ao menos 10 mandos distintos com item fora de vista' },
        { code: 'AB2-MN02', level: 2, domainId: 'mandos', title: 'Solicita ajuda, abertura de embalagem ou ação específica usando verbos funcionais', criterion: 'Combina verbo e objeto em pedidos durante rotinas estruturadas' },
        { code: 'AB2-MN03', level: 2, domainId: 'mandos', title: 'Emite mandos especificando atributo simples (cor, tamanho ou quantidade) para obter item exato', criterion: 'Discrimina corretamente o atributo desejado em 4 de 5 tentativas' },
        { code: 'AB3-MN01', level: 3, domainId: 'mandos', title: 'Formula perguntas funcionais para obter informação desconhecida ("onde está?", "quem?", "o que é?")', criterion: 'Emite mandos por informação em situações naturais da sessão' },
        { code: 'AB3-MN02', level: 3, domainId: 'mandos', title: 'Solicita atenção social, compartilhamento de conquista ou participação do adulto em atividade', criterion: 'Chama o interlocutor pelo nome e direciona foco de forma espontânea' },
        { code: 'AB3-MN03', level: 3, domainId: 'mandos', title: 'Emite mandos espontâneos dirigidos a pares durante brincadeiras e atividades em grupo', criterion: 'Realiza ao menos 5 pedidos funcionais para colegas sem mediação' },

        // 2. Tato e Nomeação Ambiental (9 marcos)
        { code: 'AB1-TT01', level: 1, domainId: 'tatos', title: 'Nomeia objetos familiares presentes no ambiente ou figuras concretas de alta frequência', criterion: 'Repertório mínimo de 10 tatos independentes sem dica ecoica' },
        { code: 'AB1-TT02', level: 1, domainId: 'tatos', title: 'Nomeia pessoas de referência da família e profissionais da equipe sob contato visual', criterion: 'Identifica ao menos 4 pessoas conhecidas em fotos ou ao vivo' },
        { code: 'AB1-TT03', level: 1, domainId: 'tatos', title: 'Nomeia animais comuns e veículos observados em livros ilustrados ou miniaturas', criterion: 'Acerta 80% ou mais em apresentação aleatória de 10 estímulos' },
        { code: 'AB2-TT01', level: 2, domainId: 'tatos', title: 'Nomeia ações em andamento observadas ao vivo ou em cartões fotográficos (correr, pular, comer)', criterion: 'Tateia ao menos 15 verbos de ação distintos com independência' },
        { code: 'AB2-TT02', level: 2, domainId: 'tatos', title: 'Descreve combinações de dois componentes (objeto com atributo ou sujeito com ação)', criterion: 'Produz descrições combinadas de 2 elementos em 8 de 10 cartões' },
        { code: 'AB2-TT03', level: 2, domainId: 'tatos', title: 'Identifica verbalmente função principal, característica física ou categoria de itens comuns', criterion: 'Nomeia função ou classe em ao menos 15 estímulos cotidianos' },
        { code: 'AB3-TT01', level: 3, domainId: 'tatos', title: 'Nomeia relações espaciais, preposições e comparações entre objetos no ambiente (em cima, atrás, maior)', criterion: 'Aplica ao menos 8 conceitos relacionais corretamente em cena real' },
        { code: 'AB3-TT02', level: 3, domainId: 'tatos', title: 'Nomeia estados emocionais próprios e de terceiros relacionando-os a eventos observáveis', criterion: 'Identifica 5 emoções básicas e descreve causa aparente' },
        { code: 'AB3-TT03', level: 3, domainId: 'tatos', title: 'Relata espontaneamente cenas complexas ou acontecimentos recentes usando frases completas', criterion: 'Tateia eventos ambientais com sujeito, verbo e complemento sem solicitação direta' },

        // 3. Comportamento de Ouvinte e Instruções (9 marcos)
        { code: 'AB1-OU01', level: 1, domainId: 'ouvinte', title: 'Interrompe atividade breve e orienta olhar ao ouvir o próprio nome em distância funcional', criterion: 'Atende em até 3 segundos em 4 de 5 chamadas' },
        { code: 'AB1-OU02', level: 1, domainId: 'ouvinte', title: 'Executa instruções motoras simples de um passo em rotina estruturada (senta, bate palma, dá)', criterion: 'Responde corretamente a 10 comandos distintos sem modelo físico' },
        { code: 'AB1-OU03', level: 1, domainId: 'ouvinte', title: 'Seleciona objeto ou imagem correta em arranjo de 4 estímulos após nomeação auditiva', criterion: 'Discrimina ao menos 15 itens receptivamente com 80% de precisão' },
        { code: 'AB2-OU01', level: 2, domainId: 'ouvinte', title: 'Seleciona figuras em arranjo amplo (6 a 8 itens) sob discriminação auditiva limpa', criterion: 'Mantém rastreamento visual sistemático antes de apontar' },
        { code: 'AB2-OU02', level: 2, domainId: 'ouvinte', title: 'Identifica itens pela função, característica ou categoria sem ouvir o nome literal do objeto', criterion: 'Acerta ao menos 20 discriminações por função, característica ou classe' },
        { code: 'AB2-OU03', level: 2, domainId: 'ouvinte', title: 'Executa comandos de dois passos sequenciais envolvendo ações e objetos diferentes', criterion: 'Cumpre ambas as etapas na ordem correta sem repetição da instrução' },
        { code: 'AB3-OU01', level: 3, domainId: 'ouvinte', title: 'Compreende instruções com modificadores de negação, quantidade ou localização espacial', criterion: 'Seleciona corretamente itens aplicando critérios como "não é" ou "todos menos"' },
        { code: 'AB3-OU02', level: 3, domainId: 'ouvinte', title: 'Responde a instruções coletivas emitidas para pequeno grupo sem precisar de chamada individual', criterion: 'Acompanha comandos de roda ou sala em 4 de 5 oportunidades' },
        { code: 'AB3-OU03', level: 3, domainId: 'ouvinte', title: 'Segue sequências de três etapas relacionadas durante atividade lúdica ou pré-escolar', criterion: 'Retém e conclui os 3 passos de forma autônoma' },

        // 4. Percepção Visual e Emparelhamento (MTS) (9 marcos)
        { code: 'AB1-MT01', level: 1, domainId: 'percepcao_mts', title: 'Acompanha visualmente objeto em movimento e realiza encaixe simples de formas em tabuleiro', criterion: 'Completa tabuleiro de 3 a 5 encaixes de modo independente' },
        { code: 'AB1-MT02', level: 1, domainId: 'percepcao_mts', title: 'Realiza emparelhamento de objetos idênticos (3D para 3D) em campo de 3 comparações', criterion: 'Acerta 80% em 10 tentativas sem dica gestual' },
        { code: 'AB1-MT03', level: 1, domainId: 'percepcao_mts', title: 'Emparelha figuras idênticas (2D para 2D) em campo estruturado de 4 estímulos', criterion: 'Mantém escaneamento visual da matriz antes da seleção' },
        { code: 'AB2-MT01', level: 2, domainId: 'percepcao_mts', title: 'Realiza emparelhamento cruzado entre objeto real e fotografia correspondente (3D para 2D)', criterion: 'Emparelha ao menos 15 pares distintos em campo de 6 opções' },
        { code: 'AB2-MT02', level: 2, domainId: 'percepcao_mts', title: 'Emparelha estímulos não idênticos da mesma classe (ex.: dois modelos diferentes de cadeira)', criterion: 'Generaliza conceito visual para exemplares variados com 80% de acerto' },
        { code: 'AB2-MT03', level: 2, domainId: 'percepcao_mts', title: 'Classifica conjuntos de figuras por cor, forma ou categoria semântica em recipientes separados', criterion: 'Ordena 12 itens em 3 categorias com mínimo erro' },
        { code: 'AB3-MT01', level: 3, domainId: 'percepcao_mts', title: 'Completa padrões visuais sequenciais (ABAB e AABB) usando blocos, contas ou cartões', criterion: 'Continua sequência lógica corretamente em 4 de 5 modelos' },
        { code: 'AB3-MT02', level: 3, domainId: 'percepcao_mts', title: 'Replica construções tridimensionais de 4 a 6 peças observando modelo pronto ou cartão 2D', criterion: 'Reproduz orientação espacial e cores com fidelidade' },
        { code: 'AB3-MT03', level: 3, domainId: 'percepcao_mts', title: 'Emparelha associações conceituais por uso conjunto ou relação lógica (ex.: chuva e guarda-chuva)', criterion: 'Resolve ao menos 15 pares associativos independentemente' },

        // 5. Imitação Motora e com Objetos (9 marcos)
        { code: 'AB1-IM01', level: 1, domainId: 'imitacao_motora', title: 'Imita movimentos motores amplos simples após modelo imediato do aplicador', criterion: 'Reproduz 6 ações amplas sem ajuda física' },
        { code: 'AB1-IM02', level: 1, domainId: 'imitacao_motora', title: 'Imita ações funcionais simples com objetos do cotidiano ou brinquedos sonoros', criterion: 'Reproduz 8 ações com objetos mantendo atenção ao modelo' },
        { code: 'AB1-IM03', level: 1, domainId: 'imitacao_motora', title: 'Imita movimentos faciais ou gestos comunicativos básicos (mandar beijo, dar tchau, apontar)', criterion: 'Reproduz 4 gestos em contexto natural de interação' },
        { code: 'AB2-IM01', level: 2, domainId: 'imitacao_motora', title: 'Imita movimentos motores finos envolvendo dedos e coordenação bilateral', criterion: 'Executa ao menos 6 configurações finas sob comando "faz igual"' },
        { code: 'AB2-IM02', level: 2, domainId: 'imitacao_motora', title: 'Imita sequências de duas ações motoras consecutivas em ordem correta', criterion: 'Executa ambos os passos sem repetir a demonstração' },
        { code: 'AB2-IM03', level: 2, domainId: 'imitacao_motora', title: 'Demonstra imitação generalizada reproduzindo ações novas na primeira apresentação', criterion: 'Reproduz 5 ações inéditas sem treino prévio específico' },
        { code: 'AB3-IM01', level: 3, domainId: 'imitacao_motora', title: 'Imita sequências de 3 ações motoras ou coreografias rítmicas acompanhando música', criterion: 'Mantém sincronia motora e ordem da sequência' },
        { code: 'AB3-IM02', level: 3, domainId: 'imitacao_motora', title: 'Observa e imita espontaneamente ações lúdicas de colegas durante atividade compartilhada', criterion: 'Reproduz ação do par em ambiente natural sem comando do adulto' },
        { code: 'AB3-IM03', level: 3, domainId: 'imitacao_motora', title: 'Realiza imitação diferida reproduzindo esquema aprendido após intervalo de minutos', criterion: 'Aplica rotina observada anteriormente no momento funcional adequado' },

        // 6. Ecoico e Repertório Vocal (9 marcos)
        { code: 'AB1-EC01', level: 1, domainId: 'ecoico_vocal', title: 'Emite vocalizações variadas ou sons vocálicos em resposta imediata ao modelo vocal do adulto', criterion: 'Produz ao menos 5 sons distintos sob controle ecoico' },
        { code: 'AB1-EC02', level: 1, domainId: 'ecoico_vocal', title: 'Repete sílabas simples (CV) e onomatopeias lúdicas com correspondência ponto a ponto aproximada', criterion: 'Reproduz 10 modelos silábicos ou onomatopeias em contexto lúdico' },
        { code: 'AB1-EC03', level: 1, domainId: 'ecoico_vocal', title: 'Repete palavras dissílabas familiares com inteligibilidade funcional', criterion: 'Acerta ao menos 10 palavras funcionais em 4 de 5 tentativas' },
        { code: 'AB2-EC01', level: 2, domainId: 'ecoico_vocal', title: 'Repete palavras trissílabas e combinações de duas palavras preservando tonicidade', criterion: 'Mantém estrutura silábica sem omissão da sílaba inicial' },
        { code: 'AB2-EC02', level: 2, domainId: 'ecoico_vocal', title: 'Modula volume, ritmo ou entonação vocal acompanhando o modelo apresentado', criterion: 'Diferencia fala baixa, fala clara e ritmo lento sob modelo' },
        { code: 'AB2-EC03', level: 2, domainId: 'ecoico_vocal', title: 'Repete frases curtas de 3 a 4 palavras mantendo ordem sintática correta', criterion: 'Reproduz 8 de 10 frases funcionais sem omissão de palavras-chave' },
        { code: 'AB3-EC01', level: 3, domainId: 'ecoico_vocal', title: 'Repete palavras novas de maior complexidade fonológica na primeira ou segunda tentativa', criterion: 'Demonstra repertório ecoico generalizado para novos vocábulos' },
        { code: 'AB3-EC02', level: 3, domainId: 'ecoico_vocal', title: 'Repete recados curtos ou sequências verbais de 5 ou mais palavras com clareza', criterion: 'Retém e reproduz mensagem completa para outro interlocutor' },
        { code: 'AB3-EC03', level: 3, domainId: 'ecoico_vocal', title: 'Ajusta pronúncia após correção fonológica suave em palavras complexas', criterion: 'Realiza autocorreção imediata mediante modelo auditivo claro' },

        // 7. Intraverbal e Diálogo (9 marcos)
        { code: 'AB1-IV01', level: 1, domainId: 'intraverbal', title: 'Completa lacunas finais de músicas infantis e brincadeiras cantadas familiares', criterion: 'Preenche ao menos 5 refrões ou rimas conhecidas sem dica visual' },
        { code: 'AB1-IV02', level: 1, domainId: 'intraverbal', title: 'Completa associações verbais cotidianas simples (ex.: "o cachorro faz...", "lava a...")', criterion: 'Responde corretamente a 10 frases de preenchimento rotineiras' },
        { code: 'AB1-IV03', level: 1, domainId: 'intraverbal', title: 'Responde ao próprio nome e à idade quando perguntado em interação social', criterion: 'Emite resposta consistente com interlocutores diferentes' },
        { code: 'AB2-IV01', level: 2, domainId: 'intraverbal', title: 'Responde perguntas diretas sobre função, categoria ou associação sem apoio de figuras', criterion: 'Acerta ao menos 20 perguntas intraverbais variadas (ex.: "o que usamos para cortar?")' },
        { code: 'AB2-IV02', level: 2, domainId: 'intraverbal', title: 'Fornece múltiplos exemplares pertencentes a uma mesma categoria solicitada verbalmente', criterion: 'Cita ao menos 3 itens válidos para 5 categorias (frutas, animais, cores, roupas, brinquedos)' },
        { code: 'AB2-IV03', level: 2, domainId: 'intraverbal', title: 'Responde perguntas simples sobre eventos recentes da rotina (o que comeu, com quem veio)', criterion: 'Relata fatos reais coerentes sem apoio visual imediato' },
        { code: 'AB3-IV01', level: 3, domainId: 'intraverbal', title: 'Responde perguntas complexas envolvendo causa, consequência ou solução ("por quê?", "o que fazer se...")', criterion: 'Fornece respostas contextualmente coerentes em 4 de 5 cenários' },
        { code: 'AB3-IV02', level: 3, domainId: 'intraverbal', title: 'Mantém diálogo recíproco de 4 ou mais trocas sobre tema proposto pelo parceiro', criterion: 'Comenta e faz pergunta relacionada preservando o assunto' },
        { code: 'AB3-IV03', level: 3, domainId: 'intraverbal', title: 'Reconta história curta ou episódio vivido preservando sequência lógica e personagens', criterion: 'Apresenta início, desenvolvimento e desfecho compreensíveis' },

        // 8. Brincar Independente e Simbólico (9 marcos)
        { code: 'AB1-BR01', level: 1, domainId: 'brincar_simbolico', title: 'Manipula brinquedos de causa e efeito e encaixe de forma funcional por 3 minutos', criterion: 'Explora itens sem uso exclusivamente repetitivo ou restrito' },
        { code: 'AB1-BR02', level: 1, domainId: 'brincar_simbolico', title: 'Alterna entre 3 brinquedos diferentes de maneira autônoma durante tempo livre estruturado', criterion: 'Mantém engajamento adequado sem buscar fuga ou desorganização' },
        { code: 'AB1-BR03', level: 1, domainId: 'brincar_simbolico', title: 'Realiza ações lúdicas funcionais simples direcionadas a bonecos ou carrinhos', criterion: 'Executa ao menos 4 esquemas de ação apropriados ao objeto' },
        { code: 'AB2-BR01', level: 2, domainId: 'brincar_simbolico', title: 'Constrói montagens com propósito (torre, garagem, estrada) utilizando blocos ou peças', criterion: 'Sustenta atividade construtiva por 5 a 8 minutos com variação' },
        { code: 'AB2-BR02', level: 2, domainId: 'brincar_simbolico', title: 'Desenvolve sequência simbólica de 3 ações conectadas no faz de conta', criterion: 'Encadeia enredo simples sem necessidade de comando a cada passo' },
        { code: 'AB2-BR03', level: 2, domainId: 'brincar_simbolico', title: 'Participa de jogos estruturados simples de tabuleiro ou memória aguardando turno', criterion: 'Completa partida curta seguindo a regra básica combinada' },
        { code: 'AB3-BR01', level: 3, domainId: 'brincar_simbolico', title: 'Realiza substituição simbólica criativa atribuindo novas funções a objetos neutros', criterion: 'Demonstra jogo imaginativo flexível em sessões diferentes' },
        { code: 'AB3-BR02', level: 3, domainId: 'brincar_simbolico', title: 'Sustenta brincadeira sociodramática com papéis definidos junto a adulto ou colega', criterion: 'Mantém interação temática por 10 minutos com diálogos coerentes' },
        { code: 'AB3-BR03', level: 3, domainId: 'brincar_simbolico', title: 'Propõe regras ou variações lúdicas e aceita adaptações sugeridas pelo parceiro', criterion: 'Demonstra flexibilidade lúdica durante jogo compartilhado' },

        // 9. Interação Social com Pares (9 marcos)
        { code: 'AB1-SP01', level: 1, domainId: 'interacao_pares', title: 'Permanece confortavelmente próximo a outra criança em atividade paralela estruturada', criterion: 'Tolera proximidade de par por 5 minutos sem evitação ou agressividade' },
        { code: 'AB1-SP02', level: 1, domainId: 'interacao_pares', title: 'Responde a cumprimentos, entrega ou oferecimento de brinquedo iniciado por colega', criterion: 'Olha, recebe ou retribui gesto em 4 de 5 oportunidades' },
        { code: 'AB1-SP03', level: 1, domainId: 'interacao_pares', title: 'Participa de troca de turno simples com par usando bola, bolha de sabão ou escorregador', criterion: 'Realiza 3 ciclos de espera e execução com mediação leve' },
        { code: 'AB2-SP01', level: 2, domainId: 'interacao_pares', title: 'Inicia aproximação social convidando colega ou mostrando brinquedo de interesse', criterion: 'Inicia interação espontânea ao menos 2 vezes na sessão em dupla' },
        { code: 'AB2-SP02', level: 2, domainId: 'interacao_pares', title: 'Compartilha materiais coletivos em atividade de mesa solicitando e cedendo itens', criterion: 'Divide recursos sem retenção rígida ou disputa física' },
        { code: 'AB2-SP03', level: 2, domainId: 'interacao_pares', title: 'Responde a comentários ou perguntas de colegas durante brincadeira conjunta', criterion: 'Mantém reciprocidade verbal ou via CAA com pares' },
        { code: 'AB3-SP01', level: 3, domainId: 'interacao_pares', title: 'Coopera em tarefa com objetivo comum (montar circuito, quebra-cabeça grande ou pintura)', criterion: 'Coordena ações com colega até concluir o produto final' },
        { code: 'AB3-SP02', level: 3, domainId: 'interacao_pares', title: 'Lida com derrota ou erro em jogo competitivo mantendo postura respeitosa', criterion: 'Permanece no grupo e aceita nova rodada sem desregulação severa' },
        { code: 'AB3-SP03', level: 3, domainId: 'interacao_pares', title: 'Negocia turnos, escolhas de brincadeira e resolução pacífica de desacordos', criterion: 'Aplica combinados verbais com suporte mínimo do terapeuta' },

        // 10. Regulação e Redução de Barreiras à Aprendizagem (9 marcos)
        { code: 'AB1-RB01', level: 1, domainId: 'regulacao_barreiras', title: 'Aceita pareamento positivo na sala e aproxima-se do terapeuta como fonte de reforço', criterion: 'Engaja-se em rotinas de entrada sem resistência prolongada' },
        { code: 'AB1-RB02', level: 1, domainId: 'regulacao_barreiras', title: 'Permanece sentado ou na estação de trabalho durante bloco curto de demandas (2 a 3 minutos)', criterion: 'Conclui sequência breve antes de receber acesso ao reforçador' },
        { code: 'AB1-RB03', level: 1, domainId: 'regulacao_barreiras', title: 'Aceita correção de erro neutra e retoma tentativa subsequente sem escalada emocional', criterion: 'Tolera procedimento de correção em 80% das oportunidades' },
        { code: 'AB2-RB01', level: 2, domainId: 'regulacao_barreiras', title: 'Transita entre atividade de alta preferência e demanda instrucional com aviso prévio visual', criterion: 'Inicia nova atividade em até 30 segundos após sinal de transição' },
        { code: 'AB2-RB02', level: 2, domainId: 'regulacao_barreiras', title: 'Tolera espera programada com economia de fichas ou cronômetro visual sem fuga', criterion: 'Aguarda intervalo combinado (1 a 3 minutos) mantendo comportamento adequado' },
        { code: 'AB2-RB03', level: 2, domainId: 'regulacao_barreiras', title: 'Substitui comportamento interferente por resposta de comunicação funcional ensinada (FCT)', criterion: 'Solicita pausa, ajuda ou item adequadamente em 4 de 5 momentos de frustração' },
        { code: 'AB3-RB01', level: 3, domainId: 'regulacao_barreiras', title: 'Mantém desempenho sob esquema intermitente de reforçamento social e elogio natural', criterion: 'Conclui blocos de 8 a 10 demandas sem reforçador tangível imediato' },
        { code: 'AB3-RB02', level: 3, domainId: 'regulacao_barreiras', title: 'Aplica estratégia de autorregulação sensorial ou respiratória ao perceber desconforto', criterion: 'Sinaliza necessidade de regulação antes da crise completa' },
        { code: 'AB3-RB03', level: 3, domainId: 'regulacao_barreiras', title: 'Generaliza habilidades adquiridas entre diferentes aplicadores, materiais e ambientes', criterion: 'Mantém 80% ou mais de acerto em ao menos 2 contextos ou terapeutas distintos' },
    ],
}
