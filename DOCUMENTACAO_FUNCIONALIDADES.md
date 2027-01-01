# Documentação de Funcionalidades — CliniGo

> **Finalidade deste documento:** Catálogo funcional completo, atualizado e objetivo de **todas** as funcionalidades reais em produção no **CliniGo**, organizado módulo por módulo e item por item.  
> **Uso estratégico:** Documento de referência oficial para análise comparativa de mercado (benchmarking), evolução de roadmap e avaliação assistida por outras IAs.  
> **Regra de manutenção:** Atualizado obrigatoriamente ao final de **toda** nova implantação, melhoria ou correção funcional (Protocolo Global de Execução CliniGo v6.0 — Seção 17).  
> **Última atualização:** 01/01/2027

---

## 1. Posicionamento, Escopo e Regras Comerciais (Contexto para Benchmarking)

- **Categoria do produto:** Plataforma SaaS Healthtech all-in-one (Web + PWA Mobile), especializada em **clínicas de terapias multidisciplinares** (Psicologia, Intervenção Precoce / ABA, Fonoaudiologia, Terapia Ocupacional, Psicomotricidade e Fisioterapia) e clínicas médicas/ambulatoriais no Brasil.
- **Modelo operacional:** Multi-clínica (multi-tenant com isolamento rigoroso por `clinic_id` e RLS), **100% White-Label** (identidade da própria clínica em portais, relatórios, PDFs e mensagens).
- **Planos comerciais ativos:**
  - **Básico:** R$ 149,00/mês (1 licença)
  - **Avançado:** R$ 249,00/mês (até 5 licenças)
  - **Professional:** R$ 449,00/mês (até 30 licenças)
  - **Licença avulsa adicional:** R$ 49,90/mês por usuário excedente
  - **Unidades:** 1 única unidade operacional por assinatura
  - **Implantação:** Taxa única de implantação e configuração inicial
  - **Treinamento:** 100% autônomo pelo Guia de Ajuda Integrado (`/dashboard/help` e atalhos contextuais `?`), sem aulas ou treinamento ao vivo
- **Exclusões explícitas de escopo (o que o CliniGo NÃO faz por decisão de produto):**
  - Não realiza controle de **caixa físico**, movimentação de **dinheiro em espécie** nem emissão de **nota fiscal**.
  - Não utiliza evolução clínica por voz com IA (decisão explícita de produto).

---

## 2. Resumo Executivo do Ecossistema (14 Pilares · 80+ Funcionalidades em Produção)

| Pilar | Foco Principal | Funcionalidades-Chave |
|---|---|---|
| **1. Núcleo Clínico, PEI, ABA, Denver (ESDM) & Psicomotricidade** | Evolução, avaliações e dados clínicos | 7 especialidades (476+ objetivos incl. Psicopedagogia), **Avaliações & Protocolos (Modelo Denver ESDM 4 Níveis + Fono/Psico/Psicopedagogia + CSV)** com gráficos Radar/Barras e alerta de reavaliação, Modo Tatame DTT/NET, curvas ABA, Biblioteca 55 objetivos A–K, Relatório Renovação 1-clique |
| **2. Experiência da Família, Escola & Paciente** | Engajamento e transparência LGPD | CliniGo Família sem app/senha, atividades em casa com confirmação dos pais, retorno estruturado ao prontuário, link Escola/Neuropediatra, Portal do Paciente |
| **3. Agenda, Recorrência, Co-Terapia & Teleconsulta** | Gestão do tempo clínico | Agenda geral e individual, séries recorrentes, co-terapia simultânea, controle de faltas/reposições/pacotes, sala virtual + sala instantânea |
| **4. Recepção, Totem, Biometria Facial & Painel TV** | Experiência presencial e prova de presença | Check-in por biometria facial e QR Code, fluxo 4 ou 2 etapas configurável, alternância Particular/Convênio, Totem, Painel de TV |
| **5. Gestão de Pacientes & Produtividade (Menos Cliques)** | Velocidade no uso diário | Busca Global `Ctrl+K` com ações diretas por paciente, ações rápidas visíveis na lista, diretório A–Z, Ficha 360º, exclusão LGPD |
| **6. Convênios & Faturamento TISS-ANS** | Receita e prevenção de glosas | Operadoras/TUSS, elegibilidade, elaboração `Ctrl+L`, Escudo Anti-Glosa, Score de Saúde do Lote (0–100%), XML ANS, Dry-Run de retorno, Glosas 3 Níveis, Recursos C1–C8, BI de Perdas |
| **7. Financeiro, Repasses e Controladoria** | Margem e transparência de repasse | Lançamentos com baixa e Excel, Pagamentos com registro e CSV, Fechamento Mensal (Excel e PDF), Folha e Histórico Executivo de Repasses (retenções, margem da clínica e Holerite PDF), Meu Repasse Ao Vivo, **DRE Gerencial e Contábil** (9 níveis, % AV/% AH, Diário/Mensal/Anual, Excel 4 abas e PDF timbrado), Reembolsos |
| **8. Inteligência Clínica e Gestão Terapêutica** | Coordenação e retenção | Radar Operacional, Fila de Espera com WhatsApp dinâmico, Supervisão, Conformidade de Evoluções, Aderência, Carga de Trabalho, Retenção, Risco de Evasão, Demográfico, Receita por Modalidade, Sazonalidade e Desfechos |
| **9. Contratos Eletrônicos, Documentos & Termos** | Segurança jurídica sem papel | Modelos com variáveis e autopreenchimento, assinatura eletrônica por link, gestão documental com extração de texto, termos legais |
| **10. Comunicação, WhatsApp Multi-Setor & CRM** | Relacionamento e conversão | WhatsApp por setor via QR Code, Chat interno multi-tenant, FluxoMed CRM Kanban, Notificações, Automações |
| **11. Presença Institucional e Captação Online** | Aquisição e posicionamento | Landing page comercial (`clinigo.app`), agendamento online direto por clínica (`/[clinic_slug]/agendar`), páginas de soluções por especialidade e blog |
| **12. Gestão Operacional, Estoque & Onboarding** | Organização interna | Mural de Recados, Tarefas/Projetos, Estoque com ponto de reposição, Importação em lote, Relatórios, Onboarding guiado |
| **13. Segurança, Governança LGPD & White-Label** | Compliance e configurabilidade | Multi-tenant RLS, RBAC 8 perfis, Auditoria LGPD (CSV), 7 Módulos Clínicos configuráveis, trava CI White-Label, PWA Mobile, Guia Integrado |
| **14. Administração de Plataforma & Parceiros** | Escala SaaS | Master Hub global, gestão de clínicas/planos/cobranças, grupos, API Keys, Health Check, Portal de Parceiros |

---

## 3. Catálogo Detalhado — Todas as Funcionalidades Uma por Uma

---

### Pilar 1 — Núcleo Clínico Multidisciplinar, PEI, ABA & Psicomotricidade

#### 1.0 CliniGo IA com Escudo LGPD Nativo (Estruturador de Evolução, Gerador Assistido de PEI, Boletim Família, Laudos em 3 Tons e Advogado Anti-Glosa TISS)
- **Status:** Em Produção (Arquitetura Híbrida Custo Zero com Escudo LGPD + Fallback Determinístico Local)
- **Perfis:** Profissionais de Saúde (`DOCTOR`) e Administração (`CLINIC_ADMIN`) para fluxos clínicos (bloqueio HTTP `403` para `RECEPTIONIST`, `FINANCIAL` e `READONLY` no Gerador de PEI); Administração e Financeiro (`FINANCIAL`) exclusivamente para o Advogado Anti-Glosa TISS
- **O que faz:**
  - **Escudo LGPD Automático:** anonimiza obrigatoriamente nome completo, primeiro nome, CPF, telefone, e-mail, endereço e carteirinha no servidor antes de qualquer processamento de IA e reidrata apenas tokens seguros localmente, com cache SHA-256, cota diária por clínica, cascata multi-provedor gratuita (`Groq` → `OpenRouter` → `Cloudflare Workers AI`) e fallback determinístico local (zero erros 500).
  - **Estruturador Instantâneo de Evolução + Check Anti-Glosa:** transforma tópicos rápidos da sessão em evolução estruturada (`Terapia / ABA`, `Padrão SOAP`, `Psicologia CRP` ou `Eixos CIF`) com verificação automática dos 4 critérios anti-glosa, integrado diretamente ao Prontuário Eletrônico e aos Planos de Sessão.
  - **Gerador Assistido de PEI (`POST /api/patients/[id]/assessments/[assessmentId]/generate-pei` e `commit-pei`):** a partir de qualquer avaliação concluída nos **7 protocolos nativos (406 marcos + CSV)**, calcula a idade em meses via `patients.date_of_birth`, prioriza até 12 marcos (`+/-` Em Emergência primeiro, depois `-` Não Adquirido equilibrados por domínio), envia zero PII, valida com Zod (com fallback determinístico local zero-500), abre modal editorial (`PeiAiReviewModal`) para revisão/edição inline pelo supervisor, grava de forma idempotente em `therapeutic_plan_goals` (criando ou aproveitando `therapeutic_plans` ativo) e registra auditoria em `audit_logs` (`severity: 'info'`).
  - **Tradutor Empático CliniGo Família:** gera em 1 clique o boletim acolhedor para pais (ou síntese técnica para escola/médico) e sugestão de atividade prática para casa a partir das sessões recentes dos últimos 21 dias.
  - **Redator Multidisciplinar de Laudos em 3 Tons:** compila frequência real, biometria facial, curvas PEI/ABA e evoluções assinadas em pareceres adaptados para **Convênio / Auditoria**, **Neuropediatra / Médico** ou **Escola / Família**.
  - **Advogado Anti-Glosa TISS (Carta Técnica ANS):** redige em 1 clique a contestação formal de glosa dentro do modal do Dossiê Probatório citando exclusivamente as provas reais presentes na conta, pronta para edição, cópia ou incorporação no PDF.
- **Valor competitivo:** Entrega IA prática e visível exatamente nos maiores gargalos diários de clínicas terapêuticas (avaliação → PEI, evolução, comunicação familiar, laudos e recuperação de glosas) com blindagem LGPD real e validação humana obrigatória.
- **Acesso:** `/dashboard/pacientes/[id]` (aba `Avaliações e Protocolos` → **Gerar Sugestão de PEI**), `/dashboard/prontuarios/[id]`, Planos de Sessão, `CliniGo Família`, `Relatório de Renovação` e `Dossiê PDF` em `/dashboard/tiss/glosas`

#### 1.1 Prontuário Eletrônico Estruturado e Multi-Modelo
- **Status:** Em Produção (Configurável por Clínica)
- **Perfis:** Profissionais de Saúde (`DOCTOR`), Coordenadores, Administradores (`CLINIC_ADMIN`)
- **O que faz:** Permite registrar atendimentos clínicos escolhendo entre o modelo de **Evolução Terapêutica Estruturada (7 Seções)**, Médico/Geral, Psicologia, Terapia Tradicional e formatos **SOAP, CIF e DAP**, com bloqueio automático configurável após prazo (48h), desbloqueio administrativo auditado, impressão e exportação em PDF white-label.
- **Valor competitivo:** Adapta-se tanto a clínicas médicas quanto a clínicas de terapia multidisciplinar sem forçar um formulário único rígido.
- **Acesso:** `/dashboard/prontuarios`, `/dashboard/prontuarios/[id]`, `/dashboard/evolucoes`

#### 1.2 Assinatura Digital de Evoluções e Certificado ICP-Brasil
- **Status:** Em Produção
- **Perfis:** Profissionais de Saúde
- **O que faz:** Permite assinar evoluções clínicas com captura de assinatura digital, registro de conselho profissional, carimbo de data/hora, hash criptográfico de integridade e suporte a assinatura com certificado ICP-Brasil.
- **Valor competitivo:** Garante validade jurídica do registro, alimenta provas contra glosas de convênio e desbloqueia automaticamente o repasse financeiro do profissional.
- **Acesso:** `/dashboard/prontuarios/[id]`, `/dashboard/evolucoes`

#### 1.3 Planos de Sessão Estruturados (6 Especialidades · 456+ Objetivos)
- **Status:** Em Produção (Configurável por Clínica em Módulos Clínicos)
- **Perfis:** Terapeutas, Coordenadores, Administradores
- **O que faz:** Disponibiliza planos de sessão estruturados para **Intervenção Precoce / ABA**, **Psicologia**, **Fonoaudiologia**, **Terapia Ocupacional**, **Fisioterapia** e **Psicomotricidade**, somando mais de **456 objetivos clínicos catalogados** por área/categoria, com acompanhamento longitudinal por paciente.
- **Valor competitivo:** Entrega biblioteca clínica pronta para operação imediata em clínicas multidisciplinares, eliminando planilhas paralelas.
- **Acesso:** `/dashboard/pacientes/[id]/planos-sessao/[especialidade]`

#### 1.4 Modo Tatame Offline-First (`IndexedDB`), Cronômetro Monotônico, Fases (`LB`/`INT`/`MAN`/`GEN`) e Ficha Rápida ABC (15s)
- **Status:** Em Produção
- **Perfis:** Terapeutas / Aplicadores ABA e Corpo Clínico
- **O que faz:** Interface tátil otimizada para tablet e celular (`QuickDttCollector`, `TargetDurationTimer` e `lib/session-plans/offline-tatame-store.ts`) que grava instantaneamente (< 10 ms) em cofre local **IndexedDB** isolado por chave multi-tenant (`clinicId:userId:patientId:especialidade:sessaoId`, com **zero PII** de paciente salvo localmente e limpeza automática de registros sincronizados no `signOut`), sincronização automática idempotente por `client_revision_id` (sem duplicar tentativas nem sobrescrever sessões assinadas — HTTP `409`), **cronômetro monotônico de duração por alvo** imune a bloqueio de tela (`accumulatedMs + (Date.now() - runningSinceMs)`) com meta de duração e múltiplas tomadas, **seletor de fase clínica por objetivo** (`BASELINE`/`LB`, `INTERVENTION`/`INT`, `MAINTENANCE`/`MAN`, `GENERALIZATION`/`GEN`, herdado em **Clonar Última Sessão**) e **Ficha Rápida de Registro Comportamental ABC (15s)** por chips táteis (Antecedente, Comportamento, Intensidade `Leve`/`Moderada`/`Alta`, duração opcional, Consequência/Manejo e Hipótese Funcional).
- **Valor competitivo:** Garante continuidade clínica mesmo sem Wi-Fi na sala de terapia, substitui cronômetros soltos e fichas ABC em papel e alimenta automaticamente gráficos e supervisão.
- **Acesso:** Integrado ao formulário de Planos de Sessão (`/dashboard/pacientes/[id]/planos-sessao/[especialidade]/sessao/[sessaoId]`)

#### 1.5 Curvas de Aprendizagem PEI/ABA, Linhas de Mudança de Fase, Distribuição ABC e Regra Automática de Domínio
- **Status:** Em Produção
- **Perfis:** Terapeutas, Supervisores, Coordenadores
- **O que faz:** Gera gráficos longitudinais (Recharts) de evolução por objetivo com **linhas verticais tracejadas de mudança de fase (`ReferenceLine` — `LB`, `INT`, `MAN`, `GEN`)**, sugestão não bloqueante de promoção de fase (`>= 80% × 3` sessões consecutivas de `INTERVENTION` → `MAINTENANCE` → `GENERALIZATION`), redução de suporte (**Prompt Fading**), melhor/média duração cronometrada, **Distribuição Analítica ABC por Antecedente e Hipótese Funcional**, faixa de **Correlação Casa × Clínica** e exportação em PDF white-label.
- **Valor competitivo:** Automatiza a análise comportamental quantitativa (curvas, fases e análise funcional ABC) que antes exigia horas de planilhas manuais.
- **Acesso:** Painel de Análise dentro dos Planos de Sessão (`SessionPlansAnalyticsPanel`)

#### 1.5-A Mesa de Supervisão Clínica ABA/PEI (Semáforo, Promoção, Calibração e Alertas ABC 30d)
- **Status:** Em Produção
- **Perfis:** Supervisores, Coordenadores, Administradores, Profissionais
- **O que faz:** Consolida todas as sessões estruturadas da clínica em 30/60/90 dias identificando automaticamente **metas prontas para promoção** (`>= 80% × 3`), **semáforo de estagnação/regressão/alta dependência de dica**, **detector de descalibração entre aplicadores** (`>= 25 p.p.`), **aba dedicada `ABC Intensidade Alta`** sinalizando pacientes com episódios comportamentais graves nos últimos 30 dias, comparativo de períodos/Prompt Fading e **rascunho técnico assistido** para revisão e decisão exclusiva do supervisor.
- **Valor competitivo:** Resolve a auditoria clínica de alto volume em clínicas ABA multidisciplinares sem abrir dezenas de prontuários um a um.
- **Acesso:** `/dashboard/terapia/supervisao` (`SupervisionRadarPanel`)

#### 1.5-B Integração Multidisciplinar Automática (Últimos 7 Dias de Outras Especialidades + Resumo ABC)
- **Status:** Em Produção
- **Perfis:** Profissionais de Saúde, Coordenadores
- **O que faz:** Exibe no topo do painel e da folha de sessão um resumo contextual dos registros feitos nos últimos 7 dias por **outras especialidades** para o mesmo paciente — incluindo comportamentos interferentes, contagem/destaque de **episódios ABC de alta intensidade** e condutas recentes — sem exigir troca de aba ou abertura manual de outros prontuários.
- **Valor competitivo:** Transforma o cuidado multidisciplinar em troca clínica viva no momento do atendimento.
- **Acesso:** Integrado em `SessionPlanFormClient` e `SpecialtyDashboardClient`

#### 1.5-C Clonagem da Estrutura da Última Sessão em 1 Clique (com Herança de Fase e Meta de Duração)
- **Status:** Em Produção
- **Perfis:** Profissionais de Saúde
- **O que faz:** Botão **Clonar Última Sessão** importa automaticamente objetivos selecionados, critérios, **fase clínica atual (`LB`/`INT`/`MAN`/`GEN`)**, **meta de duração alvo do cronômetro**, nível de suporte, estratégias e etapas da última sessão do paciente naquela especialidade, mantendo a coleta de desempenho limpa para o atendimento do dia.
- **Valor competitivo:** Economiza de 5 a 8 minutos por sessão mantendo continuidade exata das fases clínicas.
- **Acesso:** Barra superior de qualquer Plano de Sessão (`/dashboard/pacientes/[id]/planos-sessao/[especialidade]/sessao/[sessaoId]`)

#### 1.5-D Catálogo Nativo Expandido de Avaliações Clínicas (7 Protocolos · 406 Marcos Autorais + CSV)
- **Status:** Em Produção
- **Perfis:** Profissionais de Saúde (`DOCTOR`) e Administradores (`CLINIC_ADMIN`) — bloqueado por RBAC/RLS para Recepção, Financeiro e Somente Leitura
- **O que faz:** Reúne **7 protocolos nativos autorais em português** totalizando **406 marcos clínicos** (além de importação livre via CSV): **Modelo Denver ESDM** (4 níveis · 80 marcos), **Matriz Funcional de Comunicação Verbal e Operantes Comportamentais ABA** (3 níveis · 10 domínios · 90 marcos), **Inventário de Autonomia Funcional, AVDs e Prontidão Escolar** (4 eixos · 12 domínios · 96 marcos), **Escala Integrada de Desenvolvimento Infantil 0 a 6 Anos** (6 faixas · 5 áreas · 90 marcos), **Fonoaudiologia**, **Psicologia** e **Psicopedagogia**, com pontuação `+`/`+/-`/`-`/`N/A`, gráficos Radar e Barras comparativos, clonagem de ciclo, PDF white-label, alertas de reavaliação 90/180 dias no `ClinicOperationalRadar` e integração direta ao **Gerador Assistido de PEI (CliniGo IA)**.
- **Valor competitivo:** Cobertura avaliativa completa para clínicas multidisciplinares e de neurodesenvolvimento sem textos protegidos por copyright nem dependência de planilhas externas.
- **Acesso:** Ficha do Paciente (`/dashboard/pacientes/[id]`) → aba `Avaliações e Protocolos`

#### 1.6 Módulo Completo de Psicomotricidade (Capa, Objetivos, Sessões e Gráfico)
- **Status:** Em Produção (Configurável por Clínica)
- **Perfis:** Profissionais de Psicomotricidade / Educação Física Especial
- **O que faz:** Fluxo dedicado composto por **Ficha Capa** do paciente, gestão de **Objetivos do Paciente** (Ativo, Adquirido, Suspenso, Descontinuado), **Plano de Sessão completo** (condição inicial, até 4 objetivos prioritários, estratégias de organização/ensino/motivacionais, desempenho quantitativo, intercorrências e decisão para próxima sessão) e gráfico evolutivo.
- **Valor competitivo:** Fluxo nativo para uma especialidade raramente atendida por softwares médicos generalistas.
- **Acesso:** `/dashboard/pacientes/[id]/psicomotricidade`

#### 1.7 Biblioteca Visual de Objetivos de Psicomotricidade (55 Objetivos A–K + PDF + Auto-Seed)
- **Status:** Em Produção
- **Perfis:** Profissionais, Coordenadores, Administradores
- **O que faz:** Modal e seletor visual pesquisável que exibe **código, categoria (A a K) e descrição completa antes da seleção**, com filtro por letra/categoria, busca por palavra-chave, cópia em 1 clique, **autopreenchimento do critério** ao vincular ao paciente, botão **Imprimir / Salvar PDF** white-label com o nome da clínica e **auto-seed idempotente multi-clínica** (qualquer nova clínica recebe os 55 objetivos automaticamente).
- **Valor competitivo:** Elimina escolha "no escuro" por códigos, acelera o planejamento de metas e funciona out-of-the-box para toda clínica nova.
- **Acesso:** `/dashboard/pacientes/[id]/psicomotricidade` e `/dashboard/pacientes/[id]/psicomotricidade/objetivos`

#### 1.8 Planos Terapêuticos Individuais (PTI) com CID e Metas
- **Status:** Em Produção
- **Perfis:** Terapeutas, Coordenadores
- **O que faz:** Cadastro de planos terapêuticos com diagnóstico, código CID, metas com progresso percentual, folhas de registro comportamental/ABA e impressão em PDF.
- **Valor competitivo:** Centraliza o plano global do paciente junto ao histórico clínico.
- **Acesso:** `/dashboard/planos-terapeuticos`

#### 1.9 Relatório de Renovação de Convênio em 1 Clique (Multi-Especialidade)
- **Status:** Em Produção
- **Perfis:** Terapeutas, Coordenadores, Administradores
- **O que faz:** Consolida automaticamente em PDF white-label os atendimentos realizados, frequência, objetivos trabalhados, métricas de evolução entre especialidades e justificativa estruturada de continuidade para solicitação/renovação de autorização junto a planos de saúde.
- **Valor competitivo:** Reduz de horas para segundos a montagem de laudos evolutivos exigidos semestralmente por operadoras.
- **Acesso:** Ficha do Paciente (`/dashboard/pacientes/[id]`) → botão **Relatório Renovação**

#### 1.10 Prescrições Digitais
- **Status:** Em Produção
- **Perfis:** Médicos / Profissionais prescritores
- **O que faz:** Emissão, consulta e listagem de prescrições digitais organizadas por paciente.
- **Valor competitivo:** Mantém histórico prescritivo integrado ao prontuário.
- **Acesso:** `/dashboard/prescricoes`

#### 1.11 Manual Clínico de Evolução Integrado
- **Status:** Em Produção (Configurável por Clínica)
- **Perfis:** Toda a equipe clínica
- **O que faz:** Leitor embutido com diretrizes técnicas, boas práticas de escrita clínica, checklist de qualidade e estrutura de evolução multiprofissional (100% white-label).
- **Valor competitivo:** Padroniza a qualidade técnica das evoluções da equipe sem depender de PDFs externos soltos.
- **Acesso:** `/dashboard/manual-evolucao`

#### 1.12 Templates Personalizados de Prontuário e Anamnese
- **Status:** Em Produção
- **Perfis:** Administradores, Profissionais
- **O que faz:** Criação e edição de modelos padronizados de anamnese e fichas clínicas específicas de cada clínica.
- **Valor competitivo:** Flexibiliza o prontuário para especialidades e protocolos proprietários da clínica.
- **Acesso:** `/dashboard/configuracoes/templates-prontuario`

#### 1.13 Exportação de Evoluções Clínicas em Excel (`.xlsx`)
- **Status:** Em Produção
- **Perfis:** Administradores (`CLINIC_ADMIN`)
- **O que faz:** Filtra evoluções por paciente e período e exporta relatório estruturado em planilha Excel (`.xlsx`) normalizando tanto fichas estruturadas quanto prontuários tradicionais.
- **Valor competitivo:** Facilita auditorias clínicas, perícias e entregas de histórico a planos ou responsáveis mediante solicitação formal.
- **Acesso:** `/dashboard/prontuarios` → botão **Exportar Excel**

---

### Pilar 2 — Experiência da Família, Escola & Portal do Paciente

#### 2.1 CliniGo Família — Boletim Temporário LGPD sem App e sem Senha
- **Status:** Em Produção
- **Perfis:** Equipe Clínica (emissão e gestão) · Responsáveis Legais (visualização externa)
- **O que faz:** Gera link individual, criptografado, temporário e revogável (`/familia/[token]`, `noindex/nofollow`, minimização de dados LGPD sem expor CPF nem prontuário bruto) com resumo de avanços clínicos da semana e envio rápido pelo WhatsApp (API da clínica ou link `wa.me`), exibindo o nome da clínica no cabeçalho e logotipo clicável do CliniGo no rodapé.
- **Valor competitivo:** Entrega transparência contínua às famílias sem atrito de baixar aplicativo ou lembrar senha.
- **Acesso:** Ficha do Paciente (`/dashboard/pacientes/[id]`) → botão **CliniGo Família** · Link externo `/familia/[token]`

#### 2.2 Atividades Domiciliares, Contexto Semanal, Mural de Conquistas e Termômetro Anti-Churn
- **Status:** Em Produção
- **Perfis:** Terapeutas · Coordenadores · Responsáveis Legais
- **O que faz:** Além das orientações práticas para casa com confirmação dos pais, exibe **Mural de Conquistas** (metas dominadas `>= 80%`), chips rápidos de **contexto semanal** (sono, rotina, medicação, escola) correlacionados às curvas clínicas (`Correlação Casa × Clínica`) e um **Termômetro de Confiança (1 a 5)** que aciona alerta silencioso anti-churn no **Radar Operacional** da coordenação quando a família sinaliza nota `<= 2`.
- **Valor competitivo:** Estende a terapia para dentro de casa, comprova valor semanalmente e permite reter famílias antes de um pedido de desligamento.
- **Acesso:** `FamilyPortalManager` (clínica), `FamilyCorrelationStrip` (PEI), `ClinicOperationalRadar` (dashboard) e `/familia/[token]` (família)

#### 2.3 Compartilhamento Temporário + Micro-Retorno Estruturado da Escola (15s)
- **Status:** Em Produção
- **Perfis:** Equipe Clínica (com autorização dos responsáveis) · Escola / Mediadora / Neuropediatra
- **O que faz:** Modo específico do CliniGo Família para gerar relatório temporário resumido e imprimível para escola ou médico externo (com carimbo LGPD) somado a um formulário objetivo de **3 campos estruturados** (participação, regulação e observação da semana — sem chat aberto) que retorna diretamente ao histórico clínico do paciente.
- **Valor competitivo:** Fecha a integração entre Clínica, Família e Escola sem criar contas externas nem expor prontuário bruto.
- **Acesso:** Ficha do Paciente → **CliniGo Família** (tipo Escola / Equipe Médica) · `/familia/[token]`

#### 2.4 Portal do Paciente (Acesso Próprio)
- **Status:** Em Produção
- **Perfis:** Pacientes / Responsáveis
- **O que faz:** Área dedicada onde o paciente cria conta/acessa seu painel, consulta histórico de atendimentos, realiza triagem e agenda consultas.
- **Valor competitivo:** Autonomia do paciente reduzindo volume de mensagens repetitivas na recepção.
- **Acesso:** `/paciente/*` (`/paciente/entrar`, `/paciente/meu-painel`, `/paciente/agendar`, `/paciente/historico`, `/paciente/triagem`)

#### 2.5 Pré-Cadastro Remoto por Link e QR Code
- **Status:** Em Produção
- **Perfis:** Recepção, Administradores · Pacientes externos
- **O que faz:** Gera link ou QR Code para o paciente preencher dados cadastrais e de convênio antecipadamente pelo celular; a recepção revisa e aprova a entrada na base definitiva.
- **Valor competitivo:** Elimina filas no balcão e reduz erros de digitação de CPF e número de carteirinha.
- **Acesso:** `/dashboard/pre-cadastros` · Externo `/pre-cadastro/[token]`

#### 2.6 Reagendamento Autônomo e Pesquisa de Satisfação por Link
- **Status:** Em Produção
- **Perfis:** Pacientes externos
- **O que faz:** Links diretos e seguros para o paciente solicitar reagendamento (`/reschedule/[token]`) e responder pesquisas de satisfação pós-atendimento (`/survey/[token]`).
- **Valor competitivo:** Diminui no-show e captura percepção de qualidade de forma contínua.
- **Acesso:** `/reschedule/[token]`, `/survey/[token]`

---

### Pilar 3 — Agenda, Recorrência, Co-Terapia & Teleconsulta

#### 3.1 Agenda Geral Multiprofissional (Cabeçalho Editorial, 3 Modos de Visualização e Troca Instantânea Dia/Semana)
- **Status:** Em Produção
- **Perfis:** Administradores, Recepção, Coordenadores, Profissionais autorizados
- **O que faz:** Grade visual interativa em barra editorial limpa de linha única com alternância instantânea **Dia / Semana** (cache semanal + `placeholderData`, sem recarregar nem ocultar pacientes), **3 modos de visualização salvos por usuário** (**Cards Completos** com informações visíveis sem passar o mouse e largura total no modo Dia, **Paralelo Compacto** lado a lado e **Timeline por Terapeuta** por horas no Dia ou por 7 dias na Semana com contador de sessões e arrastar-e-soltar), seletor rápido de profissionais em 1 clique com status ao vivo, popover flutuante de **Filtros** (busca de paciente, confirmação, horários livres, ocultar/limpar cancelados e chips ativos), botão principal dividido **`+ Novo`** (Novo agendamento, Encaixe rápido, Nova série recorrente e Bloquear horário) e menu **`⋯` (Ferramentas da agenda)** (Gerenciar séries recorrentes com pré-carregamento e abertura rápida, Sugerir horário livre, Registrar ausência e QR Code da Sala).
- **Valor competitivo:** Máximo protagonismo da grade de atendimentos sem ruído visual no topo, adaptada à rotina intensa de clínicas multidisciplinares com dezenas de terapias simultâneas.
- **Acesso:** `/dashboard/agenda`, `/dashboard/agenda/balcao`

#### 3.2 Minha Agenda (Visão Isolada do Profissional)
- **Status:** Em Produção
- **Perfis:** Profissionais de Saúde (`DOCTOR`)
- **O que faz:** Exibe exclusivamente os agendamentos, pacientes do dia e sessões em co-terapia do profissional autenticado, preservando privacidade e foco operacional.
- **Valor competitivo:** Elimina ruído visual para o terapeuta e reforça governança LGPD.
- **Acesso:** `/dashboard/minha-agenda`

#### 3.3 Séries Recorrentes Terapêuticas e Co-Terapia Simultânea
- **Status:** Em Produção
- **Perfis:** Recepção, Coordenadores, Administradores
- **O que faz:** Criação e gestão em lote de sessões semanais recorrentes (comuns em ABA, Fono, TO e Psicologia) e vinculação de **co-terapeutas** na mesma sessão multidisciplinar.
- **Valor competitivo:** Essencial para clínicas de terapia onde o mesmo paciente tem 4 a 20 sessões por semana; softwares médicos comuns exigem agendar um a um.
- **Acesso:** `/dashboard/agenda` (Modal de Agendamento)

#### 3.4 Configuração de Grade Semanal e Múltiplos Turnos
- **Status:** Em Produção
- **Perfis:** Administradores, Recepção autorizada
- **O que faz:** Define dias de atendimento, múltiplos turnos por dia, duração padrão da sessão e intervalos por profissional.
- **Valor competitivo:** Evita conflitos de agenda e alimenta automaticamente a disponibilidade do agendamento online.
- **Acesso:** `/dashboard/horarios`

#### 3.5 Controle de Faltas, Reposições e Pacotes de Sessões
- **Status:** Em Produção
- **Perfis:** Recepção, Coordenadores, Administradores, Financeiro
- **O que faz:** Configura regras de tolerância de faltas, monitora créditos de reposição pendentes, pacotes contratados e sinais de alerta por excesso de ausências.
- **Valor competitivo:** Resolve uma das maiores fontes de atrito financeiro e operacional em clínicas de terapia recorrente.
- **Acesso:** `/dashboard/controle-faltas`

#### 3.6 Teleconsulta Nativa (Salas Agendadas + Sala Instantânea)
- **Status:** Em Produção (Configurável por Clínica)
- **Perfis:** Profissionais, Recepção, Pacientes externos
- **O que faz:** Sala de videochamada integrada para atendimentos agendados (links separados e tokenizados para paciente e profissional), termo de consentimento LGPD pré-chamada e geração de **Sala Instantânea** para atendimentos rápidos.
- **Valor competitivo:** Dispensa links externos de Meet/Zoom sem rastreabilidade e mantém o atendimento online dentro do fluxo clínico.
- **Acesso:** `/dashboard/teleconsulta`, `/dashboard/configuracoes/teleconsulta`, `/video/[roomId]`

---

### Pilar 4 — Recepção, Totem, Biometria Facial & Painel de TV

#### 4.1 Painel de Recepção com Fluxo Configurável (4 Etapas ou 2 Etapas Rápidas)
- **Status:** Em Produção (Configurável por Clínica)
- **Perfis:** Recepção, Administradores
- **O que faz:** Controla chegada, check-in, fila de espera, entrada em atendimento, conclusão e encaixes rápidos (**Walk-in**), permitindo escolher entre o fluxo completo de 4 etapas ou o fluxo ágil de 2 etapas (`Check-in → Concluído`) e alternar Particular/Convênio no próprio balcão.
- **Valor competitivo:** Adapta-se ao ritmo real de clínicas terapêuticas de alto giro.
- **Acesso:** `/dashboard/recepcao`, `/dashboard/recepcao/painel`

#### 4.2 Check-in por Biometria Facial (`face-api`) na Recepção e no Totem
- **Status:** Em Produção
- **Perfis:** Recepção, Pacientes (via Totem)
- **O que faz:** Cadastro facial do paciente na ficha (aba Biometria Facial) e reconhecimento facial no check-in da recepção ou do totem de autoatendimento, registrando presença auditável.
- **Valor competitivo:** Agiliza a chegada e gera **evidência robusta de comparecimento** contra glosas de convênios que contestam execução de sessões.
- **Acesso:** `/dashboard/recepcao/face-checkin`, `/totem/[clinicId]/face-checkin`, Ficha do Paciente (aba Biometria Facial)

#### 4.3 Totem de Autoatendimento e Check-in por QR Code
- **Status:** Em Produção
- **Perfis:** Pacientes presenciais
- **O que faz:** Interface dedicada para tablet/totem na recepção com check-in via QR Code, reconhecimento facial e tela de confirmação de chegada.
- **Valor competitivo:** Reduz fila no balcão em horários de troca de turno (cheia de famílias chegando ao mesmo tempo).
- **Acesso:** `/totem/[clinicId]`, `/totem/[clinicId]/qr-code`, `/checkin/[appointmentId]`

#### 4.4 Painel de TV de Chamada e Pareamento de Dispositivos + PIN Temporário
- **Status:** Em Produção
- **Perfis:** Administradores, Recepção
- **O que faz:** Tela dedicada para TV de sala de espera anunciando chamadas de pacientes por sala/consultório, gerenciamento de dispositivos pareados por código e PIN temporário de desbloqueio rápido na recepção.
- **Valor competitivo:** Experiência visual profissional de clínica estruturada sem exigir hardware proprietário caro.
- **Acesso:** `/painel-tv/[clinicId]`, `/dashboard/configuracoes/dispositivos`, `/terminal`

#### 4.5 Pré-cadastros Digitais via Link Seguro e QR Code da Recepção
- **Status:** Em Produção
- **Perfis:** Recepção, Administradores
- **O que faz:** Emite links individuais (validade 72h, envio direto por WhatsApp integrado ou WhatsApp Web, cópia rápida ou QR Code instantâneo) e **Link Fixo com QR Code imprimível** protegido por confirmação contra invalidação acidental; recebe fichas com consentimento LGPD e foto de carteirinha, permitindo edição inline, solicitação de correção via WhatsApp, detecção de CPF duplicado, aprovação em 1 clique e abertura direta da ficha do paciente.
- **Valor competitivo:** Elimina pranchetas de papel na recepção e agiliza o cadastro completo antes mesmo da chegada da família.
- **Acesso:** `/dashboard/pre-cadastros` · Público `/pre-cadastro/[token]`

---

### Pilar 5 — Gestão de Pacientes & Produtividade Diária (Redução de Cliques)

#### 5.1 Diretório de Pacientes e Lista de Profissionais/Terapeutas com Ações Rápidas Visíveis
- **Status:** Em Produção
- **Perfis:** Administradores, Recepção, Coordenadores, Profissionais (com isolamento)
- **O que faz:** Em **Pacientes** (`/dashboard/pacientes`), listagem em modos **Tabela** e **Cartões** com índice alfabético A–Z, linha inteira clicável e botões de ação direta sempre visíveis (**Abrir Ficha**, **Prontuário**, **Contratos** e **WhatsApp**). Em **Profissionais/Terapeutas** (`/dashboard/medicos`), mesmo padrão sem menu oculto `...`, com linha clicável e botões rotulados visíveis (**Abrir Ficha**, **Contratos**, **Valores**, **Horários**, **Editar**, **Indisponibilizar/Ativar** e **Excluir** com confirmação formal).
- **Valor competitivo:** Elimina ações escondidas em menus de três pontos e acelera tarefas repetitivas da recepção, gestão e coordenação.
- **Acesso:** `/dashboard/pacientes`, `/dashboard/medicos`

#### 5.2 Busca Global Universal e Paleta de Comandos (`Ctrl+K`) com RBAC Estrito
- **Status:** Em Produção
- **Perfis:** Todos os perfis autenticados (100% filtrado pela fonte única de RBAC, permissões customizadas da clínica e módulos ativos)
- **O que faz:** Atalho global `Ctrl+K` / `Cmd+K` (e botão no cabeçalho superior, inclusive no mobile) acessível de qualquer página do sistema. Exibe exclusivamente os módulos permitidos para o perfil logado (ex.: `Minha Agenda`, `Meu Dia Clínico` e `Meu Financeiro` para profissionais; `Recepção`, `Agenda` e `Contratos` para recepção; `TISS` e `Financeiro` para financeiro), busca pacientes somente para perfis autorizados e apresenta botões de ação direta respeitando estritamente cada perfil (`Abrir Ficha`, `Prontuário` apenas para corpo clínico/admin, `Contratos` apenas para recepção/admin quando módulo ativo, e `WhatsApp`), com dupla validação antes de navegar.
- **Valor competitivo:** Corta de 5–6 cliques para 2 segundos qualquer navegação ou abertura de paciente durante o expediente sem nunca expor telas ou dados de outro perfil.
- **Acesso:** Cabeçalho global de todo `/dashboard/*` (`GlobalCommandPalette`)

#### 5.3 Ficha 360º do Paciente com Segregação por Perfil
- **Status:** Em Produção (Redesenhada em 13/12/2026)
- **Perfis:** Equipe autorizada conforme RBAC
- **O que faz:** Centraliza com arquitetura visual editorial e até 5 abas de domínio filtradas pelo perfil logado: **Visão Geral** (Dados Cadastrais e Biometria Facial), **Agenda**, **Prontuário** (Evoluções, Avaliações e Protocolos, e Planos de Sessão ativos da clínica), **Documentos** (Arquivos/Laudos e Contratos/Termos apenas para Administração e Recepção) e **Reembolso** (com Relatório de Renovação), além de acesso direto ao CliniGo Família e confirmações via `AlertDialog`.
- **Valor competitivo:** Visão completa do paciente sem sobrecarga visual, com sigilo clínico e governança automática por perfil.
- **Acesso:** `/dashboard/pacientes/[id]`

#### 5.4 Meu Dia Clínico — Tela Única do Expediente do Terapeuta
- **Status:** Em Produção
- **Perfis:** Profissionais de Saúde (`DOCTOR`), Coordenadores, Administradores (`CLINIC_ADMIN`)
- **O que faz:** Fila cronológica dos atendimentos de hoje com filtros (Todas, Pendentes, Assinadas), indicadores de assinatura e biometria facial, e **3 botões diretos em cada card** (`Evoluir / Assinar`, `Planos / Tatame` e `Ficha / Família`), acessível pelo menu lateral (**Agendamento → Meu Dia Clínico**), no dashboard inicial do profissional e via `Ctrl+K`, protegido por Hard Gate no servidor contra acessos de outros perfis.
- **Valor competitivo:** Elimina navegação por múltiplos menus durante o expediente, inclusive em tablet e celular.
- **Acesso:** Menu lateral `Agendamento → Meu Dia Clínico` (`/dashboard/meu-dia`) e `/dashboard` (visão do profissional)

---

### Pilar 6 — Domínio de Convênios & Faturamento TISS-ANS

#### 6.1 Cadastro de Operadoras, Planos, Tabelas de Preços e TUSS
- **Status:** Em Produção
- **Perfis:** Administradores, Financeiro, Faturamento
- **O que faz:** Gestão de operadoras (registro ANS), planos vinculados, tabelas de preços/procedimentos TUSS, regime de repasse (produção vs recebimento) e política de absorção/repasse de glosas.
- **Valor competitivo:** Base estruturada que automatiza precificação de guias e cálculo de repasses.
- **Acesso:** `/dashboard/convenios`

#### 6.2 Verificação de Elegibilidade e Autorizações TISS
- **Status:** Em Produção
- **Perfis:** Recepção, Faturamento, Administradores
- **O que faz:** Validação de dados do beneficiário/carteirinha e controle de guias/senhas de autorização com alertas de vencimento.
- **Valor competitivo:** Previne atendimentos descobertos antes da realização da sessão.
- **Acesso:** `/dashboard/tiss/autorizacao` e `EligibilityCheckModal`

#### 6.3 Elaboração de Contas Médicas (`Ctrl+L`) e Escudo Anti-Glosa
- **Status:** Em Produção
- **Perfis:** Faturamento, Financeiro, Administradores
- **O que faz:** Tela de auditoria pré-faturamento com validação automática (Escudo Anti-Glosa), conferência/estorno de itens nos 4 grupos de conta e liberação rápida individual ou em lote via atalho `Ctrl+L`.
- **Valor competitivo:** Reduz erros manuais antes da montagem do lote XML.
- **Acesso:** `/dashboard/tiss`

#### 6.4 Score de Saúde do Lote TISS (0–100%) com Memória Anti-Glosa por Operadora
- **Status:** Em Produção
- **Perfis:** Faturamento, Financeiro, Administradores
- **O que faz:** Antes do fechamento da remessa XML, audita automaticamente carteirinhas, validades, códigos TUSS, valores e senhas exibindo nota de **0 a 100%** e injeta automaticamente **alertas aprendidos da Memória Anti-Glosa** com base nos motivos ANS recorrentes daquela mesma operadora no histórico da clínica.
- **Valor competitivo:** O sistema aprende com o histórico real de glosas de cada convênio e previne a repetição dos mesmos erros antes do envio XML.
- **Acesso:** `/dashboard/tiss/batches/[id]` (`BatchHealthScoreCard`)

#### 6.5 Montagem de Remessas XML TISS-ANS Oficial (`ISO-8859-1` + Epílogo MD5), Protocolo e Anexos
- **Status:** Em Produção
- **Perfis:** Faturamento, Financeiro, Administradores
- **O que faz:** Agrupa contas liberadas em lotes por operadora usando aritmética exata em centavos inteiros, gera arquivos XML de remessa (`SP/SADT` e `CONSULTA`) e de Recurso de Glosa no encoding oficial `ISO-8859-1` com `registroANS`, tabela TUSS 22 de 8 dígitos (catálogo pré-carregado com 55+ códigos de terapias), 140+ motivos oficiais ANS Tabela 38, cálculo criptográfico oficial do **Epílogo MD5** (Componente de Comunicação ANS), proteção Anti-XXE em importações e verificação real de assinatura X.509 A1.
- **Valor competitivo:** Conformidade estrutural ANS sem tags proprietárias e sem depender de faturador terceiro.
- **Acesso:** `/dashboard/tiss/batches`, `/dashboard/tiss/batches/[id]`, `/dashboard/tiss/glosas`

#### 6.5-A Radar de Receita e Blindagem Pré-Envio para Terapias Seriadas (TEA/ABA)
- **Status:** Em Produção
- **Perfis:** Faturamento, Financeiro, Administradores
- **O que faz:** Painel em tempo real no topo de `/dashboard/tiss` composto por três radares integrados: (1) **Sessões Sem Guia (`PRE-05`)**, localizando sessões concluídas de convênio nos últimos 90 dias ainda não faturadas e ordenadas pelo prazo contratual RN 503/2022; (2) **Blindagem Terapias e Subpagamento (`MOD-02` / `FIN-08`)**, barrando sobreposições de horário (`ANS 1720`), carteirinhas vencidas (`ANS 1017`), erros de conselho executante (`ANS 1218`) e subpagamentos silenciosos abaixo da tabela contratada; e (3) **Acato Sem Crédito Bancário (`KPI-06`)**, monitorando recursos deferidos pela operadora que ainda aguardam depósito efetivo em conta (com confirmação de crédito e registro contábil opcional de retenção tributária na fonte `ISS/IRRF/CSRF`, sem emissão fiscal, em subledger imutável `tiss_financial_events`). Inclui ajuda lateral com pulso visual (`Ajuda TISS` / `Ajuda Recursos`), guia em `/dashboard/help` e lições na CliniGo Academy.
- **Valor competitivo:** Evita perda de receita por sessões esquecidas, previne glosas específicas de clínicas de terapias seriadas e impede que acatos deferidos fiquem sem recebimento bancário real.
- **Acesso:** `/dashboard/tiss` (`TissRevenueRadarCard`), `/dashboard/tiss/glosas` (`Confirmar Crédito`) e `/api/tiss/revenue-leakage`

#### 6.6 Importação de Retorno XML em 2 Etapas (Simulação Dry-Run)
- **Status:** Em Produção
- **Perfis:** Faturamento, Financeiro, Administradores
- **O que faz:** Simula a leitura do demonstrativo de retorno da operadora (Dry-Run) mostrando divergências e prevenção de duplicidade antes de gravar no banco de dados.
- **Valor competitivo:** Elimina corrupção financeira por arquivos de retorno importados incorretamente ou em duplicidade.
- **Acesso:** `/dashboard/tiss/glosas`

#### 6.7 Controle de Glosas em 3 Níveis, Recursos (C1–C8) e Dossiê Probatório 1-Clique (Biometria + Evolução)
- **Status:** Em Produção
- **Perfis:** Faturamento, Financeiro, Administradores
- **O que faz:** Auditoria estruturada em **Nível 1 (Lote)**, **Nível 2 (Contas)** e **Nível 3 (Itens)** diferenciando glosa recuperável vs irrecuperável, geração de lote de recurso (etapas C1 a C8), XML oficial ANS e botão **Dossiê PDF em 1 clique** que compila Guia TISS + trilha de check-in + comprovante de **Biometria Facial** + **Evolução Assinada com hash criptográfico** e índice de força probatória (0–100%).
- **Valor competitivo:** Aproveita o diferencial único do CliniGo (biometria + prontuário assinado + TISS no mesmo banco) para recuperar receita glosada com prova auditável.
- **Acesso:** `/dashboard/tiss/glosas` (`GlosaEvidenceDossierButton`)

#### 6.8 BI de Análise de Perdas TISS e Raio-X de Rentabilidade por Operadora
- **Status:** Em Produção
- **Perfis:** Administradores, Financeiro
- **O que faz:** Painel analítico com faturamento total, taxa de glosa, valores recuperados, ranking de motivos ANS, **Raio-X comparativo por Operadora** (taxa real de glosa, prazo real de retorno DSO em dias, margem retida estimada, classificação de risco, top 3 motivos ANS e painel de Memória Anti-Glosa) com exportação CSV.
- **Valor competitivo:** Revela exatamente quais operadoras geram margem saudável e quais exigem ajuste operacional ou renegociação.
- **Acesso:** `/dashboard/tiss/reports/loss-analysis`, `/dashboard/tiss/audit` (`OperatorIntelligenceCard`)

---

### Pilar 7 — Gestão Financeira, Repasses e Controladoria

*(Escopo estrito: sem controle de caixa físico, dinheiro em espécie ou emissão de nota fiscal.)*

#### 7.1 Lançamentos Financeiros, Pagamentos e Links de Pagamento
- **Status:** Em Produção (Aprimorado em 13/12/2026)
- **Perfis:** Administradores, Financeiro
- **O que faz:** Registro e edição de receitas e despesas com busca, baixa rápida (`Dar baixa`), exportação em Excel (`.xlsx`), histórico de pagamentos com registro manual, baixa inline e exportação CSV, além de geração de links de cobrança digital (`/pagar/[token]`).
- **Valor competitivo:** Visão consolidada e auditável da receita de atendimentos particulares e de convênios.
- **Acesso:** `/dashboard/financeiro`, `/dashboard/pagamentos`, `/pagar/[token]`

#### 7.2 Fechamento Mensal Consolidado
- **Status:** Em Produção (Aprimorado em 13/12/2026)
- **Perfis:** Administradores, Financeiro
- **O que faz:** Consolidação mensal de receitas (com reconciliação entre lançamentos, folha e produção), despesas, resultado líquido, sessões realizadas, ticket médio, pendências de recebimento e comparativo com o mês anterior, com exportação em Excel (`.xlsx`) e PDF timbrado.
- **Valor competitivo:** Fecha o ciclo mensal administrativo com consistência de dados e documentação pronta para diretoria e contabilidade.
- **Acesso:** `/dashboard/financeiro/fechamento`

#### 7.3 Folha de Repasse Profissional, Histórico Executivo e Demonstrativos
- **Status:** Em Produção (Aprimorado em 13/12/2026)
- **Perfis:** Administradores, Financeiro
- **O que faz:** Apura a produção mensal por profissional considerando regras individuais, taxas por paciente/terapia e impacto de glosas, fechamento de folha, histórico executivo completo (sessões particulares e convênio, valor bruto, retenções INSS/IRRF/ISS, líquido, margem retida da clínica, acesso direto ao Holerite PDF e exportação em Excel e PDF) e gestão de demonstrativos e comprovantes enviados pela equipe.
- **Valor competitivo:** Automatiza o cálculo mais complexo e propenso a conflito em clínicas multidisciplinares com transparência total para diretoria e profissionais.
- **Acesso:** `/dashboard/financial/payroll`, `/dashboard/financial/payroll/contracts`, `/dashboard/financial/payroll/historico`, `/dashboard/financial/producao`, `/dashboard/financial/notas-demonstrativos`

#### 7.4 Meu Financeiro + Meu Repasse Ao Vivo (Liberado vs Aguardando Evolução Assinada)
- **Status:** Em Produção
- **Perfis:** Profissionais de Saúde (`DOCTOR`)
- **O que faz:** Painel individual onde o terapeuta acompanha em tempo real quanto já está **Liberado para repasse** (atendimentos com evolução assinada) vs quanto está **Aguardando Evolução Assinada** (com link direto para regularizar), além de comparativos anuais, histórico real de repasses e download em Excel/PDF.
- **Valor competitivo:** Alinha incentivo financeiro com conformidade clínica — o próprio terapeuta mantém prontuários em dia para liberar seu repasse.
- **Acesso:** `/dashboard/meu-financeiro` (`DoctorLiveRepasseCard`)

#### 7.5 Controladoria: DRE Gerencial e Contábil (Diária, Mensal e Acumulada Anual)
- **Status:** Em Produção (Nova arquitetura entregue em 13/12/2026)
- **Perfis:** Administradores, Financeiro
- **O que faz:** Demonstração de Resultados do Exercício carregada automaticamente com alternância entre Regime de Competência e Regime Financeiro, estrutura contábil padrão em 9 níveis com Análise Vertical (`% AV`) e Análise Horizontal (`% AH` vs mês anterior), detalhamento expansível por categoria, **Acompanhamento Diário** (dia a dia no mês), **Acumulado Anual (YTD 12 meses)**, exportação em **Excel (`.xlsx`) com 4 abas e fórmulas nativas** e **PDF timbrado** pronto para diretoria e contabilidade.
- **Valor competitivo:** Visão de controladoria executiva de nível internacional nativa dentro do sistema da clínica.
- **Acesso:** `/dashboard/financial/dre`

#### 7.6 Regras de Reembolso (Geral por Terapia e Personalizada por Paciente)
- **Status:** Em Produção
- **Perfis:** Administradores, Financeiro, Recepção
- **O que faz:** Configura regras de documentação/valores para atendimento via reembolso de plano de saúde, tanto no nível geral da clínica quanto com exceções específicas por paciente.
- **Valor competitivo:** Atende modelo muito comum em clínicas de terapias de alto padrão que operam com reembolso assistido.
- **Acesso:** `/dashboard/configuracoes/reembolso`, `/dashboard/configuracoes/reembolso-paciente`

---

### Pilar 8 — Inteligência Clínica & Gestão Terapêutica

#### 8.1 Radar Operacional da Clínica no Dashboard
- **Status:** Em Produção
- **Perfis:** Administradores, Coordenadores, Recepção/Financeiro conforme permissão
- **O que faz:** Painel proativo de alertas operacionais em tempo real na tela inicial consolidando pendências críticas (evoluções sem assinatura, autorizações/guias pendentes, contas ou riscos que exigem ação no dia).
- **Valor competitivo:** Transforma o dashboard de um painel passivo em uma central de ação imediata.
- **Acesso:** `/dashboard` (`ClinicOperationalRadar`)

#### 8.2 Fila de Espera Inteligente com Disparo WhatsApp Dinâmico
- **Status:** Em Produção
- **Perfis:** Comercial, Recepção, Coordenadores, Administradores
- **O que faz:** Organiza interessados aguardando vaga por especialidade/turno com contadores de funil (Na Fila, Contatados, Agendados), importação por planilha modelo, envio direto de WhatsApp com modelos comerciais usando dinamicamente o nome da clínica logada e log completo de contatos.
- **Valor competitivo:** Evita perder demanda reprimida quando surge horário livre na agenda.
- **Acesso:** `/dashboard/terapia/fila-espera`

#### 8.3 Gestão de Encaminhamentos e Supervisão Clínica (com Alertas ABC 30d)
- **Status:** Em Produção
- **Perfis:** Coordenadores, Administradores, Profissionais
- **O que faz:** Controla encaminhamentos internos/externos (taxa de conversão e principais médicos/parceiros referenciadores), registra horas de supervisão clínica e consolida na Mesa de Supervisão alertas de estagnação, metas prontas para promoção de fase (`LB`/`INT`/`MAN`/`GEN`), calibração entre aplicadores (`>= 25 p.p.`) e **episódios ABC de intensidade alta nos últimos 30 dias**.
- **Valor competitivo:** Estrutura a rede de indicação (neuropediatras/escolas) e a governança técnica de supervisão ABA/multidisciplinar.
- **Acesso:** `/dashboard/terapia/encaminhamentos`, `/dashboard/terapia/supervisao`

#### 8.4 Painéis Analíticos de Terapia (10 Visões Especializadas)
- **Status:** Em Produção
- **Perfis:** Administradores, Coordenadores
- **O que faz:** Suite dedicada de indicadores terapêuticos: **Conformidade de Evoluções**, **Aderência ao Tratamento**, **Carga de Trabalho da Equipe**, **Retenção**, **Risco de Evasão**, **Desfechos Clínicos**, **Sazonalidade**, **Perfil Demográfico**, **Receita por Modalidade** e **NPS**.
- **Valor competitivo:** Inteligência de gestão desenhada especificamente para a dinâmica de terapias contínuas (muito além de "consultas avulsas").
- **Acesso:** `/dashboard/terapia/*`

---

### Pilar 9 — Contratos Eletrônicos, Documentos & Termos Legais

#### 9.1 Modelos Contratuais com Variáveis Dinâmicas e Autopreenchimento
- **Status:** Em Produção (Configurável por Clínica)
- **Perfis:** Administradores, Recepção/Comercial autorizado
- **O que faz:** Cadastro de modelos de contrato com variáveis automáticas que puxam dados do paciente, responsável e clínica via `/api/contracts/autofill`, prontos para emissão em segundos.
- **Valor competitivo:** Zera digitação manual e erros de dados em contratos de prestação de serviços terapêuticos.
- **Acesso:** `/dashboard/contratos/modelos`, `/dashboard/contratos/novo`

#### 9.2 Emissão e Assinatura Eletrônica por Link Externo
- **Status:** Em Produção (Configurável por Clínica)
- **Perfis:** Equipe da clínica · Responsáveis/Pacientes externos
- **O que faz:** Emite contratos com link seguro para assinatura remota pelo celular (`/assinar/[token]` e `/sign/[token]`), controle de status (pendente/assinado), trilha de auditoria e visualização/impressão do documento assinado.
- **Valor competitivo:** Fecha matrículas de novos pacientes à distância sem precisar contratar ferramentas externas (Clicksign/DocuSign).
- **Acesso:** `/dashboard/contratos`, `/dashboard/contratos/[id]`, `/assinar/[token]`, `/sign/[token]`

#### 9.3 Gestão de Documentos da Clínica e Termos Legais
- **Status:** Em Produção
- **Perfis:** Administradores, Recepção, Coordenadores conforme permissão
- **O que faz:** Upload, organização, edição de metadados e extração de texto de documentos (laudos, exames, anexos) + gestão de termos de consentimento legal e controle de assinaturas.
- **Valor competitivo:** Repositório centralizado e pesquisável com governança de acesso.
- **Acesso:** `/dashboard/documentos`, `/dashboard/termos`, `/dashboard/configuracoes/modelos-documentos`

---

### Pilar 10 — Comunicação, WhatsApp Multi-Setor, CRM & Automações

#### 10.1 Conexão de WhatsApp por Setor via QR Code
- **Status:** Em Produção
- **Perfis:** Administradores
- **O que faz:** Conecta e monitora múltiplos números de WhatsApp separados por setor da clínica (Recepção, Comercial, Financeiro) via pareamento por QR Code, integrados aos disparos de lembretes, fila de espera e CliniGo Família.
- **Valor competitivo:** Separa operação comercial, clínica e administrativa sem misturar contatos no mesmo aparelho.
- **Acesso:** `/dashboard/whatsapp`, `/dashboard/integracoes/whatsapp`

#### 10.2 Chat Interno Multi-Tenant da Equipe
- **Status:** Em Produção
- **Perfis:** Todos os colaboradores da clínica
- **O que faz:** Comunicação interna em tempo real entre recepção, terapeutas, coordenação e financeiro com notificação discreta em popup, 100% isolada dentro da clínica.
- **Valor competitivo:** Evita troca de dados de pacientes em grupos pessoais de WhatsApp (risco grave de LGPD).
- **Acesso:** `/dashboard/chat`

#### 10.3 FluxoMed CRM — Pipeline Kanban de Captação
- **Status:** Em Produção
- **Perfis:** Comercial, Recepção, Administradores
- **O que faz:** Gestão de leads e interessados em funis Kanban personalizáveis com etapas, cards, notas internas e acompanhamento de conversão.
- **Valor competitivo:** Transforma contatos de avaliação em pacientes ativos sem precisar de CRM externo.
- **Acesso:** `/dashboard/crm`, `/dashboard/crm/pipeline`

#### 10.4 Central de Notificações e Réguas de Automação Operacional
- **Status:** Em Produção
- **Perfis:** Administradores, Equipe conforme RBAC
- **O que faz:** Sino de notificações em tempo real consciente de RBAC, histórico centralizado de envios e painel de automações/réguas operacionais configuráveis.
- **Valor competitivo:** Mantém a equipe sincronizada e reduz tarefas manuais repetitivas.
- **Acesso:** `/dashboard/notificacoes`, `/dashboard/automacao`

---

### Pilar 11 — Presença Institucional e Captação Online

#### 11.1 Agendamento Online Direto por Clínica (Página Pública Descontinuada)
- **Status:** Agendamento direto ativo · **Página Pública institucional (`/[clinic_slug]` e `/dashboard/configuracoes/pagina-publica`) descontinuada e removida em 25/11/2026**
- **Perfis:** Pacientes externos (quando a clínica compartilha link direto de agendamento)
- **O que faz:** O fluxo de agendamento online direto (`/[clinic_slug]/agendar`) permanece protegido por validação estrita de slug na borda e no servidor (`isValidPublicClinicSlug`), enquanto a antiga Página Pública personalizável da clínica na raiz (`/[clinic_slug]`) e seu editor no menu Configurações foram removidos integralmente do sistema por não terem uso operacional e por exporem rota catch-all raiz a sondas de scanners.
- **Valor competitivo:** Menor superfície de ataque, economia superior a 60% em CPU de borda e navegação administrativa mais enxuta.
- **Acesso:** `/[clinic_slug]/agendar` (rota legada `/dashboard/configuracoes/pagina-publica` redireciona automaticamente para `/dashboard/configuracoes`)

#### 11.2 Páginas Institucionais, SEO/GEO Técnico e Indexação Bing/Google (42 URLs · Paridade IndexNow 1:1)
- **Status:** Em Produção
- **Perfis:** Público externo e mecanismos de busca/IA
- **O que faz:** Conjunto completo de **42 URLs públicas indexáveis** (`/`, `/solucoes` + 11 páginas de especialidades, `/comparativo` + 4 comparativos diretos, `/ferramentas` + 3 ferramentas gratuitas, `/planos`, `/trial`, `/blog` + 12 guias Answer-First, `/sobre`, `/site`, `/contato`, `/help`, `/termos`) sincronizado com **Modo Tatame Offline-First (`IndexedDB`)**, cronômetro monotônico, fases (`LB`/`INT`/`MAN`/`GEN`), ficha ABC, **7 protocolos nativos (406 marcos + CSV)** e **Gerador Assistido de PEI via CliniGo IA**; `llms.txt`, `llms-full.txt`, `ai-summary.json`, `robots.txt` otimizado, Schema JSON-LD e paridade 1:1 no script **IndexNow** (`scripts/ping-indexnow.mjs`) + respostas atualizadas no **Bot Clin**.
- **Valor competitivo:** Maximiza descoberta orgânica em buscadores tradicionais e motores generativos (Google, Bing, ChatGPT Search e Copilot) sem desperdício de cota de rastreamento.
- **Acesso:** `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/llms-full.txt`, `/.well-known/ai-summary.json`, `/solucoes`, `/comparativo`, `/ferramentas`, `/blog`, `/planos`, `/trial`

#### 11.3 Landing Page Comercial de Alta Conversão (`clinigo.app`)
- **Status:** Em Produção
- **Perfis:** Visitantes, gestores e clínicas prospectando o sistema
- **O que faz:** Apresenta o posicionamento editorial do CliniGo com Hero interativo preservado (`HeroStageSection` intacto), 4 abas de dores reais com fotografia editorial, vitrine interativa da **CliniGo IA com Escudo LGPD** (**5 fluxos**, incluindo **Gerador Assistido de PEI**, + seletor de 3 tons de laudo), Raio-X por especialidade com Modo Tatame Offline/Cronômetro/Fases/ABC, visão do ecossistema por cargo, faixa de Governança/LGPD, simulador operacional, 3 planos comerciais oficiais e `StickyCtaBar`.
- **Valor competitivo:** Comunica todo o ecossistema clínico e de IA em jornada enxuta, com CTA permanente e provas técnicas reais.
- **Acesso:** `/` (`https://clinigo.app`)

#### 11.4 Cadastro de Teste Grátis Assistido (`/trial`) e Proteção Anti-Abandono de Senha
- **Status:** Em Produção
- **Perfis:** Clínicas interessadas em iniciar avaliação gratuita de 7 dias
- **O que faz:** Oferece medidor em tempo real de força da senha, checklist visual de requisitos (8+ caracteres, maiúscula, número e símbolo), aviso imediato contra sequências comuns, botão **Sugerir senha forte** em 1 clique com cópia rápida, banner persistente de orientação clara em português em caso de senha bloqueada por vazamento (`HTTP 422 WEAK_PASSWORD`, eliminando mensagens técnicas em inglês) e alerta instantâneo via Push (`ntfy.sh`) para o Super Admin acompanhar novos leads e eventuais travamentos em tempo real.
- **Valor competitivo:** Impede perda de leads quentes na etapa mais crítica da conversão por erros técnicos obscuros de autenticação.
- **Acesso:** `/trial`, `/api/auth/register`, `/api/auth/reset-password`, `/api/auth/activate-account`

---

### Pilar 12 — Gestão Operacional, Estoque & Onboarding

#### 12.1 Mural de Recados e Tarefas / Projetos Internos
- **Status:** Em Produção
- **Perfis:** Toda a equipe da clínica
- **O que faz:** Quadro de comunicados internos no dashboard e módulo dedicado para organizar tarefas operacionais, responsáveis e prazos da clínica.
- **Valor competitivo:** Centraliza demandas internas sem depender de Trello ou bilhetes soltos.
- **Acesso:** `/dashboard`, `/dashboard/tarefas`

#### 12.2 Gestão de Estoque e Insumos
- **Status:** Em Produção
- **Perfis:** Administradores, Equipe operacional
- **O que faz:** Cadastro de produtos/materiais terapêuticos e insumos, estoque mínimo, ponto de reposição, alertas e histórico de movimentações.
- **Valor competitivo:** Evita ruptura de materiais essenciais de atendimento.
- **Acesso:** `/dashboard/estoque`

#### 12.3 Importação de Dados em Lote, Relatórios Gerenciais e Onboarding Guiado
- **Status:** Em Produção
- **Perfis:** Administradores
- **O que faz:** Importação em massa via planilhas com acompanhamento por lote, relatórios gerenciais/analytics consolidados (receita, agendamentos, no-show, frequência) e checklist guiado de implantação inicial da clínica.
- **Valor competitivo:** Reduz drasticamente o tempo de migração de clínicas vindas de concorrentes ou planilhas.
- **Acesso:** `/dashboard/importacao`, `/dashboard/relatorios`, `/dashboard/onboarding`

---

### Pilar 13 — Segurança, Governança LGPD, Multi-Clínica & White-Label

#### 13.1 Arquitetura Multi-Tenant com RLS e RBAC em 8 Perfis
- **Status:** Em Produção
- **Perfis:** Todos (governança de sistema)
- **O que faz:** Isolamento estrito de dados por `clinic_id` no banco PostgreSQL/Supabase (RLS) somado a controle de acesso baseado em papéis (`SUPER_ADMIN`, `CLINIC_ADMIN`, `RECEPTIONIST`, `FINANCIAL`, `DOCTOR`, `NURSE`, `STAFF`, `READONLY`), bloqueio automático de rotas clínicas para recepção e isolamento de pacientes para profissionais não-coordenadores.
- **Valor competitivo:** Conformidade real com sigilo profissional e LGPD, evitando vazamento entre clínicas ou entre setores internos.
- **Acesso:** `/dashboard/configuracoes/usuarios`, `/dashboard/seguranca`

#### 13.2 Central de Módulos Clínicos Configuráveis por Clínica (7 Módulos)
- **Status:** Em Produção
- **Perfis:** Administradores da Clínica (`CLINIC_ADMIN`)
- **O que faz:** Permite que cada clínica ative ou desative autonomamente seus módulos clínicos avançados (Planos de Sessão e especialidades habilitadas, Psicomotricidade, Manual de Evolução, Contratos Eletrônicos, Teleconsulta, Evolução Estruturada como padrão, Fluxo de Recepção e Gate de Assinatura) sem intervenção técnica.
- **Valor competitivo:** Escala comercial imediata — novas clínicas saem operando com os recursos que precisam, sem código hardcoded por cliente.
- **Acesso:** `/dashboard/configuracoes?tab=modulos`

#### 13.3 Logs de Auditoria LGPD e Trava Permanente White-Label em CI
- **Status:** Em Produção
- **Perfis:** Administradores
- **O que faz:** Trilha completa de auditoria de ações sensíveis com filtros e exportação CSV + proteção automatizada em CI garantindo zero vazamento de nomes de clínicas clientes em qualquer tela, PDF ou mensagem do produto.
- **Valor competitivo:** Maturidade corporativa e confiança jurídica para clínicas exigentes.
- **Acesso:** `/dashboard/logs-auditoria`

#### 13.4 PWA Responsivo + Modo Mobile Dedicado (`/m/*`)
- **Status:** Em Produção
- **Perfis:** Toda a equipe
- **O que faz:** Aplicação instalável como PWA em iOS e Android com navegação mobile dedicada, alvos de toque confortáveis e interface móvel simplificada para agenda, fila e prontuários (`/m/*`).
- **Valor competitivo:** Permite uso real no celular ou tablet dentro da sala de atendimento.
- **Acesso:** Web PWA global e `/m/agenda`, `/m/fila`, `/m/prontuarios`, `/m/perfil`

#### 13.5 Guia de Ajuda Integrado & CliniGo Academy Contextual por Perfil
- **Status:** Em Produção
- **Perfis:** Todos os perfis (100% filtrado por RBAC, plano, permissões customizadas e módulos ativos da clínica)
- **O que faz:** Central de treinamento nativo (`/dashboard/help` e ícones `?` em cada item do menu lateral) combinando **CliniGo Academy** (Mapa Vivo de 8 estações, 3 trilhas práticas por cargo com 24 lições filtradas por perfil — incluindo `Modo Tatame Offline, Cronômetro, Fases e Ficha ABC`, `7 Protocolos Nativos (406 Marcos) e Gerador de PEI IA` e `Alertas ABC 30d na Supervisão` — e Simulador Glosa Zero) + **Manual Completo Passo a Passo** (guias com busca por intenção, caminhos de clique, dicas e FAQs cobrindo 100% dos recursos do sistema sob RBAC estrito).
- **Valor competitivo:** Substitui treinamento presencial caro e acelera autonomia de novos colaboradores sem expor guias de áreas restritas.
- **Acesso:** `/dashboard/help` e ícones `?` na barra lateral

#### 13.6 Configurações Gerais da Clínica, Terapias, Assinatura e Integrações
- **Status:** Em Produção
- **Perfis:** Administradores
- **O que faz:** Gestão de dados cadastrais, logotipo, salas/consultórios, terminologia dos profissionais, catálogo de terapias/especialidades, gestão da própria assinatura/licenças extras/boletos e integrações externas.
- **Valor competitivo:** Autonomia administrativa completa da clínica.
- **Acesso:** `/dashboard/configuracoes`, `/dashboard/configuracoes/terapias`, `/dashboard/configuracoes/assinatura`, `/dashboard/integracoes`

---

### Pilar 14 — Administração Global de Plataforma & Parceiros

#### 14.1 System Master Hub (Operação SaaS Super Admin)
- **Status:** Em Produção
- **Perfis:** Exclusivo `SUPER_ADMIN` (totalmente isolado e invisível para clínicas)
- **O que faz:** Gestão global de clínicas, aprovações pendentes, planos, cobranças SaaS, upgrades, permissões granulares por clínica, grupos empresariais, impersonação auditada para suporte, relatórios globais, API Keys, SMTP, chatbot e Health Check da plataforma.
- **Valor competitivo:** Infraestrutura pronta para escalar centenas de clínicas com governança operacional centralizada.
- **Acesso:** `/system-master-hub/*`, `/dashboard/super/*`

#### 14.2 Portal de Parceiros e Afiliados
- **Status:** Em Produção
- **Perfis:** Parceiros comerciais / Representantes
- **O que faz:** Cadastro, login, painel de acompanhamento de indicações/clínicas vinculadas e controle de comissões/pagamentos a parceiros.
- **Valor competitivo:** Motor estruturado de aquisição via canal de representantes e parceiros de saúde.
- **Acesso:** `/partners/*`, `/admin/partner-payments`

#### 14.3 HQ Privado de Prospecção B2B (CRM, Gerador de PDFs, Scripts e Cofre)
- **Status:** Em Produção (Exclusivo Super Admin — oculto com HTTP 404 + `noindex`)
- **Perfis:** Exclusivo `SUPER_ADMIN`
- **O que faz:** Central comercial interna com fluxo guiado em 1 tela (escolha da clínica e situação → Passo A copiar e-mail pronto → Passo B baixar exatamente os anexos PDF indicados com preview real A4 na tela → Passo C marcar enviado e agendar follow-up D+3), 3 PDFs renderizados em HTML/CSS/SVG 2x com logo oficial redondo, gráficos SVG, QR Code real e zero `&` (Relatório de Continuidade 2p, Apresentação Executiva 1p e Proposta Comercial 1p com ROI e timeline 7 dias), CRM com exportação Excel, editor de modelos de texto e cofre privado em bucket dedicado com URLs assinadas temporárias.
- **Valor competitivo:** Acelera a operação comercial B2B diária com envio de materiais personalizados em segundos, sem expor dados reais de pacientes e sem depender de ferramentas externas.
- **Acesso:** `/system-master-hub/prospeccao`

#### 14.4 Central Privada de Contratos Comerciais (Fidelidade 12 Meses — Word Editável e PDF A4)
- **Status:** Em Produção (Exclusivo Super Admin — oculto com HTTP 404 + `noindex`)
- **Perfis:** Exclusivo `SUPER_ADMIN`
- **O que faz:** Editor jurídico-comercial privado para gerar, editar livremente cada cláusula, versionar no Supabase, duplicar e exportar contratos B2B SaaS do CliniGo com fidelidade de 12 meses (editável), multa rescisória proporcional, cláusula LGPD e cláusula de nova contratação independente, com carregamento em 1 clique dos dados de qualquer clínica e download em Word editável (`.doc`) e PDF oficial A4 timbrado.
- **Valor competitivo:** Elimina retrabalho na formalização de novos contratos e recontratações, padronizando regras comerciais e segurança jurídica.
- **Acesso:** `/system-master-hub/contratos-comerciais`

#### 14.5 Sentinela 24/7 do Bot Clin e Recuperação de Leads Offline
- **Status:** Em Produção (Exclusivo Super Admin)
- **Perfis:** Exclusivo `SUPER_ADMIN`
- **O que faz:** Monitora a conexão do Bot Clin (`https://bot.clinigo.app` na Hetzner/Coolify) a cada 5 minutos direto pelo servidor (`pg_cron`), realiza keep-alive e auto-cura automática em caso de desconexão, envia alertas urgentes fora do WhatsApp (E-mail SMTP, Push instantâneo no celular via `ntfy.sh`, Telegram e Webhook) com aviso automático de recuperação, e disponibiliza disparo imediato do Bot Clin para leads que enviaram mensagem durante períodos offline.
- **Valor competitivo:** Garante alta disponibilidade do canal comercial WhatsApp sem depender de verificação manual e impede perda de leads quentes.
- **Acesso:** `/system-master-hub/clin-whatsapp`

#### 14.6 Automação Comercial de Disparo B2B em Lote (Hostinger + PDF + Cadência D+0/D+3/D+7)
- **Status:** Em Produção (Exclusivo Super Admin — oculto com HTTP 404 + `noindex`)
- **Perfis:** Exclusivo `SUPER_ADMIN`
- **O que faz:** Permite importar listas TXT, CSV ou texto colado (extraindo nome, clínica, e-mail e telefone com deduplicação e validação DNS MX anti-bounce), vincular ou subir um PDF comercial direto no Cofre e disparar automaticamente via `contato@clinigo.app` (Hostinger) em gotejamento humanizado com assinatura HTML oficial do Diretor, cadência automática D+0/D+3/D+7, link rastreável (`/apresentacao/[token]`) com destaque de Leads Quentes, descadastro LGPD 1 clique e botão WhatsApp contextual por contato.
- **Valor competitivo:** Escala a prospecção ativa para clínicas de terapias com entregabilidade protegida e sinalização imediata de quem demonstrou interesse no material.
- **Acesso:** `/system-master-hub/prospeccao` (aba **Campanhas de E-mail**)

---

## 4. Registro de Evoluções Funcionais (Changelog de Produto)

| Data | Módulo / Pilar | O que foi adicionado ou aprimorado |
|---|---|---|
| **01/01/2027** | Pilar 13 e Pilar 14 (Infraestrutura Hetzner `CX33`, Performance PostgreSQL 17 e Operação Autônoma 24/7) | **Upgrade de Capacidade para 2027 (`CX33`), Tuning do Banco e Manutenção Autônoma 24/7:** escalada a VPS de produção para `4 vCPUs / 8 GB RAM / 80 GB SSD` (zerando Swap e elevando espaço livre para `50 GB`), calibrado o PostgreSQL 17 (`shared_buffers = 1GB`, `effective_cache_size = 4GB`, `random_page_cost = 1.1` para NVMe), implantado housekeeping semanal automático (imagens Docker órfãs preservando 2 rollbacks, cache APT/temporários, limpeza de `cron.job_run_details > 14d` e `active_sessions` inativas `> 30d` + `VACUUM ANALYZE`) e ativado Guardião de Saúde 24/7 a cada 15 min com auto-limpeza de emergência em disco `>= 82%`, alertas no celular via `ntfy.sh` e boletim semanal dominical. |
| **31/12/2026** | Pilar 6 (Convênios e Planos), Pilar 13 (Segurança RBAC, Middleware e Observabilidade de Logs) | **Blindagem de Prefixo `/api/health` no Middleware, Proteção RBAC/401 em Convênios e Planos e Fim de Logs HTTP Duplicados no Dozzle:** corrigida a colisão de prefixo em `middleware.ts` (`matchesRoutePrefix`) que dava bypass indevido em `/api/health-insurances*` e `/api/health-insurance-plans*`, restaurando autenticação, lockdown de clínicas, RBAC de sigilo contra `DOCTOR`/`READONLY` e funcionamento integral dos planos de convênio; padronizado retorno `401` para requisições sem sessão com fallback autenticado nas 4 APIs; desabilitada a consulta desnecessária de convênios para `DOCTOR`/`READONLY` em `/dashboard/pacientes` e no modal de agendamento manual; e corrigido o formatador de logs para não duplicar linhas HTTP quando há registro de erro detalhado. |
| **26/12/2026** | Pilar 11 (SEO Técnico `/comparativo/[slug]`) e Pilar 13 (Observabilidade e Infraestrutura Hetzner) | **Eliminação de Falsos Alertas `NoFallbackError` em `/comparativo/[slug]` e Correção de Redirecionamento HTTP no Traefik:** removida a diretiva `dynamicParams = false` da rota `/comparativo/[slug]` (alinhando ao padrão de `/blog/[slug]` e `/solucoes/[slug]` com HTTP `404` limpo via `notFound()` sem ruído de exceção interna nos logs do Dozzle e mantendo pré-renderização estática do guia ativo), com teste automático de regressão; e isolado o middleware do Dozzle (`dozzle-redirect-to-https`) na VPS Hetzner, eliminando a colisão de `redirect-to-https@docker` no Traefik e restaurando os redirecionamentos HTTP para HTTPS em `logs.clinigo.app` e `db.clinigo.app`. |
| **25/12/2026** | Pilar 14 (Bot Clin WhatsApp e Chat do Site — `/api/chatbot`) | **Horário Comercial BRT, Feriados Nacionais Automáticos, Pós-Expediente Interativo e Tom Institucional Neutro:** adicionado calendário nacional automático no Bot Clin (Segunda a Sexta `08h–18h`, Sábado `09h–12h`, fechado aos domingos, feriados fixos e móveis como Carnaval, Sexta-Feira Santa e Corpus Christi, e meio expediente até `12h` em `24/12` e `31/12`); fora do expediente, o bot informa exatamente o motivo e o próximo horário de retorno, registra o lead com alerta `[FORA DO EXPEDIENTE — ...]` e permanece interativo para teste grátis, planos/ROI e módulos; adicionado fluxo neutro `TRANSFER_TO_ADMIN` para contatos jurídicos/administrativos (sem tratar como clínica e sem entrar no CRM comercial) e bloqueio de follow-ups automáticos em domingos e feriados. |
| **25/12/2026** | Pilar 13 (Governança LGPD, Autenticação e Antifraude de Cadastro) | **Trava Permanente Anti-Recadastro por E-mail, CPF/CNPJ e Telefone (Hash SHA-256):** implantada tabela blindada `account_registration_guard` (RLS restrito ao Super Admin e sem retenção de dados brutos após exclusão) com normalização contra `+alias`, pontos no Gmail e variações de `+55`, bloqueando automaticamente recadastros em `/trial` e `/cadastro` mesmo após suspensão, encerramento ou exclusão física da clínica, com mensagens diferenciadas em pt-BR e opção de liberação manual exclusiva do Super Admin. |
| **25/12/2026** | Pilar 11 (Site Institucional, SEO/GEO e Conformidade Comercial) | **Remoção de Comparativos Nominais de Concorrentes e Unificação do Canal DPO/LGPD:** retiradas do ar as páginas comparativas nominais de concorrentes (mantendo apenas o comparativo genérico em `/comparativo` e `/comparativo/alternativa-software-medico-para-terapias`, sem menções a marcas terceiras em páginas públicas, `sitemap.xml`, `llms.txt`, `llms-full.txt`, IndexNow e `/booking-templates`), unificado o canal de contato DPO/LGPD para o e-mail ativo `contato@clinigo.app` (eliminando `dpo.lgpd@clinigo.app`) e adicionada trava automática em testes contra regressões. |
| **23/12/2026** | Pilar 4 (Terminal de Consultório) e Pilar 13 (Observabilidade de Logs em Produção) | **Classificação Limpa de Sondas Externas em `/api/device/queue` no Painel de Logs:** rebaixado para `INFO` o registro HTTP `401` sem credencial nessa rota de terminal (eliminando falsos avisos amarelos gerados por varreduras externas sem custo ao banco) e adicionado alerta `WARN [DEVICE_QUEUE]` sem exposição de token para recusas reais de dispositivos com token inválido ou revogado. |
| **21/12/2026** | Pilar 3 (Agenda Manual) e Pilar 13 (Governança LGPD e Observabilidade) | **Autorização Direta de Encaixe Fora do Expediente e Sanitização LGPD no Agendamento Manual:** corrigido o fluxo do modal de agendamento manual para exibir alerta persistente com os horários configurados do profissional e botão imediato `Confirmar como encaixe autorizado` quando a agenda retornar horário fora do expediente (`OUTSIDE_SCHEDULE`); adicionados logs estruturados de recusa (`400`/`409`) sem dados pessoais de pacientes para diagnóstico rápido em produção; removidos e-mail e telefone de pacientes dos logs de notificação de agendamento manual; e alinhado o payload do componente auxiliar de reserva com lock (`booking-form-premium`). |
| **16/12/2026** | Pilar 7 (Financeiro) e Pilar 14 (Super Admin — Exclusão e Gestão de Clínicas) | **Eliminação Definitiva de Erros `42703`/`PGRST205` em `system_logs`, Exclusão de Clínicas e 4 APIs Financeiras (`entries`, `entries/[id]`, `pay`, `summary`):** corrigidas as duas rotas de exclusão de clínica (`/api/super-admin/clinics/delete` e `/api/super-admin/clinics/[id]`) para desvincular `system_logs` via `target_clinic_id` (preservando a trilha do Super Admin), removidas 8 tabelas inexistentes do loop de pré-limpeza e padronizados os 8 registros em `audit_logs` com `entity_type`, `entity_id` e `severity` válidos; e saneadas as 4 APIs financeiras restantes (`/api/financial/entries`, `/api/financial/entries/[id]`, `/api/financial/entries/[id]/pay` e `/api/financial/summary`) para operar exclusivamente com colunas reais de `public.financial_entries` (`payment_date`, `paid_at`, `due_date`, `amount`, `reference_type`, `reference_id`), eliminando referências à tabela inexistente `financial_entry_payments`, RPCs ausentes e reforçando RBAC + `resolveClinicId`. |
| **16/12/2026** | Pilar 7 (Financeiro) e Pilar 13 (Assinatura `/dashboard/configuracoes/assinatura`) | **Cancelamento Auditado de Assinatura/Teste Grátis (`POST /api/billing/cancel-subscription`) e Correção Definitiva de Erros `42703` no Financeiro:** adicionadas as colunas aditivas `subscription_status`, `cancelled_at` e `cancellation_reason` em `public.clinics` (eliminando o erro `PGRST204` que impedia qualquer clínica de cancelar); criada a API server-side `POST /api/billing/cancel-subscription` com validação RBAC estrita (`CLINIC_ADMIN` / `SUPER_ADMIN`), `resolveClinicId`, idempotência, auditoria em `audit_logs` (`severity: 'info'`) e mensagens diferenciadas em português para teste grátis vs ciclo pago (mantendo acesso até o encerramento do período, sem cobrança); atualizada a tela `/dashboard/configuracoes/assinatura` com campo opcional de motivo e bloqueio de mensagens técnicas cruas; e corrigidas as 4 APIs financeiras (`/api/financial/dashboard/executive`, `/api/financial/dre`, `/api/financial/revenue-mix` e `/api/financial/production-summary`) para consultar apenas colunas e chaves estrangeiras reais de `financial_entries` e `appointments` (`payment_date`, `paid_at`, `health_insurance_plan_id`, `doctors!appointments_doctor_id_fkey`), eliminando definitivamente os alertas `42703` (`column financial_entries.health_insurance_id does not exist`). |
| **15/12/2026** | Pilar 1 e Pilar 3 (Dashboard `/dashboard` e Meu Dia Clínico `/dashboard/meu-dia`) | **Refinamento do Radar Operacional, Atalho Direto para Meu Dia Clínico no Dashboard e Redesign Editorial Completo do `/dashboard/meu-dia`:** removido o sufixo `(30d)` do indicador `Evoluções para Assinar` no Radar Operacional; adicionado botão direto **`Meu Dia Clínico`** no cabeçalho de boas-vindas de `/dashboard` com controle RBAC estrito (visível apenas para `CLINIC_ADMIN`, `DOCTOR` e `SUPER_ADMIN` em impersonação, oculto para recepção/financeiro); e reestruturada integralmente a tela `/dashboard/meu-dia` no Padrão Editorial CliniGo com cabeçalho limpo + breadcrumb `Painel › Meu Dia Clínico`, navegador de datas (`Dia anterior`, `Hoje`, `Próximo dia`), 4 cards executivos interativos (`Sessões do dia`, `Evoluções assinadas`, `Pendentes de assinatura` e barra de `Fechamento clínico %`), barra de comando com busca por paciente/profissional, filtro dinâmico de profissional com nome completo na visão da clínica, segmentos neutros (`Todas`, `Pendentes`, `Assinadas`), linha do tempo agrupada por turnos (`Manhã`, `Tarde`, `Noite`) com idade automática do paciente, destaque focado na próxima evolução pendente (sem repetição visual excessiva), correção do link `Planos / Tatame` direto para a aba `?tab=plans` e botão `Ficha` com ícone único limpo. |
| **15/12/2026** | Pilar 3 (Agenda `/dashboard/agenda`, `/dashboard/minha-agenda`, Séries Recorrentes e Teleconsulta) | **Redesign Editorial da Agenda (Proposta A), 3 Modos de Visualização Salvos por Usuário, Troca Instantânea Dia/Semana, Filtro de Profissionais em 2 Linhas (Nome Completo Legível) e Otimização da Central de Recorrentes:** cabeçalho unificado em linha única limpa com destaque primário exclusivo no botão dividido **`+ Novo`** (Novo agendamento, Encaixe rápido, Nova série recorrente e Bloquear horário) e menu sem redundância **`⋯` (Ferramentas da agenda)** (Gerenciar séries recorrentes, Sugerir horário livre, Registrar ausência e QR Code da Sala); filtro rápido de profissionais em 1 clique no topo em layout 2 linhas exibindo 100% do nome completo acima da especialidade/status (sem cortar em `Dr...`, no desktop e mobile) e popover flutuante de **Filtros** com chips ativos removíveis; **3 modos persistentes no navegador** (**Cards Completos** com largura total no modo Dia, **Paralelo Compacto** e nova **Timeline por Terapeuta** nos modos Dia e Semana com destaque da hora atual, contador de sessões, menu rápido `⋮` e drag-and-drop); correção do cache semanal com `placeholderData` eliminando o desaparecimento de pacientes na troca `Dia ↔ Semana`; aceleração do `GET /api/appointments/recurring` via fast-path autenticado + prefetch no `⋯`; remoção do `X` sobreposto na Central de Agendamentos Recorrentes (`hideCloseButton` em `app/components/ui/dialog.tsx` e `components/ui/dialog.tsx`) com padronização dos botões `Atualizar` e `+ Nova Série`; compactação vertical do modal de Encaixe/Agendamento eliminando barra de rolagem no desktop; remoção de gradientes e `window.confirm` no Mural de Recados; e atualização do ícone de câmera de `Central de Teleconsultas` para o padrão editorial oficial CliniGo. |
| **15/12/2026** | Pilares 1, 8, 11 e 13 (Modo Tatame Offline + Cronômetro + Fases + ABC, 3 Novos Protocolos + Gerador de PEI IA, 42 URLs Públicas/SEO/GEO, Ajuda e IndexNow) | **Entrega Integral de Inteligência Clínica ABA/Multidisciplinar, Resiliência Offline e Atualização das 42 Páginas Públicas:** lançado cofre offline-first em **IndexedDB** (`lib/session-plans/offline-tatame-store.ts`, chave multi-tenant sem PII, idempotência por `client_revision_id`, bloqueio `409` em sessões assinadas e limpeza no `signOut`), **Cronômetro Monotônico de Duração** por alvo (`TargetDurationTimer`), **Fases Clínicas** (`LB`/`INT`/`MAN`/`GEN`) com herança na clonagem, sugestões de promoção e linhas verticais tracejadas (`ReferenceLine`) nos gráficos/PDF/Relatório de Renovação, e **Ficha Rápida ABC (15s)** com distribuição analítica, alerta 30d na Mesa de Supervisão e resumo no card multidisciplinar 7d; adicionados **3 novos protocolos nativos autorais (276 novos marcos — total de 7 protocolos / 406 marcos)** (`aba-comunicacao-operantes`, `autonomia-avds-prontidao`, `desenvolvimento-infantil-0-6`) + **Gerador Assistido de PEI via CliniGo IA** (Escudo LGPD, `patients.date_of_birth`, fallback zero-500, modal editorial `PeiAiReviewModal`, commit idempotente em `therapeutic_plan_goals` e auditoria `severity: 'info'`); atualizadas todas as **42 URLs públicas**, `llms.txt`, `llms-full.txt`, `ai-summary.json`, `robots.txt`, Bot Clin, Guia Integrado e Academy com paridade 1:1 e disparo **IndexNow**. |
| **15/12/2026** | Portal Público, SEO Técnico e GEO (Aquisição Orgânica e IA Generativa) | **Reestruturação Completa de SEO e GEO (Fases 1 e 2) em Produção:** configurados redirects canônicos `301` no Traefik da Hetzner (`http://` e `www.` → `https://clinigo.app`), liberada leitura de `noindex` no `robots.txt` para páginas privadas, atualizados `llms.txt`, `llms-full.txt`, `ai-summary.json` e metadados/JSON-LD da home e soluções; publicadas 3 novas soluções (`/solucoes/psicopedagogia`, `/solucoes/consultorio-psicologia`, `/solucoes/modelo-denver-esdm`), 4 páginas comparativas (`/comparativo/*`), hub e 3 ferramentas gratuitas interativas (`/ferramentas/calculadora-glosas-e-faltas`, `/ferramentas/calculadora-repasse-terapeutas`, `/ferramentas/modelos-prontuario-terapia`) e 12 guias Answer-First no `/blog`, ampliando o `sitemap.xml` para 42 URLs com envio imediato ao IndexNow (`HTTP 200`). |
| **15/12/2026** | Pilar 11 (Teste Grátis 7 Dias) e Pilar 13 (Bloqueio Automático na Virada do Dia) | **Correção Definitiva da Persistência do Bloqueio Automático de Teste Expirado (`TRIAL_EXPIRED`):** expandidas as constraints `clinics_approval_status_check` (`'expired'`) e `clinics_block_type_check` (`'TRIAL_EXPIRED'`) em `public.clinics` no PostgreSQL da Hetzner para que o job `pg_cron` `clinigo-expire-trials` (`00:05 BRT`) persista `is_active = false`, encerre `active_sessions` e redirecione automaticamente na virada do 7º dia para `/conta-bloqueada?type=trial_expired` (contratação autônoma com PIX/Boleto Banco Inter e reativação automática). |
| **15/12/2026** | Pilar 6 (Faturamento TISS — `/dashboard/tiss`) e Navegação Global | **Abertura Instantânea em Guias e Lotes e Retorno Visual Imediato no Menu Lateral:** adicionados estados instantâneos de carregamento (`loading.tsx` dedicado para TISS e rotas da clínica) e spinner imediato no item clicado do menu lateral; modais pesados (`Nova Guia`, `Validação`, `Impressão`, `Cancelamento` e `Histórico`) convertidos para carregamento sob demanda (reduzindo o bundle inicial de `1.356 KB` para `1.186,6 KB`) e consulta de `/api/tiss/guides` adiada até a abertura da aba `Guias TISS`; cabeçalho de Faturamento TISS e campos de data (`De`/`Até`) realinhados sem corte; e cache de perfil/clínica no `middleware.ts` estendido para `120s`. |
| **15/12/2026** | Todos os Pilares (CliniGO Design System, Segurança Multi-Tenant, Financeiro e Prontuários) | **Reestruturação Visual Integral (CliniGO Design System) e Auditoria Forense de Segurança, Multi-Tenancy e Integridade Financeira:** padronização editorial completa em 76 telas e componentes internos (Recepção com cards compactos, Dashboard sem ações rápidas redundantes, Ficha do Paciente com alinhamento tabular em Agendamentos e cancelamento de sessões agendadas, Ficha do Terapeuta e Repasses por Paciente sem jargões técnicos, Configurar Horários em layout empilhado à prova de quebra, Prontuários, Planos de Sessão com abertura instantânea, Boletim CliniGo Família com logotipo duplo CliniGO + clínica, Chat Interno redesenhado, Estoque, Financeiro, TISS e Relatórios) com zero padrões genéricos de IA; e blindagem forense em 85+ rotas de API e `middleware.ts` (sanitização de headers internos contra spoofing, bloqueio de rotas debug em produção, isolamento estrito `clinic_id` e RBAC em APIs clínicas, documentos, chat e financeiro, aritmética monetária exata em centavos, idempotência de webhooks e correção de race conditions/vazamento de memória). |
| **14/12/2026** | Pilar 4 (Recepção — `/dashboard/recepcao`) | **Cabeçalho Editorial em Linha Única e Barra de KPIs Compacta na Recepção:** refinada a hierarquia visual do topo da Recepção com subtítulo conciso em 1 linha, alinhamento horizontal único para `Exibir Funções`, `Atualizar`, `Configurações` e CTA primário `+ Sem Agendamento` à direita, prevenção de quebra de linha no indicador `Em Atendimento` e elevação do Kanban de 3 colunas acima da dobra mantendo alvos de toque PWA (`44px`) no mobile. |
| **14/12/2026** | Pilar 4 (Recepção e Pré-Check-in Público `/checkin/[appointmentId]`) | **Correção do Carregamento do Pré-Check-in Público por Link/QR Code:** corrigida a ambiguidade de relacionamento PostgREST (`PGRST201`) entre agendamentos e profissionais (`doctors!appointments_doctor_id_fkey`), restaurada a exibição do nome do terapeuta no wizard de pré-check-in, liberado suporte a agendamentos com status `SCHEDULED` e eliminada a divergência de fuso horário BRT na formatação da data da consulta. |
| **14/12/2026** | Pilar 13 (Notificações de Faturamento SaaS) e Pilar 12 (Observabilidade de Login) | **Formatação Exata em Reais no E-mail Executivo de Pagamento e Log Claro de Falhas de Login:** corrigida a conversão de reais para centavos no conciliador automático do Banco Inter (`449.00` → `44900` → `R$ 449,00`) com formatação BRL padronizada e identificação automática do nome do gestor da clínica no e-mail enviado ao proprietário; e adicionado registro `WARN [LOGIN]` com e-mail mascarado nos retornos `401` de `POST /api/auth/login` para distinguir imediatamente erro de digitação de senha de outros eventos nos logs de produção. |
| **14/12/2026** | Pilar 11 (Teste Grátis 7 Dias) e Pilar 13 (Bloqueio Automático e Contratação Autônoma) | **Bloqueio Automático na Virada do 7º Dia de Teste e Contratação Autônoma na Tela de Bloqueio:** implantado corte automático às `00:00` BRT no dia de expiração do teste grátis (em tempo real + job `pg_cron` `clinigo-expire-trials` às `00:05` BRT derrubando sessões ativas), exibindo tela dedicada `/conta-bloqueada?type=trial_expired` onde a equipe é orientada a acionar o gestor e o administrador pode escolher entre **CliniGo Básico (R$ 149/mês)**, **Avançado (R$ 249/mês)** e **Professional (R$ 449/mês)** (com aviso de contrato de 12 meses), gerar boleto/PIX aproveitando 100% do cadastro já realizado e ter a clínica reabilitada automaticamente assim que o Banco Inter confirmar o pagamento. |
| **14/12/2026** | Pilar 13 (Assinatura e Cobrança SaaS — Banco Inter v3) e Pilar 14 (Master Hub) | **Conciliação Automática de Boletos/PIX Banco Inter e Desligamento Automático do Banner de Cobrança:** corrigida a leitura de certificados PEM (`\n`) na Hetzner para emissão de boletos e PDFs na API Cobrança v3; implantada conciliação automática em 3 camadas (`pg_cron` a cada 10 min + verificação instantânea ao abrir Assinatura ou clicar em **Já paguei — Verificar agora** + webhook v3 com suporte a `RECEBIDO` e `codigoSolicitacao`), que renova automaticamente o vencimento preservando o dia fixo, desliga sozinha o toggle do banner no Master Hub e remove o aviso em tempo real da tela da clínica; e adicionado **PIX Copia e Cola** direto no card e modal do boleto em **Assinatura**. |
| **13/12/2026** | Pilar 4 (Recepção, Check-in Facial e Terminais) e Pilar 13 (Segurança Antifraude e Governança) | **Aparelhos Autorizados da Equipe (Antifraude) e Alerta Visual de Chegada do Paciente em Tempo Real:** corrigida a listagem de terminais para profissionais em `GET /api/clinic-devices` e removido o autoprovisionamento do PIN padrão `1234`; lançado vínculo seguro de notebooks e celulares da equipe por link/QR Code de uso único (15 min) com cookie `HttpOnly` assinado, interruptores opcionais por clínica (exigir aparelho autorizado para check-in facial e início de atendimento), contingência emergencial de 24 horas, revogação instantânea e painel real de dispositivos em Meu Perfil; e implantado o alerta visual e sonoro não bloqueante em tempo real (padrão editorial CliniGo) que notifica o terapeuta no momento em que a recepção, QR Code, biometria facial, terminal ou encaixe confirma a chegada do paciente, com botão 1 clique **Iniciar Atendimento**, **Ciente**, **Minimizar** e controle de som salvo por navegador. |
| **11/12/2026** | Pilar 14 (Bot Clin WhatsApp — `bot.clinigo.app` / Hetzner Coolify) | **Atualização do Bot Clin para Baileys `7.2.1` (Arquitetura LID) e Blindagem de Envios:** migrado o microserviço independente do Bot Clin para `@whiskeysockets/baileys@7.2.1` com suporte nativo a LID (`lid-mapping`, `device-list`, `tctoken`), eliminando o erro `400 bad-request` em `assertSessions` (recebimento de mensagens `<unavailable>` e alertas ao Especialista), paginada a sincronização integral de credenciais no Storage (`645+` arquivos), corrigido `trackBotSentId` em `/clin/send` para impedir autopausa indevida de 12 horas em recuperações de leads e eliminados avisos de `link-preview-js` e timeouts de `init queries`. |
| **11/12/2026** | Pilar 5 (Cadastro de Pacientes) e Pilar 13 (Segurança e Governança LGPD) | **Cadastro Flexível de Pacientes (CPF e E-mail Opcionais) e Sanitização de Logs de Produção:** alinhado o banco de dados (`public.patients`) e as APIs `/api/patients` e `/api/patients/[id]` aos formulários de cadastro completo e cadastro rápido, permitindo cadastrar pacientes sem CPF ou sem e-mail (essencial em clínicas pediátricas e multidisciplinares) com múltiplos registros nulos por clínica, mensagens claras em português e formatadores null-safe; e removidos integralmente logs de debug que expunham cookies de sessão e credenciais em `/api/doctors` e `/api/clinics`. |
| **09/12/2026** | Pilar 5 (Pacientes), Pilar 4 (Recepção, Totem Facial e Painel TV) & Pilar 13 (Governança LGPD / RLS e Impersonação) | **Blindagem Multi-Tenant na Impersonação e Endurecimento LGPD de RLS:** corrigido o isolamento de `clinic_id` e perfil efetivo durante impersonação em `/api/patients`, `/api/patients/search` e `/api/patients/birthdays`; adicionado filtro explícito por clínica em `/dashboard/recepcao/painel`; migradas as leituras anônimas do Totem Facial (`/api/totem/face-patients`) e do Painel TV para APIs server-side restritas à clínica; e removidas as políticas RLS públicas abertas (`USING (true)`) de `patients`, `appointments`, `patient_consents` e `teleconsulta_consents` no PostgreSQL de produção. |
| **09/12/2026** | Pilar 3 (Agenda Manual e Séries Recorrentes), Pilar 10 (WhatsApp Baileys) & Pilar 13 (Identidade Visual / White-Label) | **Estabilidade de Produção em Agenda, Upload de Logotipo e WhatsApp:** alinhada a detecção de conflitos em agendamentos manuais e séries recorrentes ao índice único parcial (liberando horários `COMPLETED`, `NO_SHOW` e `BLOCK` em encaixe), adicionada opção de pular datas ocupadas em séries recorrentes com datas em `dd/mm/aaaa` e trava anti-duplo envio; migrado o envio de logotipo da clínica para API REST dedicada (`POST /api/clinics/logo`), eliminando falhas de versão entre deploys; e blindado o cliente WhatsApp Baileys contra eventos não-JSON de grupos, travamentos de fila offline, timeouts de buffer e queries iniciais desnecessárias. |
| **08/12/2026** | Pilar 1 & Pilar 8 (Ficha 360º `Avaliações e Protocolos`, Planos de Sessão `Psicopedagogia` e Radar Operacional) | **Motor de Avaliações Clínicas (Modelo Denver ESDM 4 Níveis × 10 Domínios + Fono/Psico/Psicopedagogia + Importador CSV) & Controle de Reavaliações:** lançada aba clínica protegida por RBAC e RLS multi-tenant com pontuação rápida (`+`, `+/-`, `-`, `N/A`), gráficos Radar e Barras comparando Linha de Base × Reavaliações, clonagem de ciclo, promoção em 1 clique para metas do Plano Terapêutico, PDF White-Label, alerta automático de dias sem reavaliação (90/180d) no Radar Operacional e 7ª especialidade nativa `Psicopedagogia` nos Planos de Sessão. |
| **07/12/2026** | Pilar 11 (Home `clinigo.app` — Quadro Interativo `Agenda Multidisciplinar · Salas e Equipe`) | **Mapa Vivo de Salas e Equipe na Prévia da Home:** redesenhado o quadro interativo do Hero com paleta clínica sólida por especialidade (ABA/TO, Psicologia, Fonoaudiologia, Psicomotricidade e Supervisão), faixa de ocupação real das 5 salas terapêuticas, filtros por especialidade com estado vazio RBAC no Modo Sigilo, avatares da equipe em co-terapia e barra de inspeção clínica (meta PEI + guia TISS) ao selecionar qualquer atendimento. |
| **06/12/2026** | Pilar 13 & Pilar 14 (Infraestrutura Própria Hetzner + Coolify + R2) | **Migração Completa para Infraestrutura Própria na Hetzner Cloud (`clinigo.app`, `db.clinigo.app`, `bot.clinigo.app`):** migrados integralmente o aplicativo Next.js 16 (standalone via GHCR), banco PostgreSQL 17.6 + Auth SMTP + Storage (`412` arquivos + `33` policies) + Edge Function TISS, Bot Clin WhatsApp (Node 22), todos os crons agendados e logs ao vivo para a VPS Hetzner gerenciada via Coolify (`https://coolify.clinigo.app`), com backup diário automatizado no Cloudflare R2 e hardening LGPD de 8 tabelas P0 sem nenhum impacto aos usuários. |
| **02/12/2026** | Pilar 12 (Segurança, Lockdown de Clínicas e Auditoria de Logs de Login) | **Identificação Direta de Tentativa de Acesso em Clínica Bloqueada nos Logs (`/api/auth/login`):** enriquecidos os logs de bloqueio pré-auth e pós-auth de clínicas inativas/encerradas com `user`, `email`, `role` e `userId` sanitizados (sem senha, token ou dados de paciente), permitindo identificar imediatamente na Vercel quem tentou acessar. |
| **01/12/2026** | Pilar 1 (Planos Terapêuticos — Aba Questionários / Folhas de Registro ABA) | **Ativação das Tabelas de Questionários e Folhas de Registro Clínico ABA:** aplicadas em produção as tabelas `therapeutic_plan_questionnaire_templates` e `therapeutic_plan_questionnaire_responses` com isolamento multi-tenant RLS, 6 índices de performance e `template_id TEXT` compatível com os 3 modelos padrão (Tentativas ABA, Linha de Base e Ensino Naturalista) e modelos customizados, eliminando o erro `PGRST205` (HTTP `500`). |
| **01/12/2026** | Pilar 3 (Agenda e Encaixes em Horários de Falta `NO_SHOW`) | **Liberação de Encaixe em Horário de Falta (`NO_SHOW`) e Atendimento Concluído (`COMPLETED`):** alinhado o índice único parcial `appointments_doctor_id_appointment_date_appointment_time_key` no PostgreSQL com a regra da API de agendamentos, eliminando o erro `23505` (HTTP `409`) ao agendar outro paciente na vaga deixada por falta sem apagar o histórico de `NO_SHOW`. |
| **01/12/2026** | Pilar 14 (Bot Clin Railway, Cron Quinzenal e Sentinela 24/7) | **Blindagem Definitiva de Sessão e Pareamento do Bot Clin:** substituído o logout destrutivo do cron quinzenal (`/api/cron/restart-whatsapp-bot`) por reciclagem segura sem deslogar (`POST /clin/soft-restart`); implantado resolver multi-fonte + cache 6h da versão WA Web (`wppconnect/wa-version` via CDN GitHub, eliminando erro `405` pós-QR); adicionado tratamento imediato de `515 restartRequired`, trava de geração de socket (`sessionGeneration`), limpeza do Storage em `logout` e proteção no Sentinela 24/7 para nunca interromper QR Codes abertos nem reconectar em loop sem credenciais. |
| **30/11/2026** | Pilar 14 (Bot Clin Railway, Comissões de Parceiros e Integração SMTP `/api/send-email`) | **Estabilidade do Bot Clin (`405` / QR Code), Cron de Comissões e Resiliência SMTP:** atualizado o microserviço Railway do Bot Clin para resolver ao vivo a versão atual do WhatsApp Web (`fetchLatestWaWebVersion`) com Baileys `6.7.24` (eliminando `405 Connection Failure` e restaurando geração instantânea de QR Code) e blindada a auto-cura do Sentinela 24/7 com `preserveAuth` para não apagar a sessão autenticada; corrigido o erro `42703` (`clinics.subscription_status`) no cálculo mensal de comissões e listagem de clínicas de parceiros; adicionados timeouts, TLS explícito e fallback automático `587 → 465` contra `ECONNECTION` em `/api/send-email`. |
| **28/11/2026** | Pilar 11 (Rodapé institucional `clinigo.app`) | **Atualização do crédito de rodapé para Daxxys (`https://daxxys.com.br/`):** substituído o link e logotipo anterior no bloco `Desenvolvido por` da Home (`FooterSection`) e das subpáginas públicas (`EditorialShell`) pelo logotipo circular oficial clicável da **Daxxys** (`/daxxys-logo.png`) direcionando para `https://daxxys.com.br/`. |
| **28/11/2026** | Pilar 11 (SEO/GEO, `/robots.txt`, `/sitemap.xml`, `/trial` e `/contato`) | **Otimização Técnica para Bing Webmaster Tools e Indexação Orgânica:** removido `canonical` raiz herdado indevidamente em `app/layout.tsx`; bloqueadas rotas utilitárias/autenticação em `app/robots.ts` para preservar *Crawl Capacity*; removidas telas de login (`/clinica`, `/medico`) do `sitemap.xml`; aplicados `noindex, nofollow` e metadados exclusivos em `(auth)`, `(patient)`, `/clinica`, `/medico` e `/buscar`; adicionados roteiro de avaliação, FAQs acessíveis e JSON-LD (`FAQPage`/`ContactPage`) em `/trial` e `/contato`; e sincronizado o envio do **IndexNow** (`27` URLs). |
| **27/11/2026** | Pilar 14 (`/system-master-hub/prospeccao` e `/apresentacao/[token]`) | **Automação Comercial de Disparo B2B em Lote (Hostinger `contato@clinigo.app`):** adicionada aba **Campanhas de E-mail** com upload inteligente de TXT/CSV/colar lista, validação DNS MX anti-bounce, sincronização automática com o CRM (`sales_prospects`), anexo PDF direto do Cofre (com upload na mesma tela), assinatura HTML oficial **Robson Oliveira — Diretor · CliniGO**, disparo em gotejamento humanizado via `pg_cron` gate, cadência automática D+0/D+3/D+7 com parada ao responder, página rastreável `/apresentacao/[token]` que destaca Leads Quentes ao abrir o PDF, descadastro LGPD 1 clique e botão WhatsApp contextual por contato. |
| **27/11/2026** | Pilar 14 (Bot Clin Railway + `/api/chatbot`) | **Correção do Número do Especialista (`21 96696-0684`), Blindagem contra LID Falso, Pausa Automática em Resposta Humana e E-mail Comercial Próprio:** substituído o número antigo morto `21 96553-2247` por `21 96696-0684` no alerta `NOVO LEAD QUALIFICADO NO BOT CLIN` (Railway) e na assinatura comercial; adicionada resolução de WhatsApp LID (`contacts` + `lidMapping`) e bloqueio definitivo de LIDs em `extractWhatsappDigits` (nunca mais fabrica números falsos de 16 dígitos como `+5542696420929732`); adicionada pausa automática de 12h quando o atendimento humano responde direto no WhatsApp; e criado e-mail comercial próprio (`[CliniGo Comercial]`) eliminando o cabeçalho errado `TESTE DE MONITORAMENTO · SENTINELA 24/7`. |
| **27/11/2026** | Pilar 14 (`/api/chatbot` e `/system-master-hub/prospeccao`) | **Correção de Sync CRM Bot Clin (`sales_prospects` `23502`) + Filtro de Saudação:** corrigida a gravação automática de leads qualificados do Bot Clin em `sales_prospects` (`estimated_professionals` 1..500 com padrão 5, `funnel_status: 'RESPONDEU'` e strings vazias em vez de `null` nas colunas `NOT NULL`) e adicionado filtro de saudações soltas (`Bom dia`/`Olá`) no fluxo de nova contratação para nunca gravar saudação como nome de clínica. |
| **27/11/2026** | Pilar 11 e Pilar 13 (`/trial` e Rotas Auth) | **Blindagem Anti-Abandono de Cadastro e Tradução Clara de Erros de Senha (`weak_password`):** criado motor `lib/auth/password-policy.ts` para traduzir erros `AuthWeakPasswordError` do Supabase Auth para orientação clara em pt-BR (`HTTP 422 WEAK_PASSWORD`) nas 4 rotas de senha (`register`, `signup`, `reset-password`, `activate-account`), eliminado `"Database error creating new user"`, adicionados medidor de força em tempo real, banner inline persistente `role="alert"`, botão 1-clique **Sugerir senha forte** + **Copiar** em `/trial` e alerta Push (`ntfy.sh`) instantâneo ao Super Admin (100% LGPD, sem senha/CPF). |
| **26/11/2026** | Pilar 14 (`/system-master-hub` e Dock Flutuante) | **Impersonate 2.0 (Silencioso, 1-Clique, Multi-Perfil e Dock Discreto):** eliminada a barra laranja fixa no topo (substituída por Dock Flutuante recolhível no canto inferior direito com **Modo Invisível** e **Troca de Perfil Ao Vivo**), removida a exigência de 10 caracteres para entrar, adicionado seletor 1-clique de qualquer perfil/usuário real da clínica com espelho fiel em `middleware.ts`/`AuthProvider`/`/api/profile` (sem derrubar sessões ativas nem deixar rastro visível às clínicas) e corrigido definitivamente o erro `PGRST204` (`target_clinic`) em `system_logs`. |
| **26/11/2026** | Pilar 14 (`/api/chatbot` e `/system-master-hub/chatbot`) | **Bot Clin 2.0 — Máquina de Vendas 24/7:** implantado fluxo dedicado para conta encerrada/nova contratação (com pausa automática de 24h), repertório completo do CliniGo 2.0 (CliniGo IA Escudo LGPD, CliniGo Família 2.0, Modo Tatame, Curvas ABA, Mesa de Supervisão, Dossiê Anti-Glosa 1-Clique e Simulador de ROI no WhatsApp), fallback em cascata gratuita (`Groq → OpenRouter → Cloudflare`), captura progressiva de leads com sincronização automática no HQ de Prospecção B2B (`sales_prospects`), alerta instantâneo de leads quentes no celular (`ntfy.sh` + E-mail), follow-up automático 2h/24h em horário comercial BRT e botão **Pausar 24h / Retomar Bot** por conversa no painel `/system-master-hub/chatbot`. |
| **26/11/2026** | Pilar 14 (`/system-master-hub/contratos-comerciais` e `/system-master-hub/clin-whatsapp`) | **Central Privada de Contratos Comerciais (Fidelidade 12m) + Sentinela 24/7 do Bot Clin + Recuperação de Lead Offline:** criada página privada Super Admin para gerar, editar livremente, salvar e baixar contratos comerciais em Word editável (`.doc`) e PDF A4 com carregamento em 1 clique de clínicas cadastradas; implantado Sentinela 24/7 via `pg_cron` (5 min) com keep-alive, auto-cura automática e alertas fora do WhatsApp (E-mail + Push celular `ntfy.sh` + Telegram/Webhook), correção de erro 404 silencioso do Railway e botão de recuperação instantânea de leads offline pelo Bot Clin. |
| **25/11/2026** | Pilar 13 e Pilar 14 (Governança LGPD e Master Hub) | **Encerramento Definitivo Agendado de Clínica (LGPD) + Desbloqueio Exclusivamente Manual:** implantado bloqueio total programável por data/hora via `pg_cron` (encerrando sessões ativas, banindo credenciais no Auth e bloqueando recuperação/redefinição de senha, convites, portal do paciente, agendamento e totem/TV), tela formal **Acesso ao sistema encerrado** (`/conta-bloqueada?type=terminated`), trigger PostgreSQL impedindo desbloqueio automático por webhooks/pagamentos e desbloqueio exclusivo do Super Admin no Master Hub mediante confirmação de `NOVO CONTRATO`. |
| **25/11/2026** | Pilar 11 e Pilar 13 (Infraestrutura e Segurança) | **Remoção Completa da Página Pública + Blindagem de Fluid Active CPU na Vercel:** descontinuada e removida a Página Pública (rota catch-all raiz `/[clinic_slug]`, menu lateral, editor, ajuda e atalhos), implantado escudo de borda anti-scanners (`isBlockedScannerProbe`) no `middleware.ts`, otimizado `config.matcher` para dispensar páginas públicas estáticas, reforçado cache de `FamilyCorrelationStrip`, criada suíte anti-regressão Jest e adicionada a **Seção 15-C** permanente ao Protocolo Global v6.0. |
| **25/11/2026** | Pilar 14 (`/system-master-hub/prospeccao`) | **HQ Privado de Prospecção B2B:** lançada central administrativa privada de vendas com CRM no Supabase, gerador instantâneo client-side de 3 PDFs personalizados com logo oficial redondo (Relatório de Continuidade Multidisciplinar LGPD, Apresentação Executiva 1 página e Proposta Comercial oficial), Biblioteca de Scripts com substituição automática em 1 clique e Cofre privado de documentos com URLs assinadas. |
| **24/11/2026** | Pilar 6 & 13 (`/dashboard/tiss/glosas`) | **Ajuda Lateral Interativa com Pulsar In-Page:** os passos 1 a 4 do menu lateral **Ajuda Glosas** e **Ajuda Recursos** passaram a ser clicáveis sem sair da tela, rolando até a funcionalidade real na página com destaque suave em pulsar (e orientação automática de pré-requisito quando o subnível ainda não foi aberto), mantendo intacto o botão **Abrir Manual Completo em /dashboard/help**. |
| **24/11/2026** | Pilar 12 (`/dashboard/tarefas`) | **Tarefas e Projetos Aprimorados:** removidos todos os nomes técnicos de perfil do banco (`CLINIC_ADMIN`, `DOCTOR`, `RECEPTIONIST`) substituídos por rótulos em português claro, removido `&` dos projetos padrão (código + banco), corrigida persistência completa de checklists e vínculo opcional de paciente, adicionada gestão de projetos (editar/arquivar), KPIs clicáveis, filtro por prioridade, `Limpar filtros`, `Duplicar tarefa`, `Exportar CSV` e modais de confirmação no padrão CliniGo. |
| **24/11/2026** | Pilares 1, 2, 6 & 13 | **CliniGo IA (Escudo LGPD + Motor Híbrido Custo Zero + Trio de Ouro):** lançado motor de IA com anonimização LGPD prévia, cache SHA-256, cota por clínica, cascata gratuita (`Groq` → `OpenRouter` → `Cloudflare`) e fallback local, integrando **Estruturador Instantâneo de Evolução + Check Anti-Glosa** (Prontuário e Planos de Sessão), **Tradutor Empático CliniGo Família**, **Redator Multidisciplinar de Laudos em 3 Tons** e **Advogado Anti-Glosa TISS (Carta ANS no Dossiê PDF)**, com cobertura completa em `/dashboard/help` e CliniGo Academy. |
| **24/11/2026** | Pilar 13 (`/dashboard/help`) | **Central de Ajuda & CliniGo Academy 100% Atualizados + RBAC Estrito:** publicados 4 novos guias dedicados (`Módulos Clínicos`, `Modo Tatame + Curvas ABA`, `Relatório de Renovação 1-Clique`, `Radar Operacional + Meu Repasse Ao Vivo`), enriquecidos 10 guias existentes, adicionadas 8 novas lições práticas nas 3 trilhas do CliniGo Academy com filtro RBAC por rota, mapeado o ícone `?` de `/dashboard/meu-dia` na Sidebar e ativado o repasse de `clinicTheme` para ocultar guias de módulos desativados pela clínica. |
| **23/11/2026** | Pilares 1, 5 & 13 | **Blindagem Global de RBAC por Perfil + Correção Supervisão + Menu Meu Dia Clínico:** unificada a Busca Global (`Ctrl+K`), lista/ficha de pacientes, Planos de Sessão e APIs clínicas na Fonte Única de RBAC (`evaluateDashboardPageAccess`) mantendo 100% de isolamento das exceções pontuais por clínica; adicionado **Meu Dia Clínico** no menu lateral (**Agendamento**) e Hard Gate de servidor; corrigido erro `42703` em `/api/supervision` com isolamento multi-tenant reforçado. |
| **23/11/2026** | Pilares 1, 2, 5, 6 & 8 | **CliniGo 2.0 Completo (4 Pilares):** lançados **Meu Dia Clínico** (`/dashboard/meu-dia`) + **Clonar Última Sessão** em 1 clique; **Raio-X de Rentabilidade por Operadora**, **Memória Anti-Glosa** no Score de Lote e **Dossiê Probatório 1-Clique (Biometria + Evolução Assinada + Guia TISS)**; **Mesa de Supervisão ABA/PEI** (Semáforo de Estagnação, Metas para Promoção, Calibração entre Aplicadores, Prompt Fading e Card Multidisciplinar 7d); **CliniGo Família 2.0** (Mural de Conquistas, Contexto Semanal, Correlação Casa × Clínica, Termômetro Anti-Churn no Radar e Micro-Retorno Estruturado da Escola). |
| **23/11/2026** | Pilar 1 & Pilar 5 | Lançada **Biblioteca Visual de Objetivos de Psicomotricidade (55 objetivos A–K)** com visualização completa antes da escolha, autopreenchimento de critério, impressão/PDF white-label e auto-seed multi-clínica; lançada **Busca Global Universal (`Ctrl+K`)** com ações rápidas diretas por paciente e respeito total a RBAC. |
| **23/11/2026** | Pilar 13 | Blindagem **White-Label Global** removendo todas as ocorrências visíveis de nomes de clínicas clientes em Psicomotricidade, Fila de Espera (WhatsApp dinâmico), Contratos, Prontuários, Teleconsulta e `/buscar`, com trava recursiva permanente em CI. |
| **23/11/2026** | Pilar 5 & Pilar 2 | Lista de Pacientes com botões de ação rápida sempre visíveis (`Abrir Ficha`, `Prontuário`, `Contratos`, `WhatsApp`) e linha clicável; refinamento do `CliniGo Família` (estabilidade do botão Atualizar, layout responsivo do link seguro e logotipo oficial clicável no rodapé). |
| **23/11/2026** | Pilar 1, 6, 7 & 8 | **Fase 2:** Relatório de Renovação de Convênio em 1 clique, **Score de Saúde do Lote TISS (0–100%)**, **Meu Repasse Ao Vivo** (Liberado vs Aguardando Evolução Assinada) e **Radar Operacional da Clínica** no dashboard. |
| **23/11/2026** | Pilar 1 & Pilar 2 | **Fase 1:** Curvas de Aprendizagem PEI/ABA com regra automática de domínio (`>= 80% × 3`), **Modo Tatame DTT/NET 1-toque** e lançamento do **CliniGo Família** (boletim LGPD sem app, atividades em casa com confirmação e feedback ao prontuário). |
| **23/11/2026** | Pilar 13 | **Fase 0:** Central de **7 Módulos Clínicos configuráveis** por clínica, RLS multi-tenant em Contratos e modernização editorial da landing page. |

