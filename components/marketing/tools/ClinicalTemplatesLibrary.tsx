'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, Copy } from 'lucide-react'

interface ClinicalTemplate {
    id: string
    category: string
    council: string
    title: string
    summary: string
    body: string
}

const TEMPLATES: ClinicalTemplate[] = [
    {
        id: 'soap-psicologia-crp',
        category: 'Psicologia',
        council: 'Resolução CFP 01/2009 e LGPD',
        title: 'Modelo de Evolução SOAP para Psicologia Clínica (CRP)',
        summary:
            'Estrutura objetiva, técnica e sucinta em conformidade com o registro documental exigido pelo Conselho Federal de Psicologia.',
        body: `REGISTRO DE EVOLUÇÃO CLÍNICA — PSICOLOGIA (MODELO SOAP)

Paciente: [Nome Completo / Código]
Data da Sessão: [DD/MM/AAAA] | Modalidade: [Presencial / Teleconsulta]
Profissional Responsável: [Nome Completo] — CRP [XX/XXXXX]

S — SUBJETIVO (Relato do paciente ou responsável):
- Queixa ou demanda trazida para o encontro de hoje: [registrar relato objetivo sem juízo de valor].
- Eventos relevantes ocorridos desde a última sessão (rotina, sono, escola/trabalho, relações): [descrever].

O — OBJETIVO (Observação clínica direta):
- Apresentação, postura, humor observado, discurso, nível de engajamento e participação nas propostas: [descrever].
- Instrumentos ou recursos terapêuticos utilizados: [descrever].

A — AVALIAÇÃO (Análise técnica do psicólogo):
- Evolução observada em relação aos objetivos do plano terapêutico: [descrever].
- Hipóteses de acompanhamento e pontos de atenção: [descrever].

P — PLANO (Encaminhamentos e próximos passos):
- Conduta para o próximo encontro e orientações acordadas com o paciente/família: [descrever].
- Periodicidade mantida: [Semanal / Quinzenal].

Assinatura eletrônica / Carimbo profissional: _______________________`,
    },
    {
        id: 'registro-aba-esdm',
        category: 'ABA e ESDM',
        council: 'Protocolo Comportamental / Neurodesenvolvimento',
        title: 'Folha de Registro de Sessão ABA / ESDM (Fases, Duração e Ficha ABC)',
        summary:
            'Modelo estruturado no fluxo Avaliação -> PEI -> Plano de Sessão com fases clínicas (LB/INT/MAN/GEN), cronômetro de duração, tentativas, níveis de dica e ficha ABC com hipótese funcional.',
        body: `REGISTRO DE SESSÃO — INTERVENÇÃO ABA / MODELO DENVER (ESDM)
Fluxo Clínico: Avaliação Estruturada (7 Protocolos) -> PEI Revisado -> Plano de Sessão

Paciente: [Nome da Criança] | Data: [DD/MM/AAAA] | Duração: [XX min]
Aplicador(a): [Nome] | Supervisor(a) Clínico(a): [Nome / Registro]

1. ESTADO INICIAL E REGULAGEM:
- Engajamento inicial, motivadores/reforçadores identificados na sessão: [descrever].

2. COLETA POR PROGRAMA / META ATIVA (TENTATIVAS, FASE E CRONÔMETRO):
- Programa 01 ([ex.: Mando Funcional / Contato Visual / Imitação Motora]):
  • Fase Clínica Atual: [Linha de Base (LB) / Intervenção (INT) / Manutenção (MAN) / Generalização (GEN)]
  • Tentativas aplicadas: [10] | Independentes (+): [8] | Com dica (D): [2] | Erro (-): [0]
  • Nível predominante de ajuda: [Independente / Gestual / Verbal / Física Parcial]
  • Duração alvo (cronômetro monotônico): Meta [02:00] | Melhor tomada: [02:15] | Média: [01:58]
  • Percentual independente: [80%] | Critério (>=80% x 3 sessões): [Em aquisição / Promover fase]

- Programa 02 ([nome do programa]):
  • Fase Clínica Atual: [LB / INT / MAN / GEN]
  • Tentativas aplicadas: [10] | Independentes (+): [ ] | Com dica (D): [ ] | Erro (-): [ ]
  • Nível predominante de ajuda: [ ] | Melhor duração: [mm:ss]
  • Percentual independente: [ %] | Status: [Em aquisição / Revisar estratégia]

3. FICHA RÁPIDA DE REGISTRO COMPORTAMENTAL ABC:
- A — Antecedente: [Apresentação de demanda / Transição de atividade / Negativa ou retirada / Estímulo sensorial / Baixa atenção / Espera / Outro]
- B — Comportamento: [Fuga ou esquiva / Desregulação / Heteroagressividade / Autolesão / Recusa ativa / Outro] | Intensidade: [Leve / Moderada / Alta] | Duração: [mm:ss]
- C — Consequência / Manejo: [Redirecionamento funcional / FCT / DRA-DRO / Pausa sensorial / Extinção planejada / Adaptação da demanda]
- Hipótese Funcional: [Fuga ou Esquiva / Acesso a Item / Atenção Social / Automático ou Sensorial]
- Observação breve (até 280 caracteres): [registrar contexto objetivo].

4. GENERALIZAÇÃO PARA A FAMÍLIA:
- Sugestão prática de 5 minutos para casa nesta semana: [orientação clara e acolhedora].`,
    },
    {
        id: 'relatorio-renovacao-tiss',
        category: 'TISS e Convênios',
        council: 'Auditoria Operadoras / Padrão ANS',
        title: 'Relatório Técnico de Renovação de Sessões para Convênio (TISS)',
        summary:
            'Texto técnico objetivo para solicitar renovação de guias de terapias seriadas com menor risco de glosa ou negativa administrativa.',
        body: `RELATÓRIO DE EVOLUÇÃO E SOLICITAÇÃO DE CONTINUIDADE TERAPÊUTICA

À Auditoria Técnica da Operadora: [Nome do Convênio]
Beneficiário: [Nome Completo] | Carteirinha: [Número] | Data de Nascimento: [DD/MM/AAAA]
Especialidade: [Psicologia / Fonoaudiologia / TO / Fisioterapia / ABA]
CID de referência (conforme pedido médico): [Código CID]
Período avaliado: [DD/MM/AAAA] a [DD/MM/AAAA] | Sessões realizadas: [XX]

1. SÍNTESE DO QUADRO INICIAL E AVALIAÇÃO:
- Instrumentos ou parâmetros utilizados na linha de base: [ex.: avaliação clínica inicial, escala padronizada].
- Demandas prioritárias trabalhadas no ciclo atual: [listar objetivamente].

2. EVOLUÇÃO OBSERVADA COM DADOS OBJETIVOS:
- Conquistas alcançadas no período: [listar marcos observáveis e percentuais de evolução].
- Metas ainda em fase de consolidação e generalização: [descrever justificativa clínica].

3. JUSTIFICATIVA DE CONTINUIDADE:
- Considerando a evolução positiva documentada e a necessidade de consolidação das habilidades em desenvolvimento, indica-se a continuidade do plano terapêutico na frequência de [X] sessões por semana, pelo período de [X] meses (total de [XX] sessões), conforme prescrição médica anexa.

4. COMPROVAÇÃO:
- Todas as sessões executadas encontram-se evoluídas em prontuário eletrônico com registro de presença confirmado.

[Cidade/UF], [DD/MM/AAAA]
[Nome do Profissional] — [CRP / CRFa / CREFITO]`,
    },
    {
        id: 'termo-lgpd-terapias',
        category: 'LGPD e Jurídico',
        council: 'Lei 13.709/2018 (Art. 11 e Art. 14) e Lei 14.063/2020',
        title: 'Termo de Consentimento LGPD para Dados Sensíveis de Saúde e Menores',
        summary:
            'Base informativa para clínicas multidisciplinares documentarem consentimento de tratamento de dados de saúde, teleconsulta e uso de imagem biométrica.',
        body: `TERMO DE CIÊNCIA E CONSENTIMENTO PARA TRATAMENTO DE DADOS DE SAÚDE (LGPD)

Clínica Controladora: [Razão Social da Clínica] — CNPJ: [XX.XXX.XXX/0001-XX]
Paciente: [Nome Completo] | CPF: [XXX.XXX.XXX-XX]
Responsável Legal (quando menor de 18 anos — Art. 14 da LGPD): [Nome Completo] — CPF: [XXX.XXX.XXX-XX]

1. FINALIDADE DO TRATAMENTO (Art. 11, II, alínea "f" da LGPD):
Os dados pessoais e dados sensíveis de saúde coletados destinam-se exclusivamente à prestação de assistência terapêutica, registro obrigatório em prontuário eletrônico multiprofissional, comunicação assistencial e faturamento junto à operadora de saúde, quando aplicável.

2. SIGILO E SEGURANÇA DA INFORMAÇÃO:
O acesso às evoluções clínicas é restrito aos profissionais de saúde vinculados ao acompanhamento, respeitando o sigilo de cada conselho de classe (CRP, CRFa, CREFITO) e controles técnicos de segurança da informação.

3. COMPROVAÇÃO DE PRESENÇA E TELECONSULTA (Opcional conforme modalidade):
[ ] Autorizo o registro biométrico facial exclusivamente para confirmação de presença nas sessões presenciais e comprovação exigida por convênios médicos.
[ ] Autorizo o envio de lembretes de agendamento e boletins de acompanhamento para o contato informado no cadastro.

4. DIREITOS DO TITULAR:
O titular ou responsável legal poderá solicitar acesso, correção ou esclarecimentos sobre seus dados pessoais a qualquer tempo junto à administração da clínica, respeitado o prazo legal mínimo de guarda de prontuários.

Assinatura do Paciente ou Responsável Legal: _______________________
Data: [DD/MM/AAAA] | Validação eletrônica (IP / Timestamp / Hash SHA-256)`,
    },
]

const CATEGORIES = ['Todos', 'Psicologia', 'ABA e ESDM', 'TISS e Convênios', 'LGPD e Jurídico'] as const

export function ClinicalTemplatesLibrary() {
    const [selectedCategory, setSelectedCategory] = useState<string>('Todos')
    const [copiedId, setCopiedId] = useState<string | null>(null)

    const visibleTemplates =
        selectedCategory === 'Todos'
            ? TEMPLATES
            : TEMPLATES.filter((t) => t.category === selectedCategory)

    const handleCopy = async (template: ClinicalTemplate) => {
        try {
            await navigator.clipboard.writeText(template.body)
            setCopiedId(template.id)
            setTimeout(() => setCopiedId((prev) => (prev === template.id ? null : prev)), 2500)
        } catch {
            setCopiedId(null)
        }
    }

    return (
        <div className="space-y-6">
            {/* Filtros */}
            <div className="flex flex-wrap items-center gap-2">
                {CATEGORIES.map((cat) => {
                    const active = selectedCategory === cat
                    return (
                        <button
                            key={cat}
                            type="button"
                            onClick={() => setSelectedCategory(cat)}
                            className={`min-h-[40px] px-4 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                                active
                                    ? 'bg-[#155E4B] text-white'
                                    : 'bg-white border border-[#E6E8E5] text-[#4B5B56] hover:text-[#0F1F1B] hover:border-[#155E4B]/50'
                            }`}
                        >
                            {cat}
                        </button>
                    )
                })}
            </div>

            {/* Cards de Modelos */}
            <div className="space-y-6">
                {visibleTemplates.map((tpl) => {
                    const isCopied = copiedId === tpl.id
                    return (
                        <article
                            key={tpl.id}
                            className="bg-white border border-[#E6E8E5] rounded-xl overflow-hidden"
                        >
                            <div className="p-5 sm:p-6 border-b border-[#E6E8E5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div>
                                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                                        <span className="font-tech-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#114D3E] bg-[#E6F2EE] px-2.5 py-1 rounded">
                                            {tpl.category}
                                        </span>
                                        <span className="text-xs text-[#4B5B56]">{tpl.council}</span>
                                    </div>
                                    <h2 className="text-lg sm:text-xl font-semibold text-[#0F1F1B]">
                                        {tpl.title}
                                    </h2>
                                    <p className="text-sm text-[#4B5B56] mt-1 leading-relaxed">{tpl.summary}</p>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => handleCopy(tpl)}
                                    className="min-h-[44px] px-4 rounded-md bg-[#155E4B] hover:bg-[#0F493A] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer"
                                >
                                    {isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                                    {isCopied ? 'Modelo copiado' : 'Copiar modelo'}
                                </button>
                            </div>

                            <pre className="p-5 sm:p-6 bg-[#FAFAF8] text-xs sm:text-sm text-[#0F1F1B] font-mono whitespace-pre-wrap leading-relaxed overflow-x-auto">
                                {tpl.body}
                            </pre>

                            <div className="px-5 sm:px-6 py-4 bg-white border-t border-[#E6E8E5] flex flex-wrap items-center justify-between gap-3 text-xs text-[#4B5B56]">
                                <span>
                                    Dica: no CliniGo o ciclo Avaliação (7 protocolos) → Gerador de PEI IA → Modo Tatame Offline (fases LB/INT/MAN/GEN, cronômetro e ficha ABC) → Assinatura Digital opera integrado sob sigilo RBAC/RLS.
                                </span>
                                <Link
                                    href="/trial"
                                    className="text-[#155E4B] hover:text-[#0F493A] font-semibold inline-flex items-center gap-1"
                                >
                                    Usar pronto no CliniGo
                                    <ArrowRight className="w-3.5 h-3.5" />
                                </Link>
                            </div>
                        </article>
                    )
                })}
            </div>
        </div>
    )
}
