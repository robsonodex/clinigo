import type { ClinicalAssessmentProtocol } from '../types'

/**
 * Inventário de Autonomia Funcional, AVDs e Prontidão Escolar
 * 4 Eixos · 12 Domínios · 96 Marcos Autorais em Português Clínico.
 */
export const AUTONOMIA_AVDS_PRONTIDAO_PROTOCOL: ClinicalAssessmentProtocol = {
    key: 'autonomia-avds-prontidao',
    name: 'Inventário de Autonomia Funcional, AVDs e Prontidão Escolar',
    shortName: 'Autonomia e AVDs',
    specialty: 'autonomia_avds',
    description:
        'Inventário clínico autoral organizado em 4 eixos progressivos e 12 domínios funcionais (96 marcos) cobrindo cooperação, atenção conjunta, rotinas de grupo, alimentação, higiene, vestuário, motricidade fina e grossa, instruções, pré-leitura, quantidades e generalização.',
    isNative: true,
    defaultReassessmentDays: 180,
    levels: [
        { level: 1, label: 'Eixo 1', ageRange: 'Base de Cooperação e Engajamento' },
        { level: 2, label: 'Eixo 2', ageRange: 'Autonomia Assistida em Rotinas' },
        { level: 3, label: 'Eixo 3', ageRange: 'Execução Funcional Estruturada' },
        { level: 4, label: 'Eixo 4', ageRange: 'Prontidão Escolar e Generalização' },
    ],
    domains: [
        { id: 'cooperacao_reforcadores', label: 'Cooperação e Sensibilidade a Reforçadores', shortLabel: 'Cooperação' },
        { id: 'atencao_conjunta', label: 'Atenção Conjunta e Permanência', shortLabel: 'Atenção Conj.' },
        { id: 'rotinas_grupo', label: 'Seguimento de Rotinas de Grupo', shortLabel: 'Rotinas Grupo' },
        { id: 'alimentacao', label: 'Alimentação Independente', shortLabel: 'Alimentação' },
        { id: 'higiene_esfincter', label: 'Higiene Pessoal e Controle Esfincteriano', shortLabel: 'Higiene / AVD' },
        { id: 'vestuario', label: 'Vestuário', shortLabel: 'Vestuário' },
        { id: 'motricidade_fina', label: 'Motricidade Fina e Grafomotricidade', shortLabel: 'Motora Fina' },
        { id: 'motricidade_grossa', label: 'Motricidade Grossa e Coordenação', shortLabel: 'Motora Grossa' },
        { id: 'instrucoes_passos', label: 'Instruções de Múltiplos Passos', shortLabel: 'Instruções' },
        { id: 'pre_leitura_simbolos', label: 'Pré-Requisitos de Leitura e Símbolos', shortLabel: 'Pré-Leitura' },
        { id: 'nocoes_quantitativas', label: 'Noções Quantitativas e Tempo', shortLabel: 'Quantidades' },
        { id: 'generalizacao_ambientes', label: 'Generalização entre Ambientes', shortLabel: 'Generalização' },
    ],
    items: [
        // 1. Cooperação e Sensibilidade a Reforçadores (8 marcos)
        { code: 'AU1-CR01', level: 1, domainId: 'cooperacao_reforcadores', title: 'Aceita entrega de item preferido diretamente da mão do adulto com contato social breve', criterion: 'Aproxima-se sem recusa sistemática durante pareamento' },
        { code: 'AU1-CR02', level: 1, domainId: 'cooperacao_reforcadores', title: 'Retorna item motivador ao terapeuta quando sinalizada a troca por nova tentativa', criterion: 'Devolve item em 4 de 5 ciclos sem escalada comportamental' },
        { code: 'AU2-CR01', level: 2, domainId: 'cooperacao_reforcadores', title: 'Responde a elogio verbal e celebração social como incentivo complementar na tarefa', criterion: 'Mantém engajamento diante de reforço social intermitente' },
        { code: 'AU2-CR02', level: 2, domainId: 'cooperacao_reforcadores', title: 'Utiliza quadro visual de fichas ou "primeiro-depois" para concluir sequência de 3 demandas', criterion: 'Acompanha acúmulo de fichas até a troca pelo reforçador' },
        { code: 'AU3-CR01', level: 3, domainId: 'cooperacao_reforcadores', title: 'Escolhe entre duas opções de recompensa ou ordem de tarefas respeitando o combinado', criterion: 'Executa a opção escolhida sem negociar repetidamente' },
        { code: 'AU3-CR02', level: 3, domainId: 'cooperacao_reforcadores', title: 'Tolera atraso de 3 a 5 minutos entre conclusão da atividade e acesso ao item escolhido', criterion: 'Permanece organizado durante o intervalo de espera' },
        { code: 'AU4-CR01', level: 4, domainId: 'cooperacao_reforcadores', title: 'Engaja-se em atividades escolares rotineiras apenas com feedback natural de conclusão', criterion: 'Conclui tarefa estruturada sem esquema contínuo de fichas' },
        { code: 'AU4-CR02', level: 4, domainId: 'cooperacao_reforcadores', title: 'Aceita feedback construtivo e refaz item incorreto com postura colaborativa', criterion: 'Corrige produção sem abandonar a mesa de trabalho' },

        // 2. Atenção Conjunta e Permanência (8 marcos)
        { code: 'AU1-AC01', level: 1, domainId: 'atencao_conjunta', title: 'Direciona olhar ao rosto do adulto quando o nome é chamado durante a rotina', criterion: 'Estabelece orientação visual em 4 de 5 chamadas' },
        { code: 'AU1-AC02', level: 1, domainId: 'atencao_conjunta', title: 'Acompanha apontar proximal e distal do interlocutor para objeto na sala', criterion: 'Localiza o foco compartilhado sem dica física' },
        { code: 'AU2-AC01', level: 2, domainId: 'atencao_conjunta', title: 'Permanece engajado em atividade de mesa ou tatame por 5 minutos contínuos', criterion: 'Mantém postura funcional com no máximo 1 redirecionamento verbal' },
        { code: 'AU2-AC02', level: 2, domainId: 'atencao_conjunta', title: 'Alterna olhar entre material de trabalho e adulto ao aguardar instrução', criterion: 'Verifica sinal de prontidão antes de iniciar resposta' },
        { code: 'AU3-AC01', level: 3, domainId: 'atencao_conjunta', title: 'Sustenta atenção em tarefa dirigida por 10 minutos mesmo com movimentação na sala', criterion: 'Filtra estímulos distratores mantendo ritmo produtivo' },
        { code: 'AU3-AC02', level: 3, domainId: 'atencao_conjunta', title: 'Inicia atenção compartilhada apontando figura ou evento curioso para comentar', criterion: 'Busca reciprocidade visual do parceiro durante a exploração' },
        { code: 'AU4-AC01', level: 4, domainId: 'atencao_conjunta', title: 'Sustenta foco por 15 minutos em atividade pré-escolar concluindo todas as etapas', criterion: 'Finaliza folha ou atividade proposta do início ao fim' },
        { code: 'AU4-AC02', level: 4, domainId: 'atencao_conjunta', title: 'Retoma tarefa autonomamente após breve interrupção ambiental', criterion: 'Localiza ponto em que parou sem reinício guiado' },

        // 3. Seguimento de Rotinas de Grupo (8 marcos)
        { code: 'AU1-RG01', level: 1, domainId: 'rotinas_grupo', title: 'Senta-se em roda ou mesa coletiva por 3 minutos com apoio visual de lugar marcado', criterion: 'Permanece no assento sem necessidade de contenção' },
        { code: 'AU1-RG02', level: 1, domainId: 'rotinas_grupo', title: 'Guarda brinquedo ou material na caixa ao ouvir sinal sonoro ou comando de encerramento', criterion: 'Participa da organização ao final da atividade' },
        { code: 'AU2-RG01', level: 2, domainId: 'rotinas_grupo', title: 'Aguarda na fila ou em assento pela sua vez de participar de atividade coletiva', criterion: 'Espera ao menos 3 colegas sem empurrar ou sair da fila' },
        { code: 'AU2-RG02', level: 2, domainId: 'rotinas_grupo', title: 'Acompanha agenda visual de sala identificando a próxima estação de atividade', criterion: 'Desloca-se para a próxima estação após conferir o painel visual' },
        { code: 'AU3-RG01', level: 3, domainId: 'rotinas_grupo', title: 'Levanta a mão ou aguarda pausa do adulto para falar em roda de conversa', criterion: 'Respeita turno de fala em 4 de 5 oportunidades' },
        { code: 'AU3-RG02', level: 3, domainId: 'rotinas_grupo', title: 'Responde a comandos coletivos dirigidos à turma sem chamada individual pelo nome', criterion: 'Acompanha transições coletivas (lanche, parque, retorno à sala)' },
        { code: 'AU4-RG01', level: 4, domainId: 'rotinas_grupo', title: 'Participa de atividade em pequeno grupo por 15 minutos colaborando com colegas', criterion: 'Compartilha materiais e respeita combinados do grupo' },
        { code: 'AU4-RG02', level: 4, domainId: 'rotinas_grupo', title: 'Organiza mochila, lancheira e materiais pessoais ao chegar e sair do ambiente', criterion: 'Executa rotina de chegada e saída com supervisão mínima' },

        // 4. Alimentação Independente (8 marcos)
        { code: 'AU1-AL01', level: 1, domainId: 'alimentacao', title: 'Permanece sentado à mesa durante o momento do lanche segurando alimentos com a mão', criterion: 'Mantém postura sentada por ao menos 5 minutos na refeição' },
        { code: 'AU1-AL02', level: 1, domainId: 'alimentacao', title: 'Bebe líquido em copo aberto ou com canudo com controle de vedamento labial', criterion: 'Ingere líquidos com derramamento mínimo' },
        { code: 'AU2-AL01', level: 2, domainId: 'alimentacao', title: 'Utiliza colher para levar alimentos pastosos e sólidos à boca com autonomia', criterion: 'Executa movimento colher-boca de forma funcional em 80% da refeição' },
        { code: 'AU2-AL02', level: 2, domainId: 'alimentacao', title: 'Aceita contato e aproximação de novo alimento no prato sem recusa intensa', criterion: 'Tolera alimento novo no prato ou aceita cheirar/tocar conforme plano' },
        { code: 'AU3-AL01', level: 3, domainId: 'alimentacao', title: 'Utiliza garfo com segurança e limpa boca e mãos com guardanapo quando necessário', criterion: 'Emprega utensílios adequados durante a refeição completa' },
        { code: 'AU3-AL02', level: 3, domainId: 'alimentacao', title: 'Abre embalagens simples da lancheira e fecha potes com tampa de pressão', criterion: 'Demonstra coordenação bimanual na rotina do lanche escolar' },
        { code: 'AU4-AL01', level: 4, domainId: 'alimentacao', title: 'Serve água de jarra leve ou bebedouro e organiza utensílios após comer', criterion: 'Realiza etapas de início e término da refeição com independência' },
        { code: 'AU4-AL02', level: 4, domainId: 'alimentacao', title: 'Alimenta-se em refeitório ou ambiente social mantendo ritmo e higiene adequados', criterion: 'Conclui lanche dentro do tempo escolar sem supervisão individual contínua' },

        // 5. Higiene Pessoal e Controle Esfincteriano (8 marcos)
        { code: 'AU1-HG01', level: 1, domainId: 'higiene_esfincter', title: 'Tolera rotina de higienização das mãos e do rosto sem resistência aversiva intensa', criterion: 'Coopera ao molhar e secar as mãos com apoio mínimo' },
        { code: 'AU1-HG02', level: 1, domainId: 'higiene_esfincter', title: 'Senta-se no vaso sanitário com adaptador seguindo rotina programada de horários', criterion: 'Permanece sentado por 1 a 2 minutos de modo tranquilo' },
        { code: 'AU2-HG01', level: 2, domainId: 'higiene_esfincter', title: 'Executa sequência de lavar as mãos (molhar, ensaboar, enxaguar e secar) com pistas visuais', criterion: 'Completa todas as 4 etapas sem ajuda física' },
        { code: 'AU2-HG02', level: 2, domainId: 'higiene_esfincter', title: 'Sinaliza desconforto ou necessidade de ir ao banheiro (vocal, gesto ou figura)', criterion: 'Inicia pedido de ida ao banheiro de forma consistente' },
        { code: 'AU3-HG01', level: 3, domainId: 'higiene_esfincter', title: 'Realiza uso diurno funcional do banheiro mantendo continência em rotina estruturada', criterion: 'Abaixa roupa, utiliza o vaso e aciona descarga com supervisão verbal' },
        { code: 'AU3-HG02', level: 3, domainId: 'higiene_esfincter', title: 'Escova os dentes acompanhando sequência de áreas bucais e enxágua a boca', criterion: 'Participa ativamente da escovação com finalização supervisionada' },
        { code: 'AU4-HG01', level: 4, domainId: 'higiene_esfincter', title: 'Completa toda a rotina de banheiro (uso, higiene, descarga e lavar mãos) independentemente', criterion: 'Realiza a sequência em casa, clínica e escola sem lembrete passo a passo' },
        { code: 'AU4-HG02', level: 4, domainId: 'higiene_esfincter', title: 'Utiliza lenço para assoar o nariz e realiza autocuidado facial básico quando orientado', criterion: 'Demonstra percepção de higiene pessoal no dia a dia' },

        // 6. Vestuário (8 marcos)
        { code: 'AU1-VS01', level: 1, domainId: 'vestuario', title: 'Colabora corporalmente estendendo braços e pernas durante a troca de roupas', criterion: 'Mantém cooperação postural ativa durante o vestir' },
        { code: 'AU1-VS02', level: 1, domainId: 'vestuario', title: 'Retira peças simples como meias, boné ou calçado com velcro sob comando', criterion: 'Executa retirada independente de ao menos 2 itens' },
        { code: 'AU2-VS01', level: 2, domainId: 'vestuario', title: 'Abaixa e puxa bermuda ou calça de elástico durante trocas e ida ao banheiro', criterion: 'Executa movimento bimanual com mínimo apoio' },
        { code: 'AU2-VS02', level: 2, domainId: 'vestuario', title: 'Veste camiseta de gola larga localizando abertura de cabeça e mangas com dica verbal', criterion: 'Completa vestimenta superior sem inversão persistente' },
        { code: 'AU3-VS01', level: 3, domainId: 'vestuario', title: 'Calça meias e tênis com fechamento em velcro distinguindo pé direito e esquerdo', criterion: 'Ajusta calçado de forma segura para caminhar' },
        { code: 'AU3-VS02', level: 3, domainId: 'vestuario', title: 'Abre e fecha zíperes, velcros e botões grandes em casacos ou mochilas', criterion: 'Realiza fechamento funcional com coordenação bilateral' },
        { code: 'AU4-VS01', level: 4, domainId: 'vestuario', title: 'Veste e retira conjunto completo de roupas diárias respeitando frente e verso', criterion: 'Conclui troca de roupa completa com autonomia' },
        { code: 'AU4-VS02', level: 4, domainId: 'vestuario', title: 'Seleciona vestimenta compatível com clima ou atividade e guarda roupas usadas', criterion: 'Demonstra autonomia organizacional em rotinas de vestuário' },

        // 7. Motricidade Fina e Grafomotricidade (8 marcos)
        { code: 'AU1-MF01', level: 1, domainId: 'motricidade_fina', title: 'Executa preensão em pinça para transferir objetos pequenos para recipientes', criterion: 'Transfere 10 itens pequenos com controle digital' },
        { code: 'AU1-MF02', level: 1, domainId: 'motricidade_fina', title: 'Empilha blocos, abre potes de rosca simples e encaixa pinos em prancha', criterion: 'Coordena ambas as mãos com estabilidade de punho' },
        { code: 'AU2-MF01', level: 2, domainId: 'motricidade_fina', title: 'Segura giz ou lápis adaptando preensão para traçar linhas verticais, horizontais e círculos', criterion: 'Mantém folha estabilizada com mão auxiliar' },
        { code: 'AU2-MF02', level: 2, domainId: 'motricidade_fina', title: 'Enfia contas grandes em cordão e modela massa de modelar com movimentos dirigidos', criterion: 'Demonstra força e dissociação de dedos adequada' },
        { code: 'AU3-MF01', level: 3, domainId: 'motricidade_fina', title: 'Utiliza tesoura infantil para recortar tiras e acompanhar linhas retas ou curvas leves', criterion: 'Mantém polegar posicionado superiormente durante recorte' },
        { code: 'AU3-MF02', level: 3, domainId: 'motricidade_fina', title: 'Copia formas geométricas básicas (cruz, quadrado, triângulo) com preensão trípode funcional', criterion: 'Produz traços fechados e proporcionais' },
        { code: 'AU4-MF01', level: 4, domainId: 'motricidade_fina', title: 'Traça letras em caixa alta e escreve o próprio nome respeitando espaço da linha', criterion: 'Mantém pressão controlada e legibilidade consistente' },
        { code: 'AU4-MF02', level: 4, domainId: 'motricidade_fina', title: 'Colore figuras respeitando contornos e recorta formas complexas com precisão', criterion: 'Demonstra destreza compatível com demandas de 1º ano escolar' },

        // 8. Motricidade Grossa e Coordenação (8 marcos)
        { code: 'AU1-MG01', level: 1, domainId: 'motricidade_grossa', title: 'Desloca-se com estabilidade em diferentes pisos e contorna obstáculos no tatame', criterion: 'Caminha e muda direção sem quedas frequentes' },
        { code: 'AU1-MG02', level: 1, domainId: 'motricidade_grossa', title: 'Rola, lança e chuta bola grande em direção ao parceiro mantendo equilíbrio', criterion: 'Participa de 5 trocas consecutivas com bola' },
        { code: 'AU2-MG01', level: 2, domainId: 'motricidade_grossa', title: 'Salta com os dois pés juntos para frente e sobre marcação baixa no chão', criterion: 'Decola e aterrissa com controle postural' },
        { code: 'AU2-MG02', level: 2, domainId: 'motricidade_grossa', title: 'Sobe e desce degraus ou rampas com apoio unilateral mínimo', criterion: 'Coordena passada com segurança visual' },
        { code: 'AU3-MG01', level: 3, domainId: 'motricidade_grossa', title: 'Completa circuito motor de 4 estações (pular, rastejar, equilibrar, arremessar)', criterion: 'Executa sequência motora mantendo planejamento corporal' },
        { code: 'AU3-MG02', level: 3, domainId: 'motricidade_grossa', title: 'Mantém equilíbrio unipodal por 3 segundos e caminha sobre linha reta no solo', criterion: 'Demonstra controle de tronco e ajustes posturais eficazes' },
        { code: 'AU4-MG01', level: 4, domainId: 'motricidade_grossa', title: 'Agarra bola média lançada a curta distância e acerta alvo simples com arremesso', criterion: 'Coordena integração visomotora em 4 de 5 tentativas' },
        { code: 'AU4-MG02', level: 4, domainId: 'motricidade_grossa', title: 'Participa de brincadeiras motoras coletivas (pega-pega, amarelinha, estátua) respeitando regras', criterion: 'Regula velocidade, parada e espaço corporal em grupo' },

        // 9. Instruções de Múltiplos Passos (8 marcos)
        { code: 'AU1-IP01', level: 1, domainId: 'instrucoes_passos', title: 'Executa instrução simples de um passo em rotina conhecida ("coloca na caixa")', criterion: 'Acerta 4 de 5 comandos sem dica física' },
        { code: 'AU1-IP02', level: 1, domainId: 'instrucoes_passos', title: 'Responde a comandos de parada ("espera", "para") preservando segurança física', criterion: 'Interrompe ação prontamente em ambientes abertos ou sala' },
        { code: 'AU2-IP01', level: 2, domainId: 'instrucoes_passos', title: 'Cumpre duas ações relacionadas em sequência ("pega o copo e coloca na mesa")', criterion: 'Conclui ambas as ações sem repetição do comando' },
        { code: 'AU2-IP02', level: 2, domainId: 'instrucoes_passos', title: 'Busca item específico em outro ponto da sala e retorna ao adulto', criterion: 'Mantém o objetivo ativo durante deslocamento curto' },
        { code: 'AU3-IP01', level: 3, domainId: 'instrucoes_passos', title: 'Executa instruções de dois passos não relacionados entre si com precisão', criterion: 'Retém ordem sequencial sem apoio visual' },
        { code: 'AU3-IP02', level: 3, domainId: 'instrucoes_passos', title: 'Segue checklist ilustrado de 4 etapas para concluir rotina de trabalho independente', criterion: 'Marca cada etapa concluída até finalizar o bloco' },
        { code: 'AU4-IP01', level: 4, domainId: 'instrucoes_passos', title: 'Cumpre sequências de três instruções verbais preservando ordem temporal ("antes/depois")', criterion: 'Executa corretamente em 4 de 5 cenários escolares' },
        { code: 'AU4-IP02', level: 4, domainId: 'instrucoes_passos', title: 'Solicita repetição ou esclarecimento quando não compreende uma etapa da instrução', criterion: 'Emprega autoadvocacia funcional em vez de adivinhar ou parar' },

        // 10. Pré-Requisitos de Leitura e Símbolos (8 marcos)
        { code: 'AU1-PL01', level: 1, domainId: 'pre_leitura_simbolos', title: 'Manuseia livro infantil virando páginas e observando figuras com interesse', criterion: 'Sustenta atenção compartilhada em leitura ilustrada por 3 minutos' },
        { code: 'AU1-PL02', level: 1, domainId: 'pre_leitura_simbolos', title: 'Reconhece símbolos funcionais do cotidiano (própria foto, placas simples, pictogramas)', criterion: 'Associa ao menos 8 símbolos visuais ao ambiente ou rotina' },
        { code: 'AU2-PL01', level: 2, domainId: 'pre_leitura_simbolos', title: 'Identifica vogais e reconhece visualmente o próprio nome escrito entre 3 cartões', criterion: 'Seleciona corretamente o próprio nome em 4 de 5 tentativas' },
        { code: 'AU2-PL02', level: 2, domainId: 'pre_leitura_simbolos', title: 'Identifica rimas simples e segmenta palavras familiares em sílabas batendo palmas', criterion: 'Demonstra consciência fonológica inicial em 8 de 10 palavras' },
        { code: 'AU3-PL01', level: 3, domainId: 'pre_leitura_simbolos', title: 'Reconhece e nomeia a maioria das letras do alfabeto relacionando som inicial', criterion: 'Identifica 18 ou mais letras e sons correspondentes' },
        { code: 'AU3-PL02', level: 3, domainId: 'pre_leitura_simbolos', title: 'Ordena sequência ilustrada de 3 a 4 cenas (início, meio e fim) narrando o enredo', criterion: 'Mantém coerência temporal e causal na narrativa visual' },
        { code: 'AU4-PL01', level: 4, domainId: 'pre_leitura_simbolos', title: 'Decodifica sílabas simples e lê palavras familiares associando-as à imagem correta', criterion: 'Lê e compreende ao menos 15 palavras simples' },
        { code: 'AU4-PL02', level: 4, domainId: 'pre_leitura_simbolos', title: 'Compreende frases curtas lidas ou ouvidas respondendo quem, o quê e onde', criterion: 'Demonstra compreensão literal consistente em atividade escolar' },

        // 11. Noções Quantitativas e Tempo (8 marcos)
        { code: 'AU1-NQ01', level: 1, domainId: 'nocoes_quantitativas', title: 'Discrimina noções contrastantes de quantidade básica (mais/menos, cheio/vazio)', criterion: 'Seleciona conjunto correspondente em 4 de 5 oportunidades' },
        { code: 'AU1-NQ02', level: 1, domainId: 'nocoes_quantitativas', title: 'Realiza correspondência um a um colocando 1 objeto em cada espaço de bandeja', criterion: 'Completa correspondência até 5 elementos sem pular casas' },
        { code: 'AU2-NQ01', level: 2, domainId: 'nocoes_quantitativas', title: 'Conta objetos com correspondência termo a termo até 5 entregando quantidade solicitada', criterion: 'Entrega exatamente 1 a 5 itens sob pedido verbal' },
        { code: 'AU2-NQ02', level: 2, domainId: 'nocoes_quantitativas', title: 'Compreende marcadores concretos de tempo (ampulheta, timer visual, agora/depois)', criterion: 'Encerra ou aguarda atividade guiando-se pelo marcador temporal' },
        { code: 'AU3-NQ01', level: 3, domainId: 'nocoes_quantitativas', title: 'Reconhece numerais de 1 a 10 e associa cada numeral à quantidade equivalente', criterion: 'Emparelha numeral e quantidade corretamente até 10' },
        { code: 'AU3-NQ02', level: 3, domainId: 'nocoes_quantitativas', title: 'Ordena objetos por tamanho crescente ou decrescente e diferencia ontem, hoje e amanhã', criterion: 'Seria 4 a 5 elementos e situa eventos rotineiros no tempo' },
        { code: 'AU4-NQ01', level: 4, domainId: 'nocoes_quantitativas', title: 'Resolve pequenas somas e subtrações concretas (até 10) com apoio manipulável', criterion: 'Acerta 4 de 5 problemas cotidianos com objetos concretos' },
        { code: 'AU4-NQ02', level: 4, domainId: 'nocoes_quantitativas', title: 'Identifica dias da semana, rotina diária (manhã/tarde/noite) e noção de valor de troca', criterion: 'Aplica conceitos temporais e numéricos em atividades funcionais' },

        // 12. Generalização entre Ambientes (8 marcos)
        { code: 'AU1-GA01', level: 1, domainId: 'generalizacao_ambientes', title: 'Responde a comandos já dominados quando aplicados por um segundo terapeuta', criterion: 'Mantém 80% de acerto com mudança de aplicador' },
        { code: 'AU1-GA02', level: 1, domainId: 'generalizacao_ambientes', title: 'Utiliza habilidade aprendida com materiais variados (cores, tamanhos ou formatos diferentes)', criterion: 'Não depende de um único objeto específico da mesa de treino' },
        { code: 'AU2-GA01', level: 2, domainId: 'generalizacao_ambientes', title: 'Executa rotina funcional adquirida em duas salas diferentes da clínica', criterion: 'Mantém autonomia ao mudar o espaço físico da sessão' },
        { code: 'AU2-GA02', level: 2, domainId: 'generalizacao_ambientes', title: 'Reproduz habilidade comunicativa ou de AVD em casa conforme relato dos responsáveis', criterion: 'Família confirma uso funcional em contexto doméstico' },
        { code: 'AU3-GA01', level: 3, domainId: 'generalizacao_ambientes', title: 'Transfere comportamentos de espera e pedido funcional para ambientes comunitários', criterion: 'Aplica habilidades na recepção, corredor ou passeios cotidianos' },
        { code: 'AU3-GA02', level: 3, domainId: 'generalizacao_ambientes', title: 'Mantém habilidades dominadas após 30 dias em sondas de manutenção sem retreinamento', criterion: 'Conserva desempenho igual ou superior a 80% em sonda' },
        { code: 'AU4-GA01', level: 4, domainId: 'generalizacao_ambientes', title: 'Aplica estratégias de autonomia e rotina escolar de forma consistente na escola', criterion: 'Escola confirma transferência funcional do PEI' },
        { code: 'AU4-GA02', level: 4, domainId: 'generalizacao_ambientes', title: 'Adapta repertório aprendido a situações novas sem instrução passo a passo prévia', criterion: 'Demonstra generalização de resposta em contextos inéditos' },
    ],
}
