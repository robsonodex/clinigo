import type { ClinicalAssessmentProtocol } from './types'
import { ABA_COMUNICACAO_OPERANTES_PROTOCOL } from './protocols/aba-comunicacao-operantes'
import { AUTONOMIA_AVDS_PRONTIDAO_PROTOCOL } from './protocols/autonomia-avds-prontidao'
import { DESENVOLVIMENTO_INFANTIL_0_6_PROTOCOL } from './protocols/desenvolvimento-infantil-0-6'

export {
    ABA_COMUNICACAO_OPERANTES_PROTOCOL,
    AUTONOMIA_AVDS_PRONTIDAO_PROTOCOL,
    DESENVOLVIMENTO_INFANTIL_0_6_PROTOCOL,
}

/**
 * Catalogo Nativo Autoral de Protocolos de Avaliacao e Reavaliacao Clinica do CliniGo.
 *
 * Estrutura clinica baseada nos dominios desenvolvimentais do Modelo Denver de Intervencao Precoce
 * (ESDM - 4 niveis de 12 a 48 meses), alem de protocolos estruturados para Fonoaudiologia,
 * Psicologia e Psicopedagogia. Todos os enunciados sao autorais em portugues clinico.
 * Clinicas licenciadas tambem podem cadastrar ou importar seus proprios checklists via CSV.
 */

export const DENVER_ESDM_PROTOCOL: ClinicalAssessmentProtocol = {
    key: 'denver_esdm',
    name: 'Modelo Denver de Intervenção Precoce (ESDM)',
    shortName: 'Denver (ESDM)',
    specialty: 'denver_esdm',
    description:
        'Checklist desenvolvimental estruturado em 4 níveis (12 a 48 meses) e 10 domínios clínicos com pontuação +, +/-, - e N/A, ciclo padrão de reavaliação de 12 semanas (90 dias) ou semestral (180 dias) e geração automática de gráficos comparativos.',
    isNative: true,
    defaultReassessmentDays: 90,
    levels: [
        { level: 1, label: 'Nível 1', ageRange: '12 a 18 meses' },
        { level: 2, label: 'Nível 2', ageRange: '18 a 24 meses' },
        { level: 3, label: 'Nível 3', ageRange: '24 a 36 meses' },
        { level: 4, label: 'Nível 4', ageRange: '36 a 48 meses' },
    ],
    domains: [
        { id: 'com_receptiva', label: 'Comunicação Receptiva', shortLabel: 'Com. Receptiva' },
        { id: 'com_expressiva', label: 'Comunicação Expressiva', shortLabel: 'Com. Expressiva' },
        { id: 'social_ac', label: 'Atenção Compartilhada e Social', shortLabel: 'Social / AC' },
        { id: 'imitacao', label: 'Imitação', shortLabel: 'Imitação' },
        { id: 'cognicao', label: 'Cognição', shortLabel: 'Cognição' },
        { id: 'brincar', label: 'Brincar', shortLabel: 'Brincar' },
        { id: 'motora_fina', label: 'Motricidade Fina', shortLabel: 'Motora Fina' },
        { id: 'motora_grossa', label: 'Motricidade Grossa', shortLabel: 'Motora Grossa' },
        { id: 'comportamento', label: 'Comportamento e Regulação', shortLabel: 'Comportamento' },
        { id: 'independencia', label: 'Independência Pessoal', shortLabel: 'Autonomia' },
    ],
    items: [
        // ===== NIVEL 1 (12 a 18 meses) =====
        { code: 'D1-CR01', level: 1, domainId: 'com_receptiva', title: 'Orienta o olhar e atende prontamente ao ser chamado pelo próprio nome', criterion: 'Resposta consistente em 4 de 5 chamadas sem apoio físico' },
        { code: 'D1-CR02', level: 1, domainId: 'com_receptiva', title: 'Responde a comandos rotineiros simples acompanhados de gesto natural (ex.: vem, dá, senta)', criterion: 'Executa ao menos 5 instruções familiares em contexto lúdico' },
        { code: 'D1-CE01', level: 1, domainId: 'com_expressiva', title: 'Utiliza gestos comunicativos intencionais (estender, alcançar ou apontar) para solicitar item desejado', criterion: 'Inicia pedido com contato visual coordenado em rotinas naturais' },
        { code: 'D1-CE02', level: 1, domainId: 'com_expressiva', title: 'Produz vocalizações intencionais ou aproximações de palavras dirigidas ao interlocutor', criterion: 'Emite sons funcionais com intenção comunicativa durante a brincadeira' },
        { code: 'D1-SO01', level: 1, domainId: 'social_ac', title: 'Sustenta contato visual responsivo em rotinas socioafetivas e jogos sensoriais', criterion: 'Alterna olhar entre objeto e adulto com sorriso ou resposta social' },
        { code: 'D1-SO02', level: 1, domainId: 'social_ac', title: 'Segue o apontar distal ou proximal do adulto para compartilhar foco de interesse', criterion: 'Direciona o olhar ao objeto indicado em 4 de 5 oportunidades' },
        { code: 'D1-IM01', level: 1, domainId: 'imitacao', title: 'Imita ações motoras simples com objetos familiares durante o brincar (ex.: bater tambor, sacudir chocalho)', criterion: 'Reproduz ao menos 6 ações com objetos de forma imediata' },
        { code: 'D1-IM02', level: 1, domainId: 'imitacao', title: 'Imita gestos corporais amplos em músicas e brincadeiras interativas (ex.: bater palmas, dar tchau)', criterion: 'Reproduz ao menos 4 gestos motores sem modelagem física' },
        { code: 'D1-CG01', level: 1, domainId: 'cognicao', title: 'Realiza pareamento visual simples de objetos idênticos ou formas básicas em tabuleiro', criterion: 'Pareia corretamente ao menos 3 objetos ou formas idênticas' },
        { code: 'D1-CG02', level: 1, domainId: 'cognicao', title: 'Demonstra permanência do objeto buscando brinquedo parcialmente ou totalmente oculto', criterion: 'Retira barreira ou pano para recuperar item desejado' },
        { code: 'D1-BR01', level: 1, domainId: 'brincar', title: 'Explora brinquedos de causa e efeito de modo funcional (apertar, encaixar, empurrar)', criterion: 'Aciona mecanismos com propósito em 4 ou mais brinquedos distintos' },
        { code: 'D1-BR02', level: 1, domainId: 'brincar', title: 'Participa de turnos curtos de troca com o terapeuta usando bola, carrinho ou blocos', criterion: 'Mantém ao menos 3 trocas consecutivas de turno na mesma atividade' },
        { code: 'D1-MF01', level: 1, domainId: 'motora_fina', title: 'Realiza preensão em pinça para pegar objetos pequenos e inseri-los em recipiente', criterion: 'Transfere itens pequenos com precisão sem auxílio manual' },
        { code: 'D1-MF02', level: 1, domainId: 'motora_fina', title: 'Empilha 2 a 3 blocos e rabisca espontaneamente com giz grosso em papel', criterion: 'Mantém preensão funcional na tarefa gráfica ou construtiva' },
        { code: 'D1-MG01', level: 1, domainId: 'motora_grossa', title: 'Desloca-se com estabilidade no tatame e supera pequenos obstáculos baixos', criterion: 'Marcha independente ou deslocamento seguro sem quedas frequentes' },
        { code: 'D1-MG02', level: 1, domainId: 'motora_grossa', title: 'Rola, lança ou chuta bola grande em interação direcionada com o adulto', criterion: 'Participa ativamente da troca motora mantendo equilíbrio' },
        { code: 'D1-CP01', level: 1, domainId: 'comportamento', title: 'Tolera encerramento ou transição de atividade preferida com apoio de rotina visual/verbal', criterion: 'Retoma regulação em até 2 minutos sem comportamento autolesivo' },
        { code: 'D1-CP02', level: 1, domainId: 'comportamento', title: 'Aceita redirecionamento do adulto quando orientado a interromper ação insegura', criterion: 'Responde ao comando de pausa ou alternativa funcional' },
        { code: 'D1-IP01', level: 1, domainId: 'independencia', title: 'Coopera ativamente nos momentos de alimentação segurando copo ou alimentos com as mãos', criterion: 'Participa da rotina alimentar com postura funcional' },
        { code: 'D1-IP02', level: 1, domainId: 'independencia', title: 'Colabora na rotina de vestuário e higiene estendendo braços, pernas ou mãos ao ser orientado', criterion: 'Engaja-se com cooperação motora nas trocas diárias' },

        // ===== NIVEL 2 (18 a 24 meses) =====
        { code: 'D2-CR01', level: 2, domainId: 'com_receptiva', title: 'Identifica figuras, objetos comuns e partes do corpo sob solicitação verbal sem gesto', criterion: 'Aponta ou entrega corretamente 10 ou mais itens nomeados' },
        { code: 'D2-CR02', level: 2, domainId: 'com_receptiva', title: 'Cumpre instruções verbais de um passo envolvendo ação e objeto (ex.: coloca o cubo na caixa)', criterion: 'Executa ao menos 8 comandos funcionais sem dica gestual' },
        { code: 'D2-CE01', level: 2, domainId: 'com_expressiva', title: 'Produz espontaneamente palavras isoladas, sinais ou recursos de CAA para pedir e nomear', criterion: 'Utiliza repertório funcional de ao menos 15 itens comunicativos' },
        { code: 'D2-CE02', level: 2, domainId: 'com_expressiva', title: 'Combina gesto e vocalização/palavra para recusar, pedir repetição ou chamar atenção', criterion: 'Usa comunicação funcional para 3 ou mais funções pragmáticas' },
        { code: 'D2-SO01', level: 2, domainId: 'social_ac', title: 'Inicia atenção compartilhada mostrando ou apontando objeto interessante para o adulto', criterion: 'Coordena olhar entre objeto e adulto com intenção de compartilhar' },
        { code: 'D2-SO02', level: 2, domainId: 'social_ac', title: 'Demonstra interesse por pares observando, aproximando-se ou imitando colega na sala', criterion: 'Mantém proximidade tranquila e resposta social a outra criança' },
        { code: 'D2-IM01', level: 2, domainId: 'imitacao', title: 'Imita sequências de duas ações distintas com brinquedos no contexto do brincar', criterion: 'Reproduz sequência completa após modelo único do adulto' },
        { code: 'D2-IM02', level: 2, domainId: 'imitacao', title: 'Imita sons ambientais, onomatopeias de animais e sílabas simples em interação lúdica', criterion: 'Reproduz ao menos 6 modelos vocais durante rotinas de brincadeira' },
        { code: 'D2-CG01', level: 2, domainId: 'cognicao', title: 'Classifica e pareia objetos ou imagens por cor primária ou categoria funcional básica', criterion: 'Agrupa corretamente itens em ao menos 2 categorias distintas' },
        { code: 'D2-CG02', level: 2, domainId: 'cognicao', title: 'Resolve quebra-cabeças de encaixe simples (3 a 5 peças) ajustando orientação espacial', criterion: 'Completa o encaixe de forma independente por tentativa orientada' },
        { code: 'D2-BR01', level: 2, domainId: 'brincar', title: 'Realiza ações simbólicas simples direcionadas a si mesmo ou a bonecos (dar comida, ninar)', criterion: 'Executa ao menos 4 esquemas de faz de conta funcionais' },
        { code: 'D2-BR02', level: 2, domainId: 'brincar', title: 'Permanece engajado em atividade estruturada conjunta por 5 a 8 minutos com alternância', criterion: 'Mantém foco compartilhado com mínimas fugas da atividade' },
        { code: 'D2-MF01', level: 2, domainId: 'motora_fina', title: 'Constrói torre com 4 a 6 blocos e abre/fecha recipientes com tampa simples', criterion: 'Demonstra coordenação bimanual estável nas tarefas' },
        { code: 'D2-MF02', level: 2, domainId: 'motora_fina', title: 'Imita traços verticais, horizontais ou circulares amplos com lápis/giz', criterion: 'Controla direção do traço sobre a folha com apoio postural' },
        { code: 'D2-MG01', level: 2, domainId: 'motora_grossa', title: 'Sobe e desce degraus baixos com apoio mínimo e corre com controle de parada', criterion: 'Alterna ou controla passadas sem perda frequente de equilíbrio' },
        { code: 'D2-MG02', level: 2, domainId: 'motora_grossa', title: 'Salta com os dois pés juntos no chão ou sobre marcação no tatame', criterion: 'Descola ambos os pés simultaneamente após modelo ou instrução' },
        { code: 'D2-CP01', level: 2, domainId: 'comportamento', title: 'Aguarda brevemente (15 a 30 segundos) por item desejado quando sinalizado esperar', criterion: 'Tolera espera curta sem escalada de comportamento interferente' },
        { code: 'D2-CP02', level: 2, domainId: 'comportamento', title: 'Utiliza pedido funcional alternativo em vez de choro ou empurrão ao enfrentar frustração', criterion: 'Substitui comportamento inadequado por pedido com apoio mínimo' },
        { code: 'D2-IP01', level: 2, domainId: 'independencia', title: 'Utiliza colher e copo aberto com autonomia progressiva durante lanches', criterion: 'Leva alimento à boca com derramamento mínimo' },
        { code: 'D2-IP02', level: 2, domainId: 'independencia', title: 'Retira peças simples de vestuário (meias, calçado com velcro) e lava as mãos com supervisão', criterion: 'Executa sequência básica de higiene e autocuidado' },

        // ===== NIVEL 3 (24 a 36 meses) =====
        { code: 'D3-CR01', level: 3, domainId: 'com_receptiva', title: 'Compreende comandos de dois passos relacionados e conceitos espaciais básicos (dentro, em cima, embaixo)', criterion: 'Executa sequência de 2 ações corretas em 4 de 5 tentativas' },
        { code: 'D3-CR02', level: 3, domainId: 'com_receptiva', title: 'Responde adequadamente a perguntas simples de identificação ("o que é?", "quem?", "onde?")', criterion: 'Fornece resposta coerente verbal, gestual ou via CAA' },
        { code: 'D3-CE01', level: 3, domainId: 'com_expressiva', title: 'Combina 2 a 3 palavras (ou símbolos) espontaneamente para pedidos, comentários e ações', criterion: 'Produz frases funcionais variadas em diferentes contextos' },
        { code: 'D3-CE02', level: 3, domainId: 'com_expressiva', title: 'Nomeia ações em imagens, atributos simples (grande/pequeno) e expressa estados básicos', criterion: 'Utiliza vocabulário funcional além de substantivos isolados' },
        { code: 'D3-SO01', level: 3, domainId: 'social_ac', title: 'Engaja-se em brincadeira recíproca com pares compartilhando materiais e respeitando vez', criterion: 'Participa de atividade em dupla por ao menos 5 minutos' },
        { code: 'D3-SO02', level: 3, domainId: 'social_ac', title: 'Cumprimenta, despede-se e reconhece emoções básicas (feliz, triste, bravo) em si e no outro', criterion: 'Responde socialmente a pistas emocionais de adultos e colegas' },
        { code: 'D3-IM01', level: 3, domainId: 'imitacao', title: 'Imita sequências de 3 ações lúdicas ou gestos finos de dedos em músicas e jogos', criterion: 'Reproduz sequência ordenada sem ajuda física' },
        { code: 'D3-IM02', level: 3, domainId: 'imitacao', title: 'Imita pares em atividades de grupo e brincadeiras motoras estruturadas', criterion: 'Observa e reproduz ação do colega em ambiente compartilhado' },
        { code: 'D3-CG01', level: 3, domainId: 'cognicao', title: 'Conta objetos com correspondência um a um até 5 e reconhece quantidade básica', criterion: 'Relaciona número falado a cada item apontado sem pular' },
        { code: 'D3-CG02', level: 3, domainId: 'cognicao', title: 'Identifica semelhanças, diferenças e associações por função entre objetos/figuras', criterion: 'Associa corretamente pares funcionais (ex.: escova/dente, colher/prato)' },
        { code: 'D3-BR01', level: 3, domainId: 'brincar', title: 'Desenvolve brincadeira simbólica sequenciada com enredo curto (ex.: cozinhar, servir, limpar)', criterion: 'Encadeia 3 ou mais ações coerentes no faz de conta' },
        { code: 'D3-BR02', level: 3, domainId: 'brincar', title: 'Aceita sugestões e expansões do parceiro dentro da brincadeira sem rigidez excessiva', criterion: 'Incorpora nova ideia proposta pelo terapeuta ou colega' },
        { code: 'D3-MF01', level: 3, domainId: 'motora_fina', title: 'Utiliza tesoura infantil para picotar papel e encaixa contas médias em cordão', criterion: 'Realiza coordenação bilateral com controle motor adequado' },
        { code: 'D3-MF02', level: 3, domainId: 'motora_fina', title: 'Copia formas pré-gráficas simples (círculo, cruz) segurando o lápis com preensão funcional', criterion: 'Mantém estabilidade de punho e traço reconhecível' },
        { code: 'D3-MG01', level: 3, domainId: 'motora_grossa', title: 'Mantém equilíbrio breve em um pé e caminha sobre linha ou circuito motor simples', criterion: 'Completa circuito de 3 estações motoras com coordenação' },
        { code: 'D3-MG02', level: 3, domainId: 'motora_grossa', title: 'Pedala triciclo ou impulsiona brinquedo de montar desviando de obstáculos', criterion: 'Coordena direção e propulsão de forma contínua' },
        { code: 'D3-CP01', level: 3, domainId: 'comportamento', title: 'Segue rotina visual de 3 a 4 atividades consecutivas guardando material ao finalizar', criterion: 'Conclui ciclo completo com autonomia nas transições' },
        { code: 'D3-CP02', level: 3, domainId: 'comportamento', title: 'Lida com pequenas mudanças imprevistas na rotina aceitando negociação verbal', criterion: 'Adapta-se à alteração com suporte verbal breve' },
        { code: 'D3-IP01', level: 3, domainId: 'independencia', title: 'Sinaliza necessidade fisiológica e participa ativamente do treino ou uso funcional do banheiro', criterion: 'Inicia pedido ou segue etapas de higiene pessoal com supervisão' },
        { code: 'D3-IP02', level: 3, domainId: 'independencia', title: 'Veste peças simples (camiseta ou bermuda) e seca as mãos de forma independente', criterion: 'Realiza etapas principais com mínima assistência' },

        // ===== NIVEL 4 (36 a 48 meses) =====
        { code: 'D4-CR01', level: 4, domainId: 'com_receptiva', title: 'Compreende histórias curtas ilustradas respondendo perguntas sobre personagens e acontecimentos', criterion: 'Responde corretamente 3 ou mais perguntas sobre narrativa curta' },
        { code: 'D4-CR02', level: 4, domainId: 'com_receptiva', title: 'Segue instruções complexas de três passos e noções temporais/comparativas (antes/depois, maior/menor)', criterion: 'Executa sequência completa preservando ordem lógica' },
        { code: 'D4-CE01', level: 4, domainId: 'com_expressiva', title: 'Constrói frases completas (4+ palavras) relatando eventos recentes ou descrevendo cenas', criterion: 'Usa verbos, pronomes e conectivos básicos com inteligibilidade' },
        { code: 'D4-CE02', level: 4, domainId: 'com_expressiva', title: 'Mantém diálogo breve (3+ trocas) no mesmo tópico fazendo e respondendo perguntas', criterion: 'Sustenta reciprocidade conversacional com adultos e pares' },
        { code: 'D4-SO01', level: 4, domainId: 'social_ac', title: 'Participa de jogos de regras simples com colegas aceitando ganhar ou perder', criterion: 'Aguarda vez, segue regra combinada e regula frustração' },
        { code: 'D4-SO02', level: 4, domainId: 'social_ac', title: 'Convida colegas para brincar e negocia papéis ou uso compartilhado de brinquedos', criterion: 'Inicia interação cooperativa espontânea com pares' },
        { code: 'D4-IM01', level: 4, domainId: 'imitacao', title: 'Reproduz construções com blocos ou desenhos simples observando modelo pronto', criterion: 'Analisa modelo visual e replica estrutura com fidelidade' },
        { code: 'D4-IM02', level: 4, domainId: 'imitacao', title: 'Acompanha coreografias, jogos de imitação em grupo e comandos coletivos de sala', criterion: 'Ajusta ritmo e postura ao grupo sem suporte individual contínuo' },
        { code: 'D4-CG01', level: 4, domainId: 'cognicao', title: 'Reconhece letras do próprio nome, quantidades até 10 e sequências lógicas simples (padrão ABAB)', criterion: 'Completa sequência lógica e associa quantidade ao numeral' },
        { code: 'D4-CG02', level: 4, domainId: 'cognicao', title: 'Ordena sequência temporal de 3 a 4 cenas (início, meio e fim) explicando o que ocorre', criterion: 'Organiza cartões narrativos com coerência causal' },
        { code: 'D4-BR01', level: 4, domainId: 'brincar', title: 'Sustenta brincadeira socio-dramática cooperativa assumindo papéis (médico, escola, mercado)', criterion: 'Mantém enredo compartilhado por 10+ minutos com troca de falas' },
        { code: 'D4-BR02', level: 4, domainId: 'brincar', title: 'Substitui objetos de forma imaginativa (ex.: bloco vira telefone) durante o brincar', criterion: 'Demonstra abstração simbólica espontânea em múltiplas sessões' },
        { code: 'D4-MF01', level: 4, domainId: 'motora_fina', title: 'Recorta sobre linhas retas/curvas suaves e colore respeitando limites aproximados', criterion: 'Demonstra destreza gráfica compatível com pré-alfabetização' },
        { code: 'D4-MF02', level: 4, domainId: 'motora_fina', title: 'Traça letras do próprio nome ou figura humana básica com preensão trípode funcional', criterion: 'Produz grafismo legível com controle de pressão' },
        { code: 'D4-MG01', level: 4, domainId: 'motora_grossa', title: 'Saltita em um pé, arremessa e agarra bola média com as duas mãos à curta distância', criterion: 'Coordena tempo de reação e equilíbrio dinâmico' },
        { code: 'D4-MG02', level: 4, domainId: 'motora_grossa', title: 'Sobe e desce escadas alternando os pés com segurança e autonomia', criterion: 'Realiza deslocamento alternado sem apoio constante' },
        { code: 'D4-CP01', level: 4, domainId: 'comportamento', title: 'Emprega estratégias ensinadas de autorregulação (pedir pausa, respirar, buscar ajuda) diante de dificuldade', criterion: 'Solicita suporte de modo funcional sem desorganização intensa' },
        { code: 'D4-CP02', level: 4, domainId: 'comportamento', title: 'Participa de atividades em pequeno grupo por 15 minutos respeitando combinados', criterion: 'Mantém atenção compartilhada e autocontrole coletivo' },
        { code: 'D4-IP01', level: 4, domainId: 'independencia', title: 'Realiza higiene pessoal completa (escovar dentes, lavar mãos, uso do banheiro) com supervisão verbal', criterion: 'Executa sequência completa de autocuidado com independência' },
        { code: 'D4-IP02', level: 4, domainId: 'independencia', title: 'Veste-se de forma independente (incluindo zíper/botões simples) e organiza seus pertences', criterion: 'Cuida da mochila, lancheira e vestuário em rotina escolar/clínica' },
    ],
}

export const FONOAUDIOLOGIA_PROTOCOL: ClinicalAssessmentProtocol = {
    key: 'fono_linguagem',
    name: 'Avaliação Fonoaudiológica Multidomínio',
    shortName: 'Fonoaudiologia',
    specialty: 'fonoaudiologia',
    description:
        'Protocolo clínico estruturado de linguagem receptiva, expressiva, pragmática, fala/fonologia, motricidade orofacial e CAA com gráfico evolutivo automático.',
    isNative: true,
    defaultReassessmentDays: 180,
    levels: [
        { level: 1, label: 'Etapa 1', ageRange: 'Bases Comunicativas' },
        { level: 2, label: 'Etapa 2', ageRange: 'Expansão Linguística' },
        { level: 3, label: 'Etapa 3', ageRange: 'Discurso e Fluência' },
    ],
    domains: [
        { id: 'ling_receptiva', label: 'Linguagem Receptiva', shortLabel: 'Receptiva' },
        { id: 'ling_expressiva', label: 'Linguagem Expressiva', shortLabel: 'Expressiva' },
        { id: 'pragmatica', label: 'Pragmática e Interação', shortLabel: 'Pragmática' },
        { id: 'fala_fonologia', label: 'Fala e Fonologia', shortLabel: 'Fala / Fonologia' },
        { id: 'motricidade_orofacial', label: 'Motricidade Orofacial', shortLabel: 'Mot. Orofacial' },
        { id: 'caa_funcional', label: 'CAA e Comunicação Alternativa', shortLabel: 'CAA Funcional' },
    ],
    items: [
        { code: 'FN1-LR01', level: 1, domainId: 'ling_receptiva', title: 'Atende ao chamado auditivo e localiza fonte sonora com resposta consistente' },
        { code: 'FN1-LR02', level: 1, domainId: 'ling_receptiva', title: 'Compreende vocabulário receptivo de rotina e ordens simples de 1 passo' },
        { code: 'FN2-LR01', level: 2, domainId: 'ling_receptiva', title: 'Compreende instruções de 2 a 3 etapas e categorias semânticas funcionais' },
        { code: 'FN3-LR01', level: 3, domainId: 'ling_receptiva', title: 'Interpreta inferências simples, narrativas curtas e linguagem figurada básica' },

        { code: 'FN1-LE01', level: 1, domainId: 'ling_expressiva', title: 'Emite vocalizações comunicativas, gestos representativos ou primeiras palavras funcionais' },
        { code: 'FN2-LE01', level: 2, domainId: 'ling_expressiva', title: 'Combina palavras em frases funcionais com uso de verbos e adjetivos' },
        { code: 'FN2-LE02', level: 2, domainId: 'ling_expressiva', title: 'Nomeia figuras, ações e categorias semânticas sob demanda e espontaneamente' },
        { code: 'FN3-LE01', level: 3, domainId: 'ling_expressiva', title: 'Constrói narrativa coerente com início, meio e fim mantendo coesão gramatical' },

        { code: 'FN1-PR01', level: 1, domainId: 'pragmatica', title: 'Inicia e responde a turnos comunicativos básicos com contato visual funcional' },
        { code: 'FN2-PR01', level: 2, domainId: 'pragmatica', title: 'Solicita esclarecimento, comenta eventos e alterna turnos em conversa curta' },
        { code: 'FN3-PR01', level: 3, domainId: 'pragmatica', title: 'Mantém tópico conversacional, repara quebras de comunicação e ajusta fala ao interlocutor' },

        { code: 'FN1-FF01', level: 1, domainId: 'fala_fonologia', title: 'Produz inventário silábico inicial (CV / CVCV) com clareza em palavras familiares' },
        { code: 'FN2-FF01', level: 2, domainId: 'fala_fonologia', title: 'Articula fonemas esperados para faixa etária sem omissões/substituições generalizadas' },
        { code: 'FN3-FF01', level: 3, domainId: 'fala_fonologia', title: 'Mantém inteligibilidade de fala acima de 80% para interlocutores não familiares e fluência adequada' },

        { code: 'FN1-MO01', level: 1, domainId: 'motricidade_orofacial', title: 'Apresenta vedamento labial habitual, respiração nasal predominante e tônus adequado' },
        { code: 'FN2-MO01', level: 2, domainId: 'motricidade_orofacial', title: 'Realiza mastigação bilateral eficiente e deglutição funcional sem interposição lingual' },
        { code: 'FN3-MO01', level: 3, domainId: 'motricidade_orofacial', title: 'Coordena praxias orofaciais voluntárias e articulação precisa em fala encadeada' },

        { code: 'FN1-CA01', level: 1, domainId: 'caa_funcional', title: 'Seleciona símbolo ou figura de CAA para solicitar item altamente preferido' },
        { code: 'FN2-CA01', level: 2, domainId: 'caa_funcional', title: 'Navega em prancha ou aplicativo de CAA discriminando múltiplas categorias de vocabulário' },
        { code: 'FN3-CA01', level: 3, domainId: 'caa_funcional', title: 'Combina símbolos em frases funcionais para comentar, perguntar e relatar rotina' },
    ],
}

export const PSICOLOGIA_PROTOCOL: ClinicalAssessmentProtocol = {
    key: 'psico_desenvolvimento',
    name: 'Avaliação Psicológica Socioemocional e Comportamental',
    shortName: 'Psicologia',
    specialty: 'psicologia',
    description:
        'Checklist estruturado para acompanhamento de regulação emocional, habilidades sociais, flexibilidade cognitiva, atenção e comportamento adaptativo.',
    isNative: true,
    defaultReassessmentDays: 180,
    levels: [
        { level: 1, label: 'Nível 1', ageRange: 'Base Regulatória' },
        { level: 2, label: 'Nível 2', ageRange: 'Interação e Estratégias' },
        { level: 3, label: 'Nível 3', ageRange: 'Autonomia Socioemocional' },
    ],
    domains: [
        { id: 'regulacao_emocional', label: 'Regulação Emocional', shortLabel: 'Reg. Emocional' },
        { id: 'habilidades_sociais', label: 'Habilidades Sociais', shortLabel: 'Hab. Sociais' },
        { id: 'flexibilidade', label: 'Flexibilidade Cognitiva', shortLabel: 'Flexibilidade' },
        { id: 'controle_inibitorio', label: 'Atenção e Controle Inibitório', shortLabel: 'Controle Inib.' },
        { id: 'adaptativo', label: 'Comportamento Adaptativo', shortLabel: 'Adaptativo' },
    ],
    items: [
        { code: 'PS1-RE01', level: 1, domainId: 'regulacao_emocional', title: 'Identifica estados emocionais básicos (alegria, tristeza, raiva, medo) em figuras e em si' },
        { code: 'PS2-RE01', level: 2, domainId: 'regulacao_emocional', title: 'Aceita e aplica estratégia de autorregulação com mediação do adulto diante de frustração' },
        { code: 'PS3-RE01', level: 3, domainId: 'regulacao_emocional', title: 'Nomeia gatilhos emocionais e seleciona estratégia funcional de enfrentamento autonomamente' },

        { code: 'PS1-HS01', level: 1, domainId: 'habilidades_sociais', title: 'Responde a cumprimentos, mantém proximidade confortável e aceita convite para atividade' },
        { code: 'PS2-HS01', level: 2, domainId: 'habilidades_sociais', title: 'Compartilha materiais, aguarda sua vez e reconhece limites básicos do outro' },
        { code: 'PS3-HS01', level: 3, domainId: 'habilidades_sociais', title: 'Resolve pequenos conflitos com pares utilizando negociação verbal e empatia' },

        { code: 'PS1-FL01', level: 1, domainId: 'flexibilidade', title: 'Aceita alternar entre duas atividades conhecidas com aviso prévio visual ou verbal' },
        { code: 'PS2-FL01', level: 2, domainId: 'flexibilidade', title: 'Tolera alterações imprevistas de rotina ou regras de jogo sem desorganização prolongada' },
        { code: 'PS3-FL01', level: 3, domainId: 'flexibilidade', title: 'Formula soluções alternativas diante de um erro ou obstáculo mantendo foco na tarefa' },

        { code: 'PS1-CI01', level: 1, domainId: 'controle_inibitorio', title: 'Sustenta atenção em tarefa dirigida por 5 a 10 minutos com redirecionamento pontual' },
        { code: 'PS2-CI01', level: 2, domainId: 'controle_inibitorio', title: 'Inibe resposta impulsiva aguardando instrução completa antes de agir' },
        { code: 'PS3-CI01', level: 3, domainId: 'controle_inibitorio', title: 'Monitora o próprio desempenho, corrige erros e conclui tarefas em ambiente com distratores' },

        { code: 'PS1-AD01', level: 1, domainId: 'adaptativo', title: 'Segue combinados essenciais de convivência na clínica e em casa' },
        { code: 'PS2-AD01', level: 2, domainId: 'adaptativo', title: 'Solicita ajuda de forma assertiva quando não consegue realizar uma tarefa' },
        { code: 'PS3-AD01', level: 3, domainId: 'adaptativo', title: 'Demonstra iniciativa e responsabilidade compatíveis com a idade em rotinas diárias' },
    ],
}

export const PSICOPEDAGOGIA_PROTOCOL: ClinicalAssessmentProtocol = {
    key: 'psicopedagogia_clinica',
    name: 'Avaliação Psicopedagógica Clínica',
    shortName: 'Psicopedagogia',
    specialty: 'psicopedagogia',
    description:
        'Protocolo estruturado de habilidades pré-acadêmicas e escolares: consciência fonológica, leitura, escrita, raciocínio lógico-matemático e funções executivas.',
    isNative: true,
    defaultReassessmentDays: 180,
    levels: [
        { level: 1, label: 'Nível 1', ageRange: 'Pré-Alfabetização' },
        { level: 2, label: 'Nível 2', ageRange: 'Alfabetização e Consolidação' },
        { level: 3, label: 'Nível 3', ageRange: 'Fluência e Autonomia Escolar' },
    ],
    domains: [
        { id: 'consciencia_fonologica', label: 'Consciência Fonológica', shortLabel: 'Consc. Fonol.' },
        { id: 'leitura', label: 'Leitura e Compreensão', shortLabel: 'Leitura' },
        { id: 'escrita', label: 'Escrita e Ortografia', shortLabel: 'Escrita' },
        { id: 'matematica', label: 'Raciocínio Lógico-Matemático', shortLabel: 'Matemática' },
        { id: 'funcoes_executivas', label: 'Funções Executivas e Memória', shortLabel: 'Func. Executivas' },
    ],
    items: [
        { code: 'PP1-CF01', level: 1, domainId: 'consciencia_fonologica', title: 'Identifica rimas, aliterações e segmenta palavras simples em sílabas oralmente' },
        { code: 'PP2-CF01', level: 2, domainId: 'consciencia_fonologica', title: 'Associa grafema a fonema e realiza síntese fonêmica de sílabas simples e complexas' },
        { code: 'PP3-CF01', level: 3, domainId: 'consciencia_fonologica', title: 'Manipula fonemas (adição, subtração e transposição) com precisão e agilidade' },

        { code: 'PP1-LE01', level: 1, domainId: 'leitura', title: 'Reconhece letras do alfabeto, vogais e lê palavras familiares de alta frequência' },
        { code: 'PP2-LE01', level: 2, domainId: 'leitura', title: 'Decodifica frases e textos curtos respondendo perguntas literais sobre o conteúdo' },
        { code: 'PP3-LE01', level: 3, domainId: 'leitura', title: 'Apresenta fluência leitora adequada e realiza compreensão inferencial de textos escolares' },

        { code: 'PP1-ES01', level: 1, domainId: 'escrita', title: 'Escreve o próprio nome e realiza cópia orientada respeitando direcionalidade esquerda-direita' },
        { code: 'PP2-ES01', level: 2, domainId: 'escrita', title: 'Produz escrita alfabética de palavras e frases ditadas com segmentação adequada' },
        { code: 'PP3-ES01', level: 3, domainId: 'escrita', title: 'Elabora pequenos textos estruturados aplicando regras ortográficas regulares e pontuação básica' },

        { code: 'PP1-MT01', level: 1, domainId: 'matematica', title: 'Realiza contagem com correspondência termo a termo, seriação e comparação de quantidades' },
        { code: 'PP2-MT01', level: 2, domainId: 'matematica', title: 'Compreende valor posicional (unidade/dezena) e resolve adições e subtrações contextualizadas' },
        { code: 'PP3-MT01', level: 3, domainId: 'matematica', title: 'Interpreta enunciados matemáticos e seleciona operações adequadas para resolver problemas' },

        { code: 'PP1-FE01', level: 1, domainId: 'funcoes_executivas', title: 'Mantém atenção sustentada na atividade escolar e retém instruções de duas etapas' },
        { code: 'PP2-FE01', level: 2, domainId: 'funcoes_executivas', title: 'Organiza materiais, planeja ordem da tarefa e revisa acertos com checklist visual' },
        { code: 'PP3-FE01', level: 3, domainId: 'funcoes_executivas', title: 'Gerencia tempo de execução, utiliza memória de trabalho e aplica estratégias de estudo' },
    ],
}

export const NATIVE_ASSESSMENT_PROTOCOLS: readonly ClinicalAssessmentProtocol[] = [
    DENVER_ESDM_PROTOCOL,
    ABA_COMUNICACAO_OPERANTES_PROTOCOL,
    AUTONOMIA_AVDS_PRONTIDAO_PROTOCOL,
    DESENVOLVIMENTO_INFANTIL_0_6_PROTOCOL,
    FONOAUDIOLOGIA_PROTOCOL,
    PSICOLOGIA_PROTOCOL,
    PSICOPEDAGOGIA_PROTOCOL,
] as const

export function getNativeAssessmentProtocol(key: string): ClinicalAssessmentProtocol | undefined {
    return NATIVE_ASSESSMENT_PROTOCOLS.find((p) => p.key === key)
}
