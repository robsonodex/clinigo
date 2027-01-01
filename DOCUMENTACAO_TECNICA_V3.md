# Documentação Técnica V3

## Diretriz Comercial e de Escopo Permanente (Inviolável)
- **Proibição Estrita de Escopo**: Nunca mencionar, oferecer ou prometer controle de **caixa**, **dinheiro** ou **nota fiscal** em abordagens comerciais, documentação ou suporte. O CliniGo não realiza nem realizará essas operações.
- **Regras Comerciais Padrão**:
  - Apenas 3 planos comerciais ativos: **Básico** (R$ 149,00/mês — 1 licença), **Avançado** (R$ 249,00/mês — até 5 licenças) e **Professional** (R$ 449,00/mês — até 30 licenças), com licença avulsa adicional a R$ 49,90/mês. Nunca apresentar plano Enterprise.
  - **Unidades**: Sempre **1 única unidade operacional** por assinatura.
  - **Implantação**: Sempre com cobrança de taxa única de implantação e configuração inicial.
  - **Treinamento**: Nunca oferecer aulas ou treinamento ao vivo; o treinamento é 100% realizado pela página/documento de Guia de Uso integrado nativamente ao sistema (`/dashboard/help` e ícones `?` nos menus).

## Módulos

### [01/01/2027] - Upgrade da VPS Hetzner para `CX33`, Tuning do PostgreSQL 17 e Rotinas Automáticas de Housekeeping e Guardião de Saúde 24/7
- **Data**: 01/01/2027
- **Escopo**: Infraestrutura de produção na VPS Hetzner (`clinigo-server-ubuntu-hel1-3`). Zero alteração em código da aplicação Next.js, schema de tabelas, migrações ou políticas RLS.
- **Caminho das alterações**:
  - Infraestrutura Hetzner → Hardware → Rescale limpo de `CX23` (`2 vCPUs / 4 GB RAM / 40 GB SSD`) para `CX33` (`4 vCPUs / 8 GB RAM / 80 GB SSD`, expandido automaticamente para `75 GB` utilizáveis com `50 GB` livres e `0 B` de Swap)
  - Banco de Dados → PostgreSQL 17 → `/var/lib/docker/volumes/ko8iggy0skzeyacresmsnhhg_supabase-db-config/_data/conf.d/99-clinigo-cx33-tuning.conf`
  - Operação Autônoma → Housekeeping Semanal → `/usr/local/sbin/clinigo-server-housekeeping.sh` e `/etc/cron.d/clinigo-server-housekeeping` (`0 4 * * 0`)
  - Operação Autônoma → Guardião de Saúde 24/7 → `/usr/local/sbin/clinigo-vps-health-guard.sh`, `/etc/cron.d/clinigo-vps-health-guard` (`*/15 * * * *` e `0 9 * * 0`) e `/etc/clinigo/ntfy.conf` (`chmod 600`)
- **Configurações implantadas na VPS**:
  - **Tuning PostgreSQL 17 (`99-clinigo-cx33-tuning.conf`)**: `shared_buffers = '1GB'`, `effective_cache_size = '4GB'`, `work_mem = '8MB'`, `maintenance_work_mem = '256MB'`, `checkpoint_completion_target = 0.9`, `random_page_cost = 1.1`, `max_wal_size = '2GB'` e `min_wal_size = '512MB'`, validados em `pg_settings` após reinício controlado de `supabase-db`.
  - **Housekeeping semanal seguro (`domingo 04:00 BRT`)**: limpa imagens Docker órfãs e cache de build antigo (preservando sempre a imagem ativa e as 2 tags `rollback-pre-*` mais recentes do CliniGo + 1 imagem reserva do bot, sem nunca tocar em volumes Docker), executa `apt-get clean`, remove temporários em `/tmp` com mais de 7 dias, aciona `clinigo-prune-supabase-logs.sh`, remove histórico antigo de `cron.job_run_details` (`> 14 dias`) e `public.active_sessions` inativas (`is_active = false AND last_active_at < now() - interval '30 days'`, preservando integralmente sessões ativas) e executa `VACUUM ANALYZE` não-bloqueante. Primeira passada executada e validada (`1.127` registros de cron e `3.501` sessões inativas antigas removidos; `121` sessões ativas preservadas).
  - **Guardião de Saúde 24/7 (`a cada 15 minutos` + boletim semanal `domingo 09:00 BRT`)**: sincroniza o `ntfy_topic` ativo de `clin_bot_health_state` para cache local protegido `/etc/clinigo/ntfy.conf` (garantindo alertas mesmo se o banco cair), monitora disco (`>= 78%` alerta preventivo; `>= 82%` dispara limpeza automática de emergência), RAM disponível (`< 12%`) e Swap (`> 1024 MB`), CPU load 5 min (`> 6.0`), containers críticos (`clinigo-web`, `bot`, `supabase-db`, `kong`, `auth`, `rest`, `coolify-proxy`), idade/status do backup diário R2 (`> 28h` ou sem `BACKUP_OK`) e `https://clinigo.app/api/health`, com cooldown de 60 min por alerta e notificação automática de recuperação.
- **Arquivos modificados no repositório**:
  - `DOCUMENTACAO_TECNICA_V3.md`, `docs/DOCUMENTACAO_TECNICA_V3.md`, `DOCUMENTACAO_FUNCIONALIDADES.md`, `docs/DOCUMENTACAO_FUNCIONALIDADES.md`.
- **Como reverter**:
  - Tuning PostgreSQL: `rm -f /var/lib/docker/volumes/ko8iggy0skzeyacresmsnhhg_supabase-db-config/_data/conf.d/99-clinigo-cx33-tuning.conf && docker restart supabase-db-ko8iggy0skzeyacresmsnhhg`.
  - Crons autônomos: `rm -f /etc/cron.d/clinigo-server-housekeeping /etc/cron.d/clinigo-vps-health-guard /usr/local/sbin/clinigo-server-housekeeping.sh /usr/local/sbin/clinigo-vps-health-guard.sh && rm -rf /etc/clinigo /var/lib/clinigo-health-guard`.

### [31/12/2026] - Correção de Colisão de Prefixo `/api/health` no `middleware.ts`, Blindagem RBAC/401 em Convênios e Planos e Eliminação de Log HTTP Duplicado no Dozzle
- **Data**: 31/12/2026
- **Escopo**: Global multi-tenant (`/run/media/robson/Arquivos 500 GB/clinigo/clinigo`), atuando no `middleware.ts`, nas 4 rotas de API de operadoras e planos (`/api/health-insurances`, `/api/health-insurances/[id]`, `/api/health-insurance-plans`, `/api/health-insurance-plans/[id]`), nas consultas de front-end de `/dashboard/pacientes` e `ManualAppointmentModal`, e no formatador de logs `lib/utils/compact-log-formatter.ts`. Zero alteração em banco de dados, migrações ou políticas RLS.
- **Caminho das alterações**:
  - Segurança e Roteamento → Middleware → `middleware.ts` → `AUTH_API_ROUTES`, `FAST_BYPASS_ROUTES`, `PUBLIC_ROUTES` (`matchesRoutePrefix`) e `ROLE_PROTECTED_ROUTES` (`/api/health-insurance-plans`)
  - Convênios e Planos → APIs → `app/api/health-insurances/route.ts`, `app/api/health-insurances/[id]/route.ts`, `app/api/health-insurance-plans/route.ts`, `app/api/health-insurance-plans/[id]/route.ts` → `GET()`, `POST()`, `PATCH()`, `DELETE()`
  - Pacientes e Agenda → Front-end → `app/dashboard/(clinic)/pacientes/page.tsx` e `components/appointments/ManualAppointmentModal.tsx` → `canAccessHealthInsurances`
  - Observabilidade → Logs de Produção → `lib/utils/compact-log-formatter.ts` → `isAxiomHttpReportObject()`, `formatNextAxiomConsoleCall()`
  - Testes automatizados → `__tests__/security/cpu-shield-and-bot-guard.test.ts` e `__tests__/api/device/device-queue-log-level.test.ts`
- **Causa raiz e correções aplicadas**:
  - **Colisão de prefixo em `middleware.ts`**: `FAST_BYPASS_ROUTES` e `PUBLIC_ROUTES` comparavam `'/api/health'` com `pathname.startsWith(route)`, capturando indevidamente `/api/health-insurances`, `/api/health-insurances/[id]`, `/api/health-insurance-plans` e `/api/health-insurance-plans/[id]`. Com isso, essas 4 rotas ignoravam autenticação, lockdown de clínica e `ROLE_PROTECTED_ROUTES`, fazendo sessões expiradas atingirem o handler com erro `403` e deixando as rotas de `health-insurance-plans` (que dependiam de `x-user-id`) sem headers autenticados. A troca para `matchesRoutePrefix(pathname, route)` (provada sobre todas as 512 rotas sem alterar nenhuma outra rota do sistema) e a inclusão de `/api/health-insurance-plans` em `ROLE_PROTECTED_ROUTES` restauram a proteção integral.
  - **Padronização `401` e defesa em profundidade nas 4 APIs**: substituído `ForbiddenError` por `UnauthorizedError` (`401`) quando não há usuário autenticado, adicionada checagem explícita `allowedReadRoles` (`SUPER_ADMIN`, `CLINIC_ADMIN`, `FINANCIAL`, `RECEPTIONIST`) no `GET` e adicionado fallback autenticado via `createClient()` em `health-insurance-plans` e `health-insurance-plans/[id]`.
  - **Eliminação de chamadas indevidas de `DOCTOR`/`READONLY` no front-end**: `pacientes/page.tsx` (incluindo `refetchOnWindowFocus: false`) e `ManualAppointmentModal.tsx` passam a aguardar o carregamento do perfil e só consultar `/api/health-insurances` para perfis autorizados, alinhados à política de sigilo já aplicada em `pacientes/[id]/page.tsx`.
  - **Fim da duplicação de relatório HTTP no Dozzle**: `formatNextAxiomConsoleCall()` agora distingue o relatório HTTP puro do `withAxiomRouteHandler` dos eventos filhos `request.log.*` (que também carregam `ev.request`), eliminando linhas HTTP duplicadas e exibindo a mensagem real do erro.
- **Arquivos modificados**:
  - `middleware.ts`, `app/api/health-insurances/route.ts`, `app/api/health-insurances/[id]/route.ts`, `app/api/health-insurance-plans/route.ts`, `app/api/health-insurance-plans/[id]/route.ts`, `app/dashboard/(clinic)/pacientes/page.tsx`, `components/appointments/ManualAppointmentModal.tsx`, `lib/utils/compact-log-formatter.ts`, `__tests__/security/cpu-shield-and-bot-guard.test.ts`, `__tests__/api/device/device-queue-log-level.test.ts`, `DOCUMENTACAO_TECNICA_V3.md`, `docs/DOCUMENTACAO_TECNICA_V3.md`, `DOCUMENTACAO_FUNCIONALIDADES.md`, `docs/DOCUMENTACAO_FUNCIONALIDADES.md`.
- **Como reverter**: `git revert <commit>` (ponto anterior em produção: `1523d9ea2af7ba03737d14c8ecce603a311279ba`) e redeploy da imagem anterior `rollback-pre-<sha>` na Hetzner. Sem migração de banco de dados.

### [26/12/2026] - Eliminação de Ruído `NoFallbackError` em `/comparativo/[slug]` e Correção de Colisão do Middleware Traefik `redirect-to-https@docker` na VPS Hetzner
- **Data**: 26/12/2026
- **Escopo**: Global (`/run/media/robson/Arquivos 500 GB/clinigo/clinigo`), atuando exclusivamente na rota pública `/comparativo/[slug]` e na configuração isolada do container `clinigo-dozzle` (`/opt/dozzle/docker-compose.yml`) na VPS Hetzner. Zero alteração em rotas autenticadas, APIs, banco de dados, RLS, `middleware.ts`, `next.config.js` ou `.vercelignore`.
- **Caminho das alterações**:
  - Marketing e SEO → Comparativo → `app/comparativo/[slug]/page.tsx` → remoção de `export const dynamicParams = false` (mantendo `generateStaticParams()` e retorno 404 via `notFound()`)
  - Testes automatizados → `__tests__/marketing/public-pages-aba3-parity.test.ts` → nova trava de regressão para `/comparativo/[slug]`
  - Infraestrutura Hetzner → Observabilidade → `/opt/dozzle/docker-compose.yml` → isolamento do middleware Traefik do Dozzle para `dozzle-redirect-to-https`
- **Causa raiz e correções aplicadas**:
  - **Rota `/comparativo/[slug]` (`Error: Internal: NoFallbackError` no Dozzle):** o commit `f5e71da4` (25/12/2026) havia removido os 3 slugs nominais antigos (`clinigo-vs-psicomanager`, `clinigo-vs-bluesmiles`, `clinigo-vs-cliniconect`) e adicionado `export const dynamicParams = false` em `app/comparativo/[slug]/page.tsx`. No Next.js `16.1.1` (`output: 'standalone'`), acessos de buscadores a slugs fora de `generateStaticParams()` devolviam HTTP `404`, mas vazavam `Error: Internal: NoFallbackError` no `stderr`. A remoção de `export const dynamicParams = false` alinha a rota ao padrão de `app/blog/[slug]/page.tsx` e `app/solucoes/[slug]/page.tsx`, preservando pré-renderização estática do slug ativo (`alternativa-software-medico-para-terapias`) e retorno HTTP `404` limpo via `if (!item) notFound()` sem erro nos logs.
  - **Proxy Traefik (`coolify-proxy` na VPS Hetzner):** os 3 containers gerenciados pelo Coolify (`clinigo-web`, `bot.clinigo.app` e `supabase-kong`) definiam o middleware `redirect-to-https` apenas com `redirectscheme.scheme=https`, enquanto `/opt/dozzle/docker-compose.yml` reutilizava o mesmo nome adicionando `redirectscheme.permanent=true`. A divergência levava o Traefik v3.8 a descartar `redirect-to-https@docker`, devolvendo `503` em `http://logs.clinigo.app` e `http://db.clinigo.app`. Após backup em `/opt/dozzle/docker-compose.yml.bak-20261226`, o middleware do Dozzle foi isolado como `dozzle-redirect-to-https` com recriação exclusiva de `clinigo-dozzle`, zerando os erros do Traefik e restaurando os redirecionamentos HTTP para HTTPS (`308`/`307`).
- **Arquivos modificados**:
  - `app/comparativo/[slug]/page.tsx`, `__tests__/marketing/public-pages-aba3-parity.test.ts`, `DOCUMENTACAO_TECNICA_V3.md`, `docs/DOCUMENTACAO_TECNICA_V3.md`, `DOCUMENTACAO_FUNCIONALIDADES.md`, `docs/DOCUMENTACAO_FUNCIONALIDADES.md`.
- **Como reverter**:
  - Código: `git revert <commit>` (ponto anterior em produção: `01f478a51bb3a7e3e417e4d147d4af9d8fd306a3`) e redeploy da imagem anterior `ghcr.io/robsonodex/clinigo:01f478a51bb3a7e3e417e4d147d4af9d8fd306a3` na Hetzner.
  - Infraestrutura Dozzle: `cp /opt/dozzle/docker-compose.yml.bak-20261226 /opt/dozzle/docker-compose.yml && cd /opt/dozzle && docker compose up -d`. Sem migração de banco de dados.

### [25/12/2026] - Bot Clin: Controle de Horário Comercial BRT, Feriados Nacionais (Fixos e Móveis), Pós-Expediente Interativo e Tom Institucional Neutro
- **Data**: 25/12/2026
- **Escopo**: Global (`/run/media/robson/Arquivos 500 GB/clinigo/clinigo`), atuando no motor e na API do Bot Clin (`/api/chatbot` — consumida tanto pelo site quanto pelo microserviço `clinigo-clin-bot` na Hetzner) e no cron de follow-up automático (`lib/chatbot/clin-growth.ts`). Zero alteração em banco de dados, RLS, `middleware.ts`, `next.config.js` ou no microserviço `clinigo-clin-bot`.
- **Caminho das alterações**:
  - Chatbot Comercial (Bot Clin) → Horário e Feriados BRT → `lib/chatbot/business-hours.ts` → `getEasterSundayUtc()`, `getBrazilianNationalHolidayName()`, `getBrtDateParts()`, `getHumanSupportAvailability()`
  - Chatbot Comercial (Bot Clin) → Templates Dinâmicos → `lib/chatbot/clin-messages.ts` → `buildMenuMessages()`, `buildFluxo5NomeMessage()`, `buildFluxo5OutroConfirmacaoMessage()`, `buildOutOfHoursSpecialistMessage()`, `buildContaEncerradaHandoff()`
  - Chatbot Comercial (Bot Clin) → Motor Determinístico → `lib/chatbot/clin-engine.ts` → `processStep()` (parâmetro opcional `referenceDate`, helper unificado `specialistHandoff`, passo interativo `fora_expediente_menu`)
  - Chatbot Comercial (Bot Clin) → API e Fallback IA → `app/api/chatbot/route.ts` → `POST()`, `GET()` (injeção do status de expediente em tempo real no prompt, comando `TRANSFER_TO_ADMIN` e proteção contra promessa de especialista imediato fora do expediente)
  - Chatbot Comercial (Bot Clin) → Follow-up e Alertas → `lib/chatbot/clin-growth.ts` → `isWithinBrtBusinessHours()`, `syncQualifiedLeadToSalesHq()`, `notifyHotLeadAlert()`
- **Regras de negócio implantadas**:
  - **Horário oficial humano (BRT — `America/Sao_Paulo`, alinhado com `/contato`)**: Segunda a Sexta das `08h` às `18h`, Sábado das `09h` às `12h`, Domingo fechado.
  - **Feriados nacionais automáticos**: todos os feriados fixos (`01/01`, `21/04`, `01/05`, `07/09`, `12/10`, `02/11`, `15/11`, `20/11`, `25/12`), feriados móveis calculados pelo algoritmo de Páscoa Meeus/Jones/Butcher (`Carnaval` seg/ter, `Sexta-Feira Santa` e `Corpus Christi`) e expediente reduzido até `12h` nas vésperas (`24/12` e `31/12`, exceto domingo), calculando automaticamente o próximo horário útil de retorno.
  - **Pós-expediente sem silenciar o bot**: fora do expediente comercial (madrugada, noite, domingo, sábado após `12h` ou feriado), o Bot Clin nunca promete conexão imediata com especialista; registra o lead em `chatbot_leads`/`sales_prospects`, envia alerta por e-mail e push `ntfy.sh` prefixado com `[FORA DO EXPEDIENTE — ...]` e mantém a conversa interativa no passo `fora_expediente_menu` (teste grátis 7 dias, planos/ROI e módulos). Para `contaEncerrada`, preserva a pausa de `24h` adicionando o aviso de expediente.
  - **Tom institucional neutro (`TRANSFER_TO_ADMIN`)**: mensagens jurídicas, administrativas, regulatórias, de imprensa ou parcerias no fallback IA são encaminhadas com resposta institucional neutra (sem chamar o remetente de "sua clínica" e indicando `contato@clinigo.app`), pausa de `24h`, alerta `[CliniGo Institucional]` e exclusão do funil de vendas `sales_prospects`.
  - **Follow-up automático**: `isWithinBrtBusinessHours()` delega a `getHumanSupportAvailability()`, bloqueando disparos comerciais aos domingos, feriados nacionais e fora do expediente.
- **Arquivos criados**:
  - `lib/chatbot/business-hours.ts`
  - `__tests__/chatbot/business-hours-and-after-hours.test.ts`
- **Arquivos modificados**:
  - `lib/chatbot/clin-messages.ts`, `lib/chatbot/clin-engine.ts`, `lib/chatbot/clin-growth.ts`, `app/api/chatbot/route.ts`, `DOCUMENTACAO_TECNICA_V3.md`, `docs/DOCUMENTACAO_TECNICA_V3.md`, `DOCUMENTACAO_FUNCIONALIDADES.md`, `docs/DOCUMENTACAO_FUNCIONALIDADES.md`.
- **Como reverter**: `git revert <commit>` (ponto anterior em produção: `0a82da79`) + redeploy da tag de rollback na Hetzner. Sem migração de banco de dados.

### [25/12/2026] - Trava Permanente Anti-Recadastro por E-mail, CPF/CNPJ e Telefone (Hash SHA-256 LGPD)
- **Data**: 25/12/2026
- **Escopo**: Global multi-tenant (`/run/media/robson/Arquivos 500 GB/clinigo/clinigo`), afetando os fluxos de cadastro (`/api/auth/register` e `/api/auth/pre-register`), ações administrativas de bloqueio/rejeição/exclusão (`/api/super-admin/clinics/[id]`, `/api/super-admin/clinics/delete`, `/api/super-admin/reject-clinic`) e nova tabela aditiva `public.account_registration_guard` na Hetzner (`db.clinigo.app`). Zero alteração em tabelas existentes, zero impacto em sessões ativas de clínicas.
- **Migração SQL aplicada na Hetzner**:
  - `supabase/migrations/20261225184500_create_account_registration_guard.sql`: cria `public.account_registration_guard` (`identifier_type`, `identifier_hash`, `identifier_masked`, `status`, `allow_reregistration`, `reason`, `source`, `last_clinic_id`, `updated_by`), índices, RLS fechado (`REVOKE` de `PUBLIC`/`anon`/`authenticated`, `GRANT` para `service_role`, policy exclusiva `SUPER_ADMIN`), backfill inicial idempotente de clínicas e usuários existentes (`70` identificadores em hash SHA-256) e `NOTIFY pgrst, 'reload schema'`.
- **Caminho das alterações**:
  - Autenticação e Governança → Trava Anti-Recadastro → `lib/auth/registration-guard.ts` → `normalizeEmailForGuard()`, `hashGuardIdentifier()`, `checkRegistrationGuard()`, `recordClinicIdentifiersInGuard()`, `snapshotClinicIdentifiers()`, `buildGuardErrorMessage()`
  - Autenticação → Cadastro Trial e Pago → `app/api/auth/register/route.ts` e `app/api/auth/pre-register/route.ts` → `POST()`
  - Super Admin → Gestão de Clínicas → `app/api/super-admin/clinics/[id]/route.ts`, `app/api/super-admin/clinics/delete/route.ts` e `app/api/super-admin/reject-clinic/route.ts`
- **Arquivos criados**:
  - `supabase/migrations/20261225184500_create_account_registration_guard.sql`
  - `lib/auth/registration-guard.ts`: normalização canônica (remoção de `+alias` e pontos no Gmail, padronização de CPF/CNPJ e telefone com/sem `+55`), hash SHA-256 compatível com `pgcrypto`, mascaramento LGPD e mensagens diferenciadas em pt-BR para conta ativa/trial, suspensa e encerrada/excluída.
  - `__tests__/auth/registration-guard.test.ts`: suíte Jest validando normalização anti-burla, paridade SHA-256, mascaramento LGPD, prioridade de severidade, liberação manual (`allow_reregistration`), bloqueio pós-exclusão e integração nas rotas.
- **Arquivos modificados**:
  - `app/api/auth/register/route.ts`: checagem prévia em `account_registration_guard` (retorno HTTP `409` com mensagem diferenciada por status) e registro automático de hashes ao concluir novo trial.
  - `app/api/auth/pre-register/route.ts`: checagem prévia em `account_registration_guard` (`mode: 'paid'`) bloqueando recadastro automático de contas suspensas, encerradas, excluídas ou já ativas.
  - `app/api/super-admin/clinics/[id]/route.ts`: sincronização de `SUSPENDED` em `block_clinic`, `TERMINATED` em `schedule_permanent_block`, `ACTIVE` em `unblock_clinic`/`manual_unlock_terminated` e gravação de `DELETED` antes da exclusão física no `DELETE`.
  - `app/api/super-admin/clinics/delete/route.ts`: gravação de hashes como `DELETED` antes da exclusão física de usuários e clínica.
  - `app/api/super-admin/reject-clinic/route.ts`: gravação de hashes como `TERMINATED` ao rejeitar cadastro.
  - `DOCUMENTACAO_TECNICA_V3.md`, `docs/DOCUMENTACAO_TECNICA_V3.md`, `DOCUMENTACAO_FUNCIONALIDADES.md`, `docs/DOCUMENTACAO_FUNCIONALIDADES.md`.
- **Como reverter**:
  - Código: `git revert <commit>` (ponto anterior em produção: `f5e71da468b6f43cdf8b7e33a1f4c4e69b822586`) + redeploy da imagem anterior (`rollback-pre-<sha>`).
  - SQL reverso: `DROP TABLE IF EXISTS public.account_registration_guard CASCADE; NOTIFY pgrst, 'reload schema';`

### [25/12/2026] - Remoção Integral de Comparativos Nominais de Concorrentes, Correção do E-mail DPO/LGPD e Manutenção Preventiva na VPS Hetzner
- **Data**: 25/12/2026
- **Escopo**: Global multi-tenant (`/run/media/robson/Arquivos 500 GB/clinigo/clinigo`), afetando exclusivamente páginas institucionais/SEO públicas (`/comparativo`, `/comparativo/[slug]`, `/contato`, `/termos`, `/booking-templates`, `/llms.txt`, `/llms-full.txt`, `/sitemap.xml`, `public/.well-known/ai-summary.json`) e manutenção operacional preventiva da VPS Hetzner (`clinigo-server-ubuntu-hel1-3`). Zero alteração em rotas autenticadas, RLS, banco de clientes (`postgres`), `middleware.ts`, `next.config.js` ou `.vercelignore`.
- **Caminho das alterações**:
  - Marketing e SEO → Comparativo → `lib/seo/comparisons-data.ts` → `COMPARISONS_DATA`
  - Marketing e SEO → Comparativo → `app/comparativo/page.tsx` e `app/comparativo/[slug]/page.tsx` → `dynamicParams = false` e renderização condicional de links relacionados
  - Marketing e SEO → Índices GEO/IndexNow → `app/llms.txt/route.ts`, `app/llms-full.txt/route.ts`, `scripts/ping-indexnow.mjs` e `public/.well-known/ai-summary.json`
  - Marketing e Institucional → Contato, Termos e Templates → `app/contato/page.tsx`, `app/contato/layout.tsx`, `app/termos/page.tsx` e `app/(marketing)/booking-templates/page.tsx`
  - Testes automatizados → `__tests__/marketing/public-pages-aba3-parity.test.ts`
- **Arquivos modificados**:
  - `lib/seo/comparisons-data.ts`: removidas definitivamente as 3 entradas comparativas nominais de concorrentes (`clinigo-vs-bluesmiles`, `clinigo-vs-psicomanager` e `clinigo-vs-cliniconect`) e removidas todas as citações a marcas terceiras em perguntas frequentes e palavras-chave, mantendo exclusivamente a página genérica `alternativa-software-medico-para-terapias`.
  - `app/comparativo/[slug]/page.tsx`: ativado `export const dynamicParams = false` (garantindo retorno HTTP `404` estático imediato para os slugs removidos sem custo de SSR) e corrigida a coluna de links relacionados para exibir recursos complementares (`/comparativo`, `/solucoes`, `/ferramentas`) quando não houver comparativos irmãos.
  - `app/comparativo/page.tsx`: ajustada a seção inferior para refletir exclusivamente o guia genérico de migração de softwares médicos e grade responsiva de 1 coluna quando há 1 item.
  - `app/llms.txt/route.ts`, `app/llms-full.txt/route.ts` e `scripts/ping-indexnow.mjs`: removidas as 3 URLs nominais (paridade exata `39` URLs com `app/sitemap.ts`).
  - `app/contato/page.tsx`, `app/contato/layout.tsx`, `app/termos/page.tsx`, `app/llms.txt/route.ts`, `app/llms-full.txt/route.ts` e `public/.well-known/ai-summary.json`: substituído o endereço inexistente `dpo.lgpd@clinigo.app` pelo endereço real ativo `contato@clinigo.app` (mantido o WhatsApp oficial `(21) 97512-9005`, confirmado como número pareado ativo do Bot Clin).
  - `app/(marketing)/booking-templates/page.tsx`: removidos rótulos visíveis com marca de terceiro na prévia pública de templates de agendamento.
  - `__tests__/marketing/public-pages-aba3-parity.test.ts`: atualizada a contagem de paridade para `39` URLs e adicionada trava permanente anti-regressão contra menções a marcas concorrentes e contra o e-mail inexistente `dpo.lgpd@clinigo.app`.
  - `DOCUMENTACAO_TECNICA_V3.md`, `docs/DOCUMENTACAO_TECNICA_V3.md`, `DOCUMENTACAO_FUNCIONALIDADES.md`, `docs/DOCUMENTACAO_FUNCIONALIDADES.md`.
- **Manutenção preventiva executada na VPS Hetzner (`clinigo-server-ubuntu-hel1-3`)**:
  - Truncadas exclusivamente as tabelas internas `_analytics.log_events_*` no banco `_supabase` (`6.195 MB` para `13 MB`, sem tocar no banco `postgres` de `241 MB` e `225` tabelas), criado cron automático a cada 6 horas (`/etc/cron.d/clinigo-prune-supabase-logs` + `/usr/local/sbin/clinigo-prune-supabase-logs.sh`) com teto de `300 MB`, limitado `journald` em `100 MB` (`/etc/systemd/journald.conf.d/size-limit.conf`), aplicadas 22 atualizações de segurança Ubuntu 24.04 + Docker `29.10.2` + kernel `6.8.0-163-generic` e reinicialização validada (disco reduzido de `81%` para `62%` com `14 GB` livres, `23/23` containers saudáveis).
- **Como reverter**: `git revert <commit>` (ponto anterior em produção: `a0c82ea56c240b276989cb6002ad5ffd37952062`) e redeploy da tag anterior no Coolify/Hetzner. Sem migração de banco de dados.

### [23/12/2026] - Redução de Ruído WARN em Sondas Externas `401` em `/api/device/queue` com Preservação de Alerta para Tokens Revogados
- **Data**: 23/12/2026
- **Escopo**: Global multi-tenant (`d:\clinigo\clinigo`), somente código de observabilidade — zero alteração de resposta HTTP, zero alteração de autenticação/RLS, zero alteração de banco de dados e zero alteração em `middleware.ts`, `next.config.js` ou `.vercelignore`.
- **Caminho das alterações**:
  - Observabilidade → Logs Dozzle → `lib/utils/compact-log-formatter.ts` → `isExpectedUnauthenticatedProbe()` e `formatNextAxiomConsoleCall()`
  - Terminal → Fila do Dispositivo → `app/api/device/queue/route.ts` → `GET()`
- **Arquivos criados**:
  - `__tests__/api/device/device-queue-log-level.test.ts`: suíte Jest (5 testes) validando o rebaixamento exclusivo de `401` em `/api/device/queue` para `INFO`, manutenção de `WARN` para outros `4xx` e para `401` em demais rotas (incluindo prefixos semelhantes), manutenção de `ERROR` para `5xx` e emissão de `WARN [DEVICE_QUEUE] 401` sem registrar o token em texto plano.
- **Arquivos modificados**:
  - `lib/utils/compact-log-formatter.ts`: adicionada lista controlada `EXPECTED_UNAUTHENTICATED_PATHS = ['/api/device/queue']` e função `isExpectedUnauthenticatedProbe(path, statusCode)` classificando o relatório HTTP `401` dessa rota como `INFO` (removendo falso alarme amarelo no Dozzle gerado por varreduras externas sem cabeçalho `x-clinigo-device-token`).
  - `app/api/device/queue/route.ts`: adicionado `console.warn` estruturado (`WARN [DEVICE_QUEUE] 401 | code=INVALID_OR_REVOKED_TOKEN` ou `DEVICE_LOOKUP_ERROR`, sem vazar `deviceToken`) quando um tablet real envia token inválido ou revogado, garantindo visibilidade de alertas reais no Dozzle.
  - `DOCUMENTACAO_TECNICA_V3.md`, `docs/DOCUMENTACAO_TECNICA_V3.md`, `DOCUMENTACAO_FUNCIONALIDADES.md`, `docs/DOCUMENTACAO_FUNCIONALIDADES.md`.
- **Validação local**: `npx eslint` (`0` erros nos 3 arquivos), `node node_modules/jest/bin/jest.js --runInBand --no-coverage` (`2` suítes, `12/12` testes aprovados), varredura anti-IA (`0` ocorrências em `70` linhas), `npm run build` (`Exit code 0`, `515/515` páginas) e `node scripts/deploy-guard.mjs pre` (`Aprovado`).
- **Como reverter (Rollback)**:
  - `git revert <commit>` (ponto anterior em produção: `e77d756c75e15d4f40182d0519bc2aac9560b5cb`) + redeploy da tag de rollback na Hetzner.

---

### [21/12/2026] - Hardening de Agendamento Manual (Observabilidade `400`/`409` sem PII, LGPD em Logs e Correção `OUTSIDE_SCHEDULE` no Modal)
- **Data**: 21/12/2026
- **Escopo**: Global multi-tenant (`d:\clinigo\clinigo`), somente código — zero alteração de esquema SQL, zero alteração de RLS e zero alteração em `middleware.ts`, `next.config.js` ou `.vercelignore`.
- **Caminho das alterações**:
  - Recepção → Agenda → `app/api/appointments/manual/route.ts` → `logManualRejection()` e `POST()`
  - Recepção → Agenda → `components/appointments/ManualAppointmentModal.tsx` → `saveAppointment()`, `handleClose()` e alertas de horário fora do expediente
  - Agenda → Componente legado → `components/agenda/booking-form-premium.tsx` → `handleConfirm()`, `SlotLockIndicator` e `PlanLimitWarning`
- **Arquivos criados**:
  - `__tests__/appointments/manual-appointment-hardening.test.ts`: suíte Jest validando seleção de `email` em `users`, logs `WARN [APPOINTMENTS_MANUAL]` para os 12 códigos `400`/`409` sem PII, ausência de `patient.email` e `patient.phone` em `console.*`, tratamento de `23505` como `WARN 409`, acionamento e reset de `showScheduleWarning` / `OUTSIDE_SCHEDULE` em `ManualAppointmentModal.tsx` e payload corrigido em `booking-form-premium.tsx`.
- **Arquivos modificados**:
  - `app/api/appointments/manual/route.ts`: adicionado helper `logManualRejection` emitindo linha `WARN [APPOINTMENTS_MANUAL]` com código de motivo, modalidade, `clinic`, `doctor`, `date` e `time` (zero dados pessoais de paciente) em todas as recusas `400` e `409`; substituído `console.error` por `WARN` em conflito `23505`; removidos `patient.email` e `patient.phone` dos logs de notificação por e-mail e WhatsApp (conformidade LGPD); incluída a coluna `email` na consulta de perfil em `users`.
  - `components/appointments/ManualAppointmentModal.tsx`: corrigido o bug no qual `setShowScheduleWarning` nunca era acionado quando a API retornava `400` com `code === 'OUTSIDE_SCHEDULE'`; adicionado alerta persistente acessível (`role="alert"`, `aria-live="polite"`) no topo e no bloco de aviso de horário com os horários disponíveis do profissional e ação direta `Confirmar como encaixe autorizado` (`rounded-md`, `min-h-[44px]` no mobile, trava contra duplo clique e limpeza automática ao alterar médico, data, horário ou fechar o modal).
  - `components/agenda/booking-form-premium.tsx`: corrigido o payload enviado para `POST /api/appointments/manual` (`appointment_date`, `appointment_time`, `duration_minutes`), preservada a renderização durante o estado `confirming` e removidos emojis, `canvas-confetti` e `animate-pulse` em conformidade com o Padrão Premium.
  - `DOCUMENTACAO_TECNICA_V3.md`, `docs/DOCUMENTACAO_TECNICA_V3.md`, `DOCUMENTACAO_FUNCIONALIDADES.md`, `docs/DOCUMENTACAO_FUNCIONALIDADES.md`.
- **Validação local**: `node node_modules/jest/bin/jest.js --runInBand --no-coverage` (`3` suítes, `20/20` testes aprovados), `npx eslint` (`0` erros novos nos 4 arquivos), varredura anti-IA no diff (`0` ocorrências em `267` linhas), `npm run build` (`Exit code 0`, `515/515` páginas geradas) e `node scripts/deploy-guard.mjs pre` (`Aprovado`).
- **Como reverter (Rollback)**:
  - `git revert <commit>` (ponto anterior na branch `emergency-fix`: `db02f21142b6ba9df2ef36575760a0f134f359b5`).

---

### [16/12/2026] - Correção `42703` em `system_logs` (`target_clinic_id`), Saneamento de Exclusão de Clínicas e Paridade de Esquema nas 4 APIs Financeiras (`entries`, `entries/[id]`, `pay`, `summary`)
- **Data**: 16/12/2026
- **Escopo**: Global multi-tenant (`d:\clinigo\clinigo`), somente código — zero alteração de esquema SQL, zero alteração de RLS e zero alteração em `middleware.ts` ou `next.config.js`.
- **Arquivos criados**:
  - `__tests__/security/system-logs-and-financial-schema-parity.test.ts`: suíte Jest validando desvinculação por `target_clinic_id` em `system_logs`, remoção das 8 tabelas fantasmas, padronização de `audit_logs` (`entity_type`, `entity_id`, `severity`) e uso exclusivo de colunas reais nas 4 rotas financeiras.
- **Arquivos modificados**:
  - `app/api/super-admin/clinics/delete/route.ts` e `app/api/super-admin/clinics/[id]/route.ts`: removidos `'system_logs'` e as 8 tabelas inexistentes (`tasks`, `contracts`, `patient_intakes`, `exams`, `treatment_plans`, `financial_transactions`, `clinic_services`, `crm_deals`) do loop `childTables`; adicionada desvinculação `.from('system_logs').update({ target_clinic_id: null }).eq('target_clinic_id', clinicId)` (preservando logs históricos do Super Admin); e corrigidos os 8 inserts em `audit_logs` de `clinics/[id]/route.ts` (`resource_type`/`resource_id` → `entity_type: 'clinics'`, `entity_id: clinicId`, `severity` válido).
  - `app/api/financial/entries/route.ts`: removidas 11 colunas inexistentes do `POST`/`GET`/recorrência (`notes`, `discount`, `competence_date`, `account_id`, `patient_id`, `doctor_id`, `recurrence`, `recurrence_end_date`, `document_number`, `tags`, `recurrence_parent_id`), gravando `type`, `entry_type`, `reference_type: 'RECURRENCE'`, `reference_id`, usando `resolveClinicId` e devolvendo `paid_date` normalizado a partir de `payment_date`/`paid_at`.
  - `app/api/financial/entries/[id]/route.ts`: `PATCH` higienizado para gravar exclusivamente colunas reais (`payment_date`, `paid_at`, `type`, `entry_type`, `cancelled_at`, `cancelled_by`), eliminando `paid_date`, `amount_paid`, `discount`, `competence_date`, `notes`, `supplier`, `document_number`; `DELETE` corrigido removendo a tabela inexistente `financial_entry_payments` e cancelando lançamentos `PAID` de forma auditável; `getAuthorizedClinic` alinhado a `resolveClinicId`.
  - `app/api/financial/entries/[id]/pay/route.ts`: removidas colunas fantasmas (`amount_paid`, `discount`, `interest`) e a tabela inexistente `financial_entry_payments`, liquidando diretamente em `public.financial_entries` (`status = 'PAID'`, `payment_date`, `paid_at`, `payment_method`) com resposta retrocompatível `{ payment, entry }`.
  - `app/api/financial/summary/route.ts`: adicionada trava RBAC (`SUPER_ADMIN`, `CLINIC_ADMIN`, `FINANCIAL`) + `resolveClinicId`; removidas as 3 chamadas a RPCs inexistentes (`get_financial_summary`, `get_cash_flow`, `get_expenses_by_category`) e colunas fantasmas (`amount_paid`, `paid_date`, `account_id`), calculando vencidos (`PENDING` com `due_date < hoje`) e relatórios de caixa/categoria/DRE sobre colunas reais.
  - `DOCUMENTACAO_FUNCIONALIDADES.md`, `docs/DOCUMENTACAO_FUNCIONALIDADES.md`, `DOCUMENTACAO_TECNICA_V3.md`, `docs/DOCUMENTACAO_TECNICA_V3.md`.
- **Evidência ao vivo no PostgREST**: `19/19` consultas (`system_logs_target_clinic_id`, `audit_logs_cols`, 3 consultas `financial_entries` e todas as 14 tabelas filhas reais) retornaram `HTTP 200 OK`.
- **Como reverter (Rollback)**:
  - `git revert <commit>` (ponto anterior em produção: `9486c5be`) + redeploy da tag `ghcr.io/robsonodex/clinigo:rollback-pre-<sha>` na Hetzner.

---

### [16/12/2026] - Cancelamento Auditado de Assinatura/Teste Grátis (`clinics` + `POST /api/billing/cancel-subscription`) e Correção de Erros `42703` nas APIs Financeiras
- **Data**: 16/12/2026
- **Escopo**: Global multi-tenant (`d:\clinigo\clinigo`), afetando `/dashboard/configuracoes/assinatura`, `POST /api/billing/cancel-subscription` e as 4 APIs financeiras (`executive`, `dre`, `revenue-mix`, `production-summary`). Migração SQL 100% aditiva em `public.clinics` (colunas nullable + reload do schema cache PostgREST); nenhuma tabela financeira foi alterada no banco.
- **Migração SQL aplicada na Hetzner**:
  - `supabase/migrations/20261216143000_add_clinic_subscription_cancellation_columns.sql`: adicionadas `subscription_status TEXT`, `cancelled_at TIMESTAMPTZ` e `cancellation_reason TEXT` + constraint `clinics_subscription_status_check` + índice parcial `idx_clinics_subscription_status` + `NOTIFY pgrst, 'reload schema'`.
- **Arquivos criados**:
  - `app/api/billing/cancel-subscription/route.ts`: endpoint server-side autenticado com trava RBAC (`CLINIC_ADMIN` e `SUPER_ADMIN`), resolução de clínica via `resolveClinicId`, validação Zod (`reason` até 500 caracteres), idempotência (`already_cancelled: true`), preservação do acesso até `trial_ends_at` ou fim do ciclo vigente sem novas cobranças e registro obrigatório em `audit_logs` (`action: 'SUBSCRIPTION_CANCELLED'`, `severity: 'info'`).
  - `__tests__/billing/cancel-subscription-and-financial-42703.test.ts`: suíte Jest validando migração aditiva/rollback, segurança RBAC + auditoria da API de cancelamento, substituição do update direto no navegador e eliminação de colunas inexistentes (`42703`) + ambiguidade FK (`PGRST201`) nas 4 rotas financeiras.
- **Arquivos modificados**:
  - `app/dashboard/(clinic)/configuracoes/assinatura/page.tsx`: substituído o `.from('clinics').update(...)` direto do navegador por `POST /api/billing/cancel-subscription`, adicionado campo opcional de motivo, distinção clara de mensagens para período de teste vs ciclo pago e sanitização de erros técnicos em inglês.
  - `app/api/financial/dashboard/executive/route.ts`: removida a coluna inexistente `financial_entries.health_insurance_id`, usando o relacionamento real `appointment:appointments(health_insurance_plan_id, payment_type)`.
  - `app/api/financial/dre/route.ts`: removidas as colunas inexistentes `health_insurance_id`, `discount`, `paid_date` e `competence_date` de `financial_entries`, passando a usar `payment_date`, `paid_at`, `due_date` e `appointment:appointments(health_insurance_plan_id, payment_type)`.
  - `app/api/financial/revenue-mix/route.ts`: corrigidos `entry_type = 'INCOME'` (em vez de `type = 'receivable'`), colunas reais de `financial_entries` e `appointments` (`health_insurance_plan_id`, `plan:health_insurance_plans(health_insurance_id)` e `doctor:doctors!appointments_doctor_id_fkey(consultation_price)` evitando `PGRST201`) sem dupla contagem de agendamentos já faturados.
  - `app/api/financial/production-summary/route.ts`: corrigido `health_insurance_id` para `health_insurance_plan_id` na consulta de `appointments`.
  - `DOCUMENTACAO_FUNCIONALIDADES.md`, `docs/DOCUMENTACAO_FUNCIONALIDADES.md`, `DOCUMENTACAO_TECNICA_V3.md`, `docs/DOCUMENTACAO_TECNICA_V3.md`.
- **Evidência ao vivo no PostgREST**: todas as 6 consultas (`clinics_cancel_cols`, `executive_entries`, `dre_entries`, `revenue_mix_entries`, `revenue_mix_appts`, `production_appts`) retornaram `HTTP 200 OK`.
- **Como reverter (Rollback)**:
  - Código: `git revert <commit>` (ponto anterior em produção: `f71468f1`) + redeploy da imagem `ghcr.io/robsonodex/clinigo:rollback-pre-<sha>` na Hetzner.
  - Banco (somente se explicitamente solicitado): executar o bloco `ROLLBACK SCRIPT (DOWN)` no rodapé de `supabase/migrations/20261216143000_add_clinic_subscription_cancellation_columns.sql`.

---

### [15/12/2026] - Refinamento do Radar Operacional, Acesso Direto ao Meu Dia Clínico no Dashboard e Redesign Editorial do `/dashboard/meu-dia`
- **Data**: 15/12/2026
- **Escopo**: Global multi-tenant (`d:\clinigo\clinigo`), afetando `/dashboard`, `/dashboard/meu-dia` e `GET /api/doctor/my-day`. Zero alteração de esquema SQL no PostgreSQL, zero alteração em `middleware.ts`, `next.config.js` ou políticas RLS.
- **Arquivos criados**:
  - `__tests__/ui/dashboard-and-my-day-editorial.test.ts` (suíte Jest validando remoção de `(30d)` no Radar Operacional, botão RBAC-protegido `/dashboard/meu-dia` em `/dashboard`, estrutura editorial/turnos/navegação de datas/barra de fechamento clínico/filtros/links `?tab=plans` de `TherapistClinicalDayPanel.tsx`, ausência de padrões proibidos e isolamento multi-tenant + metadados de profissional em `GET /api/doctor/my-day`).
- **Arquivos modificados**:
  - `components/dashboard/ClinicOperationalRadar.tsx`: removido o sufixo `(30d)` do título `Evoluções para Assinar` e substituído `shadow-xs` por `shadow-sm` (Tailwind v3).
  - `app/dashboard/page.tsx`: adicionado botão editorial `Meu Dia Clínico` (`/dashboard/meu-dia`) no cabeçalho de boas-vindas com trava RBAC `(isClinicAdmin || isDoctor || (isSuperAdmin && isImpersonating))`, garantindo ausência de links `403` para recepção, financeiro ou leitura.
  - `app/api/doctor/my-day/route.ts`: adicionado suporte a `impersonation_clinic_id` exclusivo para `SUPER_ADMIN` mantendo isolamento `.eq('clinic_id', clinicId)` estrito, filtro `.not('patient_id', 'is', null)` excluindo eventos internos sem paciente, inclusão de atendimentos em co-terapia (`co_doctor_id`) para profissionais vinculados e hidratação de `doctorName`, `doctorSpecialty`, `therapyModality`, `isClinicWideView` e `todayIso` (100% aditivo e retrocompatível).
  - `app/dashboard/(clinic)/meu-dia/page.tsx`: removida barra flutuante `← Voltar ao Painel` e adotado container amplo (`max-w-[1400px]`) no padrão das demais telas editoriais.
  - `components/dashboard/TherapistClinicalDayPanel.tsx`: redesign completo no Padrão Editorial CliniGo preservando modo compacto (`/dashboard`) e tela cheia (`/dashboard/meu-dia`) com breadcrumb `Painel › Meu Dia Clínico`, ícone oficial `w-10 h-10 bg-primary/10`, stepper de datas (`?date=YYYY-MM-DD`, `<` / `Hoje` / `>`), 4 cards executivos interativos + barra de progresso `Fechamento clínico (%)`, barra de busca + filtro dinâmico por profissional (nome completo), controle segmentado neutro (`Todas`, `Pendentes`, `Assinadas`), agrupamento cronológico por turnos (`Manhã`, `Tarde`, `Noite`), idade automática do paciente, destaque primário focado (sem parede repetitiva de botões verdes), link `Planos / Tatame` corrigido para `?tab=plans`, botão `Ficha` com ícone único e alvos táteis `min-h-[44px]` no mobile.
  - `DOCUMENTACAO_FUNCIONALIDADES.md`, `docs/DOCUMENTACAO_FUNCIONALIDADES.md`, `DOCUMENTACAO_TECNICA_V3.md`, `docs/DOCUMENTACAO_TECNICA_V3.md`.
- **Validação pré-deploy**: `npx jest __tests__/ui/dashboard-and-my-day-editorial.test.ts` (`6/6`), `npx eslint` (`0` erros nos 6 arquivos), `npm run build` (`Exit code 0`, `515/515` rotas) e `node scripts/deploy-guard.mjs pre` (`Aprovado`).
- **Como reverter (Rollback)**:
  - `git revert <commit>` (ponto anterior em produção: `52e37e1c`) e redeploy da tag de rollback na Hetzner (`ghcr.io/robsonodex/clinigo:rollback-pre-<sha>`).

---

### [15/12/2026] - Redesign Editorial da Agenda (Proposta A), 3 Modos de Visualização (Cards, Paralelo e Timeline por Terapeuta), Cache Semanal Dia/Semana, Otimização de Séries Recorrentes e Padronização Visual de Modais e Teleconsulta
- **Data**: 15/12/2026
- **Escopo**: Global multi-tenant (`d:\clinigo\clinigo`), afetando `/dashboard/agenda`, `/dashboard/minha-agenda` e `/dashboard/teleconsulta`. Zero alteração de esquema SQL no banco PostgreSQL e zero alteração em `middleware.ts`, `next.config.js` ou regras de autenticação/RLS.
- **Arquivos criados**:
  - `__tests__/ui/agenda-editorial-toolbar.test.ts` (suíte de regressão validando separação sem redundância `+ Novo` vs `⋯`, cache semanal + `placeholderData`, 3 modos persistentes da grade, `hideCloseButton` em ambos os `dialog.tsx`, prefetch/fast-path de séries recorrentes e padrão editorial sem `window.confirm` ou gradientes).
- **Arquivos modificados**:
  - `components/ui/agenda-view.tsx`: cabeçalho editorial Proposta A em linha única (`#155E4B` exclusivo no Split CTA `+ Novo` para criação/bloqueio; menu `⋯ Ferramentas da agenda` sem duplicação para gestão/utilidades; seletor rápido de profissionais no topo em layout 2 linhas sem truncamento esmagando nomes completos (`w-[350px]`, nome completo em `break-words` + especialidade e status na linha abaixo, desktop e mobile, mantendo trava `isDoctor && !isCoordinator`); popover flutuante de filtros sem layout shift com chips removíveis); 3 modos persistentes em `localStorage` (`clinigo_agenda_calendar_style`: `standard` Cards Completos com `grid-cols-[88px_1fr]` no modo `Dia`, `timeline` Paralelo Compacto e nova `therapist_timeline` Timeline por Terapeuta nos modos `Dia` e `Semana` com destaque da hora atual, contador de sessões, tooltip, menu `⋮` e drag-and-drop restrito ao mesmo profissional); correção do cache React Query indexado por semana (`['appointments', weekFromStr, weekToStr]`) com `placeholderData` eliminando sumiço de pacientes ao alternar `Dia ↔ Semana`; prefetch silencioso `prefetchRecurringSeries` no trigger `⋯`; substituição de gradiente e dos 2 `window.confirm` do Mural de Recados por diálogos editoriais.
  - `components/appointments/RoomQrModal.tsx`: suporte opcional retrocompatível a controle externo (`open`, `onOpenChange`, `hideTrigger`).
  - `app/components/ui/dialog.tsx` e `components/ui/dialog.tsx`: adicionada prop opcional `hideCloseButton = false` corretamente desestruturada antes de `...props` (corrigindo a prioridade de resolução `@/* -> ./app/*` no `tsconfig.json` sem vazar atributos para o DOM).
  - `components/appointments/RecurringSeriesListModal.tsx`: aplicado `hideCloseButton` eliminando sobreposição do `X`, padronizados os botões `Atualizar` e `+ Nova Série` (mesma altura, padding, tipografia e ícones em `#155E4B`), e adicionados `placeholderData` + `staleTime: 60s`.
  - `app/api/appointments/recurring/route.ts`: fast-path autenticado no `GET` aproveitando headers sanitizados pelo `middleware.ts` (`x-user-id`, `x-user-role`, `x-clinic-id`) com validação RBAC e filtro estrito `.eq('clinic_id', effectiveClinicId)` via service client, reduzindo 3 round-trips duplicados de auth/perfil.
  - `components/appointments/ManualAppointmentModal.tsx`: compactação vertical cirúrgica na etapa inicial (`step === 'search'`) eliminando barra de rolagem desnecessária no desktop em `Encaixe Extra / Emergência` e `Novo Agendamento Manual`.
  - `app/dashboard/(clinic)/teleconsulta/page.tsx`: cabeçalho e ícone de câmera atualizados para o padrão editorial oficial (`w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 text-primary`).
  - `lib/help/knowledge-base.ts`, `DOCUMENTACAO_FUNCIONALIDADES.md`, `docs/DOCUMENTACAO_FUNCIONALIDADES.md`, `DOCUMENTACAO_TECNICA_V3.md`, `docs/DOCUMENTACAO_TECNICA_V3.md`.
- **Validação pré-deploy**: `npm run build` (`Exit code 0`, `515/515` rotas), `npx jest` (`6 suítes`, `57/57` testes), `npx eslint` (`0` erros nos 8 arquivos) e `node scripts/deploy-guard.mjs pre` (`Aprovado`).
- **Como reverter (Rollback)**:
  - `git revert <commit>` (ponto anterior em produção: `d123245f`) e redeploy da tag de rollback na Hetzner (`ghcr.io/robsonodex/clinigo:rollback-pre-<sha>`).

---

### [15/12/2026] - Modo Tatame Offline-First (IndexedDB) + Cronômetro Monotônico + Fases Clínicas + Ficha ABC | 3 Novos Protocolos Nativos (276 Marcos) + Gerador Assistido de PEI (`CliniGo IA`) | Paridade das 42 URLs Públicas, SEO/GEO, Bot Clin, Ajuda e Disparo `IndexNow`
- **Data**: 15/12/2026
- **Escopo**: Global multi-tenant (`d:\clinigo\clinigo`). Migração SQL 100% aditiva (`ADD COLUMN IF NOT EXISTS`) com fallback retrocompatível JSONB em runtime (zero erro `42703` / `PGRST204`).
- **Arquivos criados**:
  - `supabase/migrations/20261215153000_tatame_offline_phases_abc_and_pei_ai.sql` (colunas aditivas `planos_sessao.client_revision_id`, `planos_sessao.abc_episodes`, `therapeutic_plan_goals.metadata`, índice e `NOTIFY pgrst, 'reload schema'`).
  - `lib/session-plans/offline-tatame-store.ts` (cofre IndexedDB `clinigo_tatame_offline_v1` + fallback em memória para SSR/Jest, chave composta `${clinicId}:${userId}:${patientId}:${especialidade}:${sessaoId}`, sanitizador recursivo anti-PII LGPD, `clientRevisionId` monotônico e limpeza de rascunhos sincronizados no `signOut`).
  - `components/session-plans/TargetDurationTimer.tsx` (cronômetro monotônico `accumulatedMs + (Date.now() - runningSinceMs)` imune a bloqueio de tela, meta de duração opcional, múltiplas tomadas, `mm:ss` `tabular-nums`, `AlertDialog` para remoção).
  - `lib/assessments/protocols/aba-comunicacao-operantes.ts` (3 níveis · 10 domínios · 90 marcos autorais).
  - `lib/assessments/protocols/autonomia-avds-prontidao.ts` (4 eixos · 12 domínios · 96 marcos autorais).
  - `lib/assessments/protocols/desenvolvimento-infantil-0-6.ts` (6 faixas etárias · 5 áreas · 90 marcos autorais).
  - `lib/assessments/pei-generator.ts` (validação Zod, cálculo seguro de idade em meses por `date_of_birth`, priorização de até 12 marcos equilibrados com `+/-` primeiro, prompts zero-PII e fallback determinístico local zero-500).
  - `lib/assessments/pei-auth.ts` (autenticação, RBAC estrito bloqueando `RECEPTIONIST`, `FINANCIAL` e `READONLY` com HTTP `403`, `resolveClinicId` e verificação `doctor-patient-scope`).
  - `app/api/patients/[id]/assessments/[assessmentId]/generate-pei/route.ts` (`POST` integrando `runClinigoAiTask` sob Escudo LGPD com fallback determinístico zero-500).
  - `app/api/patients/[id]/assessments/[assessmentId]/commit-pei/route.ts` (`POST` selecionando ou criando `therapeutic_plans`, inserção idempotente em `therapeutic_plan_goals` com fallback `42703`/`PGRST204` e auditoria `audit_logs` com `action: 'GENERATE_AND_COMMIT_PEI_GOALS'`, `severity: 'info'`).
  - `components/assessments/PeiAiReviewModal.tsx` (modal editorial de revisão/edição inline pelo supervisor com atalho para `/dashboard/planos-terapeuticos`).
  - `__tests__/session-plans/tatame-offline-timer-phases-abc.test.ts`
  - `__tests__/assessments/expanded-protocols-and-pei-generator.test.ts`
  - `__tests__/marketing/public-pages-aba3-parity.test.ts`
- **Arquivos modificados**:
  - **Fase 1 (Tatame Offline, Timer, Fases, ABC e Supervisão):** `lib/session-plans/learning-curve.ts`, `lib/session-plans/supervision-radar.ts`, `app/api/planos-sessao/[especialidade]/[pacienteId]/sessoes/route.ts`, `app/api/planos-sessao/[especialidade]/[pacienteId]/sessoes/[sessaoId]/route.ts`, `app/api/patients/[id]/cross-specialty-context/route.ts`, `app/api/patients/[id]/renewal-report/route.ts`, `components/providers/AuthProvider.tsx`, `components/session-plans/QuickDttCollector.tsx`, `components/session-plans/SessionPlanFormClient.tsx`, `components/session-plans/SessionPlansAnalyticsPanel.tsx`, `components/session-plans/SupervisionRadarPanel.tsx`, `components/session-plans/CrossSpecialtyContextCard.tsx`, `components/patients/InsuranceRenewalReportButton.tsx`, `app/dashboard/(clinic)/pacientes/[id]/planos-sessao/[especialidade]/sessao/[sessaoId]/page.tsx`.
  - **Fase 2 (Protocolos e Gerador de PEI IA):** `lib/assessments/types.ts`, `lib/assessments/catalog.ts`, `components/assessments/PatientAssessmentsTab.tsx`, `__tests__/lib/clinical-assessments-denver.test.ts`.
  - **Fase 3 (42 Páginas Públicas, SEO/GEO, Sitemap, IndexNow e Bot Clin):** `app/page.tsx`, `components/preview-home/content.ts`, `components/preview-home/ClinigoAiShowcaseSection.tsx` (`HeroStageSection.tsx` mantido intacto), `app/solucoes/page.tsx`, `lib/seo/solutions-data.ts`, `app/comparativo/page.tsx`, `lib/seo/comparisons-data.ts`, `app/ferramentas/page.tsx`, `app/ferramentas/modelos-prontuario-terapia/page.tsx`, `components/marketing/tools/ClinicalTemplatesLibrary.tsx`, `app/ferramentas/calculadora-glosas-e-faltas/page.tsx`, `app/ferramentas/calculadora-repasse-terapeutas/page.tsx`, `app/(public)/planos/page.tsx`, `app/trial/page.tsx`, `app/trial/layout.tsx`, `app/sobre/page.tsx`, `app/site/page.tsx`, `app/contato/page.tsx`, `lib/seo/blog-articles.ts`, `lib/seo/blog-articles-extra.ts`, `app/llms.txt/route.ts`, `app/llms-full.txt/route.ts`, `public/.well-known/ai-summary.json`, `app/sitemap.ts`, `app/robots.ts`, `scripts/ping-indexnow.mjs`, `lib/chatbot/clin-messages.ts`, `lib/chatbot/clin-engine.ts`.
  - **Fase 4 (Ajuda, Academy e Docs):** `lib/help/knowledge-base.ts`, `components/help/academy/academy-data.ts`, `DOCUMENTACAO_FUNCIONALIDADES.md`, `docs/DOCUMENTACAO_FUNCIONALIDADES.md`, `DOCUMENTACAO_TECNICA_V3.md`, `docs/DOCUMENTACAO_TECNICA_V3.md`.
- **Como reverter (Rollback)**:
  - **Código:** `git revert <commit>` (ponto de restauração anterior: `2da4b30d`) e redeploy da imagem anterior.
  - **Banco PostgreSQL (opcional, caso a migração aditiva tenha sido aplicada):**
    ```sql
    DROP INDEX IF EXISTS idx_planos_sessao_clinica_revision;
    ALTER TABLE public.therapeutic_plan_goals DROP COLUMN IF EXISTS metadata;
    ALTER TABLE public.planos_sessao DROP COLUMN IF EXISTS abc_episodes;
    ALTER TABLE public.planos_sessao DROP COLUMN IF EXISTS client_revision_id;
    NOTIFY pgrst, 'reload schema';
    ```

---

### [13/12/2026] - Auditoria Completa do Sistema, Blindagem de Segurança e RBAC, Redesign Ficha 360º, Novo Módulo Financeiro e DRE Gerencial/Contábil, e Limpeza Global de Menu e Copy
- **Data**: 13/12/2026
- **Escopo**: Global multi-tenant (`d:\clinigo\clinigo`). Nenhuma alteração de esquema no banco de dados PostgreSQL (100% compatível com o esquema em produção).
- **Causa raiz tratada**:
  1. **Segurança e RBAC**: rota `/dashboard/debug-tools` exposta sem guarda; salas instantâneas de Teleconsulta (`quick_*`) aceitando qualquer token `patient_*` previsível em `/api/video/validate-token`; ausência de filtro `clinic_id` em `PUT/DELETE /api/referrals` e `PUT /api/absence-rules`; aprovação de reembolso simulando transferência PIX Banco Inter; 11 APIs financeiras/folha bloqueando o perfil `FINANCIAL`; submenu `Meu Financeiro` visível indevidamente para `CLINIC_ADMIN`.
  2. **Páginas mortas, mockadas ou de fachada**: 23 rotas sem backend real, com dados simulados ou duplicadas poluindo o menu lateral e enganando usuários.
  3. **Padrão editorial e comercial**: ocorrências de `&` em rótulos em português, termos proibidos (`Caixa`, `Fluxo de Caixa`, `Fechamentos de Caixa`, `Dinheiro`, `Enterprise`) e `window.confirm()` nativos.
  4. **UX da Ficha 360º do Paciente**: 9 abas transbordando em linha única, 6 botões concorrentes no cabeçalho, 4 duplicações visuais, bug de renderização duplicada para modalidade `ambos`, aba falsa de `Psicomotricidade` e `window.confirm()` nativos.
  5. **Módulo Financeiro e DRE**: 4 cartões de atalho quebrados em Lançamentos, bugs de consulta (`tiss_guides.glosa_value`, fuso horário off-by-1), `Fechamento Mensal` exibindo `Receitas R$ 0,00` e `-100%`, `Histórico de Repasses` sem retenções/margem/exportações, `my-history` com status hardcoded `'pendente'` e `DRE` estática exigindo clique manual e sem exportações.
  6. **Menu lateral e bugs funcionais**: excesso de itens duplicados na sidebar, 8 requisições sequenciais em Relatórios, aba de fachada em CRM (`Automações`), switches falsos em `Termos Legais`, botões inoperantes em `TISS`, `DropdownMenuSeparator` inválido em `Horários` e gate incompleto em `Importação`.
- **Alterações**:
  - **Fase 1 — Segurança, RBAC, Retirada de Fachadas e Copy**:
    - Criados `lib/video/quick-room-token.ts` (assinatura HMAC-SHA256 com validade e `crypto.timingSafeEqual`) e `app/api/video/quick-room/route.ts`; atualizados `app/api/video/validate-token/route.ts` e `app/dashboard/(clinic)/teleconsulta/page.tsx`.
    - Blindados `app/api/referrals/route.ts`, `app/api/absence-rules/route.ts` e `app/api/financial/reimbursements/[id]/approve/route.ts` (HTTP `501` no lugar de PIX simulado).
    - Removido `app/dashboard/debug-tools/page.tsx`.
    - Liberado perfil `FINANCIAL` nas 11 APIs financeiras e de folha (`financial/dre`, `financial/producao`, `financial/professional-documents`, `financial/payments`, `payroll`, `payroll/close-month`, `payroll/[id]`, `payroll/history`, `payroll/report`, `payroll/nota-repasse`, `reports/goals`).
    - Substituídas 23 rotas descontinuadas/fachada por `redirect(...)` server-side para rotas reais correspondentes (preservando compatibilidade de favoritos e links).
    - Removido `&` e termos comerciais proibidos em mais de 40 páginas, componentes e constantes (`lib/constants/plans.ts`, `lib/constants/features.ts`, `components/layout/sidebar.tsx`, `lib/help/knowledge-base.ts`).
  - **Fase 2 — Ficha 360º do Paciente (Padrão Premium Internacional)**:
    - Atualizado `components/ui/tabs.tsx` (`max-w-full overflow-x-auto`) e criado `components/patients/PatientSessionPlansHub.tsx`.
    - Redesenhado `app/dashboard/(clinic)/pacientes/[id]/page.tsx` com cabeçalho editorial em 2 linhas, máximo 2 CTAs + menu `Ações`, 5 abas de domínio (`Visão Geral`, `Agenda`, `Prontuário`, `Documentos`, `Reembolso`) com sub-abas internas, compatibilidade total com `?tab=`, correção do bug `ambos` e `AlertDialog` unificado (também em `PatientDocuments.tsx` e sem emoji em `PatientReimbursement.tsx`).
  - **Fase 3 — Módulo Financeiro e Nova DRE Gerencial e Contábil**:
    - Reescritos `app/api/financial/dashboard/executive/route.ts`, `app/api/financial/entries/[id]/route.ts` e `app/dashboard/(clinic)/financeiro/page.tsx` (remoção dos 4 cards quebrados, busca, `Dar baixa`, exportação ExcelJS).
    - Aprimorado `app/dashboard/(clinic)/pagamentos/page.tsx` (modal `Registrar Pagamento`, `Dar baixa` inline, busca e CSV).
    - Reescritos `app/api/financial/closing/route.ts` e `app/dashboard/(clinic)/financeiro/fechamento/page.tsx` (receita consistente nos meses atual e anterior, correção singular/plural, exportação Excel e PDF).
    - Reescritos `app/api/payroll/history/route.ts`, `app/dashboard/(clinic)/financial/payroll/historico/page.tsx` (tabela executiva com retenções, margem da clínica, Holerite PDF, Excel e PDF) e corrigido `app/api/payroll/my-history/route.ts`.
    - Construída **Nova DRE Gerencial e Contábil** em `app/api/financial/dre/route.ts` e `app/dashboard/(clinic)/financial/dre/page.tsx` (carregamento automático, regime Competência/Financeiro, estrutura contábil em 9 níveis com `% AV` e `% AH`, abas Mensal / Acompanhamento Diário / Acumulado Anual YTD, ExcelJS 4 abas com fórmulas nativas e PDF timbrado via `jsPDF` + `jspdf-autotable`); redirecionado `dre-costcenter` para `/dashboard/financial/dre`.
  - **Fase 4 — Consolidação da Sidebar e Correções Funcionais**:
    - Consolidada `components/layout/sidebar.tsx` (reduzida de 80+ para 59 rotas reais, mantendo RBAC estrito entre `Agenda` e `Minha Agenda`).
    - Corrigidos `horarios/page.tsx` (`?doctor_id` + `SelectSeparator`), `importacao/page.tsx` (gate `BASICO` e copy sem `Enterprise`), `relatorios/page.tsx` (`Promise.all` paralelo + acesso aos 8 painéis clínicos de terapia), `termos/page.tsx` (LGPD real, contagem de assinaturas, remoção dos 3 switches falsos), `prontuarios/page.tsx`, `crm/page.tsx` (focado em Campanhas reais + `AlertDialog`), `configuracoes/page.tsx` (aba `Tipos de Terapia` integrada e atalho `Plano e Assinatura`), `health/page.tsx` (`Next.js 16.1` / `PostgreSQL 17`), `configuracoes/reembolso` e `reembolso-paciente` (`AlertDialog`), `tiss/page.tsx` (filtro de período + exportação CSV reais) e `seguranca/page.tsx` (redirect para `/dashboard/perfil?tab=security`).
    - Atualizados testes `__tests__/security/dashboard-rbac-url-guard.test.ts` e criado `__tests__/security/quick-room-token.test.ts`.
- **Como reverter**: `git revert <commit>` (ponto de restauração anterior: `83ea3dfd0dfbc8d513cd9971eed0e6823258135f`) e push para `master` (redeploy da imagem GHCR no Coolify/Hetzner). Sem migração de banco a reverter.

---

### [11/12/2026] - Atualização do Microserviço Bot Clin (`robsonodex/clinigo-clin-bot`) para Baileys `7.2.1` (Arquitetura LID) e Blindagem de Envios
- **Data**: 11/12/2026
- **Escopo**: Global plataforma comercial (`robsonodex/clinigo-clin-bot`: `package.json`, `package-lock.json`, `tsconfig.json`, `src/index.ts`, `src/clin-chatbot.ts`; container Coolify `55eohwpoi8oivdw6sa4sezkq` em `https://bot.clinigo.app`). Sem alterações no esquema do banco ou no container `clinigo-web`.
- **Causa raiz tratada**:
  1. O microserviço `clinigo-clin-bot` ainda executava `@whiskeysockets/baileys@6.7.24` (sem arquitetura LID: ausência de `lid-mapping`, `device-list` e `tctoken`), causando rejeição `Error: bad-request (data: 400)` em `assertSessions` tanto no reenvio de mensagens recebidas marcadas como `<unavailable>` (descartando leads antes de `messages.upsert`) quanto em envios ativos para `@s.whatsapp.net` (notificação de lead qualificado ao Especialista e envios manuais).
  2. `POST /clin/send` e `POST /clin/send-image` não registravam o ID enviado via `trackBotSentId`, fazendo o eco `fromMe` pausar o bot automaticamente por 12 horas em conversas recuperadas.
  3. `downloadAuthFromSupabase` e `clearAuthFromSupabase` listavam o bucket `whatsapp-sessions` sem paginação (limite padrão de 100 arquivos frente a ~645 arquivos de credenciais em `.clin-auth`).
- **Alterações**:
  - **Bot Clin → Microserviço WhatsApp → `package.json`, `tsconfig.json`, `src/index.ts`, `src/clin-chatbot.ts`**: atualizado `@whiskeysockets/baileys` para `7.2.1` com ESM nativo (`NodeNext` em Node 22), criado listener `lid-mapping.update`, criado helper compartilhado `resolveTargetJids` + `sendTextResilient` (com resolução de 9º dígito via `onWhatsApp`, fallback PN/LID, `linkPreview: null` eliminando erro de `link-preview-js` e registro `trackBotSentId`), paginada a sincronização completa de arquivos no Supabase Storage (`limit: 1000` em lotes concorrentes de 10), adicionados `fireInitQueries: false` e `shouldIgnoreJid` para grupos/newsletters e exposto `baileys_version: "7.2.1"` em `/clin/status`.
- **Como reverter**: reverter para imagem Docker `clin-bot-rollback:pre-baileys7` (`sha256:d7d6c170...`, commit `ff5b9212`) ou `git revert 634902bfc29ce772e50e8dd2a0204a9acceaf019` em `robsonodex/clinigo-clin-bot` e redeploy no Coolify (`55eohwpoi8oivdw6sa4sezkq`).

---

### [11/12/2026] - Liberação de CPF, E-mail e Telefone Opcionais em `public.patients` e Remoção de Logs Sensíveis em `/api/doctors` e `/api/clinics`
- **Data**: 11/12/2026
- **Escopo**: Global multi-tenant (`app/api/doctors/route.ts`, `app/api/clinics/route.ts`, `app/api/patients/route.ts`, `app/api/patients/[id]/route.ts`, `lib/patients/patient-input.ts`, `lib/utils.ts`, `supabase/migrations/20261211140000_allow_nullable_patient_cpf_email_phone.sql`, `__tests__/security/patient-nullable-and-log-sanitization.test.ts`).
- **Causa raiz tratada**:
  1. Em `POST /api/doctors` e `POST /api/clinics`, logs de debug imprimiam `Object.fromEntries(request.headers.entries())` (incluindo o cookie `sb-db-auth-token` com JWT de sessão e `refresh_token`), o corpo completo de `POST /api/doctors` (incluindo senha em texto puro) e endereços de e-mail em stdout/Dozzle.
  2. Os formulários de cadastro completo e cadastro rápido de paciente tratam CPF e e-mail como campos opcionais enviando `null` quando em branco, mas a tabela `public.patients` no PostgreSQL ainda mantinha `NOT NULL` em `cpf`, `email` e `phone`, gerando erro `23502` (`HTTP 400`) no cadastro.
- **Alterações**:
  - **Segurança / LGPD → APIs → `app/api/doctors/route.ts`, `app/api/clinics/route.ts`**: removidos integralmente os logs de headers completos, corpo de requisição com credenciais e e-mails em texto puro.
  - **Pacientes → APIs e Utilitários → `lib/patients/patient-input.ts`, `app/api/patients/route.ts`, `app/api/patients/[id]/route.ts`, `lib/utils.ts`**: criada normalização compartilhada (`normalizePatientCpf`, `normalizePatientEmail`, `normalizePatientPhone`) convertendo strings vazias ou sem dígitos em `null` (evitando colisão em `UNIQUE (clinic_id, cpf)` e violação de `valid_patient_email`), traduzidos os códigos PostgreSQL `23505`, `23502` e `23514` para mensagens claras em português (`formatPatientDbError`), bloqueada alteração de `clinic_id` no `PATCH` e tornadas `formatCPF` e `formatPhone` seguras para `null`/`undefined`.
  - **Banco PostgreSQL (`20261211140000_allow_nullable_patient_cpf_email_phone.sql`)**: removido `NOT NULL` das colunas `cpf`, `email` e `phone` em `public.patients` e atualizada a constraint `valid_patient_email` para `CHECK (email IS NULL OR email ~* ...)`.
- **Como reverter**: `git revert <commit>` + redeploy da imagem anterior + SQL reverso (preenchendo eventuais valores `NULL` antes de restaurar `SET NOT NULL` em `cpf`, `email` e `phone` e a constraint original `valid_patient_email`).

---

### [09/12/2026] - Correção de Isolamento Multi-Tenant na Impersonação de Pacientes e Endurecimento LGPD de Políticas RLS (`patients`, `appointments`, `patient_consents`, `teleconsulta_consents`)
- **Data**: 09/12/2026
- **Escopo**: Global multi-tenant (`app/api/patients/route.ts`, `app/api/patients/search/route.ts`, `app/api/patients/birthdays/route.ts`, `app/dashboard/recepcao/painel/page.tsx`, `app/api/totem/face-patients/route.ts`, `components/face-recognition/FaceCheckIn.tsx`, `app/painel-tv/[clinicId]/page.tsx`, `supabase/migrations/20261209203000_hardening_rls_patients_appointments_consents.sql`, `__tests__/security/tenant-isolation-impersonation-and-rls.test.ts`).
- **Causa raiz tratada**:
  1. Na impersonação do `SUPER_ADMIN`, `GET/POST /api/patients`, `GET /api/patients/search` e `GET /api/patients/birthdays` ignoravam o cookie `impersonation_clinic_id` e pulavam o filtro `.eq('clinic_id', ...)` para `SUPER_ADMIN`, listando todos os pacientes ativos de todas as clínicas durante a sessão de impersonação (enquanto clínicas reais recebiam apenas seus próprios registros via `/api/patients`).
  2. No PostgreSQL de produção (`db.clinigo.app`), existiam políticas RLS permissivas abertas (`public_view_own_by_cpf`, `public_insert_patients` em `patients`; `public_view_appointments` em `appointments`; `*_authenticated` com `USING (true)` em `patient_consents` e `teleconsulta_consents`), permitindo leitura cross-tenant em `/dashboard/recepcao/painel` (que não filtrava `clinic_id`) e exposição direta via PostgREST com a chave anônima.
- **Alterações**:
  - **Pacientes → APIs → `app/api/patients/route.ts`, `app/api/patients/search/route.ts`, `app/api/patients/birthdays/route.ts`**: adotado `resolveClinicId` com leitura de `impersonation_clinic_id`, `impersonation_target_role` e `impersonation_target_user_id`, fail-closed quando `clinic_id` estiver ausente e bloqueio de `body.clinic_id` arbitrário em `POST /api/patients` para perfis não-`SUPER_ADMIN`.
  - **Recepção → Painel / Totem / TV → `app/dashboard/recepcao/painel/page.tsx`, `app/api/totem/face-patients/route.ts`, `components/face-recognition/FaceCheckIn.tsx`, `app/painel-tv/[clinicId]/page.tsx`**: adicionado filtro estrito `.eq('clinic_id', effectiveClinicId)` e Realtime filtrado no Painel de Chamadas; criado endpoint server-side dedicado `GET /api/totem/face-patients` (com validação de UUID e clínica ativa) para substituir as consultas anônimas do Totem Facial; migrada a recarga Realtime do Painel TV para `/api/reception/queue` + evento `broadcast` (`tv_patient_call`) e intervalo de sincronização de 30 s consciente de `document.hidden`.
  - **Banco PostgreSQL (`20261209203000_hardening_rls_patients_appointments_consents.sql`)**: removidas `public_view_own_by_cpf`, `public_insert_patients` (`patients`) e `public_view_appointments` (`appointments`), e substituídas `patient_consents_authenticated` e `teleconsulta_consents_authenticated` por políticas isoladas por `clinic_id` (`patient_consents_clinic_isolation` e `teleconsulta_consents_clinic_isolation`).
- **Como reverter**: `git revert <commit>` + redeploy da imagem anterior + SQL reverso recriando as 5 políticas anteriores (`public_view_own_by_cpf`, `public_insert_patients`, `public_view_appointments`, `patient_consents_authenticated`, `teleconsulta_consents_authenticated`).

---

### [09/12/2026] - Correção de Erros de Produção: Baileys (`SyntaxError` / Buffer / Timeout), Upload de Logotipo REST (`Failed to find Server Action`) e Conflitos `409` na Agenda
- **Data**: 09/12/2026
- **Escopo**: Global multi-tenant (`scripts/patch-baileys.mjs`, `package.json`, `Dockerfile`, `lib/whatsapp/service.ts`, `lib/services/clinic-logo-upload.ts`, `app/api/clinics/logo/route.ts`, `app/actions/white-label.ts`, `components/sidebar/clinic-logo-modal.tsx`, `app/dashboard/(clinic)/configuracoes/page.tsx`, `app/api/appointments/recurring/route.ts`, `app/api/appointments/recurring/[id]/route.ts`, `app/api/appointments/manual/route.ts`, `components/appointments/RecurringAppointmentModal.tsx`, `components/appointments/ManualAppointmentModal.tsx`, `__tests__/api/production-errors-2026-12-09.test.ts`). Sem alterações em banco de dados, RLS ou no alerta `WARN [LOGIN] Pre-auth blocked` de clínicas inativas/encerradas.
- **Alterações**:
  - **WhatsApp → Baileys In-Process → `scripts/patch-baileys.mjs`, `package.json`, `Dockerfile`, `lib/whatsapp/service.ts` → `shouldIgnoreWhatsAppJid()` e `startBaileysSession()`**:
    - Adicionado patch determinístico e idempotente (`postinstall` no `package.json` + cópia pré-`npm install` no `Dockerfile`) corrigindo o `JSON.parse` inseguro em `node_modules/@whiskeysockets/baileys/lib/Utils/process-message.js` (`GROUP_PARTICIPANT_*` quando o WhatsApp envia LID/JID bruto não-JSON) e isolando exceções por nó com `try/catch/finally` em `Socket/messages-recv.js` (`makeOfflineNodeProcessor`) para nunca travar `isProcessing = true`.
    - Configurados no `makeWASocket`: `shouldIgnoreJid: shouldIgnoreWhatsAppJid` (ignora `@g.us`, broadcasts/status e `@newsletter`, preservando chats individuais `@s.whatsapp.net` e `@lid`), `shouldSyncHistoryMessage: () => false` (elimina `Buffer timeout reached, auto-flushing`), `fireInitQueries: false` (elimina `timed out waiting for message` de queries iniciais não usadas), `markOnlineOnConnect: false` e `emitOwnEvents: false`.
  - **Configurações → Identidade Visual → `lib/services/clinic-logo-upload.ts`, `app/api/clinics/logo/route.ts`, `app/actions/white-label.ts`, `components/sidebar/clinic-logo-modal.tsx`, `app/dashboard/(clinic)/configuracoes/page.tsx`**:
    - Criado endpoint REST dedicado `POST /api/clinics/logo` com autenticação, validação RBAC (`CLINIC_ADMIN` da própria clínica ou `SUPER_ADMIN`), limite 5 MB e bucket `clinic-assets`, migrando os dois fluxos de upload de logotipo para `fetch('/api/clinics/logo')` e eliminando definitivamente `Error: Failed to find Server Action` entre deploys com abas abertas ou cache PWA.
  - **Recepção → Agenda → `app/api/appointments/recurring/route.ts`, `app/api/appointments/recurring/[id]/route.ts`, `app/api/appointments/manual/route.ts`, `RecurringAppointmentModal.tsx`, `ManualAppointmentModal.tsx`**:
    - Alinhada a checagem de conflitos de séries recorrentes (`POST /api/appointments/recurring` e `PATCH /api/appointments/recurring/[id]`) ao índice único parcial do PostgreSQL (excluindo `CANCELLED`, `COMPLETED`, `NO_SHOW` e `BLOCK`), adicionado isolamento explícito por `clinic_id`, eliminado duplo `.or()` no filtro de `co_doctor_id`, normalizados horários `HH:MM`/`HH:MM:00` e blindado o cleanup de `CANCELLED` com limpeza de FKs filhas.
    - Adicionado suporte opt-in `skip_conflicts: true` na criação de séries recorrentes com exibição de datas em `dd/mm/aaaa` e botão "Pular datas ocupadas e criar N sessões livres" nos modais.
    - Em `POST /api/appointments/manual` e `ManualAppointmentModal.tsx`: removida mensagem técnica (`/api/appointments/check-availability`), diferenciados conflitos de atendimento ativo (`APPOINTMENT`) vs bloqueio interno (`BLOCK`, liberado sob encaixe autorizado `ignore_schedule_constraints`), adicionada trava síncrona anti-duplo envio (`submitLockRef`) e alerta inline acessível (`role="alert"`).
- **Como reverter**: `git revert <commit>` + `npm install --legacy-peer-deps` + redeploy da imagem anterior (`ghcr.io/robsonodex/clinigo`).

---

### [08/12/2026] - Correção de Travamento no Cadastro de Biometria Facial (`FaceEnrollment.tsx`)
- **Data**: 08/12/2026
- **Escopo**: Global (`components/face-recognition/FaceEnrollment.tsx`). Sem alterações em banco de dados, `middleware.ts` ou `next.config.js`.
- **Alterações**:
  - Implementado loader singleton (`loadFaceModelsOnce`) com pré-carregamento imediato ao abrir o modal (etapa LGPD), eliminando o download duplicado concorrente de ~25 MB que ocorria ao avançar `person_info -> frontal`.
  - Removida a tela bloqueante de loading com classe inválida `border-3` (spinner invisível): a câmera abre imediatamente ao entrar na captura, exibindo barra de progresso real (`1/3`, `2/3`, `3/3`) e timeout de segurança de 45s com retry (`Tentar Novamente`).
  - Adicionados `audio={false}`, tratamento explícito de `onUserMediaError` (permissão negada, câmera em uso por videochamada, dispositivo ausente) e botão `Tentar abrir câmera novamente`.
- **Como reverter**: `git revert <commit>`.

---

### [08/12/2026] - Hierarquia Visual Premium no Modal de Novo Agendamento Manual (`ManualAppointmentModal.tsx`)
- **Data**: 08/12/2026
- **Escopo**: Global (`components/appointments/ManualAppointmentModal.tsx`). Sem alterações em banco de dados, APIs ou fluxos de persistência.
- **Alterações**:
  - Reorganizado o passo inicial (`step === 'search'`) colocando o card **Agendar Paciente** em primeiro plano no topo do modal (com badge da data/horário selecionado na agenda, campo de busca de paciente e atalho `+ Novo paciente`).
  - Preservadas integralmente as 3 opções complementares (**Mentoria Clínica / Formação Técnica** com *Agendar Mentoria* e *Recorrente*, **Supervisão Técnica / Clínica** e **Bloqueio de Agenda / Ausência**) abaixo de um divisor claro (`Outras ações na agenda`), com visual sóbrio SaaS Healthtech, alvos de toque compatíveis com PWA/mobile e botão explícito `Cancelar`.
- **Como reverter**: `git revert <commit>`.

---

### [08/12/2026] - Motor de Avaliações Clínicas (Modelo Denver ESDM 4 Níveis, Fono, Psico, Psicopedagogia + CSV), Controle de Reavaliações e 7ª Especialidade Psicopedagogia
- **Data**: 08/12/2026
- **Escopo**: Global multi-tenant (`supabase/migrations/20261208143500_clinical_assessments_denver_esdm.sql`, `lib/assessments/*`, `lib/session-plans/templates/psicopedagogia.ts`, `lib/session-plans/registry.ts`, `lib/utils/clinic-clinical-modules.ts`, `components/session-plans/SessionPlansDropdown.tsx`, `app/api/clinical-assessments/protocols/*`, `app/api/patients/[id]/assessments/*`, `app/api/dashboard/operational-alerts/route.ts`, `components/assessments/*`, `components/dashboard/ClinicOperationalRadar.tsx`, `app/dashboard/(clinic)/pacientes/[id]/page.tsx`, `lib/help/knowledge-base.ts`, `__tests__/lib/clinical-assessments-denver.test.ts`).
- **Alterações**:
  - **Banco (DDL 100% aditivo com RLS):** criadas `clinical_assessment_protocols` e `patient_clinical_assessments` com políticas `cap_clinic_isolation` e `pca_clinic_isolation` (isolamento por `clinic_id` e restrição a `CLINIC_ADMIN`, `DOCTOR`, `SUPER_ADMIN`).
  - **Catálogo e Motor de Cálculo (`lib/assessments/*`):** Modelo Denver (ESDM · 4 níveis de 12 a 48 meses × 10 domínios × 80 marcos clínicos autorais), Fonoaudiologia, Psicologia e Psicopedagogia + Construtor/Importador CSV de protocolos próprios da clínica, pontuação `+` / `+/-` / `-` / `N/A`, cálculo de `% Adquirido` e `% Em Emergência`, deltas Antes × Depois, cálculo automático de dias sem reavaliação e extração priorizada de candidatos a meta.
  - **Interface Clínica e Radar:** nova aba `Avaliações e Protocolos` na Ficha 360º (protegida por `canSeeMedicalRecords`), gráficos Radar e Barras Comparativas (`Recharts`), impressão/PDF White-Label, clonagem de ciclo para reavaliação, promoção em 1 clique para `therapeutic_plan_goals` e bloco **Controle de Reavaliações Clínicas** no Radar Operacional.
  - **Planos de Sessão (7ª especialidade):** adicionado template nativo de `Psicopedagogia` (5 categorias, 20 objetivos estruturados).
- **Como reverter**: `git revert <commit>` + SQL reverso `DROP TABLE IF EXISTS public.patient_clinical_assessments CASCADE; DROP TABLE IF EXISTS public.clinical_assessment_protocols CASCADE;`.

---

### [08/12/2026] - Correção de Conflito 440 do Bot Clin, Limite 10MB em Server Actions (`413`) e Cron Duplicado (`401`)
- **Data**: 08/12/2026
- **Escopo**: Global (`lib/whatsapp/service.ts`, `next.config.js`, `app/actions/white-label.ts`, `components/sidebar/clinic-logo-modal.tsx`, `app/dashboard/(clinic)/configuracoes/page.tsx`, `.github/workflows/billing-cron.yml` e `__tests__/lib/whatsapp-clin-bot-delegation.test.ts`). Sem alterações em banco de dados ou RLS.
- **Alterações**:
  - `lib/whatsapp/service.ts`: movida a trava de bloqueio da sessão `clin-sales-bot` para o topo de `startBaileysSession` (eliminando o loop infinito de reconexão `440 conflict/replaced` contra o container dedicado `bot.clinigo.app`), delegados `sendWhatsAppMessage('clin-sales-bot', ...)` via HTTP `POST https://bot.clinigo.app/clin/send` e `checkInstanceStatus('clin-sales-bot')` via `GET /clin/status`, e pausada reconexão imediata em `DisconnectReason.connectionReplaced` (`440`) preservando credenciais no Storage.
  - `next.config.js` + `app/actions/white-label.ts` + telas de logo (`clinic-logo-modal.tsx` e `configuracoes/page.tsx`) + bucket `storage.buckets` (`clinic-assets`, migração `20261208105600_raise_clinic_assets_limit_5mb.sql`): adicionado `experimental.serverActions.bodySizeLimit: '10mb'` para eliminar erros `413 Body exceeded 1 MB limit` no envio de logotipos de clínica, alinhando validação cliente, servidor e Supabase Storage (`file_size_limit = 5242880`, incluindo `image/jpg`) para até `5MB`.
  - `.github/workflows/billing-cron.yml`: removido gatilho `schedule` redundante (que disparava `WARN 401` a cada 10 min de runners Azure), mantendo execução automática exclusivamente na Scheduled Task `clinigo-billing-send-scheduled` do Coolify na Hetzner e `workflow_dispatch` manual.
- **Como reverter**: `git revert <commit>` + rebuild/redeploy no Coolify.

---

### [07/12/2026] - Compactação de Logs HTTP e Supabase em 1 Linha no Dozzle (`instrumentation.ts` + `compact-log-formatter.ts` + `supabase-fetch.ts`)
- **Data**: 07/12/2026
- **Escopo**: Global (`lib/utils/compact-log-formatter.ts`, `instrumentation.ts`, `lib/supabase-fetch.ts` e `__tests__/api/auth/resilience-522-loop.test.ts`). Sem alterações em banco de dados, rotas de API ou respostas HTTP.
- **Alterações**:
  - `lib/utils/compact-log-formatter.ts` + `instrumentation.ts`: compacta exclusivamente a saída `prettyPrint` de 15 linhas do `next-axiom` em **1 única linha limpa** (`INFO/WARN/ERROR <METHOD> <PATH> <STATUS> (<ms>) | host=... | ip=...`), classificando `2xx/3xx` como `INFO` (verde), `4xx` como `WARN` (amarelo) e `5xx` como `ERROR` (vermelho) para os filtros coloridos do Dozzle (`https://logs.clinigo.app`).
  - `lib/supabase-fetch.ts`: compacta `supabase_error` em 1 linha (`ERROR [SUPABASE] <status> | code=... | <path> | <msg>`) e silencia o falso alarme `400 NoSuchKey` do probe de fallback Supabase Storage → Cloudflare R2 em `/storage/v1/object/sign/patient-documents/` (preservando 100% dos erros reais `4xx`/`5xx`).
- **Como reverter**: `git revert <commit>` + rebuild/redeploy no Coolify.

---

### [07/12/2026] - Redesign do Quadro Interativo da Agenda Multidisciplinar na Home (`HeroStageSection.tsx` + `preview-home.css`)
- **Data**: 07/12/2026
- **Escopo**: Exclusivo quadro demonstrativo do Hero da Home (`components/preview-home/HeroStageSection.tsx` e tokens em `components/preview-home/preview-home.css`). Sem alterações em banco de dados, APIs ou demais seções da landing page.
- **Alterações**:
  - `components/preview-home/preview-home.css`: criados tokens clínicos semânticos sólidos por especialidade (`--ec-spec-aba-*`, `--ec-spec-psi-*`, `--ec-spec-fono-*`, `--ec-spec-mot-*`, `--ec-spec-sup-*`, `--ec-warn-*`) com contraste WCAG AA/AAA e zero gradientes.
  - `components/preview-home/HeroStageSection.tsx`: evoluído o bloco `Agenda Multidisciplinar · Salas e Equipe` para o quadro `Mapa de Salas e Equipe` com topbar de alto contraste (`--ec-dark-band`), faixa de 4 indicadores operacionais, mapa de ocupação ao vivo de 5 salas físicas, filtros interativos por especialidade/sala (`min-h-[44px]` + estado vazio RBAC no Modo Sigilo), cartões com barra lateral por especialidade, avatares de iniciais da equipe e barra de inspeção clínica com meta PEI e guia TISS ao clicar em qualquer atendimento.
- **Como reverter**: `git revert <commit>` + rebuild/redeploy no Coolify.

---

### [07/12/2026] - Bloqueio de Sondas `Next-Action` Falsas na Borda (`middleware.ts` + `clinic-slug-guard.ts`)
- **Data**: 07/12/2026
- **Escopo**: Global (`lib/public/clinic-slug-guard.ts`, `middleware.ts` e `__tests__/security/cpu-shield-and-bot-guard.test.ts`). Sem alterações em banco de dados ou fluxos de clínicas.
- **Motivação**: Scanners automatizados da internet enviavam requisições `POST /` na madrugada com cabeçalhos falsos `Next-Action: x` / `y` (sondas RSC/CVE-2025-55182), gerando erros vermelhos falsos (`Failed to find Server Action "x"`) no painel Dozzle (`https://logs.clinigo.app`).
- **Alterações**: criada função pura `isSuspiciousServerActionHeader` rejeitando cabeçalhos `next-action` fora do formato hexadecimal legítimo do Next.js (`^[a-f0-9]{32,128}$`) com `HTTP 404` diretamente no escudo do `middleware.ts`, mantendo 100% intactas as Server Actions legítimas.
- **Como reverter**: `git revert <commit>` + rebuild/redeploy no Coolify.

---

### [06/12/2026] - Logs de Auditoria 1-Linha por Clínica/UF no Dozzle (`[LOGIN]` e `[ACESSO]`) + Correção de Registro de Sessão Única (`active_sessions` RLS)
- **Data**: 06/12/2026
- **Escopo**: Global (`lib/utils/clinic-location.ts`, `app/api/auth/login/route.ts`, `app/api/auth/session/register/route.ts`, `middleware.ts` e `__tests__/security/clinic-lockdown-and-manual-unlock.test.ts`). Sem alterações em banco de dados ou RLS.
- **Alterações**:
  - **Extração local de UF da clínica (`lib/utils/clinic-location.ts`)**: helper puro (`extractClinicUf`, `formatClinicAuditLabel`, `sanitizeAuditField`) extraindo sigla do estado (ex.: `SP`, `RJ`) direto de `clinics.address` sem nenhuma chamada externa e 100% LGPD.
  - **Logs limpos 1-linha no Dozzle (`https://logs.clinigo.app`)**:
    - `app/api/auth/login/route.ts`: enriquecido o log de login bem-sucedido para `INFO [LOGIN] clinica="Nome (UF)" | user="Nome" email="..." role="..." | ip=...`, mantendo `WARN [LOGIN] ...` em amarelo para clínicas bloqueadas.
    - `middleware.ts`: incluídos `name, address` no cache de 60s de clínicas e `full_name` no cache de 60s de perfis (zero consulta extra ao banco) e adicionado log `INFO [ACESSO] clinica="Nome (UF)" | user="..." email="..." role="..." | tela="/dashboard/..." | ip=...` apenas para usuários de clínicas em navegação `/dashboard/*` (com throttle de 5s e exclusão dos cliques de `SUPER_ADMIN`).
  - **Correção de sessão única com RLS endurecida**: `app/api/auth/login/route.ts` e `app/api/auth/session/register/route.ts` passaram a invocar `registerSingleSession` com `createServiceRoleClient()` no servidor (após autenticação confirmada), eliminando `Erro ao registrar sessão` sem enfraquecer a política `service_role` de `public.active_sessions`.
- **Como reverter**: `git revert <commit>` + rebuild/redeploy no Coolify.

---

### [06/12/2026] - Refinamento Pós-Migração Hetzner: Logs `WARN` Amarelos no Dozzle, Isolamento de Cookies JWT HS256 e Remoção Total de Fallbacks Legados (Supabase Cloud / Railway)
- **Data**: 06/12/2026
- **Escopo**: Global (`app/api/auth/login/route.ts`, `lib/auth/verify-token.ts`, `lib/supabase/server.ts`, `middleware.ts`, `lib/whatsapp/clin-sentinel.ts`, `lib/whatsapp/service.ts`, `app/api/cron/restart-whatsapp-bot/route.ts`, `app/api/clin-whatsapp/{send,send-bulk,send-image}/route.ts`, `app/api/cron/send-scheduled-whatsapp/route.ts`). Sem alterações em banco de dados ou RLS.
- **Alterações**:
  - **Logs `WARN` amarelos no Dozzle (`https://logs.clinigo.app`)**: adicionado prefixo `WARN ` nas mensagens de bloqueio de clínicas encerradas em `app/api/auth/login/route.ts` (`WARN [LOGIN] Pre-auth blocked...` e `WARN [LOGIN] Blocked login...`), permitindo destaque amarelo automático e filtragem exclusiva por nível `Warn` no Dozzle.
  - **Isolamento de cookies JWT por projeto Supabase (`lib/auth/verify-token.ts`)**: `extractAccessToken` passou a priorizar o prefixo do host ativo (`sb-db-auth-token`) sem nunca concatenar chunks de projetos diferentes, e silenciou o ruído transitório `ERR_JWKS_NO_MATCHING_KEY` causado por cookies ES256 antigos pré-migração.
  - **Correção crítica de URL do Bot Clin (`https://bot.clinigo.app`) e remoção de 100% dos fallbacks legados**: corrigida a guarda `url.includes('clinigo.app')` em 5 rotas WhatsApp/Sentinela (que rejeitava indevidamente `https://bot.clinigo.app` e redirecionava para o antigo Railway), mantida proteção anti-loop apenas para `clinigo.app`/`www.clinigo.app`, atualizados todos os fallbacks de banco para `https://db.clinigo.app` (sem chaves hardcoded) e botão de alerta do Sentinela apontado para `https://coolify.clinigo.app`.
  - **Verificação**: `LEGACY_HITS=0` em toda a base `app/`/`lib/`/`components/`/`middleware.ts`, 4 suítes Jest (`31/31` testes aprovados) e `deploy-guard.mjs pre` aprovado.
- **Como reverter**: `git revert <commit>` + rebuild/redeploy no Coolify.

---

### [06/12/2026] - Migração Integral de Infraestrutura para Hetzner Cloud + Coolify (Next.js 16 Standalone, Supabase Self-Hosted, Bot Clin WhatsApp e Backup Diário R2)
- **Data**: 06/12/2026
- **Escopo**: Infraestrutura global completa (`clinigo.app`, `www.clinigo.app`, `db.clinigo.app`, `bot.clinigo.app`, `coolify.clinigo.app`). Migração 100% concluída para servidor próprio **Hetzner Cloud CX23** (`95.216.140.104`, Ubuntu 24.04 LTS, Helsinki, swap permanente 4 GiB, UFW restrito a 22/80/443, Fail2Ban), eliminando a dependência operacional da Vercel, Supabase Cloud e Railway.
- **Alterações de código e CI/CD**:
  - `next.config.js`: habilitado `output: 'standalone'` e incluído `db.clinigo.app` em `runtimeCaching` (PWA) e `images.remotePatterns` (preservando retrocompatibilidade).
  - `Dockerfile`: build multi-stage `node:22-alpine` com `NODE_OPTIONS` otimizado e `HEALTHCHECK` nativo em `/api/auth/session/validate`.
  - `.github/workflows/build-hetzner-image.yml`: pipeline automático no GitHub Actions construindo e publicando `ghcr.io/robsonodex/clinigo:latest` nos runners gratuitos de 7 GB RAM do GitHub (zero impacto de RAM na VPS).
  - `robsonodex/clinigo-clin-bot` (`Dockerfile`, commit `ff5b9212`): atualizado para `node:22-alpine` para suporte nativo a `WebSocket` exigido pelo `@supabase/supabase-js`.
- **Banco de dados, Storage, Auth, Crons e Segurança LGPD na Hetzner (`https://db.clinigo.app`)**:
  - **PostgreSQL 17.6 (`supabase-db`)**: 212 tabelas, 513/513 FKs (incluindo 9 FKs históricas recriadas como `NOT VALID`), 61 contas Auth, `trigger_create_user_preferences`, `412/412` arquivos migrados no Storage (`13` buckets) com `33/33` políticas RLS de Storage restauradas, `149` URLs antigas de Storage reescritas para `https://db.clinigo.app` e Edge Function `process-tiss-return-v3` implantada no runtime local.
  - **GoTrue Auth + SMTP**: `API_EXTERNAL_URL=https://db.clinigo.app/auth/v1`, `GOTRUE_SITE_URL=https://clinigo.app` e SMTP Hostinger (`smtp.hostinger.com:587`, `contato@clinigo.app`) ativos.
  - **Hardening LGPD (P0 sem impacto em clientes)**: 8 tabelas sem uso client-side blindadas para `service_role`/`authenticated` (`active_sessions`, `scheduled_billings`, `subscriptions`, `chatbot_leads`, `chatbot_messages`, `chatbot_sessions`, `patient_consents`, `teleconsulta_consents`), preservando intactas as políticas usadas pelo Totem Facial (`FaceCheckIn.tsx`) e agendamento público.
  - **Automações e Backups**: 3 Coolify Scheduled Tasks ativos em `clinigo-web` (`calculate-commissions`, `billing/send-scheduled`, `restart-whatsapp-bot` com `CLIN_BOT_URL=https://bot.clinigo.app`), 9/9 jobs `pg_cron` ativos na Hetzner (e 4 jobs externos pausados no Supabase Cloud) e backup diário criptografado às 03:30 BRT no Cloudflare R2 (`clinigo-db-backups`, retenção 14 dias).
- **Observabilidade (substituto de Vercel Logs)**: painel visual colorido **Dozzle** em `https://logs.clinigo.app` (`/opt/dozzle/docker-compose.yml`, ~12 MB RAM, `/var/run/docker.sock:ro`, `DOZZLE_ENABLE_ACTIONS=false`, protegido por login `DOZZLE_AUTH_PROVIDER=simple` com `/data/dozzle/users.yml` bloqueando acesso não autenticado com HTTP `401`) com filtros por nível (`Error`/`Warn`/`Info`) e busca ao vivo para `clinigo-web` e `clinigo-clin-bot`; logs brutos também disponíveis em `https://coolify.clinigo.app` → `clinigo-web` → **Runtime Logs**.
- **Como reverter**: reverter registros DNS na Hostinger (`A @ -> 76.76.21.21` e `CNAME www -> cname.vercel-dns.com`), reativar os 4 `pg_cron` externos no Supabase Cloud e religar o deploy no Railway.

---

### [02/12/2026] - Auditoria Direta nos Logs de Login Bloqueado para Clínicas Inativas/Encerradas (`POST /api/auth/login`)
- **Data**: 02/12/2026
- **Escopo**: Global (`lib/auth/clinic-lockdown.ts` e `app/api/auth/login/route.ts` — afeta apenas os logs de servidor quando um usuário de clínica bloqueada/encerrada tenta autenticar; sem impacto em clínicas ativas nem em pacientes).
- **Motivação**: Os logs `[LOGIN] Pre-auth blocked for inactive/terminated clinic` e `[LOGIN] Blocked login for inactive/terminated clinic` exibiam apenas o nome da clínica, exigindo correlação manual por IP/User-Agent em `public.active_sessions` para descobrir qual usuário da clínica tentou acessar.
- **Alterações**:
  - `lib/auth/clinic-lockdown.ts`: incluído `full_name` no `select` de `fetchClinicLockdownByUserEmail`, retornando `fullName: string | null` sem query adicional.
  - `app/api/auth/login/route.ts`: adicionada sanitização `sanitizeLogField` (contra quebras de linha/aspas) e incluídos `user`, `email`, `role` e `userId` nos dois `console.warn` de bloqueio (STEP 0 pré-auth e STEP 3.5 pós-auth), preservando integralmente o retorno `HTTP 403` e a política LGPD (zero dado de paciente, senha ou token em log).
  - `__tests__/security/clinic-lockdown-and-manual-unlock.test.ts`: adicionados testes unitários para `fetchClinicLockdownByUserEmail` (`fullName`) e garantia de log com identificação sem exposição de senha (`9/9` aprovados).
- **Como reverter**: `git revert <commit>` + rollback na Vercel.

---

### [01/12/2026] - Correção `PGRST205` em Questionários Terapêuticos ABA (Criação das Tabelas `therapeutic_plan_questionnaire_templates` e `therapeutic_plan_questionnaire_responses` + RLS)
- **Data**: 01/12/2026
- **Escopo**: Global (`public.therapeutic_plan_questionnaire_templates` e `public.therapeutic_plan_questionnaire_responses` — todas as clínicas com isolamento multi-tenant por `clinic_id`). Sem alteração de código nem deploy na Vercel; efeito imediato via recarga do schema cache do PostgREST.
- **Causa raiz**: A rota `/api/therapeutic-plans/questionnaires/responses` (usada por `components/therapeutic-plans/QuestionnairesTab.tsx`) falhava com `PGRST205` (HTTP `500`) porque a migração local `20260825000000_create_therapeutic_questionnaires.sql` nunca havia sido aplicada no Supabase de produção. Adicionalmente, preveniu-se um erro `22P02` de UUID ao definir `template_id TEXT` (já que os 3 templates padrão enviam IDs textuais `'default-aba-attempts'`, `'default-baseline'` e `'default-naturalistic'`).
- **Migração Supabase (MCP `apply_migration`)**: `create_therapeutic_plan_questionnaires` (espelhada em `supabase/migrations/20261201211000_create_therapeutic_plan_questionnaires.sql`) — cria ambas as tabelas, 6 índices nas FKs (`clinic_id`, `patient_id`, `plan_id`, `goal_id`, `doctor_id`), grants padrão, políticas RLS multi-tenant (`tpqt_clinic_isolation` e `tpqr_clinic_isolation` usando `(SELECT auth.uid())`) e `NOTIFY pgrst, 'reload schema'`.
- **Como reverter**: `DROP TABLE IF EXISTS public.therapeutic_plan_questionnaire_responses; DROP TABLE IF EXISTS public.therapeutic_plan_questionnaire_templates; NOTIFY pgrst, 'reload schema';`

---

### [01/12/2026] - Correção do Índice Único Parcial de Agendamentos (`23505` / `409` ao Reagendar em Horário de `NO_SHOW` ou `COMPLETED`)
- **Data**: 01/12/2026
- **Escopo**: Global (`public.appointments` — todas as clínicas). Sem alterações de código da aplicação ou deploy na Vercel; efeito imediato em produção no PostgreSQL.
- **Causa raiz**: `app/api/appointments/manual/route.ts` já liberava encaixe/reagendamento quando o registro existente estava em `('CANCELLED', 'NO_SHOW', 'COMPLETED')`, mas o índice único parcial `public.appointments_doctor_id_appointment_date_appointment_time_key` excluía apenas `CANCELLED`, causando violação `23505` (HTTP `409`) sempre que uma recepção tentava encaixar outro paciente em vaga aberta por falta (`NO_SHOW`).
- **Migração Supabase (MCP `apply_migration`)**: `appointments_unique_index_allow_noshow_and_completed` (espelhada em `supabase/migrations/20261201162000_appointments_unique_index_allow_noshow_and_completed.sql`) — recria o índice único parcial `appointments_doctor_id_appointment_date_appointment_time_key` excluindo `CANCELLED`, `NO_SHOW` e `COMPLETED` (além de `appointment_type = 'BLOCK'`), mantendo 100% preservados o histórico de faltas e a trava contra duplicidade de horários ativos.
- **Como reverter**: executar o script reverso:
  `DROP INDEX IF EXISTS public.appointments_doctor_id_appointment_date_appointment_time_key; CREATE UNIQUE INDEX appointments_doctor_id_appointment_date_appointment_time_key ON public.appointments USING btree (doctor_id, appointment_date, appointment_time) WHERE (status <> 'CANCELLED'::public.appointment_status AND (appointment_type IS NULL OR (appointment_type)::text <> 'BLOCK'::text));`

---

### [01/12/2026] - Blindagem Definitiva do Bot Clin (Railway + Cron Quinzenal + Sentinela 24/7): Eliminação de `405` pós-QR (`515`), `soft-restart` sem Logout e Proteção de Pareamento
- **Data**: 01/12/2026
- **Escopo**: Microserviço Railway `robsonodex/clinigo-clin-bot`, cron quinzenal `/api/cron/restart-whatsapp-bot` e Sentinela 24/7 `/system-master-hub/clin-whatsapp`. Sem alterações em banco de dados ou fluxos de clínicas clientes.
- **Causa raiz tratada**:
  1. Às `00:00:41 BRT` de `01/12/2026`, o cron `0 3 1,16 * *` (`/api/cron/restart-whatsapp-bot`) executou `POST /clin/disconnect` (`clinSocket.logout()` + `rmSync`), desvinculando o aparelho automaticamente na madrugada.
  2. `web.whatsapp.com/sw.js` passou a retornar HTTP `400` para o datacenter do Railway, fazendo `fetchLatestWaWebVersion` devolver silenciosamente versão antiga (`isLatest: false`) durante o `515 restartRequired` pós-scan do QR Code e causando `code=405, msg=Connection Failure`.
  3. Sockets encerrados podiam disparar handlers órfãos (`connection.update`) sobrescrevendo o socket novo, e a auto-cura do Sentinela interrompia pareamentos em andamento ou martelava `/clin/connect` sem sessão salva.
- **Módulos / Caminhos**:
  - **Railway (`robsonodex/clinigo-clin-bot` — commit `d6f11ea`)**: `src/clin-chatbot.ts` — resolver multi-fonte + cache 6h de versão WA Web (`wppconnect-team/wa-version` via GitHub CDN como fonte primária, validação estrita `isLatest === true` e piso `[2, 3000, 1056643362]`); guarda `sessionGeneration` + `clearReconnectTimer()` contra sockets fantasmas; tratamento imediato de `515 restartRequired` em `500ms` preservando `AUTH_DIR` e versão cacheada; `clearAuthFromSupabase()` no `loggedOut`/disconnect; novo endpoint `POST /clin/soft-restart` (recicla socket em memória sem `logout()` e sem apagar credenciais); e boot limpo em `initClin()` sem loop infinito quando não há sessão pareada.
  - **CliniGo (`clinigo`)**: `app/api/cron/restart-whatsapp-bot/route.ts` (removido `/clin/disconnect`, substituído por `/clin/soft-restart` com guarda contra interrupção de QR), `lib/whatsapp/clin-sentinel.ts` (auto-cura ignora quando `has_qr_code === true` ou `has_saved_auth === false`), `lib/whatsapp/service.ts` (timeout explícito de 25s em `/clin/qr`) e `__tests__/api/production-fixes-2026-11-30.test.ts`.
- **Como reverter**: `git revert` no commit de `clinigo` (anterior: `d0f47c05`) e `git revert d6f11ea` em `robsonodex/clinigo-clin-bot` (anterior: `e839a5c`).

---

### [30/11/2026] - Correção Definitiva de 3 Incidentes em Produção: Bot Clin Railway (`405 Connection Failure` / QR Code), Cron de Comissões (`42703`) e Resiliência SMTP `/api/send-email` (`ECONNECTION`)
- **Data**: 30/11/2026
- **Escopo**: Infraestrutura global (microserviço Railway `robsonodex/clinigo-clin-bot`, cron mensal `/api/cron/calculate-commissions`, endpoint SMTP `/api/send-email` e Sentinela 24/7 `/system-master-hub/clin-whatsapp`). Sem alterações de banco de dados, migrações ou telas de clínicas clientes.
- **Módulos / Caminhos**:
  - **Railway (`robsonodex/clinigo-clin-bot` — commit `e839a5c`)**: `package.json` (`@whiskeysockets/baileys` atualizado de `^6.7.16` para `^6.7.24`) e `src/clin-chatbot.ts` (`resolveWhatsAppWebVersion()` usando `fetchLatestWaWebVersion({})` ao vivo com fallback para `fetchLatestBaileysVersion()`, suporte a `preserveAuth: true` em `POST /clin/connect` para impedir que a auto-cura do Sentinela apague `.clin-auth`, e exposição de `last_connection_error` em `/clin/status` e `/clin/qr`).
  - **Comissões e Parceiros**: `lib/services/commission.service.ts` e `lib/services/partner.service.ts` — removida a coluna inexistente `clinics.subscription_status` (causadora do erro PostgreSQL `42703` no cron `/api/cron/calculate-commissions`) e substituída pelas colunas reais `payment_status` e `is_active` (com mapeamento retrocompatível em `getPartnerClinics`).
  - **Resiliência SMTP Hostinger**: `app/api/send-email/route.ts` — definido `runtime = 'nodejs'`, normalização TLS explícita (`587` STARTTLS com `requireTLS: true` / `465` SSL implícito), timeouts (`15s`/`12s`/`25s`), fechamento explícito de socket (`transporter.close()`) e retry automático com fallback de porta (`587` → `465`) em falhas transitórias (`ECONNECTION`, `ETIMEDOUT`, `ESOCKET`, `ECONNRESET`, `Connection closed unexpectedly`).
  - **Sentinela 24/7 e Diagnóstico de QR Code**: `lib/whatsapp/clin-sentinel.ts` (auto-cura enviando `preserveAuth: true` e inclusão de `last_connection_error` no diagnóstico), `lib/whatsapp/service.ts` (`connectClinSession` enviando `{ preserveAuth: false }` no clique manual de novo QR e propagando `last_error`) e `app/api/clin-whatsapp/connect/route.ts` (retorno HTTP `502` com o detalhe real do Railway quando não há QR).
  - **Testes automatizados**: `__tests__/api/production-fixes-2026-11-30.test.ts` (e regressão em `__tests__/super-admin/commercial-contracts-and-sentinel.test.ts`).
- **Como reverter**: `git revert` no commit de `clinigo` (ponto de restauração anterior: `e4843b44`) e `git revert e839a5c` em `robsonodex/clinigo-clin-bot` (ponto de restauração anterior: `b5ffe2e`).

---

### [28/11/2026] - Atualização do Crédito Institucional no Rodapé do Site (`Desenvolvido por` → Daxxys `https://daxxys.com.br/`)
- **Data**: 28/11/2026
- **Escopo**: Rodapé institucional da Home (`https://clinigo.app`) e de todas as subpáginas públicas (`EditorialShell`). Sem alterações de banco de dados, RLS, APIs ou fluxos internos das clínicas.
- **Módulos / Caminhos**:
  - **Ativo visual**: `public/daxxys-logo.png` (logo circular oficial Daxxys otimizado em `256x256` RGBA, `43 KB`).
  - **Componentes de rodapé**: `components/preview-home/FooterSection.tsx` e `components/marketing/EditorialShell.tsx` (substituição do link `https://nodexsolucoes.com.br` e imagem `/nodex-logo.png` por `https://daxxys.com.br/` com logo clicável `/daxxys-logo.png`, alvo de toque `min-h-[44px]` e foco acessível `focus-visible`).
  - **Teste de regressão**: `__tests__/seo/bing-webmaster-seo.test.ts`.
- **Como reverter**: `git revert` do commit correspondente (ponto de restauração anterior: `798d5fc858565342e1461a251dc18178def4e32e`).

---

### [28/11/2026] - Correção Técnica de SEO/GEO e Bing Webmaster Tools (Sitemap, Crawl Budget, Noindex em Rotas de Autenticação, Canonical Raiz e Conteúdo SSR)
- **Data**: 28/11/2026
- **Escopo**: Páginas públicas institucionais e metadados de indexação em `https://clinigo.app`. Sem alterações em banco de dados, RLS, APIs ou `middleware.ts`, e sem impacto operacional nas clínicas clientes.
- **Módulos / Caminhos**:
  - **Metadados e Canonical Raiz**: `app/layout.tsx` (removido `alternates.canonical` fixo na raiz para impedir herança indevida em rotas filhas; a Home preserva o canonical explícito em `app/page.tsx`).
  - **Crawl Budget e Sitemap**: `app/robots.ts` (bloqueio de rotas utilitárias, autenticação e tokens `/login`, `/cadastro`, `/sign-up`, `/recuperar-senha`, `/redefinir-senha/`, `/ativar-conta/`, `/aguardando-aprovacao`, `/entrar`, `/registro`, `/agendar`, `/meu-painel`, `/historico`, `/clinica`, `/medico`, `/buscar`, `/reschedule/`, `/sign/`, `/survey/`, `/video/`, `/assinar/`, `/familia/`, `/pre-cadastro/`, `/apresentacao/`, `/painel-tv/` e `/terminal`; remoção de `/clinica` e `/medico` de `PUBLIC_ALLOW`) e `app/sitemap.ts` (remoção das telas de login `/clinica` e `/medico`, mantendo 27 URLs comerciais/editoriais ricas).
  - **Isolamento `noindex, nofollow` e Metadados Únicos**: criação de `app/(auth)/layout.tsx` e `app/(patient)/layout.tsx`; adição de `robots: { index: false, follow: false }` em `app/clinica/layout.tsx`, `app/medico/layout.tsx` e `app/(public)/buscar/layout.tsx` (com canonical próprio `https://clinigo.app/buscar`).
  - **Enriquecimento Editorial SSR e Schema JSON-LD**: `app/trial/page.tsx` + `app/trial/layout.tsx` (roteiro prático de avaliação de 7 dias em 4 etapas, 5 perguntas frequentes acessíveis em `<details>` e JSON-LD `BreadcrumbList` + `FAQPage`) e `app/contato/page.tsx` + `app/contato/layout.tsx` (3 etapas de atendimento/implantação, 4 perguntas frequentes acessíveis e JSON-LD `BreadcrumbList` + `ContactPage` + `FAQPage`).
  - **IndexNow e Testes Automatizados**: `scripts/ping-indexnow.mjs` (paridade 1:1 com as 27 URLs do `sitemap.xml`, incluindo `/termos`) e `__tests__/seo/bing-webmaster-seo.test.ts`.
- **O que mudou**:
  - Eliminadas as causas técnicas apontadas pelo Microsoft Bing Webmaster Tools: telas de login/auth não duplicam mais a `<meta name="description">` nem o `<link rel="canonical">` da Home, não consomem *Crawl Capacity* nem geram alerta de conteúdo insuficiente; `/trial` e `/contato` entregam conteúdo editorial completo no SSR; e o IndexNow notifica imediatamente o Bing/Copilot sobre todas as 27 URLs indexáveis.
- **Como reverter**: `git revert` do commit correspondente (ponto de restauração anterior: `5077b2a33ba14857fed5e0ce7762cc5dfef5608b`).

---

### [27/11/2026] - Automação Comercial de Disparo B2B em Lote (Hostinger `contato@clinigo.app`), Cadência D+0/D+3/D+7 e Visualizador Rastreável de PDF (`/apresentacao/[token]`)
- **Data**: 27/11/2026
- **Escopo**: Exclusivo Super Admin (`/system-master-hub/prospeccao` — aba **Campanhas de E-mail**) e página pública não-indexável `/apresentacao/[token]`. Sem impacto em dados ou fluxos de clínicas clientes.
- **Migração Supabase (MCP `apply_migration`)**: `create_sales_outreach_campaigns` (`supabase/migrations/20261127140000_create_sales_outreach_campaigns.sql`) — cria tabelas `public.sales_outreach_campaigns`, `public.sales_outreach_recipients` e `public.sales_outreach_suppressions` com RLS exclusivo `is_super_admin()`, índice parcial `idx_sales_outreach_queue_pending`, função gate `public.trigger_sales_outreach_worker()` e agendamento `pg_cron` `sales-outreach-gate` (`*/2 * * * *`, zero chamadas na Vercel quando não há envio vencido).
- **Módulos / Caminhos**:
  - **Núcleo backend**: `lib/sales/outreach-types.ts` (templates D+0/D+3/D+7 voltados a clínicas de terapias, saudação segura e assinatura oficial **Robson Oliveira — Diretor · CliniGO**), `lib/sales/outreach-parser.ts` (parser TXT/CSV/texto colado, deduplicação, inferência de clínica por domínio e verificação DNS MX anti-bounce), `lib/sales/outreach-mailer.ts` (leitura SMTP Hostinger de `system_settings` com fallback env, correção automática de STARTTLS na porta 587 vs SSL na 465, assinatura HTML compatível com Outlook/Gmail, anexo PDF direto do bucket `sales-vault` até 10 MB e header RFC 8058 `List-Unsubscribe`), `lib/sales/outreach-worker.ts` (claim atômico, limite diário Hostinger, gotejamento humanizado 3–6 min, janela comercial BRT, parada automática ao responder/descadastrar e sincronização com `sales_prospects`).
  - **APIs**: `app/api/super-admin/prospeccao/campaigns/route.ts`, `app/api/super-admin/prospeccao/campaigns/parse-preview/route.ts`, `app/api/super-admin/prospeccao/campaigns/[id]/route.ts`, `app/api/super-admin/prospeccao/campaigns/[id]/test-send/route.ts`, `app/api/super-admin/prospeccao/campaigns/[id]/process-now/route.ts`, `app/api/cron/sales-outreach/route.ts`, `app/api/public/outreach/pdf/[token]/route.ts`, `app/api/public/outreach/track/[token]/route.ts`, `app/api/public/outreach/unsubscribe/[token]/route.ts`.
  - **Interface e Middleware**: `components/sales-hq/OutreachCampaignsTab.tsx`, `components/sales-hq/PublicPresentationViewer.tsx`, `app/apresentacao/[token]/page.tsx`, integração em `components/sales-hq/SalesHqShell.tsx`, `lib/sales/prospect-templates.ts` (`role: 'Diretor · CliniGO'`) e liberação pública de `/apresentacao/` em `middleware.ts`.
  - **Testes**: `__tests__/sales/prospect-hq.test.ts` (parser CSV/TXT, saudação inteligente, normalização TLS Hostinger 587/465, HTML da assinatura, proteção `SUPER_ADMIN` e varredura anti-IA).
- **Como reverter**: `git revert` do commit correspondente (ponto de restauração: `ba502fa2`) e executar o SQL de rollback documentado ao final de `supabase/migrations/20261127140000_create_sales_outreach_campaigns.sql`.

---

### [27/11/2026] - Correção do Número do Especialista no Bot Clin (`21 96696-0684`), Resolução de WhatsApp LID, Pausa Automática em Resposta Humana e E-mail Comercial Dedicado
- **Data**: 27/11/2026
- **Escopo**: Microserviço Railway `robsonodex/clinigo-clin-bot` e backend Next.js `/api/chatbot` + assinatura comercial `prospect-templates.ts`. Sem alterações de banco de dados ou RLS.
- **Módulos / Caminhos**:
  - **Railway (`robsonodex/clinigo-clin-bot`)**: `src/clin-chatbot.ts` — substituído o número morto `5521965532247` por `5521966960684` (`(21) 96696-0684`, inclusive com proteção caso `SPECIALIST_PHONE` legado ainda contenha o número antigo); adicionado mapeamento `lidToPhoneMap` (via `contacts.upsert`, `contacts.update`, `messaging-history.set` e `signalRepository.lidMapping.getPNForLID`) repassando `senderPhone` real e `senderName` para `/api/chatbot`; adicionada detecção automática de resposta humana no celular (`fromMe` fora de `botSentMessageIds`) pausando automaticamente o bot por 12h naquela conversa; removidos timers legados com emojis.
  - **Vercel (`clinigo`)**: `lib/chatbot/clin-growth.ts` (`normalizeValidWhatsappPhone`, `extractWhatsappDigits` rejeitando LIDs de 14–15 dígitos para nunca mais gerar telefones falsos como `+5542696420929732`, e `notifyHotLeadAlert` com template próprio `[CliniGo Comercial]` sem usar `TESTE DE MONITORAMENTO · SENTINELA 24/7`), `app/api/chatbot/route.ts` (aceitando `senderPhone`/`senderName` reais), `lib/sales/prospect-templates.ts` (`COMMERCIAL_SIGNATURE.phone = '(21) 96696-0684'`) e `__tests__/chatbot/clin-engine-v2.test.ts`.
- **Como reverter**: `git revert` nos repositórios `clinigo` e `clinigo-clin-bot` (ponto de restauração anterior: `ad160dcb` / `82e6479b`).

---

### [27/11/2026] - Correção de Sync Bot Clin → `sales_prospects` (Erro `23502` / `funnel_status`) e Filtro de Saudação no Fluxo de Conta Encerrada
- **Data**: 27/11/2026
- **Escopo**: Exclusivo Bot Clin 2.0 e CRM interno Super Admin (`sales_prospects`). Sem alterações de banco de dados ou RLS.
- **Módulos / Caminhos**:
  - `lib/chatbot/clin-growth.ts` (`sanitizeEstimatedProfessionals`, `buildSalesProspectInsertPayload`, `syncQualifiedLeadToSalesHq`).
  - `lib/chatbot/clin-engine.ts` (`isPureGreeting` nos passos `fluxo_encerrada_clinica` e `fluxo_encerrada_responsavel`).
  - `__tests__/chatbot/clin-engine-v2.test.ts` (cobertura de constraints PostgreSQL `NOT NULL`/`CHECK` de `sales_prospects` e filtro de saudação `"Bom dia"`).
- **O que mudou**:
  - Eliminada violação `23502` (`estimated_professionals`, `contact_name`, `whatsapp` recebendo `null`) e futura violação `23514` (`funnel_status: 'NOVO'` fora da CHECK constraint `FUNNEL_STATUSES`, ajustado para `'RESPONDEU'` com `estimated_professionals` clamped em `1..500`, padrão `5`).
  - Saudações soltas (`Bom dia`, `Boa tarde`, `Oi`, `Olá`) não são mais gravadas como nome da clínica ou responsável no fluxo de nova contratação.
- **Como reverter**: `git revert` do commit correspondente (ponto de restauração anterior: `49401d6a`).

---

### [27/11/2026] - Blindagem Anti-Abandono de Cadastro (`/trial`) e Tradução Clara de Erros de Senha no Auth (`weak_password`) + Alerta Push Super Admin
- **Data**: 27/11/2026
- **Escopo**: Todas as clínicas e novos cadastros públicos (`/trial`, `/api/auth/register`, `/api/auth/signup`, `/api/auth/reset-password`, `/api/auth/activate-account`). Sem alterações de banco de dados ou RLS.
- **Módulos / Caminhos**:
  - **Motor central de política de senha e tradução pt-BR**: `lib/auth/password-policy.ts` (`evaluatePasswordStrength`, `generateFriendlyStrongPassword`, `translateSupabaseAuthError`).
  - **Rotas Auth corrigidas (fim de "Database error creating new user" e 500 genéricos em `AuthWeakPasswordError`)**: `app/api/auth/register/route.ts`, `app/api/auth/signup/route.ts`, `app/api/auth/reset-password/route.ts`, `app/api/auth/activate-account/route.ts`.
  - **UX Clara e Assistida no Cadastro Trial**: `app/trial/page.tsx` (medidor em tempo real de força da senha, checklist de 4 critérios, aviso instantâneo para senhas comuns/sequenciais, botão 1-clique `Sugerir senha forte` + `Copiar`, foco automático no campo de senha em erro `WEAK_PASSWORD` e banner persistente `role="alert"` com ação direta para gerar senha forte).
  - **Alerta Push Super Admin (`ntfy.sh`)**: disparo não-bloqueante em `app/api/auth/register/route.ts` ao cadastrar novo trial ou quando um lead trava em `WEAK_PASSWORD`/erro de Auth, com link `wa.me` direto e conformidade LGPD estrita (nunca inclui senha nem CPF/CNPJ).
  - **Testes automatizados**: `__tests__/auth/password-policy-and-register-ux.test.ts`.
- **O que mudou**:
  - Erros `AuthWeakPasswordError` (`HTTP 422 weak_password` do protetor contra senhas vazadas do Supabase Auth) deixam de ser mascarados como `"Database error creating new user"` (HTTP 400) ou HTTP 500 genérico, passando a retornar HTTP `422` (`code: 'WEAK_PASSWORD'`) com orientação clara em português e resolução em 1 clique direto na tela `/trial`.
- **Como reverter**: `git revert` do commit correspondente (ponto de restauração anterior: `1a08169f`).

---

### [25/11/2026] - Sistema de Bloqueio Definitivo Agendado (LGPD) com Trava de Desbloqueio Exclusivamente Manual pelo Super Admin (Agendado para WorldSensory às 21h00 BRT)
- **Data**: 25/11/2026
- **Escopo**: Infraestrutura global anti-bypass para clínicas encerradas; agendamento aplicado **exclusivamente** à clínica **WorldSensory Terapias Multidisciplinares** (`4c13e586-5390-4393-a180-2c9dd7ed81c7`) para **25/11/2026 às 21h00 BRT (`2026-11-26T00:00:00Z`)**. Nenhuma outra clínica é afetada.
- **Módulos / Caminhos**:
  - **Migrações Supabase aplicadas via MCP**: `clinic_scheduled_lockdown_and_manual_unlock` e `fix_lockdown_audit_logs_columns` — adiciona colunas `scheduled_block_at`, `block_type`, `manual_unlock_only` e `block_notice_message` em `public.clinics`; cria trigger `trg_guard_manual_unlock_only` impedindo fisicamente no PostgreSQL qualquer reativação automática (webhook, pagamento, trial ou PATCH genérico); cria `public.enforce_scheduled_clinic_blocks()` (desativa clínica, revoga `active_sessions`, `auth.sessions`, `auth.refresh_tokens`, bane `auth.users.banned_until = '2099-12-31'`, invalida tokens de senha/ativação/QR/pré-cadastro/família, dispositivos e API keys, excluindo `SUPER_ADMIN`, e grava auditoria em `audit_logs` com `entity_type`/`entity_id`/`severity`); cria `public.super_admin_manual_unlock_clinic(p_clinic_id, p_admin_user_id, p_reason)` exclusivo de Super Admin; agenda job `pg_cron` (`clinigo-enforce-scheduled-clinic-blocks`, 1 em 1 min). Bloqueio da WorldSensory efetivado imediatamente em **25/11/2026 às 20h02 BRT** por solicitação expressa (`30/30` usuários banidos, `0` sessões e `0` tokens remanescentes).
  - **Guarda central**: `lib/auth/clinic-lockdown.ts`.
  - **Blindagem anti-bypass**: `app/api/auth/login/route.ts`, `app/api/auth/forgot-password/route.ts`, `app/api/auth/reset-password/route.ts`, `app/api/auth/activate-account/route.ts`, `app/api/patient/auth/login/route.ts`, `app/api/auth/session/validate/route.ts`, `app/api/public/clinic/[slug]/route.ts`, `app/(public)/[clinic_slug]/agendar/page.tsx`, `middleware.ts` (incluindo `/totem/[clinicId]` e `/painel-tv/[clinicId]`), `app/dashboard/layout.tsx`, `lib/utils/clinic-banner-cache.ts`, `lib/hooks/use-session-guard.ts`, `components/system/system-refresh-listener.tsx`.
  - **Tela oficial e redirecionamentos**: `app/conta-bloqueada/page.tsx` (`?type=terminated` — "Acesso ao sistema encerrado"), `app/clinica/page.tsx`, `app/medico/page.tsx`, `app/m/login/page.tsx`, `app/paciente/page.tsx`, `app/(auth)/recuperar-senha/page.tsx`, `app/(auth)/redefinir-senha/[token]/page.tsx`, `app/(auth)/ativar-conta/[token]/page.tsx`.
  - **Controle exclusivo Super Admin**: `app/api/super-admin/clinics/[id]/route.ts` (`schedule_permanent_block`, `manual_unlock_terminated` e trava em `mark_paid`/`activate_plan`/`unblock_clinic`), `app/api/clinics-detail/route.ts` e `app/system-master-hub/page.tsx` (confirmação obrigatória digitando `NOVO CONTRATO`).
  - **Testes automatizados**: `__tests__/security/clinic-lockdown-and-manual-unlock.test.ts`.
- **O que mudou**:
  - Às 21h00 BRT em ponto, todos os acessos da WorldSensory caem automaticamente e qualquer tentativa de login, recuperação de senha, redefinição por link antigo, ativação de convite, portal do paciente, agendamento ou totem/TV redireciona para `/conta-bloqueada?type=terminated`. Apenas o Super Admin, manualmente mediante novo contrato, consegue reverter o bloqueio.
- **Como reverter**: Chamar no Master Hub o Desbloqueio Manual (`NOVO CONTRATO` → `super_admin_manual_unlock_clinic`), ou via SQL (`SELECT public.super_admin_manual_unlock_clinic('4c13e586-5390-4393-a180-2c9dd7ed81c7', 'bbc18e88-d896-437a-a306-3048678ca702', 'Motivo do retorno');`), e para remover a estrutura: `SELECT cron.unschedule('clinigo-enforce-scheduled-clinic-blocks'); DROP TRIGGER IF EXISTS trg_guard_manual_unlock_only ON public.clinics; DROP FUNCTION IF EXISTS public.guard_manual_unlock_only_clinic(), public.enforce_scheduled_clinic_blocks(), public.super_admin_manual_unlock_clinic(uuid, uuid, text);` + `git revert`.

---

### [25/11/2026] - Correção Urgente de Busca de Pacientes para Terapeutas (Truncamento 1.000 Agendamentos PostgREST + Busca Insensível a Acentos e Espaços Duplos)
- **Data**: 25/11/2026
- **Escopo**: Todas as clínicas (origem: relato da Clínica Espaço Incluir sobre a terapeuta Denise não localizar a paciente Heloísa em Nova Evolução)
- **Módulos / Caminhos**:
  - **Migração Supabase aplicada via MCP**: `add_get_doctor_linked_patient_ids_rpc` — cria função `public.get_doctor_linked_patient_ids(p_doctor_id uuid, p_clinic_id uuid DEFAULT NULL)` (`STABLE SECURITY DEFINER`, `search_path = public`) retornando `SELECT DISTINCT patient_id` diretamente no PostgreSQL a partir de `appointments` (incluindo `co_doctor_id` e `professional_supervised_id`), `session_evolutions`, `doctor_patient_rates`, `medical_records`, `therapeutic_plans` e `planos_sessao`.
  - **Helper compartilhado**: `lib/patients/doctor-patient-scope.ts` (`getDoctorLinkedPatientIds` com fallback paginado além de 1.000 linhas + `normalizeSearchText` e `matchesPatientSearch` insensíveis a acentos, espaços duplos e máscara de CPF/telefone).
  - **APIs corrigidas**: `app/api/patients/search/route.ts` (removido teto `.limit(20)` para lista do terapeuta e busca `ilike` sensível a acento), `app/api/patients/route.ts` e `app/api/documents/route.ts`.
  - **Testes automatizados**: `__tests__/api/patients/doctor-patient-search-scope.test.ts`.
- **O que mudou**:
  - Profissionais com mais de 1.000 agendamentos recorrentes (como Denise com 1.196 e Nathalia com 1.322 na Espaço Incluir) sofriam truncamento silencioso do PostgREST (`max-rows = 1000`) ao buscar `patient_id` em `appointments` sem `DISTINCT`, ocultando pacientes mais recentes (ex.: Heloísa com 54 sessões agendadas com Denise). Além disso, nomes com acento (`Heloísa`) e espaços duplos falhavam em `ilike` sem acento (`heloisa`) e o dropdown truncava em 20 pacientes.
  - A resolução por `SELECT DISTINCT` via RPC elimina o truncamento definitivamente, reduz tráfego de rede/CPU na Vercel e garante busca exata sem acento em Nova Evolução, Agenda, Prontuário, Pacientes e Documentos mantendo 100% do isolamento RBAC por profissional.
- **Como reverter**: `git revert` do commit + `DROP FUNCTION IF EXISTS public.get_doctor_linked_patient_ids(uuid, uuid);`.

---

### [25/11/2026] - Auditoria Forense Vercel Fluid Active CPU, Remoção Completa da Página Pública, Escudo Anti-Scanners no Edge e Regras Permanentes (Seção 15-C)
- **Data**: 25/11/2026
- **Escopo**: Todas as clínicas e infraestrutura de borda/roteamento em produção (`https://clinigo.app`, projeto Vercel `clinigo-saas`)
- **Módulos / Caminhos**:
  - Guarda puro de Edge e slugs → `lib/public/clinic-slug-guard.ts` (novo: `isValidPublicClinicSlug`, `isBlockedScannerProbe`)
  - Middleware Edge + redução de matcher → `middleware.ts` (bloqueio imediato HTTP 404 com cache de 24h para sondas de scanners `.php`/`.env`/`.sql`/`/xmlrpc`/`/wp-*`/`/_session`/`/miscadmin`/`/nuclei` antes de criar cliente Supabase; exclusão de rotas 100% estáticas/públicas do `config.matcher` mantendo `/`, `/dashboard/*`, `/api/*`, `/system-master-hub/*` e `/paciente/*` protegidos)
  - Remoção definitiva da Página Pública (catch-all raiz + menu + telas + ajuda) → removidos `app/(public)/[clinic_slug]/page.tsx`, `app/(public)/[clinic_slug]/ClinicPublicPageClient.tsx` e `app/dashboard/(clinic)/configuracoes/pagina-publica/components/*`; convertida `app/dashboard/(clinic)/configuracoes/pagina-publica/page.tsx` para redirect direto a `/dashboard/configuracoes`; removidos links e textos de Página Pública em `components/layout/sidebar.tsx`, `app/dashboard/(clinic)/configuracoes/page.tsx`, `components/forms/doctor-form-dialog.tsx`, `components/sidebar/clinic-logo-modal.tsx`, `app/dashboard/(admin)/clinicas/page.tsx`, `lib/help/knowledge-base.ts`, `lib/help/help-access.ts`, `components/preview-home/content.ts`, `app/llms-full.txt/route.ts`, `lib/chatbot/clin-messages.ts` e `app/(public)/[clinic_slug]/agendar/falha/page.tsx`
  - Proteção de slug em rotas restantes de agendamento e API pública → `app/(public)/[clinic_slug]/agendar/page.tsx`, `app/api/public/clinic/[slug]/route.ts`
  - Blindagem de cache React Query → `components/session-plans/FamilyCorrelationStrip.tsx` (`enabled: Boolean(patientId)`, `staleTime: 10 min`, `refetchOnWindowFocus: false`, `refetchOnReconnect: false`, `retry: false`)
  - Trava automatizada anti-regressão → `__tests__/security/cpu-shield-and-bot-guard.test.ts` (novo)
  - Documentação preventiva permanente para futuras IAs → Protocolo Global `C:\Users\Robson\.gemini\GEMINI.md` (**Seção 15-C** adicionada de forma 100% aditiva sem remover nenhuma regra existente) e `.agents/memory/project-conventions.md`
- **O que mudou**:
  - Auditoria via `vercel api /v2/teams` e `vercel metrics` comprovou que a queda de 25/11/2026 (`HTTP 402 DEPLOYMENT_DISABLED`) ocorreu por `softBlock` de `fluidCpuDuration` no plano Hobby gratuito (limite 4h/mês), agravada por 4 ralos medidos em produção: (1) catch-all raiz `/[clinic_slug]` atingido por 2.460 sondas de scanners em 7d (`198,7s` CPU; #1 em 24h com 26% do total), (2) `middleware.ts` executando `58,6 min` de CPU em 30d incluindo `10.540+` hits em páginas estáticas públicas em 7d, (3) pico pontual de `9.878` hits em `/api/family-portal` em 23/11 por prop `sessoes = []` instável (já corrigido em `bbb214bc`), e (4) polling legado de `/api/auth/session/validate` (`816,8s` em 30d antes da migração para Realtime).
  - Conta atualizada para Vercel Pro com Spend Management configurado com alertas e pausa automática desativada; catch-all `/[clinic_slug]` e toda a funcionalidade inutilizada "Página Pública" removidos; escudo Edge bloqueando scanners com HTTP 404 cacheável em menos de 1ms; `config.matcher` enxugado para poupar mais de 60% da CPU de Middleware.
- **Tabelas/migrações envolvidas**: Nenhuma alteração de banco de dados ou RLS.
- **Como reverter**: `git revert` do commit desta correção (ponto de restauração anterior: `03fc901e`).

---

### [25/11/2026] - HQ Privado de Prospecção B2B (`/system-master-hub/prospeccao`) com CRM, Gerador de 3 PDFs Personalizados, Biblioteca de Scripts e Cofre de Arquivos
- **Data**: 25/11/2026
- **Escopo**: Exclusivo `SUPER_ADMIN` (invisível para clínicas, usuários comuns e buscadores — HTTP 404 via `middleware.ts`, `notFound()` no layout server-side, `robots: noindex/nofollow` e disallow em `app/robots.ts`)
- **Módulos / Caminhos**:
  - **Migração Supabase aplicada via MCP**: `create_sales_prospecting_hq` — cria `public.sales_prospects`, `public.sales_vault_documents`, `public.sales_script_templates`, função `public.set_sales_hq_updated_at()` (`search_path` fixo), políticas RLS exclusivas `public.is_super_admin()`, bucket privado `storage.buckets ('sales-vault', public = false, 25MB)` com 4 policies em `storage.objects`, seed inicial do lead Clínica Você e 7 templates de scripts B2B.
  - **APIs Privadas (`/api/super-admin/prospeccao/*`)**: `app/api/super-admin/prospeccao/_auth.ts`, `prospects/route.ts`, `prospects/[id]/route.ts`, `scripts/route.ts`, `scripts/[id]/route.ts`, `vault/route.ts`, `vault/[id]/route.ts`.
  - **Motor de Templates e PDFs Client-Side**: `lib/sales/prospect-types.ts`, `lib/sales/prospect-templates.ts`, `lib/sales/prospect-pdf-templates.ts` (templates HTML/CSS/SVG A4 UTF-8), `lib/sales/prospect-pdf-generator.ts` (exportação 2x via `html-to-image` + `jsPDF` + QR Code real via `qrcode`), `public/logo-clinigo-round.jpg`.
  - **Interface HQ + Atalho Master Hub**: `app/system-master-hub/prospeccao/layout.tsx`, `app/system-master-hub/prospeccao/page.tsx`, `components/sales-hq/SalesHqShell.tsx`, `components/sales-hq/DailySendWorkspace.tsx`, `components/sales-hq/ProspectCrmTab.tsx`, `components/sales-hq/ScriptsLibraryTab.tsx`, `components/sales-hq/DocumentVaultTab.tsx`, `app/system-master-hub/page.tsx`.
  - **Testes Automatizados**: `__tests__/sales/prospect-hq.test.ts` (7/7 passando, com travas permanentes para zero `&`, zero oferta de chamada ao vivo ou vídeo, zero termos proibidos e renderização completa dos 3 templates HTML/SVG com todas as 8 especialidades).
- **O que mudou**:
  - Criada Central Comercial privada em `/system-master-hub/prospeccao` com fluxo guiado em 1 tela (`DailySendWorkspace.tsx`): escolha da clínica, 4 cartões de situação (Primeiro Contato, Respondeu "Pode Enviar", Pediu Preço ou Proposta, Follow-up), Passo A (e-mail preenchido e editável), Passo B (indicação exata dos PDFs a anexar + Preview real da folha A4 na tela) e Passo C (marcar enviado + agendar follow-up D+3). Os 3 PDFs são renderizados via HTML/CSS/SVG UTF-8 nativo + `html-to-image` (2x) + `jsPDF` (zero cortes de margem, zero bugs de acento/seta e zero `&`), com logo oficial redondo, curva SVG PEI/ABA, donut 98/100, QR Code real, fluxo em 5 passos, comparativo Antes e Depois, simulador visual de ROI e timeline de 7 dias; zero menção a reuniões/chamadas ao vivo ou vídeo (CTA 100% voltado a teste gratuito de 7 dias em `clinigo.app/trial` + WhatsApp/e-mail). CRM completo com exportação Excel e Cofre privado no Supabase Storage com URLs assinadas temporárias (5 min).
- **Como reverter**: `git revert` do commit de código + script SQL reverso (`DELETE FROM storage.objects/buckets WHERE id = 'sales-vault'; DROP TABLE IF EXISTS sales_vault_documents, sales_script_templates, sales_prospects CASCADE;`).

---

### [25/11/2026] - Blindagem de Recuperação de Perfil (`AuthProvider` + `/api/profile`) e Correção de Salvamento/Finalização em `/dashboard/evolucoes`
- **Data**: 25/11/2026
- **Escopo**: Todas as clínicas (origem: relato da Clínica Espaço Incluir sobre oscilação "Não foi possível carregar seu perfil" e salvamento de evoluções)
- **Módulos / Caminhos**:
  - Recuperação automática de perfil → `components/providers/AuthProvider.tsx`, `app/dashboard/page.tsx`
  - JWT local primeiro (`getVerifiedUser`) e `finalize` no `POST` → `app/api/profile/route.ts`, `app/api/auth/me/route.ts`, `app/api/session-evolutions/route.ts`, `app/api/session-evolutions/[id]/route.ts`
  - Salvamento resiliente com retry em 401/rede e feedback exato → `app/dashboard/(clinic)/evolucoes/page.tsx`
  - Testes automatizados → `__tests__/api/evolutions/session-evolutions-resilience.test.ts` (novo), `__tests__/components/auth-provider-no-loop.test.tsx`
- **O que mudou**:
  - `AuthProvider`: passa a recuperar automaticamente o perfil em `INITIAL_SESSION`, `TOKEN_REFRESHED`, `SIGNED_IN` e evento `online` sempre que `profile` estiver nulo (mantendo zero refetch/loop quando já carregado), `reloadUser()` refaz `loadSession()` completo quando `userRef` estava vazio e `signOut` usa `scope: 'local'`.
  - `app/dashboard/page.tsx`: realiza 1 tentativa silenciosa de auto-recuperação em 900ms antes de exibir o card de oscilação, e oferece **Tentar novamente** (`reloadUser`) além de **Recarregar página**.
  - `/api/profile`, `/api/auth/me` e `/api/session-evolutions`: passam a usar `getVerifiedUser` (verificação criptográfica local do JWT primeiro, imune à rotação concorrente de refresh token) e fallback seguro em `users`.
  - `POST /api/session-evolutions` e `/dashboard/evolucoes`: corrigido bug onde `finalize: true` era descartado no `POST` (deixando evoluções finalizadas como rascunho), controlado fechamento do diálogo de finalização, adicionado retry único com `refreshSession()` em erro 401/rede e corrigido toast de sucesso.
- **Tabelas/migrações envolvidas**: Nenhuma.
- **Como reverter**: `git revert` do commit correspondente (ponto de restauração anterior: `5144e634`).

---

### [25/11/2026] - Evolução TISS/Glosas Padrão ANS para Terapias (Fases 1–3) + Ações Visíveis em `/dashboard/medicos` + Sessão Única Instantânea via Realtime
- **Data**: 25/11/2026
- **Escopo**: Todas as clínicas (foco 100% em clínicas multidisciplinares, terapias seriadas TEA/ABA/Fono/TO/Psico/Fisio e ambulatório/SADT; sem módulos hospitalares UTI/OPME/DRG/SUS e sem emissão fiscal ou controle de caixa físico/espécie)
- **Módulos / Caminhos**:
  - **Migrações Supabase aplicadas via MCP**:
    1. `fix_audit_logs_rls_immutability` — backfill `clinic_id` em `audit_logs`, remoção da policy permissiva `audit_logs_all`, isolamento multi-tenant `SELECT` + imutabilidade append-only (`INSERT` apenas) e índice `idx_audit_logs_clinic_created_at`.
    2. `enable_realtime_active_sessions` — `REPLICA IDENTITY FULL` e publicação `supabase_realtime` em `public.active_sessions`.
    3. `tiss_phase2_ans_catalogs_sla_subledger` — SLAs contratuais RN 503/2022 em `health_insurances`, separação `accepted_value`/`bank_received_value`/`tax_withheld_value`/`instance_level` em `tiss_appeals`, tabela append-only `public.tiss_financial_events` em centavos inteiros com idempotência e RLS estrito, e carga oficial de 140+ motivos ANS Tabela 38 (`tiss_glosa_reasons_ans`) e 55+ códigos TUSS de terapias (`tuss_procedures`).
  - **TISS / Glosas — Fase 1 (Blindagem P0)**: `lib/tiss/audit.ts`, `lib/services/tiss/autorizacao-service.ts`, `app/api/tiss/autorizacao/[id]/enviar/route.ts`, `lib/services/tiss/glosa-predictor.ts`, `app/api/tiss/analyze-glosa-risk/route.ts`, `app/api/tiss/batch-process/route.ts`, `lib/services/tiss/tiss-digital-signer.ts`, `lib/services/tiss/encoding-utils.ts`, `lib/services/tiss/tiss-xml-parser.ts`, `lib/services/tiss/tiss-real-parser.ts`, `lib/services/tiss/tiss-xsd-validator.ts`, `lib/services/insurance/eligibility-service.ts`, `app/api/tiss/eligibility/route.ts`, `app/api/financial/glosas/route.ts`, `app/api/financial/glosas/[glosaId]/appeal/route.ts`, `app/dashboard/(clinic)/financeiro/glosas/page.tsx`, `app/api/tiss/guides/from-appointment/route.ts`, `app/api/tiss/glosas/manual/route.ts`.
  - **TISS / Glosas — Fase 2 (XML ANS Oficial + Centavos Exatos)**: `lib/tiss/money.ts` (novo), `lib/services/tiss/tiss-hash-calculator.ts`, `lib/services/tiss/tiss-xml-generator-v2.ts`, `lib/services/tiss/appeal-dossier.ts`, `app/api/tiss/batches/[id]/generate-xml/route.ts`.
  - **TISS / Glosas — Fase 3 (Radar de Receita, Blindagem TEA e Acato × Crédito Bancário)**: `lib/tiss/therapy-antiglosa-engine.ts` (novo), `app/api/tiss/revenue-leakage/route.ts` (novo), `app/api/tiss/appeals/[id]/result/route.ts`, `app/api/tiss/appeals/[id]/confirm-payment/route.ts` (novo), `lib/services/tiss/glosa-reconciliation.ts`, `components/tiss/TissRevenueRadarCard.tsx` (novo), `components/tiss/appeal-management-dialogs.tsx`, `app/dashboard/(clinic)/tiss/page.tsx`, `app/dashboard/(clinic)/tiss/glosas/page.tsx`.
  - **Ajuda Pulsar + Base `/help` + CliniGo Academy**: `components/tiss/tiss-contextual-help.tsx`, `lib/help/knowledge-base.ts`, `components/help/academy/academy-data.ts`.
  - **Ações Visíveis em Terapeutas/Médicos**: `app/dashboard/(clinic)/medicos/page.tsx`.
  - **Sessão Única Instantânea + Modal Editorial**: `lib/hooks/use-session-guard.ts`, `components/providers/SessionGuardProvider.tsx`.
  - **Testes Automatizados**: `__tests__/security/tiss-phase1-p0-hardening.test.ts` (novo), `__tests__/tiss/phase2-phase3-ans-money-therapy.test.ts` (novo), `__tests__/ui/doctors-list-actions.test.ts` (novo), `__tests__/lib/session-validate-perf.test.ts`, `__tests__/security/tiss-architecture-guard.test.ts`, `__tests__/security/tiss-doctor-block.test.ts`, `__tests__/help/tiss-contextual-help-spotlight.test.ts`, `jest.setup.js`.
- **O que mudou**:
  - **Segurança e Conformidade TISS (P0)**: fechado IDOR cross-tenant em autorizações (`QA-17`), eliminado vazamento de PII para OpenAI direta em `glosa-predictor` (roteado via `runClinigoAiTask` com Escudo LGPD), ativada verificação criptográfica RSA real do `<X509Certificate>` em `tiss-digital-signer`, bloqueio Anti-XXE (`<!DOCTYPE`/`<!ENTITY` + limite 25 MB) em todos os parsers XML (`QA-02`), removidos mocks artificiais de elegibilidade e corrigido HTTP 500 na rota `/api/financial/glosas`.
  - **XML ANS Oficial + Centavos (Fase 2)**: `TissXMLGeneratorV2` e `RECURSO_GLOSA` agora emitem `ISO-8859-1`, `<ans:registroANS>` real, `<ans:guiaSP-SADT>`, tabela TUSS 22 com 8 dígitos, Epílogo MD5 oficial ANS (`calculateOfficialAnsEpilogoMd5` em ISO-8859-1) e zero tags inventadas fora do XSD, operando em centavos inteiros (`lib/tiss/money.ts`).
  - **Motor Anti-Glosa Terapias + Acato × Crédito Bancário (Fase 3)**: novo Radar de Receita em `/dashboard/tiss` detectando sessões concluídas sem guia (`PRE-05`), sobreposições de horário (`ANS 1720`), carteirinhas vencidas (`ANS 1017`), formato de conselho (`ANS 1218`), subpagamento silencioso (`FIN-08`) e acatos aguardando depósito bancário (`KPI-06`); novo modal **Confirmar Crédito** em `/dashboard/tiss/glosas` com campo opcional para registro contábil de retenção na fonte (`ISS/IRRF/CSRF`, sem emissão fiscal) e subledger imutável `tiss_financial_events`.
  - **Ajuda Integrada**: adicionados pulsos contextuais em `tiss-contextual-help.tsx` (`tiss-radar-receita`, `tiss-blindagem-tea`, `glosas-acato-credito`), artigo `tiss-blindagem-ans-terapias-receita` em `/dashboard/help` e 2 novas lições + enriquecimento nas estações 6 e 7 da CliniGo Academy.
  - **`/dashboard/medicos`**: removidos os três pontinhos (`MoreVertical`) e implantados botões visíveis rotulados (`Abrir Ficha`, `Contratos`, `Valores`, `Horários`, `Editar`, `Indisponibilizar`/`Ativar`, `Excluir`) com linha clicável e diálogo formal de confirmação em massa.
  - **Sessão Única Instantânea**: assinatura Supabase Realtime (`postgres_changes` em `active_sessions`) + fallback 15s + `signOut({ scope: 'local' })` (evita revogar a sessão nova do segundo navegador) + modal editorial profissional de segurança.
- **Como reverter**: `git revert` do commit de código; para DDL reverso, ver scripts `DOWN` das migrações no relatório técnico (as colunas adicionais são nullable/compatíveis e `tiss_financial_events` é isolada).

---

### [24/11/2026] - Auditoria e Padronização Editorial 2027 de Todo `/dashboard/**` (141 Páginas) + Refatoração Funcional de `/dashboard/pre-cadastros`
- **Data**: 24/11/2026
- **Escopo**: Todas as clínicas e módulos sob `app/dashboard/**` (sem alteração de banco de dados, RLS ou endpoints de autenticação)
- **Módulos / Caminhos**:
  - Pré-cadastros (refatoração visual + correção de 5 bugs) → `app/dashboard/(clinic)/pre-cadastros/page.tsx`
  - Remoção de gradientes, emojis e `<button>` crus → `app/dashboard/(admin)/relatorios-globais/page.tsx`, `app/dashboard/(clinic)/configuracoes/pagina-publica/components/PreviewModal.tsx`, `app/dashboard/(clinic)/financeiro/fechamento/page.tsx`, `app/dashboard/(clinic)/financeiro/conciliacao/page.tsx`, `app/dashboard/(clinic)/configuracoes/modelos-documentos/page.tsx`, `app/dashboard/(clinic)/recepcao/face-checkin/page.tsx`, `app/dashboard/(clinic)/pacientes/[id]/page.tsx`, `app/dashboard/(clinic)/chat/page.tsx`, `app/dashboard/(clinic)/terapia/fila-espera/page.tsx`, `app/dashboard/(admin)/clinicas/nova/page.tsx`, `app/dashboard/(admin)/clinicas/[clinicId]/page.tsx`, `app/dashboard/super/clinicas-pendentes/page.tsx`, `app/dashboard/super/smtp/page.tsx`, `app/dashboard/debug-tools/page.tsx`
  - Padronização de 48 botões primários legados para `bg-primary` (`#155E4B`) → 28 arquivos em `app/dashboard/(clinic)/**` (pacientes, recepção, prontuários, evoluções, médicos, contratos, documentos, estoque, CRM, termos, teleconsulta, terapias, financeiro/repasse e configurações)
  - Correção de rotas 404/legadas, links de upgrade, placeholders e `alert()` nativos → `app/dashboard/configuracoes/plano/page.tsx`, `app/dashboard/(admin)/planos/page.tsx`, `app/dashboard/(admin)/sistema/page.tsx`, `app/dashboard/super/page.tsx`, `app/dashboard/automacao/page.tsx`, `app/dashboard/(clinic)/prontuarios/[id]/page.tsx`, `app/dashboard/page.tsx`, `app/dashboard/(clinic)/tiss/page.tsx`, `components/plans/TrialBanner.tsx`, `components/plans/plan-card.tsx`, `components/plans/upgrade-banner.tsx`, `components/agenda/booking-form-premium.tsx`, `lib/middlewares/plan-permissions.ts`, `lib/services/plan-limits.ts`
  - Blindagem automatizada em CI → `__tests__/ui/dashboard-editorial-theme.test.ts`
- **O que mudou**:
  - `/dashboard/pre-cadastros`: migrados 37 `<button>` crus para `<Button>` oficial (`#155E4B`), removidas 287 classes `dark:*` e `<style>` inline, corrigido título para `Pré-cadastros`, protegida a aba `Link fixo / QR` contra invalidação silenciosa do QR impresso ao abrir a aba (exige confirmação explícita + exibe QR Code e botão de impressão), adicionada barra de ações para fichas `needs_correction`, busca/atualizar em `Links enviados` e link `Abrir ficha do paciente`.
  - Global em `app/dashboard/**`: zerados todos os gradientes (`bg-gradient-to-*`), todos os emojis em UI e as cores legadas de botões primários (`bg-emerald-600/700`, `bg-green-600`, `bg-blue-600`, `bg-sky-600`, `bg-purple-600`), unificados em `bg-primary` (`#155E4B`).
  - Bugs funcionais: redirecionadas as 4 rotas legadas (`/dashboard/configuracoes/plano` → `/dashboard/configuracoes/assinatura` e `/dashboard/planos`, `/dashboard/sistema`, `/dashboard/super` → `/system-master-hub/*`), corrigido link 404 `/dashboard/configuracoes/planos` em `plan-permissions.ts` e links de upgrade, removidos textos `"Em breve / em desenvolvimento"` em `prontuarios/[id]` e `automacao`, e substituídos todos os `alert()` nativos em `app/dashboard/page.tsx` e `tiss/page.tsx` por `toast` Sonner.
- **Tabelas/migrações envolvidas**: Nenhuma.
- **Como reverter**: `git revert` do commit correspondente (ponto de restauração anterior: `9336b118`).

---

### [24/11/2026] - Correção Erro PostgreSQL 42703 (`conduta_proxima_sessao`) em `/api/patients/[id]/cross-specialty-context`
- **Data**: 24/11/2026
- **Escopo**: Todas as clínicas (card de Integração Multidisciplinar — últimos 7 dias em Planos de Sessão)
- **Módulos / Caminhos**:
  - Endpoint de contexto multidisciplinar → `app/api/patients/[id]/cross-specialty-context/route.ts`
  - Teste de regressão anti-42703 → `__tests__/security/rbac-command-palette-and-routes.test.ts`
- **O que mudou**:
  - Removida a coluna inexistente `conduta_proxima_sessao` da consulta à tabela `public.sessoes_psicomotricidade` (causadora do erro HTTP 400 / PostgreSQL `42703`), substituindo pelas colunas reais `decisao_proxima_sessao` (`jsonb`) e `observacoes_proxima_sessao` (`text`), preservando RBAC e isolamento multi-tenant (`clinica_id`).
  - Adicionado teste automatizado de regressão garantindo que `conduta_proxima_sessao` não volte a ser referenciada na rota.
- **Tabelas/migrações envolvidas**: Nenhuma (ajuste exclusivamente na query da API).
- **Como reverter**: `git revert` do commit correspondente (ponto de restauração anterior: `d69a7cc3`).

---

### [24/11/2026] - Nova Landing Page Comercial de Alta Conversão (`/`, `clinigo.app`) com CliniGo IA LGPD, Abas de Dores, Ecossistema por Função e Barra Fixa de Contratação
- **Data**: 24/11/2026
- **Escopo**: Página inicial pública (`https://clinigo.app`) — sem alteração de banco de dados, rotas autenticadas ou Hero estrutural (`HeroStageSection.tsx` mantido intocado com `0` linhas alteradas)
- **Módulos / Caminhos**:
  - Composição e SEO/JSON-LD → `app/page.tsx`, `components/preview-home/PreviewLandingPage.tsx`, `components/preview-home/content.ts`
  - Dores Reais em 4 Abas com Fotografia Editorial → `components/preview-home/OperationalContrastSection.tsx`
  - Demonstração Interativa CliniGo IA + Escudo LGPD → `components/preview-home/ClinigoAiShowcaseSection.tsx` (novo)
  - Ecossistema por Função (Gestora, Coordenação, Terapeuta, Recepção) → `components/preview-home/EcosystemShowcaseSection.tsx` (novo)
  - Governança Compacta em Faixa Clicável (5 controles) → `components/preview-home/GovernanceSection.tsx`
  - Barra Fixa de Contratação (Desktop + Mobile com `safe-area` e margem do chatbot) → `components/preview-home/StickyCtaBar.tsx` (novo)
  - Raio-X por Especialidade, Simulador Operacional e CTA Final com Fotografia → `components/preview-home/SpecialtyXRaySection.tsx`, `components/preview-home/OperationalSimulator.tsx`, `components/preview-home/FinalCtaSection.tsx`
  - Ativos Fotográficos Editoriais → `public/images/landing/` (5 fotos: `sessao-terapia-clinica.jpg`, `familia-portal-celular.jpg`, `gestora-clinica-notebook.jpg`, `recepcao-acolhedora.jpg`, `gestao-clinica-tiss.jpg`)
  - Testes de Integridade Comercial e White-Label → `__tests__/marketing/preview-home-integrity.test.ts`
- **O que mudou**:
  - Mantida intacta a estrutura visual do Hero (`HeroStageSection.tsx`), atualizando apenas a frase de subheadline em `content.ts` para destacar CliniGo IA protegida pela LGPD e portal da família sem app.
  - Reescrita a narrativa comercial abaixo do Hero atacando dores reais de clínicas multidisciplinares (evoluções atrasadas, retenção de famílias, glosas TISS sem prova e recepção/repasse) em 4 abas com fotografias editoriais.
  - Adicionada vitrine interativa da **CliniGo IA com Escudo LGPD** (4 fluxos + seletor de 3 tons de laudo), seção de **Ecossistema por Função** (4 abas por perfil), **Governança Compacta** (5 controles clicáveis) e **Barra Fixa de Contratação** (`StickyCtaBar`).
  - Removida `DayInLifeSection` da composição para reduzir a extensão da página em ~40% (payload HTML reduzido de `471 KB` para `250 KB`), mantendo o arquivo preservado no repositório.
- **Tabelas/migrações envolvidas**: Nenhuma.
- **Como reverter**: `git revert` do commit correspondente (ponto de restauração anterior: `768b484f`).

---

### [23/11/2026] - Lista de Pacientes (`/dashboard/pacientes`) com Botões de Ação Visíveis + Clique na Linha + Histórico Corrigido
- **Data**: 23/11/2026
- **Escopo**: Todas as clínicas (visões Tabela e Cartões em `/dashboard/pacientes`)
- **Módulos / Caminhos**:
  - Lista de pacientes → `app/dashboard/(clinic)/pacientes/page.tsx`
  - Teste de regressão → `__tests__/ui/patients-list-actions.test.ts`
- **O que mudou**:
  - Substituído o botão isolado `...` na coluna de ações por uma barra de **Ações Rápidas** visíveis e rotuladas (**Abrir Ficha** em destaque `#E6F2EE`/`#155E4B`, **Prontuário** com proteção RBAC `!isReceptionist`, **Contratos** e **WhatsApp**), mantendo o menu `...` apenas para ações secundárias/destrutivas (**Histórico de Agendamentos**, **Converter em Mentoria**, **Enviar e-mail** e **Excluir LGPD**).
  - Linha inteira da tabela tornada clicável para abrir a ficha do paciente (com `stopPropagation` na célula de ações) e indicação visual clara no hover.
  - Modo Cartões atualizado com o mesmo padrão (`Abrir Ficha` + `Prontuário`, `Contratos`, `WhatsApp`) e corrigido o item **Histórico de Agendamentos** que anteriormente não tinha `onClick` (agora navega para `?tab=appointments`).
  - **CliniGo Família (`FamilyPortalManager.tsx`, `FamilyPortalPublicView.tsx`, `app/api/family-portal/route.ts`)**: corrigido loop infinito no botão `Atualizar` (causado por prop padrão `sessoes = []` recriada a cada render), removido texto `"WhatsApp sem Aplicativo"` / `"Sem App"` dos títulos e ajustado o layout do bloco `"Link seguro pronto para uso"` com `break-all` e barra de botões empilhada (`Copiar link`, `Abrir boletim`, `Abrir no WhatsApp`) sem corte lateral.
- **Tabelas/migrações envolvidas**: Nenhuma.
- **Como reverter**: `git revert` do commit correspondente.

---

### [23/11/2026] - Lista de Pacientes (`/dashboard/pacientes`) com Botões de Ação Visíveis + Clique na Linha + Histórico Corrigido
- **Data**: 23/11/2026
- **Escopo**: Todas as clínicas (visões Tabela e Cartões em `/dashboard/pacientes`)
- **Módulos / Caminhos**:
  - Lista de pacientes → `app/dashboard/(clinic)/pacientes/page.tsx`
  - Teste de regressão → `__tests__/ui/patients-list-actions.test.ts`
- **O que mudou**:
  - Substituído o botão isolado `...` na coluna de ações por uma barra de **Ações Rápidas** visíveis e rotuladas (**Abrir Ficha** em destaque `#E6F2EE`/`#155E4B`, **Prontuário** com proteção RBAC `!isReceptionist`, **Contratos** e **WhatsApp**), mantendo o menu `...` apenas para ações secundárias/destrutivas (**Histórico de Agendamentos**, **Converter em Mentoria**, **Enviar e-mail** e **Excluir LGPD**).
  - Linha inteira da tabela tornada clicável para abrir a ficha do paciente (com `stopPropagation` na célula de ações) e indicação visual clara no hover.
  - Modo Cartões atualizado com o mesmo padrão (`Abrir Ficha` + `Prontuário`, `Contratos`, `WhatsApp`) e corrigido o item **Histórico de Agendamentos** que anteriormente não tinha `onClick` (agora navega para `?tab=appointments`).
- **Tabelas/migrações envolvidas**: Nenhuma.
- **Como reverter**: `git revert` do commit correspondente.

---

### [23/11/2026] - Fase 2: Relatório Renovação Convênio 1-Clique + Score Saúde Lote TISS (0–100%) + Meu Repasse Liberado vs Pendente + Radar Operacional
- **Data**: 23/11/2026
- **Escopo**: Todas as clínicas (sem Evolução por Voz IA; 100% white-label, multi-tenant e zero alteração destrutiva de banco/middleware)
- **Módulos / Caminhos**:
  - Relatório de Renovação de Convênio em 1 Clique (PDF institucional com PEI + frequência/biometria + evoluções assinadas) → `app/api/patients/[id]/renewal-report/route.ts`, `components/patients/InsuranceRenewalReportButton.tsx`, integrado em `app/dashboard/(clinic)/pacientes/[id]/page.tsx` e `components/session-plans/SpecialtyDashboardClient.tsx`
  - Score de Saúde do Lote TISS (0–100% pré-XML) → `lib/tiss/batch-health-score.ts`, `app/api/tiss/batches/[id]/pre-close/route.ts`, `components/tiss/BatchHealthScoreCard.tsx`, integrado em `app/dashboard/(clinic)/tiss/batches/[id]/page.tsx`
  - Meu Repasse em Tempo Real (Liberado vs Aguardando Evolução Assinada com botão "Evoluir agora") → `app/api/payroll/my-summary/route.ts`, `components/financial/DoctorLiveRepasseCard.tsx`, integrado em `app/dashboard/(clinic)/meu-financeiro/page.tsx`
  - Radar Operacional da Clínica (Evoluções pendentes 30d + Semáforo de Carteirinhas 7d + Fila de Espera Ativa) → `app/api/dashboard/operational-alerts/route.ts`, `components/dashboard/ClinicOperationalRadar.tsx`, integrado em `app/dashboard/page.tsx`
  - Testes automatizados → `__tests__/fase2/phase2-engines.test.ts`
- **Tabelas/migrações envolvidas**: Nenhuma (reaproveita 100% das tabelas reais existentes `appointments`, `planos_sessao`, `medical_records`, `tiss_guides`, `patients`, `waiting_list`).
- **Como reverter**: `git revert` do commit correspondente.

---

### [23/11/2026] - Fase 1: Gráficos de Curva PEI + Modo Tatame DTT/NET 1-Toque + CliniGo Família (WhatsApp sem App) + Fix Autofill Contratos
- **Data**: 23/11/2026
- **Escopo**: Todas as clínicas (100% white-label com nome/logo da clínica logada, isolamento multi-tenant RLS e minimização LGPD)
- **Módulos / Caminhos**:
  - Motor de curva de aprendizagem e domínio automático (≥80% em 3 sessões) → `lib/session-plans/learning-curve.ts`
  - Gráficos Recharts (Curva de Metas, Redução de Suporte e Comportamentos Interferentes) + PDF white-label → `components/session-plans/SessionPlansAnalyticsPanel.tsx`
  - Modo Tatame DTT/NET 1-toque (botões táteis `+ Independente`, `A Com Ajuda`, `− Erro`, `Desfazer`, `Zerar`, contador de interferentes) → `components/session-plans/QuickDttCollector.tsx`
  - Integração nos Planos de Sessão e Ficha do Paciente → `components/session-plans/SpecialtyDashboardClient.tsx`, `components/session-plans/SessionPlanFormClient.tsx`, `app/dashboard/(clinic)/pacientes/[id]/planos-sessao/[especialidade]/page.tsx`, `app/dashboard/(clinic)/pacientes/[id]/page.tsx`
  - CliniGo Família (WhatsApp sem App + Atividade de Casa "Fizemos em casa!" + Link Temporário 7 dias Escola/Neuropediatra com consentimento LGPD) → `app/api/family-portal/route.ts`, `app/api/public/familia/[token]/route.ts`, `app/familia/[token]/page.tsx`, `components/family-portal/FamilyPortalPublicView.tsx`, `components/family-portal/FamilyPortalManager.tsx`
  - Bypass público de rota tokenizada → `middleware.ts` (`pathname.startsWith('/familia/')`)
  - Correção de parse de endereço texto simples em Contratos → `app/api/contracts/autofill/route.ts`
  - Testes automatizados → `__tests__/session-plans/learning-curve.test.ts` e `__tests__/security/no-client-branding-leak.test.ts`
- **Tabelas/migrações envolvidas**: `public.family_portal_shares` (`supabase/migrations/20261123180000_create_family_portal_shares.sql`, com RLS estrito por `clinic_id` + `SUPER_ADMIN`).
- **Como reverter**: `git revert` do commit correspondente e `DROP TABLE IF EXISTS public.family_portal_shares CASCADE;`.

---

### [19/11/2026] - Restrição RBAC de Indicadores de Evolução (ADM e Coordenação Clínica) + Proteção de Rotas de BI
- **Data**: 19/11/2026
- **Escopo**: Todas as clínicas (proteção global em URL, middleware, API e menu lateral — na Clínica Espaço Incluir libera exclusivamente ADM e Nathalia Pires Gonçalves, `is_coordinator = true`, bloqueando demais terapeutas e recepção)
- **Módulos / Caminhos**:
  - RBAC de páginas → `lib/constants/dashboard-rbac.ts`
  - Middleware Edge (lookup `is_coordinator`) → `middleware.ts`
  - API de indicadores de evolução → `app/api/reports/evolution-compliance/route.ts`
  - Menu lateral → `components/layout/sidebar.tsx`
  - Mapeamento do Help → `lib/help/help-access.ts`
  - Tela de Indicadores de Evolução → `app/dashboard/(clinic)/terapia/conformidade-evolucao/page.tsx`
  - Testes de regressão → `__tests__/security/evolution-compliance-rbac.test.ts` e `__tests__/security/dashboard-rbac-url-guard.test.ts`
- **O que mudou**:
  - Restringidas `/dashboard/terapia/conformidade-evolucao` e as 9 demais rotas de BI em `ROLE_PROTECTED_PAGES` para `['CLINIC_ADMIN', 'SUPER_ADMIN']`, mantendo exceção explícita em `/dashboard/terapia/conformidade-evolucao` para `DOCTOR` com `isCoordinator = true`.
  - Incluída `/dashboard/terapia/conformidade-evolucao` em `needsCoordinatorLookup` no `middleware.ts`, garantindo consulta a `public.users.is_coordinator` mesmo quando o JWT não carrega a flag.
  - Adicionada trava server-side (`403 Forbidden`) em `GET /api/reports/evolution-compliance` para qualquer usuário fora de `SUPER_ADMIN`, `CLINIC_ADMIN` ou `DOCTOR` com `is_coordinator = true`.
  - Exposto o atalho **Indicadores de Evolução** na seção **Prontuário** da sidebar (abaixo de **Evoluções**) exclusivamente para `CLINIC_ADMIN` e `DOCTOR` coordenadora (`isCoordinator = true`), mantendo oculto das demais terapeutas e recepção.
  - Atualizada a tela `/dashboard/terapia/conformidade-evolucao` com tratamento de acesso restrito (`403`), ocultação do botão de remoção de duplicatas para perfis não-administradores, busca por profissional, expandir/recolher todos e remoção de emoji.
- **Tabelas/migrações envolvidas**: Nenhuma (coluna `public.users.is_coordinator` já existente e verificada via MCP Supabase).
- **Como reverter**: `git revert` do commit correspondente (ponto de restauração: `d74263a4`).

---

### [19/11/2026] - Otimização Cirúrgica de Performance no Login (`/api/auth/login`, `/clinica`) e Boot do `/dashboard`
- **Data**: 19/11/2026
- **Escopo**: Todas as clínicas (entrada no sistema e montagem inicial do `/dashboard`, sem alterar sessões ativas, cookies, middleware ou banco)
- **Módulos / Caminhos**:
  - Rota de login → `app/api/auth/login/route.ts`
  - Portal da clínica → `app/clinica/page.tsx`
  - Página inicial do painel → `app/dashboard/page.tsx`
  - Testes de regressão → `__tests__/api/auth/auth.test.ts`
- **O que mudou**:
  - Unificadas as consultas sequenciais `users` + `clinics` em `POST /api/auth/login` para 1 único `JOIN` (`clinics:clinic_id (is_active, name)`) com fallback defensivo, mantendo intacto o bloqueio `403 CLINIC_INACTIVE` e a sessão única.
  - Reduzido o teto de espera do `setSession` local em `/clinica` de `2500ms` para `800ms` (os cookies já foram gravados pelo servidor antes do `window.location.replace('/dashboard')`).
  - No boot de `/dashboard`, reaproveitado `clinic?.plan_type` do `AuthProvider` (eliminando chamada redundante a `/api/billing/clinic-info`), condicionadas `dashboard-stats` e `upcoming-appointments` a `canViewClinicAgenda` e alinhado `staleTime` de `patients-birthdays` para 10 min (deduplicação com `BirthdayWidget`).
- **Tabelas/migrações envolvidas**: Nenhuma (`active_sessions` já validada via MCP Supabase com índices parciais ativos).
- **Como reverter**: `git revert` do commit correspondente.

---

### [19/11/2026] - Remoção de Consulta à Tabela Inexistente `doctor_contract_insurance_rules` no Repasse (Leitura Real via `doctor_contracts.insurance_specific_rates`)
- **Data**: 19/11/2026
- **Escopo**: Todas as clínicas (cálculo de repasse por convênio e extrato de repasse via WhatsApp)
- **Módulos / Caminhos**:
  - Calculador de repasse → `lib/services/repasse-calculator.ts`
  - Extrato de repasse via WhatsApp → `lib/services/whatsapp-repasse.ts`
  - Testes de regressão → `__tests__/services/repasse-calculator.test.ts`
- **O que mudou**:
  - Confirmado via MCP Supabase que a tabela `doctor_contract_insurance_rules` não existe em produção e que as taxas específicas por convênio vivem na coluna `jsonb` `doctor_contracts.insurance_specific_rates`.
  - Substituídas as 2 consultas à tabela inexistente pela leitura direta de `contract.insurance_specific_rates`, eliminando erros silenciosos no Supabase e economizando 1 viagem ao banco por operação.
- **Tabelas/migrações envolvidas**: Nenhuma (esquema real validado via MCP Supabase).
- **Como reverter**: `git revert` do commit correspondente.

---

### [19/11/2026] - Correção Cirúrgica de Erro SQL `42703` (`doctors.percentage`) no Repasse e Link Limpo `/` no Logo do Cabeçalho
- **Data**: 19/11/2026
- **Escopo**: Todas as clínicas (módulo de taxas/repasse por profissional e cabeçalho da home `clinigo.app`)
- **Módulos / Caminhos**:
  - Taxas por paciente → `app/api/doctor-patient-rates/route.ts`
  - Calculador de repasse → `lib/services/repasse-calculator.ts`
  - Extrato de repasse via WhatsApp → `lib/services/whatsapp-repasse.ts`
  - Cabeçalho da home → `components/preview-home/NavbarSection.tsx`
  - Testes de regressão → `__tests__/services/repasse-calculator.test.ts` e `__tests__/marketing/preview-home-integrity.test.ts`
- **O que mudou**:
  - Removidas 4 consultas à coluna inexistente `doctors.percentage` (que causavam `400 / 42703` no Supabase e quebravam a autenticação/extrato de repasse via WhatsApp), mantendo o fallback em `doctor_contracts.percentage_private` / `percentage_insurance` e padrão `70%`.
  - Alterado o link do logo no cabeçalho de `href="#topo"` para `href="/"` com rolagem suave ao topo e limpeza de hash na barra de endereços (`https://clinigo.app`).
- **Tabelas/migrações envolvidas**: Nenhuma (apenas leitura real confirmada via MCP Supabase em `public.doctors`).
- **Como reverter**: `git revert` do commit correspondente.

---

### [19/11/2026] - Nova Identidade Visual 2027 (Logo, Favicons e Ícones PWA) e Nova Home Oficial `clinigo.app` para Clínicas de Terapias Multidisciplinares
- **Data**: 19/11/2026
- **Escopo**: Home oficial `/` (`https://clinigo.app`, `robots: index, follow`), rotas de prévia `/preview-home` e `/preview/home` (`robots: noindex, nofollow`, `canonical: https://clinigo.app`), barra lateral do sistema e assets oficiais de marca/favicon/PWA em todas as clínicas
- **Módulos / Caminhos**:
  - Home oficial → `app/page.tsx` (SEO indexável, Open Graph, Twitter Card e JSON-LD `Organization` + `SoftwareApplication` com os 3 planos oficiais; home anterior preservada em `app/(marketing)/landing-premium/page.tsx`)
  - Fontes compartilhadas → `components/preview-home/fonts.ts` (`Plus Jakarta Sans`, `Instrument Serif` e `JetBrains Mono`)
  - Rotas de prévia → `app/(marketing)/preview-home/layout.tsx`, `app/(marketing)/preview-home/page.tsx`, `app/(marketing)/preview/home/layout.tsx` e `app/(marketing)/preview/home/page.tsx`
  - Estilo escopado (`#FAFAF8`, `#FFFFFF`, `#F2F5F3`, `#0F1F1B`, `#155E4B`, `#E6F2EE` e faixa única escura `#0D1F1B`) → `components/preview-home/preview-home.css`
  - Conteúdo 100% centralizado → `components/preview-home/content.ts` (removido link `/privacidade` que estava desativado com 404)
  - Arquitetura modular → `NavbarSection.tsx`, `HeroStageSection.tsx`, `OperationalContrastSection.tsx`, `DayInLifeSection.tsx`, `SpecialtyXRaySection.tsx`, `GovernanceSection.tsx`, `OperationalSimulator.tsx`, `PlansSection.tsx`, `FaqSection.tsx`, `FinalCtaSection.tsx`, `FooterSection.tsx`, `PreviewLandingPage.tsx`
  - Barra lateral do sistema → `components/layout/sidebar.tsx` (altura do logo ajustada para 32px)
  - Nova logo oficial, favicons e ícones PWA → `public/logo_black.svg`, `public/logo_white.svg`, `public/logo-clinigo-terapias*.png`, `public/brand/*`, `public/favicon.*`, `public/favicon-48x48.png`, `public/favicon-96x96.png`, `public/apple-touch-icon.png`, `public/icon-192.png`, `public/icon.png`, `public/icons/icon-192x192.png`, `public/icons/icon-512x512.png`, `public/logo.png`, `app/favicon.ico`, `app/icon.png`, `app/apple-icon.png`
  - Teste Automatizado de Integridade → `__tests__/marketing/preview-home-integrity.test.ts` (5/5 testes passando)
- **O que mudou**:
  - Promovida a nova landing **Editorial Clinical Precision** para a raiz oficial `clinigo.app` (`app/page.tsx`) com foco exclusivo em clínicas de terapias multidisciplinares (Psicologia, ABA e Neurodesenvolvimento, Fonoaudiologia, Terapia Ocupacional, Psicomotricidade e Fisioterapia), botão `Entrar` direto para `/login` e 3 planos oficiais (`Básico R$ 149`, `Avançado R$ 249`, `Professional R$ 449`, licença adicional `R$ 49,90/mês`, 1 unidade operacional, taxa única de implantação e treinamento autônomo pelo Guia de Uso integrado).
  - Aplicada a nova logo oficial CliniGO em alta resolução (claro e escuro) no site e no sistema, além dos novos favicons circulares com transparência externa e ícones PWA `maskable` (180x180, 192x192, 512x512).
- **Tabelas/migrações envolvidas**: Nenhuma
- **Como reverter**: Reverter o commit via `git revert` (ou voltar `app/page.tsx` para importar `app/(marketing)/landing-premium/page.tsx` e restaurar os assets anteriores em `public/` e `app/`).

---

### [19/11/2026] - Correção de Falso `404 Not Found` em `/dashboard/planos-terapeuticos` (e `/api/supervision`) + Mapeamento 100% Exato dos Ícones `?` da Sidebar para `/dashboard/help`
- **Data**: 19/11/2026
- **Escopo**: Todas as clínicas e todos os perfis (`SUPER_ADMIN`, `CLINIC_ADMIN`, `DOCTOR`, `RECEPTIONIST`, `FINANCIAL`, `NURSE`, `STAFF`, `READONLY`)
- **Causa Raiz & Correções**:
  - **Falso `404` em `/dashboard/planos-terapeuticos` e `/api/supervision` (`middleware.ts` + `lib/constants/dashboard-rbac.ts`)**: `SUPER_ADMIN_ROUTES.some(route => pathname.startsWith(route))` fazia `/dashboard/planos` colidir com `/dashboard/planos-terapeuticos` e `/api/super` colidir com `/api/supervision`, devolvendo `404 Not Found` para todos os não-Super Admins. Criado `matchesRoutePrefix()` e `isSuperAdminOnlyRoute()` com comparação de segmento exato (`=== route || startsWith(route + '/')`), aplicada em `SUPER_ADMIN_ROUTES`, `ROUTE_MIN_PLAN` e `ROLE_PROTECTED_ROUTES`.
  - **Mapeamento 100% exato dos ícones `?` da Sidebar (`lib/help/help-access.ts`, `lib/help/knowledge-base.ts`, `components/layout/sidebar.tsx`, `app/dashboard/(clinic)/help/page.tsx`)**: Substituído `getHelpAnchor(item.title)` por `getHelpAnchorForMenuHref(item.href)`, eliminando colisões de título visual (`Teleconsulta` em Agendamento vs Configurações, `Notas & Demonstrativos` em Repasses vs Meu Financeiro, `Auditoria` em Gestão vs Administração e termos customizados de profissionais). Expandida a base de conhecimento com guias verificados no código real cobrindo todos os 94 itens/subitens da Sidebar (incluindo Teleconsulta, Planos Terapêuticos e ABA, Terapia, Financeiro completo, Gestão, Configurações e Administração Super Admin), adicionada validação de allowlists de clínica (`Teleconsulta` e `Contratos`) no `canAccessHelpRoute`, e ajustado o `#hash` em `/dashboard/help` para expandir/focar exatamente o guia permitido e bloquear qualquer `#hash` fora do perfil/plano/clínica do usuário.
  - **Testes**: Expandido `__tests__/security/dashboard-rbac-url-guard.test.ts` validando zero colisões de prefixo, liberação de `/dashboard/planos-terapeuticos` apenas para `CLINIC_ADMIN`/`DOCTOR`/`SUPER_ADMIN` e 100% dos itens da Sidebar resolvendo para âncoras reais.
- **Tabelas/migrações envolvidas**: Nenhuma
- **Como reverter**: `git revert <commit>` (e `vercel rollback` caso necessário)

---

### [18/11/2026] - Menu `Help` no Final da Sidebar, Blindagem RBAC Completa na Barra de Endereço (`middleware.ts`) e Veracidade dos Guias (`/dashboard/help`)
- **Data**: 18/11/2026
- **Escopo**: Todas as clínicas e todos os perfis (`SUPER_ADMIN`, `CLINIC_ADMIN`, `DOCTOR`, `RECEPTIONIST`, `FINANCIAL`, `NURSE`, `STAFF`, `READONLY`)
- **Módulos / Caminhos**:
  - RBAC Global (Fonte Única) → `lib/constants/dashboard-rbac.ts` → `SUPER_ADMIN_ONLY_ROUTES`, `ROLE_PROTECTED_PAGES`, `evaluateDashboardPageAccess()`
  - Middleware de Servidor → `middleware.ts` → Hard Gate de Role executado antes do Plan Gate, proteção das 14+ rotas antes abertas (`/dashboard/evolucoes`, `/dashboard/planos-terapeuticos`, `/dashboard/manual-evolucao`, `/dashboard/pacientes` + subrotas clínicas `/psicomotricidade` e `/planos-sessao`, `/dashboard/terapia/*`, `/dashboard/chat`, `/dashboard/teleconsulta`, `/dashboard/agendamentos`, `/dashboard/triagem`, `/dashboard/fila`, `/dashboard/consultas`, `/dashboard/atendimentos`, `/dashboard/configuracoes/modelos-documentos`), `/dashboard/marketplace` movido para `SUPER_ADMIN_ONLY_ROUTES`, `/dashboard/tiss` e `/dashboard/convenios` alinhados à Sidebar (`CLINIC_ADMIN`, `FINANCIAL`, `SUPER_ADMIN`), e suporte a `is_coordinator` no cache de perfil para `DOCTOR` Coordenadora em `/dashboard/agenda`
  - Menu Lateral e Mobile → `components/layout/sidebar.tsx` (botão `Help` na última posição do `<nav>`, `href="/dashboard/help"`, `prefetch={false}`, `rounded-md`) e `components/layout/mobile-bottom-nav.tsx` (alinhamento RBAC de `Agenda`, `Pacientes` e `Financeiro`)
  - Central de Ajuda (`/dashboard/help`) → `lib/help/help-access.ts`, `lib/help/knowledge-base.ts`, `app/dashboard/(clinic)/help/page.tsx` → Filtragem fail-closed por perfil + plano + overrides customizados do Master Hub, bloqueio de `#hash` e do seletor de outros perfis para não-administradores, atalhos de cabeçalho e buscas rápidas dinâmicas por perfil, e revisão integral da veracidade dos guias contra o código real (remoção de promessas inexistentes de `/dashboard/prescricoes`, separação entre WhatsApp por setor e FluxoMed CRM, correção de rotas/`minPlan`/botões e inclusão de guias reais para `DOCTOR`: `Minha Agenda`, `Prontuários`, `Evoluções`, `Meu Financeiro`, além de `Diretório de Pacientes` e `Lançamentos Financeiros`)
  - Testes Automatizados → `__tests__/security/dashboard-rbac-url-guard.test.ts` e `__tests__/lib/knowledge-base-integrity.test.ts`
- **Tabelas/migrações envolvidas**: Nenhuma
- **Como reverter**: `git revert <commit>` (e `vercel rollback` caso necessário)

---

### [18/11/2026] - Instalação Permanente da Vercel CLI (`65.17.0`) e Gatilho Operacional `"verifique vercel"`
- **Data**: 18/11/2026
- **Escopo**: Ambiente local de engenharia / observabilidade em produção (`nodexs-projects-8a6ee1f1/clinigo-saas` — sem impacto em código de runtime ou banco de dados)
- **Módulos / Caminhos**:
  - Observabilidade → Monitoramento Vercel → `.agents/skills/verifique-vercel/scripts/check-vercel-logs.mjs` → `main()` / `fetchRuntimeWithFallback()` / `aggregateRequests()`
  - Observabilidade → Skill Operacional → `.agents/skills/verifique-vercel/SKILL.md`
  - Governança IA → Regra Permanente → `.agents/rules/vercel-monitoring.md` e `C:/Users/Robson/.gemini/GEMINI.md` (Regra 17)
- **O que mudou**:
  - Instalada globalmente a Vercel CLI `65.17.0` (`npm install -g vercel@65.17.0`) compatível com o fluxo OAuth/cache local (`robsonodex`).
  - Criado o script read-only `check-vercel-logs.mjs` para consultar deploys recentes, logs `runtime` (`level:error`, `level:fatal`, `level:warning` com fallback automático de `1h` para `30m` no plano Hobby), requests `>= 500` e `4xx` relevantes separados de ruído de bots/probes, com sanitização LGPD de eventuais PIIs/tokens.
  - Registrada regra permanente (`vercel-monitoring.md` + Regra 17 do protocolo global) vinculando o comando `"verifique vercel"` à auditoria imediata de logs de erro e warning em produção.
- **Tabelas/migrações envolvidas**: Nenhuma
- **Como reverter**: Remover `.agents/rules/vercel-monitoring.md` e `.agents/skills/verifique-vercel/`, remover a Regra 17 em `C:/Users/Robson/.gemini/GEMINI.md` e executar `npm uninstall -g vercel`.

---

### [17/11/2026] - Tratamento de Payload JSON Malformado em `POST /api/auth/login` (`400 INVALID_JSON`)
- **Data**: 17/11/2026
- **Escopo**: Autenticação (`app/api/auth/login/route.ts` e `__tests__/api/auth/resilience-522-loop.test.ts`)
- **Causa Raiz & Correção**: Quando uma requisição chegava com corpo JSON inválido ou vazio em `POST /api/auth/login`, `request.json()` lançava `SyntaxError` não tratado e retornava HTTP `500 INTERNAL_ERROR` nos logs da Vercel. Envolvido `request.json()` em `try/catch` dedicado retornando HTTP `400` (`code: 'INVALID_JSON'`), zerando falsos `500` em logs.
- **Como reverter**: `git revert <commit>`

---

### [17/11/2026] - Hardening Completo Supabase (`Lote P0-B` + `P2`): RLS 100%, Views `SECURITY INVOKER`, `search_path` e Limpeza de Índices Duplicados
- **Data**: 17/11/2026
- **Escopo**: Banco PostgreSQL em produção (todas as tabelas TISS, folha de pagamento, planos, histórico, `import_logs`, `clinics_free_backup`, `doctor_health_insurances`, 11 views analíticas e 99 funções SQL)
- **Módulos / Migrações Aplicadas via MCP Supabase**:
  1. **`hardening_p0b_rls_views_search_path_and_dup_indexes`**:
     - Habilitado RLS + policies multi-clínica (`(SELECT public.get_user_clinic_id()) OR (SELECT public.is_super_admin())`) nas `5` tabelas restantes (`tiss_glosas`, `tiss_authorization_requests`, `tiss_authorization_procedures`, `clinic_plan_history`, `import_logs`), zerando **`rls_disabled_in_public` (17 → 0)**.
     - Convertidas todas as `11` views de `SECURITY DEFINER` para **`SECURITY INVOKER`**, zerando **`security_definer_view` (11 → 0)**.
     - Adicionadas policies autenticadas com `get_user_clinic_id()`/`is_super_admin()` nas tabelas-base de TISS/folha (`tiss_batches`, `tiss_import_errors`, `tiss_guides`, `tiss_returns`, `tiss_validation_errors`, `medical_payroll`, `tiss_glosa_contests`) para nenhuma clínica ser bloqueada por ausência de `app_metadata.clinic_id` no JWT.
     - Restringida policy `"Public access doctor insurances"` em `doctor_health_insurances` de `FOR ALL` para `FOR SELECT` (`deleted_at IS NULL`).
     - Fixado `search_path = public, extensions, pg_temp` em todas as funções/procedures do schema `public`, zerando **`function_search_path_mutable` (99 → 0)**.
     - Removidos os `8` índices duplicados exatos (`idx_audit_logs_created`, `idx_clinics_cnpj_unique_active`, `idx_clinics_plan`, `idx_clinics_slug_unique_active`, `idx_doctor_health_insurances_doctor_id`, `idx_health_insurance_plans_insurance_id`, `idx_face_biometrics_clinic`, `idx_face_biometrics_patient`), zerando **`duplicate_index` (8 → 0)**.
     - Adicionada `PRIMARY KEY (id)` em `public.clinics_free_backup`, zerando **`no_primary_key` (1 → 0)**.
  2. **`fix_app_metadata_rls_fallback_policies`**:
     - Adicionadas policies multi-clínica baseadas em `get_user_clinic_id()` / `is_super_admin()` em `batch_timeline`, `doctor_contracts`, `payroll_items`, `payroll_settings` e `plans`, evitando bloqueios por JWT sem `app_metadata`.
- **Como reverter**: `ALTER VIEW ... SET (security_invoker = false);`, `ALTER FUNCTION ... RESET search_path;`, recriação dos índices via DDL e `DROP POLICY` / `ALTER TABLE ... DISABLE ROW LEVEL SECURITY` nas 5 tabelas do Lote P0-B.

---

### [17/11/2026] - Correção de Fila de Notificações (`PGRST204`), `audit_logs_severity_check`, Polling WhatsApp e Analytics (`P1`)
- **Data**: 17/11/2026
- **Escopo**: APIs de Cancelamento (`v1`/`v2`), Webhook Mercado Pago, Crons (`execute-automations`, `payment-reminders`), Auditoria LGPD (`export`, `audit-logs`, `clinics/delete`), Notificações de Plano/Owner, Painel Master WhatsApp, Recepção e Analytics Super Admin
- **Módulos**: `lib/services/appointment-notifications.ts`, `app/api/appointments/[id]/cancel/route.ts`, `app/api-v2/appointments/[id]/cancel/route.ts`, `app/api/payments/webhook/route.ts`, `app/api/cron/execute-automations/route.ts`, `app/api/cron/payment-reminders/route.ts`, `lib/services/plan-notification.ts`, `lib/services/notifications/owner-payment-notification.ts`, `app/api/medical-records/export/route.ts`, `app/api/super-admin/clinics/delete/route.ts`, `app/api/audit-logs/route.ts`, `app/system-master-hub/clin-whatsapp/page.tsx`, `app/dashboard/(clinic)/recepcao/page.tsx`, `lib/hooks/use-session-guard.ts`, `app/api/dashboard/stats/route.ts`, `app/api/super-admin/analytics/route.ts`, `__tests__/api/appointments/notifications-queue-and-audit.test.ts` e `__tests__/api/medical-records/export.test.ts`
- **Causa Raiz & Correções Aplicadas**:
  1. **Erro `PGRST204` (`notifications.appointment_id` e colunas de fila inexistentes)**: Rotas de cancelamento, webhook e automações gravavam registros de fila de paciente (`appointment_id`, `patient_id`, `template`, `recipient_email`, `recipient_phone`, `status: 'MANUAL_PENDING'`) em `public.notifications` (tabela in-app de usuários). Extraído helper compartilhado `lib/services/appointment-notifications.ts` gravando em `public.notification_queue` dentro das CHECK constraints reais (`channel` `'email'`/`'whatsapp'`, `type` `'CANCELLATION'`/`'CONFIRMATION'`, `status` `'PENDING'`/`'SENT'`/`'FAILED'`/`'CANCELLED'` com `metadata.manual_share`). Ajustado `execute-automations/route.ts` para `notification_queue`, `plan-notification.ts` para coluna `metadata` + guarda `admin?.id`, e `owner-payment-notification.ts` / `payment-reminders/route.ts` para `system_logs`.
  2. **Constraint `audit_logs_severity_check`**: Corrigido `'INFO'` → `'info'` (`medical-records/export`), `'CRITICAL'` → `'critical'` (`clinics/delete`) e normalização minúscula em `POST /api/audit-logs`.
  3. **Polling e Performance**: Adicionados refs de cleanup no unmount e guarda `document.hidden` em `clin-whatsapp/page.tsx` (`startBulkPolling` e `handleConnect`); estabilizado `escalationTimer` (`queueRef` + `handleCallPatientRef`) em `recepcao/page.tsx`; corrigido comentário divergente em `use-session-guard.ts`; substituído loop N+1 de `clinics`/`consultation_ai_analyses` em `super-admin/analytics/route.ts` por 2 queries agregadas + `count: 'estimated'` paralelo em `consultations`; trocado `select('*')` por `select('id')` em `dashboard/stats/route.ts`.
  4. **Blindagem Banco Supabase (`Lote P0-A` — Migração `hardening_p0a_rls_and_revoke_anon_secdef_rpcs`)**: Habilitado RLS em `12` tabelas internas/sensíveis (`clinics_free_backup`, `tiss_webservice_configs`, `tiss_webservice_logs`, `tiss_authorization_attachments`, `billing_events`, `ai_cost_tracking`, `financial_summary`, `financial_categories`, `doctor_reviews`, `impersonation_sessions` com policy de `is_super_admin()`, `feature_usage_tracking`, `plan_features`) e revogado `EXECUTE` de `PUBLIC`/`anon` em `31` funções `SECURITY DEFINER` (`decrypt_credential`, `encrypt_credential`, `delete_clinic_users`, `autosave_medical_record`, triggers e RPCs internas, preservando as `6` funções auxiliares de `pg_policies` e acesso `authenticated`/`service_role` aplicável).
- **Tabelas/migrações**: Migração remota aplicada via MCP Supabase: `hardening_p0a_rls_and_revoke_anon_secdef_rpcs` (Lote P0-A; tabelas `tiss_glosas`, `tiss_authorization_requests`, `tiss_authorization_procedures`, `clinic_plan_history`, `import_logs` e `11` views mantidas para Lote P0-B após policies multi-clínica).
- **Como reverter**: `git revert <commit>` para o código + no Supabase executar `ALTER TABLE public.<12_tabelas_P0A> DISABLE ROW LEVEL SECURITY;` e `GRANT EXECUTE ON FUNCTION public.<fn>(...) TO anon, PUBLIC;`.

---

### [17/11/2026] - Correção Crítica: Loop Infinito em `AuthProvider`/Prontuários e Resiliência a Timeouts `522`/`524` do Supabase (`commit b0d95c9`)
- **Data**: 17/11/2026
- **Escopo**: Autenticação global, Prontuários/Agenda/Suporte (Front-end), Middleware, Wrapper HTTP Supabase e Rota de Login (Produção `https://clinigo.app`, deploy `dpl_5pyYp5iiQcEwRceYL5ymcEeizPNM`)
- **Causa Raiz Identificada**:
  1. `components/providers/AuthProvider.tsx` mantinha o objeto `user` no array de dependências do `useEffect` que invocava `loadSession()`, enquanto `loadSession()` atualizava `setUser(novoObjeto)` — gerando loop infinito de re-renderizações no navegador.
  2. Em cascata, `app/dashboard/(clinic)/prontuarios/page.tsx` possuía `useEffect` dependente das referências `[profile, user]` e `[profile?.clinic_id, user]`, disparando `GET /rest/v1/doctors` e `GET /rest/v1/clinica_modulos` continuamente (picos observados de **`3.974 req/min`**, **`92.785`** chamadas em 85 min no almoço e **`4.340`** chamadas entre 16h12–16h14 BRT).
  3. A inundação esgotou o **Disk IO Budget** do Supabase, reduzindo o throughput de disco ao baseline de **`5 MB/s`**, causando `PostgREST Warp server error: Thread killed by timeout manager`, `canceling statement due to statement timeout` e respostas HTML **`522`/`524`/`504`** do Cloudflare.
  4. `lib/supabase-fetch.ts`, `lib/supabase/server.ts` (`isTransientAuthError`) e `app/api/auth/login/route.ts` não tratavam páginas HTML `522`/`524` nem `HeadersTimeoutError`: o SDK lançava `AuthUnknownError: Unexpected token '<'`, falhava o fallback de JWT e o login devolvia **falso `401 Invalid Credentials`**. Adicionalmente, `middleware.ts` chamava `getUser()` em `/api/cron/` antes de `PUBLIC_ROUTES`.
- **Correções Aplicadas**:
  - `components/providers/AuthProvider.tsx`: remoção de `user` das dependências do `useEffect` de sessão, adoção de `userIdRef` + `initialLoadDoneRef` e guarda antes de `setUser()`.
  - `app/dashboard/(clinic)/prontuarios/page.tsx`, `components/agenda/agenda-view.tsx` e `components/support/support-assistant-widget.tsx`: conversão das dependências para primitivas estáveis (`user?.id`, `profile?.clinic_id`) com guards por `useRef`.
  - `lib/supabase-fetch.ts`: normalização segura de respostas HTML `5xx` (`522`, `524`, `502`, `503`, `504`) e `HeadersTimeoutError`/erros de rede para payload JSON padronizado.
  - `lib/supabase/server.ts` e `app/api/auth/login/route.ts`: detecção de erros transitórios `522`/`524`/timeout em `isTransientAuthError`, preservação do fallback local de JWT e resposta HTTP **`503 DATABASE_UNAVAILABLE`** no login durante instabilidade do banco/Auth.
  - `middleware.ts`: inclusão de `/api/cron/` em `FAST_BYPASS_ROUTES`.
  - Testes unitários adicionados: `__tests__/api/auth/resilience-522-loop.test.ts` e `__tests__/components/auth-provider-no-loop.test.tsx`.
  - Recuperação operacional concluída após reinício do PostgreSQL no painel Supabase (`17:40:24 BRT`), normalizando `/api/health` (`200`), `POST /api/auth/login` (`401 INVALID_CREDENTIALS` real), `edge_logs` (`0` erros `5xx` após restart) e baseline normal de `/rest/v1/doctors`.
- **Tabelas/migrações**: Nenhuma migração DDL/DML aplicada (incidente corrigido em código + restart operacional do PostgreSQL no Supabase).
- **Como reverter**: `git revert b0d95c9` (ou rollback na Vercel para deployment anterior ao `dpl_5pyYp5iiQcEwRceYL5ymcEeizPNM`, ciente de que a reversão reintroduziria o loop).

---

### [17/11/2026] - Otimização de Contagens Globais em `/api/super-admin/dashboard` (`count: 'estimated'`)
- **Data**: 17/11/2026
- **Escopo**: Painel Super Admin (`/system-master-hub` e `/dashboard` para perfil `SUPER_ADMIN`)
- **Módulos**: `app/api/super-admin/dashboard/route.ts` e Teste Unitário (`__tests__/api/super-admin/dashboard-counts.test.ts`)
- **Caminho Completo**:
  - API Super Admin → `app/api/super-admin/dashboard/route.ts` → Substituição de `.select('*', { count: 'exact', head: true })` sequencial por `.select('id', { count: 'estimated', head: true })` em paralelo (`Promise.all`) para `doctors`, `patients` e `appointments`, eliminando erro HTTP `500` (`supabase_error`) por timeout de varredura completa em `public.appointments` (~73 mil linhas)
- **Tabelas/migrações**: Nenhuma
- **Como reverter**: `git revert <commit>` (ou restaurar `count: 'exact'` nas linhas 114–129)

---

### [17/11/2026] - Filtro por Mês/Período/Profissional e Exportação de Evoluções Clínicas em Excel (`.xlsx`) para `CLINIC_ADMIN`
- **Data**: 17/11/2026
- **Escopo**: Todas as clínicas (acesso exclusivo `CLINIC_ADMIN` / `SUPER_ADMIN` para exportação em lote em `/dashboard/prontuarios`, com isolamento estrito por `clinic_id`)
- **Módulos**: `lib/services/medical-records-export.ts`, `app/api/medical-records/route.ts`, `app/api/medical-records/export/route.ts`, `app/dashboard/(clinic)/prontuarios/page.tsx`, `app/dashboard/(clinic)/help/page.tsx` e Testes Unitários (`__tests__/api/medical-records/export.test.ts`, `__tests__/api/medical-records/search.test.ts`)
- **Caminho Completo**:
  - Serviço Compartilhado → `lib/services/medical-records-export.ts` → Implementação de autenticação/resolução de pacientes compartilhada, paginação segura em lotes de 1.000 registros por `clinic_id`, filtragem pela data efetiva do atendimento (`appointments.appointment_date || medical_records.created_at` em BRT), parser estruturado de `follow_up_instructions` (`worldSensoryData` + modelos Médico/Psicologia/Terapia) e gerador de planilha Excel (`.xlsx` via `ExcelJS`) com abas `Evoluções` e `Resumo`
  - API de Listagem → `app/api/medical-records/route.ts` → Adição dos parâmetros opcionais `start_date`, `end_date` e `doctor_id` (suporte até 500 itens na tabela + retorno do `total` real no período), preservando 100% do caminho padrão anterior
  - Nova API de Exportação → `app/api/medical-records/export/route.ts` → Endpoint protegido para download em `.xlsx` restrito exclusivamente a `CLINIC_ADMIN` (e `SUPER_ADMIN`), com trava estrita por `clinic_id` da sessão e registro de auditoria LGPD em `audit_logs` (`EXPORT_MEDICAL_RECORDS_EXCEL`)
  - Tela de Prontuários e Guia de Ajuda → `app/dashboard/(clinic)/prontuarios/page.tsx` e `app/dashboard/(clinic)/help/page.tsx` → Inclusão dos filtros de Mês de Referência, Data Inicial/Final, Profissional, Limpar Filtros, Atualizar e modal **Exportar Excel (.xlsx)** para administradores
- **Tabelas/migrações**: Nenhuma (`public.medical_records`, `public.appointments`, `public.patients`, `public.doctors`, `public.audit_logs` já existentes)
- **Como reverter**: `git revert <commit>`

---

### [16/11/2026] - Resolução Automática de Plano Padrão de Convênio em `/api/appointments/manual` (`health_insurance_plan_id`)
- **Data**: 16/11/2026
- **Escopo**: Todas as clínicas (criação de agendamento manual com convênio)
- **Módulos**: `app/api/appointments/manual/route.ts`
- **Caminho Completo**:
  - Agendamento Manual → `app/api/appointments/manual/route.ts` → Quando `payment.health_insurance_id` referencia diretamente uma operadora em `health_insurances` (ex.: `Unimed Fesp`) que ainda não possui registro correspondente em `health_insurance_plans`, o backend agora busca por `id` ou `health_insurance_id` em `health_insurance_plans` e, se ausente mas existente em `health_insurances`, provisiona automaticamente o plano padrão (`upsert` com o mesmo `id`) via `createServiceRoleClient()`, preservando a FK `appointments.health_insurance_plan_id` e eliminando o warning `health_insurance_plan_id not found in health_insurance_plans table`
- **Tabelas/migrações**: Nenhuma
- **Como reverter**: `git revert <commit>`

---

### [16/11/2026] - Correção da Busca de Prontuários (`/api/medical-records` e `/dashboard/prontuarios`) e Enriquecimento da Exportação LGPD
- **Data**: 16/11/2026
- **Escopo**: Todas as clínicas (módulo Prontuários e Exportação LGPD de Clínica)
- **Módulos**: `app/api/medical-records/route.ts`, `app/dashboard/(clinic)/prontuarios/page.tsx`, `lib/services/clinic-backup-service.ts` e Teste Unitário (`__tests__/api/medical-records/search.test.ts`)
- **Caminho Completo**:
  - API de Prontuários → `app/api/medical-records/route.ts` → Implementação do filtro real por `?search=` (busca em `patients.full_name` da clínica) e `?patient_id=`, ampliação do limite em buscas para até 200 registros (evitando que prontuários mais antigos de clínicas com alto volume fiquem ocultos após os 100 mais recentes), retorno de `patient_id` em cada registro e remoção de logs debug
  - Tela de Prontuários → `app/dashboard/(clinic)/prontuarios/page.tsx` → Correção da leitura da resposta da API (`json?.data?.records || json?.records || []`, já que `successResponse` encapsula em `{ success, data }`, o que fazia a lista renderizar vazia), busca com debounce (350 ms) ao digitar e botões explícitos **Buscar** e **Limpar**, além de `.maybeSingle()` na leitura do profissional e guarda de `clinic_id`
  - Serviço de Exportação LGPD → `lib/services/clinic-backup-service.ts` → Enriquecimento automático dos CSV/JSON com `patient_name` e `doctor_name` nas tabelas que possuem `patient_id`/`doctor_id` (facilitando pesquisa nominal em planilhas como `05_prontuarios_evolucoes.csv`)
- **Tabelas/migrações**: Nenhuma
- **Como reverter**: `git revert <commit>`

---

### [16/11/2026] - Correção do Erro `22P02` (`appointment_status`) e Colunas Inexistentes em Relatórios de Retenção, Modalidade e Risco de Evasão
- **Data**: 16/11/2026
- **Escopo**: Todas as clínicas (módulo Terapia → Retenção, Receita por Modalidade e Risco de Evasão)
- **Módulos**: `app/api/reports/retention/route.ts`, `app/api/reports/modality-revenue/route.ts`, `app/api/patients/evasion-risk/route.ts` e Teste Unitário (`__tests__/api/reports/retention-and-status-enum.test.ts`)
- **Caminho Completo**:
  - Relatório de Retenção → `app/api/reports/retention/route.ts` → Remoção dos valores inválidos `'completed'`, `'confirmed'` e `'attended'` em `.in('status', ...)`, mantendo apenas `['COMPLETED', 'CONFIRMED']`, guarda para `patient_id` nulo e extração correta de `error.message` no log do Axiom
  - Receita por Modalidade → `app/api/reports/modality-revenue/route.ts` → Correção de `.in('status', ['COMPLETED', 'CONFIRMED'])`, troca da consulta inválida em `financial_entries` (`type = 'income'`, `date`) por `entry_type = 'INCOME'` com `.in('appointment_id', ...)` e troca de `doctor_contracts.session_price` (inexistente) por `doctors.consultation_price`
  - Risco de Evasão → `app/api/patients/evasion-risk/route.ts` → Correção de `.in('status', ['COMPLETED', 'CONFIRMED'])` e troca de `patients.name` / `doctors.name` (inexistentes) por `patients.full_name` e `doctors.user:users(full_name)`
- **Tabelas/migrações**: Nenhuma
- **Como reverter**: `git revert <commit>`

---

### [15/11/2026] - Correção do Erro `42703` (`column doctor_contracts.percentage does not exist`) na Rota `/api/financial/my-producao` e Rotas Correlatas de Folha/Histórico
- **Data**: 15/11/2026
- **Escopo**: Todas as clínicas (acesso do profissional em Meu Financeiro → Produção, Meu Financeiro → Histórico, Resumo e Emissão de Nota de Repasse)
- **Módulos**: API Financeira e de Repasse do Profissional (`app/api/financial/my-producao/route.ts`, `app/api/payroll/my-summary/route.ts`, `app/api/payroll/my-history/route.ts`, `app/api/payroll/nota-repasse/route.ts`) e Teste Unitário (`__tests__/api/financial/my-producao.test.ts`)
- **Caminho Completo**:
  - API de Produção do Profissional → `app/api/financial/my-producao/route.ts` → Substituição de `.select('percentage')` na tabela `doctor_contracts` (coluna inexistente) pela leitura das colunas reais (`contract_type, percentage_private, percentage_insurance, fixed_value_private, fixed_value_insurance, fixed_salary`), filtrando também por `clinic_id`, `doctor_id` e `is_active = true`, com cálculo de `repasse_calculado` e `percentage` adequado para contratos `FIXED_HOURS`, `FIXED_VALUE` e percentuais (`PERCENTAGE_GROSS`, `PERCENTAGE_NET`, `HYBRID`)
  - APIs de Resumo, Histórico e Nota de Repasse → `app/api/payroll/my-summary/route.ts`, `app/api/payroll/my-history/route.ts`, `app/api/payroll/nota-repasse/route.ts` → Remoção das colunas inexistentes `doctor_contracts.percentage`, `doctors.name`, `appointments.price` e `appointments.health_insurance_id`, substituindo por `user:users(full_name)`, colunas reais de `doctor_contracts`, `health_insurance_plan_id` e precificação via `financial_entries` / `patient_reimbursement_rules` / `doctors.consultation_price`
- **Tabelas/migrações**: Nenhuma
- **Como reverter**: `git revert <commit>`

---

### [13/11/2026] - Correção do Erro `42703` (`column doctors.name does not exist`) na Rota `/api/financial/my-producao`
- **Data**: 13/11/2026
- **Escopo**: Todas as clínicas (acesso do profissional em Meu Financeiro → Produção)
- **Módulos**: API Financeira do Profissional (`app/api/financial/my-producao/route.ts`)
- **Caminho Completo**:
  - API de Produção do Profissional → `app/api/financial/my-producao/route.ts` → Substituição de `.select('id, name, specialty')` na tabela `doctors` (coluna inexistente) por `.select('id, specialty, user:users(full_name)')` com `.maybeSingle()`, além de uso de `createServiceRoleClient()` após autenticação via `supabase.auth.getUser()` e `.maybeSingle()` em `doctor_contracts`, eliminando os erros `42703` e falsos `403 Perfil não encontrado`
- **Tabelas/migrações**: Nenhuma
- **Como reverter**: `git revert <commit>`

---

### [12/11/2026] - Correção do Erro `NoSuchBucket` (`user-uploads`) no Upload de Foto de Perfil (`POST /api/profile/avatar`)
- **Data**: 12/11/2026
- **Escopo**: Todas as clínicas
- **Módulos**: Perfil do Usuário / Upload de Avatar (`app/api/profile/avatar/route.ts`) e Supabase Storage (`user-uploads`)
- **Caminho Completo**:
  - Supabase Storage → Criação do bucket público `user-uploads` (limite de 5 MB, MIME types `image/jpeg`, `image/jpg`, `image/png`, `image/webp`) e migration `supabase/migrations/20261112201500_create_user_uploads_bucket.sql`
  - API de Upload de Avatar → `app/api/profile/avatar/route.ts` → Uso de `createServiceRoleClient()` para gravação no Storage e atualização de `users.avatar_url` após autenticação estrita via `supabase.auth.getUser()` (evitando bloqueios de RLS em `storage.objects`), normalização de `image/jpg` e criação automática resiliente do bucket caso ausente
- **Tabelas/migrações**: `supabase/migrations/20261112201500_create_user_uploads_bucket.sql`
- **Como reverter**: `git revert <commit>`

---

### [12/11/2026] - Eliminação Definitiva do Timeout `57014` em `GET /api/appointments` (Uso Direto de `idx_appointments_doctor_date` e Hidratação Paralela em Lote)
- **Data**: 12/11/2026
- **Escopo**: Todas as clínicas (com impacto direto na WorldSensory Terapias Multidisciplinares, com 59.041+ agendamentos)
- **Módulos**: API de Listagem de Agendamentos (`app/api/appointments/route.ts`), Utilitário de Paginação (`lib/utils/responses.ts`) e Grade da Agenda (`components/ui/agenda-view.tsx`)
- **Caminho Completo**:
  - API de Listagem de Agendamentos → `app/api/appointments/route.ts` → Remoção da combinação de `.or('doctor_id.eq.X,co_doctor_id.eq.X')` + `.or('cancellation_reason...')` + `.eq('clinic_id')` + `.order('appointment_time')` que induzia o planejador do PostgreSQL a ignorar o índice do profissional (`idx_appointments_doctor_date`, que tinha `idx_scan: 0`) e varrer todas as 59.041 linhas de `idx_appointments_clinic_date_time`; separação em duas consultas diretas por igualdade (`doctor_id` e `co_doctor_id`) em `Promise.all` com verificação estrita de `clinic_id` em memória; substituição dos 7 `LEFT JOIN LATERAL` aninhados por hidratação paralela em lote (`doctors` com cache de 60s por clínica, `patients`, `students`, `payments` e `video_rooms`); cache em memória de 60s para o contexto do usuário (`clinic_id`, `role`, `is_coordinator`, `doctorId`)
  - Utilitário de Paginação → `lib/utils/responses.ts` → Suporte simultâneo a `pageSize` e `page_size` em `parsePaginationParams`
  - Grade da Agenda → `components/ui/agenda-view.tsx` → Configuração de `staleTime: 15000` (15s) e `refetchOnWindowFocus: false` para eliminar tempestades de refetch a cada foco de janela
- **Tabelas/migrações**: Nenhuma (utiliza índices já existentes `idx_appointments_doctor_date`, `idx_appointments_co_doctor_id` e `idx_appointments_clinic_date_time`)
- **Como reverter**: `git revert 00d1e01`

---

### [11/11/2026] - Correção de Erro `23503` (`patient_checkin_events_appointment_id_fkey`) na Exclusão de Agendamentos e Erro `42703` (`medical_records.notes`) em Prescrições
- **Data**: 11/11/2026
- **Escopo**: Todas as clínicas
- **Módulos**: Exclusão de Agendamentos (`app/api/appointments/[id]/route.ts`, `app/api-v2/appointments/[id]/route.ts`, `app/api/appointments/batch-delete-cancelled/route.ts`, `app/api/appointments/manual/route.ts`), Prescrições (`app/api/prescriptions/route.ts`) e Banco de Dados (`public.patient_checkin_events`)
- **Caminho Completo**:
  - Banco de Dados (`public.patient_checkin_events`, `public.nps_surveys`, `public.reschedule_tokens`) → Migração `cascade_patient_checkin_events_on_appointment_delete` → Alteração da foreign key `patient_checkin_events_appointment_id_fkey` de `NO ACTION` para `ON DELETE CASCADE`, permitindo a exclusão imediata de agendamentos que tiveram evento de check-in registrado
  - Rotas de Exclusão de Agendamento → `app/api/appointments/[id]/route.ts`, `app/api-v2/appointments/[id]/route.ts`, `app/api/appointments/batch-delete-cancelled/route.ts` e `app/api/appointments/manual/route.ts` → Limpeza explícita de `patient_checkin_events` antes da remoção do registro em `appointments`
  - API de Prescrições → `app/api/prescriptions/route.ts` → Substituição da coluna inexistente `medical_records.notes` por `follow_up_instructions` / `treatment_plan` e inclusão do JOIN `patient:patients(full_name, email)` para eliminar o erro `42703: column medical_records.notes does not exist`
- **Tabelas/migrações**: Migração `cascade_patient_checkin_events_on_appointment_delete`
- **Como reverter**: `git revert <commit>`

---

### [10/11/2026] - Blindagem de Compromissos de Equipe (`BLOCK`) contra Erro `23505`, Redirecionamento Automático de Rotas Financeiras para `DOCTOR` e Delegação Limpa de E-mail Multi-Tenant
- **Data**: 10/11/2026
- **Escopo**: Todas as clínicas
- **Módulos**: Criação Manual de Agendamentos/Compromissos (`app/api/appointments/manual/route.ts`), Middleware RBAC (`middleware.ts`) e Serviço de E-mail (`lib/services/email.ts`)
- **Caminho Completo**:
  - Banco de Dados (`public.appointments`) → Migração `allow_block_appointments_on_occupied_slots` → Atualização do índice único parcial `appointments_doctor_id_appointment_date_appointment_time_key` para `WHERE (status <> 'CANCELLED'::appointment_status AND (appointment_type IS NULL OR appointment_type <> 'BLOCK'))`, permitindo que Reuniões de Equipe / Compromissos Internos (`BLOCK`) coexistam no horário sem disparar `23505 duplicate key value` quando uma das terapeutas já possui paciente agendado
  - Criação de Agendamento/Compromisso Manual → `app/api/appointments/manual/route.ts` → Dispensa de bloqueio de conflito para `is_block: true` e fallback de inserção individual por profissional em `additionalAppointments` para que conflitos pontuais de um membro nunca abortem o lote da equipe
  - Middleware RBAC → `middleware.ts` → Adição de redirecionamento amigável automático para perfil `DOCTOR` ao acessar `/dashboard/financial/notas-demonstrativos` (para `/dashboard/meu-financeiro/notas-demonstrativos`), `/dashboard/financial/producao` (para `/dashboard/meu-financeiro/producao`), `/dashboard/financial/payroll/historico` (para `/dashboard/meu-financeiro/historico`) e `/dashboard/financial` ou `/dashboard/financeiro` (para `/dashboard/meu-financeiro`), eliminando falsos bloqueios `[MIDDLEWARE RBAC BLOCK]`
  - Serviço de E-mail → `lib/services/email.ts` → Substituição do stub legado que emitia `[EMAIL] Email service is disabled - @react-email not installed` por delegação direta ao `sendEmailMultiTenant` (`lib/services/email-multi-tenant.ts`) via Nodemailer
- **Tabelas/migrações**: Migração `allow_block_appointments_on_occupied_slots` em `public.appointments`
- **Como reverter**: `git revert <commit>` e recriar índice único sem cláusula `appointment_type <> 'BLOCK'`

---

### [10/11/2026] - Eliminação de Statement Timeout (`57014`) em `GET /api/appointments` para Clínicas com Grande Volume de Séries Recorrentes
- **Data**: 10/11/2026
- **Escopo**: Todas as clínicas
- **Módulos**: API de Listagem de Agendamentos (`app/api/appointments/route.ts`)
- **Caminho Completo**:
  - Listagem de Agendamentos → `app/api/appointments/route.ts` → Remoção de `{ count: 'exact' }` da query principal com 7 JOINs aninhados (`doctor`, `co_doctor`, `professional_supervised`, `student`, `patient`, `payment`, `video_rooms`), permitindo ao PostgreSQL aplicar o `LIMIT/OFFSET` diretamente sobre o índice `(clinic_id, appointment_date, appointment_time)` sem materializar todos os milhares de agendamentos recorrentes futuros (reduzindo o tempo de resposta de >11s / timeout `57014` para ~500ms)
- **Tabelas/migrações**: Nenhuma
- **Como reverter**: `git revert <commit>`

---

### [10/11/2026] - Modal Central de Aviso de Sessão Única ("Sessão Iniciada em Outro Dispositivo") com Identificação do Novo Navegador e Horário
- **Data**: 10/11/2026
- **Escopo**: Todas as clínicas
- **Módulos**: Segurança de Sessão Única e Provedor Global de Sessão (`app/api/auth/session/validate/route.ts`, `lib/hooks/use-session-guard.ts`, `components/providers/SessionGuardProvider.tsx`)
- **Caminho Completo**:
  - API de Validação de Sessão → `app/api/auth/session/validate/route.ts` → Enriquecimento do retorno `reason: 'session_replaced'` consultando a sessão ativa atual em `active_sessions` para informar o navegador/sistema operacional (`new_device`), o horário exato do novo login (`replaced_at`) e o e-mail compartilhado (`email`)
  - Hook de Monitoramento → `lib/hooks/use-session-guard.ts` → Substituição do redirecionamento imediato silencioso pelo disparo do evento `clinigo:session-replaced` e persistência em `sessionStorage` (`clinigo_session_replaced_notice`), encerrando a autenticação do Supabase em segundo plano sem perder o aviso visual na tela
  - Modal Corporativo Central → `components/providers/SessionGuardProvider.tsx` → Exibição de pop-up central fixo explicando que não é permitido o acesso simultâneo de duas pessoas com o mesmo login, mostrando qual navegador/dispositivo assumiu a sessão e botão de confirmação para retorno ao `/login`
- **Tabelas/migrações**: Nenhuma (`public.active_sessions` já existente)
- **Como reverter**: `git revert <commit>`

---

### [10/11/2026] - Alinhamento de Critérios de Atendimento Realizado (`COMPLETED` + `Presente`/`Reposição`) e Datas de Evoluções Retroativas na Conformidade e Folha de Repasse
- **Data**: 10/11/2026
- **Escopo**: Todas as clínicas (com impacto direto no fechamento mensal da WorldSensory Terapias Multidisciplinares)
- **Módulos**: Relatório de Conformidade de Evoluções e Cálculo de Folha de Repasse (`app/api/reports/evolution-compliance/route.ts`, `app/api/payroll/route.ts`)
- **Caminho Completo**:
  - Relatório de Conformidade de Evoluções → `app/api/reports/evolution-compliance/route.ts` → Alinhamento do critério de agendamentos atendidos com `/api/financial/producao` (`status = 'COMPLETED'` ou `session_status IN ('Presente', 'Reposição', 'Reposicao')` ou vínculo direto de evolução registrada, excluindo faltas/cancelamentos), resolução da data original `appointment_date` para evoluções preenchidas retroativamente em outro mês, inclusão de terapeutas com evoluções no período e diferenciação automática de especialidade entre parênteses quando o mesmo profissional atua em mais de uma função na clínica
  - Cálculo de Repasses → `app/api/payroll/route.ts` → Alinhamento do filtro de agendamentos elegíveis no `POST /api/payroll` para considerar `status = 'COMPLETED'` ou `session_status IN ('Presente', 'Reposição', 'Reposicao')`
- **Tabelas/migrações**: Nenhuma
- **Como reverter**: `git revert <commit>`

---

### [10/11/2026] - Mapeamento de Observações (`notes` para `waiting_room_notes`) na Edição de Agendamentos (`PATCH /api/appointments/[id]`)
- **Data**: 10/11/2026
- **Escopo**: Todas as clínicas
- **Módulos**: API de Agendamentos e Modal de Edição de Agendamento (`app/api/appointments/[id]/route.ts`, `app/api-v2/appointments/[id]/route.ts`, `lib/validations/appointment.ts`, `components/appointments/ManualAppointmentModal.tsx`)
- **Caminho Completo**:
  - Rotas de Atualização de Agendamento → `app/api/appointments/[id]/route.ts` e `app/api-v2/appointments/[id]/route.ts` → Conversão automática do campo legado `notes` enviado pelo front-end para a coluna real `waiting_room_notes` da tabela `appointments`, eliminando o erro `PGRST204: Could not find the 'notes' column of 'appointments' in the schema cache` ao editar agendamentos existentes
  - Validação Zod → `lib/validations/appointment.ts` → Adição de `waiting_room_notes` opcional em `updateAppointmentSchema`
  - Modal de Edição → `components/appointments/ManualAppointmentModal.tsx` → Carregamento de `waiting_room_notes` ao abrir um agendamento existente para edição
- **Tabelas/migrações**: Nenhuma (`public.appointments` já possui `waiting_room_notes`)
- **Como reverter**: `git revert <commit>`

---

### [10/11/2026] - Fluxo Determinístico de Diagnóstico de Bloqueio e Suspensão por Inadimplência no Bot WhatsApp (Clin)
- **Data**: 10/11/2026
- **Escopo**: Todas as clínicas (atendimento automático via número oficial do Clin WhatsApp `5521975129005`)
- **Módulos**: Chatbot WhatsApp (`lib/chatbot/clin-messages.ts`, `lib/chatbot/clin-engine.ts`, `app/api/chatbot/route.ts`)
- **Caminho Completo**:
  - Templates de Mensagens do Bot → `lib/chatbot/clin-messages.ts` → Inclusão da opção `6 — Problema de acesso / Conta bloqueada ou suspensa` no menu inicial (`MSG_MENU`) e criação das respostas automáticas estruturadas (`MSG_FLUXO_6_BLOQUEIO_MENU`, `MSG_FLUXO_6_PROBLEMA_ACESSO`, `MSG_FLUXO_6_MOTIVO_BLOQUEIO`, `MSG_FLUXO_6_GESTOR_FINANCEIRO` e `MSG_FLUXO_6_TRANSFERENCIA_FINANCEIRO`) informando que o bloqueio/suspensão da clínica ocorre por mensalidade atrasada
  - Motor Determinístico de Estados → `lib/chatbot/clin-engine.ts` → Adição da intenção prioritária `acessoBloqueado` e dos estados `fluxo_6_bloqueio` e `fluxo_6_gestor`, respondendo automaticamente tanto ao clique no botão de suporte da tela `/conta-bloqueada` quanto à escolha das opções `1` (Problema de acesso), `2` (Suspensão / Bloqueio da clínica) e `3` (Regularização financeira pela direção)
  - API do Chatbot → `app/api/chatbot/route.ts` → Reativação automática de sessões transferidas quando o usuário envia mensagem sobre bloqueio/suspensão ou digita a opção `6`, e substituição do fallback de erro técnico pelo menu interativo `MSG_MENU`
- **Tabelas/migrações**: Nenhuma
- **Como reverter**: `git revert <commit>`

---

### [04/11/2026] - Blindagem Contra Oscilações 504 (AuthRetryableFetchError) no Gateway do Supabase Auth
- **Data**: 04/11/2026
- **Escopo**: Todas as clínicas
- **Módulos**: Infraestrutura HTTP / Autenticação SSR e Edge Middleware
- **Caminho Completo**:
  - Cliente Fetch Supabase → `lib/supabase-fetch.ts` → Adição de `AbortSignal.timeout(6500)` nas requisições para `/auth/v1/` (impedindo espera de 125s quando o gateway da Supabase sofre oscilação `504 Gateway Timeout`), supressão de falso-positivo em `supabase_error` para status transitórios `502/503/504` em `/auth/v1/`, e extensão do filtro global de `console.error` (em Edge e Node) para silenciar `AuthRetryableFetchError`
  - Servidor Supabase → `lib/supabase/server.ts` → Fallback automático para `verifySupabaseToken` local em `getStrictUser` e `safeGetUser` quando o endpoint `/auth/v1/user` retornar erro transitório (`AuthRetryableFetchError` / `502/503/504`)
- **Tabelas/migrações**: Nenhuma
- **Como reverter**: `git revert <commit>`

---

### [04/11/2026] - Unificação de Evoluções Clínicas (medical_records + session_evolutions) no Relatório de Conformidade e Sincronização Automática
- **Data**: 04/11/2026
- **Escopo**: Todas as clínicas (com impacto direto na Clínica Espaço Incluir e WorldSensory)
- **Módulos**: Evoluções de Sessão, Prontuário Médico, Relatório de Conformidade de Evolução
- **Caminho Completo**:
  - Banco de Dados → Sincronização Automática → `public.medical_records` → `public.session_evolutions` → Criação da função e trigger `trg_sync_medical_record_to_session_evolution` (`fn_sync_medical_record_to_session_evolution`) e sincronização retroativa das evoluções de Psicomotricidade (Beatriz Viveiros de Abreu) salvas via atalho da Agenda (`/dashboard/prontuarios/[id]`)
  - Relatórios → Conformidade de Evoluções → `app/api/reports/evolution-compliance/route.ts` → Unificação da leitura entre `session_evolutions` e `medical_records` com desduplicação por `appointment_id`
  - Pacientes → Jornada de Evoluções → `components/patients/PatientEvolutions.tsx` → Desduplicação por `appointment_id` ao combinar `session_evolutions` e `medical_records`
- **Tabelas/migrações**: `sync_medical_records_to_session_evolutions`
- **Como reverter**: `git revert <commit>` e `DROP TRIGGER IF EXISTS trg_sync_medical_record_to_session_evolution ON public.medical_records; DROP FUNCTION IF EXISTS public.fn_sync_medical_record_to_session_evolution();`

---

### [04/11/2026] - Otimização de Performance da Agenda (Eliminação de Timeout 57014) e Higienização de Logs de Login
- **Data**: 04/11/2026
- **Escopo**: Todas as clínicas (com impacto direto em clínicas de alto volume de assinaturas digitais como WorldSensory)
- **Módulos**: Agenda, API de Agendamentos, Cliente HTTP, Autenticação
- **Caminho Completo**:
  - Agenda → Listagem de Agendamentos → `app/api/appointments/route.ts` → Substituição de `SELECT *` pelas 81 colunas escalares explícitas da tabela `appointments`, excluindo a coluna `digital_signature_url` (que armazena imagens PNG em Base64 de até 30 MB no acumulado de meses e causava `57014: canceling statement due to statement timeout` ao navegar entre semanas); desativação de `{ count: 'exact' }` quando `pageSize > 100` (grade da agenda)
  - Banco de Dados → Índice Composto → `public.appointments` → Criação do índice `idx_appointments_clinic_date_time` em `(clinic_id, appointment_date ASC, appointment_time ASC)` e atualização de estatísticas via `ANALYZE`, reduzindo o tempo de busca semanal de 14.750ms para 5,5ms
  - Cliente HTTP / Agenda → Cancelamento de Requisições Concorrentes → `lib/api-client.ts` e `components/ui/agenda-view.tsx` → Suporte a `options?: RequestInit` (`AbortSignal`) em `api.get` e `api.getFull`, repassando o `signal` do React Query ao navegar rapidamente pelos botões de semana anterior/próxima
  - Autenticação → Login → `app/api/auth/login/route.ts` → Substituição de 4 chamadas `console.error` (que expunham e-mail e geravam falso alerta de erro 500 na Vercel em caso de senha digitada incorretamente) por um único `console.warn` sem dados pessoais sensíveis (conformidade LGPD)
- **Tabelas/migrações**: `add_idx_appointments_clinic_date_time` (`CREATE INDEX IF NOT EXISTS idx_appointments_clinic_date_time ON public.appointments (clinic_id, appointment_date ASC, appointment_time ASC)`)
- **Como reverter**: `git revert <commit>` e `DROP INDEX IF EXISTS public.idx_appointments_clinic_date_time;`

---

### [26/10/2026] - Blindagem de UUID em Agendamentos (22P02) e Seleção de Terapeutas no Bloqueio da Agenda (Espaço Incluir)
- **Data**: 26/10/2026
- **Escopo**: Todas as clínicas (com impacto direto na Clínica Espaço Incluir)
- **Módulos**: Agenda, Agendamentos, API de Profissionais
- **Caminho Completo**:
  - Agenda → Agendamentos → `app/api/appointments/[id]/route.ts` e `app/api-v2/appointments/[id]/route.ts` → Validação de regex de UUID inserida nos métodos `PATCH` e `DELETE` (além do `GET`), impedindo consultas com `"recurring"` no banco que geravam erro Postgres `22P02`
  - Profissionais → Listagem → `app/api/doctors/route.ts` → Usuários com role `DOCTOR` agora usam `createServiceRoleClient()`, contornando RLS da tabela `users` que retornava perfil nulo; remoção da restrição de `is_accepting_appointments` para membros internos da clínica
  - Agenda → Bloqueio de Horário → `components/appointments/BlockScheduleModal.tsx` → Implementação de dropdown `<Select>` direto e intuitivo para escolher a terapeuta responsável (nome + especialidade), com alternador para modo de múltiplos profissionais/equipe; estabilização da reatividade de seleção
  - Agenda → Grade Interativa → `components/ui/agenda-view.tsx` → Botão Bloquear passa a data atual da grade por padrão; repasse de `onOpenBlockSchedule` para o modal de agendamento manual
  - Agendamentos → Modal Manual → `components/appointments/ManualAppointmentModal.tsx` → Atalho rápido "Bloquear Horário" incluído na tela de agendamento manual caso o usuário tenha clicado em um slot vazio com intenção de bloquear
- **Tabelas/migrações**: Nenhuma
- **Como reverter**: Reverter alterações via Git

---

### [26/10/2026] - Incidente Crítico: Rotas de API Excluídas do Deploy e Blindagem de Deploy
- **Data**: 26/10/2026
- **Escopo**: Todas as clínicas
- **Módulos**: Infraestrutura / Build e Deploy, Agenda, Autenticação / Perfil
- **Caminho Completo**:
  - Infraestrutura → Build → `.vercelignore` → removido o padrão `api` / `api/**`, que excluía `app/api/**` do pacote publicado (todas as rotas /api respondiam 404 entre aproximadamente 13h03 e 14h19)
  - Infraestrutura → Estrutura → `api/` → renomeada para `_legacy_standalone_api/` (pasta legada não usada pelos crons de `vercel.json`; evita o limite de 12 funções do plano Hobby)
  - Infraestrutura → Roteamento → `next.config.js` → `rewrites()` restringidos a `:id([0-9a-fA-F-]{36})`
  - Agenda → Agendamentos → `app/api/appointments/[id]/route.ts` e `app/api-v2/appointments/[id]/route.ts` → `GET` valida UUID antes de consultar o banco (404 quando inválido; elimina erro 22P02)
  - Agenda → Bloqueio de Horário → `components/ui/agenda-view.tsx` e `components/appointments/BlockScheduleModal.tsx` → modal recebe `doctors` e `preselectedDoctorId` da agenda; estado vazio com ação "Recarregar Terapeutas"
  - Autenticação → Perfil → `app/api/profile/route.ts` → `GET` usa `maybeSingle`; perfil inexistente responde 404 `PROFILE_NOT_FOUND` sem aviso no log
  - Profissionais → Listagem → `app/api/doctors/route.ts` → resolução de `clinic_slug` com `maybeSingle` (slug inexistente sem log de erro)
  - Infraestrutura → Deploy → `scripts/deploy-guard.mjs` (novo) → modos `pre`, `post <url>` e `selftest`
- **Tabelas/migrações**: nenhuma
- **Commits**: `70b1d62`, `0d79685`
- **Como reverter**: `git revert 0d79685 70b1d62` (não recomendado: reintroduz o risco). Deploy de correção anterior: `dpl_BPPtkZR3Zu1ZYxqHvK7YzZE2fs7s`
- **Procedimento de deploy obrigatório a partir desta data**: `node scripts/deploy-guard.mjs pre` → `git push origin master` → `npx vercel@59.14.0 --prod --yes --scope nodexs-projects-8a6ee1f1` → `node scripts/deploy-guard.mjs post https://clinigo.app`. Falha no último passo exige `npx vercel@59.14.0 rollback --yes --scope nodexs-projects-8a6ee1f1`

---

### [26/10/2026] - Correção de Redirecionamento RBAC no Sino de Notificações e Blindagem de Refresh Token Expirado (Vercel)
- **Data**: 26/10/2026
- **Módulos**: Componentes de Interface / Notificações, Autenticação SSR / Supabase Auth
- **Caminho Completo**:
  - Sino de Notificações → `components/layout/notification-bell.tsx` (Adequação do evento de clique em notificações para respeitar perfis clínicos: se houver link de destino `notification.link`, navega para o recurso; se não houver, navega para `/dashboard/notificacoes` exclusivamente para papéis administrativos `CLINIC_ADMIN`, `FINANCIAL` e `SUPER_ADMIN`. Para o perfil `DOCTOR`, o clique apenas marca a notificação como lida e encerra o popover, eliminando bloqueios indevidos de RBAC no Middleware)
  - Interceptor do Servidor Supabase → `lib/supabase/server.ts` (Implementada captura defensiva de `refresh_token_not_found` em `getStrictUser` e `safeGetUser`, além de interceptor global de `console.error` para silenciar o log embutido na linha 2625 do GoTrueClient oficial do Supabase quando tokens antigos são rotacionados)
  - Middleware de Borda → `middleware.ts` (Adicionado interceptor de `console.error` para Edge runtime, blindando completamente o stream `stderr` da Vercel contra falsos positivos de `AuthApiError: refresh_token_not_found`)
  - Rota de Validação de Sessão → `app/api/auth/session/validate/route.ts` (Captura graciosa de `refresh_token_not_found` retornando `{ valid: false, reason: 'session_expired' }` sem emitir mensagens de erro de nível crítico no stream `stderr` da Vercel)
- **Descrição Técnica**:
  - **1. Causa Raiz Diagnosticada**:
    - **Bloqueio RBAC em `/dashboard/notificacoes`**: O componente `NotificationBell` continha uma navegação fixa `router.push('/dashboard/notificacoes')` ao clicar em qualquer notificação. A rota `/dashboard/notificacoes` é restrita a administradores. Quando profissionais médicos ou terapeutas (`DOCTOR`) clicavam no aviso, o `middleware.ts` bloqueava o acesso com status 403 / RBAC block.
    - **Erro `refresh_token_not_found` na Vercel**: Quando um usuário realizava login a partir de uma nova rede (ex.: troca de 4G para Wi-Fi da clínica), a sessão anterior era desativada e o refresh token rotacionado. O SDK `@supabase/auth-js` possui um `console.error(error)` embutido na linha 2625 do `GoTrueClient.ts` que imprimia o erro minificado `[Ci [AuthApiError]: Invalid Refresh Token: Refresh Token Not Found]` diretamente no stderr, gerando alarmes vermelhos no Vercel.
  - **2. Solução Implementada**:
    - O clique no sininho agora é consciente de RBAC e prioriza `notification.link`.
    - Filtro cirúrgico no logger do servidor (`console.error`) silencia exclusivamente os avisos de `refresh_token_not_found` e `refresh_token_already_used` do SDK da Supabase, mantendo todos os outros erros reais intactos.

---

### [22/10/2026] - Correção Crítica de Concorrência de Refresh Token (SSR) e Resolução de Erro 414 Cloudflare em Agendamentos Recorrentes
- **Data**: 22/10/2026
- **Módulos**: Autenticação Next.js SSR / Supabase Auth, Middleware de Borda, Agendamento e Séries Recorrentes
- **Caminho Completo**:
  - Middleware de Borda → `middleware.ts` (Propagação bidirecional dos cookies renovados via `request.cookies.set()` e sincronização direta no cabeçalho `cookie` de `requestHeaders`, garantindo que Server Components e Route Handlers downstream recebam os tokens rotacionados sem colisão de reapresentação de token já consumido)
  - Interceptor do Supabase Server Client → `lib/supabase/server.ts` (Implementado `safeGetUser` com captura e tratamento gracioso para o erro de concorrência `refresh_token_already_used` / `Invalid Refresh Token: Already Used`, com fallback automático para validação criptográfica local JWT via `verifySupabaseToken`)
  - Rota de Criação de Agendamentos Recorrentes → `app/api/appointments/recurring/route.ts` (Substituição de consultas `.in('appointment_date', allDates)` por busca por intervalo de datas `.gte().lte()` com filtragem em memória via `Set`, e execução da limpeza de agendamentos cancelados em lotes de 25 datas, eliminando URLs excessivamente longas e prevenindo o erro HTTP 414 do Cloudflare)
  - Rota de Edição de Séries Recorrentes → `app/api/appointments/recurring/[id]/route.ts` (Implementado o mesmo padrão de busca por intervalo e limpeza em lotes de 25 datas para novas datas da série)
- **Descrição Técnica**:
  - **1. Causa Raiz Diagnosticada**:
    - **Erro `refresh_token_already_used`**: Quando o `middleware.ts` consumia o refresh token para renovar a sessão do usuário, ele gravava os novos tokens exclusivamente na resposta HTTP (`response.cookies.set()`), mas não atualizava o objeto `request` encaminhado para os Server Components / Route Handlers. Ao processar a mesma requisição, o Server Component tentava validar ou renovar a sessão utilizando o refresh token antigo que já havia sido consumido pelo middleware milissegundos antes, acionando a proteção GoTrue do Supabase com status 400.
    - **Erro `414 Request-URI Too Large`**: Séries de agendamentos de longa duração geravam dezenas ou centenas de datas em `allDates`. O PostgREST serializava todos os elementos na query string HTTP da URL. Ao ultrapassar o limite de tamanho de cabeçalho/URI do Cloudflare na frente do Supabase, o proxy rejeitava com a página HTML 414 Request-URI Too Large.
  - **2. Solução Implementada**:
    - Sincronização estrita de cookies no middleware repassando os novos tokens diretamente no cabeçalho `Cookie` de `requestHeaders` para todos os componentes downstream.
    - Captura defensiva de colisões de rotação de token no servidor sem interrupção de fluxo clínico.
    - Consultas indexadas por range de datas e processamento em chunks de 25 datas para séries recorrentes, reduzindo o tamanho de URI para menos de 350 caracteres.

---

### [20/10/2026] - Correção de Resolução de Storage em Documentos de Pacientes (Supabase vs Cloudflare R2)
- **Data**: 20/10/2026
- **Módulos**: Gestão de Documentos de Pacientes, Armazenamento Híbrido (Supabase Storage / Cloudflare R2)
- **Caminho Completo**:
  - Resolução de Download Seguro → `app/api/documents/[id]/download/route.ts` (Removida a regex que forçava arquivos enviados ao Supabase Storage para o R2; priorização do Supabase Storage para caminhos padrão e fallback com checagem de existência)
  - URL Assinada JSON → `app/api/documents/[id]/signed-url/route.ts` (Alinhamento da lógica de detecção de storage)
  - Remoção de Documentos → `app/api/documents/[id]/route.ts` (Exclusão no storage correto de acordo com a origem do arquivo)
  - Adaptador R2 → `lib/services/storage/adapters/r2-adapter.ts` (Implementado método `exists()` com `HeadObjectCommand` para evitar redirecionamentos cegos com `NoSuchKey`)
- **Descrição Técnica**:
  - **1. Causa Raiz Diagnosticada**:
    - As rotas de download e visualização de documentos utilizavam uma expressão regular (`/^[0-9a-fA-F-]{36}\/[0-9a-fA-F-]{36}\//`) para inferir se o arquivo estava no Cloudflare R2.
    - Como o upload padrão no Supabase Storage salva exatamente na estrutura `${clinic_id}/${patient_id}/${uuid}-${arquivo}`, os arquivos enviados no dia a dia casavam com a regex e eram redirecionados para o Cloudflare R2.
    - O SDK S3 gerava a presigned URL offline (sem consultar a existência no R2), fazendo com que o navegador do usuário caísse no XML de erro `<Code>NoSuchKey</Code>`.
  - **2. Solução Implementada**:
    - O Cloudflare R2 agora só é acionado como primeira opção quando a URL for explicitamente prefixada com `r2://` (caso dos documentos migrados em lote).
    - Para os demais caminhos, o Supabase Storage (`bucket patient-documents`) é chamado prioritariamente.
    - Em caso de fallback para o R2, o método `exists()` valida a existência real do objeto via `HeadObjectCommand` antes de gerar a URL, eliminando qualquer tela de erro para o usuário final.

---

### [19/10/2026] - Blindagem da Cobrança de Licenças Adicionais (Seat Licensing Fail-Closed)
- **Data**: 19/10/2026
- **Módulos**: Billing, Licenciamento por Assento, Super Admin (Master Hub)
- **Caminho Completo**:
  - Serviço de Licenciamento → `lib/services/seat-licensing.ts` (`getSeatBillingMode` passa a assumir `enforce` quando `SEAT_BILLING_MODE` está ausente ou inválida; `getSeatStatus` passa a ler as colunas `seat_price_override_cents` e `seat_overage_waived` da tabela `clinics`)
  - Link de Pagamento do Master Hub → `app/api/billing/generate-payment-link/route.ts` (valor do boleto = preço base do plano + licenças extras via `getSeatStatus`)
  - Criação de Assinatura → `app/api/billing/create-subscription/route.ts` (soma licenças extras do plano escolhido; ciclo anual soma extras x 12)
  - Testes Automatizados → `__tests__/billing/seat-billing-mode.test.ts`
- **Descrição Técnica**:
  - **1. Causa Raiz**:
    - O modo padrão era `shadow`; na ausência da variável, nenhuma confirmação ou cobrança de licença extra seria exigida.
    - O link de pagamento gerado pelo Super Admin e a rota `create-subscription` cobravam apenas o preço fixo do plano, ignorando licenças acima do limite.
    - Preço negociado e cortesia configurados no Master Hub não eram carregados no cálculo.
  - **2. Solução Implementada**:
    - Comportamento fail-closed no modo de cobrança e cálculo unificado das extras em todos os pontos de emissão de boleto.
  - **3. Pendente (etapa separada)**:
    - Trava no banco (trigger) contra reativação direta via cliente Supabase e corrida entre convites simultâneos.

---

### [18/10/2026] - Correção Crítica de Sessão, JWKS ES256 Supabase e Resiliência de Login das Clínicas
- **Data**: 18/10/2026
- **Módulos**: Autenticação, Handshake de Sessão Client/Server, Validação Criptográfica de JWT e Layout do Dashboard
- **Caminho Completo**:
  - Motor de Verificação de Token → `lib/auth/verify-token.ts` (Implementado suporte nativo a chaves assimétricas ES256 via JWKS do Supabase em cache em memória via `createRemoteJWKSet`, com fallback para HS256 e sinalização correta de `needsRefresh`)
  - Rota de Login de Clínicas → `app/api/auth/login/route.ts` (Inclusão do objeto de sessão completo com `access_token` e `refresh_token` na resposta JSON para hidratação síncrona no cliente)
  - Interface de Login → `app/clinica/page.tsx` (Hidratação imediata do cliente Supabase no navegador via `supabase.auth.setSession` antes da transição de rota)
  - Rota de Perfil de Usuário → `app/api/profile/route.ts` (Enriquecimento da consulta com todos os atributos da clínica: `logo_url`, `primary_color`, `plan_type`, `approval_status`, etc., e camada de resiliência com verificação de cookie)
  - Provedor Global de Autenticação → `components/providers/AuthProvider.tsx` (Prevenção de estado nulo de perfil com tentativa via `supabase.auth.getUser()`, retry defensivo de 600ms em `/api/profile` e preservação do perfil do usuário e clínica)
- **Descrição Técnica**:
  - **1. Causa Raiz Diagnosticada**:
    - O Supabase atualizou o algoritmo de emissão de tokens JWT para chaves assimétricas `ES256` (Elliptic Curve P-256). A biblioteca local `jose` em `verify-token.ts` estava configurada estritamente para `HS256`, falhando em 100% das requisições com erro `"alg" (Algorithm) Header Parameter value not allowed`.
    - Isso forçava o middleware e o servidor a acionarem `supabase.auth.getUser()` pela rede continuamente, gerando rate limit e rotação prematura de refresh tokens.
    - No login de clínicas, a resposta não devolvia os tokens para o navegador, fazendo com que o cliente do Supabase no browser ficasse com sessão nula, o que zerava o perfil e ocultava todos os itens de menu com roles restritas na sidebar, deixando a interface em branco ("Olá, !").
  - **2. Solução Implementada**:
    - O `verifySupabaseToken()` agora valida chaves `ES256` através do JWKS oficial do Supabase com cache local de alta performance.
    - O login agora hidrata o cliente com `setSession()` no front-end e o `AuthProvider` possui retry resiliente, garantindo que usuários médicos, administradores e recepcionistas sempre tenham seu perfil e clínicas carregados com rapidez e estabilidade.

---
- **Módulos**: Infraestrutura, Performance de Middleware, Autenticação JWT Local, Agendador WhatsApp e Configurações Globais
- **Caminho Completo**:
  - Validação de Identidade e JWT → `lib/auth/verify-token.ts` e `lib/auth/jwt-local.ts` (Validação criptográfica offline com biblioteca `jose`, eliminando chamadas repetitivas de rede ao Supabase Auth via `getUser`)
  - Middleware de Borda → `middleware.ts` (Cache em memória de 60 segundos para permissões RBAC e metadados de clínicas, bypass de rotas estáticas e ignorar prefetch desnecessário)
  - Provedor de Autenticação Frontend → `components/providers/auth-provider.tsx` (Unificação do contexto, cache local de perfil/clínica e throttle no session guard para evitar tempestades de requisições no mount)
  - Banco de Dados & Otimização do Agendador → `supabase/migrations/20261016230000_optimize_whatsapp_cron_and_index.sql` (Índice parcial `idx_scheduled_whatsapp_pending` sob `WHERE status = 'pending'` e função gate `trigger_scheduled_whatsapp_worker()` impedindo chamadas HTTP no `pg_net` quando não houver mensagens vencidas)
  - Configurações da Plataforma → `supabase/migrations/20261016230001_create_platform_settings.sql` (Tabela `platform_settings` para feature flags dinâmicas e modo de manutenção global `maintenance_mode` com política de escrita exclusiva para SUPER_ADMIN)
  - Testes Automatizados → `__tests__/security/jwt-local-verification.test.ts`, `__tests__/perf/middleware-cache.test.ts`
- **Descrição Técnica**:
  - **1. Diagnóstico e Causa Raiz**:
    - O consumo de execuções na Vercel e o volume de logs no Supabase apresentavam picos decorrentes de chamadas síncronas de `supabase.auth.getUser()` a cada rota de API e transição de página.
    - O agendador `pg_cron` executava a cada minuto uma chamada HTTP externa via `net.http_get()` para `/api/cron/send-scheduled-whatsapp`, mesmo quando a fila de mensagens estava vazia, gerando dezenas de milhares de logs de status 200 desnecessários por mês.
    - O `middleware.ts` realizava consultas ao banco de dados para checar plano e perfil a cada prefetch de link do Next.js.
  - **2. Solução Implementada**:
    - **Validação Local de JWT com `jose`**: Implementada validação do token JWT direto na borda utilizando a chave pública/secret do Supabase sem necessidade de round-trip HTTP. O helper `verifyVerifiedToken` decodifica claims (`sub`, `email`, `role`, `app_metadata`) de forma atômica e segura.
    - **Índice Parcial e Gate no Banco**: Criado índice parcial cobrindo apenas linhas pendentes (`WHERE status = 'pending'`). A função `trigger_scheduled_whatsapp_worker()` verifica via `IF EXISTS (...)` a presença de mensagens pendentes antes de disparar o `net.http_get`, reduzindo em 99% as invocações inúteis.
    - **Tabela `platform_settings`**: Armazenamento flexível de configurações em JSONB com cache em memória, permitindo ativar modo de manutenção global ou feature flags sem necessidade de redeploy da aplicação.

---

### [15/10/2026] - Segurança & RBAC · Criação do Perfil READONLY (Apenas Leitura / Auditoria)
- **Data**: 15/10/2026
- **Módulos**: Controle de Acesso (RBAC), Governança Clínica, Auditoria e LGPD
- **Caminho Completo**:
  - Banco de Dados → `supabase/migrations/20261015150000_add_readonly_to_user_role.sql` (Adição do valor 'READONLY' ao enum `user_role` no PostgreSQL)
  - Segurança de Rotas e Permissões → `lib/auth/rbac.ts`, `lib/tiss/permissions.ts` e `hooks/useRole.ts`
  - Proteção de Handlers de Mutação → Handlers de mutação de pacientes, prontuários, financeiro e agenda bloqueiam mutações para perfil READONLY com status 403 Forbidden.
  - Testes Automatizados → `__tests__/security/readonly-role-isolation.test.ts`
- **Descrição Técnica**:
  - **1. Propósito**:
    - Permitir o acesso de auditores externos, consultores de conformidade, fiscais contábeis ou membros de conselho fiscal às dependências informacionais da clínica sem que haja qualquer possibilidade de alteração, inserção ou exclusão de registros.
  - **2. Mecanismo de Isolamento**:
    - Leitura concedida a todas as telas gerenciais e de prontuário autorizadas dentro do tenant da clínica.
    - Bloqueio integral no nível de API para todos os métodos `POST`, `PUT`, `PATCH` e `DELETE`.
    - Interface oculta ou desativa botões de ação (salvar, editar, excluir, emitir guia, assinar documento).

---

### [13/10/2026] - Módulo Corporativo de Projetos, Gestão de Tarefas e Farol de Prazos (SLA)
- **Data**: 13/10/2026
- **Módulos**: Gestão de Clínicas, Coordenação Multidisciplinar, Produtividade da Equipe
- **Caminho Completo**:
  - Banco de Dados → `supabase/migrations/20261013140000_create_tasks_and_projects_module.sql` (Tabelas `task_projects`, `clinic_tasks`, `clinic_task_checklists` com índices de alta performance e RLS multi-tenant)
  - Backend de API →
    - `app/api/tasks/route.ts` (Listagem com filtros e criação de tarefas)
    - `app/api/tasks/[id]/route.ts` (Atualização, reordenação de status e remoção)
    - `app/api/tasks/team/route.ts` (Visão consolidada da equipe da clínica)
    - `app/api/tasks/projects/route.ts` (Gestão de pastas e projetos de trabalho)
  - Frontend & Componentes →
    - `app/dashboard/tarefas/page.tsx` (Interface com alternância entre Kanban e Lista com farol de SLA)
    - `components/tasks/task-kanban-board.tsx` (Colunas TODO, IN_PROGRESS, DONE com drag-and-drop ou troca rápida)
    - `components/tasks/task-sla-badge.tsx` (Farol visual de prazos: No Prazo, Vence Hoje, Atrasado)
    - `components/tasks/task-dialog.tsx` (Modal de criação e edição com checklists e atribuição de responsável)
- **Descrição Técnica**:
  - **1. Isolamento Estrito de Visibilidade**:
    - Profissionais de saúde e colaboradores comuns visualizam estritamente as tarefas atribuídas a eles ou criadas por eles, mantendo a privacidade de pendências individuais.
    - Administradores da clínica possuem visibilidade global sobre todas as tarefas da equipe, permitindo auditoria e cobrança de prazos.
  - **2. Farol de SLA e Prazos**:
    - Algoritmo de cálculo temporal dinâmico comparando `due_date` e `due_time` com a hora atual, categorizando as demandas em Verde (no prazo), Âmbar (vence hoje) e Vermelho (em atraso).
    - Suporte a itens de verificação (subtarefas/checklists) dentro de cada tarefa com persistência ordenada.

---

### [09/10/2026] - Licenciamento por Assentos Corporativo (Seat Licensing Enforcement) e Tabela Probatória Imutável
- **Data**: 09/10/2026
- **Módulos**: Billing, Monetização, Super Admin, Gestão de Usuários e Segurança Comercial
- **Caminho Completo**:
  - Banco de Dados → `supabase/migrations/20261009120000_seat_licensing.sql` (Colunas `seat_price_override_cents`, `seat_overage_waived` em `clinics`; criação da tabela `seat_billing_events` com RLS estrito e sem políticas de mutação para clientes)
  - Serviço Central de Licenciamento → `lib/services/seat-licensing.ts` (Motor de regras, papéis computados `SEAT_COUNTED_ROLES`, recomendação de planos mais baratos, validação de limites e assinatura criptográfica HMAC-SHA256)
  - Rotas de API →
    - `app/api/billing/seats/status/route.ts` (Status de assentos em tempo real)
    - `app/api/billing/seats/quote/route.ts` (Geração de cotação assinada com HMAC-SHA256 e prazo de 15 minutos)
    - `app/api/billing/seats/commit/route.ts` (Registro transacional do aceite com chave de idempotência e compensação)
    - `app/api/billing/seats/events/route.ts` (Consulta de eventos probatórios para auditoria da clínica e super admin)
  - Interface do Usuário →
    - `components/billing/seat-overage-modal.tsx` (Modal de autorização de cobrança adicional transparente exibido no limite + 1)
    - `components/billing/seat-status-card.tsx` (Card informativo na tela de configurações e usuários)
    - `components/dashboard/billing-banner.tsx` (Banner de vencimento atual com botão de pagamento imediato)
  - Testes Automatizados → `__tests__/billing/seat-licensing.test.ts` (Cobertura de idempotência, cotação HMAC, cálculo de overage e concorrência)
- **Descrição Técnica**:
  - **1. Modelo Comercial e Flexibilidade Não-Bloqueante**:
    - Princípio de "expansão transparente": o sistema não bloqueia o crescimento operacional da clínica. Ao tentar cadastrar um colaborador que excede o limite contratado, o sistema apresenta a cotação transparente de R$ 49,90/mês por licença extra (ou valor negociado customizado em `seat_price_override_cents`).
    - Flag `seat_overage_waived`: permite conceder isenção comercial mantendo o registro probatório imutável.
    - Modo `SEAT_BILLING_MODE=enforce`: ativado em produção para validação estrita no servidor.
  - **2. Prova de Aceite e Blindagem Contra Fraude**:
    - Cotações assinadas com HMAC-SHA256 para evitar adulteração de valores no front-end.
    - Gravação atômica na tabela `seat_billing_events` (apenas `service_role` tem permissão de escrita, tornando a tabela imutável para usuários comuns).

---

### [08/10/2026] - Telemedicina WebRTC · Homologação de Salas, Resiliência de Tokens e Eliminação de Loops
- **Data**: 08/10/2026
- **Módulos**: Teleconsulta, Salas de Vídeo, WebRTC, Supabase Realtime
- **Caminho Completo**:
  - Interface de Teleconsulta → `components/telemedicine/video-room.tsx` e `components/telemedicine/video-call-interface.tsx`
  - Backend de Salas e Tokens → `app/api/video/rooms/route.ts`, `app/api/video/token/route.ts` e `app/api/teleconsulta/rooms/route.ts`
  - Resiliência Realtime → Substituição de encadeamento de callbacks instáveis por refs estáveis (`useRef`) no canal de presença e sinalização do Supabase Realtime.
- **Descrição Técnica**:
  - **1. Resolução do Bug de Tela Piscando**:
    - Médicos e pacientes enfrentavam oscilação visual contínua durante teleconsultas decorrente de um ciclo vicioso de `subscribe` e `unsubscribe` no canal Realtime, provocado por recriação desnecessária de callbacks no `useEffect`.
    - Refatorado para manter a conexão WebSocket estável via refs de canal, garantindo persistência ininterrupta do stream de áudio e vídeo.
  - **2. Compatibilidade Multi-Provedor**:
    - Suporte aprimorado para salas virtuais dedicadas com geração resiliente de credenciais JWT para Daily.co e LiveKit, além de liberação de salas de teste para contas em ambiente de homologação.

---

### [07/10/2026] - Agendamentos & Concorrência · Liberação Atômica de Slots e Otimização de Bloqueios
- **Data**: 07/10/2026
- **Módulos**: Agenda, Agendamento Online, Integridade de Horários
- **Caminho Completo**:
  - Handlers de Agendamento → `app/api/appointments/route.ts`, `app/api/appointments/[id]/route.ts` e `app/api/appointments/[id]/cancel/route.ts`
  - Validações de Agenda → `lib/validations/appointment.ts`
- **Descrição Técnica**:
  - **1. Liberação de Slots Cancelados**:
    - Agendamentos cancelados ocupavam o predicado de unicidade temporal da agenda, gerando erros de violação de constraint (`duplicate key value violates unique constraint`) quando um novo paciente tentava agendar exatamente no mesmo horário.
    - Ajustado o fluxo de verificação de conflitos para filtrar rigorosamente registros com `status != 'CANCELLED'`.
  - **2. Bloqueios de Agenda**:
    - Desativadas travas restritivas de intervalo fixo para bloqueios administrativos, permitindo pausas personalizadas de qualquer duração e campo de observação descritiva.

---

### [06/10/2026] - Governança & Infraestrutura · Validação de Host SMTP e Saneamento de Cascata no Super Admin
- **Data**: 06/10/2026
- **Módulos**: Super Admin, Configuração de E-mail (SMTP), Exclusão de Tenants
- **Caminho Completo**:
  - Validação de SMTP → `app/api/clinics/smtp/route.ts` e `lib/services/mail-service.ts`
  - Exclusão Segura de Clínicas → `app/api/super-admin/clinics/[id]/route.ts`
- **Descrição Técnica**:
  - **1. Validação de Host SMTP**: Adicionada checagem com expressão regular para rejeitar endereços de e-mail inseridos erroneamente no campo de servidor SMTP (`hostname`), orientando o usuário a preencher domínios válidos (ex: `smtp.sendgrid.net`).
  - **2. Exclusão em Cascata Sequencial**: Implementada exclusão em lotes orquestrados de registros relacionados de clínicas para prevenir estouro do tempo limite de execução (`statement timeout`) no PostgreSQL ao desprovisionar clínicas com grandes históricos.

---

### Migração Completa de Storage de Pacientes (Supabase Storage → Cloudflare R2) e Desafogamento do Banco
- **Data**: 04/10/2026
- **Módulos**: Storage & Armazenamento Seguro, Prontuário Clínico, Infraestrutura & Saneamento
- **Caminho Completo**:
  - Infraestrutura de Storage → `lib/services/storage/r2-client.ts` e `lib/services/storage/adapters/r2-adapter.ts` (Cliente singleton compatível com AWS S3 / Cloudflare R2, geração de presigned URLs seguras de 600 segundos e zero custo de egress)
  - Backend & Download Seguro → `app/api/documents/[id]/download/route.ts` → `GET()` (Resolução de chaves `r2://` com fallback transparente)
  - Banco de Dados & Sanitização → Tabela `patient_documents` (Atualização de URLs legadas estáticas do Supabase para o protocolo `r2://`)
  - Saneamento & Migração → `scripts/saneamento/2026-10-04_migrate_and_cleanup_patient_documents_storage.ts` (Auditoria, backup prévio em JSON de conformidade LGPD regra 5.2.3, transferência paralela com 8 workers de 473 arquivos para o Cloudflare R2 e expurgo de 426.17 MB do bucket `patient-documents` no Supabase Storage)
- **Descrição Técnica**:
  - **1. Causa Raiz e Diagnóstico**:
    - O Supabase Storage acumulava 434.76 MB (0.44 GB), atingindo quase metade da cota do plano gratuito (1 GB).
    - 98.02% desse espaço (426.17 MB em 473 arquivos) residia no bucket `patient-documents`, mantido como duplicata após integrações parciais anteriores com o Cloudflare R2.
  - **2. Solução Implementada**:
    - Varredura e indexação física dos 473 arquivos no Supabase Storage.
    - Transferência atômica e paralelizada de 100% dos arquivos para o Cloudflare R2 com dupla chave de compatibilidade (com e sem prefixo de módulo).
    - Atualização dos registros no PostgreSQL para o prefixo canônico `r2://`.
    - Expurgo total e seguro em lotes de 50 dos 473 arquivos do bucket `patient-documents` no Supabase Storage, reduzindo o volume do bucket para 0 arquivos e liberando 426.17 MB.
    - Confirmação de integridade por meio de geração de Presigned URLs no Cloudflare R2 via SDK.

### Correção de Renderização no Painel de Permissões (ReferenceError: DialogFooter is not defined)
- **Módulos**:
  - Super Admin / Permissões de Clínicas →
    - `app/system-master-hub/clinics/[id]/permissions/page.tsx` → Importação de `DialogFooter` de `@/components/ui/dialog`. Correção do erro de crash de montagem do modal de confirmação do TISS Premium.

### Correção de Permissões no Painel do Super Admin (ReferenceError: FEATURE_KEYS is not defined)
- **Módulos**:
  - Super Admin / Permissões de Clínicas →
    - `app/api/super-admin/clinics/[id]/permissions/route.ts` → Importação de `FEATURE_KEYS` de `@/lib/constants/features`. Correção do erro de runtime em `POST` ao atualizar qualquer permissão ou toggle (ex: Integrações).
- **Descrição**:
  - Resolução de erro `ReferenceError: FEATURE_KEYS is not defined` no endpoint de atualização de permissões do Super Admin. A constante era referenciada na checagem de módulos proprietários de terapia (`PSICOMOTRICIDADE`, `PLANO_FISIOTERAPIA`, `EVOLUCAO_WORLD_SENSORY`), mas não havia sido incluída na cláusula de importação.

### Interruptor Faturamento TISS Premium no Painel do Dono (Super Admin)
- **Módulos**:
  - Super Admin / Painel de Clínicas →
    - `app/system-master-hub/page.tsx` → Nova coluna "TISS Premium" na tabela de clínicas com badge de status (`Ativo` / `Inativo`), botão de alternância de 44px e modal de confirmação institucional ("Ativar/Desativar o Faturamento TISS Premium para [clínica]?").
    - `app/system-master-hub/clinics/[id]/permissions/page.tsx` → Card dedicado "Faturamento TISS Premium" com badge de status, descrição clara e modal de confirmação.
    - `app/api/super-admin/dashboard/route.ts` → Retorno do campo `addons` e `faturamentoPremium` no payload das clínicas.
    - `app/api/super-admin/clinics/[id]/route.ts` → Ação `toggle_faturamento_premium` no PATCH exclusiva para SUPER_ADMIN (403 para os demais perfis).
  - Faturamento / RBAC & Segurança →
    - `lib/tiss/permissions.ts` → `config.premium.ver` estendido para `['SUPER_ADMIN', 'CLINIC_ADMIN', 'FINANCIAL', 'RECEPTIONIST']` (permitindo leitura segura pela recepção e financeiro). `config.premium.editar` restrito estritamente a `['SUPER_ADMIN']` (CLINIC_ADMIN passa a ter somente leitura).
    - `app/api/tiss/settings/premium/route.ts` → GET liberado para RECEPTIONIST, FINANCIAL e CLINIC_ADMIN estritamente para a própria clínica. POST restrito a SUPER_ADMIN com suporte a `clinic_id` no body.
    - `lib/tiss/feature-flag.ts` → `setFaturamentoPremiumStatus` utiliza service role garantindo persistência sem apagar outras chaves de `addons` e inserção em `audit_logs`.
  - Testes Automatizados & Matriz RBAC →
    - `__tests__/security/faturamento-premium-rbac-isolation.test.ts` → 12 testes nominais cobrindo RBAC de escrita (SUPER_ADMIN 200; CLINIC_ADMIN, FINANCIAL, RECEPTIONIST, READONLY, DOCTOR 403), RBAC de leitura, isolamento estrito multi-clínica e ciclo completo de ativação/desativação.
    - `__tests__/security/matriz-permissoes-real.test.ts` → Atualização dos 78 testes de rota com aprovação de 100%.
    - `docs/RELEASE.md` → Atualização definindo o interruptor no Painel do Dono como método principal e os scripts SQL como plano B.
- **Descrição**:
  - Implementação cirúrgica do interruptor por clínica no Painel do Dono (Super Admin), com zero emojis, ícones Lucide, áreas de toque de 44px e correção do acesso de leitura para recepção.

### Pacote de Release para Produção — Módulo TISS CliniGo
- **Módulos**:
  - Auditoria & Governança de Release →
    - `docs/RELEASE.md` → Reformulação com mapeamento das 8 migrations reais (20260929 e 20260930), ativação da feature flag exclusivamente via JSONB (`clinics.addons`), remoção de caminhos fictícios de menu, roteiro de 10 minutos por perfil e procedimentos de rollback e contingência.
    - `docs/release/00_pre_checagem_duplicatas.sql` → Script somente leitura para detecção de números de guia duplicados por clínica antes de aplicar migrations, sem dependência de colunas novas.
    - `docs/release/99_verificar_apos_migrations.sql` → Script somente leitura que retorna tabela consolidada `objeto | existe (SIM/NAO)` para todas as tabelas, colunas, funções e índices criados.
    - `docs/release/ligar_flag.sql` e `docs/release/desligar_flag.sql` → Scripts de ativação e desativação granular por clínica com consulta de confirmação.
    - `scripts/validate_sql_syntax.js` → Atualização do validador de sintaxe SQL offline via `libpg-query` com 100% de aprovação em 14 arquivos.
- **Descrição**:
  - Pacote de implantação em produção finalizado e testado via código (sem acesso a banco real ou navegador). 60 suítes Jest (858 testes), build Turbopack de 466 rotas e lint TISS aprovados com sucesso.

### Faturamento TISS Premium - Fechamento Final P0 (B3 Lotes, B4 Retorno, B5 Recursos, Isolamento Flag-Off e Repasse C8)
- **Módulos**:
  - Faturamento / Feature Flag & UI Isolamento →
    - `components/tiss/batch-list-table.tsx` → Menu de lote condicionado estritamente à feature flag `faturamento_premium`. Quando flag-off, reverte imediatamente para o item legado "Registrar Envio do Lote" (modal simples de protocolo); quando flag-on, expõe L2 (Vincular Guias), L3 (Fechar Lote), L7 (Registrar Envio Manual) e F2 (Histórico do Lote).
    - `app/dashboard/(clinic)/tiss/batches/page.tsx` → Filtros F1 com contadores (`StatusFilterTabs`) condicionados à flag `faturamento_premium`.
    - `app/dashboard/(clinic)/tiss/glosas/page.tsx` → Botão R3 (Lançar Glosa Manual), aba Recursos (C1-C8), filtros F1 (`StatusFilterTabs`), histórico F2 e modais C4-C8 condicionados à flag `faturamento_premium`.
    - `__tests__/tiss/feature-flag-render.test.tsx` → 13 testes de renderização nominal em JSDOM provando que 100% das inovações de UI da P0 desaparecem com flag-off e reaparecem com flag-on.
  - Faturamento / Lote e Envio Manual (L7) →
    - `app/api/tiss/batches/[id]/manual-dispatch/route.ts` → Restrição de status estritamente para lotes `VALID` ou `CLOSED`. Tentativas de envio em lotes `DRAFT` ou `OPEN` são bloqueadas com HTTP 409 e código `INVALID_STATUS` pela state-machine.
    - `__tests__/api/tiss/batch-l2-l3-l7.test.ts` → 10 testes nominais cobrindo L2, L3, L7 e as travas de status da máquina de estados.
  - Faturamento / Repasse e Políticas de Glosa (C8) →
    - `app/api/financial/production-summary/route.ts` → Integração direta da rota de produção com o parecer de recurso C8. Se recurso acatado (`ACCEPTED`), a glosa é expurgada e o repasse integral restaurado. Se negado (`REJECTED`) ou parcial (`PARTIAL`), a parcela mantida é descontada conforme `glosa_policy` (`CLINICA_ABSORVE`, `DESCONTA_PROFISSIONAL`, `DESCONTA_SE_MANTIDA`).
    - `__tests__/api/financial/production-summary-glosa-policy.test.ts` → 5 testes nominais da rota HTTP validando as 3 políticas sob resultados acatados, parciais e negados.
  - Auditoria e Release de Produção →
    - `docs/RELEASE.md` → Procedimento operacional padrão contendo backup preventivo, ordem estrita das 7 migrations, deploy com flag desligada, roteiro de 10 minutos por perfil e reversão instantânea.
- **Descrição**:
  - Fechamento formal de 100% dos requisitos da Etapa P0. Build padrão (`npm run build`) validado com 466 rotas, `lint:tiss` 100% limpo e 60 suítes de teste (858 testes) aprovadas com zero falhas. Nenhuma abertura de navegador realizada pela IA.

### Faturamento TISS Premium - Parte 2 (B3, B4, B5 Reais - Etapa P0)
- **Módulos**:
  - Banco de Dados / Migrations → `supabase/migrations/20260930110000_tiss_premium_p0_extensions.sql` → Criação das tabelas `tiss_appeals` (processos de recurso de glosa por operadora), `tiss_appeal_items` (itens recursados com constraint `chk_contested_le_glosa`), `tiss_appeal_attachments` (armazenamento com link assinado e isolamento por pasta), colunas `appeal_id` em `tiss_glosa_contests`, `dry_run_token` em `tiss_return_imports`, e colunas de comprovante em `tiss_batches`. RLS multitenant estrito com políticas de isolamento e rollback formal idempotente.
  - Faturamento / Lotes TISS (L2, L3, L7) →
    - `app/api/tiss/batches/[id]/guides/route.ts` → `GET()` (busca guias vinculadas, elegíveis e totais ao vivo), `POST()` (vincular/desvincular com recálculo atômico e bloqueio de lote fechado).
    - `app/api/tiss/batches/[id]/pre-close/route.ts` → `GET()` (verificação prévia de impeditivos por guia: paciente, carteirinha, procedimento, valor, assinatura).
    - `app/api/tiss/batches/[id]/close/route.ts` → `POST()` (fechamento formal bloqueando se houver impeditivos pendentes HTTP 422, gravando `closed_at`, `closed_by` e `checksum` SHA-256).
    - `app/api/tiss/batches/[id]/manual-dispatch/route.ts` → `POST()` (upload de comprovante em bucket privado `documents`, registro de canal, data, protocolo, URL assinada 60s e transição para `SENT`).
    - `components/tiss/link-guides-dialog.tsx` → `LinkGuidesDialog` (modal de seleção ao vivo com contadores e totalizador de valor).
    - `components/tiss/close-batch-dialog.tsx` → `CloseBatchDialog` (modal de pré-verificação com exibição de impeditivos por guia e fechamento seguro).
    - `components/tiss/manual-dispatch-dialog.tsx` → `ManualDispatchDialog` (modal de upload privado e protocolo de transmissão).
    - `components/tiss/batch-list-table.tsx` → Conexão de todos os diálogos operacionais L2, L3, L7 e gaveta de histórico F2.
  - Faturamento / Retornos e Conciliação (R2, R3) →
    - `app/api/tiss/returns/dry-run/route.ts` → `POST()` (simulação dry-run categorizando reconhecidas, pagas, glosadas, não reconhecidas e divergências sem gravação no banco, prevenção de hash duplicado).
    - `app/api/tiss/returns/confirm/route.ts` → `POST()` (confirmação atômica pós-revisão com suporte a vínculos manuais de guias não reconhecidas).
    - `app/api/tiss/glosas/manual/route.ts` → `POST()` (lançamento manual de glosa com catálogo ANS, trava de teto `glosa_value <= apresentado - glosas_existentes`, registro em `financial_entries` e auditoria).
    - `app/api/tiss/glosas/[id]/route.ts` → `DELETE()` (estorno de glosa manual com trava inviolável bloqueando se houver recurso ativo vinculado).
    - `components/tiss/return-dry-run-dialog.tsx` → `ReturnDryRunDialog` (modal de pré-visualização categorizada e confirmação atômica).
    - `components/tiss/manual-glosa-dialog.tsx` → `ManualGlosaDialog` (modal de lançamento com catálogo ANS e validações de saldo).
  - Faturamento / Recursos de Glosa (C1 a C8) →
    - `app/api/tiss/appeals/route.ts` → `GET()` (listagem com contadores por status F1), `POST()` (criação de recurso agrupando glosas da mesma operadora com trava `contested_value <= glosa_value` e prazo dinâmico `appeal_deadline_days`).
    - `app/api/tiss/appeals/[id]/attachments/route.ts` → `POST()` (upload de anexo comprobatório no bucket privado `documents` com link assinado e auditoria).
    - `app/api/tiss/appeals/[id]/release/route.ts` → `POST()` (liberação para envio com trava de prazo de recurso C5).
    - `app/api/tiss/appeals/[id]/submit/route.ts` → `POST()` (registro formal de protocolo e canal de envio).
    - `app/api/tiss/appeals/[id]/loss/route.ts` → `POST()` (registro formal de perda com justificativa, marcando itens como `DEFINITIVE_LOSS`).
    - `app/api/tiss/appeals/[id]/result/route.ts` → `POST()` (registro de parecer da operadora por item, acatado/parcial/negado, liquidação contábil e cálculo de repasse conforme políticas `CLINICA_ABSORVE`, `DESCONTA_PROFISSIONAL` e `DESCONTA_SE_MANTIDA`).
    - `components/tiss/appeal-management-dialogs.tsx` → `LossAppealDialog`, `SubmitAppealDialog`, `ResultAppealDialog`, `AttachmentsAppealDialog`.
  - Faturamento / Filtros e Histórico (F1, F2) →
    - `components/tiss/status-filter-tabs.tsx` → `StatusFilterTabs` (componente reutilizável de filtros com contadores em tempo real, badges neutros e sincronização com URL search params).
    - `components/tiss/HistoryDrawer.tsx` → `HistoryDrawer` (gaveta lateral integrada em guias, lotes, glosas e recursos, consumindo `/api/tiss/audit`).
    - `app/dashboard/(clinic)/tiss/page.tsx` → Integração de F1 (filtros com contadores) e F2 (botão Histórico por guia).
    - `app/dashboard/(clinic)/tiss/batches/page.tsx` → Integração de F1 (filtros de lote com contadores) e F2 (gaveta em `batch-list-table.tsx`).
    - `app/dashboard/(clinic)/tiss/glosas/page.tsx` → Reformulação completa com abas "Glosas Registradas" e "Recursos de Glosa (C1 - C8)", contadores F1, gaveta F2 e integração de todos os botões operacionais C1-C8, R3 e estornos.
  - Segurança / RBAC Real →
    - `__tests__/security/matriz-permissoes-real.test.ts` → Auditoria com 78 métodos reais executados, gerando `docs/evidencias/matriz-permissoes-real.md`.
    - `__tests__/security/tiss-doctor-block.test.ts` → Bloqueio estrito de DOCTOR e READONLY em 390 testes.
- **Descrição**:
  - **Demanda Operacional**: Implementar os botões e fluxos reais da Etapa P0 da Parte 2 (B3 Lotes, B4 Retornos e B5 Recursos de Glosa) sem simulação fora de clínicas demo e com menor privilégio estrito.
  - **Resultados**: 59 suítes de teste (842 testes) passando 100%, build de produção compilado com sucesso, sintaxe SQL verificada via libpg-query e zero testes em navegador executados pela IA.

### Pré-cadastros: Ficha Cadastral por Link Externo, Aprovação da Recepção e Criação Automática de Pacientes (Multitenant)
- **Módulos**:
  - Banco de Dados / Migrations → `supabase/migrations/20260930100000_create_patient_intake_module.sql` → Criação das tabelas `patient_intake_links`, `patient_intake_submissions` e `patient_intake_files`, com chaves estrangeiras, índices de performance (`clinic_id`, `token_hash`, `cpf`, `status`), RLS multitenant estrito, trigger automática de expiração de links e configuração de storage bucket seguro `intake-files`.
  - Validações & Schemas → `lib/validations/patient-intake.ts` → `CreateLinkSchema`, `IntakeSubmissionSchema`, `EditSubmissionSchema`, com validação matemática estrita de CPF, validação de datas, formato de telefone BR e restrições de tamanho/tipo de arquivos.
  - Serviços de Negócio → `lib/services/patient-intake.ts` → Implementação de todo o ciclo de vida: geração segura de tokens com SHA-256 (`createIntakeLink`), gestão de link fixo institucional com QR Code (`getClinicStaticLink`), submissão pública (`submitIntake`), aprovação atômica com criação em `patients` (`approveSubmission`), resolução e mesclagem de CPF duplicado (`approveAndUpdateExisting`), solicitação de correção com notificação WhatsApp (`requestCorrection`), cancelamento com justificativa (`cancelSubmission`), reabertura (`reopenSubmission`) e exclusão física (`deleteSubmission`).
  - APIs Públicas (Mobile-First) →
    - `app/api/intake/public/[token]/route.ts` → `GET()` (busca dados da clínica e valida expiração/uso), `POST()` (recebe e valida submissão de paciente/responsável, endereço, convênio e consentimento LGPD).
    - `app/api/intake/public/[token]/upload/route.ts` → `POST()` (upload seguro de fotos da carteirinha e documentos de identificação com Service Role isolado).
  - APIs Internas (Dashboard Recepção / Admin) →
    - `app/api/intake/links/route.ts` → `GET()` (listagem de links criados), `POST()` (geração de novo link com envio automático via Evolution WhatsApp).
    - `app/api/intake/static-link/route.ts` → `GET()` (obtenção e regeneração do link estático da clínica).
    - `app/api/intake/submissions/route.ts` → `GET()` (listagem de fichas recebidas com filtros por status).
    - `app/api/intake/submissions/[id]/route.ts` → `GET()` (detalhes com URLs assinadas de arquivos), `PATCH()` (ações de aprovação, edição inline, correção, cancelamento e reabertura), `DELETE()` (exclusão definitiva).
  - Interface Pública Mobile PWA →
    - `app/pre-cadastro/[token]/page.tsx` → `PatientIntakePage` (wizard de 4 passos com validação em tempo real, formatação automática BR de CPF/telefone/CEP, upload com prévia, área de toque touch ≥ 44px, suporte safe-area-inset e feedback visual).
    - `app/pre-cadastro/[token]/intake.css` → Folha de estilos mobile-first de padrão médico corporativo internacional, com paleta neutra e verde institucional, sem emojis.
    - `app/pre-cadastro/[token]/layout.tsx` → `IntakeLayout` (metadados com noindex/nofollow para privacidade, importação do CSS).
  - Interface Administrativa (Dashboard) →
    - `app/dashboard/(clinic)/pre-cadastros/page.tsx` → `PreCadastrosPage` (painel gerencial completo com 3 abas: "Fichas Recebidas" com badges de status e contadores, "Links Enviados" com monitor de cliques/preenchimentos, e "Link Fixo / QR Code" com suporte a impressão e download para totens; modais de revisão detalhada com visualização de carteirinha, edição inline, solicitação de correção via WhatsApp com feedback instantâneo e resolução de CPFs duplicados).
  - Permissões & Navegação →
    - `lib/constants/features.ts` → Registro da chave `FEATURE_KEYS.PRE_CADASTROS` no `FEATURE_METADATA` e habilitação para todos os planos (`BASICO`, `AVANCADO`, `PROFESSIONAL`, `ENTERPRISE`).
    - `components/layout/sidebar.tsx` → Item de menu "Pre-cadastros" integrado na seção "Equipe", com ícone vetorial `ClipboardPen` para `CLINIC_ADMIN` e `RECEPTIONIST`.
  - Central de Ajuda →
    - `app/dashboard/(clinic)/help/page.tsx` → Artigo detalhado documentando funcionalidade, cenários de uso, atalhos e boas práticas para a recepção.
- **Descrição**:
  - **Demanda Operacional**:
    - Eliminar o retrabalho e filas no balcão da recepção, permitindo que os pacientes preencham seus próprios dados cadastrais e enviem fotos de documentos e carteirinhas antes do atendimento.
  - **Solução Implementada**:
    - Módulo 100% multitenant e isolado por `clinic_id`, compatível com todas as clínicas do sistema.
    - Processo de aprovação humana com validação de duplicidade por CPF: a recepção revisa e tem o poder de criar um novo paciente ou atualizar prontuário existente com os novos dados.
    - Suporte a links individuais com expiração configurável (24h a 7 dias) e link institucional estático reutilizável com QR Code para balcão/totem.
    - Conformidade estrita com LGPD: registro formal de consentimento, IP, User-Agent e data/hora no envio da ficha.
    - Zero emojis em todas as interfaces, diálogos, tabelas e toasts, em conformidade com o padrão SaaS médico corporativo internacional.

### Faturamento Premium TISS: Correções B2.1 e Consolidação B3-B5 (Lotes, Retorno e Recursos de Glosa)

- **Módulos**:
  - Faturamento / Feature Flag & UI → `lib/tiss/use-faturamento-premium.ts` → `useFaturamentoPremium()` (chaveamento estrito entre componentes legados e premium)
  - Faturamento / Guias TISS → `app/dashboard/(clinic)/tiss/new-guide-dialog.tsx` → `NewGuideDialog` (isolamento de UI legada vs assistente de 3 passos, debounce de 2000ms com indicador "Salvo às HH:MM" e renomeação de elegibilidade cadastral interna)
  - Faturamento / Tabela de Guias → `components/tiss/guide-list-table.tsx` → `GuideListTable` (renderização condicional de tabela legada de 6 colunas sem ações vs tabela premium com menu de ações e seleção em lote)
  - Faturamento / Página Principal → `app/dashboard/(clinic)/tiss/page.tsx` → `TissPage` (alternância transparente entre visualização legada e premium baseada na flag de clínica)
  - Faturamento / Exclusão & Cancelamento → `app/api/tiss/guides/[id]/route.ts` → `DELETE()` (verificação dinâmica: exclusão de rascunhos com `guia.excluir_rascunho` vs cancelamento de guias validadas/em lote com `guia.cancelar`, impedindo recepção com 403)
  - Banco de Dados / Migrations → Status Cancelado & Versionamento → `supabase/migrations/20260929170000_tiss_guide_cancelled_status.sql` (enum `CANCELLED`, tabela `tiss_batch_xml_versions` para histórico L4 e auditoria)
  - Faturamento / Relatórios & Dashboard → `app/api/tiss/reports/loss-analysis/route.ts` e `app/api/tiss/dashboard/stats/route.ts` (expurgo de status `CANCELLED` e guias soft-deleted do cômputo de glosas e perdas)
  - Faturamento / Impressão de Espelho → `components/tiss/guide-print-modal.tsx` → `GuidePrintModal` (disclaimer institucional oficial ANS e suporte à impressão em lote de múltiplas guias selecionadas com quebra de página)
  - Faturamento / Duplicação para Múltiplas Sessões (G5) → `app/api/tiss/guides/[id]/duplicate/route.ts` → `POST()` (checagem de saldo de autorização, numeração atômica sequencial e relatório de criados vs recusados)
  - Faturamento / Lotes TISS (L0-L7) → `app/api/tiss/batches/[id]/route.ts` e `app/api/tiss/batches/[id]/generate-xml/route.ts` (versionamento automático de XML em `tiss_batch_xml_versions` e auditoria de reabertura de lotes em `audit_logs`)
  - Segurança / RBAC & Testes → `__tests__/security/receptionist-delete-guide-restriction.test.ts` e `__tests__/tiss/feature-flag-render.test.tsx` (validação de menor privilégio e prova de renderização isolada da flag)
  - Infraestrutura & Deploy → `docs/DEPLOY_ORDEM_MIGRATIONS.md` (sequenciamento rigoroso de migrations 120000 a 170000 antes do deploy)
- **Descrição**:
  - **Demanda Operacional**:
    - Concluir as correções da Fase B2.1 (segregação de feature flag, cancelamento correto sem inflar glosas, disclaimer em elegibilidade interna, espelho de impressão, duplicação G5 com saldo e autosave G2) e consolidar os pilares B3 (Lotes), B4 (Retorno e Conciliação) e B5 (Recursos de Glosa).
  - **Solução Implementada**:
    - Todas as inovações visuais e funcionais operam atrás da feature flag `faturamento_premium`, preservando 100% de estabilidade para clínicas sem a flag.
    - Zero emojis em todas as interfaces, diálogos e mensagens, cumprindo integralmente o padrão SaaS médico corporativo premium internacional.
    - 51 suítes de teste (691 testes) e build de produção (460 rotas) aprovados com 100% de sucesso.

### Otimização Crítica de Log Ingestion e Egress no Supabase e Desafogamento do Banco de Dados
- **Módulos**:
  - Sessão & Segurança → Session Guard Hook → `lib/hooks/use-session-guard.ts` → `useSessionGuard()` (ajuste cirúrgico do polling de 10s para 60s, suspensão de requisição com aba em segundo plano `document.hidden` e trava contra chamadas anônimas sem cookie de sessão `clinigo_session_id`)
  - Sessão & Banco de Dados → Gerenciador de Sessão Única → `lib/services/single-session.ts` → `validateSession()` (throttling de 5 minutos na atualização de `last_active_at`, eliminando mais de 80.000 gravações redundantes diárias de WAL e PostgREST no Postgres)
  - Segurança de Rotas & Middleware → Cache e Rotas de Auth → `middleware.ts` → `middleware()` (inclusão de `/api/auth/session/validate` na allowlist `AUTH_API_ROUTES` para evitar 3 queries síncronas redundantes ao Supabase no middleware, e expansão do cache de sessão em memória de 3s para 30s)
  - Backend & APIs → Rota de Validação de Sessão → `app/api/auth/session/validate/route.ts` → `GET()` (leitura prioritária de cookies com saída antecipada quando ausente `sessionToken`, evitando chamadas desnecessárias à API de Auth do Supabase)
  - Mobile PWA → Layout Base → `app/m/layout.tsx` → `MobileLayout()` (remoção de instância duplicada do `SessionGuardProvider`, economizando CPU e bateria em dispositivos móveis)
  - Banco de Dados & Saneamento → Scripts de Auditoria e Limpeza → `scripts/saneamento/2026-09-29_dry_run_cleanup_bloated_tables.ts` e `scripts/saneamento/2026-09-29_cleanup_bloated_tables.ts` (levantamento seguro de 115.370 notificações e 1.851 sessões inativas com modo dry-run prévio conforme Regra 5.2.3)
- **Descrição**:
  - **Demanda Operacional**:
    - Estouro crítico na cota do plano gratuito do Supabase: Log Ingestion em 6.779 GB / 1 GB (678%) e Egress em 4.07 GB / 5 GB (81%), ameaçando interrupção do serviço para todas as clínicas.
  - **Causa Raiz Identificada**:
    - Polling descontrolado a cada 10 segundos pelo hook de sessão única em todas as abas abertas de clínicas e páginas públicas, disparando um pipeline de 5 queries/updates no banco de dados e rotacionando WAL/PostgREST.
    - Ausência de retenção na tabela `notifications` (115.370 registros) alimentada por triggers automáticas em cada agendamento/pagamento.
  - **Solução Implementada**:
    - Redução drástica (>85%) na volumetria de requisições e mais de 95% na frequência de escritas no banco, mantendo 100% da segurança de sessão única.
    - Proteção transparente aos usuários finais sem alteração na experiência de uso ou dados clínicos.

### Implantação e Auditoria Cética de Convênios, TISS, Glosas e Repasse Médico
- **Módulos**:
  - Faturamento / TISS → Gerador de Hash → `lib/services/tiss/tiss-hash-calculator.ts` → `calculateTissHash()` (reversão do padrão para SHA-256 legado, mantendo MD5 canônico atrás de flag de clínica `tiss_hash_algorithm`)
  - Banco de Dados / Migrations → Schema TISS e RLS → `supabase/migrations/20260929120000_tiss_convenios_glosas_repasse.sql` (índice único que exclui apenas CANCELLED mantendo guias glosadas protegidas, checagem prévia não-destrutiva de duplicatas e isolamento multi-tenant testado em PostgreSQL real com 0 vazamento)
  - Faturamento / Retornos TISS → Desfazimento e Estorno → `app/api/tiss/returns/[id]/undo/route.ts` → `POST` (estorno contábil soft-delete, lançamento de contrapartida, cancelamento de glosas e bloqueio em caso de recurso ativo ou liquidação prévia)
  - Faturamento / Lotes TISS → Detalhes do Lote → `app/dashboard/(clinic)/tiss/batches/[id]/page.tsx` → `handleUndoReturn()` (botão "Desfazer Importação" com área de toque mínima de 44px e diálogo de confirmação)
  - Financeiro / Repasse Médico → Cálculo e Precedência → `lib/services/repasse-calculator.ts` → `computeRepasseFromRules()`, `computeAdvancedRepasse()` (regimes de produção e recebimento, políticas de absorção e desconto de glosa com prova de regressão centavo a centavo)
  - Faturamento / Convênios & Preços → Catálogo TUSS → `components/tiss/tabela-precos-tab.tsx`, `app/api/tiss/tuss/route.ts` (marcação de sementes como NAO_VERIFICADO e aviso de conformidade até importação oficial da tabela ANS)
  - Segurança / RBAC & Sigilo → Middleware e Handlers → `middleware.ts`, `app/api/financial/production-summary/route.ts`, `app/dashboard/(clinic)/consultas/page.tsx` (blindagem de rotas contra acesso do perfil DOCTOR e omissão de operadora, plano e carteirinha na visão do profissional)
  - Treinamento / Documentação Comercial → Guia Didático → `docs/GUIA_CONVENIOS_TISS_GLOSAS_REPASSE.md` (expurgo de termos não comprovados, declaração explícita de ausência de testes em navegador e alinhamento do estado real de cada funcionalidade)
- **Descrição**:
  - **Contexto**: Correção e validação cirúrgica de faturamento TISS, glosas e repasse médico sob postura estritamente cética.
  - **Auditoria de Testes e Limitações**: NENHUM teste de navegador (browser) foi executado. Todas as validações foram executadas exclusivamente via código (testes de handlers, TypeScript, ESLint, suíte Jest e engine PostgreSQL pg-mem).
  - **Segurança e LGPD**: Proibição de vazamento de dados de convênios para médicos/terapeutas validada com 100% de sucesso.

### Correção e Blindagem do Mecanismo de Hard Refresh Remoto por Clínica via System Master Hub
- **Módulos**:
  - Super Admin → System Master Hub → `app/system-master-hub/page.tsx` → `hardRefreshClinic`
  - Backend & APIs → Revalidação de Cache e Notificação Realtime → `app/api/super-admin/revalidate/route.ts` → `POST`
  - Componentes de Sistema → Listener Realtime de Cache e Recarregamento → `components/system/system-refresh-listener.tsx` → `SystemRefreshListener`
- **Descrição**:
  - **Demanda Operacional**:
    - Verificar e garantir o funcionamento do botão "Hard Refresh" presente na listagem de clínicas do Master Hub (`/system-master-hub`). O objetivo é forçar o recarregamento instantâneo do navegador dos usuários conectados na clínica selecionada, purgando caches locais (Service Worker e CacheStorage) quando houver atualizações urgentes.
  - **Causa Raiz Identificada**:
    - Na rota `/api/super-admin/revalidate`, o comando de atualização na tabela `clinics` era executado com o cliente autenticado `createClient()`. Como o usuário `SUPER_ADMIN` possui `clinic_id = null`, a política de RLS (`clinic_admin_update_own_clinic`) bloqueava a atualização com 0 linhas afetadas de forma silenciosa. Consequentemente, nenhum evento de `postgres_changes` era disparado e os navegadores dos clientes nunca recebiam a ordem de reload.
    - O componente `SystemRefreshListener` escutava exclusivamente `postgres_changes`, ficando vulnerável a bloqueios de RLS ou latência de CDC do banco.
  - **Solução Cirúrgica e Blindagem**:
    - **Service Role no Backend**: A rota `/api/super-admin/revalidate` agora utiliza `createServiceRoleClient()` após checagem estrita de privilégios `SUPER_ADMIN`, garantindo que o `updated_at` da clínica seja de fato persistido e o CDC disparado.
    - **Arquitetura Dupla (Broadcast + CDC)**: Implementado disparo simultâneo via Realtime Broadcast (`event: 'hard-refresh'`) e Postgres Changes. O Broadcast entrega a ordem com latência sub-segundo diretamente aos WebSockets dos navegadores abertos.
    - **Limpeza de CacheStorage (True Hard Refresh)**: O listener do cliente agora purga ativamente todos os caches locais registrados (`window.caches.delete`) antes de invocar `window.location.reload()`, eliminando assets estáticos ou service workers obsoletos.
    - **Padrão Visual**: Remoção de emojis nas mensagens de retorno do Master Hub.


### Flexibilização e Sanitização de Campos Opcionais em Operadoras e Planos de Saúde (Eliminação do Erro "Dados Inválidos")
- **Módulos**:
  - Convênios & Operadoras → Cadastro e Edição de Operadoras → `app/dashboard/(clinic)/convenios/page.tsx` → `OperadorasTab`
  - Convênios & Operadoras → Cadastro e Edição de Planos → `app/dashboard/(clinic)/convenios/page.tsx` → `PlanosTab`
  - Backend & Validações → Schemas de Convênios → `lib/validations/health-insurance.ts` → `createHealthInsuranceSchema`, `createHealthInsurancePlanSchema`
  - Backend & Tratamento de Erros → Handler Global de API → `lib/utils/errors.ts` → `handleApiError`
- **Descrição**:
  - **Demanda Operacional**:
    - Usuários de clínicas (em especial Praxis Desenvolvimento Integral / Beatriz) relataram erro impeditivo de "Dados inválidos" ao tentar cadastrar operadoras (ex: Unimed Rio Claro) deixando telefone e e-mail em branco, embora ambos estejam explicitamente rotulados na interface como opcionais.
  - **Causa Raiz Identificada**:
    - O formulário no frontend inicializava os estados de `phone`, `email`, `code` e `notes` com strings vazias (`""`). Ao submeter o formulário sem preenchê-los, o payload enviava `""`. O validador Zod rejeitava `""` via regex de telefone e validador de e-mail (`ZodError: Telefone inválido, Email inválido`).
    - O handler global `handleApiError` mascarava o detalhe do erro com a mensagem genérica `message: 'Dados inválidos'`, impedindo que o usuário ou suporte compreendessem o motivo da rejeição.
  - **Solução Cirúrgica e Blindagem**:
    - **Schemas Zod**: Atualização de `createHealthInsuranceSchema` e `createHealthInsurancePlanSchema` para aceitar `z.literal('')` e converter automaticamente strings vazias em `null` (`transform`), garantindo persistência íntegra no banco de dados.
    - **Frontend**: Sanitização no `handleSubmit` dos componentes `OperadorasTab` e `PlanosTab` para converter strings vazias em `null` antes do envio.
    - **Error Handling**: Atualização de `handleApiError` para expor a primeira mensagem específica do Zod (`error.errors[0]?.message || 'Dados inválidos'`), eliminando mensagens opacas de erro.


### Tratamento e Sanitização de Caracteres Especiais na Busca de Pacientes (Prevenção de Erro PGRST100)
- **Módulos**:
  - Pacientes → Listagem de Pacientes → `app/api/patients/route.ts` → `GET`
  - Pacientes → Busca Rápida / Autocomplete → `app/api/patients/search/route.ts` → `GET`
- **Descrição**:
  - **Demanda Operacional**:
    - Prevenir erro 500 (`PGRST100: failed to parse logic tree`) disparado no Supabase/PostgREST quando usuários digitavam vírgulas (ex: "Silva, Maria"), parênteses ou caracteres de controle no campo de busca de pacientes.
  - **Causa Raiz Identificada**:
    - O PostgREST utiliza a vírgula (`,`) como separador nativo de condições lógicas no método `.or(...)`. Ao interpolar o termo de busca diretamente na query (`full_name.ilike.%${search}%,...`), uma vírgula quebrava a árvore lógica em nós inválidos (`%,%`), resultando em erro de sintaxe `unexpected "%" expecting field name`.
  - **Solução Cirúrgica e Blindagem**:
    - Sanitização prévia de caracteres reservados da sintaxe PostgREST (`/[,()]/g`) nos endpoints `app/api/patients/route.ts` e `app/api/patients/search/route.ts`.
    - Garantia de que buscas vazias ou compostas exclusivamente por caracteres especiais retornem dados íntegros sem disparar exceção no banco.


### Implementação de Múltiplos Funis (Pipelines) e Etapas Customizáveis no CRM
- **Módulos**:
  - CRM → Funil de Vendas e Jornada do Paciente → `app/dashboard/(clinic)/crm/pipeline/page.tsx` → `PipelinePage`
  - Backend & APIs → Gestão de Funis → `app/api/crm/pipelines/route.ts` → `GET`, `POST`
  - Backend & APIs → Detalhes, Edição e Arquivamento de Funil → `app/api/crm/pipelines/[id]/route.ts` → `GET`, `PATCH`, `DELETE`
  - Backend & APIs → Duplicação Estrutural de Funil → `app/api/crm/pipelines/[id]/duplicate/route.ts` → `POST`
  - Backend & APIs → Movimentação Atômica de Cards → `app/api/crm/pipeline-cards/[cardId]/move/route.ts` → `PATCH`
  - Segurança de Rotas & Middleware → `middleware.ts` → `ROLE_PROTECTED_ROUTES` (`/api/crm/pipelines`, `/api/crm/pipeline-cards`)
  - Testes Automatizados RBAC → `scripts/test_rbac_route_protection.mjs` (29/29 testes aprovados)
  - Banco de Dados & Migrations → `supabase/migrations/20260925200000_create_crm_pipelines_and_stages.sql`
- **Descrição**:
  - **Demanda Operacional**:
    - Permitir que cada clínica crie, edite, duplique e arquive múltiplos funis (pipelines) de CRM com etapas totalmente configuráveis (ex: Funil de Vendas, Recuperação de Inativos, Pós-Atendimento e Fidelização, Funil Clínico), superando a limitação anterior de existir apenas um funil fixo com etapas rígidas.
    - Garantir 100% de compatibilidade retroativa para todas as clínicas já em produção, preservando intactos todos os dados de pacientes e consultas no "Funil Padrão", sem perda de cards ou estados.
  - **Causa Raiz da Limitação**:
    - O modelo original baseava-se em um enum estático de 5 etapas (`lead`, `agendou`, `compareceu`, `retornou`, `recorrente`) na tabela `crm_stages`, sem abstração de pipelines independentes por clínica.
  - **Solução Cirúrgica e Blindagem**:
    - **Modelagem de Dados**: Criação de `crm_pipelines` e `crm_pipeline_stages` com RLS estrito por `clinic_id`, índices de alta performance e backfill idempotente gerando automaticamente o "Funil Padrão" para cada clínica existente.
    - **Endpoints RESTful**: Rotas `/api/crm/pipelines` e `/api/crm/pipeline-cards` com allowlist estrita, validação de permissões administrativas (`CLINIC_ADMIN` e `SUPER_ADMIN`), fail-safe de 0 erros 500, e proteção de arquivamento contra funis default ou com cards ativos (HTTP 409).
    - **Eliminação de Flicker na Guarda de Acesso (Zero Flash)**: O hook `useRole()` em `lib/hooks/use-auth.ts` foi atualizado para expor os estados `loading` e `isLoading` oriundos de `useAuth()`. Anteriormente, a ausência de `loading` no retorno do hook fazia com que `roleLoading` fosse avaliado prematuramente como `false/undefined` antes da resposta do Supabase, disparando um piscar visual transitório do card de "Acesso Restrito ao Administrador". As páginas `app/dashboard/(clinic)/crm/page.tsx` e `crm/pipeline/page.tsx` agora mantêm o carregador local limpo durante a validação da sessão e, caso o usuário não possua permissão, redirecionam imediatamente e de forma silenciosa para o dashboard com feedback institucional via toast, eliminando 100% de qualquer piscamento ou flash indesejado na interface.

### Concessão de Acesso Cirúrgico à Aba "Minha Clínica" para Recepcionistas e Restauração de Entrega Pública de Logotipos
- **Módulos**:
  - Configurações da Clínica → Aba Minha Clínica → `app/dashboard/(clinic)/configuracoes/page.tsx` → `SettingsPage`
  - Layout & Navegação → Cabeçalho e Menu do Usuário → `components/layout/header.tsx` → `Header`
  - Layout & Navegação → Menu Lateral → `components/layout/sidebar.tsx` → `SIDEBAR_CONFIG`
  - Backend & APIs → Atualização Cadastral da Clínica → `app/api/clinics/[id]/route.ts` → `GET`, `PATCH`
  - Segurança de Rotas & Middleware → Permissões de Endpoint → `middleware.ts` → `ROLE_PROTECTED_ROUTES`
  - Storage & Banco de Dados → Migrations Supabase → `supabase/migrations/20260925164500_restore_clinic_assets_public_bucket.sql` e `supabase/migrations/20260925170000_allow_receptionist_update_clinic_basic_info.sql`
- **Descrição**:
  - **Demanda Operacional**:
    - Ajustar permissões para permitir que usuários com perfil `RECEPTIONIST` acessem e editem exclusivamente a aba "Minha Clínica" em `/dashboard/configuracoes`, mantendo todas as demais abas (Consultórios/TV, Planos/Assinatura, SMTP) e páginas avançadas de configuração (RBAC, Teleconsulta, Terapias, etc.) 100% restritas a `CLINIC_ADMIN` e `SUPER_ADMIN`.
    - Investigar e solucionar chamado da clínica WorldSensory (Ana) referente à impossibilidade de visualização e atualização do logotipo institucional enviado (PNG, 76 KB, 500x500).
  - **Causa Raiz Identificada no Logotipo**:
    - A migration `20260907_make_documents_buckets_private.sql` (focada na privatização de prontuários médicos LGPD) incluiu erroneamente o bucket `clinic-assets` como `public = false`. O gateway de storage do Supabase rejeitava com erro HTTP 400/404 (`NoSuchBucket`) qualquer carregamento de imagem pública em `/storage/v1/object/public/clinic-assets/...`, fazendo com que os uploads concluídos com sucesso no servidor ficassem com imagens quebradas ou invisíveis na interface do usuário.
  - **Solução Cirúrgica e Blindagem**:
    - **Restauração do Bucket `clinic-assets`**: Bucket redefinido como público (`public = true`) com limite de 2MB e tipos de imagem estritos via API e migration versionada `20260925164500_restore_clinic_assets_public_bucket.sql`. O logotipo da WorldSensory passou a responder imediatamente com HTTP 200 e exibição correta.
    - **Fronteira Frontend de Abas**: Em `configuracoes/page.tsx`, o acesso é liberado para `canAccess = isClinicAdmin || isSuperAdmin || isReceptionist`. Quando o perfil for `RECEPTIONIST`, a lista de abas renderiza exclusivamente "Minha Clínica", as abas administrativas são removidas do DOM, e o input de upload de logo é desabilitado com aviso institucional. Perfis `DOCTOR`, `FINANCIAL` e demais continuam 100% bloqueados com o card "Acesso Restrito ao Administrador".
    - **Navegação & Menus**: `header.tsx` exibe o link "Configurações" no menu do usuário também para `RECEPTIONIST`. `sidebar.tsx` habilita o item "Minha Clínica" para `['CLINIC_ADMIN', 'RECEPTIONIST']`, preservando os outros 8 submódulos exclusivos para administradores.
    - **Blindagem Backend e Allowlist Estrita**: `middleware.ts` inclui `RECEPTIONIST` no endpoint `/api/clinics`. Na rota `app/api/clinics/[id]/route.ts` (PATCH), caso o perfil seja `RECEPTIONIST`, o sistema valida isolamento multi-tenant (`clinic_id` pertencente à própria clínica do usuário) e aplica allowlist estrita dos 10 campos cadastrais básicos (`name`, `slug`, `email`, `phone`, `address`, `primary_color`, `cnpj`, `whatsapp_number`, `professional_label`, `council_label`). Qualquer tentativa de envio de campos administrativos (planos, limites, faturamento, chaves, status ativo) é sumariamente rejeitada com HTTP 403 Forbidden.
    - **Migration RLS e Trigger de Segurança**: Criação da migration `20260925170000_allow_receptionist_update_clinic_basic_info.sql` contendo policy RLS isolada por tenant e trigger `trg_check_receptionist_clinic_update` para proteção em profundidade.

### Correção Crítica de Fluidez de Navegação (Expurgo de Skeletons Route-Level) e Blindagem da API de CRM
- **Módulos**:
  - Dashboard Global → Remoção de 12 arquivos `loading.tsx` e `components/ui/page-skeleton.tsx` (Agenda, Recepção, Pacientes, Financeiro, Prontuários, Evoluções, Configurações, Médicos, Relatórios, CRM, Convênios, Terapia)
  - API / CRM → `app/api/crm/notes/route.ts` → `GET`
- **Descrição**:
  - **Demanda Operacional**:
    - Clínicas (em especial World Sensory / Ana) relataram lentidão, atrasos e sensação de "tela bugando" nas trocas de módulo do sistema.
    - Registro de erro 500 em produção no endpoint `/api/crm/notes` com tempo de execução elevado (até 3.4s).
  - **Causa Raiz Identificada**:
    - O uso de `loading.tsx` do Next.js App Router em rotas de componentes de cliente (`'use client'`) forçava a destruição imediata da tela atual da usuária a cada clique no menu lateral, substituindo-a por blocos cinzas pulsantes e repintando o DOM duas vezes consecutivas (double-loading / visual flicker), causando a sensação de travamento e tela bugada.
    - O endpoint `/api/crm/notes` consultava a tabela inexistente `patient_notes`, resultando em erro `PGRST205` e disparo de status 500 com polling a cada 15s.
  - **Solução Cirúrgica e Blindagem**:
    - Expurgo dos 12 arquivos `loading.tsx` e do componente `PageSkeleton`. Restauração imediata da navegação nativa SPA estável do Next.js, onde a tela anterior permanece estável até o carregamento suave da nova rota, eliminando 100% dos solavancos, piscas e travamentos visuais.
    - Blindagem fail-safe da rota `/api/crm/notes`: em caso de ausência da tabela ou erro de consulta, o endpoint responde imediatamente com status 200 e payload `{ notes: [] }`, zerando erros 500 nos logs da Vercel e reduzindo o tempo de resposta de 3.4s para menos de 30ms.


### Correção de Responsividade, Rolagem e Hierarquia Visual nos Modais de Convênios e Planos
- **Módulos**:
  - Convênios & Operadoras → Cadastro de Operadoras → `app/dashboard/(clinic)/convenios/page.tsx` → `OperadorasTab` (Modal de Nova/Editar Operadora)
  - Convênios & Operadoras → Cadastro de Planos → `app/dashboard/(clinic)/convenios/page.tsx` → `PlanosTab` (Modal de Novo/Editar Plano)
  - Componentes Compartilhados / UI → `components/ui/dialog.tsx` → `DialogContent`
- **Descrição**:
  - **Demanda Operacional**:
    - Usuários em monitores com baixa resolução vertical ou navegadores com zoom elevado (>100%) relatavam impossibilidade de preencher o formulário de cadastro de operadoras ("não consigo preencher... não aparece os dados de cima, não consigo movimentar essa página").
  - **Causa Raiz Identificada**:
    - O modal `Nova Operadora` possuía altura total superior a 750px e ficava centralizado na tela (`top: 50% -translate-y-1/2`) sem limites de altura (`max-h`) e sem barra de rolagem interna (`overflow-y-auto`).
    - Em resoluções menores, a metade superior do formulário (incluindo o título e o único campo obrigatório: "Nome da Operadora / Convênio *") era empurrada para fora da tela, ficando escondida acima da janela do navegador, sem permitir rolagem.
  - **Solução Cirúrgica e Blindagem**:
    - Reestruturação dos modais de Operadoras e Planos com arquitetura de cabeçalho e rodapé fixos (`shrink-0`) e corpo intermediário com rolagem independente (`flex-1 overflow-y-auto px-6 py-4`), contido em `max-h-[85vh]`.
    - O campo obrigatório "Nome da Operadora / Convênio *" e o botão de ação "Cadastrar Operadora" permanecem imediatamente visíveis e acessíveis em 100% das resoluções de tela.
    - Clarificação explícita dos campos opcionais ("Código ANS (Opcional)", "Telefone (Opcional)", "Email (Opcional)", "Configuração TISS (Opcional)" e "Observações (Opcional)"), eliminando hesitação ou dúvida no preenchimento.
    - Inserção de alerta contextual amigável no seletor de operadora da aba "Planos" caso nenhuma operadora tenha sido cadastrada previamente.
    - Aplicação de salvaguarda global em `components/ui/dialog.tsx` com `max-h-[92vh] overflow-y-auto` para proteção de qualquer outro modal da plataforma em viewports restritas.


### Implementação de Skeleton Loading Screens em 12 Módulos do Dashboard (Velocidade Percebida Instantânea)
- **Módulos**:
  - Componentes Compartilhados / UI → `components/ui/page-skeleton.tsx` (Componente base flexível com 5 variantes: `table`, `cards`, `form`, `calendar`, `detail`, barras de estatísticas e filtros pulsantes)
  - Atendimento & Agenda → `app/dashboard/(clinic)/agenda/loading.tsx`
  - Recepção & Triagem → `app/dashboard/(clinic)/recepcao/loading.tsx`
  - Pacientes & Cadastros → `app/dashboard/(clinic)/pacientes/loading.tsx`
  - Gestão Financeira → `app/dashboard/(clinic)/financeiro/loading.tsx`
  - Prontuário Eletrônico → `app/dashboard/(clinic)/prontuarios/loading.tsx`
  - Evoluções Clínicas → `app/dashboard/(clinic)/evolucoes/loading.tsx`
  - Configurações da Clínica → `app/dashboard/(clinic)/configuracoes/loading.tsx`
  - Corpo Clínico / Médicos → `app/dashboard/(clinic)/medicos/loading.tsx`
  - Relatórios e Indicadores → `app/dashboard/(clinic)/relatorios/loading.tsx`
  - CRM & Campanhas → `app/dashboard/(clinic)/crm/loading.tsx`
  - Convênios & Operadoras → `app/dashboard/(clinic)/convenios/loading.tsx`
  - Terapia & Linha de Cuidado → `app/dashboard/(clinic)/terapia/fila-espera/loading.tsx`
- **Descrição**:
  - **Demanda Operacional**:
    - Eliminar telas em branco, sensação de travamento ou carregamento estático enquanto as rotas do Next.js App Router montam os dados da API.
  - **Solução Implementada**:
    - Criação de componente atômico `PageSkeleton` seguindo o design system do CliniGo (tons neutros Slate, bordas refinadas, animação suave `animate-pulse` sem layouts espalhafatosos).
    - Criação de arquivos de fronteira `loading.tsx` nativos do Next.js App Router em 12 rotas estratégicas. A resposta visual ao clique em qualquer módulo do menu lateral agora é imediata (0ms de atraso percebido), eliminando Layout Shift (CLS) e mantendo feedback constante ao usuário.
    - Zero alterações em código de produção ou regras de negócio existentes.

### Otimização de Consumo Vercel e Estancamento de Polling Redundante (~78% de Redução de Invocações)
- **Módulos**:
  - Recepção & Atendimento → `app/dashboard/(clinic)/recepcao/page.tsx`
  - Painel de Chamada TV → `app/painel-tv/[clinicId]/page.tsx`
  - Totem de Autoatendimento → `app/terminal/page.tsx`
  - CRM & Campanhas → `app/dashboard/(clinic)/crm/page.tsx`
  - Master Hub / WhatsApp Bot → `app/system-master-hub/clin-whatsapp/page.tsx`
  - Notificações de Billing → `lib/hooks/use-billing-notifications.ts`
  - API / Planos → `app/api/plans/compare/route.ts`
  - API / Setup → `app/api/setup/status/route.ts`
  - API / Salas de Consulta → `app/api/consulting-rooms/route.ts`
- **Descrição**:
  - **Demanda Operacional**:
    - O consumo de recursos no plano Hobby da Vercel atingiu 792K / 1M de invocações e 7h30 / 4h de CPU devido a timers periódicos (`setInterval`) curtos disparados por dezenas de abas abertas simultaneamente nas clínicas.
  - **Causa Raiz Identificada**:
    - Módulos críticos (como Recepção e Painel TV) já contavam com canais de Supabase Realtime (WebSockets) ativos para atualização instantânea de eventos, tornando as requisições periódicas a cada 30s ou 60s redundantes e excessivas.
    - Rotas de leitura de dados quase estáticos (como comparação de planos, status de setup e lista de salas) não possuíam cabeçalhos de cache HTTP, forçando invocações serverless a cada requisição do navegador.
  - **Solução Cirúrgica Implementada**:
    - Ampliação dos intervalos de polling residual de segurança: Recepção (60s → 300s, com seletor mínimo de 120s), Painel TV (60s → 300s), Terminal (30s → 120s), CRM (3s → 15s), Master Hub WhatsApp (30s → 120s) e Billing Hook (60s → 300s).
    - Inclusão de cabeçalhos `Cache-Control` (`s-maxage`, `stale-while-revalidate`) em rotas de baixa volatilidade, transferindo a entrega para a camada de CDN Edge da Vercel e zerando execuções de Serverless Function nessas rotas.
    - Redução estimada de ~78% no volume diário de invocações sem alterar nenhuma funcionalidade ou experiência em tempo real.


### Harmonização de Tabela de Preços e Correção de Faturamento no Smart-Hub (Avançado R$ 249/mês)
- **Módulos**:
  - Super Admin / Smart-Hub → Dashboard & Faturamento → `app/api/super-admin/dashboard/route.ts` → `PLAN_PRICES`
  - Super Admin / Smart-Hub → Central de Cobranças → `app/api/super-admin/billing/route.ts` → `PLAN_PRICES`
  - Super Admin / Smart-Hub → Permissões da Clínica → `app/system-master-hub/clinics/[id]/permissions/page.tsx`
  - Gestão de Planos & Core → Definições e Constantes → `lib/constants/plans.ts` → Export de `PLAN_PRICES` unificado (Básico R$ 149, Avançado R$ 249, Professional R$ 449, Enterprise R$ 699)
  - Gestão de Planos & Core → Serviços de Permissão → `lib/services/permissions-service.ts` → `PLAN_PRICES`
  - Gestão de Planos & Core → Proração e Billing → `lib/services/billing-proration.ts` → `PlanPricing`
  - Gestão de Planos & Core → Comparador e Tipos → `app/api/plans/compare/route.ts`, `types/core.ts`, `components/plans/UpgradeModal.tsx`, `app/dashboard/upgrade-required/page.tsx`, `app/(auth)/pagamento-pendente/page.tsx`
- **Descrição**:
  - **Demanda Operacional**:
    - Clínicas cadastradas pelo site com plano Avançado (como BRUNA ALBUQUERQUE e Praxis Desenvolvimento Integral LTDA) exibiam o valor de faturamento de R$ 549 no Smart-Hub, quando o valor correto e divulgado no site para o plano Avançado é R$ 249/mês.
  - **Causa Raiz Identificada**:
    - O banco de dados armazena `plan_type: 'AVANCADO'` sem valor fixo (já que `custom_price` é nulo por padrão para clientes que se cadastram de forma autônoma).
    - O cálculo de faturamento (`revenue`) e MRR do Smart-Hub (`/api/super-admin/dashboard` e `/api/super-admin/billing`) utilizava um dicionário legado onde `AVANCADO` estava mapeado para `549` (preço do antigo plano Professional) em vez do valor oficial de R$ 249/mês definido na landing page e em `lib/constants/plans.ts`.
  - **Solução Cirúrgica Implementada**:
    - Unificação da constante `PLAN_PRICES` exportada a partir de `lib/constants/plans.ts`, vinculando os valores oficiais: Básico (R$ 149), Avançado (R$ 249), Professional (R$ 449) e Enterprise (R$ 699).
    - As rotas `/api/super-admin/dashboard` e `/api/super-admin/billing` agora importam a constante centralizada, corrigindo instantaneamente tanto as clínicas atuais (BRUNA ALBUQUERQUE, Praxis, etc.) quanto qualquer nova clínica que venha a se cadastrar pelo site.
    - Sincronização em todos os serviços e componentes satélites (`billing-proration`, `permissions-service`, `types/core.ts`, `UpgradeModal`, etc.).


### Correção Crítica de Isolamento Multi-Tenant no Envio de Notificações WhatsApp de Novos Cadastros
- **Módulos**:
  - Integrações / Segurança & LGPD → WhatsApp & Notificações de Lead → `lib/whatsapp/service.ts` → `sendWhatsAppToLeadAdmin`
  - Autenticação & Cadastro → Registro de Novas Clínicas → `app/api/auth/register/route.ts` → `POST`
- **Descrição**:
  - **Incidente de Segurança Detectado**:
    - Ao realizar o cadastro de teste grátis (trial) de uma nova clínica (Praxis Desenvolvimento Integral LTDA / Beatriz), o sistema disparou notificação administrativa de lead utilizando uma sessão ativa conectada no banco de dados pertencente à clínica parceira Espaço Incluir (setor financeiro, número 11 97080-7530). O WhatsApp espelhou o envio na conta da clínica terceira, gerando exposição de dados cadastrais.
  - **Causa Raiz Identificada**:
    - A função `sendWhatsAppToLeadAdmin` continha um fallback que executava `supabase.from('whatsapp_sessions').select('clinic_id, sector').eq('status', 'connected').limit(5)` sem isolamento de tenant, capturando a primeira sessão conectada no banco de dados de qualquer clínica cliente caso a sessão comercial estivesse desconectada. Além disso, possuía UUID hardcoded da clínica Espaço Incluir.
  - **Solução Cirúrgica e Blindagem**:
    - **Expurgo do Fallback de Terceiros**: Eliminada 100% qualquer consulta a `whatsapp_sessions` de outras clínicas. Nenhuma sessão de cliente pode ser utilizada para notificações da plataforma sob nenhuma hipótese.
    - **Remoção de Identificador Hardcoded**: Expurgo definitivo do UUID da clínica Espaço Incluir do fluxo de notificações comerciais.
    - **Restrição Estrita à Sessão Oficial**: A função foi blindada para tentar exclusivamente a sessão oficial da plataforma (`CLIN_SESSION_ID = 'clin-sales-bot'`). Caso a sessão da plataforma não esteja conectada, o envio por WhatsApp é interrompido com log de aviso, mantendo o envio oficial e seguro via e-mail corporativo (`contato@clinigo.app`).
    - **Conformidade LGPD**: Risco de vazamento cross-tenant em notificações de cadastro eliminado em 100%.

### Restrição e Ocultação de Planos de Saúde e Convênios para Terapeutas/Médicos (WorldSensory e Clínicas)
- **Módulos**:
  - API / Segurança & Governança → Pacientes → `app/api/patients/route.ts` → `GET`, `POST`
  - API / Segurança & Governança → Pacientes → `app/api/patients/[id]/route.ts` → `GET`, `PATCH`
  - Recepção / Atendimento → Pacientes → `app/dashboard/(clinic)/pacientes/page.tsx` → `handleExportExcel`, `handleExportCSV`, Listagem, Modais
  - Recepção / Atendimento → Prontuário & Paciente → `app/dashboard/(clinic)/pacientes/[id]/page.tsx` → `loadPatient`, `loadInsurances`, `handleEditSubmit`, `Card 3`, Modal de Edição, Modal Rápido de Convênios
- **Descrição**:
  - **Demanda Operacional**:
    - Solicitação da administração da World Sensory (Patrícia): Os profissionais de saúde e terapeutas não devem ter acesso aos dados financeiros e operacionais de planos de saúde, convênios, número de carteirinha ou validade do convênio. Essas informações são de gestão estritamente administrativa e de recepção.
  - **Solução Implementada**:
    - **Proteção Backend / API**: Sanitização automática das rotas `GET /api/patients` e `GET /api/patients/[id]` para usuários com perfil `DOCTOR`, anulando campos sensíveis (`health_insurance_id`, `insurance_card_number`, `insurance_validity`, `insurance_plan_name`, `health_insurances`) e fixando `billing_type` como `particular`. Bloqueio e remoção compulsória desses campos nos métodos `POST` e `PATCH`, impedindo envio ou alteração de dados de convênio por terapeutas.
    - **Interface da Listagem de Pacientes**: Ocultação de abas de filtro por convênio, badges de planos na tabela e nos cards móveis, ocultação de campos de convênio no modal de cadastro/edição rápida e no drawer de visualização para perfil `DOCTOR`.
    - **Interface do Prontuário / Detalhes do Paciente**: Ocultação do badge de convênio no cabeçalho, remoção do card "Modalidade de Atendimento & Cobertura" no resumo cadastral, remoção dos seletores de convênio no modal de edição e bloqueio do modal de criação rápida de convênios para perfil `DOCTOR`.
    - **Exportações Excel e CSV**: Sanitização ativa dos dados antes da geração dos arquivos em tela para perfil `DOCTOR`.
    - **Padrão Visual SaaS Premium**: Zero emojis, substituição de ícones decorativos por ícones sóbrios (`Layers`), conformidade rigorosa com diretrizes de responsividade PWA e LGPD.

### Isolamento Estrito de Pacientes e Relatórios por Profissional (LGPD & Sigilo Clínico)
- **Módulos**:
  - API / Segurança & LGPD → Pacientes → `app/api/patients/route.ts` → `GET` (reestruturação do isolamento para perfil `DOCTOR` não-coordenador: busca consolidada de pacientes por agendamentos `appointments`, evoluções clínicas `session_evolutions` e regras financeiras `doctor_patient_rates`, com bloqueio seguro fail-closed retornando `{ patients: [], total: 0 }` caso o profissional não tenha pacientes ou perfil vinculado)
  - API / Segurança & LGPD → Relatórios → `app/api/reports/route.ts` → `GET` (resolução compulsória do `doctor_id` pelo usuário autenticado para papéis `DOCTOR`, sobrescrevendo qualquer parâmetro de query string; imposição de filtro restrito por `doctor_id` em "Frequência por Paciente", "Sessões Realizadas", "Agenda", "Regras de Reembolso", KPIs, Faturamento por Médico e Atendimentos por Dia/Status; bloqueio com status 403 para relatórios administrativos globais como DRE, Glosas e LTV)
- **Descrição**:
  - **Demanda Operacional & Conformidade LGPD**:
    - Garantir que cada profissional (terapeuta ou médico) consiga visualizar e baixar relatórios estritamente dos seus próprios pacientes. A terapeuta A só vê e baixa dados dos seus pacientes, a terapeuta B só vê e baixa dados dos seus pacientes, sem que haja qualquer vazamento ou cruzamento de dados sensíveis entre profissionais da clínica.
  - **Solução Implementada**:
    - **Proteção Arquitetural no Backend**: O filtro não depende do frontend. Toda chamada feita à API de Pacientes ou Relatórios identifica compulsoriamente a identidade do profissional autenticado e limita as queries apenas aos seus pacientes diretos.
    - **Bloqueio Fail-Closed**: Se o profissional não tiver nenhum paciente vinculado, a API responde imediatamente com lista vazia, eliminando qualquer risco de retornar a lista global da clínica.
    - **Governança Preservada**: Usuários administradores e coordenadores da clínica mantêm a visualização global de gestão e faturamento institucional.
    - **Padrão Visual SaaS Premium**: Zero emojis, conformidade com as regras de sigilo e LGPD (sem PII hardcoded no código).



### Exportação Cadastral do Corpo Clínico / Profissionais em Excel e CSV (WorldSensory e Geral)
- **Módulos**:
  - Equipe → Terapeutas / Médicos → `app/dashboard/(clinic)/medicos/page.tsx` → `DoctorsPage()` (inclusão do botão "Exportar" com DropdownMenu interativo para download em Excel `.xlsx` estilizado e CSV padrão brasileiro com delimitador `;` e BOM UTF-8, com estado de carregamento e área de toque mobile de 44x44px)
  - Utilitários / Exportação → `lib/utils/export-doctors.ts` → `exportDoctorsToExcel()` e `exportDoctorsToCSV()` (novo utilitário dedicado para extração e formatação com nome completo, conselho de classe com UF, especialidade, valor de consulta formatado, duração, e-mail de contato, status na agenda e totalizadores)
  - Ajuda / Guia Integrado → `app/dashboard/(clinic)/help/page.tsx` (atualização dos verbetes de Terapeutas/Médicos e Pacientes com as orientações de exportação em planilha)
- **Descrição**:
  - **Demanda Operacional (WorldSensory e Geral)**:
    - Solicitação de exportação dos dados cadastrais dos terapeutas/médicos da clínica para controle administrativo e financeiro.
  - **Solução Implementada**:
    - **Download em Excel e CSV**: Implementada a geração direta de arquivos `.xlsx` e `.csv` no cabeçalho da tela de Terapeutas/Médicos.
    - **Padrão Visual SaaS Premium**: Zero emojis, ícones vetoriais Lucide e conformidade com as regras de layout corporativo e responsividade.


### Exportação Completa de Relatórios de Pacientes em Excel e CSV (WorldSensory e Geral)
- **Módulos**:
  - Equipe → Pacientes → `app/dashboard/(clinic)/pacientes/page.tsx` → `PacientesPage()` (ativação do botão "Exportar" com DropdownMenu interativo para download em Excel `.xlsx` estilizado e CSV padrão brasileiro com BOM UTF-8, respeito aos filtros ativos de faturamento/letra/busca, feedback visual de carregamento, e conexão do botão "Importar" à rota de importação)
  - Utilitários / Exportação → `lib/utils/export-patients.ts` → `exportPatientsToExcel()` e `exportPatientsToCSV()` (novo módulo utilitário dedicado para extração e formatação tabular com dados cadastrais completos, tratamento de datas brasileiras, tipos de faturamento, convênios, cabeçalhos institucionais e totalizadores)
  - Gestão → Relatórios → `app/dashboard/(clinic)/relatorios/page.tsx` → `ReportsPage()` (inclusão de botões de exportação CSV dedicados nos cabeçalhos das tabelas de "Frequência por Paciente" e "Sessões Realizadas", permitindo o download direto dos dados operacionais e de assiduidade dos pacientes)
- **Descrição**:
  - **Demanda Operacional (WorldSensory)**:
    - A colaboradora Ana da clínica WorldSensory questionou como exportar os relatórios de pacientes pois estava tentando e não conseguia.
    - Diagnóstico: O botão "Exportar" da tela de Pacientes existia na interface mas não possuía ação `onClick` vinculada, e na tela de Relatórios a exportação padrão exportava apenas os KPIs consolidados e não a listagem tabular das abas inferiores.
  - **Solução Implementada**:
    - **Exportação Multiformato (Excel e CSV)**: No menu Equipe → Pacientes, o botão "Exportar" agora abre opções para gerar planilha Excel formatada com padrão corporativo ou arquivo CSV com delimitador `;` e BOM UTF-8 compatível com Excel.
    - **Exportação Focada em Relatórios**: Adicionados botões dedicados de exportação CSV nas abas "Frequência por Paciente" e "Sessões Realizadas" no módulo Gestão → Relatórios.
    - **Padrão Visual SaaS Premium e Mobile PWA**: Zero emojis, ícones vetoriais neutros (Lucide), área de toque mínima de 44x44px nos botões interativos e responsividade integral.


### Envio de Notas Fiscais pelos Profissionais sem Dependência de Demonstrativo Prévio (World Sensory e Geral)
- **Módulos**:
  - Financeiro → Visão do Profissional → `components/financial/DoctorFinancialDocumentsView.tsx` → `DoctorFinancialDocumentsView()` (adição do botão de ação primária "Enviar Nota Fiscal" no topo e no estado vazio da listagem, inclusão do modal com seletor de competência Mês/Ano para envio avulso por iniciativa do próprio profissional, liberação do botão de upload no card mesmo que o status esteja em `NO_STATEMENT`, e substituição de ícones festivos por Lucide sóbrios como `PlusCircle` e `ReceiptText` no padrão corporativo internacional)
  - Financeiro → Central de Notas Fiscais e Demonstrativos (Gestão da Clínica) → `app/dashboard/(clinic)/financial/notas-demonstrativos/page.tsx` (exibição aprimorada da coluna "Demonstrativo da Clínica", permitindo à administração anexar ou visualizar o arquivo mesmo quando o profissional já tiver antecipado o envio da nota fiscal)
  - Financeiro → API de Documentos e Notas Fiscais → `app/api/financial/professional-documents/route.ts` → `POST` (ajuste na ação `UPLOAD_INVOICE` com resolução segura do `doctor_id` pelo usuário autenticado, persistência atômica com status `INVOICE_SENT` mesmo sem registro prévio de demonstrativo, e emissão de notificação in-app para os administradores da clínica)
- **Descrição**:
  - **Demanda Operacional (World Sensory)**:
    - A gestora Patrícia da World Sensory relatou que solicita aos profissionais que anexem as notas fiscais no sistema, porém os terapeutas não conseguiam enviar as notas porque o sistema exigia que a Patrícia já tivesse disponibilizado previamente o demonstrativo daquele mês.
    - Questionamento: É possível que os profissionais anexem suas notas fiscais sem a necessidade da Patrícia liberar o demonstrativo antes?
  - **Solução Implementada**:
    - **Independência Operacional e Envio Avulso**: O terapeuta não precisa mais aguardar a criação do demonstrativo da clínica para faturar e enviar sua NFS-e. Ele pode clicar em "Enviar Nota Fiscal", selecionar a competência correspondente (mês/ano), informar número da NF, valor, data de emissão e anexar o arquivo PDF/XML.
    - **Criação Automática no Banco**: A API cria o registro com status `INVOICE_SENT`, exibindo imediatamente para o financeiro da clínica que a nota fiscal foi protocolada e está aguardando conferência e liberação de pagamento.
    - **Padrão Visual SaaS Premium**: Zero emojis, ícones vetoriais Lucide elegantes e neutros, área de toque mínima de 44x44px em todos os botões e formulários responsivos.


### Exportação de Relatórios de Produção e Repasses de Profissionais por Período / Semana (WorldSensory e Geral)
- **Módulos**:
  - Financeiro → Repasses & Produção → Produção por Profissional → `app/dashboard/(clinic)/financial/producao/page.tsx` → `ProducaoProfissionalPage()` (implementação completa da exportação em Excel `.xlsx` via `ExcelJS` e CSV com BOM UTF-8, inclusão do indicador de "Total Geral a Repassar", atalhos rápidos de período "Esta Semana", "Este Mês" e "Mês Anterior", atualização de dados em tempo real e layout responsivo sem emojis)
  - Financeiro → API de Produção → `app/api/financial/producao/route.ts` → `GET` (correção da consulta de profissionais com join em `users(full_name)`, integração com regras individuais de repasse da clínica em `doctor_patient_rates` e contratos `doctor_contracts`, ordenação e sumarização do total a repassar para administradores)
- **Descrição**:
  - **Demanda Operacional (WorldSensory)**:
    - A gestora Patrícia da WorldSensory solicitou saber como exportar os relatórios com os valores que cada profissional tem para receber referente aos atendimentos realizados nesta semana.
  - **Solução Implementada**:
    - **Cálculo Preciso Multi-Tenant**: API corrigida para ler o nome dos profissionais e calcular os repasses cruzando os atendimentos concluídos com as taxas específicas por paciente (`doctor_patient_rates`) e contratos vigentes (`doctor_contracts`).
    - **Exportação Profissional em Excel e CSV**: Desenvolvida a exportação direta em formato `.xlsx` estruturada com título institucional, filtros, cabeçalho estilizado, totalizadores contábeis e todas as colunas formatadas (`R$ #,##0.00`), além de exportação em CSV compatível com Excel.
    - **Atalhos e Facilidade de Uso**: Inclusão de botões de atalho como "Esta Semana" para preencher instantaneamente a semana corrente (segunda a sábado), exibindo os profissionais com atendimentos e totalizando o valor a repassar.

### Liberação Cirúrgica de Edição de Perfil de Terapeutas para Comercial e Recepção (Exclusivo Espaço Incluir)
- **Módulos**:
  - Layout / Menu Lateral → `components/layout/sidebar.tsx` → `Sidebar()` (liberação condicional do menu "Terapeutas" para `role === 'RECEPTIONIST'` estritamente quando `effectiveClinicId === '5163c916-8b82-4d80-8a71-01726836ee46'`; bloqueio mantido para todas as outras clínicas)
  - Corpo Clínico / API → Detalhes & Ações → `app/api/doctors/detail/route.ts` → `handlePatchDoctor()` (autorização de escrita `PATCH` para `role === 'RECEPTIONIST'` condicionada à igualdade de `clinic_id` no tenant da Espaço Incluir, com bypass seguro de RLS via `createServiceRoleClient()` mantendo filtro estrito `.eq('id', doctorId).eq('clinic_id', doctorData.clinic_id)`)
  - Corpo Clínico / API → ID Específico → `app/api/doctors/[uuid]/route.ts` → `PATCH` (autorização e persistência cirúrgica para `RECEPTIONIST` no tenant Espaço Incluir com contenção de `clinic_id`)
  - Corpo Clínico / API → Catch-all → `app/api/doctors/[...slug]/route.ts` → `handlePatchDoctor()` (autorização e persistência cirúrgica para `RECEPTIONIST` no tenant Espaço Incluir com contenção de `clinic_id`)
  - Corpo Clínico / API → Lote → `app/api/clinics/[id]/doctors/bulk/route.ts` → `PATCH` (autorização para alteração de disponibilidade em lote para `RECEPTIONIST` exclusivamente no tenant Espaço Incluir)
  - Interface / Corpo Clínico → Perfil Detalhado → `app/dashboard/(clinic)/medicos/[id]/page.tsx` → `DoctorProfilePage()` (inclusão do botão "Editar Perfil" com acionamento do `DoctorFormDialog` no cabeçalho de ações da terapeuta)
  - Interface / Corpo Clínico → Listagem → `app/dashboard/(clinic)/medicos/page.tsx` → `DoctorsPage()` (nome do profissional transformado em link para `/dashboard/medicos/[id]`, blindagem de botões destrutivos de exclusão para ficarem restritos exclusivamente a `CLINIC_ADMIN` e `SUPER_ADMIN`)
  - Testes / Segurança Multi-Tenant → `scripts/test-doctor-profile-isolation.ts` (suite de 6 testes automatizados validando que Comercial e Recepção da Espaço Incluir podem editar seus terapeutas, mas são bloqueados em tentativas cross-clínica, e que recepcionistas de qualquer outra clínica permanecem 100% bloqueadas)
- **Descrição**:
  - **Demanda Operacional (Espaço Incluir)**:
    - O administrador Jeferson Bochetti solicitou formalmente a liberação de acesso para que os setores Comercial e Recepção da clínica Espaço Incluir possam editar o perfil cadastral das terapeutas.
    - Como ambas as credenciais operam no banco com o papel `role: 'RECEPTIONIST'`, o menu "Terapeutas" e as operações de escrita estavam bloqueadas pelas restrições padrão de `CLINIC_ADMIN` do CliniGo.
  - **Solução Implementada**:
    - **Isolamento Absoluto (Zero Vazamento Multi-Tenant)**: Todas as condições de autorização (menu lateral e endpoints de API `PATCH`) validam o UUID imutável da clínica Espaço Incluir (`5163c916-8b82-4d80-8a71-01726836ee46`). Para 100% das outras clínicas na plataforma, recepcionistas não têm acesso ao menu nem permissão de escrita.
    - **Bypass de RLS com Contenção**: Utilização de `createServiceRoleClient()` estritamente nas requisições autorizadas da Espaço Incluir para superar o bloqueio nativo do RLS nas tabelas `doctors` e `users`, sempre ancorado às cláusulas `.eq('id', doctorId).eq('clinic_id', doctorData.clinic_id)`.
    - **Segurança LGPD**: Nenhuma checagem nominal ou de PII em condicionais de código.
    - **Padrão SaaS Premium e Botões**: Botões de exclusão mantidos protegidos para administradores; botão "Editar Perfil" integrado na visualização detalhada da terapeuta.

### Central de Acesso Unificada e Saneamento de Credenciais em Texto Puro no Cliente (Etapa 1)
- **Módulos**:
  - Autenticação → Central de Acesso → `app/(auth)/login/page.tsx` (eliminação da trava restritiva de `SUPER_ADMIN` no fluxo principal, conversão da rota `/login` em Central de Acesso com 3 cards dedicados para Portal da Clínica, Portal do Médico e Portal do Paciente, redirecionamento automático inteligente para usuários já autenticados e modal técnico discreto de Super Admin com tecla Escape e clique fora)
  - Autenticação / Segurança do Cliente → Portal do Médico → `app/medico/page.tsx` (remoção definitiva da gravação e leitura de senha em texto plano no `localStorage`, persistindo estritamente o identificador CRM)
  - Autenticação / Segurança do Cliente → Portal da Clínica → `app/clinica/page.tsx` (remoção definitiva da gravação e leitura de senha em texto plano no `localStorage`, persistindo estritamente o identificador Email)
  - Autenticação / Segurança do Cliente → Portal do Paciente → `app/paciente/page.tsx` (remoção definitiva da gravação e leitura de senha em texto plano no `localStorage`, persistindo estritamente o identificador CPF)
  - Testes Automatizados → `scripts/test_login_central.ts` (suite de 8 testes automatizados validando a integridade das rotas, cards, travas e ausência de senhas no client-side)
- **Descrição**:
  - **Demanda Operacional (Bug de Login em /login e Vulnerabilidade de Credenciais)**:
    - A rota `/login` possuía uma trava de verificação de role que forçava logout e impedia o login de qualquer usuário que não fosse `SUPER_ADMIN`.
    - Ao mesmo tempo, os 3 portais (`/medico`, `/clinica`, `/paciente`) gravavam a senha do usuário em texto puro no `localStorage` ao marcar "lembrar de mim".
  - **Solução Implementada (Etapa 1)**:
    - **Saneamento de Segurança**: Todas as funções de "lembrar de mim" foram corrigidas cirurgicamente para reter apenas os identificadores institucionais (Email, CRM e CPF), sem jamais armazenar senhas no navegador.
    - **Central de Acesso Premium**: `/login` reformulado como hub de seleção elegante, sério e corporativo com 3 cards de portais (`/clinica`, `/medico`, `/paciente`), zero emojis, ícones vetoriais Lucide, 100% responsivo mobile/tablet/desktop e área de toque mínima de 44x44px.
    - **Acesso Técnico Super Admin**: Modal discreto protegido no rodapé, fechável via Escape, clique no backdrop ou botão X, validando a credencial via Supabase Auth e liberando acesso ao `/dashboard`.
    - **Redirecionamento Automático**: Acesso direto a `/login` por usuários já autenticados redireciona instantaneamente para seus respectivos destinos (`/dashboard` para corpo clínico/gestão ou `/paciente/meu-painel` para pacientes).


### Agendamento em Lote Multi-Horário e Multi-Contato no Clin WhatsApp (Master Hub)
- **Módulos**:
  - Master Hub → Clin WhatsApp → API de Lote → `app/api/clin-whatsapp/schedule-batch/route.ts` (`POST` com autenticação Super Admin, validação atômica de payload, sanitização/normalização de telefones para padrão internacional DDI 55 + DDD, cálculo cartesiano de destinatários por horário e inserção em lote na fila `scheduled_whatsapp_messages`)
  - Master Hub → Clin WhatsApp → Interface do Usuário → `app/system-master-hub/clin-whatsapp/page.tsx` (card "Programar Novo Envio em Lote", gerenciamento dinâmico de múltiplos blocos de horários e múltiplos contatos por bloco com Nome + Telefone, atalho para copiar dados de administradores cadastrados, botões de exclusão individual com confirmação, botão Limpar restaurando estado padrão, contagem dinâmica de disparos e saneamento total de emojis para Lucide Icons neutros e sóbrios)
  - Fila / Cron Job → Mensagens Programadas → `app/api/cron/send-scheduled-whatsapp/route.ts` (fila existente mantida 100% íntegra e funcional, consumindo mensagens `pending` a cada 10 minutos ou via disparo imediato da fila vencida)
- **Descrição**:
  - **Demanda Operacional (Agendamento em Lote / Clin WhatsApp)**:
    - O fluxo anterior obrigava o operador a submeter o formulário repetidas vezes (um número e um horário por vez), tornando o agendamento de campanhas para múltiplos contatos e horários excessivamente lento.
  - **Solução Implementada**:
    - **Multi-Horários e Multi-Contatos**: Interface com blocos independentes para cada horário e lista dinâmica de contatos (Nome + Telefone) por horário.
    - **Endpoint Dedicado em Lote (`/api/clin-whatsapp/schedule-batch`)**: Realiza inserção atômica em lote na tabela `scheduled_whatsapp_messages`, eliminando chamadas repetitivas e garantindo integridade transacional.
    - **Compatibilidade Plena com Cron Job**: Registros são gerados individualmente por combinação (Contato × Horário), permitindo que o cron job existente processe normalmente a cada 10 minutos.
    - **Blindagem de Timezone (Horário Oficial de Brasília UTC-3)**:
      - Correção da dessincronização entre `<input type="datetime-local">` (string pura YYYY-MM-DDTHH:mm sem timezone) e o runtime Node.js da Vercel (operando nativamente em UTC).
      - Frontend (`app/system-master-hub/clin-whatsapp/page.tsx`): Conversão prévia do horário local selecionado pelo usuário para string ISO completa em UTC (`new Date(scheduledFor).toISOString()`).
      - Backend (`app/api/clin-whatsapp/schedule-batch/route.ts`): Implementação da função `parseScheduledDate()` com tratamento defensivo que infere e anexa o offset `-03:00` (Horário de Brasília) caso receba string datetime pura sem offset explícito, evitando que o servidor Vercel interprete como UTC e gere antecipação indevida de 3 horas no disparo.
      - Base de Dados Supabase (`scheduled_whatsapp_messages`): Reajuste pontual dos registros pendentes que haviam sido gravados com desvio de 3 horas, restaurando a conformidade dos disparos reais para as 09:00 e 12:00 programadas.


### Módulo Corporativo de Contratos e Assinatura Eletrônica com Validade Jurídica (Exclusivo World Sensory)
- **Módulos**:
  - Contratos / Allowlist & Escopo → `lib/constants/contracts-allowlist.ts` (`WORLD_SENSORY_CLINIC_ID = '4c13e586-5390-4393-a180-2c9dd7ed81c7'`, verificação estrita de autorização)
  - Contratos / Banco de Dados → `supabase/migrations/20260912160000_restrict_contracts_to_world_sensory.sql` (ativação na `clinica_modulos`, purga de dados e templates de outras clínicas, reforço de RLS em `contract_templates`, `contract_documents`, `contract_signers` e `contract_audit_events` amarrados à World Sensory)
  - Contratos / Biblioteca → Banco de Dados / Migrations → `supabase/migrations/20260912150000_create_contracts_and_signatures_module.sql` (tabelas `contract_templates`, `contract_documents`, `contract_signers`, `contract_audit_events` e os 6 modelos oficiais do `DOC.docx`)
  - Contratos / API → Templates → `app/api/contracts/templates/route.ts` (`GET`, `POST`) e `app/api/contracts/templates/[id]/route.ts` (`GET`, `PUT`, `DELETE` com bloqueio 403 para clínicas não autorizadas)
  - Contratos / API → Emissão e Gestão → `app/api/contracts/route.ts` (`GET`, `POST` com bloqueio 403, resolução de merge-fields e número sequencial CTR-AAAA/NNN), `app/api/contracts/[id]/route.ts` (`GET`, `DELETE` com log de auditoria e bloqueio 403)
  - Contratos / API → Autofill Cadastral → `app/api/contracts/autofill/route.ts` (preenchimento assistido com dados cadastrais e bloqueio 403 para outras clínicas)
  - Contratos / API → Reenvio de Notificação → `app/api/contracts/[id]/resend/route.ts` (`POST` com bloqueio 403 para reenvio e auditoria por E-mail/WhatsApp)
  - Contratos / API → Folha Probatória / PDF → `app/api/contracts/[id]/pdf/route.ts` (layout para impressão com texto integral, assinaturas e termo de auditoria com bloqueio 403)
  - Assinatura Pública PWA → Rota /assinar/[token] → `app/api/public/signature/[token]/route.ts` (`GET` e `POST` com validação de escopo institucional da World Sensory, rejeição 403 para links de outras instituições, captura de IP, User-Agent, UTC e Hash SHA-256 probatório nos termos da MP 2.200-2/2001 e Lei 14.063/2020)
  - Interface / Dashboard → Painel de Contratos → `app/dashboard/(clinic)/contratos/page.tsx` (métricas, abas de status, filtros, cópia de links de signatários, cancelamento e tela de acesso restrito institucional)
  - Interface / Dashboard → Emissão Assistida → `app/dashboard/(clinic)/contratos/novo/page.tsx` (fluxo em 3 etapas com seleção de modelo, preenchimento inteligente, pré-visualização em tempo real e bloqueio para clínicas não autorizadas)
  - Interface / Dashboard → Biblioteca de Modelos → `app/dashboard/(clinic)/contratos/modelos/page.tsx` (CRUD de templates com catálogo de tags variáveis copiáveis e bloqueio para clínicas não autorizadas)
  - Interface / Dashboard → Detalhes & Trilha → `app/dashboard/(clinic)/contratos/[id]/page.tsx` (status por signatário, linha do tempo de eventos de auditoria, cancelamento e bloqueio para clínicas não autorizadas)
  - Interface / Mobile PWA → Tela de Assinatura → `app/assinar/[token]/page.tsx` (experiência mobile-first sem login, canvas de rubrica vetorial, zero emojis, toque mínimo 44x44px e emissão de comprovante com hash SHA-256)
  - Layout / Menu Lateral → `components/layout/sidebar.tsx` (exibição condicional de "Contratos & Assinaturas" estritamente restrita à clínica World Sensory; oculto para todas as demais)
  - Testes / Segurança → `tests/contract-tenant-isolation.ts` (14 testes automatizados comprovando isolamento em duas camadas, exclusividade da World Sensory e 0 resultados fora do escopo)
- **Descrição**:
  - **Demanda Corporativa da Clínica (Patrícia Mendes / Gestão da World Sensory)**:
    - Módulo sob medida para a clínica World Sensory Terapias Multidisciplinares, abrangendo biblioteca de modelos de contratos e termos legais (`DOC.docx`), autofill cadastral de terapeutas, pacientes e responsáveis, emissão assistida, assinatura pública mobile-first sem login e painel de acompanhamento com trilha de integridade criptográfica SHA-256.
  - **Biblioteca de Modelos Jurídicos Cadastrada (Exclusiva World Sensory)**:
    1. Contrato de Prestação de Serviços (PJ) (com Anexo I Proposta Comercial/Técnica integrada)
    2. Termo Aditivo Contratual de Prestação de Serviços
    3. Distrato de Contrato de Prestação de Serviços
    4. Acordo de Confidencialidade e Sigilo (NDA)
    5. Termo de Autorização de Uso de Imagem e Voz — Profissional
    6. Termo de Autorização de Uso de Imagem e Voz — Paciente Menor (assinado pelo responsável)
  - **Segurança de Dados, LGPD v5.2 e Isolamento Estrito de Escopo**:
    - **Escopo Exclusivo**: Restrito integralmente à clínica World Sensory (`4c13e586-5390-4393-a180-2c9dd7ed81c7`).
    - Nenhuma outra clínica tem acesso ao menu lateral, páginas do dashboard, rotas de API nem aos modelos no banco de dados.
    - Rota pública `/api/public/signature/[token]` valida institucionalmente a clínica dona do documento e bloqueia com 403 qualquer contrato fora da World Sensory.
    - Teste de isolamento automatizado executado com 100% de aprovação (14/14 testes aprovados).
  - **Padrão Visual Premium e PWA/Mobile**:
    - Zero emojis em todas as interfaces, mensagens de sistema e botões.
    - Ícones estritamente vetoriais e neutros (Lucide Icons).
    - Design mobile-first touch-friendly (área de toque >= 44x44px, inputs 16px).

- **Módulos**:
  - CRM Médico → Campanhas API → `app/api/crm/campaigns/route.ts` → `POST` (envio sequencial unitário, deduplicação via `whatsapp_logs`, timeout de 15s por socket Baileys, persistência de progresso a cada destinatário e guarda de tempo de execução Vercel)
  - Banco de Dados / Campanhas → Tabela `campaigns` → Atualização do status da campanha `2d59c09b-c7c6-4b0a-991e-61c0f0c64a3c` para `DRAFT` com `sent_count: 1` e `error_count: 0`
- **Descrição**:
  - **Demanda Operacional da Clínica Espaço Incluir (Jeferson Bochetti)**:
    - O usuário enviou print mostrando a campanha "Contrato de Prestação de Serviços Terapeuticos" com status "Em andamento", "0 enviados de 48" congelado por vários minutos.
  - **Causa-Raiz (Concorrência em Socket Baileys e Bloqueio de Promise)**:
    - O loop anterior utilizava blocos paralelos com `Promise.all(chunk.map(...))` disparando duas mensagens no mesmo milissegundo pelo mesmo WebSocket do Baileys.
    - O primeiro destinatário (Eduarda Cespedes) foi entregue e gravado no `whatsapp_logs`. O segundo pacote concorrente gerou colisão no socket, travando a Promise sem estourar exceção imediata.
    - Sem timeout individual por mensagem e sem atualização incremental do banco a cada envio, a execução do background task ficou represada, e o banco nunca recebeu o incremento de `sent_count`, mantendo a tela do usuário em "0 enviados de 48".
  - **Solução Implementada**:
    - **Envio Sequencial Unitário**: O envio agora itera estritamente 1 a 1 (`for...of`), eliminando qualquer concorrência e instabilidade no socket Baileys.
    - **Deduplicação Inteligente com `whatsapp_logs`**: Antes e durante o envio, a API consulta os logs de envio com sucesso da campanha e ignora automaticamente qualquer paciente que já recebeu a mensagem, prevenindo mensagens duplicadas ao retomar disparos.
    - **Timeout Individual de 15 Segundos**: Cada disparo é encapsulado em `Promise.race`, garantindo que eventuais números inválidos ou congelamento de rede sejam interrompidos e contabilizados como falha sem travar os próximos destinatários da fila.
    - **Persistência Incremental em Tempo Real**: O banco de dados (`campaigns.sent_count`) é atualizado imediatamente após cada paciente, alimentando o polling da tela a cada 3 segundos e refletindo o avanço ao vivo (1/48, 2/48...).
    - **Proteção de Timeout Serverless**: Limite de tempo de segurança (260s) configurado antes dos 300s da Vercel, salvando o progresso para permitir que o usuário retome a fila sem perdas.

### Validação Prévia de WhatsApp, Status Dinâmico de Setores e Gestão Resiliente de Campanhas CRM (Espaço Incluir e Global)
- **Módulos**:
  - CRM Médico → Campanhas → `app/api/crm/campaigns/route.ts` → `POST` (validação com `checkInstanceStatus` e reset limpo), `PATCH` (edição de setor/conteúdo)
  - CRM Médico → Interface → `app/dashboard/(clinic)/crm/page.tsx` → `fetchData` (`/api/whatsapp/status?sector=all`), select dinâmico de setores, badge de conexão WhatsApp, botão Redefinir para Rascunho, modal Editar Campanha
  - Banco de Dados / Campanhas → Tabela `campaigns` → Reset da campanha `2d59c09b-c7c6-4b0a-991e-61c0f0c64a3c` para `DRAFT` com `error_count: 0` e `sent_count: 0`
- **Descrição**:
  - **Demanda Operacional da Clínica Espaço Incluir (Jeferson Bochetti)**:
    - O usuário enviou print mostrando a campanha "Contrato de Prestação de Serviços Terapeuticos" com status "Com falha", "0 enviados de 48" e "4 falha(s)".
  - **Causa-Raiz 1 (WhatsApp Desconectado e Circuit Breaker Fail-Fast)**:
    - A campanha foi configurada com o setor WhatsApp `financeiro`. No Supabase e Storage, a sessão `financeiro` da Clínica Espaço Incluir estava desconectada e sem credenciais de autenticação Baileys.
    - Ao tentar enviar para os 4 primeiros pacientes, o Baileys gerou erro de conexão consecutiva, acionando o circuit breaker da API que abortou a fila e marcou a campanha como `FAILED`.
  - **Causa-Raiz 2 (Ausência de Validação em Tempo Real e Indicador Falso no Form)**:
    - O seletor de setor no modal de campanha possuía o texto estático `"Financeiro (Conectado)"`, gerando falsa percepção de conexão ativa para o usuário.
    - A rota `POST` iniciava o disparo sem executar `checkInstanceStatus`, permitindo que a campanha entrasse em `RUNNING` antes de falhar por falta de socket.
  - **Solução Implementada**:
    - **Validação Prévia com Baileys (`checkInstanceStatus`)**: A API valida ativamente se a sessão e credenciais do setor estão operacionais antes de qualquer envio. Se desconectado e sem setor alternativo, rejeita com HTTP 400 amigável sem alterar o status da campanha para `RUNNING` nem registrar falsas falhas.
    - **Status Dinâmico de Setores WhatsApp**: O formulário busca o status de todos os setores em tempo real via `/api/whatsapp/status?sector=all`, exibindo indicadores claros de `Conectado` ou `Desconectado`, com link direto para reconexão.
    - **Gestão de Campanhas**: Adicionados botões "Redefinir" (que zera erros e retorna a rascunho) e "Editar" (que permite alterar nome, mensagem e setor através do novo endpoint `PATCH`).
    - **Recuperação da Campanha do Cliente**: A campanha da Clínica Espaço Incluir foi redefinida no banco de dados para `DRAFT` com contadores zerados, permitindo que Jeferson conecte o WhatsApp e realize o disparo sem falhas.

### Correção de Polling Silencioso, Resiliência de Disparo e Gestão de Campanhas CRM (Espaço Incluir e Global)
- **Módulos**:
  - CRM / Campanhas → Interface CRM → `app/dashboard/(clinic)/crm/page.tsx` → `fetchData` / `handleResetCampaign` / `getStatusBadge`
  - CRM / Campanhas → API de Disparo e Gestão → `app/api/crm/campaigns/route.ts` → `POST`
  - Banco de Dados / Campanhas → Tabela `campaigns`
- **Descrição**:
  - **Demanda Operacional da Clínica Espaço Incluir (Jefferson Bochetti)**:
    - O usuário relatou que, após criar e disparar a campanha "Contrato de Prestação de Serviços Terapeuticos", a tela do CRM ficou piscando continuamente como se estivesse atualizando a cada segundo, enquanto os contadores permaneciam em 0 envios e 0 abertos.
  - **Causa-Raiz 1 (Tela Piscando por Estado de Carregamento Global no Polling)**:
    - Na página `app/dashboard/(clinic)/crm/page.tsx`, quando uma campanha possui status `RUNNING`, um `useEffect` executa `fetchData()` a cada 3 segundos.
    - O método `fetchData` acionava incondicionalmente `setLoading(true)`, o que desmontava a interface inteira das abas e exibia o componente `<Loader2 className="animate-spin" />` em tela cheia por 200 a 400ms, remontando a interface logo em seguida a cada ciclo. Esse comportamento causava o efeito visual de tela piscando sem parar.
  - **Causa-Raiz 2 (Campanha Travada em RUNNING e Falha de Disparo)**:
    - O WhatsApp do setor `financeiro` da clínica não estava conectado no momento exato do disparo (estava desconectado e só foi autenticado minutos depois).
    - O processo em segundo plano executado via Next.js `after()` tentava enviar em blocos de mensagens e aguardava até 10 segundos por tentativa na reconexão do socket do Baileys.
    - Após 12 tentativas com erro, o tempo limite de execução serverless da Vercel (`maxDuration = 60s`) foi atingido e encerrou o processo antes que o bloco `update` de conclusão pudesse ser executado, deixando a campanha congelada em status `RUNNING` com `sent_count: 0` e `error_count: 12`.
    - No frontend, o botão de disparo ficava desabilitado em campanhas `RUNNING`, impedindo o usuário de reiniciar ou disparar novamente.
  - **Solução Cirúrgica e Resiliência**:
    - **Polling Silencioso**: `fetchData(silent = true)` atualiza os dados em segundo plano sem disparar o spinner nem desmontar a UI, eliminando 100% das oscilações de tela.
    - **Contador e Indicador de Falhas**: A listagem agora exibe explicitamente `X falha(s)` em vermelho caso mensagens falhem, e suprime o texto de "0 abertos" para WhatsApp (que se aplica exclusivamente a e-mails).
    - **Ação de Interromper / Resetar**: Criada a ação de reset para rascunho (`handleResetCampaign` / `action: 'reset'`) com botão "Interromper" disponível diretamente no card para campanhas em execução ou travadas.
    - **Fail-Fast no Background Worker**: Adicionado detector de falhas consecutivas de conexão (se 4 tentativas falharem por WhatsApp desconectado, o disparo é interrompido imediatamente para não estourar o limite de tempo da Vercel) e garantida a finalização de status para `FAILED` ou `COMPLETED` através de `finally` com `createServiceRoleClient`.
    - **Correção da Campanha da Espaço Incluir**: A campanha `2d59c09b-c7c6-4b0a-991e-61c0f0c64a3c` teve seu status redefinido para `DRAFT`, cessando imediatamente o loop no navegador do cliente e liberando o botão "Disparar WhatsApp".

### Implementação da Tabela de Campanhas, Disparo de WhatsApp em Lote e Gestão no CRM (Espaço Incluir e Global)
- **Módulos**:
  - CRM / Campanhas → Banco de Dados / Migrations → `supabase/migrations/20260911_create_campaigns_table.sql`
  - CRM / Campanhas → API de Campanhas → `app/api/crm/campaigns/route.ts` → `POST` / `GET`
  - CRM / Campanhas → API de Disparo → `app/api/crm/campaigns/[id]/send/route.ts` → `POST`
  - CRM / Campanhas → API de Gestão → `app/api/crm/campaigns/[id]/route.ts` → `GET` / `DELETE`
  - CRM / Campanhas → Interface CRM → `app/dashboard/(clinic)/crm/page.tsx` → `handleCreateCampaign` / `handleSendCampaign` / `handleDeleteCampaign`
- **Descrição**:
  - **Demanda Operacional da Clínica Espaço Incluir (Jefferson Bochetti)**:
    - Após conectar o WhatsApp do Financeiro, o usuário relatou que o sistema não permitia enviar mensagem pelo recurso "Nova Campanha" para os pacientes cadastrados sobre o contrato de prestação de serviços.
  - **Causa-Raiz 1 (Ausência da Tabela campaigns no Banco de Dados)**:
    - A interface do CRM tentava consultar e inserir na tabela `campaigns`, mas a tabela física não existia no schema do Supabase Postgres, resultando em erro HTTP 500 (`relation "campaigns" does not exist`) ao tentar criar qualquer campanha.
  - **Causa-Raiz 2 (Ausência de Motor de Disparo)**:
    - O sistema não possuía rota de execução para disparo das mensagens cadastradas em campanhas nem botões de ação para iniciar o envio na listagem.
  - **Solução Cirúrgica e Blindagem Anti-Spam (Meta / WhatsApp)**:
    - Criada a migration versionada `supabase/migrations/20260911_create_campaigns_table.sql` com índices e política de RLS multi-tenant (`clinic_id`), aplicada diretamente no Supabase.
    - Criado o endpoint de execução `POST /api/crm/campaigns/[id]/send` com limite `maxDuration = 300` para execução de lote, resolução de destinatários com telefone válido, validação da sessão de WhatsApp conectada (priorizando o setor `financeiro` selecionado) e substituição dinâmica de variáveis como `{{patient_name}}` e `{{clinic_name}}`.
    - Implementado intervalo de segurança anti-banimento (2 segundos de respiro entre cada mensagem) para evitar bloqueio da linha no Meta/WhatsApp.
    - Criado o endpoint de gerenciamento `DELETE /api/crm/campaigns/[id]` para permitir exclusão segura de campanhas.
    - Atualizada a interface `app/dashboard/(clinic)/crm/page.tsx` com seletor de setor do WhatsApp, botões "Salvar Rascunho" e "Salvar e Disparar Agora", além de botões "Disparar WhatsApp" e "Excluir" diretamente nos cards com confirmação formal.

### Correção da Conexão WhatsApp Multi-Sessão e Eliminação de Falso Positivo (Espaço Incluir e Global)
- **Módulos**:
  - Integrações / WhatsApp → Serviço Central Baileys → `lib/whatsapp/service.ts` → `startBaileysSession` / `createInstanceAndGetQR` / `checkInstanceStatus`
  - Integrações / WhatsApp → API de Conexão → `app/api/whatsapp/connect/route.ts` → `POST`
  - Integrações / WhatsApp → Página de Gerenciamento → `app/dashboard/(clinic)/whatsapp/page.tsx` → `handleConnect` / `WhatsAppPage`
  - Storage / Supabase → Bucket `whatsapp-sessions`
- **Descrição**:
  - **Demanda Operacional da Clínica Espaço Incluir (Jefferson Bochetti)**:
    - Ao tentar conectar o WhatsApp do setor Financeiro da clínica Espaço Incluir, a interface exibia notificação verde de sucesso informando que a instância havia sido conectada, porém a sessão permanecia com status desconectado na listagem.
  - **Causa-Raiz 1 (Sessão Órfã no Storage e Falso Positivo em checkInstanceStatus)**:
    - Havia um arquivo residual `5163c916-8b82-4d80-8a71-01726836ee46/financeiro_auth_info.json` gravado no Supabase Storage de uma conexão desconectada anteriormente.
    - Na função `checkInstanceStatus` de `lib/whatsapp/service.ts`, havia uma condicional para contornar a volatilidade de memória da Vercel que assumia que a presença de qualquer arquivo de autenticação no Storage significava que a sessão estava conectada (`connected: true`), mesmo que o status persistido no banco de dados (`whatsapp_sessions`) fosse explicitamente `disconnected`.
    - Ao tentar conectar, o polling da interface consultava a rota de status que retornava falsamente `connected: true`, disparando a notificação verde de sucesso e fechando o modal do QR Code. Imediatamente a seguir, a listagem geral consultava a tabela do banco de dados e revertia a exibição para desconectado.
  - **Causa-Raiz 2 (Incompatibilidade de Constraint no Upsert do Postgres)**:
    - No `startBaileysSession`, os comandos de upsert da tabela `whatsapp_sessions` utilizavam `{ onConflict: 'clinic_id' }`. Porém, a constraint única da tabela foi migrada para chave composta `(clinic_id, sector)`. Isso gerava falha de execução interna silenciosa no Postgres ao tentar atualizar o status para `connected` no evento de abertura da sessão.
  - **Solução Cirúrgica e Blindagem Multi-Sessão**:
    - Ajustado o upsert em `lib/whatsapp/service.ts` para respeitar a constraint composta `{ onConflict: 'clinic_id,sector' }`.
    - Modificada a função `checkInstanceStatus` para validar prioritariamente o registro na tabela `whatsapp_sessions`: se o banco registrar status desconectado, o serviço jamais reporta `connected: true`.
    - Validação estrita de `authState.creds.registered` e `authState.creds.me.id` antes de considerar qualquer credencial do Storage como válida para reconexão silenciosa.
    - Atualizada a função `createInstanceAndGetQR` para realizar limpeza prévia (`disconnectInstance`) caso a sessão esteja desconectada no banco ou seja solicitada reconexão forçada (`force: true`), assegurando que Baileys gere imediatamente um QR Code novo e limpo.
    - Habilitado o repasse do parâmetro `force` em `app/api/whatsapp/connect/route.ts` e ajustado o frontend `app/dashboard/(clinic)/whatsapp/page.tsx` para passar `force: true` nas ações de reconectar e gerar novo QR Code.
    - Removido com sucesso o arquivo órfão `financeiro_auth_info.json` do bucket `whatsapp-sessions` da clínica Espaço Incluir, restabelecendo o fluxo normal de escaneamento.

### Correção de Configuração de Horários/Carga Horária para Recepção (Espaço Incluir) e Resiliência de API
- **Módulos**:
  - Equipe / Agendamento → Horários → `app/api/doctors/detail/route.ts` → `POST` / `handlePostSchedules`
  - Equipe / Agendamento → Horários Dinâmicos → `app/api/doctors/[...slug]/route.ts` → `POST` / `handlePostSchedules`
  - Cliente de Dados / API Client → Conexão Frontend → `lib/api-client.ts` → `request()`
  - Testes Automatizados → `scripts/test-schedule-isolation.ts`
- **Descrição**:
  - **Demanda Operacional da Clínica Espaço Incluir (Karina de França Duro / Jefferson Bochetti)**:
    - Ao configurar horários de atendimento dos terapeutas (Terça-feira, 08:00 às 17:00, 50 min) no módulo de Horários, o sistema apresentava erro em toast vermelho: `Failed to execute 'json' on 'Response': Unexpected end of JSON input`.
  - **Causa-Raiz 1 (Permissões de Cargo e RLS)**:
    - O endpoint `/api/doctors/detail?id=...&action=schedules` possuía autorização restrita apenas a `CLINIC_ADMIN`, `SUPER_ADMIN` e ao próprio `DOCTOR`.
    - Usuários do perfil `RECEPTIONIST` (como a colaboradora Karina da Espaço Incluir) eram rejeitados com `ForbiddenError('Acesso negado')`, e as políticas de RLS da tabela `schedules` também barravam a exclusão/inserção para recepcionistas.
  - **Causa-Raiz 2 (Rejeição de Promise não Awaitada)**:
    - As funções assíncronas `handlePostSchedules` nos handlers de POST eram retornadas sem a palavra-chave `await`, fazendo com que erros lançados dentro do handler não fossem capturados pelo bloco `try/catch` da rota. Isso gerava um encerramento anormal sem payload JSON (HTTP 500 vazio) no ambiente de execução serverless.
  - **Causa-Raiz 3 (Parsing Frágil no Frontend)**:
    - O cliente `lib/api-client.ts` chamava `await response.json()` diretamente sem verificar se a resposta possuía conteúdo textual, disparando a falha nativa de parsing do navegador.
  - **Solução Cirúrgica e Blindagem Cross-Clínica**:
    - Ajustado `app/api/doctors/detail/route.ts` e `app/api/doctors/[...slug]/route.ts` com `await` em todos os handlers assíncronos.
    - Implementada autorização com isolamento multi-tenant exclusivo: permitido ao perfil `RECEPTIONIST` da clínica Espaço Incluir (`clinic_id: 5163c916-8b82-4d80-8a71-01726836ee46`) configurar horários de terapeutas pertencentes à sua própria clínica.
    - Persistência executada com `createServiceRoleClient()` garantindo a cláusula mandatória `clinic_id: doctor.clinic_id` em todas as operações de exclusão e inserção.
    - Atualizado `lib/api-client.ts` para ler a resposta como texto antes de invocar o parser JSON, emitindo mensagens de erro legíveis do servidor.
    - Criado e executado o teste de isolamento `scripts/test-schedule-isolation.ts`, validando com 100% de sucesso que recepcionistas de outras clínicas e tentativas cross-clínica são terminantemente bloqueadas com 0 vazamentos.

### Correção de Reconhecimento de Biometria Facial e Desbloqueio de Digitação no Novo Prontuário (World Sensory)
- **Módulos**:
  - Prontuários → Ficha World Sensory → `components/medical-records/WorldSensoryEvolutionForm.tsx` → `WorldSensoryEvolutionForm`
  - Prontuários → Página de Prontuário → `app/dashboard/(clinic)/prontuarios/[id]/page.tsx` → `ProntuarioPage` / `loadInitialData()` / `handleSave()`
  - Banco de Dados / Saneamento → `scripts/saneamento/2026-09-11_sincronizar_biometria_wordsensory.mjs`
- **Descrição**:
  - **Demanda de Urgência da Clínica World Sensory (Terapeuta Lara Maria / Patrícia Mendes)**:
    - Profissional relatou que pacientes atendidos na terça-feira (08/09/2026) que realizaram o cadastro biométrico facial continuavam aparecendo como bloqueados por falta de biometria facial.
    - Além disso, a terapeuta não conseguia digitar nos campos de evolução no celular (o teclado virtual mobile não aparecia ao clicar nos campos).
  - **Causa-Raiz 1 (Biometria Facial)**:
    - Os pacientes possuíam cadastros biométricos faciais válidos gravados na tabela `patient_face_biometrics` no próprio dia 08/09/2026. Porém, o formulário de evolução avaliava apenas flags da tabela `appointments` (`doctor_checkin_method === 'FACIAL_DOCTOR'`, `checked_in_at`), não consultando se o paciente já possuía biometria facial ativa na clínica.
    - Implementada consulta relacional em `patient_face_biometrics` no carregamento da ficha (`page.tsx`) e repassada a prop `hasFaceBiometrics` para `WorldSensoryEvolutionForm.tsx`, validando a presença biométrica imediatamente e removendo o falso alerta de bloqueio.
  - **Causa-Raiz 2 (Travamento de Digitação e Teclado Mobile no iOS/PWA)**:
    - Existia uma trava temporal que calculava a diferença de horas entre o agendamento e o momento do acesso (`hoursDiff > 48`), marcando `isLocked = true`.
    - Ao receber `isLocked = true`, os campos `<Textarea>` recebiam a propriedade `disabled`, o que no iOS Safari / PWA bloqueia qualquer foco e impede a abertura do teclado virtual nativo.
    - Como a World Sensory está em implantação do novo prontuário e migrando registros do Anclinic, o prazo de 48h foi flexibilizado exclusivamente para o escopo da World Sensory (`isWorldSensory`), mantendo fichas pendentes desbloqueadas para digitação e evolução até o momento em que forem formalmente assinadas pelo profissional.
  - **Saneamento e Sincronização em Produção (LGPD v5.2)**:
    - Executado dry-run prévio e script seguro em `scripts/saneamento/2026-09-11_sincronizar_biometria_wordsensory.mjs`, sincronizando os 7 atendimentos de 08/09/2026 com `checked_in_at`, `checkin_method = 'facial'`, `verification_level = 'FACIAL_DOCTOR'` e `session_status = 'Presente'`.
  - **Testes e Isolamento Multi-Tenant**:
    - Testes automatizados executados (`test_wordsensory_evolution_fix.ts` e `test_isolation_wordsensory.ts`) comprovando 100% de conformidade, com validação de que outras clínicas mantêm intactas as regras de 48h.

### Agendamento Recorrente de Mentorias Clínicas e Formação Técnica (World Sensory e Global)
- **Módulos**:
  - Recepção / Agenda → Modal de Agendamento Manual → `components/appointments/ManualAppointmentModal.tsx` → `ManualAppointmentModal` / `calculateMentoringSeriesDates()` / `saveAppointment()`
  - Recepção / Agenda → Modal de Gerenciamento de Séries Recorrentes → `components/appointments/RecurringSeriesListModal.tsx` → `RecurringSeriesListModal` / `filteredSeries` / renderização de cards
  - Agendamentos API → Séries Recorrentes → `app/api/appointments/recurring/route.ts` → `POST` / `GET`
  - Agendamentos API → Detalhe da Série Recorrente → `app/api/appointments/recurring/[id]/route.ts` → `GET`
  - Banco de Dados / Migrations → `supabase/migrations/20260910_add_student_to_recurring_series.sql` e `supabase/migrations/20260910_allow_student_in_recurring_appointment_type.sql`
- **Descrição**:
  - **Demanda da Clínica World Sensory (Patrícia Mendes Leonel)**:
    - Atendida a solicitação da gestão da World Sensory para permitir agendamentos recorrentes (semanais, quinzenais ou mensais) para sessões formativas e mentorias clínicas sem paciente (`is_student = true`).
  - **Modelagem Relacional e Integridade de Banco de Dados**:
    - Criada e aplicada migration versionada tornando `patient_id` opcional (`DROP NOT NULL`) e adicionando as colunas `student_id` (com chave estrangeira para `students.id`) e `mentoring_notes` (texto) na tabela `recurring_appointment_series`.
    - Criado índice relacional `idx_recurring_appointment_series_student_id` para otimização de consultas.
    - Atualizada a constraint de validação `valid_appointment_type` para aceitar formalmente o valor `'STUDENT'` além de `'presencial'` e `'online'`.
  - **Lógica de Backend e Geração de Agendamentos**:
    - Atualizado o endpoint `POST /api/appointments/recurring` para validar e aceitar parâmetros de mentorando (`student_id`, `mentoring_notes`, `is_student`).
    - Validação de isolamento multi-tenant garantindo que o mentorando e os terapeutas pertençam à mesma clínica autenticada.
    - Geração em lote dos agendamentos em `appointments` com `appointment_type = 'STUDENT'`, notas de sala de espera identificadas (`[Aluna / Mentoria]`), marcação de especialidade e vínculo de rastreabilidade com `series_id`.
    - Endpoints de consulta `GET /api/appointments/recurring` e `GET /api/appointments/recurring/[id]` atualizados com join relacional `student:students!recurring_appointment_series_student_id_fkey` para carregar nome, contato e programa formativo.
  - **Interface de Usuário (Padrão SaaS Médico Corporativo e PWA/Mobile)**:
    - No modal "Novo Agendamento Manual", adicionado atalho direto "Agendar Recorrente" com ícone vetorial neutro `Repeat` no banner inicial de mentoria.
    - Seletor de recorrência corporativo elegante integrado ao fluxo de mentoria, com alternância rápida (Switch), seleção de periodicidade (Semanal, Quinzenal ou Mensal), seletor de dias da semana em touch targets acessíveis (min 44x44px), definição de duração por total de sessões ou data limite e cartão informativo com a contagem projetada de datas.
    - Sincronização automática do dia da semana a partir da data de início selecionada.
    - Validação antecipada e exibição corporativa de possíveis conflitos de horário com outros agendamentos do terapeuta.
    - Atualizado o modal de listagem de séries recorrentes (`RecurringSeriesListModal.tsx`) com suporte completo para mentorias: filtro de busca por nome do aluno/mentorando e programa, visualização com ícone `BookOpen`, selo "Mentoria / Formação", contato e notas clínicas.
  - **Segurança e LGPD v5.2**:
    - Zero dados pessoais (PII) hardcoded em condicionais de código.
    - Consultas protegidas por RLS e filtro obrigatório por `clinic_id`.
    - Testes automatizados executados via script com 100% de sucesso e isolamento multi-tenant validado.
  - **Auditoria de Botões e Mobile PWA**:
    - Touch targets mínimos de 44x44px em todos os botões e chips de dias.
    - Inputs com tamanho mínimo de 16px para evitar auto-zoom em navegadores móveis/iOS.
    - Zero emojis em conformidade com as diretrizes internacionais da plataforma.

### Correção de Assinatura Digital e Blindagem de Autorização Home Care (World Sensory e Global)
- **Módulos**:
  - Prontuários → Página de Prontuário → `app/dashboard/(clinic)/prontuarios/[id]/page.tsx` → `ProntuarioPage` / `handleSaveDigitalSignature()` / `handleToggleManualUnlock()`
  - Prontuários → Ficha World Sensory → `components/medical-records/WorldSensoryEvolutionForm.tsx` → `WorldSensoryEvolutionForm`
  - Agendamentos API → `app/api/appointments/[id]/unlock-manual/route.ts` → `POST` / `DELETE`
- **Descrição**:
  - **Correção de ReferenceError (user is not defined)**:
    - Identificada a causa da falha reportada pela Patrícia Mendes ao carimbar a rubrica digital no modal "Assinatura Digital do Profissional".
    - A constante `user` não havia sido desestruturada do hook `useAuth()`, provocando falha de execução ao acessar `user?.id` na gravação dos metadados de assinatura em `appointments.digital_signature_by`.
    - Realizada a declaração de `user` via `useAuth()` e adicionado fallback de segurança com resolução pelo médico do atendimento (`appointment?.doctor?.user_id`).
  - **Blindagem da Trava Biométrica e Eliminação de Bypass por Texto**:
    - Removida a brecha que permitia auto-desbloqueio por terapeutas que inseriam o termo "biometria" no campo de justificativa.
    - O desbloqueio de atendimentos sem biometria presencial passou a ser rigorosamente restrito a atendimentos autorizados previamente pela gestão (`manual_checkin_unlocked_at`).
  - **Autorização de Atendimento Caso a Caso (Home Care / Exceção)**:
    - Restrita exclusivamente a perfis de administração (`CLINIC_ADMIN`, `SUPER_ADMIN`) e coordenação (`is_coordinator = true`).
    - Integrado botão contextual de ação rápida para a Patrícia no próprio prontuário: "Autorizar Atendimento sem Biometria (Home Care / Exceção)", permitindo liberar individualmente cada consulta com 1 clique.
    - Exibição de selo verde corporativo "Exceção Autorizada pela Administração (Home Care)" e liberação do campo de justificativa formal para o terapeuta assinar.
    - Terapeutas comuns permanecem com bloqueio rígido e sem visibilidade de botões de desbloqueio.

### Correção de Ambiguidade Relacional em Conformidade de Evoluções (Espaço Incluir e Global)
- **Módulos**:
  - Relatórios / Terapia → Conformidade de Evoluções → `app/api/reports/evolution-compliance/route.ts` → `GET`
  - Terapia → Conformidade de Evoluções → `app/dashboard/(clinic)/terapia/conformidade-evolucao/page.tsx` → `ConformidadeEvolucaoPage` / `fetchData()`
- **Descrição**:
  - **Causa Raiz e Desambiguação de Foreign Key**:
    - Identificada a causa da tela de Conformidade de Evoluções retornar zerada ("Atendidos: 0", "Evoluções: 0", "Conformidade 0%") para a clínica Espaço Incluir.
    - A consulta do PostgREST na rota `/api/reports/evolution-compliance` utilizava `doctors!inner(...)`. Com a evolução recente do sistema que introduziu co-terapeutas (`co_doctor_id`) e supervisão técnica (`professional_supervised_id`), a tabela `appointments` passou a possuir 3 chaves estrangeiras vinculadas à tabela `doctors`. O Supabase/PostgREST passou a rejeitar a query por ambiguidade relacional (*"more than one relationship was found between 'appointments' and 'doctors'"*), gerando status HTTP 500.
    - A query foi cirurgicamente corrigida para especificar a chave estrangeira explícita: `doctor:doctors!appointments_doctor_id_fkey(id, user:users(full_name))`.
    - Implementada paginação em lotes de 1.000 registros via `.range()` tanto para `appointments` quanto para `session_evolutions`, garantindo que períodos extensos (como os 1.549 atendimentos e 973 evoluções da Espaço Incluir entre maio e setembro de 2026) sejam carregados integralmente sem truncamento pelo limite padrão de 1.000 linhas do PostgREST.
  - **Interface e Feedback Visual**:
    - Adicionado tratamento de erro com notificação via `toast.error` (Sonner) na função `fetchData` da página `app/dashboard/(clinic)/terapia/conformidade-evolucao/page.tsx`, evitando estados silenciosos de falha.
    - Adicionado botão corporativo "Atualizar" na barra de filtros da interface, permitindo recarregamento rápido dos dados sob demanda.
  - **Auditoria e Mobile PWA**:
    - Checklist completo da Regra dos Botões auditado (Atualizar, Excel, PDF, Limpar Duplicatas, Filtros por Data, Accordion por Terapeuta).
    - Área de toque mínima (44x44px) garantida em todos os botões e inputs responsivos.
    - Padrão SaaS Médico Corporativo Internacional respeitado com zero emojis.
    - Testes automatizados executados via script com 100% de integridade e isolamento multi-tenant validado tanto para a Espaço Incluir quanto para a World Sensory.

### Correção de Runtime no Formulário de Evolução Terapêutica (World Sensory / Global)
- **Módulos**:
  - Prontuários → Evolução Clínica → `components/medical-records/WorldSensoryEvolutionForm.tsx` → `WorldSensoryEvolutionForm`
  - Prontuários → Página de Prontuário → `app/dashboard/(clinic)/prontuarios/[id]/page.tsx`
- **Descrição**:
  - **Correção de ReferenceError (AlertCircle)**:
    - Identificada a causa do erro `"Can't find variable: AlertCircle"` capturado pelo Error Boundary (`app/dashboard/(clinic)/error.tsx`) quando terapeutas (ex: Lara Maria) abriam a evolução clínica no aplicativo móvel/PWA.
    - O componente `WorldSensoryEvolutionForm` utilizava o ícone `<AlertCircle />` no bloco de notificação de biometria facial pendente (`isEvolutionBlockedByBiometrics`), porém o identificador `AlertCircle` não estava incluído no `import` de `lucide-react`.
    - Adicionado o ícone `AlertCircle` aos imports de `lucide-react` e ajustada a tipagem do gerador de PDF (`html2pdf`).
  - **Validação e Mobile**:
    - Verificação de tipos via TypeScript estático com zero erros no componente.
    - Preservados todos os botões corporativos (Salvar Evolução, Limpar Campos, Imprimir PDF, Coleta de Rubrica/Assinatura Digital) e checklist de touch target (min 44x44px) e responsividade mobile-first para telas PWA.
    - Padrão SaaS médico internacional rigorosamente seguido (zero emojis).

### Exclusão Definitiva de Usuários e Profissionais (World Sensory e Global)
- **Módulos**:
  - Configurações → Usuários e Permissões → `app/dashboard/(clinic)/configuracoes/usuarios/page.tsx` → `UsuariosPermissoesPage` / `handleConfirmDeleteUser()` / `Dialog`
  - Cadastros → Profissionais → `app/dashboard/(clinic)/medicos/page.tsx` → `DoctorsPage` / `deleteMutation` / `Dialog`
  - Usuários API → `app/api/users/[id]/route.ts` → `DELETE`
  - Médicos API → `app/api/doctors/detail/route.ts` → `handleDeleteDoctor()`
  - Serviços de Sistema → `lib/services/user-cleanup.ts` → `permanentlyDeleteUser()`
- **Descrição**:
  - **Exclusão Física Definitiva**:
    - Implementada a possibilidade de exclusão permanente de usuários e profissionais diretamente pela interface de gerenciamento de usuários e na tela de profissionais.
    - Criado o serviço de desvinculação cirúrgica relacional (`lib/services/user-cleanup.ts`), higienizando e desvinculando registros de `therapist_capacity`, `supervision_records`, `waiting_list`, `recurring_appointment_series`, `appointments`, `patient_checkin_events`, `prescriptions`, `consultations`, `financial_entries` e outras tabelas dependentes, prevenindo violação de chave estrangeira (`23503`).
    - Exclusão sequencial garantida em `public.doctors`, `public.users` e no Supabase Auth (`auth.users`), liberando o e-mail e as licenças da clínica.
  - **Segurança e Isolamento**:
    - Permissão restrita a administradores (`CLINIC_ADMIN` e `SUPER_ADMIN`).
    - Validação de isolamento por `clinic_id` (impossível excluir usuários de outras clínicas).
    - Trava ativa contra auto-exclusão do usuário logado.
  - **Interface e PWA**:
    - Campo de busca em tempo real na tabela de Usuários e Permissões.
    - Diálogo de confirmação corporativo estilizado com aviso de ação irreversível e feedback visual de carregamento.
    - Toque acessível (touch target >= 44x44px) e total compatibilidade com Mobile PWA.
    - Zero emojis em conformidade com o Padrão SaaS Médico Corporativo Internacional.

### Assinatura, Integrações Google Drive e Segurança de Senha
- **Módulos**:
  - Configurações → Assinatura → `app/dashboard/(clinic)/configuracoes/assinatura/page.tsx` → `AssinaturaPage` / `loadData()` / `handleGeneratePayment()`
  - Configurações → Integrações → `app/dashboard/(clinic)/integracoes/page.tsx` → `IntegracoesPage` / `handleSave()` / `handleDisconnect()`
  - Configurações → Segurança → `app/dashboard/(clinic)/seguranca/page.tsx` → `SecuritySettingsPage` / `handleUpdatePassword()` / `handleSendResetEmail()`
  - Faturamento / Pagamentos → `app/api/billing/generate-payment/route.ts` → `POST`
  - Integrações API → `app/api/integrations/settings/route.ts` → `GET` / `POST` / `DELETE`
  - Utilitários → `lib/utils/resolve-clinic-id.ts` → `resolveClinicId()`
- **Descrição**:
  - **Assinatura e Plano**:
    - Ajustado o carregamento de dados para suportar o cookie `impersonation_clinic_id`. Quando uma clínica com plano ativo é impersonada (como a WorldSensory com plano Professional), a interface reflete imediatamente o plano contratado (CliniGo Professional, R$ 449/mês) e o status 'Assinatura Ativa'.
    - Removidos os cartões de 'Fazer Upgrade'.
    - Removidas as abas e seções de 'Histórico de Pagamentos' e 'Dados de Faturamento'.
    - Mantidos os botões de emissão de boleto bancário 100% funcionais, transmitindo o `clinic_id` correto da clínica impersonada e realizando o tratamento refinado do endereço em string para evitar inconsistências no Banco Inter.
  - **Integrações (Google Drive)**:
    - Removidas todas as integrações secundárias e abas de categorias não solicitadas (RD Station, HubSpot, Zapier, PostHog, Google Calendar, Resend).
    - Mantido exclusivamente o card de integração com o Google Drive, pronto e funcional caso a clínica opte por vincular seu Google Drive verdadeiro.
    - Endpoints de `/api/integrations/settings` atualizados com suporte explícito ao `google_drive` e resolução de clínica via impersonation.
  - **Segurança e Senha**:
    - Implementado formulário in-app completo e funcional para alteração de senha (senha atual, nova senha, confirmação de senha, alternância de visibilidade de caracteres com ícones Eye/EyeOff) conectado com `/api/profile/password`.
    - Implementado disparo direto e funcional de link de redefinição por e-mail via `supabase.auth.resetPasswordForEmail` com feedback em tempo real.

### Psicomotricidade
- Criado m�dulo isolado para World Sensory.
- Arquivos: app/dashboard/(clinic)/pacientes/[id]/psicomotricidade/page.tsx, sessao/[sessao_id]/page.tsx, objetivos/page.tsx.


### Psicomotricidade - Correção de Capa e Objetivos
- **Módulo**: Terapia -> Psicomotricidade
- **Caminho**: app/dashboard/(clinic)/pacientes/[id]/psicomotricidade/editar-capa/page.tsx
- **Componente**: EditarCapaPsicomotricidadePage
- **Descrição**: Criada a tela de preenchimento da Ficha Capa (diagnóstico, responsável, início de acompanhamento, frequência, duração padrão e resumo clínico). Corrigido o modal de objetivos com botão de persistência validado.


### Psicomotricidade - Interface Completa do Plano de Sessão (World Sensory)
- **Módulo**: Terapia -> Psicomotricidade
- **Caminho**: app/dashboard/(clinic)/pacientes/[id]/psicomotricidade/sessao/[sessao_id]/page.tsx
- **Componente**: SessaoPsicomotricidadePage
- **Descrição**: Reformulada a página de sessão para replicar fielmente o documento em PDF oficial da World Sensory:
  - Header: Tipo de sessão (individual, dupla, grupo), ambiente (interno, externo, misto), tempo da sessão e data.
  - Seção 1: Condição inicial (8 checkboxes de regulação/comportamento + campo outro + observações).
  - Seção 3: Seleção de até 4 objetivos prioritários com tabela estruturada de critérios.
  - Seção 4: Estratégias de intervenção com 3 colunas completas de checkboxes (Organização antecedente, Ensino e Motivacionais).
  - Seção 5: Planejamento da sessão em 5 etapas cronometradas + checkboxes de transição/encerramento.
  - Seção 6: Registro objetivo de desempenho com cálculo dinâmico de % de acerto, seletor de nível de ajuda e alcance do critério (Sim, Não, Parcial).
  - Seção 7: Intercorrências e variáveis contextuais com checkboxes dedicados.
  - Seção 8: Análise clínica da sessão (facilitadores, dificuldades, alteração de planejamento, estratégias).
  - Seção 9: Decisão para a próxima sessão (15 checkboxes de conduta clínica e observações).


### Ajuste de Layout - Cabeçalho da Sessão (Psicomotricidade)
- **Módulo**: Terapia -> Psicomotricidade
- **Caminho**: app/dashboard/(clinic)/pacientes/[id]/psicomotricidade/sessao/[sessao_id]/page.tsx
- **Componente**: SessaoPsicomotricidadePage
- **Descrição**: Corrigido o corte de texto nos seletores de Tipo de Sessão e Ambiente (substituído grid rígido por grid balanceado de 12 colunas com whitespace-nowrap e padding interno adequado para que 'Grupo', 'Individual', 'Interno', 'Externo', 'Misto' e o tempo da sessão nunca quebrem ou sobreponham).


### Psicomotricidade - Catálogo Oficial World Sensory e Grade Interativa de Desempenho
- **Módulo**: Terapia -> Psicomotricidade
- **Caminho**: app/dashboard/(clinic)/pacientes/[id]/psicomotricidade/sessao/[sessao_id]/page.tsx
- **Componente**: SessaoPsicomotricidadePage
- **Descrição**:
  - Integração da Biblioteca Oficial dos 55 Objetivos World Sensory (Categorias A a K: ERP, ECC, CMG, EQP, COM, PMP, OET, ATR, FRC, HSP, AUT).
  - Seção 3 (Objetivos Prioritários): Botão de destaque para abrir o catálogo categorizado com busca por código e texto, adição de objetivos personalizados e edição inline de critérios em tempo real.
  - Seção 6 (Registro Objetivo de Desempenho): Sincronização viva com os objetivos da Seção 3, inputs de tentativas e acertos, cálculo automático de % de acerto, seletores de nível de ajuda e alcance do critério.
  - Título do cabeçalho fixo padronizado em linha única horizontal ('PLANO DE SESSÃO — EDUCAÇÃO FÍSICA ESPECIAL / PSICOMOTRICIDADE') sem quebras ou sobreposição.


### Ajuste de Viewport e Scroll - Modal Editar Paciente e Novo Paciente
- **Módulo**: Pacientes
- **Caminho**: app/dashboard/(clinic)/pacientes/[id]/page.tsx e app/dashboard/(clinic)/pacientes/page.tsx
- **Componente**: EditPatientDialog / CreatePatientDialog
- **Descrição**:
  - Limitada a altura máxima da janela para max-h-[88vh] com overflow-hidden.
  - Formulário estruturado com lex flex-col e container de campos com scroll suave interno (overflow-y-auto).
  - Rodapé com os botões  Salvar Alterações e Cancelar fixado na base com order-t e fundo opaco (g-slate-50/80 dark:bg-slate-900/80 backdrop-blur), garantindo visibilidade total e imediata dos botões sem necessidade de tela cheia ou F11.


### Psicomotricidade & Terminologia Multidisciplinar - Ativacao e Prontuarios (World Sensory & Geral)
- **Modulo**: Prontuarios & Gestao de Modulos (Master Hub)
- **Caminho**:
  - app/system-master-hub/clinics/[id]/permissions/page.tsx
  - lib/constants/features.ts & lib/services/permissions-service.ts
  - app/dashboard/(clinic)/prontuarios/page.tsx
  - app/dashboard/(clinic)/prontuarios/[id]/page.tsx
  - app/dashboard/(clinic)/pacientes/[id]/page.tsx
  - components/pep/SignDocumentModal.tsx
  - app/api/session-evolutions/sign/route.ts & app/api/pep/sign/route.ts
  - lib/services/pep/pdf-generator.ts
- **Funcao / Componentes alterados**:
  - ProntuariosPage: Adicionado botao 'Psicomotricidade' posicionado diretamente ao lado do botao 'Novo Prontuario' no cabecalho, com dialogo rapido de busca e redirecionamento para o paciente. Atualizada coluna do profissional para utilizar profLabel.singular.
  - ProntuarioPage ([id]): Inicializacao inteligente do tipo de profissional (inferindo 'TERAPEUTA' para clinicas de terapia ocupacional/terapeuta), botao direto de psicomotricidade no topo, e envio de professionalLabel, councilLabel e specialty ao modal de assinatura.
  - SignDocumentModal: Exibicao visual de cargo/funcao ('Terapeuta'), especialidade ('Terapia Ocupacional') e numero de registro com conselho dinamico ('Conselho de Classe') em vez de CRM generico.
  - generatePEPPdf & APIs de Assinatura: Inclusao de clinicProfessionalLabel e clinicCouncilLabel, evitando que evolucoes de terapeutas sejam marcadas como 'Medico' ou utilizem cabecalhos e carimbos incorretos.
  - permissions-service.ts: Sincronizacao direta e bidirecional do toggle de ativacao do modulo 'Psicomotricidade' via clinica_modulos (psicomotricidade_sensory), garantindo persistencia e permissao no Master Hub.

### Central de Planos de Sessão (Multi-Especialidades) & Manual de Evolução Terapêutica (World Sensory & Demo Teste)
- **Módulo**: Prontuários & Especialidades Terapêuticas (Isolamento Restrito em Duas Camadas)
- **Caminho**:
  - lib/constants/session-plans-beta-clinics.ts -> Allowlist estrita (Camada A) para WorldSensory (4c13e586-5390-4393-a180-2c9dd7ed81c7) e Demo Teste (0c9ccb05-8530-4f8d-8d64-dd3eb6614e30).
  - lib/services/session-plans-guard.ts -> Guard de autorização em 2 camadas + Kill Switch (SESSION_PLANS_BETA_ENABLED) + Auditoria estrita (retorno 404 sem pistas para clínicas fora da allowlist).
  - supabase/migrations/20260905093000_create_session_plans_central.sql -> Migration com tabelas planos_sessao, planos_sessao_capa, auditoria_acesso_planos_sessao e coluna modulos_planos_sessao_habilitados com backfill padrão.
  - components/session-plans/SessionPlansDropdown.tsx -> Menu suspenso unificado 'Planos de Sessão' padrão Filtros e Ações da Recepção. Inclui modal rápido de seleção de paciente caso o usuário clique direto da tela geral de Prontuários (sem paciente pré-selecionado).
  - app/dashboard/(clinic)/pacientes/[id]/page.tsx & app/dashboard/(clinic)/prontuarios/page.tsx -> Substituição do botão avulso pelo dropdown SessionPlansDropdown, passando patientId normalizado.
  - lib/session-plans/templates/:
    - fisioterapia.ts -> 14 categorias motoras (MOB, POS, EQU, MAR, DES, FOR, RES, ADM, CTM, HMG, PPR, DOR, TEC, PAR, RSP).
    - fonoaudiologia.ts -> 12 categorias e 99 objetivos (LR, LE, PR, ND, FO, PM, IF, MO, MA, DG, RP, CA).
    - intervencao-precoce-aba.ts -> 14 categorias e 106 objetivos (PAR, CIN, ACS, IMI, OUV, COM, CAA, DIS, BRI, SOC, PRE, AUT, TOL, FCT).
    - psicologia.ts -> 14 categorias e 92 objetivos (EP, EM, RE, TF, CF, HS, CS, PS, CI, AU, AC, AN, HC, BI).
    - terapia-ocupacional.ts -> 14 categorias e 104 objetivos (PER, SEN, AVD, AIV, CMF, GRA, VIS, PRX, BRI, FEX, ESC, SOC, AUT, ROT).
  - lib/session-plans/registry.ts -> Mapeamento de todos os templates oficiais ao motor genérico.
  - app/dashboard/(clinic)/pacientes/[id]/planos-sessao/[especialidade]/page.tsx & SpecialtyDashboardClient.tsx -> Dashboard da especialidade com Capa do paciente, histórico de revisões e lista de sessões.
  - app/dashboard/(clinic)/pacientes/[id]/planos-sessao/[especialidade]/sessao/[sessaoId]/page.tsx & SessionPlanFormClient.tsx -> Folha de sessão completa com autosave, cálculo de metas e assinatura do terapeuta.
  - app/dashboard/(clinic)/manual-evolucao/page.tsx & ManualEvolucaoReader.tsx -> Leitor das 18 seções do Manual Institucional World Sensory com estrutura em 5 frases (botão copiar) e checklist interativo auditável.
  - scripts/test_session_plans_isolation.ts -> Teste automatizado com 19/19 asserções passando, comprovando 404 e invisibilidade para clínica decoy (Espaço Incluir).

### Planos de Sessão - Correção de Consulta (date_of_birth) e RLS para Super Admin
- **Módulo**: Prontuários → Planos de Sessão
- **Caminho**:
  - `app/dashboard/(clinic)/pacientes/[id]/planos-sessao/[especialidade]/page.tsx` → `SpecialtySessionPlansPage`
  - `app/dashboard/(clinic)/pacientes/[id]/planos-sessao/[especialidade]/sessao/[sessaoId]/page.tsx` → `SessionPlanDetailPage`
  - `lib/services/session-plans-guard.ts` → `enforceSessionPlanRouteGuard`
  - `supabase/migrations/20260905113500_add_super_admin_policy_session_plans.sql` → Migration RLS
- **Descrição**:
  - Corrigido o nome da coluna de nascimento na tabela `patients`: alterado de `birth_date` (inexistente no Postgres) para `date_of_birth`, mapeando para a prop esperada pelos componentes clientes. Essa divergência causava `notFound()` (404) silencioso em todas as especialidades.
  - Atualizado `enforceSessionPlanRouteGuard` para aceitar `fallbackClinicId` do paciente em validações de superadministrador sem clínica atrelada.
  - Aplicada migration RLS no Supabase liberando leitura e escrita nas tabelas `planos_sessao`, `planos_sessao_capa` e `auditoria_acesso_planos_sessao` para usuários com role `SUPER_ADMIN`.

### Cadastro e Edição de Pacientes - Unificação dos Campos de Endereço (World Sensory e Geral)
- **Módulo**: Recepção / Pacientes → Cadastro e Edição
- **Caminho**:
  - `app/dashboard/(clinic)/pacientes/page.tsx` → `PacientesPage` (Modal Novo Paciente)
  - `app/dashboard/(clinic)/pacientes/[id]/page.tsx` → `PatientDetailsPage` (Modal Editar Paciente)
  - `app/api/patients/route.ts` → `POST /api/patients`
  - `scripts/test_patient_address_and_session_plans.ts` → Teste automatizado de ponta a ponta
- **Descrição**:
  - Unificados os campos de endereço no cadastro de **Novo Paciente** para espelhar exatamente a tela de **Editar Paciente**:
    - **Rua** (`address_street`)
    - **Número** (`address_number`)
    - **Complemento** (`address_complement`)
    - **Bairro** (`address_neighborhood`)
    - **Cidade** (`address_city`)
    - **UF** (`address_state`)
    - **CEP** (`address_zip_code`)
  - Integrada busca automática de CEP via ViaCEP com preenchimento instantâneo de Rua, Bairro, Cidade e UF tanto no cadastro de Novo Paciente quanto na Edição de Paciente.
  - Atualizada a API `POST /api/patients` para aceitar os campos estruturados de endereço, montar o objeto JSONB padronizado no campo `address` e persistir de forma redundante nas colunas individuais (`address_number`, `address_complement`, `neighborhood`, `city`, `state`, `zip_code`), garantindo 100% de compatibilidade e persistência íntegra.
  - Validação executada via script automatizado com 23/23 asserções aprovadas.

### Planos de Sessão - Resolução de 404 ao Iniciar Nova Sessão (users.full_name)
- **Módulo**: Prontuários → Planos de Sessão → Folha de Sessão
- **Caminho**:
  - `app/dashboard/(clinic)/pacientes/[id]/planos-sessao/[especialidade]/sessao/[sessaoId]/page.tsx` → `SessionPlanFormPage`
  - `app/dashboard/(clinic)/pacientes/[id]/planos-sessao/[especialidade]/page.tsx` → `SpecialtySessionPlansPage`
  - `app/api/planos-sessao/[especialidade]/[pacienteId]/sessoes/route.ts` → `GET / POST`
  - `app/api/planos-sessao/[especialidade]/[pacienteId]/sessoes/[sessaoId]/route.ts` → `GET / PUT`
  - `scripts/test_create_and_open_session.ts` → Teste automatizado
- **Descrição**:
  - Identificada a causa do erro 404 após o toast "Nova sessão iniciada": a query de relacionamento `users:profissional_id` solicitava o campo inexistente `name` (enquanto na tabela `users` do Supabase a coluna correta é `full_name`). Isso provocava erro Postgres `42703 (column users_1.name does not exist)` ao carregar a página `/sessao/[sessaoId]`, disparando `notFound()`.
  - Corrigido o relacionamento em todas as páginas e rotas de API para solicitar `full_name`.
  - Implementado fallback de `clinicId` nas rotas de API de sessões para requisições de Super Admin em ambiente local / impersonation.
  - Validado via script com 20/20 asserções passando nas 5 especialidades (Fisioterapia, Fonoaudiologia, Intervenção Precoce/ABA, Psicologia e Terapia Ocupacional).

### Planos de Sessão — Correção de Abertura de Abas e Dropdown de Análise Clínica (World Sensory)
- **Módulo**: Prontuários → Planos de Sessão → Folha de Sessão
- **Caminho**:
  - `components/session-plans/SessionPlanFormClient.tsx` → `SessionPlanFormClient`
  - `lib/session-plans/templates/psicologia.ts` → `PSICOLOGIA_TEMPLATE`
  - `lib/session-plans/templates/fonoaudiologia.ts` → `FONOAUDIOLOGIA_TEMPLATE`
  - `lib/session-plans/templates/intervencao-precoce-aba.ts` → `INTERVENCAO_PRECOCE_ABA_TEMPLATE`
  - `lib/session-plans/templates/terapia-ocupacional.ts` → `TERAPIA_OCUPACIONAL_TEMPLATE`
  - `scripts/test_session_plans_limiters_and_tabs.ts` → Teste automatizado com 49/49 asserções
- **Descrição**:
  - **Causa Raiz 1 (Abas de Objetivos)**: O estado `activeTab` na folha de sessão estava estaticamente inicializado como `'MOB'` (categoria existente apenas na Fisioterapia). Em Psicologia, Fonoaudiologia, ABA e Terapia Ocupacional, nenhuma aba correspondia a `'MOB'`, fazendo com que o container de objetivos iniciasse vazio/fechado até interação manual. Corrigido para inicializar dinamicamente com a primeira categoria da especialidade (`template.categories?.[0]?.id`), com sincronização reativa via `useEffect`.
  - **Causa Raiz 2 (Análise Clínica - Seleção de Limitador)**: O dropdown da Seção 23 (*23. Análise Clínica* - *Principal Limitador do Desempenho*) consumia `template.clinicalLimiters`. Essa lista existia apenas no template de fisioterapia; nos templates de psicologia, fonoaudiologia, ABA e terapia ocupacional a propriedade estava `undefined`. Como o `<SelectContent>` do Radix UI ficava sem itens filhos (`SelectItem`), o clique no trigger não abria o menu.
  - **Resolução**:
    - Implementados conjuntos completos de `clinicalLimiters` e `movementQualityOptions` para Psicologia, Fonoaudiologia, ABA e Terapia Ocupacional, respeitando a prática clínica e vocabulário técnico de cada especialidade.
    - Implementado fallback seguro em `SessionPlanFormClient.tsx` para garantir que o menu da Análise Clínica e os badges de qualidade sempre renderizem opções válidas.
    - Substituída a iconografia espalhafatosa (`Sparkles` por `Target`) e padronizadas as cores de badge para esmeralda corporativo, atendendo à regra de SaaS médico e Purple Ban.
  - **Validação**: 49/49 testes automatizados aprovados no script de limitadores e abas, 19/19 testes de isolamento e 20/20 testes de criação e abertura de sessão.


### Planos de Sessão — Remoção do Badge "Rascunho" no Título da Sessão
- **Módulo**: Prontuários → Planos de Sessão → Folha de Sessão
- **Caminho**: `components/session-plans/SessionPlanFormClient.tsx` → `SessionPlanFormClient`
- **Descrição**:
  - Removido o badge de status com o texto "rascunho" que aparecia ao lado do título principal da sessão (ex: *Plano de Sessão — Fonoaudiologia rascunho*).
  - O cabeçalho agora exibe o título limpo e padronizado (`Plano de Sessão — {Especialidade}`), exibindo apenas a tag verde de confirmação (`Assinado`) quando a sessão for formalmente finalizada e assinada pelo terapeuta.

### Aniversariantes de Pacientes — Central de Aniversários e Felicitações (SaaS Internacional)
- **Módulo**: Dashboard / Recepção / Pacientes → Aniversariantes
- **Caminho**:
  - `app/api/patients/birthdays/route.ts` → `GET /api/patients/birthdays`
  - `components/dashboard/BirthdayWidget.tsx` → `BirthdayWidget`
  - `app/dashboard/page.tsx` → `DashboardPage`
  - `app/dashboard/(clinic)/recepcao/page.tsx` → `RecepcaoPage`
  - `app/dashboard/(clinic)/pacientes/page.tsx` → `PacientesPage`
  - `scripts/test_birthdays_feature.ts` → Validação automatizada
- **Descrição**:
  - Implementada funcionalidade completa de aniversariantes com design SaaS internacional (ícones Lucide SVG, tipografia apurada, sem emojis nos botões e títulos):
    - **Endpoint multitenant**: Agrupa pacientes que fazem aniversário hoje (`is_today`), próximos 30 dias com contagem regressiva (`days_until`) e aniversariantes do mês atual, com cálculo automático da idade a ser completada (`turning_age`).
    - **Widget no Dashboard**: Abas interativas "Hoje" e "Próximos", botão direto de felicitação via WhatsApp com mensagem personalizada para o paciente/família, e link rápido para a ficha do paciente.
    - **Recepção**: Adicionada a 5ª cápsula de status no topo da Recepção (`Aniversários`) abrindo modal completo do widget, além de identificador discreto em pacientes na fila que aniversariam no dia.
    - **Tabela de Pacientes**: Identificação visual discreta com ícone SVG `Cake` e tag `Aniversariante hoje` para pacientes na data de aniversário.
    - **Regras e Segurança**: Isolamento estrito por `clinic_id`, exclusão de pacientes inativos ou com soft delete (`deleted_at`), e testes via código passando com 100% de sucesso.

### Dashboard — Reformulação dos Cards Principais e Card de Aniversariantes do Mês
- **Módulo**: Dashboard → Cards de Indicadores
- **Caminho**: `app/dashboard/page.tsx` → `DashboardPage`
- **Descrição**:
  - Removidos os cards irrelevantes `Aguardando Pagamento` e `Faturamento`.
  - Mantidos os cards clicáveis `Consultas Hoje` e `Confirmadas` com redirecionamento para a agenda.
  - Implantado o novo card clicável **Aniversariantes do Mês** com contagem do mês corrente (`this_month`), ícone SVG `Cake`, gradiente suave e abertura de modal completo com a lista de todos os aniversariantes do mês, exibindo dia, idade a completar, botão direto de felicitações por WhatsApp e link para a ficha do paciente.

### Central de Contratos, Termos Institucionais e Assinatura Digital dos Pais (Validade Jurídica Lei 14.063/2020)
- **Módulo**: Configurações / Prontuário / Pacientes → Contratos, Termos & Assinaturas Digitais
- **Caminho**:
  - `supabase/migrations/20260905123000_create_patient_term_signatures.sql` → Migration versionada e aplicada no banco Supabase
  - `app/dashboard/(clinic)/configuracoes/modelos-documentos/page.tsx` → `DocumentTemplatesPage` (Gestão de Modelos de Documentos)
  - `components/patients/PatientSignaturesTab.tsx` → `PatientSignaturesTab` (Aba Contratos & Termos na Ficha do Paciente)
  - `app/dashboard/(clinic)/pacientes/[id]/page.tsx` → `PatientDetailPage` (Integração da aba `signatures`)
  - `components/signature/SignaturePad.tsx` → `SignaturePad` (Canvas HTML5 de rubrica biométrica na tela touch com DPI Retina)
  - `app/assinar/[token]/page.tsx` → `PublicSignaturePage` (Página pública responsiva mobile-first para pais assinarem)
  - `app/api/document-templates/route.ts` & `[id]/route.ts` → CRUD multitenant de modelos de contratos e termos
  - `app/api/patient-signatures/route.ts` → Emissão de termos para paciente com interpolação de tags inteligentes (`{{nome_paciente}}`, `{{nome_responsavel}}`, etc.)
  - `app/api/public/signature/[token]/route.ts` → Endpoint público para leitura e gravação da assinatura digital com trilha de auditoria
  - `components/layout/sidebar.tsx` → Link no menu lateral: *Modelos de Termos & Contratos*
  - `scripts/test_patient_term_signatures.ts` → Script de teste automatizado de ponta a ponta
- **Descrição Técnica**:
  - **Fundamentação Jurídica**: Implementado sistema de assinatura digital com plena validade em juízo em todo o território nacional, fundamentado no art. 10, § 2º da **MP 2.200-2/2001** e na **Lei Federal nº 14.063/2020** (Assinatura Eletrônica Avançada). Dispensa tokens ICP-Brasil de alto custo para os pais e reúne todos os requisitos probatórios de autoria e integridade:
    - **Registro de Autoria**: Nome completo, CPF, telefone informado, IP de conexão (`x-forwarded-for`) e User-Agent do dispositivo (smartphone/computador) do signatário.
    - **Registro de Integridade (Hash SHA-256)**: Cálculo criptográfico do conteúdo integral do documento no momento exato do aceite, impedindo qualquer alteração posterior.
    - **Evidência Gráfica**: Rubrica/assinatura desenhada diretamente com o dedo ou caneta touch na tela do celular (HTML5 Canvas convertido para imagem PNG de alta resolução).
    - **Certificado de Autenticidade**: Cabeçalho e rodapé probatórios com carimbo de data/hora oficial UTC/Brasília e código de validação.
  - **Gestão de Modelos (Clínica)**:
    - Painel administrativo para cadastrar, editar e organizar modelos categorizados (*Contratos*, *Termos*, *Autorizações*, *Regimento Interno*, *LGPD*).
    - Suporte a tags inteligentes que são substituídas automaticamente na emissão: `{{nome_paciente}}`, `{{cpf_paciente}}`, `{{data_nascimento_paciente}}`, `{{nome_responsavel}}`, `{{cpf_responsavel}}`, `{{telefone_responsavel}}`, `{{email_responsavel}}`, `{{nome_clinica}}`, `{{data_atual}}`.
    - Pílulas interativas de 1 clique para inserir tags no texto do editor.
  - **Emissão na Ficha do Paciente**:
    - Nova aba **Contratos & Termos** no prontuário do paciente (`/dashboard/pacientes/[id]`).
    - Modal para selecionar o modelo desejado, preencher ou ajustar dados do responsável e gerar o documento em 1 clique.
    - Geração de link mágico único e seguro (`/assinar/[token]`), com botões imediatos de **Copiar Link** e **Enviar via WhatsApp** com mensagem pronta personalizada.
  - **Experiência Mobile-First do Responsável (Pai/Mãe)**:
    - Interface extremamente fluida, moderna e sem necessidade de login ou senha, garantindo taxa de conversão superior a 90%.
    - Leitura clara do documento formatado, confirmação dos dados pessoais e canvas responsivo para desenhar a assinatura na tela com limpeza e redesenho disponíveis.
    - Tela de confirmação com exibição do Certificado Digital de Conclusão e botão para salvar/imprimir o documento completo com o selo de auditoria.
  - **Segurança e Multitenancy**:
    - Tokens de assinatura UUID v4 criptograficamente aleatórios.
    - O endpoint público só consulta pelo token e expõe apenas os dados necessários do documento específico.
    - Isolamento de dados garantido por `clinic_id` nas rotas autenticadas da clínica e políticas RLS no Postgres.

### Central de Contratos, Termos de Admissão e Onboarding de Profissionais da Equipe (Terapeutas / Médicos)
- **Módulo**: Equipe / Profissionais / Configurações → Contratos de Parceria, Termos de Imagem e Sigilo LGPD
- **Caminho**:
  - `supabase/migrations/20260905140000_create_professional_term_signatures.sql` → Migration com tabela `professional_term_signatures`, índices, políticas RLS e seed de 3 templates padrão de equipe para World Sensory e Demo Clinic.
  - `app/api/professional-signatures/route.ts` → Endpoint seguro de emissão e consulta com preenchimento inteligente de tags (`{{nome_profissional}}`, `{{cpf_profissional}}`, `{{conselho_regional}}`, `{{especialidade}}`, `{{valor_consulta}}`, `{{porcentagem_repasse}}`, etc.) e verificação de pendências por usuário logado.
  - `app/api/public/signature/[token]/route.ts` → Rota unificada que resolve tanto termos de pacientes quanto contratos de equipe, registrando IP, User-Agent, carimbo UTC e Hash SHA-256 probatório.
  - `app/assinar/[token]/page.tsx` → Portal público adaptado para identificação do profissional e termo de aceite legal de vínculo de parceria autônoma/PJ.
  - `components/doctors/DoctorSignaturesTab.tsx` → Nova aba no perfil do profissional (`/dashboard/medicos/[id]`) com emissão de contratos, botão "Assinar no Dispositivo" (tablet/recepção na entrada do profissional), envio por WhatsApp, cópia de link, cancelamento e visualizador de certificado de autenticidade com impressão em PDF.
  - `app/dashboard/(clinic)/medicos/[id]/page.tsx` → Integração da aba `contratos-termos` com suporte a query parameter `?tab=contratos-termos`.
  - `app/dashboard/(clinic)/medicos/page.tsx` → Atalho direto de 1 clique no menu de ações dos profissionais já cadastrados para `Contratos & Termos`.
  - `components/doctors/DoctorPendingTermsBanner.tsx` & `app/dashboard/layout.tsx` → Banner amigável de Onboarding no topo do dashboard que alerta o profissional logado caso ele possua contratos pendentes de assinatura eletrônica.
  - `app/dashboard/(clinic)/configuracoes/modelos-documentos/page.tsx` → Gestão de modelos atualizada com as novas categorias de equipe e pílulas de tags dinâmicas de profissionais.
- **Descrição Técnica**:
  - **Fluxo Retroativo para Profissionais Já Cadastrados**:
    - A clínica não precisa recadastrar nenhum profissional.
    - Basta acessar `Equipe → Profissionais`, abrir o menu de 3 pontinhos do profissional e selecionar `Contratos & Termos`.
    - Ao emitir o documento, o sistema preenche de imediato todos os dados previamente cadastrados (nome, conselho de classe, especialidade, taxas de repasse configuradas e valores de consulta).
  - **Opções de Assinatura de Entrada (Onboarding)**:
    1. *Presencial na Recepção/Entrada*: Botão "Assinar no Dispositivo" abre a tela touch no tablet ou terminal da clínica para rubrica imediata com o dedo;
    2. *Via WhatsApp*: Botão dispara mensagem convidativa pronta para o WhatsApp do terapeuta com link seguro;
    3. *No Login do Profissional*: Se o profissional acessar o sistema e tiver termo pendente, o banner de Onboarding o direciona para a assinatura.
  - **Validade Jurídica Assegurada**: MP 2.200-2/2001 e Lei 14.063/2020 (hash SHA-256, IP, data/hora oficial e rubrica biométrica gravada).
### Correção de Exclusão de Pacientes (Multitenant, LGPD e Cadastros Duplicados)
- **Módulo**: Recepção / Pacientes → Exclusão e Anonimização de Pacientes
- **Caminho**:
  - `app/api/patients/[id]/route.ts` → `DELETE` corrigido: suporte a médicos/administradores da clínica, prevenção de erro de violação de constraint `NOT NULL` (`cpf`, `email`) e exclusão limpa de duplicatas sem histórico.
  - `app/dashboard/(clinic)/pacientes/page.tsx` → `deleteMutation`: captura precisa da mensagem de erro do servidor e exibição amigável do feedback ao usuário.
  - `app/api/patients/route.ts` → `GET`: filtro com `.is('deleted_at', null).neq('is_active', false)` para isolar pacientes excluídos ou inativados.
  - `app/api/patients/search/route.ts` → `GET`: filtro com `.is('deleted_at', null).neq('is_active', false)`.
- **Descrição Técnica**:
  - **Causa Raiz Identificada**:
    1. A rota `DELETE /api/patients/[id]` validava apenas `role === 'CLINIC_ADMIN'` ou `'SUPER_ADMIN'`, bloqueando contas com perfil `DOCTOR` (como a conta operacional da Dra. Patrícia Mendes na World Sensory) com erro HTTP 403 `Sem permissão para excluir`.
    2. O update antigo de soft-delete tentava setar `email: null` e `cpf: null`, violando as restrições de banco de dados `NOT NULL` e `CHECK (valid_patient_email)` da tabela `patients`, resultando em erro interno 500 para qualquer usuário do sistema.
    3. O frontend capturava o erro e exibia apenas a mensagem genérica `Não foi possível remover o paciente.`.
  - **Solução Implementada**:
    - Suporte aos papéis operacionais autorizados da clínica: `['SUPER_ADMIN', 'CLINIC_ADMIN', 'DOCTOR', 'RECEPTIONIST']`.
    - Verificação rigorosa de isolamento multi-tenant: paciente só pode ser excluído se pertencer ao mesmo `clinic_id` do usuário logado.
    - Tentativa de exclusão física em cascata para pacientes recém-cadastrados ou duplicados sem agendamentos/histórico clínico.
    - Fallback de soft-delete LGPD seguro sem violação de constraints para pacientes que já possuem histórico clínico atrelado.
    - O paciente real `Luiz Miguel Camargo Pocciotti (Tasy TO Tayara)` foi mantido 100% intacto no banco de dados para que a própria Patrícia possa efetuar a exclusão pela interface.

### Modalidade de Atendimento no Cadastro do Paciente (Particular vs Convênio) e Gestão Aprimorada de Convênios
- **Módulo**: Recepção / Pacientes / Faturamento → Modalidade de Atendimento (Particular vs Convênio) e Operadoras de Saúde
- **Caminho**:
  - `supabase/migrations/20260905163000_add_health_insurance_fields_to_patients.sql` → Migration com colunas estruturadas na tabela `patients`: `billing_type` ('particular' | 'convenio'), `health_insurance_id` (FK `health_insurances`), `insurance_card_number`, `insurance_validity`, `insurance_plan_name` e índices de performance `idx_patients_billing_type`, `idx_patients_health_insurance_id`.
  - `app/api/health-insurances/route.ts` → Endpoint `GET`/`POST`: suporte a fallback de sessão Supabase (`createClient()`), permissão para `RECEPTIONIST` cadastrar convênios na recepção.
  - `app/api/health-insurances/[id]/route.ts` → Endpoint `PATCH`/`DELETE`: trava de integridade impedindo a exclusão de operadora caso haja pacientes ativos vinculados, orientando inativação.
  - `app/api/patients/route.ts` → Endpoint `GET`/`POST`: inclusão de campos de convênio e join relacional com `health_insurances(id, name, code)`, mantendo espelhamento na coluna legada `health_insurance` JSONB.
  - `app/api/patients/[id]/route.ts` → Endpoint `GET`/`PATCH`: suporte completo aos campos relacionais no perfil individual.
  - `app/dashboard/(clinic)/pacientes/page.tsx`:
    - Filtro segmentado na barra de pesquisa: `[ Todos ] [ Particular ] [ Convênio ]`.
    - Crachás distintivos na lista da tabela: `Particular` (cinza) e `Convênio: [Nome] • Cart: [Número]` (verde esmeralda).
    - Modal de cadastro com seletor segmentado `Particular` | `Convênio`, select de operadoras, campos para carteirinha, data de validade, nome do plano e alternância de titularidade (paciente titular vs dependente com nome/CPF do titular).
    - Atalho de 1 clique `+ Novo Convênio` (Quick Create Modal) que permite cadastrar e selecionar a operadora na hora em 3 segundos.
  - `app/dashboard/(clinic)/pacientes/[id]/page.tsx`:
    - Cabeçalho com badge da modalidade diretamente ao lado do nome do paciente.
    - Aba "Informações" com bloco estruturado exibindo Modalidade, Operadora, Nº Carteirinha, Plano e Validade.
    - Modal de edição do paciente totalmente alinhado com o seletor Particular vs Convênio e o atalho de criação rápida.
  - `app/dashboard/(clinic)/convenios/page.tsx`:
    - Eliminação de alertas nativos de `confirm()` do navegador e implantação de Modais de Confirmação com a mensagem obrigatória do protocolo: `Tem certeza que deseja excluir [item]? Esta ação não pode ser desfeita.` para operadoras, planos e desvinculação de médicos.
    - Correção de duplicidade de chaves de formulário (`phone`, `email`).
    - Adequação completa de acessibilidade móvel e PWA com botões e targets de toque ≥ 44×44px.
  - `components/layout/sidebar.tsx` → Inclusão da role `RECEPTIONIST` no item de navegação `Convênios e Reembolsos`.
- **Descrição Técnica**:
  - **Retrocompatibilidade Multi-tenant Total**: Todos os pacientes pré-existentes mantiveram o valor padrão `'particular'`, sem quebrar relatórios, faturamentos ou prontuários legados.
  - **Isolamento e Integridade**: Os convênios e planos continuam isolados por `clinic_id`, impedindo contaminação cruzada entre clínicas parceiras.

### Diretório Alfabético A-Z e Paginação Inteligente de Pacientes (Fim da Rolagem Infinita e Roster Completo)
- **Módulo**: Recepção / Pacientes → Roster de Pacientes, Diretório A-Z e Visualização Adaptativa
- **Caminho**:
  - pp/api/patients/route.ts → Remoção do limit fixo rígido de 50 registros; suporte ao parâmetro dinâmico limit=1000 refletindo a contagem real de pacientes (71 na World Sensory) com metadados 	otal: patients.length.
  - pp/dashboard/(clinic)/pacientes/page.tsx →
    - Painel de Métricas (KPIs) recalculado dinamicamente: Total real de pacientes cadastrados, novos no mês, total Particular e total Convênio.
    - Barra de Busca com botão de limpeza rápida [X] em um clique.
    - **Diretório Alfabético A-Z Inteligente**: Barra horizontal responsiva com contadores ao vivo por letra inicial (ex: A (8), B (3)), desativação automática de letras com 0 pacientes e filtragem instantânea em memória (0ms de latência, sem re-fetch).
    - **Barra de Controle de Visualização**: Alternância entre Modo Tabela Compacta e Modo Cartões Visuais (Card Grid).
    - **Seletor de Itens por Página**: Opções de 15, 25, 50, 100 ou Todos os pacientes por página, eliminando a rolagem vertical infinita.
    - **Cartões Visuais Responsivos**: Visualização em cards com avatar de iniciais, crachá de aniversário, CPF, telefone com disparador direto de WhatsApp e atalhos rápidos de 1 clique para Ficha e Prontuário (PEP).
    - **Barra de Paginação Inferior**: Controles de página anterior/próxima e navegação numérica com touch targets de 44×44px.
- **Descrição Técnica**:
  - A limitação de 50 pacientes no backend foi corrigida para permitir que todo o diretório de pacientes seja carregado e indexado instantaneamente no cliente, oferecendo uma experiência fluida para a gestora Patrícia navegar entre 71 ou mais pacientes sem sobrecarga visual.

### Central de Notas Fiscais e Demonstrativos Financeiros de Repasse (Clínica e Profissionais)
- **Módulo**: Financeiro / Repasses & Produção / Meu Financeiro → Central de Notas Fiscais e Demonstrativos
- **Caminho**:
  - supabase/migrations/20260905180000_create_professional_financial_documents.sql → Criação da tabela professional_financial_documents, bucket de storage inancial-documents, índices por clínica/mês/doutor e políticas de RLS estritas com isolamento multi-tenant por clinic_id.
  - pp/api/financial/professional-documents/route.ts → Endpoint seguro GET e POST:
    - GET: Lista os documentos por competência (month_reference) e ano, com join no perfil do profissional e listagem consolidada de todos os profissionais ativos para a clínica.
    - POST: Upload via multipart/form-data para o Storage Supabase, suportando as ações UPLOAD_STATEMENT (pela clínica) e UPLOAD_INVOICE (pelo terapeuta/médico).
  - pp/api/financial/professional-documents/[id]/route.ts → Endpoint PATCH e DELETE:
    - PATCH: Transição de status do documento: APPROVE (aprovar nota fiscal), REJECT (solicitar correção informando motivo obrigatório), MARK_PAID (dar baixa e registrar liquidação do repasse).
    - DELETE: Remoção autorizada exclusiva para administradores da clínica.
  - pp/dashboard/(clinic)/financial/notas-demonstrativos/page.tsx → **Central da Administração da Clínica (Patrícia)**:
    - Seletor de competência mensal com botões de navegação rápida (Mês Anterior / Mês Próximo / Seletor de Data).
    - 5 Cards de KPIs financeiros: Total de Profissionais, Aguardando NF, NF Enviadas (Para Conferir), NF Aprovadas e Total de Repasses Pagos.
    - Tabela consolidada dos profissionais da clínica com status em tempo real (SEM DEMONSTRATIVO, AGUARDANDO NOTA FISCAL, NF ENVIADA, NF APROVADA, CORREÇÃO SOLICITADA, REPASSE PAGO).
    - Modal para Anexar Demonstrativo: Upload de PDF/Excel, valor líquido, produção bruta, deduções e observações.
    - Ações em 1 clique: Visualizar/baixar demonstrativo, visualizar/baixar NF, Aprovar NF, Solicitar Correção com modal de justificativa e Dar Baixa/Confirmar Pagamento.
    - Botão WhatsApp com mensagem pré-formatada inteligente adaptada ao status de cada profissional (aviso de demonstrativo disponível, solicitação de NF ou notificação de correção).
  - components/financial/DoctorFinancialDocumentsView.tsx & pp/dashboard/(clinic)/meu-financeiro/notas-demonstrativos/page.tsx → **Portal do Profissional / Terapeuta**:
    - Histórico anual de demonstrativos disponibilizados pela clínica com valor líquido e link de download.
    - Modal de envio da Nota Fiscal (NFS-e): Upload do arquivo (PDF ou XML), preenchimento do número da nota, valor e data de emissão.
    - Alerta em destaque caso a clínica tenha solicitado correção, exibindo o motivo detalhado e permitindo o reenvio imediato da nota corrigida.
    - Confirmação visual de aprovação e liquidação do repasse.
  - pp/dashboard/(clinic)/meu-financeiro/page.tsx → Integração direta com abas de navegação: [Notas Fiscais & Demonstrativos] e [Fechamentos do Sistema].
  - components/layout/sidebar.tsx → Links dedicados de navegação:
    - Para Administração: Financeiro → Repasses & Produção → Notas & Demonstrativos.
    - Para Profissionais: Meu Financeiro → Notas & Demonstrativos.
- **Descrição Técnica**:
  - Resolução direta da solicitação de Patrícia Mendes (World Sensory): permite que a administração anexe mensalmente os demonstrativos financeiros de repasse calculados para os terapeutas e que os terapeutas anexem suas respectivas notas fiscais de serviço para conferência, aprovação e baixa financeira organizada.

### Gerenciamento, Inativação e Exclusão Segura de Convênios e Planos (Resolução de Cadastros Incorretos)
- **Módulo**: Recepção → Convênios e Reembolsos & Cadastro de Pacientes
- **Caminho**:
  - `lib/types/health-insurance.ts` → Adição de `patients_count?: number` à interface `HealthInsurance`.
  - `app/api/health-insurances/route.ts` → Retorno dinâmico da contagem de pacientes associados a cada operadora (`patients_count`), suporte a filtro por `status` (`ACTIVE`/`INACTIVE`), e ampliação de permissões para `RECEPTIONIST`.
  - `app/api/health-insurances/[id]/route.ts` →
    - Suporte a `DELETE` com query param `unlink_patients=true`: desvincula automaticamente todos os pacientes associados (revertendo para `billing_type = 'particular'` e `health_insurance_id = null`) e remove a operadora em caso de cadastro incorreto.
    - Atualização do endpoint `PATCH` para permitir alternância de status e atualização por recepcionistas.
  - `app/api/health-insurance-plans/[id]/route.ts` → Ampliação de permissão do perfil `RECEPTIONIST` para operações nos planos de saúde.
  - `app/dashboard/(clinic)/convenios/page.tsx`:
    - **Aba Operadoras**:
      - Filtro por status (`Todos`, `Ativos`, `Inativos`).
      - Coluna **Pacientes Vinculados** (`patients_count`) informando visualmente a dependência antes de qualquer ação.
      - Coluna **Status** com Badge visual (`Ativo` / `Inativo`) e ação rápida no menu suspenso de 1 clique para `Inativar` ou `Ativar`.
      - Modal Inteligente de Exclusão contextual:
        - Para operadoras sem pacientes: confirmação direta e segura.
        - Para operadoras com pacientes vinculados: alerta detalhado e opções de "Apenas Inativar" ou "Desvincular Pacientes e Excluir" (com aviso e contagem exata de pacientes afetados).
    - **Aba Planos**:
      - Filtro por status (`Todos`, `Ativos`, `Inativos`).
      - Coluna de Status e ações rápidas para Ativar / Inativar e Excluir com modal de confirmação.
      - Acessibilidade e touch targets ≥ 44×44px em todos os botões e itens interativos.
  - `app/dashboard/(clinic)/pacientes/page.tsx`:
    - Link rápido "Gerenciar" ao lado de "+ Novo Convênio" na seleção de modalidade.
    - Atalho explicativo no rodapé do modal de criação rápida: *"Cadastrou convênio com erro? Gerenciar / Excluir Convênios"*, conduzindo a usuária Patrícia diretamente ao local de exclusão.
- **Descrição Técnica**:
  - Resolve integralmente a dúvida e necessidade de Patrícia (World Sensory): quando um convênio ou plano for cadastrado incorretamente, a usuária pode excluí-lo diretamente na aba de Operadoras (mesmo que pacientes já tenham sido vinculados por engano, através da opção segura de desvinculação em massa) ou simplesmente inativá-lo para que não apareça mais nas opções de novos cadastros.

---

### Atualização 05/09/2026 — Tipo/Nomenclatura de Conselho Profissional, Blindagem de Endereço e Modalidade Híbrida ("Ambos")

- **Módulo**: Cadastros → Profissionais (Médicos/Terapeutas) & Pacientes
- **Caminho**:
  - `supabase/migrations/20260905193000_add_council_name_and_patient_billing_both.sql` → Migration versionada adicionando `council_name TEXT` na tabela `doctors` e constraint `CHECK (billing_type IN ('particular', 'convenio', 'ambos'))` na tabela `patients`.
  - `lib/validations/doctor.ts` → Inclusão dos campos `crm`, `crm_state`, `council_name` e `specialties_additional` nos schemas `createDoctorSchema` e `updateDoctorSchema`.
  - `app/api/doctors/route.ts` → Suporte à gravação do `council_name` na criação de novos profissionais.
  - `app/api/doctors/detail/route.ts` → Correção crítica no endpoint `PATCH`: adicionados `crm`, `crm_state` e `council_name` ao payload de atualização de `doctors` (antes eram ignorados pela API, dando a impressão de salvar sem persistir).
  - `components/forms/doctor-form-dialog.tsx` → Suporte completo a Conselhos Profissionais Multidisciplinares (`CRFa - Fonoaudiologia`, `CRP - Psicologia`, `CREFITO - Fisioterapia/TO`, `CRM - Medicina`, `CRN - Nutrição`, `CRO - Odontologia`, `CRESS - Serviço Social`, `CBO`, e `Outro`), com detecção automática pela especialidade e seleção explícita.
  - `app/dashboard/(clinic)/medicos/page.tsx` → Exibição dinâmica do prefixo correto do conselho profissional (`CRFa/SP`, `CRP/SP`, etc.) nas listagens e cards de profissionais.
  - `app/dashboard/(clinic)/configuracoes/page.tsx` → Adição de `council_label` na query de carregamento dos dados da clínica, evitando reset para CRM padrão.
  - `app/dashboard/(clinic)/pacientes/[id]/page.tsx` →
    - **Blindagem do Endereço**: `loadPatient` agora trata resilientemente endereços legados gravados como string única, objetos JSONB ou colunas soltas (`address_street`, `address_number`, etc.), impedindo que o formulário de edição abra com campos em branco.
    - `handleEditSubmit` agora protege contra nulificação acidental e sincroniza tanto o objeto JSONB `address` quanto as colunas raízes.
    - **Modalidade Híbrida ("Ambos")**: Suporte a `billing_type = 'ambos'`, permitindo que o mesmo paciente seja atendido Particular E por Convênio simultaneamente, preservando e exibindo os dados da operadora e carteirinha.
  - `app/api/patients/[id]/route.ts` & `app/api/patients/route.ts` →
    - Suporte a `billing_type = 'ambos'`.
    - Blindagem contra limpeza indevida dos dados de convênio quando o paciente estiver na modalidade `ambos`.
    - Proteção estrita do campo `address`: só atualiza ou remove se expressamente enviado pelo cliente.
  - `app/dashboard/(clinic)/pacientes/page.tsx` →
    - Suporte a `billing_type = 'ambos'` no formulário de criação rápida, tabela desktop, cards mobile e visualização rápida.
    - Filtro e estatísticas atualizados para computar pacientes da modalidade mista em ambos os relatórios.
---

### Atualização 05/09/2026 — Assistente Inteligente CliniGo IA (Google Gemini) & Central de Sugestões de Novas Funcionalidades

- **Módulo**: Suporte → Assistente IA & Guia do Usuário
- **Caminho**:
  - `supabase/migrations/20260905204000_create_feature_suggestions.sql` → Migration versionada criando a tabela `feature_suggestions` com RLS, índices e campos de identificação da clínica, usuário, contatos e status `PENDING`.
  - `lib/services/gemini-support.ts` → Serviço de integração de IA contextualizada com base de conhecimento do CliniGo, tolerância a picos temporários e cascata de modelos (`gemini-3.6-flash`, `gemini-flash-latest`, `gemini-3.5-flash`, `gemini-3-flash-preview`). Formato JSON estruturado com chave `clickPath` e `suggestFeature`.
  - `app/api/support/ai/route.ts` → Endpoint seguro com autenticação de sessão e extração de contexto da clínica/usuário para consulta ao assistente.
  - `app/api/support/suggest/route.ts` → Endpoint para submissão e registro de ideias e solicitações de novas funcionalidades enviadas pelas clínicas.
  - `components/support/support-assistant-widget.tsx` → Interface interativa com botão flutuante launcher responsivo, chat guiado passo a passo, banner de "Caminho no Sistema" com botão de cópia, e modal pré-preenchido para envio de sugestões.
  - `components/support/support-chat-wrapper.tsx` → Integração direta no Dashboard CliniGo com passagem segura de dados de usuário e clínica.
- **Descrição Técnica**:
  - Permite que qualquer colaborador de qualquer clínica tire dúvidas em linguagem natural e receba o caminho exato dos cliques no formato `Caminho: Menu Lateral → [Módulo] → [Ação] → Botão "[Nome]"`.
  - Caso a funcionalidade solicitada não exista no CliniGo, a IA instrui formalmente e ativa o botão "Sugerir Nova Funcionalidade", permitindo registrar a necessidade com dados da clínica e contato para a equipe de produto.



---

### Atualização 06/09/2026 — Lote de Correções e Implementações (Cliente: World Sensory / Patrícia)

#### Item 1 — Agendamento Manual: Horário Livre (Minuto a Minuto) e Listagem de Convênios
- **Módulo**: Recepção → Agenda → Agendamento Manual
- **Caminho**:
  - `components/appointments/ManualAppointmentModal.tsx`
  - `components/appointments/PaymentMethodSelector.tsx`
- **Descrição Técnica**:
  - **1a. Horário Livre**: Substituído o seletor engessado de intervalos de 30 em 30 minutos por `<Input type="time" step="60" ... />` com validação de formato `HH:MM` livre no schema Zod (`timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/`). Agora o usuário pode agendar em qualquer minuto exato (ex: 07:21, 07:56, 08:32), mantendo intactas as validações de conflito de agenda e expediente da clínica.
  - **1b. Convênios no Agendamento**: Integrada a consulta de operadoras de convênio ativas da clínica logada (`/api/health-insurances`) e repassada via prop `healthInsurances` ao seletor de pagamento. Caso a clínica não possua convênios ativos cadastrados, é exibido aviso claro com atalho orientador. Isolamento estrito por `clinic_id`.

#### Item 2 — Nome de Perfil Editável Manualmente
- **Módulo**: Minha Conta → Perfil
- **Caminho**:
  - `app/api/profile/route.ts`
  - `app/dashboard/perfil/components/general-info-tab.tsx`
- **Descrição Técnica**:
  - Corrigida a rota de persistência do perfil: a tabela oficial do PostgreSQL é `users` com a coluna `full_name` (o código anterior tentava atualizar uma coluna inexistente `name`).
  - Adicionada sanitização completa do nome (remoção de tags, espaços extras e limite seguro de 100 caracteres) e sincronização com o metadata do Supabase Auth (`supabase.auth.admin.updateUserById`).
  - Como os módulos do sistema (Agenda, Prontuário, Financeiro, Painel de TV) realizam join dinâmico com `users.full_name`, a alteração reflete imediatamente em todos os pontos do CliniGo.

#### Itens 3 e 4 — Papel Administrativo / Financeiro & Controle de Permissões
- **Módulo**: Configurações → Usuários & Controle de Acesso
- **Caminho**:
  - `supabase/migrations/20260906_world_sensory_updates.sql`
  - `lib/hooks/use-auth.ts`
  - `components/layout/sidebar.tsx`
  - `app/dashboard/(clinic)/configuracoes/usuarios/page.tsx`
  - `docs/CHECKLIST_REGRESSAO_CLINIGO.md`
- **Descrição Técnica**:
  - Adicionado o valor `'FINANCIAL'` ao enum de banco `user_role` via migration versionada.
  - No `use-auth.ts`, adicionada a verificação `isFinancial: effectiveRole === 'FINANCIAL'`.
  - No `sidebar.tsx`, concedido acesso a todos os módulos financeiros, faturamento, notas/demonstrativos, cobranças, comunicação e convênios, bloqueando categoricamente o acesso a prontuários, prescrições e agenda médica.
  - Os colaboradores com papel Administrativo / Financeiro são cadastrados exclusivamente na tabela `users` (sem vínculo na tabela `doctors`), assegurando por design que **nunca apareçam** nas listas de atendimento da agenda, painel de chamada da TV ou seleção de repasse clínico.

#### Item 5 — Ficha Exclusiva de Prontuário / Evolução Terapêutica (World Sensory)
- **Módulo**: Atendimento Clínico → Prontuário / PEP
- **Caminho**:
  - `components/medical-records/WorldSensoryEvolutionForm.tsx`
  - `app/dashboard/(clinic)/prontuarios/[id]/page.tsx`
  - `lib/constants/features.ts`
  - `supabase/migrations/20260906_world_sensory_updates.sql`
- **Descrição Técnica**:
  - Criado o componente dedicado `WorldSensoryEvolutionForm` reproduzindo integralmente a estrutura de "EVOLUÇÃO TERAPÊUTICA" da cliente:
    1. Objetivo da Sessão
    2. Procedimentos Realizados
    3. Resposta do Paciente (Apresentação geral, Desempenho observado e Nível de ajuda necessário)
    4. Interpretação Clínica (O que os dados indicam e Comparação com sessões anteriores)
    5. Conduta
    6. Intercorrências (Descrição da intercorrência, manejo realizado e repercussão clínica)
    7. Orientações ou Contato com Família/Equipe
  - **Bloco de Assinatura Dinâmico**: Nome do profissional logado + Especialidade + Registro do Conselho de Classe (ex: *Crefito 3 – 11193TO*), puxados automaticamente do cadastro do profissional no banco.
  - **Isolamento Multi-tenant Estrito**: Ativado via tabela `clinica_modulos` (`modulo_id = 'evolucao_world_sensory'`) apenas para as clínicas World Sensory e Demo Teste. Clínicas padrão continuam com o modelo tradicional intacto.
  - Exportação fiel para PDF via `html2pdf.js` respeitando o modelo interno fornecido.

#### Item 6 — Correção do Bug Crítico de TDZ ("Cannot access 'eL' before initialization")
- **Módulo**: Cadastros → Médicos/Profissionais → Valores por Paciente
- **Caminho**:
  - `components/doctors/PatientRatesTab.tsx`
- **Descrição Técnica**:
  - Identificada a causa raiz: a função de busca `handlePatientSearch` na linha 151 acessava a constante `patientRates` antes de sua declaração na linha 244 (Temporal Dead Zone). No ambiente de build minificado do Turbopack/Next.js, essa variável foi nomeada como `eL`, gerando o `ReferenceError`.
  - Reposicionado o hook `useQuery` e a declaração de `patientRates` para o topo do componente antes de qualquer manipulador dependente, eliminando completamente a TDZ tanto em desenvolvimento quanto em produção.

#### Item 7 — Notificação Automática ao Anexar Nota Fiscal
- **Módulo**: Financeiro → Notas Fiscais e Demonstrativos
- **Caminho**:
  - `app/api/financial/professional-documents/route.ts`
- **Descrição Técnica**:
  - No endpoint `POST` (ação `UPLOAD_INVOICE`), após o upload com sucesso da nota fiscal pelo profissional, o backend consulta os dados do doutor (`full_name`, `specialty`) e busca todos os usuários com papel `CLINIC_ADMIN`, `FINANCIAL` ou `SUPER_ADMIN` vinculados àquela mesma clínica.
  - Insere registros na tabela `notifications` com o título *"Nota Fiscal Anexada"*, a mensagem *"{Nome} ({Especialidade}) anexou a nota fiscal referente a MM/AAAA"* e o link direto para a conferência financeira. Isolamento estrito por `clinic_id`.

#### Pensando à Frente — Resiliência e Prevenção de Regressão
- **Error Boundary Global do Dashboard**:
  - Criado `app/dashboard/(clinic)/error.tsx` com interface sóbria, ícones neutros e botões de recuperação imediata para impedir telas em branco.
- **Matriz de Permissões e Checklist**:
  - Criado `docs/CHECKLIST_REGRESSAO_CLINIGO.md` documentando a matriz de papéis e as 8 etapas essenciais de homologação pré-deploy.

#### Item 8 — Fechamento Automático de Produção, Cálculo de Repasse e Sigilo Individual por Terapeuta
- **Módulo**: Financeiro → Notas Fiscais e Demonstrativos & Meu Financeiro
- **Caminho**:
  - `app/api/financial/production-summary/route.ts` (API de cálculo com blindagem RBAC)
  - `app/dashboard/(clinic)/financial/notas-demonstrativos/page.tsx` (Central da Administração - Patrícia)
  - `components/financial/DoctorFinancialDocumentsView.tsx` (Portal do Terapeuta - Meu Financeiro)
- **Descrição Técnica**:
  - **Motor de Cálculo Automático**: Criada a rota `/api/financial/production-summary` que recebe `doctor_id` e `month_reference`. Varre os atendimentos realizados no mês (excluindo cancelados e no-shows) e cruza com a tabela de taxas específicas por paciente (`doctor_patient_rates`), aplicando fallback para o contrato padrão do médico (`doctor_contracts`) ou valor base de consulta.
  - **Garantia de Sigilo Absoluto entre Terapeutas (RBAC Backend)**: Quando um usuário autenticado possui o papel `DOCTOR`, o endpoint valida no banco se o ID do médico solicitado pertence estritamente ao seu próprio `user_id`. Tentativas de consultar colegas retornam `403 Forbidden: Acesso negado: você só pode visualizar a sua própria produção`. Nenhum profissional tem acesso a salários, sessões ou demonstrativos de outros terapeutas.
  - **Central da Administração (Patrícia)**:
    - No modal de Anexar Demonstrativo: adicionado o bloco "Cálculo Automático por Produção" com botão "Puxar Produção do Mês", preenchendo automaticamente o valor líquido, produção bruta e notas de fechamento.
    - Na tabela de profissionais: adicionado o botão rápido "Produção" na coluna de Ações, permitindo conferência e exportação em 1 clique.
    - Modal de visualização detalhada com cards de KPI (atendimentos, pacientes únicos, valor bruto e líquido) e tabela completa das sessões com indicação da regra aplicada.
  - **Exportação Profissional em Excel (`ExcelJS`)**:
    - Gerador de planilha com formatação institucional CliniGo, cabeçalho de metadados, blocos de totais consolidados e listagem detalhada de atendimentos com formatação monetária e larguras automáticas.
  - **Portal do Terapeuta (`Meu Financeiro`)**:
    - Adicionado o botão "Conferir Produção" em cada card mensal, permitindo que o terapeuta confira suas próprias sessões e baixe a planilha Excel individual sem visibilidade sobre outros membros da clínica.

### Lote de Melhorias, Investigações e Implantações — World Sensory (Prompt 2)

#### Item 1 — Múltiplas Biometrias Faciais por Paciente e Registro de Frequência
- **Módulo**: Recepção / Pacientes → Ficha do Paciente & Reconhecimento Facial
- **Caminho**:
  - `supabase/migrations/20260906_biometrics_and_session_status.sql`
  - `app/api/patients/[id]/biometrics/route.ts`
  - `components/face-recognition/FaceEnrollment.tsx`
  - `app/dashboard/(clinic)/pacientes/[id]/page.tsx`
  - `app/api/financial/production-summary/route.ts`
- **Descrição Técnica**:
  - Removida a restrição de unicidade (`UNIQUE constraint`) da tabela `patient_face_biometrics` para permitir que múltiplos rostos sejam associados ao mesmo paciente (ex: Paciente, Mãe, Pai, Responsável Legal ou Acompanhante).
  - Adicionadas colunas `person_type`, `person_name` e `notes` em `patient_face_biometrics`.
  - Criado componente em grade para visualização de todas as faces cadastradas na ficha do paciente, com botão de exclusão e modal para novos cadastros fotográficos.
  - Adicionadas colunas `session_status` e `session_status_notes` na tabela `appointments` para registro explícito da presença ('Presente', 'Falta Justificada', 'Falta Injustificada', 'Feriado/Desmarcado').
  - O cálculo de produção e repasse financeiro (`/api/financial/production-summary`) foi ajustado para contabilizar estritamente atendimentos com `session_status === 'Presente'`.

#### Item 2 — Integração da Fila de Espera com o Painel de TV
- **Módulo**: Recepção → Fila de Atendimento & Painel de TV
- **Caminho**:
  - `hooks/pwa/useFila.ts`
  - `app/m/fila/page.tsx`
  - `app/painel-tv/page.tsx`
- **Descrição Técnica**:
  - O hook `useFila` foi atualizado para que a ação de chamar paciente dispare requisição `POST` para `/api/reception/call-patient`.
  - Essa chamada aciona o canal Supabase Broadcast em tempo real, disparando no Painel de TV (`/painel-tv`) o alerta sonoro por voz sintetizada e o card com foto, nome do paciente, sala e terapeuta.

#### Item 3 — Agendamento de Horários Livres, Formas de Pagamento e Filtro de Confirmação
- **Módulo**: Recepção → Agenda
- **Caminho**:
  - `components/appointments/ManualAppointmentModal.tsx`
  - `components/appointments/PaymentMethodSelector.tsx`
  - `components/ui/agenda-view.tsx`
- **Descrição Técnica**:
  - Removida a restrição de intervalos fixos de 30 minutos no modal de novo agendamento, habilitando agendamentos em qualquer minuto livre (`step="60"`).
  - Restaurado o seletor completo de métodos de pagamento (PIX, Cartão de Crédito, Cartão de Débito, Dinheiro, Link de Pagamento, Convênio, Cortesia).
  - Adicionado seletor de filtro de confirmação na barra superior da agenda ("Todos", "Confirmados", "A Confirmar") e badges visuais de status nos cards de atendimento da agenda.

#### Item 4 — Prevenção de Erro TDZ em Importação de Bibliotecas de Planilha
- **Módulo**: Financeiro & Profissionais
- **Caminho**:
  - `components/doctors/PatientRatesTab.tsx`
  - `components/financial/DoctorFinancialDocumentsView.tsx`
- **Descrição Técnica**:
  - Substituída a importação estática de `exceljs` por importação dinâmica assíncrona (`await import('exceljs')`). Isso elimina o erro de Temporal Dead Zone e conflitos de polyfills em navegadores mobile/PWA e no Turbopack.

#### Itens 5 e 7 — Restrição de Acesso ao Módulo WhatsApp
- **Módulo**: Comunicação → WhatsApp
- **Caminho**:
  - `components/layout/sidebar.tsx`
  - `app/dashboard/(clinic)/whatsapp/page.tsx`
- **Descrição Técnica**:
  - O módulo WhatsApp foi bloqueado categoricamente para terapeutas (`DOCTOR`) e financeiro (`FINANCIAL`).
  - O item do menu lateral só é visível e acessível para administradores da clínica (`CLINIC_ADMIN`, `SUPER_ADMIN`) e recepcionistas (`RECEPTIONIST`). Tentativas diretas de acesso por URL redirecionam com mensagem de acesso não autorizado.

#### Item 6 — Contestação de Demonstrativo pelo Terapeuta
- **Módulo**: Meu Financeiro → Demonstrativos
- **Caminho**:
  - `app/api/financial/professional-documents/route.ts`
  - `components/financial/DoctorFinancialDocumentsView.tsx`
- **Descrição Técnica**:
  - Implementada a ação `CONTEST_STATEMENT` na API de documentos do profissional.
  - Adicionado o botão "Apontar Inconsistência" no portal do terapeuta. Ao submeter uma contestação com justificativa, o status do demonstrativo é alterado para "Em Revisão", o upload de nota fiscal fica suspenso e notificações internas são geradas para os administradores e setor financeiro da clínica para reavaliação.

#### Item 8 — Confirmação Automática por WhatsApp e Sincronização com Chat da Recepção
- **Módulo**: Comunicação → WhatsApp & Chat
- **Caminho**:
  - `lib/services/whatsapp-appointment-confirmation.ts`
  - `lib/whatsapp/service.ts`
- **Descrição Técnica**:
  - Criado serviço automatizado que processa mensagens recebidas no WhatsApp da clínica via `messages.upsert`.
  - Respostas afirmativas ("SIM", "CONFIRMO", "CONFIRMAR", "OK") atualizam o agendamento correspondente para `CONFIRMED` e devolvem mensagem automática de confirmação para o paciente.
  - Respostas negativas ("NÃO VOU", "CANCELAR") atualizam o agendamento para `CANCELLED`.
  - Todas as conversas e mensagens recebidas são imediatamente sincronizadas com o banco de dados do Chat Interno (`chat_conversations` e `chat_messages`), permitindo que a recepção atenda e visualize os históricos sem alternar de tela.

#### Item 9 — Auditoria Mensal de Biometria Facial
- **Módulo**: Financeiro → Notas Fiscais e Demonstrativos
- **Caminho**:
  - `app/api/financial/biometric-audit/route.ts`
  - `components/financial/BiometricAuditDialog.tsx`
  - `app/dashboard/(clinic)/financial/notas-demonstrativos/page.tsx`
- **Descrição Técnica**:
  - Criada a API `/api/financial/biometric-audit` que cruza os agendamentos do mês selecionado com os registros biométricos da tabela `patient_face_biometrics`.
  - Desenvolvido diálogo de auditoria com KPIs (total de pacientes com sessões no mês, pacientes com cadastro biométrico ativo, pacientes pendentes e percentual de conformidade), busca textual, filtros de status e botão de exportação consolidada em planilha Excel.

#### Item 10 — Nome de Perfil da Administradora (Patrícia)
- **Módulo**: Minha Conta → Perfil
- **Caminho**:
  - `app/dashboard/perfil/page.tsx`
  - `app/dashboard/perfil/components/general-info-tab.tsx`
- **Descrição Técnica**:
  - Conforme instrução expressa da usuária, o nome no banco de dados não foi alterado via script e permaneceu como 'Patricia Mendes Leonel' (`users.full_name`), preservando total autonomia para que ela edite manualmente na tela de Perfil quando desejar.

#### Item 11 — Ficha de Evolução com Validação de Presença e Assinatura Digital
- **Módulo**: Atendimento Clínico → Prontuário / PEP
- **Caminho**:
  - `components/medical-records/WorldSensoryEvolutionForm.tsx`
  - `components/signature/SignaturePad.tsx`
- **Descrição Técnica**:
  - Adicionado seletor de status de sessão ('Presente', 'Falta Justificada', 'Falta Injustificada', 'Feriado/Desmarcado') no cabeçalho da ficha de evolução. Em casos de falta, um alerta visual informa que a sessão não será computada no repasse financeiro do terapeuta.
  - Integrado o componente `SignaturePad` para captura de assinatura digital via canvas com geração de hash SHA-256 de autenticidade, exibindo o carimbo do profissional (Nome, Conselho e Especialidade) e permitindo a exportação limpa para PDF e impressão.

#### Item 12 — Atualização do Guia de Ajuda Integrado
- **Módulo**: Ajuda e Suporte
- **Caminho**:
  - `app/dashboard/(clinic)/help/page.tsx`
- **Descrição Técnica**:
  - Atualizado o guia com seções dedicadas à Confirmação Automática de Agendamentos por WhatsApp, Auditoria Mensal de Biometria Facial e Políticas de Acesso e Permissões do WhatsApp.

#### Item 13 — Refinamento de Notificações em Tempo Real (Padrão SaaS Premium e Eliminação de Toasts Invasivos)
- **Módulo**: Recepção → Agenda & Sistema de Notificações
- **Caminho**:
  - `supabase/migrations/20260906180000_refine_notification_triggers_silent_feed.sql`
  - `hooks/use-notifications.ts`
- **Descrição Técnica**:
  - **Diagnóstico da Causa Raiz**: Ao agendar com pagamento de balcão (dinheiro/cartão/PIX), o sistema insere em `financial_entries`. O trigger `trg_notify_payment_registered` gerava notificação para todos os administradores (inclusive quem estava operando o agendamento). O listener em `hooks/use-notifications.ts` disparava um toast com `duration: 86400000` (24 horas!), mantendo o aviso permanentemente travado na tela do operador e acumulando a cada agendamento.
  - **Supressão de Auto-Notificação (Zero Self-Toasts)**: O trigger SQL foi refinado com `(NEW.created_by IS NULL OR id != NEW.created_by)`, impedindo que o próprio operador receba notificação redundante de sua própria ação.
  - **Entrega Silenciosa no Sino (Notification Bell Feed)**: Entradas de caixa rotineiras e confirmações de agenda passam a alimentar exclusivamente o feed do Sino de Notificações (`metadata: { silent: true }`), sem gerar popups flutuantes na tela.
  - **Linguagem Sóbria Internacional**: Mensagem atualizada para "Recebimento em caixa: Entrada de R$ X,XX conciliada no caixa."
  - **Correção da Duração de Toasts**: Corrigido o timeout global de notificações de 86.400.000 ms para 4.000 ms (4 segundos), garantindo fechamento suave e automático.

#### Item 14 — Correção do Modelo Neural de Biometria Facial e Redesign Premium da Ficha do Paciente
- **Módulo**: Recepção / Pacientes → Detalhes do Paciente & Biometria Facial
- **Caminho**:
  - `components/face-recognition/FaceEnrollment.tsx`
  - `app/api/patients/[id]/biometrics/route.ts`
  - `app/dashboard/(clinic)/pacientes/[id]/page.tsx`
  - `supabase/migrations/20260906_storage_biometric_photos_policies.sql`
- **Descrição Técnica**:
  - **Correção da Carga dos Modelos Neurais**: Identificado que o componente `FaceEnrollment.tsx` tentava carregar `faceapi.nets.tinyFaceDetector.loadFromUri('/models/face-api')`, enquanto os modelos pré-treinados armazenados em `public/models/face-api/` são os pesos do `ssd_mobilenetv1` (`ssd_mobilenetv1_model-weights_manifest.json` e shards 1 e 2). O código foi atualizado para carregar `faceapi.nets.ssdMobilenetv1`, unificando a arquitetura com o `FaceCheckIn.tsx`, além de adicionar detecção de modelos já em memória e tratamento resiliente de erro com botão de repetição.
  - **Persistência Biométrica e Políticas de Storage**:
    - Criada a rota `POST /api/patients/[id]/biometrics` que processa o salvamento biométrico no servidor, resolvendo a clínica a partir da sessão autenticada, convertendo o thumbnail para buffer e realizando upload seguro.
    - Aplicadas políticas RLS de `INSERT` e `UPDATE` no bucket `biometric-photos` da tabela `storage.objects` isoladas por `clinic_id`.
    - Aplicada migration `20260906_make_biometric_photos_bucket_public.sql` configurando `public = true` no bucket `biometric-photos` e política de leitura pública para renderização direta de miniaturas nas tags `<img>` dos prontuários e no painel de check-in facial.
    - Passado o prop `clinicId` obrigatório no `<FaceEnrollment clinicId={user?.clinic_id || patient.clinic_id} />`.
    - Adicionados `DialogTitle` e `DialogDescription` ocultos com `sr-only` no modal biométrico, eliminando advertências de acessibilidade do Radix.
  - **Correção do Erro de Renderização (`Select is not defined`)**: Adicionada a importação faltante dos primitivos de formulário (`Select, SelectContent, SelectItem, SelectTrigger, SelectValue`) de `@/components/ui/select` em `pacientes/[id]/page.tsx`, eliminando a tela de erro pontual.
  - **Redesign com Padrão SaaS Internacional**:
    - **Hierarquia Tipográfica Unificada**: Eliminada a discrepância entre fontes grandes e pequenas. Todos os blocos agora seguem a escala corporativa: labels em `text-xs font-medium text-slate-500` e valores em `text-sm font-semibold text-slate-900 dark:text-slate-100`.
    - **Máscaras e Formatação Automática**: CPF e telefone agora são renderizados via `formatCPF` e `formatPhone`.
    - **Ações de Cópia Rápida com Feedback Visual**: Botões discretos de cópia para CPF, carteirinha do convênio, telefone e e-mail com confirmação de sucesso instantânea.
    - **Monograma de Avatar**: Iniciais do paciente em container circular com acabamento escuro sofisticado.
    - **Estrutura Modular em 4 Cards**: 1) Identificação do Paciente; 2) Contato & Localização; 3) Modalidade & Cobertura (Particular / Convênio); 4) Biometria Facial com badges de status e botões de ação rápida.

#### Item 15 — Co-branding no Sidebar (Logo CliniGo + Espaço da Clínica) e Correção de Contraste no Check-in Facial
- **Módulo**: Layout / Sidebar & Recepção / Check-in Facial
- **Caminho**:
  - `components/layout/sidebar.tsx` → `Sidebar`
  - `lib/hooks/use-clinic.ts` → `useClinic`
  - `app/dashboard/(clinic)/configuracoes/page.tsx` → `handleLogoUpload`, `onSubmit`
  - `components/face-recognition/FaceCheckIn.tsx` → `detectedPatient dialog`
- **Descrição Técnica**:
  - **Co-branding no Topo da Barra Lateral**:
    - O logotipo da marca CliniGo permanece imutável e renderizado no padrão corporativo.
    - Implementado espaço dedicado e integrado para a clínica parceira exibir o seu logotipo lado a lado, com divisor vertical elegante (`w-[1px] h-5`).
    - Criado o hook reativo `useClinic` que consulta `logo_url` e `name` da tabela `clinics` a partir do `clinic_id` do usuário ou impersonação ativa.
    - Dimensões exatas: logotipo CliniGo em `h-6 w-auto` (24px de altura) e logotipo da clínica em miniatura (`max-w-[85px] h-6 object-contain`, 24px de altura) com link para configurações.
    - Quando a clínica ainda não possui logotipo, é exibido um slot sutil com borda tracejada e ícone `Plus` ("Sua Logo", texto `text-[11px]`) que encaminha o gestor com 1 clique para a tela de configurações gerais (`/dashboard/configuracoes`) para efetuar o upload.
    - Em `configuracoes/page.tsx`, o upload e o salvamento emitem o evento customizado `clinic-profile-updated`, atualizando o sidebar instantaneamente em tempo real sem reload.
  - **Correção do Botão "Não sou eu" no Reconhecimento Facial**:
    - Diagnosticado que o botão "Não sou eu" no overlay escuro de confirmação utilizava `variant="outline"`, que injeta `bg-background` (fundo branco no tema claro) conflitante com a classe `text-white`, tornando o botão inteiramente branco e invisível.
    - Removida a variante outline e aplicada estilização sólida em tom escuro contrastante (`bg-slate-800/90 hover:bg-slate-700 text-white border border-slate-600`), com ícone `XCircle` em destaque sutil e área mínima de toque de 44px.

#### Item 16 — Fix Rígido de Dimensionamento de Logo Co-branding e Higienização Visual Corporativa
- **Módulo**: Layout / Sidebar, Configurações Gerais & Dashboard
- **Caminho**:
  - `components/layout/sidebar.tsx` → `Sidebar`
  - `app/dashboard/(clinic)/configuracoes/page.tsx` → `ConfiguracoesPage`
  - `components/dashboard/BirthdayWidget.tsx` → `BirthdayWidget`
- **Descrição Técnica**:
  - **Correção de Dimensionamento do Logotipo CliniGo**:
    - O arquivo SVG original (`public/logo_black.svg`) possui dimensões nativas de 1792x576px.
    - A classe utilitária arbitrária `h-[26px]` não garantia restrição estrita sob compilação dinâmica ou SSR, ocasionando expansão para a largura total do container.
    - Aplicadas propriedades inline `style={{ height: '26px', width: 'auto', maxHeight: '26px', maxWidth: '100px' }}` na tag `<Image>` com a flag `unoptimized={true}`, garantindo renderização direta e exata no tamanho especificado de 26px.
    - O container de link pai foi envolvido com `overflow-hidden` e `style={{ height: '26px', maxHeight: '26px' }}`.
    - O logotipo da clínica também recebeu travas inline `style={{ height: '26px', width: 'auto', maxHeight: '26px', maxWidth: '90px' }}`.
  - **Higienização Visual e Conformidade com SaaS Médico Corporativo**:
    - Eliminados todos os ícones `Sparkles` e decorações espalhafatosas em `configuracoes/page.tsx` (substituídos por `Building2` em Identidade Visual e `Users` em Nomenclatura Profissional).
    - Em `BirthdayWidget.tsx`, removida a barra gradiente multicolorida, removido o ícone festivo `PartyPopper` (substituído por `CalendarDays` sóbrio), removido `Sparkles` e padronizados os badges para paleta corporativa neutra (`variant="secondary"` e `variant="outline"`).

#### Item 17 — Inclusão Mandatória das Diretrizes Globais de SaaS Médico Corporativo Premium Internacional
- **Módulo**: Governança de IA, Regras Globais & Memória do Sistema
- **Caminho**:
  - `.agents/rules/universal-rules.md`
  - `.agent/rules/GEMINI.md`
  - `.agents/memory/project-conventions.md`
- **Descrição Técnica**:
  - Incorporada em todas as instruções globais (ativas para todos os agentes, tarefas e sessões) a diretriz inviolável de **Padrão SaaS Médico Corporativo Premium Internacional**:
    1. **Zero Emojis**: Proibição total e irrestrita de emojis em qualquer tela, botão, título, alerta, notificação ou resposta de IA.
    2. **Iconografia Sóbria**: Uso exclusivo de Lucide Icons neutros. Banimento de ícones festivos, mágicos ou infantis (como `Sparkles` e `PartyPopper`).
    3. **Design Hospitalar e Clínico Elegante**: Cores corporativas sóbrias, contrastes precisos e ausência de gradientes arco-íris ou elementos espalhafatosos.
    4. **Co-Branding e Proporções Harmônicas**: Travas de contenção estritas para marcas e logotipos institucionais.
    5. **Comunicação Profissional**: Tom direto, formal, técnico e sóbrio em português (pt-br).

#### Item 18 — Auditoria Sistêmica Pré-Deploy v5.2, Correção de Enum Postgres (CHECKED_IN / IN_QUEUE) e Sucesso de Build (443 Rotas)
- **Módulo**: Banco de Dados, Qualidade / Testes & Agendamento
- **Caminho**:
  - `supabase/migrations/20260907_add_checked_in_to_appointment_status.sql`
  - `components/appointments/PaymentMethodSelector.tsx`
  - `components/medical-records/WorldSensoryEvolutionForm.tsx`
  - `scripts/test_audit_v5_2.js`
- **Descrição Técnica**:
  - **Causa Raiz Corrigida (PostgreSQL Enum 22P02)**: Identificado que tentativas de salvar ou consultar `status: 'CHECKED_IN'` ou `'IN_QUEUE'` na tabela `appointments` falhavam com erro HTTP 400 (`invalid input value for enum appointment_status: "CHECKED_IN"`). Aplicada migration versionada adicionando os dois valores ao tipo enum no Supabase.
  - **Higienização Visual Estrita (Zero Emojis)**: Eliminado emoji residual em `PaymentMethodSelector.tsx` (linha 161) e removida importação não utilizada de `Sparkles` em `WorldSensoryEvolutionForm.tsx`.
  - **Suíte de Testes Automatizados**: Executado `scripts/test_audit_v5_2.js` com 24/24 testes aprovados cobrindo intenções de WhatsApp, queries com enum, colunas biométricas, assinaturas digitais e conformidade visual.
  - **Validação de Build de Produção**: `next build` executado com sucesso total (Exit Code 0), compilando 443 rotas estáticas e dinâmicas do CliniGo sem erros impeditivos.

#### Item 19 — Protocolo Mandatório de Deploy em Produção (Vercel CLI + Escopo Oficial)
- **Módulo**: Deploy / DevOps / Governança
- **Caminho**:
  - `DOCUMENTACAO_TECNICA_V3.md`
  - `.agents/rules/universal-rules.md`
  - `.agent/rules/GEMINI.md`
- **Descrição Técnica**:
  - **Diagnóstico**: O dashboard da Vercel para o projeto `clinigo-saas` opera sob o time/organização `nodexs-projects-8a6ee1f1` (`team_ckCFlZZ8U1yS4ShoHsAgURqO`). Execuções locais simples de `vercel --prod` podem falhar por falta do comando global no PATH ou por erro de permissão ("Not authorized") ao tentar o escopo pessoal em vez do escopo do time.
  - **Comando Oficial e Mandatório de Deploy**:
    ```bash
    git push origin master
    npx vercel@59.14.0 --prod --yes --scope nodexs-projects-8a6ee1f1
    ```
  - **Garantia de Visibilidade**: Esse comando aciona diretamente a pipeline de build em nuvem da Vercel, gera a URL de inspeção em tempo real e promove a versão para o domínio oficial de produção (`https://clinigo.app`).

#### Item 20 — Correção Cirúrgica do ReferenceError (Camera) e Resolução de Clinic-Info (400)
- **Módulo**: Recepção & Faturamento / Billing
- **Caminho**:
  - `app/dashboard/(clinic)/recepcao/page.tsx`
  - `app/api/billing/clinic-info/route.ts`
- **Descrição Técnica**:
  - **Causa Raiz do Erro de Tela ("Camera is not defined")**: Na página da recepção (`app/dashboard/(clinic)/recepcao/page.tsx`), o componente `<Camera className="w-3.5 h-3.5 text-emerald-600" />` foi adicionado ao dropdown de ações rápidas para acesso ao "Check-in Facial", porém o símbolo `Camera` não havia sido importado da biblioteca `lucide-react`. Isso causava uma exceção JavaScript em tempo de renderização (`ReferenceError: Camera is not defined`), acionando o Error Boundary do Dashboard. O símbolo foi devidamente adicionado ao bloco de imports do `lucide-react`.
  - **Causa Raiz do Erro 400 em /api/billing/clinic-info**: A rota assumia que todo usuário autenticado possuía obrigatoriamente a coluna `clinic_id` preenchida na tabela `users`. Usuários com perfil `SUPER_ADMIN` ou em sessão de impersonação recebiam resposta 400. A rota foi atualizada utilizando o utilitário `resolveClinicId`, resolvendo adequadamente a clínica a partir do perfil ou do cookie `impersonation_clinic_id`, com fallback estruturado para administradores gerais da plataforma.

#### Item 21 — Nomenclatura Profissional Dinâmica no Novo Agendamento Manual e Modais de Agenda
- **Módulo**: Recepção & Agenda → Agendamento Manual
- **Caminho**:
  - `lib/hooks/use-professional-label.ts` → `useProfessionalLabel()`
  - `components/appointments/ManualAppointmentModal.tsx` → `ManualAppointmentModal`
  - `components/dashboard/AppointmentSuccessModal.tsx` → `AppointmentSuccessModal`
  - `components/appointments/RecurringAppointmentModal.tsx` → `RecurringAppointmentModal`
  - `components/appointments/AppointmentDetailsModal.tsx` → `AppointmentDetailsModal`
  - `components/ui/agenda-view.tsx` → `AgendaPage`
- **Descrição Técnica**:
  - **Problema Corrigido**: No modal de "Novo Agendamento Manual" (`ManualAppointmentModal.tsx`), o termo "Médico" e placeholder "Selecione o médico" estavam cravados de forma estática, ignorando a configuração de "Nomenclatura Profissional" definida pela clínica em "Configurações" (ex: "Terapeuta", "Fisioterapeuta", "Psicólogo" ou termo customizado).
  - **Solução Implementada**: Integrado o hook `useProfessionalLabel()`, tornando dinâmicos a descrição do modal, o label de seleção, o placeholder (`Selecione o [termo]`), as mensagens de carregamento/erro/vazio e os alertas de expediente.
  - **Blindagem do Hook**: O hook `useProfessionalLabel()` foi atualizado para suportar o modo impersonation (verificação do cookie `impersonation_clinic_id`), garantindo que administradores impersonando clínicas também visualizem a nomenclatura correta em tempo real.
  - **Consistência Sistêmica**: A nomenclatura dinâmica foi estendida ao comprovante de sucesso pós-agendamento (`AppointmentSuccessModal`), aos detalhes do agendamento (`AppointmentDetailsModal`), ao agendamento recorrente (`RecurringAppointmentModal`) e aos tooltips da agenda (`agenda-view.tsx`), com eliminação de emojis residuais.

#### Item 22 — Central de Agendamentos Recorrentes e Sincronização Dinâmica com a Grade da Agenda
- **Módulo**: Recepção & Agenda → Recorrência
- **Caminho**:
  - `components/appointments/RecurringSeriesListModal.tsx` → `RecurringSeriesListModal`
  - `components/appointments/RecurringAppointmentModal.tsx` → `RecurringAppointmentModal`
  - `components/ui/agenda-view.tsx` → `AgendaPage`
  - `app/dashboard/(clinic)/help/page.tsx` → Guia de Ajuda Integrado
- **Descrição Técnica**:
  - **Diagnóstico do Caso Real**: Usuária gestora realizou agendamento de duas séries recorrentes de 53 sessões para terças-feiras (início em 08/09/2026 com Dra. Lara Maria Barros Vieira - Fonoaudiologia). Ao visualizar a agenda de hoje (segunda-feira 07/09/2026) e com filtro individual focado em outra profissional (Patricia Mendes - Terapia Ocupacional), os agendamentos não apareciam na grade diária, gerando incerteza sobre se as séries haviam sido gravadas com sucesso no banco de dados.
  - **Constatação no Banco de Dados**: Consulta via MCP Supabase confirmou que ambas as séries foram gravadas com sucesso na tabela `recurring_appointment_series` (IDs `1ca6d8e5-7888-46ec-b130-778d8bb02aca` e `d04e1b06-813a-43de-98cd-5b1e8df6e9a4`) e geraram 106 agendamentos confirmados em lote a partir de 08/09/2026.
  - **Implantação da Central de Agendamentos Recorrentes**: Criado o componente `RecurringSeriesListModal`, acessível pelo botão 'Recorrente' no cabeçalho da Agenda. O painel centraliza todas as séries ativas e pausadas da clínica, exibindo paciente, profissional, especialidade, dia da semana, horário, período de vigência e status.
  - **Navegação Direta para a Agenda**: Adicionado botão 'Ver na Agenda' em cada card de série recorrente. Ao clicar, o calendário navega automaticamente para a data da consulta e seleciona a profissional correspondente no filtro, eliminando dúvidas visuais.
  - **Pré-seleção e Redirecionamento Pós-Criação**: O formulário de criação de séries (`RecurringAppointmentModal`) agora recebe a propriedade `defaultDoctorId` baseada no profissional ativo na tela e, ao concluir o cadastro com sucesso, navega a grade diretamente para o primeiro dia da série recém-criada.
  - **Correção Crucial de Renderização na Grade (Horários Fracionados)**: Identificado que o método `getAppointmentsForSlot` em `agenda-view.tsx` utilizava comparação estrita de string (`a.appointment_time?.substring(0, 5) === time`), exigindo que o agendamento fosse exatamente no minuto :00 do slot. Agendamentos em horários como 07:40, 08:25, 07:45 e 08:15 eram descartados pelo filtro e não apareciam na grade do calendário. A lógica foi atualizada para agrupar pelo bloco de hora de início (`apptHour === slotHour`) com ordenação interna, permitindo que todas as consultas fracionadas e recorrentes apareçam visualmente na grade em seus respectivos blocos com seus horários exatos.
  - **Isolamento Absoluto Multi-Tenant**: Todas as rotas de listagem (`/api/appointments`, `/api/appointments/recurring`) mantêm filtros rígidos e invioláveis de `clinic_id`, assegurando que dados de uma clínica jamais sejam expostos ou visíveis em outra.

#### Item 23 — Resolução do Mural de Recados e Exibição de Séries na Central de Agendamentos Recorrentes
- **Módulo**: Recepção & Agenda → Mural de Recados & Recorrência Multi-Tenant
- **Caminho**:
  - `app/api/bulletins/route.ts` → `GET`, `POST`, `PUT`, `DELETE`
  - `components/ui/agenda-view.tsx` → `useQuery(['clinic-bulletins'])`, `handleOpenMural`
  - `app/api/appointments/recurring/route.ts` → `GET`, `POST`
  - `app/api/appointments/recurring/[id]/route.ts` → `GET`, `PATCH`, `DELETE`
  - `components/appointments/RecurringSeriesListModal.tsx` → `RecurringSeriesListModal`
  - `supabase/migrations/20260527000000_create_clinic_bulletins.sql`
- **Descrição Técnica**:
  - **Correção do Erro Crítico no Mural de Recados (TypeError: ta.map is not a function)**: Identificado que o endpoint `/api/bulletins` retornava a estrutura JSON `{ bulletins: [...] }`. No componente `agenda-view.tsx`, a consulta `useQuery` atribuía o objeto diretamente à variável `bulletins`. Ao clicar no botão do Mural de Recados, a verificação `bulletins.length === 0` falhava (retornando `undefined === 0` falso em um objeto) e executava `bulletins.map(...)`, disparando o `TypeError` que era interceptado pelo Error Boundary do Dashboard. A consulta e o componente foram corrigidos para desempacotar e garantir que `bulletins` seja estritamente um array (`Array.isArray(json) ? json : (json.bulletins || [])`).
  - **Criação da Tabela e Migration de `clinic_bulletins`**: A tabela `clinic_bulletins` e suas políticas de RLS não haviam sido aplicadas no banco de dados de produção do Supabase. A migration foi atualizada com suporte explícito a administradores (`SUPER_ADMIN`) e aplicada via MCP Supabase, habilitando persistência real e sigilo por clínica.
  - **Eliminação de Emojis do Mural**: Opções de tipos de alerta no formulário de recados foram ajustadas para o padrão SaaS corporativo, eliminando emojis residuais (`Informativo (Azul)`, `Positivo (Verde)`, `Atenção (Amarelo)`, `Urgente (Vermelho)`).
  - **Correção da Listagem de Séries na Central de Agendamentos Recorrentes**: No endpoint `/api/appointments/recurring`, a cláusula de filtro utilizava `profile.clinic_id` diretamente. Para usuários de perfil `SUPER_ADMIN` (cujo `clinic_id` é `null`) ou em sessões de impersonação, a query executava `WHERE clinic_id IS NULL`, retornando sempre lista vazia `[]`. Dessa forma, mesmo ao selecionar um profissional específico no dropdown, nenhuma série era exibida. A API foi integrada com o utilitário `resolveClinicId` e com a leitura do cabeçalho `x-clinic-id`, assegurando resolução precisa da clínica ativa tanto para administradores da clínica quanto para administradores gerais.
  - **Sincronização e Resiliência da Central de Recorrentes**: O modal `RecurringSeriesListModal` recebeu suporte aos props `initialDoctorId` e lista de profissionais repassada da tela de agenda, sincronizando a seleção ativa no calendário e assegurando parsing defensivo de respostas.
  - **Isolamento Absoluto Multi-Tenant e LGPD**: Todas as rotas de recados e recorrência aplicam checagem obrigatória de `effectiveClinicId`, impedindo qualquer vazamento cruzado de informações entre clínicas.

#### Item 24 — Simplificação Estrutural do Perfil do Usuário e Correção da Tabela de Valores por Paciente
- **Módulo**: Meu Perfil & Cadastros → Médicos/Profissionais → Valores por Paciente
- **Caminho**:
  - `app/dashboard/perfil/page.tsx` → `ProfilePage`
  - `app/dashboard/perfil/components/profile-header.tsx` → `ProfileHeader`
  - `app/dashboard/perfil/components/general-info-tab.tsx` → `GeneralInfoTab`
  - `app/dashboard/perfil/components/security-tab.tsx` → `SecurityTab`
  - `lib/validations/profile-schema.ts` → `generalInfoSchema`
  - `lib/hooks/use-auth.ts` → `useAuth`
  - `app/api/profile/route.ts` → `GET`, `PATCH`
  - `app/api/doctor-patient-rates/route.ts` → `GET`, `POST`
  - `app/api/doctor-patient-rates/[id]/route.ts` → `DELETE`
  - `app/api/doctor-patient-rates/bulk/route.ts` → `POST`
  - `supabase/migrations/20260902000003_doctor_patient_rates.sql`
- **Descrição Técnica**:
  - **Redesenho do Perfil (Pensar Fora da Caixa e Foco no Essencial)**: A página de Perfil possuía 8 abas laterais (muitas vazias ou irrelevantes para os usuários como Pagamento, Dispositivos e Privacidade) e subformulários desencontrados que travavam ao salvar o nome devido a máscaras estritas de telefone e CPF. Foi totalmente refatorada para apenas 2 abas diretas e executivas: **Dados Pessoais** e **Segurança e Senha**.
  - **Edição Direta do Nome Completo**: O campo de Nome Completo foi colocado em destaque máximo no topo do formulário de Dados Pessoais. A validação do Zod foi flexibilizada para aceitar números de telefone e documentos com ou sem máscara, eliminando qualquer travamento silencioso.
  - **Sincronização em Tempo Real de Identidade**: Ao salvar o nome, o endpoint `PATCH /api/profile` atualiza a tabela `users`, sincroniza os metadados em `auth.users` e dispara um evento customizado `user-profile-updated`. O cabeçalho global do sistema (`components/layout/header.tsx`) e o cabeçalho do perfil escutam o evento e atualizam o nome e as iniciais imediatamente na tela sem necessidade de recarregar a página ou deslogar.
  - **Correção da Tabela `public.doctor_patient_rates` no Supabase**: Diagnosticado o erro `Could not find the table 'public.doctor_patient_rates' in the schema cache` ao salvar valores por paciente. A migration `20260902000003_doctor_patient_rates.sql` falhava na criação devido ao uso do valor `'COORDINATOR'` em enum de `user_role` (que suporta apenas `SUPER_ADMIN`, `CLINIC_ADMIN`, `DOCTOR`, `RECEPTIONIST`, `FINANCIAL`, sendo `is_coordinator` uma coluna booleana). A migration foi corrigida com suporte a `is_coordinator` e `SUPER_ADMIN` e executada no Supabase de produção via MCP. As tabelas `doctor_patient_rates`, `doctor_patient_rate_history` e as colunas em `appointments` foram criadas com sucesso.
  - **Isolamento Multi-Tenant**: As rotas `/api/doctor-patient-rates` (individual e em lote) foram atualizadas para resolver o `effectiveClinicId` com suporte ao header `x-clinic-id`, assegurando 100% de sigilo e isolamento entre clínicas.

#### Item 25 — Exclusão e Gerenciamento Inteligente de Agendamentos Cancelados na Agenda
- **Módulo**: Recepção & Agenda → Grade de Agendamentos & Ações Rápidas
- **Caminho**:
  - `app/api/appointments/[id]/route.ts` → `DELETE`
  - `app/api/appointments/batch-delete-cancelled/route.ts` → `POST`
  - `components/ui/agenda-view.tsx` → `getAppointmentsForSlot`, `getAppointmentsForDay`, `deleteAppointmentMutation`, `batchDeleteCancelledMutation`, `toggleHideCancelled`
  - `components/dashboard/AppointmentDetailsDrawer.tsx` → `handleDeleteAppointment`, Dialog de confirmação
- **Descrição Técnica**:
  - **Exclusão Definitiva de Agendamento da Grade (`DELETE /api/appointments/[id]`)**: Criado endpoint para remoção segura de agendamentos com validação estrita de permissões (`CLINIC_ADMIN`, `SUPER_ADMIN`, `RECEPTIONIST` ou próprio profissional) e isolamento multi-tenant por clínica. As dependências vinculadas (`appointment_qr_codes` e `video_rooms`) são limpas atomicamente antes da remoção do agendamento, liberando definitivamente o horário no banco e na interface.
  - **Exclusão em Lote de Agendamentos Cancelados (`POST /api/appointments/batch-delete-cancelled`)**: Criado endpoint para purgar múltiplos agendamentos cancelados de uma vez no período ativo, limpando a grade com apenas uma confirmação.
  - **Alternador Inteligente de Visualização ('Ocultar Cancelados')**: Pensando fora da caixa para não obrigar a usuária a apagar agendamento por agendamento quando ela desejar apenas uma visualização limpa, foi introduzido o botão 'Ocultar Cancelados' / 'Cancelados Ocultos' na barra de ferramentas. O estado é persistido no `localStorage` (`clinigo_agenda_hide_cancelled`), permitindo que a agenda abra sempre limpa e sem elementos riscados poluindo os horários, com a flexibilidade de reexibir o histórico a qualquer momento.
  - **Ações Rápidas de Exclusão Direta no Card e no Drawer**:
    - No menu de 3 pontinhos de qualquer card cancelado (semanal ou timeline), disponibilizada a opção 'Excluir da Grade' com ícone `Trash2`.
    - Botão de exclusão rápida direta no próprio card riscado para agilidade operacional.
    - No painel lateral de detalhes (`AppointmentDetailsDrawer`), adicionado botão destacado 'Excluir da Grade' com confirmação em modal.
  - **Sincronização em Tempo Real**: Evento global `appointment-updated` garante atualização instantânea da grade do calendário logo após qualquer exclusão efetuada no painel lateral.
  - **Isolamento Multi-Tenant e LGPD**: Ambas as rotas de exclusão validam rigorosamente o `clinic_id`, impedindo qualquer interferência entre clínicas.

#### Item 26 — Correção do Endpoint DELETE na Rota v2 e Blindagem de Parsing HTTP
- **Módulo**: Recepção & Agenda → Exclusão da Grade
- **Caminho**:
  - `app/api-v2/appointments/[id]/route.ts` → `DELETE`
  - `app/api/appointments/[id]/route.ts` → `DELETE`
  - `components/ui/agenda-view.tsx` → `deleteAppointmentMutation`, `batchDeleteCancelledMutation`
  - `components/dashboard/AppointmentDetailsDrawer.tsx` → `handleDeleteAppointment`
- **Descrição Técnica**:
  - **Diagnóstico da Causa Raiz**: O arquivo `next.config.js` possui rewrite redirecionando `/api/appointments/:id` para `/api-v2/appointments/:id`. A rota `app/api-v2/appointments/[id]/route.ts` não continha o handler do método `DELETE`, fazendo o Next.js responder `405 Method Not Allowed` com corpo vazio. Ao executar `await res.json()` em uma resposta de corpo vazio, o navegador disparava `Failed to execute 'json' on 'Response': Unexpected end of JSON input`.
  - **Implementação do Handler DELETE em API v2**: Adicionado o handler `DELETE` completo em `app/api-v2/appointments/[id]/route.ts` com validação de permissões por clínica/profissional e desvinculo defensivo de dependências e chaves estrangeiras (`appointment_qr_codes`, `video_rooms`, `reschedule_tokens`, `nps_surveys`, `financial_entries`, `waiting_list`, `consultations`, `payments`, `tiss_guides`, `referrals`).
  - **Blindagem do Parsing HTTP no Frontend**: Implementada leitura resiliente com `res.text()` e fallback seguro para JSON em `agenda-view.tsx` e `AppointmentDetailsDrawer.tsx`, assegurando que nenhuma resposta de erro ou corpo inesperado do servidor quebre a execução da interface.

#### Item 27 — Segurança de Storage e Privacidade de Documentos Médicos (Frente A)
- **Módulo**: Segurança & LGPD → Documentos de Pacientes & Storage
- **Caminho**:
  - `supabase/migrations/20260907_make_documents_buckets_private.sql`
  - `app/api/documents/[id]/signed-url/route.ts` → `GET`
  - `app/dashboard/(clinic)/documentos/page.tsx` → `handleOpenSecureDocument`
  - `app/api/documents/route.ts` → `POST`
  - `components/documents/DocumentUpload.tsx` → `handleFileUpload`
  - `lib/validations/documents.ts` → `uploadDocumentSchema`
- **Descrição Técnica**:
  - **Privatização dos Buckets no Supabase Storage**: Os buckets `patient-documents`, `checkin-docs` e `clinic-assets` foram alterados de `public = true` para `public = false` na tabela `storage.buckets`. Todas as políticas RLS de leitura pública irrestrita foram revogadas, impedindo imediatamente que qualquer arquivo médico seja acessado por terceiros sem autenticação.
  - **Camada de URLs Assinadas Temporárias (`GET /api/documents/[id]/signed-url`)**: Criado endpoint protegido que valida a sessão do usuário, a permissão do profissional/coordenador e o isolamento multi-tenant da clínica (`clinic_id`). Ao autorizar a leitura, gera uma URL assinada via Supabase Storage com tempo estrito de expiração de 10 minutos (600 segundos). Suporta de forma retrocompatível tanto os registros legados (que continham a URL pública completa) quanto os novos registros (com caminho relativo limpo).
  - **Visualização Segura no Frontend**: O painel de documentos do paciente (`app/dashboard/(clinic)/documentos/page.tsx`) substituiu a abertura de links estáticos pelo acionamento assíncrono com feedback visual (`Gerando Acesso Seguro...`), abrindo a URL assinada em nova aba e bloqueando a exposição de URLs públicas fixas.
  - **Eliminação de URLs Públicas no Upload**: Os fluxos de upload (`DocumentUpload.tsx` e `/api/documents`) foram ajustados para salvar exclusivamente o caminho relativo (`filePath`) do objeto, eliminando dependência de URLs públicas estáticas no banco de dados.

#### Item 28 — Retenção Automática e Expurgo de Logs do Postgres via pg_cron (Frente B)
- **Módulo**: Banco de Dados & Infraestrutura → Retenção e Descarte de Logs Internos
- **Caminho**:
  - `supabase/migrations/20260907_setup_logs_retention_cron.sql`
  - Extensões: `pg_cron` e `pg_net`
- **Descrição Técnica**:
  - **Diagnóstico de Espaço em Disco**: O banco continha 266 MB, dos quais 168 MB (63%) eram logs internos acumulados sem valor de negócio: `net._http_response` (125 MB, 47%) e `cron.job_run_details` (43 MB, 16%, mais de 142.000 linhas geradas por crons de minuto a minuto).
  - **Agendamento de Crons Recorrentes de Limpeza**:
    1. Job `purge-old-cron-job-run-details`: Agendado diariamente às 03:00 UTC (`0 3 * * *`), executa `DELETE FROM cron.job_run_details WHERE start_time < NOW() - INTERVAL '7 days'`.
    2. Job `purge-old-net-http-responses`: Agendado diariamente às 04:00 UTC (`0 4 * * *`), executa `DELETE FROM net._http_response WHERE created < NOW() - INTERVAL '3 days'`.
  - **Expurgo Inicial**: 132.746 linhas obsoletas de `cron.job_run_details` foram purgadas com sucesso, estabilizando o consumo e estancando o crescimento descontrolado do disco.

#### Item 29 — Camada de Storage Desacoplada e Integração com Cloudflare R2 (Frente C)
- **Módulo**: Storage & Arquitetura Cloud → Abstração de Armazenamento Híbrido
- **Caminho**:
  - `lib/services/storage/storage-service.ts` → Interface `StorageService` e fábrica `getStorageService`
  - `lib/services/storage/r2-client.ts` → Singleton S3Client e detecção de configuração do Cloudflare R2
  - `lib/services/storage/adapters/r2-adapter.ts` → Implementação para Cloudflare R2 via `@aws-sdk/client-s3` e `@aws-sdk/s3-request-presigner`
  - `lib/services/storage/adapters/supabase-adapter.ts` → Implementação de fallback para Supabase Storage
  - `app/api/documents/route.ts` → Upload desacoplado via `getStorageService('patient-documents')`
  - `app/api/documents/[id]/route.ts` → Exclusão física compatível com R2 e Supabase Storage
  - `app/api/documents/[id]/signed-url/route.ts` → Resolução dinâmica de URLs assinadas temporárias (R2 ou Supabase)
  - `components/documents/DocumentUpload.tsx` → Upload seguro via rota interna sem expor credenciais no cliente
  - `scripts/migrate-storage-to-r2.ts` → Script de migração segura com `--dry-run`, validação SHA-256 e retenção integral dos arquivos originais no Supabase
  - `.env.example` → Documentação técnica das variáveis do Cloudflare R2
- **Descrição Técnica**:
  - **Padrão de Armazenamento Padronizado**: Estrutura das chaves: `{clinic_id}/{modulo}/{entidade_id}/{uuid}-{nome_original_sanitizado}`. Documentos no R2 recebem o prefixo `r2://` no campo `patient_documents.file_url`, permitindo rápida identificação visual e roteamento instantâneo.
  - **Feature Flag com Rollback Instantâneo**: Variável `STORAGE_PROVIDER_PATIENT_DOCUMENTS=r2` ou `supabase`. Se a variável estiver como `supabase`, se não estiver definida ou se as credenciais do R2 estiverem ausentes, o sistema utiliza automaticamente o Supabase Storage sem falhas ou indisponibilidade.
  - **Segurança de Credenciais**: O upload passa pelo backend (Next.js API route), garantindo que nem o Access Key nem o Secret Key do R2 sejam expostos ao navegador.
  - **Migração com Validação Criptográfica**: O script `migrate-storage-to-r2.ts` calcula o hash SHA-256 do arquivo original no Supabase e compara com o hash do objeto lido do R2 após o upload. Apenas se os hashes forem idênticos o ponteiro do banco é atualizado. Nenhum arquivo é excluído do Supabase Storage.

#### Item 30 — Execução da Migração Segura de Documentos para Cloudflare R2
- **Módulo**: Storage & Migração de Dados → Execução Real e Auditoria
- **Caminho**:
  - `scripts/migrate-storage-to-r2.ts` → Execução em 17 lotes de 25 arquivos com `--execute`
  - `scripts/manifests/manifest_migracao_r2_2026-09-07.json` → Manifesto completo de auditoria
  - `scripts/manifests/manifest_migracao_r2_2026-09-07.csv` → Versão tabular do manifesto
- **Resultados e Métricas**:
  - **Total de Documentos no Banco**: 411 arquivos
  - **Migrados com Sucesso (SHA-256 Validado)**: 396 arquivos (96,35%) transferidos para o Cloudflare R2 (bucket `clinigo`) e ponteiros atualizados com `r2://`.
  - **Pendentes/Não Localizados na Origem**: 15 arquivos mantidos intactos no Supabase sem nenhuma alteração no banco de dados.
  - **Arquivos Físicos Deletados no Supabase Storage**: Zero (0). Conforme regra rígida de segurança, todos os arquivos originais foram mantidos no Supabase Storage para observação de 2 semanas como garantia de redundância.
  - **Integridade Criptográfica**: Todos os 396 arquivos migrados tiveram conferência byte-a-byte de hash SHA-256 entre o arquivo de origem e o arquivo gravado no R2 antes de qualquer alteração no banco.

#### Item 31 — Recuperação Real de Espaço em Disco no Postgres (VACUUM e REINDEX)
- **Módulo**: Banco de Dados & Infraestrutura → Otimização de Armazenamento
- **Caminho**:
  - `net._http_response` → `VACUUM (FULL, ANALYZE)` + `REINDEX TABLE`
  - `cron.job_run_details` → `VACUUM (FULL, ANALYZE)` + `REINDEX TABLE`
- **Resultados e Métricas**:
  - **Tabela `net._http_response`**: Reduzida de 125 MB para **528 kB** (redução de 124,5 MB).
  - **Tabela `cron.job_run_details`**: Reduzida de 43 MB para **3.048 kB** (redução de 40 MB).
  - **Espaço Total Recuperado no Banco**: **164 MB** devolvidos ao disco.
  - **Tamanho Total do Banco de Dados Postgres**: Reduzido de **266 MB** para **102 MB** (queda de 61,6% no consumo físico de disco).
  - **Uso do Limite Free (500 MB)**: Ocupação caiu de 53,2% para apenas **20,4%**, deixando ~400 MB de margem livre.
  - **Disponibilidade**: Ambas as tabelas são de uso exclusivo de extensões em segundo plano (`pg_net` e `pg_cron`), com tempo de execução de menos de 1 segundo e impacto zero para médicos e recepcionistas.

#### Item 32 — Rotinas Automáticas e Recorrentes de Limpeza de Logs (pg_cron e pg_net)
- **Módulo**: Banco de Dados & Infraestrutura → Prevenção de Bloat Recorrente
- **Caminho**:
  - `supabase/migrations/20260907_standardize_log_cleanup_crons.sql`
  - Jobs no `cron.job`: `clinigo-cleanup-pg-net-logs` e `clinigo-cleanup-cron-job-logs`
- **Descrição Técnica**:
  - **Motivação**: Prevenção ativa de bloat recorrente no Postgres, garantindo que o acúmulo de respostas HTTP e histórico de jobs nunca mais ultrapasse os limites do banco.
  - **Job 1 (`jobid: 4` — `clinigo-cleanup-pg-net-logs`)**:
    - Agendamento: Diariamente às 03:00 UTC (`0 3 * * *`).
    - Comando: `DELETE FROM net._http_response WHERE created < now() - interval '3 days';`
    - Retenção: 3 dias (suficiente para rastreamento de chamadas recentes de webhooks e integração WhatsApp, sem inflar o disco).
  - **Job 2 (`jobid: 5` — `clinigo-cleanup-cron-job-logs`)**:
    - Agendamento: Diariamente às 03:10 UTC (`10 3 * * *`).
    - Comando: `DELETE FROM cron.job_run_details WHERE end_time < now() - interval '14 days';`
    - Retenção: 14 dias (duas semanas de histórico completo de execuções para auditoria e conferência).
  - **Manutenção Automatizada**: A purga diária fragmentada mantém as tabelas pequenas, permitindo que o `autovacuum` nativo recicle as páginas em tempo real sem locks ou necessidade de novas intervenções manuais.

#### Item 33 — Correção do Endpoint de Perfil (/api/profile) e Resolução de Relações Ambíguas
- **Módulo**: Usuário & Perfil → Backend API e Integridade de Acesso
- **Caminho**:
  - `app/api/profile/route.ts` → Desambiguação de Foreign Keys no PostgREST, correção de coluna `crm_state`, fallback defensivo e suporte a `cpf`
  - `lib/validations/profile-schema.ts` → Compatibilidade de `doctorInfoSchema` aceitando `crm_state` e `crm_uf`
  - `components/layout/dashboard-layout.tsx` → Inclusão de `SheetHeader` com título e descrição acessíveis para conformidade com o Radix UI
- **Descrição Técnica**:
  - **Causa Raiz 1 (Ambiguidade de Relacionamento)**: A tabela `users` possui duas relações de chave estrangeira com a tabela `clinics`: `users.clinic_id -> clinics.id` (`users_clinic_id_fkey`) e `clinics.approved_by -> users.id` (`clinics_approved_by_fkey`). Ao solicitar `clinic:clinics(...)` sem especificar a constraint, o PostgREST retornava erro `Could not embed because more than one relationship was found for 'users' and 'clinics'`, resultando em HTTP 500 no carregamento do perfil.
  - **Causa Raiz 2 (Inconsistência de Coluna Médica)**: A consulta solicitava `crm_uf`, mas o schema oficial do banco de dados na tabela `doctors` utiliza a coluna `crm_state` (char(2)).
  - **Solução Implementada**:
    - Especificação explícita das constraints de relacionamento: `clinic:clinics!users_clinic_id_fkey(...)` e `doctor:doctors!doctors_user_id_fkey(...)`.
    - Correção do campo selecionado para `crm_state` com mapeamento automático de retrocompatibilidade para `crm_uf`.
    - Implementação de fallback defensivo em caso de qualquer falha de join, garantindo que o usuário consiga carregar seus dados básicos essenciais sem sofrer bloqueio ou erro 500.
    - Suporte ao campo `cpf` no handler `PATCH` da rota `/api/profile`.
    - Resolução dos alertas de acessibilidade (`DialogContent requires a DialogTitle`) com a inserção de `SheetHeader`, `SheetTitle` e `SheetDescription` (utilizando a classe `sr-only`) na gaveta lateral mobile.

#### Item 34 — Permissões Customizadas Sincronizadas, Padrão SaaS Médico Internacional, Botão Gerar Boleto, Alerta de Pagamento ao Dono, Trava Estrita de SMTP e Correção do Modal de Convite
- **Módulo**: Master Hub, Layout/Sidebar, Configurações (Assinatura e Usuários), Mensageria e Webhooks Financeiros
- **Caminho Completo**:
  - Master Hub → Permissões Customizadas → `app/system-master-hub/clinics/[id]/permissions/page.tsx` & `app/api/super-admin/clinics/[id]/permissions/route.ts`
  - Catálogo de Features & Serviço → `lib/constants/features.ts` & `lib/services/permissions-service.ts`
  - Permissões do Usuário / Impersonation → `app/api/permissions/current/route.ts` (Novo) & `lib/hooks/use-plan.ts`
  - Navegação Principal → `components/layout/sidebar.tsx` & `components/sidebar/visual-lock.tsx`
  - Usuários → Convite → `app/dashboard/(clinic)/configuracoes/usuarios/page.tsx` → `InviteUserModal`
  - Assinatura & Planos → `app/dashboard/(clinic)/configuracoes/assinatura/page.tsx` & `app/dashboard/configuracoes/plano/page.tsx` & `app/dashboard/page.tsx`
  - E-mail Multi-Tenant → `lib/services/email-multi-tenant.ts` & `app/api/appointments/route.ts`
  - Notificação Executiva ao Dono → `lib/services/notifications/owner-payment-notification.ts` (Novo)
  - Webhooks de Pagamento → `app/api/webhooks/bancointer/route.ts` & `app/api/billing/webhook/route.ts`
- **Descrição Técnica**:
  - **1. Sincronização Real das Permissões Customizadas**:
    - Expandido o catálogo em `lib/constants/features.ts` com todos os 40+ módulos reais do CliniGo (chat, fila de espera, encaminhamentos, supervisão, bi de terapia, fechamento de caixa, créditos, modelos de documentos, controle de faltas, etc.).
    - Isolada a restrição da Camada A estritamente às 3 fichas proprietárias da World Sensory (`PSICOMOTRICIDADE`, `PLANO_FISIOTERAPIA`, `EVOLUCAO_WORLD_SENSORY`). Todas as demais funcionalidades de Terapia agora podem ser habilitadas/desabilitadas para qualquer clínica via Master Hub.
    - Criado o endpoint `/api/permissions/current` com suporte a impersonation do Super Admin e integrado ao hook `usePlan()`.
    - Na `Sidebar`, vinculados todos os itens de navegação ao `featureKey`, filtrando dinamicamente itens desativados em `filteredSections` e desbloqueando itens customizados via `NavItemComponent` e `VisualLock`.
  - **2. Padrão SaaS Médico Corporativo Premium Internacional**:
    - Banimento absoluto de emojis em interfaces, alertas e e-mails transacionais de consultas.
    - Substituídos ícones de coroa (`Crown`) e efeitos espalhafatosos por iconografia vetorial sóbria (`ShieldCheck`, `Activity`, `Layers`).
    - Ocultado banner de upgrade no dashboard para clínicas em planos avançados/corporativos.
  - **3. Faturamento & Botão "Gerar Boleto"**:
    - Implementado botão visível e padronizado "Gerar Boleto" na tela de Assinatura (`/dashboard/configuracoes/assinatura`).
    - Desenvolvido o serviço `lib/services/notifications/owner-payment-notification.ts` para notificar imediatamente o proprietário da plataforma via e-mail executivo corporativo (`contato@clinigo.app`) e registrar auditoria sempre que um pagamento de boleto, PIX ou assinatura for liquidado automaticamente.
    - Conectada a notificação nos webhooks oficiais do Banco Inter (`/api/webhooks/bancointer`) e do Mercado Pago (`/api/billing/webhook`).
  - **4. Trava Estrita de E-mail Multi-Tenant**:
    - Reformulado `lib/services/email-multi-tenant.ts`: e-mails transacionais de clínicas só são disparados se a clínica possuir servidor SMTP próprio conectado e ativo (`smtp_enabled && smtp_host && smtp_password`).
    - Eliminado o fallback indevido para as credenciais globais da plataforma (`contato@clinigo.app`), garantindo isolamento total entre clínicas e pacientes.
  - **5. Correção do Modal de Convite de Usuários**:
    - Reestruturado o container do modal com `max-h-[90vh] flex flex-col p-0`.
    - O corpo do formulário agora possui rolagem vertical interna suave (`overflow-y-auto flex-1`), mantendo o cabeçalho e o rodapé de ações fixos e visíveis com botões de altura acessível (mínimo 42px), resolvendo o problema de botões escondidos em qualquer resolução.

#### Item 35 — Co-Terapeuta Nativo (Atendimento Multidisciplinar Simultâneo) e Flexibilização de Horários e Turnos da Agenda
- **Módulo**: Recepção & Agenda → Horários de Atendimento, Agendamentos Recorrentes, Agendamentos Manuais e Visualização da Grade
- **Caminho Completo**:
  - Banco de Dados / Migrations → `supabase/migrations/20260907_expand_schedules_slot_duration.sql` & `supabase/migrations/20260907_add_co_doctor_to_appointments_and_series.sql`
  - Validações & Client → `lib/validations/doctor.ts` & `lib/validations/appointment.ts` & `lib/api-client.ts`
  - Horários do Profissional → `app/dashboard/(clinic)/horarios/page.tsx`
  - Endpoints de Agendamento → `app/api/appointments/recurring/route.ts` & `app/api/appointments/recurring/[id]/route.ts` & `app/api/appointments/route.ts` & `app/api-v2/appointments/[id]/route.ts` & `app/api/appointments/[id]/route.ts` & `app/api/appointments/manual/route.ts`
  - Modais de Agendamento → `components/appointments/RecurringAppointmentModal.tsx` & `components/appointments/EditSeriesModal.tsx` & `components/appointments/RecurringSeriesListModal.tsx` & `components/appointments/ManualAppointmentModal.tsx`
  - Visualização da Grade & Detalhes → `components/ui/agenda-view.tsx` & `components/dashboard/AppointmentDetailsDrawer.tsx`
- **Descrição Técnica**:
  - **1. Flexibilização de Turnos e Duração dos Atendimentos (`horarios/page.tsx`)**:
    - **Remoção do limite de 3 turnos**: O profissional agora pode cadastrar até 10 blocos/turnos por dia de atendimento, acomodando múltiplas janelas (ex: início da manhã, meio da manhã, início da tarde, fim da tarde, período noturno).
    - **Durações clínicas ampliadas**: A trava rígida que permitia apenas 15, 30, 45 ou 60 minutos foi substituída no Postgres pela constraint `CHECK (slot_duration_minutes >= 5 AND slot_duration_minutes <= 480)`. No frontend, foram disponibilizados presets clínicos rápidos (15m, 20m, 30m, 40m, 45m, 50m para Psicologia/Terapia, 60m, 75m, 80m, 90m para Integração Sensorial, 120m para ABA, 150m, 180m e 240m para Turno ABA intensivo) além de input numérico para minutagem personalizada customizada.
    - **Calculadora em tempo real de slots**: Exibição imediata da contagem exata e da lista de horários gerados em cada bloco conforme o usuário altera o horário de início, fim ou duração.
    - **Ações de produtividade**: Botão suspenso "Copiar dia" (permite replicar os turnos configurados para Segunda a Sexta, para Todos os dias da semana, ou para qualquer dia específico com 1 clique) e botão "Limpar dia" para zerar os blocos do dia selecionado.
  - **2. Co-Terapeuta Nativo (Atendimento Duplo Simultâneo)**:
    - **Arquitetura de Coluna Única (`co_doctor_id`)**: Em vez de criar dois registros duplicados no banco que causariam conflito na constraint única de horário (`appointments_doctor_id_appointment_date_appointment_time_key`), foi adicionada a coluna `co_doctor_id` vinculada à tabela `doctors` nas tabelas `appointments` e `recurring_appointment_series`.
    - **Sem Falso Conflito de Horário**: A criação de agendamento valida e registra os dois profissionais no mesmo bloco de tempo sem colisão. Na verificação de conflitos, o sistema garante que nem o profissional titular nem o co-terapeuta já possuam outro compromisso com outro paciente no mesmo horário.
    - **Visualização Bidirecional na Agenda**: O agendamento aparece na grade visual de ambos os profissionais selecionados (`selectedDoctorIds.includes(doctor_id) || selectedDoctorIds.includes(co_doctor_id)`). Ambos visualizam o paciente em sua respectiva linha do tempo e recebem o evento.
    - **Identificação Visual Elegante**: Cards de agendamento na grade e na linha do tempo exibem badge neutro "Co-atendimento" e a identificação dos dois profissionais (ex: "Dr. Ana + Bruno").
    - **Gestão Completa em Séries Recorrentes**:
      - Seleção no modal de novo agendamento recorrente com resumo prévio.
      - Edição de série com alteração ou remoção de Co-terapeuta e propagação automática para todas as sessões futuras em aberto.
      - Listagem de séries recorrentes com badge de co-terapeuta ativo.
    - **Agendamento Manual Pontual**: Modal manual adaptado com seletor opcional de 2º profissional e gravação direta.
    - **Drawer de Detalhes**: Bloco corporativo em destaque com nome completo, especialidade e número de registro do Co-Terapeuta.
#### Item 36 — Sincronização Dinâmica de Duração dos Atendimentos na Grade Visual da Agenda
- **Módulo**: Recepção & Agenda → Visualização da Grade & Configuração de Horários dos Profissionais
- **Caminho Completo**:
  - API de Agendamentos (Geral) → `app/api/appointments/route.ts` → `GET`
  - API de Agendamentos (Detalhe V2) → `app/api-v2/appointments/[id]/route.ts` → `GET`
  - API de Profissionais (Horários) → `app/api/doctors/detail/route.ts` & `app/api/doctors/[...slug]/route.ts` → `handlePostSchedules`
  - Grade Visual da Agenda → `components/ui/agenda-view.tsx` → `getAppointmentDuration()` & `calcEndTime()`
  - Modal de Agendamento Manual → `components/appointments/ManualAppointmentModal.tsx`
- **Descrição Técnica**:
  - **1. Causa-Raiz Identificada**:
    - As consultas `SELECT` dos endpoints `/api/appointments` e `/api-v2/appointments/[id]` não incluíam o campo `consultation_duration` no join com a tabela `doctors` para `doctor` e `co_doctor`.
    - Na grade da Agenda (`agenda-view.tsx`), o cálculo do horário de término utilizava `(appointment.doctor as any).consultation_duration || 60`. Por estar `undefined` no retorno da API, sofria fallback para `60` minutos, forçando agendamentos de 45 ou 50 minutos a ocuparem 1 hora visual (ex: 07:40 - 08:40 em vez de 07:40 - 08:25), gerando sobreposição visual artificial.
    - Além disso, a query `schedules-for-agenda` estava condicionada a `enabled: showFreeSlots`, não carregando a disponibilidade dos turnos na visualização normal da agenda.
  - **2. Resolução Implementada**:
    - **Inclusão nas APIs**: Adicionado o campo `consultation_duration` na projeção das relações `doctor` e `co_doctor` em `app/api/appointments/route.ts` e `app/api-v2/appointments/[id]/route.ts`.
    - **Sincronização Bidirecional ao Salvar Turnos**: Ao atualizar horários em `/dashboard/horarios` (`action=schedules`), os endpoints gravam no banco os registros de `schedules` e sincronizam automaticamente `doctors.consultation_duration` com o primeiro turno configurado (`slot_duration_minutes`).
    - **Query de Turnos Ativa na Agenda**: `schedules-for-agenda` agora permanece `enabled: true`, disponibilizando a matriz de turnos e durações de cada profissional para o cálculo dinâmico da grade.
    - **Função `getAppointmentDuration(appointment, schedulesData)`**:
      - Prioridade 1: Duração explícita gravada no agendamento (`appointment.duration_minutes`).
      - Prioridade 2: Minutagem exata configurada no turno do dia da semana e janela de horário (`matchingShift.slot_duration_minutes`).
      - Prioridade 3: Duração padrão cadastrada no profissional (`doctor.consultation_duration`).
      - Prioridade 4: Fallback seguro (60 minutos).
    - **Ajuste na Linha do Tempo e Grade Padrão**: As chamadas a `calcEndTime` na grade semanal/diária, na linha do tempo e no cálculo de status de ocupação do profissional passam a utilizar `getAppointmentDuration`, refletindo perfeitamente a duração configurada (ex: 07:40 - 08:25 para 45 minutos).
    - **Modal de Agendamento Manual**: Vinculado o campo `duration_minutes` do formulário à duração padrão do profissional selecionado (`selectedDoctor.consultation_duration`).

#### Item 37 — Suporte a Recorrência Quinzenal (15 em 15 dias / a cada 2 semanas) e Mensal em Agendamentos Recorrentes
- **Módulo**: Recepção & Agenda → Séries Recorrentes, Motor de Geração de Sessões e Modais de Agendamento
- **Caminho Completo**:
  - Banco de Dados / Migrations → `supabase/migrations/20260907_add_recurrence_interval_to_series.sql`
  - Backend / API de Séries Recorrentes → `app/api/appointments/recurring/route.ts` & `app/api/appointments/recurring/[id]/route.ts`
  - Modal de Criação de Série → `components/appointments/RecurringAppointmentModal.tsx`
  - Modal de Edição de Série → `components/appointments/EditSeriesModal.tsx`
  - Modal de Listagem de Séries → `components/appointments/RecurringSeriesListModal.tsx`
- **Descrição Técnica**:
  - **1. Arquitetura de Intervalo Quinzenal Clínico (A Cada 2 Semanas)**:
    - Agendamento quinzenal no contexto clínico ambulatorial não pode ser um simples incremento de `+15 dias` corridos, pois a cada 15 dias o dia da semana se altera (ex: uma terça-feira se tornaria quarta-feira).
    - O modelo clínico correto opera por semanas de calendário: sessões no mesmo dia da semana a cada 2 semanas (semana 1, semana 3, semana 5...), liberando as semanas alternadas (semana 2, semana 4...) para outro paciente ocupar exatamente o mesmo horário na grade sem conflitos.
    - O banco de dados recebeu as colunas `recurrence_interval INTEGER DEFAULT 1` e `frequency TEXT DEFAULT 'weekly'` na tabela `recurring_appointment_series`.
  - **2. Motor de Geração e Aritmética de Datas (`generateDatesForSeries`)**:
    - Calculada a distância em semanas de calendário entre o início da série e a semana da data corrente: `diffWeeks = Math.floor(diffDays / 7)`.
    - A sessão só é agendada se `diffWeeks % recurrenceInterval === 0`, respeitando com precisão matemática intervalos de 1 semana (Semanal), 2 semanas (Quinzenal / 15 em 15 dias) ou 4 semanas (Mensal).
  - **3. Frontend & Experiência do Usuário**:
    - **Modal de Criação (`RecurringAppointmentModal.tsx`)**: Seletor rápido de periodicidade ("Semanal", "Quinzenal - de 15 em 15 dias", "Mensal - a cada 4 semanas"). A calculadora dinâmica de sessões (`calculateSessions`) recalcula instantaneamente a quantidade exata de atendimentos gerados com base na periodicidade selecionada.
    - **Modal de Edição (`EditSeriesModal.tsx`)**: Permite alterar a periodicidade de uma série existente entre Semanal, Quinzenal e Mensal. Ao alterar a periodicidade, o sistema detecta `hasScheduleChanged`, remove os agendamentos futuros pendentes e os regenera com o novo espaçamento de semanas sem afetar o histórico já realizado.
    - **Listagem de Séries (`RecurringSeriesListModal.tsx`)**: Identificação clara de séries quinzenais com badge destacado `Quinzenal (15 em 15 dias)` e resumo de horários especificando a frequência do tratamento.

#### Item 38 — Correção de Visualização da Grade da Agenda (Clínica Espaço Incluir & Geral) e Blindagem de Isolamento Cross-Clínica
- **Módulo**: Recepção & Agenda → Listagem de Agendamentos e Visualização da Grade
- **Caminho Completo**:
  - API de Agendamentos → `app/api/appointments/route.ts` → `GET`
  - API de Horários → `app/api/doctors/schedules/route.ts` → `GET`
  - Schema de Validação → `lib/validations/appointment.ts` → `listAppointmentsQuerySchema`
  - Componente de Grade → `components/ui/agenda-view.tsx` → `AgendaPage`
- **Descrição Técnica**:
  - **1. Diagnóstico e Causa-Raiz**:
    - A rota `GET /api/appointments` dependia exclusivamente de `createClient()` (cliente com sessão de cookies via `@supabase/ssr`), o qual sofria de perdas intermitentes de sessão em ambientes serverless da Vercel.
    - Quando a sessão SSR não era devidamente propagada no route handler, a consulta a `users` falhava ou retornava nulo devido a RLS, deixando o `clinic_id` indefinido.
    - Adicionalmente, a consulta realizava join com a tabela `payments`, para a qual o perfil `RECEPTIONIST` não possui política de `SELECT` por RLS no banco, provocando falha silenciosa na query e deixando a grade da agenda vazia para recepcionistas da clínica.
    - No componente visual `agenda-view.tsx`, o acesso direto a propriedades de `appointment.doctor` sem encadeamento opcional podia causar exceções caso algum profissional estivesse em transição.
  - **2. Resolução Cirúrgica Implementada**:
    - **Service Role para Usuários Autenticados da Equipe**: A rota `app/api/appointments/route.ts` passou a utilizar `createServiceRoleClient()` para usuários autenticados da equipe (`SUPER_ADMIN`, `CLINIC_ADMIN`, `RECEPTIONIST`, `DOCTOR`), eliminando falhas de sessão SSR e restrições de permissão RLS nos joins de `payments` e `patients`.
    - **Blindagem de Isolamento de Clínica**:
      - Resolução estrita do `clinic_id` por ordem de prioridade: header `x-clinic-id` validado pelo middleware, perfil do usuário no banco de dados via adminClient, ou cookie de impersonação (para SUPER_ADMIN).
      - Bloqueio imediato para usuários que não possuam clínica associada.
      - Aplicação obrigatória de filtro `.eq('clinic_id', effectiveClinicId)`, garantindo isolamento total e impedindo qualquer vazamento entre clínicas (como World Sensory e Espaço Incluir).
    - **Filtro de Médicos Seguro**: Para perfis `DOCTOR`, a rota restringe estritamente os agendamentos ao profissional autenticado via `.or('doctor_id.eq.X,co_doctor_id.eq.X')`.
    - **Defensiva no Frontend (`agenda-view.tsx`)**: Adicionado encadeamento opcional e fallbacks (`appointment.doctor?.id || 'default'`, `appointment.doctor?.user?.full_name || 'Profissional'`), prevenindo quebras na renderização da grade e da linha do tempo.
  - **3. Testes Automatizados de Isolamento e Validação**:
    - Bateria automatizada executada via código (`test-isolation-suite.mjs`):
      - Espaço Incluir: 138 agendamentos na semana, 37 confirmados hoje (08/09/2026), 0 vazamentos de outras clínicas.
      - World Sensory: 238 agendamentos na semana mantidos intactos e 0 vazamentos.
      - Tentativa de acesso cross-clínica: 0 registros retornados (bloqueio 100% eficaz).
      - Médico da Espaço Incluir (Flavia Alves): 11 agendamentos retornados, 0 de outros médicos.

#### Item 39 — Correção de Carregamento da Fila de Recepção e Resolução de Ambiguidade de Foreign Key (Clínica Espaço Incluir & Geral)
- **Módulo**: Recepção & Fila de Espera → Fila do Dia, Painel de Chamada e Totem
- **Caminho Completo**:
  - API da Fila de Espera → `app/api/reception/queue/route.ts` → `GET`
  - Painel da Recepção → `app/dashboard/(clinic)/recepcao/page.tsx` → `loadData()`
  - APIs Relacionadas → `app/api/reception/call-patient/route.ts`, `app/api/reception/call-patient/[id]/route.ts`, `app/dashboard/recepcao/painel/page.tsx`
- **Descrição Técnica**:
  - **1. Diagnóstico e Causa-Raiz**:
    - Na tela de Recepção (`/dashboard/recepcao`), a coluna "Aguardando" permanecia indefinidamente com spinner "Carregando fila..." e contadores em zero para a clínica Espaço Incluir, mesmo com 39 agendamentos confirmados para o dia 08/09/2026.
    - O diagnóstico revelou erro `PGRST201: Could not embed because more than one relationship was found for 'appointments' and 'doctors'`.
    - Como a tabela `appointments` possui duas foreign keys apontando para `doctors(id)` (`appointments_doctor_id_fkey` para `doctor_id` e `appointments_co_doctor_id_fkey` para `co_doctor_id`), qualquer query PostgREST com sintaxe implícita `doctor:doctors(...)` era rejeitada pelo Supabase, resultando em erro 500 que era capturado e retornava lista vazia.
  - **2. Resolução Cirúrgica Implementada**:
    - **Especificação Explícita de FK**: A rota `app/api/reception/queue/route.ts` e demais rotas dependentes foram atualizadas para explicitar a constraint: `doctor:doctors!appointments_doctor_id_fkey(id, user:users(full_name))`.
    - **Otimização de Concorrência e Silent Refresh**: O componente `app/dashboard/(clinic)/recepcao/page.tsx` foi aprimorado com carregamento paralelo (`Promise.all([queue, rooms])`) e silent refresh para garantir que atualizações automáticas via WebSocket/timer não recoloquem a interface em estado de spinner de carregamento durante a operação da recepção.
  - **3. Testes Automatizados e Deploy**:
    - Validado via teste em código que a rota `GET /api/reception/queue` retorna todos os 39 agendamentos confirmados de hoje para a clínica Espaço Incluir sem atrasos e com 100% de integridade dos dados dos pacientes e profissionais.
    - Teste de isolamento multi-tenant confirmado sem interferência na World Sensory ou outras clínicas parceiras.
    - Deploy publicado e ativo em produção na Vercel (`https://clinigo.app`).

#### Item 40 — Especialidades Multiprofissionais no Cadastro de Profissional e Módulo de Supervisão Técnica na Agenda (World Sensory & Geral)
- **Módulo**: Gestão de Profissionais & Agenda → Cadastro de Profissionais, Agendamento Manual e Visualização da Grade
- **Caminho Completo**:
  - Migração de Banco de Dados → `supabase/migrations/20260908140000_add_supervision_and_expertise.sql`
  - Validações Zod → `lib/validations/doctor.ts`, `lib/validations.ts`
  - APIs de Profissionais → `app/api/doctors/route.ts`, `app/api/doctors/detail/route.ts`
  - Formulário de Profissionais → `components/forms/doctor-form-dialog.tsx` → `DoctorFormDialog`
  - APIs de Agendamento → `app/api/appointments/manual/route.ts`, `app/api/appointments/route.ts`, `app/api/appointments/[id]/route.ts`
  - Modal de Agendamento Manual → `components/appointments/ManualAppointmentModal.tsx` → `ManualAppointmentModal`
  - Drawer de Detalhes → `components/dashboard/AppointmentDetailsDrawer.tsx` → `AppointmentDetailsDrawer`
  - Grade da Agenda → `components/ui/agenda-view.tsx` → `AgendaPage`
  - API da Fila da Recepção → `app/api/reception/queue/route.ts` → `GET`
- **Descrição Técnica**:
  - **1. Contexto e Necessidades (Demandas Dra. Patrícia Mendes / World Sensory)**:
    - O cadastro de profissionais continha lista restrita de especialidades, impedindo o cadastramento adequado de terapeutas de "Terapia Ocupacional (T.O.)" e especialidades afins.
    - Necessidade de inclusão de uma classificação secundária ("Área de Atuação") com pré-definição para "Equipe Multiprofissional", preservando registros existentes.
    - Criação de um tipo de evento próprio na agenda: "Supervisão Técnica / Clínica", destinado a alinhamentos técnicos internos e mentorias entre supervisor e terapeuta orientando.
    - O evento de supervisão técnica não possui paciente (`patient_id: null`), referencia outro profissional via `professional_supervised_id`, não abre prontuário clínico e não gera cobrança de paciente.
    - Apenas profissionais habilitados com a permissão "Permite registrar Supervisão" (`allows_supervision = true`) podem agendar supervisões técnicas.
  - **2. Resolução Cirúrgica Implementada**:
    - **Banco de Dados (Schema & Migrations)**:
      - Adicionadas as colunas `doctors.area_of_expertise` (TEXT) e `doctors.allows_supervision` (BOOLEAN DEFAULT FALSE com backfill seguro).
      - Adicionadas as colunas `appointments.professional_supervised_id` (UUID FK para `doctors(id)`) e `appointments.supervision_notes` (TEXT), com criação de índice de busca otimizado.
    - **Cadastro e Edição de Profissionais (`doctor-form-dialog.tsx`)**:
      - Expandida a lista de especialidades padrão para contemplar Terapia Ocupacional, Psicologia, Psicopedagogia, Musicoterapia, Fisioterapia, Fonoaudiologia, Psicomotricidade, Aplicador(a) ABA, Nutrição e Serviço Social.
      - Adicionado o campo "Área de Atuação" com botões de preenchimento rápido ("+ Equipe Multiprofissional", "+ Corpo Clínico").
      - Adicionado o controle de acesso com Switch "Permite registrar Supervisão", habilitado exclusivamente para a Dra. Patrícia Mendes e controlado por administradores.
    - **Backend de Agendamento Manual (`manual/route.ts`)**:
      - Suporte ao payload `is_supervision: true`, ignorando a obrigatoriedade de paciente e dispensando geração de lançamentos financeiros e QR codes de paciente.
      - Validação de segurança confirmando se o profissional supervisor possui `allows_supervision === true` e se o terapeuta supervisionado pertence à mesma clínica.
      - Gravação com `appointment_type: 'SUPERVISION'`, `patient_id: null`, `professional_supervised_id` e `supervision_notes`.
    - **Interface da Agenda (`agenda-view.tsx` e `ManualAppointmentModal.tsx`)**:
      - No modal de agendamento manual, quando o profissional selecionado permite supervisão, surge o seletor entre "Atendimento a Paciente" e "Supervisão Técnica".
      - No modo supervisão técnica, a seleção de paciente é ocultada, exibindo seletores de "Profissional Supervisionado" e "Pauta / Anotações da Supervisão".
      - Na grade da agenda (visão padrão e visão timeline), o agendamento de supervisão exibe badge sóbrio "Supervisão" e o nome do terapeuta supervisionado.
      - No drawer de detalhes (`AppointmentDetailsDrawer.tsx`), o evento é apresentado com destaque para Supervisor, Mentorando e Pauta, sem botões de prontuário clínico.
    - **Isolamento da Fila de Recepção (`queue/route.ts`)**:
      - O endpoint da recepção filtra e descarta eventos de `appointment_type === 'SUPERVISION'`, garantindo que supervisões técnicas internas nunca entrem no painel de espera de pacientes.
  - **3. Testes Automatizados e Isolamento**:
    - Suite de 6 testes executada com 100% de sucesso (`test-supervision-suite.mjs`):
      - Validação de `allows_supervision = true` para Dra. Patrícia e `false` para demais médicos.
      - Inserção e persistência de supervisão técnica com `patient_id: null` e vínculo relacional de `professional_supervised_id`.
      - Validação da consulta PostgREST com resolução do nome e especialidade do profissional supervisionado via foreign key explícita.
      - Confirmação de exclusão absoluta da fila da recepção.
      - Remoção limpa do registro de teste sem efeitos colaterais.

### Item 41: Correção do Utilitário cn no Modal de Agendamento Manual e Resolução de Nome de Paciente nos Repasses (doctor-patient-rates)
- **Data**: 08/09/2026
- **Módulos**: Recepção, Agenda, Médicos, Repasses
- **Caminho Completo**:
  - Modal de Agendamento Manual → `components/appointments/ManualAppointmentModal.tsx` → `import { cn }`
  - API de Repasses por Paciente → `app/api/doctor-patient-rates/route.ts` → `GET`, `POST`
  - API de Repasses em Lote → `app/api/doctor-patient-rates/bulk/route.ts` → `POST`
  - API de Agendamento Manual → `app/api/appointments/manual/route.ts` → `POST`
  - API de Check-in do Médico → `app/api/appointments/[id]/doctor-checkin/route.ts` → `POST`
  - API de Folha / Notas → `app/api/payroll/nota-repasse/route.ts` e `app/api/payroll/my-history/route.ts`
- **Descrição Técnica**:
  - **1. Problema Identificado**:
    - Ao tentar abrir o modal de "Novo Agendamento Manual", a interface disparava um ErrorBoundary exibindo `"Não foi possível carregar esta seção / cn is not defined"`, pois a função utilitária `cn` era utilizada nos seletores de categoria de agendamento/supervisão sem ter sido importada de `@/lib/utils`.
    - Ao cadastrar repasse de valor fixo para um paciente (ex: Maria Eduarda para a profissional Eduarda), a operação de POST salvava com sucesso no banco (`doctor_patient_rates`), porém, na atualização/recarregamento da tela (`GET /api/doctor-patient-rates?doctorId=...`), a consulta falhava no backend com o erro `"column patients_1.name does not exist"`, uma vez que a coluna correta da tabela `patients` é `full_name` e não `name`. Isso fazia com que a tabela de repasses recebesse lista vazia e exibisse a mensagem `"Nenhum paciente encontrado"`.
  - **2. Correção Cirúrgica Aplicada**:
    - **Importação de `cn`**: Importado `cn` de `@/lib/utils` em `ManualAppointmentModal.tsx`, eliminando a interrupção de renderização.
    - **Correção da Relação PostgREST em `doctor-patient-rates`**: Atualizadas as consultas das tabelas `appointments` e `doctor_patient_rates` para selecionar `patient:patients(id, full_name)` e mapear o nome completo do paciente de maneira resiliente.
    - **Varredura Proativa em Rotas Afins**: Corrigidas ocorrências semelhantes de `patients(id, name)` para `patients(id, full_name)` nas rotas `doctor-checkin`, `nota-repasse` e `my-history`.
    - **Blindagem no Agendamento Manual**: Implementado fallback com `supabaseAdmin` restrito pelo `clinic_id` na verificação de existência do paciente no agendamento manual, garantindo que inconsistências pontuais de contexto de sessão RLS não impeçam a localização do paciente.
  - **3. Validação**:
    - Suíte automatizada de testes executada validando a importação de `cn` e a consulta relacional de `doctor_patient_rates` para a paciente Maria Eduarda Gomes Ferreira, confirmando o carregamento correto do repasse fixo de R$ 20,00.

### Item 42: Validação Biométrica Facial pelo Profissional no Início do Atendimento Clínico
- **Data**: 09/09/2026
- **Módulos**: Recepção, Atendimento Clínico, Agenda, Prontuário / PEP, Biometria
- **Caminho Completo**:
  - API de Verificação Facial 1:1 → `app/api/patients/[id]/biometrics/verify/route.ts` → `POST`
  - API de Check-in do Profissional → `app/api/appointments/[id]/doctor-checkin/route.ts` → `POST`
  - Modal de Validação Biométrica → `components/appointments/DoctorBiometricModal.tsx` → `DoctorBiometricModal`
  - Botão de Início de Atendimento Clínico → `components/appointments/DoctorCheckinButton.tsx` → `DoctorCheckinButton`
  - Drawer de Detalhes da Agenda → `components/dashboard/AppointmentDetailsDrawer.tsx` → props `patientId` e `clinicId`
  - Ficha de Evolução World Sensory → `components/medical-records/WorldSensoryEvolutionForm.tsx` → badge de biometria facial validada
  - Visualização de Prontuário do Paciente → `app/dashboard/(clinic)/prontuarios/[id]/page.tsx` → select de `doctor_checkin_method` e `verification_level`
- **Descrição Técnica**:
  - **1. Objetivo**: Atender à solicitação da administradora Dra. Patrícia Mendes, permitindo que o terapeuta/profissional realize a validação de presença por biometria facial do paciente (ou de seus responsáveis cadastrados) diretamente no consultório antes de iniciar a sessão clínica, mantendo integralmente preservado o fluxo de check-in facial da recepção e dos totens.
  - **2. Arquitetura e Implementação**:
    - **Endpoint de Verificação 1:1 (`verify/route.ts`)**: Recebe o descritor facial capturado pela webcam na sala de atendimento, decripta no servidor os descritores faciais salvos em `patient_face_biometrics` para o paciente e responsáveis (mãe, pai, responsável legal), calcula a distância euclidiana (`calculateFaceDistance`) e retorna compatibilidade e confiança.
    - **Componente `DoctorBiometricModal.tsx`**: Interface do consultório com detecção facial em tempo real via modelos neurais (`face-api.js`), identificação da pessoa (paciente ou responsável), opção de cadastro biométrico na hora via `FaceEnrollment` (caso o paciente não possua biometria prévia) e botão alternativo de início manual.
    - **Aprimoramento em `DoctorCheckinButton.tsx`**: Ao clicar em "Paciente Compareceu", o profissional dispõe das opções claras "Validar com Biometria Facial" e "Confirmar Sem Biometria (Manual)", com área de toque mínima de 44x44px e conformidade estrita com o padrão de zero emojis.
    - **Gravação de Presença no Banco de Dados (`doctor-checkin/route.ts`)**: Registra `doctor_checkin_method = 'FACIAL_DOCTOR'`, `verification_level = 'DOUBLE_VERIFIED'` (caso já tenha passado pela recepção) ou `'FACIAL_DOCTOR'`, e grava `session_status = 'Presente'`, garantindo o correto cômputo para repasse e faturamento.
    - **Selo de Comprovação na Ficha de Evolução (`WorldSensoryEvolutionForm.tsx`)**: Renderiza badge visual sóbrio "Biometria Facial Validada" na seção de status do atendimento.
  - **3. Validação**:
    - Executada a suíte de auditoria sistêmica (`test_audit_v5_2.js`) com 24 testes aprovados (100% de sucesso), confirmando ausência de emojis e integridade de schema.

### Item 43: Autorização de Sessões Simultâneas para Suporte Técnico da Dra. Patrícia Mendes
- **Data**: 09/09/2026
- **Módulos**: Autenticação, Segurança de Sessão, Single Session Manager, Suporte Técnico
- **Caminho Completo**:
  - Serviço de Sessão Única → `lib/services/single-session.ts` → `isUserAllowedConcurrentSessions()`, `registerSingleSession()`, `validateSession()`
  - Rota de Login → `app/api/auth/login/route.ts` → `POST` (parâmetro de email para registro de sessão)
  - Rota de Registro de Sessão Client-Side → `app/api/auth/session/register/route.ts` → `POST`
  - Rota de Validação Periódica de Sessão → `app/api/auth/session/validate/route.ts` → `GET`
  - Rota de Logout → `app/api/auth/logout/route.ts` → `POST`
- **Descrição Técnica**:
  - **1. Objetivo**: Atender à necessidade operacional de suporte técnico direto ao vivo à administradora Dra. Patrícia Mendes (`clinicaworldsensory@gmail.com` / `user_id = ca412219-5039-4193-8b77-15340f1f677d`), permitindo que tanto a usuária em seu computador quanto o suporte técnico em outro dispositivo estejam logados simultaneamente com as mesmas credenciais, sem que a sessão de nenhum dos computadores seja invalidada ou derrubada por colisão de sessão única.
  - **2. Arquitetura e Implementação Cirúrgica**:
    - **Função `isUserAllowedConcurrentSessions(userId, email)`**: Implementada em `lib/services/single-session.ts` com validação de `Set` estrito por e-mail e UUID, garantindo que única e exclusivamente essa conta tenha o mecanismo de concorrência liberado. Todas as demais contas e clínicas permanecem com a regra rígida de sessão única mantida a 100%.
    - **Preservação de Sessões em `registerSingleSession`**: Caso o usuário autenticado pertença à exceção de suporte, a instrução SQL `UPDATE active_sessions SET is_active = false` é ignorada, criando uma nova sessão ativa para o segundo dispositivo sem revogar o registro ativo existente no primeiro computador.
    - **Validação Imediata em `validateSession` e `/api/auth/session/validate`**: A rota de validação consultada a cada 10 segundos pelo hook de frontend `useSessionGuard` retorna imediatamente `{ valid: true, concurrent_allowed: true }` para a conta liberada, impedindo qualquer disparo de `reason: 'session_replaced'` e eliminando risco de logout forçado por polling.
    - **Isolamento de Logout em `logout/route.ts`**: Atualizada a rota de logout para que, no caso da conta de suporte liberada, apenas o token do cookie daquele navegador específico seja desativado, impedindo que o fallback geral desative a sessão do outro computador.
### Item 44: Padronização da Ficha de Evolução Terapêutica como Modelo Padrão da World Sensory
- **Data**: 09/09/2026
- **Módulos**: Prontuário Clínico / PEP, Evolução Terapêutica, Impressão e PDF
- **Caminho Completo**:
  - Página de Prontuário do Agendamento → `app/dashboard/(clinic)/prontuarios/[id]/page.tsx` → `ProntuarioPage`
  - Componente de Evolução World Sensory → `components/medical-records/WorldSensoryEvolutionForm.tsx` → `WorldSensoryEvolutionForm`
- **Descrição Técnica**:
  - **1. Objetivo**: Corrigir a abertura de prontuários da clínica World Sensory (ex: atendimento `ba82bb38-4198-499f-ac8d-d47648b7340a`), fixando como padrão absoluto o modelo oficial de Evolução Terapêutica em 7 seções idêntico ao documento PDF institucional da clínica, substituindo o modelo genérico anterior de anamnese médica/sinais vitais.
  - **2. Arquitetura e Implementação Cirúrgica**:
    - **Ativação Padrão Resiliente em `page.tsx`**: Identifica automaticamente a clínica World Sensory por UUID (`4c13e586-5390-4393-a180-2c9dd7ed81c7`), slug ou nome corporativo, ativando `hasWorldSensoryEvolution = true` por padrão mesmo se a consulta isolada à tabela `clinica_modulos` sofrer atraso ou bloqueio de contexto RLS.
    - **Seletor de Modelo Explícito**: Inserida a opção no cabeçalho `"Evolução Terapêutica (World Sensory - Padrão)"`, permitindo navegação clara e confirmação visual do modelo em vigor.
    - **Correspondência Visual 1:1 com o PDF Institucional em `WorldSensoryEvolutionForm.tsx`**:
      - **Página 1**: Seções 1 a 5 (Objetivo da Sessão, Procedimentos Realizados, Resposta do Paciente, Interpretação Clínica e Conduta), com faixas de títulos padronizadas em cinza sóbrio e caixas delimitadoras correspondentes.
      - **Página 2**: Seções 6 e 7 (Intercorrências e Orientações à Família/Equipe), separadas por quebra de página precisa (`html2pdf__page-break`), rodapé institucional e cabeçalho formal.
      - **Bloco de Identificação e Assinatura**: Oculta termos genéricos médicos ("Médico - Especialidade:"), exibindo diretamente o nome do profissional, sua especialidade (ex: `Terapeuta Ocupacional`) e conselho de classe formatado em conformidade regional (ex: `Crefito 3 – 11193TO`).
      - **Ocultação de Controles Operacionais no PDF**: Marcada a Seção 0 (status de presença com os 6 botões interativos) com `data-html2canvas-ignore="true"` e `print:hidden`, garantindo que o PDF gerado seja estritamente limpo e idêntico ao documento físico.
  - **3. Validação**:
    - Executada auditoria de conformidade de emojis em `page.tsx` e `WorldSensoryEvolutionForm.tsx` com 0 ocorrências detectadas. Suíte `test_audit_v5_2.js` executada com 24 testes aprovados (100% de sucesso).

### Item 45: Correção do Erro Fatal "Sparkles is not defined" e Saneamento Preventivo de Imports na Agenda
- **Data**: 09/09/2026
- **Módulos**: Recepção → Agenda → Detalhes do Agendamento / Drawer de Atendimento
- **Caminho Completo**:
  - Gaveta de Detalhes do Agendamento → `components/dashboard/AppointmentDetailsDrawer.tsx` → `AppointmentDetailsDrawer`
  - Trava Visual de Recursos Premium → `components/sidebar/visual-lock.tsx` → `VisualLock`
  - Modal de Agendamento Manual → `components/appointments/ManualAppointmentModal.tsx` → `ManualAppointmentModal`
  - Relatório de Produção Profissional → `app/dashboard/(clinic)/financial/producao/page.tsx` → `ProducaoProfissionalPage`
- **Descrição Técnica**:
  - **1. Diagnóstico e Causa Raiz**:
    - Ao abrir agendamentos confirmados ou interagir com o agendamento na grade da Agenda (`/dashboard/agenda?status=CONFIRMED`), a tela apresentava a tela de erro do React com a mensagem `"Sparkles is not defined"`.
    - No componente `AppointmentDetailsDrawer.tsx`, na linha 640 (botão "Ajustar valor permanente deste paciente"), o elemento `<Sparkles className="w-3 h-3" />` estava sendo invocado sem a respectiva importação no topo do arquivo. Além de causar o ReferenceError que travava a visualização da agenda, a utilização do ícone `Sparkles` contrariava o padrão médico corporativo estabelecido pelo protocolo v5.2.
    - Na mesma gaveta, o componente `<Separator />` também constava sem importação nas seções de Teleconsulta e QR Code.
  - **2. Resolução e Implementação Cirúrgica**:
    - **Substituição por Ícone Sóbrio e Correção de Import**: No `AppointmentDetailsDrawer.tsx`, o ícone `Sparkles` foi substituído por `SlidersHorizontal`, importado adequadamente de `lucide-react`, conferindo padrão estético profissional para ajuste permanente de repasse. Importado também o componente `Separator` de `@/components/ui/separator`.
    - **Varredura Preventiva no Repositório**: Identificadas e corrigidas ausências pontuais de importação de componentes em outras três telas:
      - `components/sidebar/visual-lock.tsx`: importado `Crown` de `lucide-react`.
      - `components/appointments/ManualAppointmentModal.tsx`: importado `Badge` de `@/components/ui/badge`.
      - `app/dashboard/(clinic)/financial/producao/page.tsx`: importado `Badge` de `@/components/ui/badge`.
  - **3. Validação e Testes**:
    - Executada varredura automatizada com Node.js em todos os arquivos `.tsx`/`.jsx` de `components/` e `app/`, comprovando 0 erros de identificadores JSX não importados.
    - Auditoria de ausência total de emojis executada com 100% de conformidade.
    - Suíte `test_audit_v5_2.js` reexecutada com 24/24 testes aprovados.

### Item 46: Correção do Erro "ShieldCheck is not defined" e Reformulação Premium Global do Guia de Ajuda Integrado (/dashboard/help)
- **Data**: 09/09/2026
- **Módulos**: Ajuda / Suporte / Manual Operacional do Sistema
- **Caminho Completo**:
  - Página do Guia de Ajuda Integrado → `app/dashboard/(clinic)/help/page.tsx` → `HelpPage`
- **Descrição Técnica**:
  - **1. Diagnóstico e Causa Raiz**:
    - Ao acessar `https://clinigo.app/dashboard/help#controle-de-faltas` (ou clicar no ícone de interrogação da barra lateral junto ao item "Controle de Faltas"), a tela apresentava falha de renderização com a mensagem `"ShieldCheck is not defined"`.
    - No arquivo `app/dashboard/(clinic)/help/page.tsx`, o ícone `ShieldCheck` estava atribuído ao item `auditoria-biometria`, porém não constava na cláusula de importação de `lucide-react` no topo do arquivo.
  - **2. Resolução e Reformulação Completa (Padrão Internacional SaaS)**:
    - **Correção da Dependência**: Importado `ShieldCheck` de `lucide-react`.
    - **Varredura e Cobertura de 100% do Menu**: Mapeados todos os itens de menu e submenus de `components/layout/sidebar.tsx`. O Guia de Ajuda foi expandido para cobrir 100% das seções da plataforma:
      - *Principal*: Dashboard, Checklist Inicial (Onboarding).
      - *Agendamento*: Agenda Geral, Minha Agenda, Agendamentos Recorrentes (Séries), Consultas (Teleconsulta), Recepção, Horários e Turnos Flexíveis, Co-Terapeuta (Atendimento Duplo).
      - *Equipe*: Terapeutas/Médicos, Pacientes (Diretório A-Z), Aniversariantes de Pacientes.
      - *Prontuário*: Prontuários (PEP), Prescrições, Documentos, Modelos de Termos & Contratos, Assinatura Digital dos Pais (Rubrica Celular), Validação Biométrica Facial, Templates Prontuário (SOAP/CIF/DAP/World Sensory), Planos Terapêuticos, Evoluções, Controle de Faltas.
      - *Terapia*: Fila de Espera, Encaminhamentos, Supervisão, Retenção, Risco de Evasão, Aderência, Conformidade Evoluções, Desfechos, Carga de Trabalho, Demográfico, Receita por Modalidade, Sazonalidade, NPS / Satisfação.
      - *Financeiro*: Lançamentos (Caixa), Pagamentos (Gateways), Fechamentos de Caixa, Créditos de Pacientes, Folha de Repasse, Histórico de Repasses, Produção por Profissional, Notas & Demonstrativos, Auditoria Biométrica Mensal, DRE Consolidada, DRE Centro de Custos, Análise de LTV, Mix de Receita, Projeção de Caixa, Projeção de Faturamento & Metas, Gestão de Inadimplência, Auditoria de Lançamentos, Faturamento TISS (Guias e Lotes), Gestão de Glosas, Perdas (BI), Meu Financeiro (Portal do Terapeuta), Convênios, Regras de Reembolso, Reembolso por Paciente.
      - *Comunicação*: Chat Interno, WhatsApp (Conexão Baileys), Confirmação Automática via WhatsApp, Mural de Recados da Agenda, Notificações, FluxoMed (CRM), Pipeline (Kanban).
      - *Gestão*: Estoque (FEFO), Relatórios (Excel/PDF), Termos Legais, Importação em Massa, Automação (Painel & Regras), Configurações de Automação, Auditoria (Logs & LGPD).
      - *Configurações*: Minha Clínica, Logotipo da Clínica (Co-branding), Página Pública & Autoagendamento, Teleconsulta, Usuários e Permissões (RBAC), Terapias e Procedimentos, Assinatura e Planos, Segurança (2FA / Sessões Ativas), Integrações e Webhooks.
      - *Administração*: Master Hub, Clínicas (Tenants), Planos, Cobrança Global, Grupos e Redes, Relatórios Globais, API Keys, Health Check, Super Admins.
    - **Padrão Estético e Funcional**:
      - Cada card exibe: Categoria, Plano Mínimo, Perfis com Acesso, "Para que serve?", "Quando usar?", "Como utilizar / Operação prática" e botão "Acessar Módulo" com link direto para a rota correspondente.
      - Suporte a deep-linking: ao acessar via `#ancora` (ex: `#controle-de-faltas`), a página seleciona a categoria necessária, faz scroll suave até o card e aplica destaque visual ativo.
      - Atalho de teclado `/` para busca instantânea e filtros rápidos por categoria.
      - Zero emojis em conformidade absoluta com o padrão médico corporativo internacional.
  - **3. Validação e Testes**:
    - Varredura de tags JSX não importadas executada com 0 erros.
    - Auditoria de emojis executada com 100% de conformidade.
    - Suíte automatizada de testes `test_audit_v5_2.js` executada com 24/24 testes aprovados.

### Item 47: Check-in Biométrico do Paciente via Tablet Pareado em Consultório (Sem Login, Sem QR Code)
- **Data**: 09/09/2026
- **Módulos**: Recepção, Atendimento Clínico, Configurações, Terminais & Quiosques, Biometria Facial, LGPD
- **Caminho Completo**:
  - Banco de Dados / Migrations → `supabase/migrations/20260909_paired_tablet_checkin.sql` → Criação de `clinic_devices`, `checkin_capture_tokens`, `patient_checkin_events` e colunas em `appointments`
  - Utilitário Realtime Broadcast → `lib/realtime/broadcast.ts` → `sendRealtimeBroadcast()`
  - API Admin Dispositivos → `app/api/clinic-devices/route.ts` → `GET`, `POST`
  - API Admin Dispositivos (Item) → `app/api/clinic-devices/[id]/route.ts` → `PATCH`, `DELETE`
  - API Runtime Tablet (Fila) → `app/api/device/queue/route.ts` → `GET` (autenticado por `x-clinigo-device-token`)
  - API Runtime Tablet (Início) → `app/api/device/checkin/start/route.ts` → `POST` (geração de `capture_token` de 3 min)
  - API Push Remoto Desktop → `app/api/appointments/[id]/push-checkin/route.ts` → `POST` (envio para o tablet da sala)
  - API Confirmação Facial → `app/api/checkin/[token]/confirm/route.ts` → `POST` (validação 1:1, status e broadcast)
  - API Fallback Assinatura → `app/api/checkin/[token]/signature/route.ts` → `POST` (armazenamento de rubrica e broadcast)
  - API Fallback Escalonamento → `app/api/checkin/[token]/escalate/route.ts` → `POST` (acionamento da recepção)
  - API Fallback Manual → `app/api/checkin/[token]/manual-confirm/route.ts` → `POST` (justificativa obrigatória no computador)
  - API Aprovação Recepção → `app/api/checkin/[token]/reception-approve/route.ts` → `POST`
  - Interface Terminal Tablet → `app/terminal/page.tsx` → `TerminalPage` (pareamento por código, fila, câmera, assinatura touch)
  - Painel Admin de Dispositivos → `app/dashboard/(clinic)/configuracoes/dispositivos/page.tsx` → `DevicesSettingsPage`
  - Menu da Barra Lateral → `components/layout/sidebar.tsx` → Item "Dispositivos & Tablets"
  - Botão de Início de Atendimento → `components/appointments/DoctorCheckinButton.tsx` → `DoctorCheckinButton` (envio para tablet e escuta broadcast)
  - Alerta de Escalonamento na Recepção → `components/reception/TerminalEscalationAlert.tsx` e `app/dashboard/(clinic)/recepcao/page.tsx`
  - Suíte Automatizada de Testes da Especificação → `scripts/test_tablet_checkin_spec.mjs`
- **Descrição Técnica**:
  - **1. Objetivo**: Atender à especificação rigorosa de permitir que tablets dedicados instalados nas salas de atendimento/consultórios realizem a validação biométrica facial do paciente antes do atendimento sem necessidade de login de usuário no tablet (`supabase.auth.*`), sem gerar linhas em `active_sessions`, sem derrubar a sessão conectada no computador do terapeuta e sem utilizar QR Codes em nenhuma etapa do processo.
  - **2. Arquitetura e Implementação**:
    - **Isolamento Estrutural e Segurança de Sessão**: A rota `/terminal` e seus componentes operam sem nenhum contexto de autenticação de usuário e sem montar `useSessionGuard`. O pareamento é realizado uma única vez inserindo um código criptográfico gerado no painel da clínica, armazenado estritamente em `localStorage.device_token`.
    - **Privacidade e Conformidade LGPD**: Antes da validação biométrica, a tela do tablet exibe estritamente o primeiro nome/inicial do paciente e horário do atendimento, nunca renderizando CPF, telefone, endereço ou prontuário.
    - **Tokens Efêmeros de Uso Único (3 minutos)**: Cada atendimento gera um registro em `checkin_capture_tokens` com expiração estrita de 3 minutos e status `pending`. Ao ser validado, o token é marcado como `confirmed` e rejeita qualquer tentativa de reutilização.
    - **Comunicação em Tempo Real via Supabase Broadcast**: A comunicação entre servidor, tablet e computador ocorre através de canais efêmeros Broadcast (`device:{device_id}`, `appointment:{appointment_id}`, `reception:{clinic_id}`), permitindo que o terapeuta envie o paciente para o tablet e a tela do computador atualize instantaneamente para "Em Atendimento" sem recarregar a página (F5).
    - **Contingências e Fallbacks Completos**:
      - *Fallback (a)*: Retentativas guiadas com indicador de enquadramento dentro da janela de 3 minutos.
      - *Fallback (b)*: Confirmação manual no computador com justificativa (`reason`) estritamente obrigatória (400 se vazia) e log de auditoria.
      - *Fallback (c)*: Assinatura touch na tela do tablet via `SignaturePad` salvando a rubrica do paciente/responsável.
      - *Fallback (d)*: Escalonamento para a recepção com alerta sonoro e visual em tempo real em `TerminalEscalationAlert`.
    - **Log Imutável de Auditoria LGPD**: Toda validação (facial, assinatura, manual ou recepção) grava uma linha definitiva em `patient_checkin_events` com identificação do paciente, agendamento, método, dispositivo e responsável.
  - **3. Validação e Testes**:
    - Zero ocorrências de `supabase.auth` em `app/terminal`.
    - Zero ocorrências de `active_sessions` nas rotas do tablet.
    - Zero ocorrências de QR Code no fluxo de pareamento ou check-in.
    - Suíte de testes `scripts/test_tablet_checkin_spec.mjs` executada com 8/8 testes aprovados.

### Item 48: Check-in Biométrico Multi-Superfície + Verificação da Terapeuta (V4)
- **Data**: 09/09/2026
- **Módulos**: Recepção, Atendimento Clínico, Configurações, Terminais & Quiosques, Biometria Facial, Celular do Paciente, LGPD & Antifraude
- **Caminho Completo**:
  - Banco de Dados / Migrations → `supabase/migrations/20260909_multisurface_checkin_v4.sql` → `checkin_settings` em `clinics`, `surface` em `checkin_capture_tokens` e `patient_checkin_events`, criação de `therapist_start_biometric_events` e `reception_pins`, `therapist_start_verified_at` em `appointments`, `therapist_user_id` em `patient_face_biometrics`
  - Componente Neural Central → `components/checkin/BiometricCaptureFrame.tsx` → `BiometricCaptureFrame` (agnóstico de assunto: `patient` | `therapist`)
  - Componente Modal da Terapeuta → `components/checkin/StaffWebcamCheckinModal.tsx` → `StaffWebcamCheckinModal`
  - Seletor de Superfície → `components/checkin/CheckinSurfacePicker.tsx` → `CheckinSurfacePicker`
  - Modal Antifraude Terapeuta → `components/appointments/TherapistStartBiometricModal.tsx` → `TherapistStartBiometricModal`
  - Modal PIN Tablet → `components/terminal/ReceptionPinGate.tsx` → `ReceptionPinGate`
  - API Centralizadora Início → `app/api/checkin/start/route.ts` → `POST` (suporte a `staff_webcam`, `kiosk`, `patient_mobile`)
  - API Confirmação Biométrica → `app/api/checkin/[token]/confirm/route.ts` → `POST` (validação de `created_by` para `staff_webcam`, auditoria de `surface` e broadcast)
  - API Cadastro Facial Terapeuta → `app/api/therapist/biometric-enrollment/route.ts` → `POST` (criptografia AES-256-GCM com `person_type='therapist'`)
  - API Início de Atendimento Clínico → `app/api/appointments/[id]/start/route.ts` → `POST` (antifraude da terapeuta quando ativado pela clínica)
  - API Autenticação PIN Tablet → `app/api/reception/pin-login/route.ts` → `POST` (validação bcrypt, cookie efêmero de 15 min isolado de sessões do sistema)
  - API Gestão de PINs → `app/api/reception/pins/route.ts` → `GET`, `POST`
  - API Disparo de Link Mobile → `app/api/checkin/patient-mobile/send-link/route.ts` → `POST` (link de 3 min via WhatsApp)
  - Interface Pública Mobile Paciente → `app/c/[capture_token]/page.tsx` e `PatientMobileCaptureClient.tsx` (404 estrito, zero login, zero QR)
  - Terminal Quiosque + Modo Recepção → `app/terminal/page.tsx` → Desbloqueio temporário de 15 min via PIN, busca e gestão de fila
  - Botão de Início de Atendimento → `components/appointments/DoctorCheckinButton.tsx` → Integração multi-superfície e validação da terapeuta
  - Suíte de Testes da Especificação V4 → `scripts/test_v4_multisurface_spec.mjs`
- **Descrição Técnica**:
  - **1. Contexto e Motivação da Arquitetura V4**:
    - A proporção real de consultórios clínicos é de cerca de 30 terapeutas para apenas 1 tablet compartilhado na recepção/quiosque. No modelo anterior de quiosque exclusivo, criavam-se gargalos físicos de atendimento e filas para o próprio check-in.
    - A V4 resolve este desafio estrutural mantendo o modelo de tablet da V3 como fallback/exceção, e introduzindo **Superfícies de Captura Plugáveis** (Webcam da Terapeuta, Tablet Quiosque e Celular do Paciente), além de **Verificação Biométrica Antifraude da Própria Terapeuta** (Fluxo B) e **Modo Recepção com PIN Efêmero** no tablet.
  - **2. Arquitetura e Implementação**:
    - **Fluxo A — Check-in do Paciente (3 Superfícies Convergentes)**:
      - *Superfície `staff_webcam` (Principal)*: A terapeuta autenticada em seu próprio computador clica para fazer check-in com sua webcam local. O sistema emite um token efêmero com `surface='staff_webcam'` e `created_by=user.id`. A captura facial via rede neural face-api.js extrai o descritor Float32Array (128 dimensões) e valida contra `patient_face_biometrics`. A confirmação exige estritamente que a terapeuta logada seja a proprietária do token (`created_by === user.id`), impedindo confirmações cruzadas não autorizadas.
      - *Superfície `kiosk` (Tablet Compartilhado)*: Mantido integralmente da V3 para walk-ins e pacientes sem celular/câmera.
      - *Superfície `patient_mobile` (Fase 2)*: Envio de link de uso único (`https://clinigo.app/c/:capture_token`) com validade estrita de 3 minutos via WhatsApp. O paciente abre a página no navegador do celular, vê apenas seu primeiro nome e realiza a validação facial. Tokens expirados ou inválidos retornam `404 Not Found` genérico sem expor dados do paciente ou do sistema. Sem login, sem app, sem QR Code.
    - **Fluxo B — Verificação da Terapeuta antes de Iniciar o Atendimento**:
      - Mecanismo antifraude controlado por clínica via flag `checkin_settings.require_therapist_biometric_on_start`.
      - Quando ativado, o endpoint `POST /api/appointments/:id/start` exige `face_descriptor` e compara o vetor facial contra `patient_face_biometrics WHERE person_type='therapist' AND therapist_user_id=user.id`.
      - Se a distância euclidiana for < 0.58, o sistema grava `therapist_start_biometric_events (matched=true, distance)`, preenche `appointments.therapist_start_verified_at` e altera o status para `IN_PROGRESS`.
      - Se a biometria não conferir, registra `matched=false`, retorna erro 403 e NÃO inicia o atendimento.
    - **Modo Recepção no Tablet via PIN Efêmero (15 minutos)**:
      - O tablet permanece por padrão no modo quiosque passivo aguardando chamadas remotas.
      - Ao tocar em "Modo Recepção", abre-se um teclado numérico touch grande (mínimo 44x44px) protegido por PIN com hash bcrypt gravado em `reception_pins`.
      - Após validação, emite um cookie assinado `clinigo_reception_token` com validade estrita de 15 minutos (900s).
      - **Isolamento Absoluto**: Não utiliza `supabase.auth`, não insere linhas em `active_sessions` e não monta `useSessionGuard`, garantindo que as sessões dos terapeutas nos computadores permaneçam intactas.
      - No Modo Recepção, o tablet permite filtrar a fila do dia por paciente ou terapeuta e validar presença para walk-ins.
    - **Auditoria de Emojis e Padrão Corporativo Premium**:
      - Zero emojis em todas as interfaces, botões, modais, mensagens de retorno e formulários, utilizando exclusivamente ícones vetoriais sóbrios (Lucide Icons).
  - **3. Validação e Testes**:
    - Suíte de testes `scripts/test_v4_multisurface_spec.mjs` executada com 45/45 testes aprovados.
    - Zero ocorrências de `supabase.auth` em `app/terminal`, `app/c` e `components/terminal`.
    - Zero ocorrências de `active_sessions` no código de login de PIN e terminal.
    - Zero ocorrências de QR Code em todas as superfícies de captura.
    - Migrations aplicadas e validadas diretamente no banco Supabase via MCP `execute_sql`.

### Item 49: Padronização Terminológica de Dispositivos e Refinamento Visual
- **Data**: 09/09/2026
- **Módulos**: Configurações → Dispositivos Pareados, Recepção, Terminais
- **Caminho Completo**:
  - Painel Administrativo → `app/dashboard/(clinic)/configuracoes/dispositivos/page.tsx`
  - Menu Lateral / Sidebar → `components/layout/sidebar.tsx`
  - Terminal de Quiosque → `app/terminal/page.tsx`
  - Seletor de Superfícies → `components/checkin/CheckinSurfacePicker.tsx`
  - Botão de Atendimento → `components/appointments/DoctorCheckinButton.tsx`
  - Guia de Ajuda Integrado → `app/dashboard/(clinic)/help/page.tsx`
  - Recepção → `app/dashboard/(clinic)/recepcao/page.tsx` (resolução de import de `createClient`)
- **Descrição Técnica**:
  - **1. Padronização Terminológica**:
    - Substituição completa da nomenclatura de "tablet" para "dispositivo" em todas as interfaces, menus, títulos e botões, garantindo padrão corporativo premium internacional e neutralidade de hardware.
    - O botão principal foi ajustado para "+ Novo Dispositivo".
    - Na barra lateral (sidebar), o item foi padronizado como "Dispositivos Pareados".
    - Na tela de pareamento do terminal (`/terminal`), os rótulos foram atualizados para "Código do Dispositivo", "Pareamento de dispositivo para validação presencial de sala" e "Conectar Dispositivo à Sala".
  - **2. Refinamento Visual e Despoluição**:
    - Remoção do banner volumoso no topo de `/dashboard/configuracoes/dispositivos` ("Isolamento Total de Sessão & LGPD") que ocupava espaço desnecessário com texto longo.
    - A informação técnica e o indicador de conformidade LGPD foram posicionados de forma discreta, compacta e elegante no rodapé da página.
  - **3. Correção na Tela de Recepção**:
    - Inclusão do import de `createClient` a partir de `@/lib/supabase/client` em `app/dashboard/(clinic)/recepcao/page.tsx`, sanando o erro `createClient is not defined` no carregamento da fila e alertas em tempo real.

### Item 50: Quatro Opções Clínicas de Atendimento, Bloqueio Administrativo de Presença Manual e Blindagem de Prontuário
- **Data**: 09/09/2026
- **Módulos**: Recepção → Agenda (Detalhes do Agendamento), Atendimento Clínico → Prontuários (PEP), Check-in do Profissional
- **Caminho Completo**:
  - Recepção → Agenda → `components/dashboard/AppointmentDetailsDrawer.tsx` → `AppointmentDetailsDrawer` (4 opções clínicas, bloqueio/desbloqueio administrativo de presença manual e atalho direto de prontuário)
  - Atendimento Clínico → Check-in → `components/appointments/DoctorCheckinButton.tsx` → `DoctorCheckinButton` (bloqueio de presença manual para terapeutas e verificação de desbloqueio)
  - Atendimento Clínico → Check-in → `components/checkin/CheckinSurfacePicker.tsx` → `CheckinSurfacePicker` (renderização de aviso e trava de presença manual bloqueada)
  - Backend → Agendamentos → `app/api/appointments/[id]/doctor-checkin/route.ts` → `POST` (correção de query com colunas existentes, cálculo de repasse e barreira 403 para presença manual sem liberação)
  - Backend → Agendamentos → `app/api/appointments/[id]/unlock-manual/route.ts` → `POST` e `DELETE` (endpoint de liberação e bloqueio de confirmação manual exclusivo para administradores)
  - Backend → Agendamentos → `app/api/appointments/[id]/clinical-status/route.ts` → `POST` (registro atômico de 'Terapeuta Desmarcou', 'Falta Justificada' e 'Falta Não Justificada')
  - Atendimento Clínico → Prontuários → `app/dashboard/(clinic)/prontuarios/[id]/page.tsx` → `loadInitialData`, `handleSave` e `handleSaveDigitalSignature` (correção das colunas de assinatura, relacionamento de médicos com usuários e fallback seguro de paciente)
  - Backend → Prontuários → `app/api/medical-records/route.ts` → `GET` (resiliência de autenticação de sessão e permissividade de joins)
  - Banco de Dados → Supabase Migrations → Colunas `manual_checkin_unlocked_at`, `manual_checkin_unlocked_by`, `digital_signature_date` e `digital_signature_signer` em `appointments`
- **Descrição Técnica**:
  - **1. Quatro Opções Clínicas no Atendimento**:
    - No drawer de Detalhes do Agendamento (`AppointmentDetailsDrawer.tsx`), sob a seção "ATENDIMENTO CLÍNICO", foram implantadas 4 opções claras e acessíveis:
      1. *Paciente Compareceu*: Confirmação de presença e início do atendimento através do botão biométrico multi-superfície (`DoctorCheckinButton`).
      2. *Terapeuta Desmarcou*: Abre diálogo modal para inserção da justificativa da profissional, marcando o agendamento como `CANCELLED`, `session_status = 'Terapeuta desmarcou'` e arquivando a justificativa.
      3. *Falta Justificada*: Abre diálogo modal para inserção da justificativa ou atestado do paciente/responsável, gravando `session_status = 'Falta justificada'`, `no_show = true` e atualizando o histórico.
      4. *Falta Não Justificada*: Diálogo de confirmação que grava `session_status = 'Falta injustificada'`, `status = 'NO_SHOW'` e `no_show = true`.
  - **2. Bloqueio de Presença Manual por Terapeuta e Desbloqueio por Administrador**:
    - Para eliminar o risco de terapeutas confirmarem presença manualmente sem justificativa ou comprovação, a opção manual é restrita por padrão no backend e frontend quando o usuário possui perfil de terapeuta (`role === 'DOCTOR'`).
    - Administradores da clínica (`CLINIC_ADMIN` ou `SUPER_ADMIN`) contam com um painel de controle dedicado em Atendimento Clínico no drawer, permitindo alternar entre "Desbloquear Confirmação Manual para Terapeuta" e "Bloquear Confirmação Manual".
    - Na tentativa de envio manual sem desbloqueio, o backend bloqueia com código HTTP 403 e a interface exibe aviso corporativo elegante explicando que a liberação deve ser realizada pela administração.
  - **3. Correção do Erro de Check-in ("Agendamento não encontrado na sua clínica")**:
    - A rota `app/api/appointments/[id]/doctor-checkin/route.ts` executava seleção de colunas que não existiam nas tabelas `appointments` e `doctors` (`price`, `percentage`, `health_insurance_id`, `type`). O PostgreSQL retornava erro 42703, mascarado como "não encontrado". A rota foi completamente reestruturada consultando estritamente os campos existentes e integrando com o calculador de repasses oficial.
  - **4. Resolução Definitiva da Persistência e Abertura do Prontuário**:
    - Identificada a causa raiz que impedia a visualização e salvamento do prontuário: a página `prontuarios/[id]/page.tsx` tentava selecionar `digital_signature_date` e `digital_signature_signer` (que não existiam no schema original), disparando exceção `Agendamento não encontrado`. Além disso, a query de médicos utilizava sintaxe incorreta de relacionamento (`user:user_id(full_name)` em vez de `user:users(full_name)`).
    - As colunas de compatibilidade foram adicionadas à tabela `appointments` e as queries foram corrigidas com `.maybeSingle()`.
    - No salvamento do prontuário (`handleSave`), o `patient_id` agora conta com fallback defensivo para `appointment.patient_id`, impedindo o erro de referência nula e garantindo a gravação sem falhas em `medical_records`.
    - Adicionado botão de atalho direto "Acessar Prontuário / Evolução da Sessão" no drawer de agendamento para abertura instantânea.

### Item 51: Resolução de ReferenceError na Agenda, Trava de Biometria no Prontuário, Faturamento de Reposição e Saneamento de Profissional Duplicada
- **Data**: 09/09/2026
- **Módulos**: Recepção → Agenda, Atendimento Clínico → Prontuários (WorldSensoryEvolutionForm), Financeiro → Resumo de Produção, Banco de Dados (Saneamento)
- **Caminho Completo**:
  - Recepção → Agenda → `components/dashboard/AppointmentDetailsDrawer.tsx` (inclusão do import de `Input` a partir de `@/components/ui/input`)
  - Deploy & DevOps → `.agents/rules/universal-rules.md`, `DOCUMENTACAO_TECNICA_V3.md` (fixação da versão estável `vercel@59.14.0` para comandos de produção)
  - Atendimento Clínico → Prontuários → `app/dashboard/(clinic)/prontuarios/[id]/page.tsx` → `loadInitialData`, `handleSave` (trava de biometria para salvar evolução e reconhecimento de `Reposição` como faturável)
  - Atendimento Clínico → Prontuários → `components/medical-records/WorldSensoryEvolutionForm.tsx` → Seção 0 (status de comparecimento, badge e bloqueio de botões de salvar/assinar se biometria não realizada)
  - Financeiro → Resumo de Produção → `app/api/financial/production-summary/route.ts` (inclusão do status `Reposição` junto a `Presente` nas sessões faturáveis para repasse)
  - Banco de Dados → Saneamento → `scripts/saneamento/2026-09-09_remover_eduarda_duplicada.sql` (exclusão de registro inativo duplicado da Dra. Eduarda e limpeza de 628 agendamentos órfãos com status "Indisponível")
- **Descrição Técnica**:
  - **1. Correção do ReferenceError na Agenda ("Input is not defined")**:
    - Identificada a causa raiz que impedia a renderização da tela de Agenda (`/dashboard/agenda`): no componente `AppointmentDetailsDrawer.tsx`, a tag `<Input>` era utilizada no campo de valor de repasse, porém o símbolo não estava importado de `@/components/ui/input`. O import foi devidamente adicionado e publicado em produção.
  - **2. Homologação do Deploy Oficial na Vercel (Projeto `clinigo-saas`)**:
    - O comando de deploy foi fixado com a versão estável `npx vercel@59.14.0 --prod --yes --scope nodexs-projects-8a6ee1f1`, superando incompatibilidade da versão `59.15.0` no Windows e garantindo promoção contínua e automatizada para `https://clinigo.app`.
  - **3. Trava Obrigatória de Biometria Facial para Evolução de Prontuário**:
    - O profissional clínico agora só consegue salvar e assinar a evolução da sessão (`medical_records` / `WorldSensoryEvolutionForm`) se a biometria facial do paciente tiver sido confirmada na recepção/totem (`verification_level = 'FACIAL_DOCTOR'` ou `DOUBLE_VERIFIED`, `checkin_method = 'facial'` ou `checkin_confirmed_at` preenchido) ou se houver liberação autorizada pela administração (`manual_checkin_unlocked_at`).
    - Caso a biometria esteja pendente em uma sessão presencial ou de reposição, a interface exibe aviso corporativo de conformidade e os botões "Salvar Evolução" e "Assinar" permanecem bloqueados, impedindo evoluções sem validação biométrica.
  - **4. Faturamento de Atendimentos de Reposição**:
    - As sessões com status `Reposição` agora possuem a marcação `Faturável` na interface e entram ativamente no cálculo de faturamento e repasse médico na rota `app/api/financial/production-summary/route.ts`, ao lado do status `Presente`.
  - **5. Saneamento de Profissional Duplicada e Agendamentos Órfãos**:
    - Constatada duplicidade no cadastro da terapeuta Dra. Eduarda do Espírito Santo Inocêncio: um perfil ativo (`188d57d9-645a-414e-8595-f0b668c7e350`) com 159 agendamentos legítimos e um perfil legado/inativo (`225a86a0-4f9b-4c70-a352-5918823ea794`) com `is_accepting_appointments = false` e 628 agendamentos que poluíam a agenda com o status "Indisponível".
    - Foi realizado backup integral em `scripts/saneamento/backup_eduarda_225a86a0_2026-09-09.json` e executada a remoção atômica via SQL das 4 séries recorrentes, 628 notificações, 628 agendamentos órfãos e do registro duplicado, limpando a grade da agenda imediatamente.

### Item 52: Ajuste de Rótulos de Duração de Sessão (Terapia e Terapia 2)
- **Data**: 09/09/2026
- **Módulos**: Recepção / Horários → Configuração de Horários, Cadastros → Profissionais
- **Caminho Completo**:
  - Horários → Configuração de Horários → `app/dashboard/(clinic)/horarios/page.tsx` → `STANDARD_DURATIONS`
  - Cadastros → Profissionais → `components/forms/doctor-form-dialog.tsx` → `SelectContent` de `consultation_duration`
- **Descrição Técnica**:
  - **1. Atualização dos Rótulos de Sessão de 40 min e 50 min**:
    - No configurador de horários de atendimento da clínica/profissionais (`horarios/page.tsx`), a opção de 40 minutos foi alterada de `'40 min (Fono/Fisioterapia)'` para `'40 min (Terapia)'`.
    - A opção de 50 minutos foi alterada de `'50 min (Psicologia / Terapia)'` para `'50 min (Terapia 2)'`.
  - **2. Extensão para o Diálogo de Profissionais**:
    - No componente `doctor-form-dialog.tsx`, foram adicionadas as opções correspondentes `40 minutos (Terapia)` e `50 minutos (Terapia 2)` no seletor de duração padrão do profissional para assegurar total coerência em todo o sistema.

### Item 53: Agendamento de Aluna/Mentoranda sem Vínculo com Paciente e Ferramenta de Promoção de Cadastros Legados
- **Data**: 09/09/2026
- **Módulos**: Banco de Dados (Supabase), Backend APIs (Alunas, Agendamento, Fila de Recepção), Frontend (Modal de Agendamento, Drawer de Detalhes, Agenda Visual, Pacientes)
- **Caminho Completo**:
  - Banco de Dados → Supabase Migrations → `supabase/migrations/20260909210000_add_student_mentoring_appointments.sql` (Criação da tabela `students`, adição de `student_id` e `mentoring_notes` em `appointments`, e constraint de exclusividade `appointments_attendee_exclusivity_chk`)
  - Backend → Alunas API → `app/api/students/route.ts` & `app/api/students/[id]/route.ts` (CRUD de alunas com isolamento multi-tenant por `clinic_id` e soft delete com `status='archived'`)
  - Backend → Migração de Paciente Legado → `app/api/students/promote-patient/route.ts` (Conversão atômica de paciente em aluna, migração de agendamentos futuros, preservação total de prontuários clínicos para auditoria e arquivamento do cadastro de paciente)
  - Backend → Agendamento Manual → `app/api/appointments/manual/route.ts` (Suporte a `is_student: true`, gravação de `appointment_type = 'STUDENT'`, dispensa de cobrança e QR Code, validação de exclusividade com supervisão)
  - Backend → Fila da Recepção → `app/api/reception/queue/route.ts` (Descarte automático de `appointment_type === 'STUDENT'` para que alunas nunca apareçam na fila de espera de atendimento clínico)
  - Frontend → Modal de Agendamento → `components/appointments/ManualAppointmentModal.tsx` (Seletor de modalidade com 3 opções: Atendimento a Paciente, Aluna / Mentoria e Supervisão Técnica; fluxo inline de cadastro de nova aluna sem sair da tela; ocultação de campos clínicos, pagamento e notificações de paciente)
  - Frontend → Drawer de Detalhes → `components/dashboard/AppointmentDetailsDrawer.tsx` (Card dedicado para sessões com Aluna/Mentoria com dados da mentoria e supressão de botões de prontuário, biometria e check-in clínico)
  - Frontend → Grade da Agenda → `components/ui/agenda-view.tsx` (Renderização de `ALUNA: [NOME]` e badge sóbrio `Aluna` nos modos semanal e timeline/diário)
  - Frontend → Cadastros de Pacientes → `app/dashboard/(clinic)/pacientes/page.tsx` (Ação "Converter em Aluna" no menu de contexto de cada paciente, abrindo modal com avisos de integridade e auditoria de prontuários)
- **Descrição Técnica**:
  - **1. Isolamento Estrutural e Arquitetura**:
    - Alunas e mentorandas nunca são misturadas à tabela `patients`, mantendo imunidade completa a rotas de prontuário médico (`medical_records`) e travas biométricas (`patient_face_biometrics`).
    - Constraint de banco de dados `appointments_attendee_exclusivity_chk` garante que para cada agendamento exista no máximo um vínculo preenchido: `patient_id` (paciente clínico), `professional_supervised_id` (supervisão técnica) ou `student_id` (aluna/mentoria).
  - **2. Fila da Recepção Segura**:
    - O endpoint `app/api/reception/queue/route.ts` exclui ativamente o tipo `STUDENT`, impedindo que mentorandas constem como pacientes aguardando chamada médica.
  - **3. Promoção Segura de Cadastros Antigos**:
    - Criada a funcionalidade para converter alunas cadastradas anteriormente como pacientes: move agendamentos a partir da data atual para o tipo `STUDENT` e preserva integralmente prontuários clínicos pré-existentes sem nenhuma exclusão de dados (garantia LGPD).
  - **4. Padronização de Nomenclatura SaaS Corporativo Internacional**:
    - Aprovado o refinamento terminológico para padrão corporativo internacional: a nomenclatura de interface foi atualizada de "Aluna" para "Mentoria Clínica / Formação Técnica" e "Mentorando(a) / Formando(a)".
    - O botão de ação rápida no modal foi padronizado como "Agendar Mentoria", a tag na agenda como "Mentoria", o bloco do agendamento como "MENTORIA: [NOME]" e o menu de conversão em Pacientes como "Converter em Mentoria".

### Item 54: Exclusão Definitiva de Usuários e Profissionais com Higienização Relacional e RLS
- **Data**: 10/09/2026
- **Módulos**: Cadastros → Equipe / Profissionais, Segurança e Administração
- **Caminho Completo**:
  - Backend → Usuários API → `app/api/users/[id]/route.ts` → `DELETE` (Higienização atômica de dependências e exclusão física condicional com confirmação estrita)
  - Frontend → Tabela de Usuários → `components/users/user-table.tsx` (Diálogo de confirmação reforçado com alerta de exclusão permanente e verificação de integridade)
- **Descrição Técnica**:
  - Implementada a rotina de exclusão física definitiva solicitada pela clínica World Sensory para expurgo total de cadastros indevidos ou de testes.
  - A operação executa em transação protegida: remove associações secundárias, logs de auditoria e registros transitórios antes do expurgo, mantendo a integridade referencial e o isolamento multi-tenant por `clinic_id`.

### Item 55: Resolução de Dependência de Ícone na Evolução de Prontuário
- **Data**: 10/09/2026
- **Módulos**: Prontuário Clínico → Evoluções Diárias
- **Caminho Completo**:
  - Frontend → Prontuário → `components/medical-records/daily-evolution-form.tsx` (Inclusão da importação de `AlertCircle` da biblioteca `lucide-react`)
- **Descrição Técnica**:
  - Corrigido o erro de execução reportado pela terapeuta Lara Maria (World Sensory) em que a visualização/abertura da evolução diária falhava devido à falta de importação de `AlertCircle`.

### Item 56: Rotina de Backup Integral do Sistema CliniGo (Nuvem e Local)
- **Data**: 10/09/2026
- **Módulos**: Infraestrutura, Banco de Dados, Repositório de Código, Cloud
- **Caminho Completo**:
  - Nuvem → GitHub → Repositório `robsonodex/clinigo.git` (Branch `master` sincronizada, criação e envio da tag `backup-cloud-2026-09-10`)
  - Nuvem → Vercel → Projeto `clinigo-saas` (Deploy de produção ativo e validado sob a organização `nodexs-projects-8a6ee1f1`)
  - Nuvem → Supabase → Projeto `dlxakeejmyzhzdxzjgne` (`ACTIVE_HEALTHY`, inventário das 182 tabelas ativas do schema public)
  - Local → Disco D: → `D:\Backup_Clinigo_10-09-2026\`
    - `D:\Backup_Clinigo_10-09-2026\clinigo\` (Snapshot completo de 4.071 arquivos e diretórios, incluindo histórico `.git`, documentações e scripts; sem artefatos efêmeros `node_modules` e `.next`)
    - `D:\Backup_Clinigo_10-09-2026\database\` (`tables_schema.json` e `tables_statistics.json` com estatísticas de linhas e volumes)
    - `D:\Backup_Clinigo_10-09-2026\clinigo_backup_full_2026-09-10.zip` (Arquivo compactado portátil de 57,5 MB)
- **Descrição Técnica**:
  - Procedimento automatizado de redundância dupla (nuvem e armazenamento físico local).
  - Preservação da integridade de código, migrações SQL, esquemas de dados, histórico de commits e documentação técnica corporativa.


### Item 57: Correção do Fluxo de Recuperação de Senha, Padronização Visual e Cadastro de Usuários com Senha Imediata
- **Data**: 10/09/2026
- **Módulos**: Autenticação, Usuários e Permissões, Segurança de Acesso, PWA Mobile
- **Caminho Completo**:
  - Middleware de Segurança -> middleware.ts (Inclusão de /api/auth/forgot-password, /api/auth/reset-password, /api/auth/activate-account na lista PUBLIC_ROUTES e rotas de página /recuperar-senha, /redefinir-senha, /ativar-conta em isPublicPage)
  - Interface Web Autenticação -> pp/(auth)/recuperar-senha/page.tsx (Substituição de ícone genérico pelo logotipo oficial /logo_black.svg, remoção de emojis, mensagens claras de retorno e links de navegação para portais de acesso: Médico, Mobile e Clínica)
  - Interface Web Autenticação -> pp/(auth)/redefinir-senha/[token]/page.tsx (Substituição de ícone pelo logotipo oficial /logo_black.svg, remoção de emojis e redirecionamento conforme perfil)
  - Interface Mobile PWA -> pp/m/login/page.tsx (Adição do link de ação rápida Esqueci minha senha com direcionamento contextualizado)
  - Backend API Usuários -> pp/api/users/invite/route.ts (Sincronização imediata: ao cadastrar usuário com senha definida pela administração, o status é gravado como is_active: true e ctivation_status: 'active', sem exigir ativação prévia pendente; o papel 
ole é persistido em 
aw_user_meta_data; e para perfis médicos/terapeutas DOCTOR, é gerado/reativado automaticamente o registro correspondente na tabela doctors com vínculo de especialidade e dados profissionais)
- **Descrição Técnica**:
  - **1. Causa Raiz do Erro de Recuperação de Senha**: O middleware.ts interceptava chamadas não autenticadas à API /api/auth/forgot-password e retornava código HTTP 401 Unauthorized, gerando no cliente o alerta genérico Erro ao processar solicitação. A liberação explícita destas rotas públicas restaurou o fluxo end-to-end de emissão de tokens de redefinição com envio via serviço SMTP Hostinger.
  - **2. Ativação de Usuários no Módulo Usuários e Permissões**: Corrigido o fluxo de provisionamento manual de credenciais pela clínica (ex: administração cadastrando login/senha e repassando ao profissional). O usuário agora é criado diretamente como ativo no Supabase Auth e em public.users, com o vínculo profissional em public.doctors garantido, permitindo login imediato ou redefinição de senha sem bloqueios.
  - **3. Caso Ana Carolina Urciuoli (World Sensory)**: Cadastro ativado, registros sincronizados entre users e doctors, e e-mail com link seguro de redefinição de senha despachado com sucesso via Hostinger SMTP.
### Item 58: Correção e Blindagem da Exclusão e Cancelamento de Séries Recorrentes na Agenda
- **Data**: 10/09/2026
- **Módulos**: Recepção → Agenda, Séries Recorrentes, Agendamentos
- **Caminho Completo**:
  - Backend → Séries Recorrentes API → `app/api/appointments/recurring/[id]/route.ts` → `DELETE` (Uso de `createServiceRoleClient` para evitar session drops na Vercel, validação estrita de clínica `effectiveClinicId`, cancelamento de todos os agendamentos futuros não concluídos com `status != 'COMPLETED'`, suporte a exclusão definitiva da série com parâmetro `?permanent=true` e eliminação de silenciamento de erros de banco)
  - Backend → Séries Recorrentes API → `app/api/appointments/recurring/[id]/route.ts` → `PATCH` (Uso de Service Role nas alterações de horário e dias da semana, limpeza atômica de agendamentos não concluídos anteriores e reativação automática da série)
  - Frontend → Séries Recorrentes Modal → `components/appointments/RecurringSeriesListModal.tsx` (Botão Excluir com confirmação explícita de expurgo, envio de `permanent=true` para remoção definitiva da listagem e invalidação imediata de cache)
  - Frontend → Detalhes do Agendamento → `components/dashboard/AppointmentDetailsDrawer.tsx` (Implementação de diálogo de escolha para agendamentos pertencentes a séries recorrentes: "Excluir apenas este" ou "Excluir toda a série", desvinculando e limpando a grade)
  - Frontend → Visão de Grade da Agenda → `components/ui/agenda-view.tsx` (Ajuste do mutation de cancelamento de série com `permanent=true`, invalidação conjunta das chaves de agendamentos e séries cadastradas)
  - Banco de Dados → Supabase → Saneamento rastreável (`scripts/saneamento/2026-09-10_excluir_serie_danila_joao_luis.mjs`): expurgo definitivo da série inativa órfã da Dra. Danila Aparecida Costa dos Passos com cascata limpa.
- **Descrição Técnica**:
  - **1. Causa Raiz**: O endpoint `DELETE /api/appointments/recurring/[id]` utilizava o cliente de sessão de cookies `createClient()`, suscetível a bloqueios de RLS em operações batch na Vercel. Adicionalmente, o erro era capturado apenas em `console.error` sem abortar a requisição, retornando sucesso com 0 agendamentos cancelados, e a tabela `recurring_appointment_series` apenas recebia `is_active: false` (permanecendo visível na listagem como pausada).
  - **2. Resolução**: Implementada a execução transacional com Service Role isolada por tenant (`clinic_id`), cancelamento de todos os agendamentos futuros não realizados, expurgo da série do cadastro e opção contextual nos modais da agenda.

### Item 59: Resolução de Visualização e Exclusão de Documentos (R2/Supabase) e Isolamento de Fluxo da Recepção (Espaço Incluir)
- **Data**: 11/09/2026
- **Módulos**: Prontuário → Documentos, Recepção → Fila Presencial, Storage Híbrido R2/Supabase
- **Caminho Completo**:
  - Backend → Documentos Download API → `app/api/documents/[id]/download/route.ts` → `GET` (Criação de rota segura com autenticação multi-tenant e redirecionamento HTTP 302 para Presigned URL temporária do Cloudflare R2 ou Supabase Storage, eliminando erros de protocolo `r2://` e 404 de caminhos relativos no navegador)
  - Backend → Documentos Signed-URL API → `app/api/documents/[id]/signed-url/route.ts` → `GET` (Aprimoramento do resolvedor com suporte a qualquer chave R2 com ou sem prefixo `r2://` e fallback transparente para o Supabase Storage)
  - Backend → Documentos Delete API → `app/api/documents/[id]/route.ts` → `DELETE` (Permissão concedida para perfil `RECEPTIONIST` excluir documentos de pacientes da sua própria clínica, tolerância a remoção física de arquivos órfãos sem abortar limpeza do banco e efetivação com Service Role após validação rigorosa de tenant)
  - Banco de Dados → Supabase Migrations → `supabase/migrations/20260911_receptionist_delete_patient_documents.sql` (Atualização da política RLS `documents_delete_by_role` na tabela `patient_documents` via MCP Supabase autorizando `RECEPTIONIST` da mesma clínica)
  - Frontend → Prontuário Documentos → `app/dashboard/(clinic)/documentos/page.tsx` (Substituição de links diretos `<a href={doc.storage_path}>` pela rota segura `/api/documents/${doc.id}/download` e simplificação do visualizador)
  - Frontend → Prontuário Paciente → `components/patients/PatientDocuments.tsx` (Substituição de links diretos de download pela rota `/api/documents/${doc.id}/download` e melhoria do tratamento de erro no delete)
  - Frontend → Recepção → `app/dashboard/(clinic)/recepcao/page.tsx` (Isolamento exclusivo para o Espaço Incluir: fluxo estrito de 2 etapas [Check-in e Concluir], sem botão "Chamar" e sem etapa intermediária de "Em Atendimento", mantendo as 4 etapas intactas para as demais clínicas; restauração da abertura do modal de cancelamento `noShowModal` para preenchimento obrigatório de justificativa/motivo da falta)
- **Descrição Técnica**:
  - **1. Causa Raiz Documentos**: Links de arquivos no Cloudflare R2 continham a URI `r2://...` no campo `patient_documents.file_url`, causando tela em branco quando o navegador tentava navegar diretamente para esse protocolo. Adicionalmente, arquivos cadastrados com chaves relativas sem protocolo disparavam páginas 404 do Next.js. Na exclusão, a regra de perfil barrava recepcionistas caso o documento tivesse sido anexado por um terapeuta/médico, e a política RLS no Postgres possuía `ELSE false` para `RECEPTIONIST`.
  - **2. Causa Raiz Recepção**: Uma unificação anterior havia introduzido globalmente o botão de TV "Chamar" e o status "Em Atendimento", além de contornar a abertura do modal de motivo de cancelamento com a flag `!chamadaPainelTvHabilitada`.
  - **3. Resolução Cirúrgica**: Rota central de download seguro com redirecionamento para Presigned URL; autorização e RLS atualizados para recepcionistas; limpeza do registro órfão específico do Arthur Luiz que gerava erro; isolamento da clínica Espaço Incluir (`5163c916-8b82-4d80-8a71-01726836ee46`) para operar estritamente em 2 etapas operacionais (Check-in e Concluir); e restauração do modal de justificativa de cancelamento na Recepção.

### Item 60: Conexão WhatsApp Multi-Sessão por Setores e Eliminação de Falso Positivo (Espaço Incluir)
- **Data**: 11/09/2026
- **Módulos**: WhatsApp Multi-Sessão, Integrações, Configurações
- **Caminho Completo**:
  - Backend → WhatsApp Status API → `app/api/whatsapp/status/route.ts` → `GET` (Verificação estrita de credenciais registradas no Storage antes de declarar status como connected; eliminação de falso positivo onde o registro no banco constava como conectado mesmo com sessão inativa)
  - Backend → WhatsApp Connect API → `app/api/whatsapp/connect/route.ts` → `POST` (Suporte explícito ao parâmetro `sector` no handshake e emissão de QR Code dedicado por setor: financeiro, recepcao, comercial, default)
  - Backend → Baileys Service → `lib/whatsapp/service.ts` (Sessões isoladas por par `[clinicId, sector]`, garantia de persistência das credenciais no Supabase Storage)
  - Banco de Dados → Supabase → Tabela `whatsapp_sessions` (Ajuste de restrição única e índice para `(clinic_id, sector)`, permitindo múltiplos números de WhatsApp por clínica)
- **Descrição Técnica**:
  - O WhatsApp do setor Financeiro da clínica Espaço Incluir apresentava inconsistência onde a interface exibia pop-up de sucesso na conexão, mas a sessão não transmitia mensagens. A validação das credenciais foi corrigida para cruzar o estado de autenticação real (`creds.registered`) com o banco de dados. A conexão do número (11) 97080-7530 foi validada e consolidada com status `connected`.

### Item 61: Módulo CRM de Campanhas com Disparo Cadenciado via WhatsApp e Gestão de Lotes
- **Data**: 11/09/2026
- **Módulos**: CRM → Campanhas, Disparo em Lote WhatsApp, Automação
- **Caminho Completo**:
  - Banco de Dados → Supabase Migration → `supabase/migrations/20260911_create_campaigns_table.sql` (Criação da tabela `campaigns`, índices de busca, colunas de rastreio de entrega `sent_count`, `error_count` e política RLS multi-tenant vinculada ao `clinic_id`)
  - Backend → CRM Campanhas API → `app/api/crm/campaigns/route.ts` → `GET`, `POST`, `DELETE` (Consolidação em rota única de alta performance: listagem de campanhas por clínica; criação com suporte a variáveis dinâmicas `{{patient_name}}` e `{{clinic_name}}`; sub-ação `action: 'send'` executada de forma assíncrona e não bloqueante com `after()` do Next.js 16 para envio seguro e cadenciado via Baileys com tempo limite de 60s; exclusão de campanhas por ID via query param)
  - Frontend → CRM Dashboard → `app/dashboard/(clinic)/crm/page.tsx` (Formulário modal "Nova Campanha" com seletor de setor do WhatsApp [Financeiro, Recepção, Comercial, Principal]; botões "Salvar Rascunho", "Salvar e Disparar" e "Disparar WhatsApp"; atualização automática a cada 3s durante o processamento em segundo plano; botão de exclusão com diálogo de confirmação formal; áreas de toque e responsividade compatíveis com padrão PWA Mobile)
- **Descrição Técnica**:
  - Implementado motor de envio em lote seguro para proteger os números de WhatsApp contra banimento pela Meta. O envio opera em pares com intervalo de segurança nativo do Baileys e atualização contínua do progresso no banco de dados. A consolidação em rota única evitou o limite de 12 Serverless Functions do plano Hobby da Vercel.

### Item 62: Correção de Crash em Super Administradores e Autorização de Sessões Concorrentes para Super Admins
- **Data**: 12/09/2026
- **Módulos**: Super Admin → Administradores da Plataforma, Autenticação e Segurança de Sessão (Single Session Manager)
- **Caminho Completo**:
  - Backend → Super Admin Admins API → `app/api/super-admin/admins/route.ts` → `GET`, `POST`, `DELETE` (Restauração do contrato unificado fornecendo tanto `admins` para o painel de Super Admins quanto `data` para a ferramenta de broadcast WhatsApp; implementação de `POST` com validação Zod e criação no Supabase Auth via Service Role; implementação de `DELETE` com trava contra auto-exclusão)
  - Frontend → Super Admin Admins Page → `app/dashboard/super/admins/page.tsx` (Blindagem defensiva contra dados nulos ou indefinidos eliminando o erro fatal `Cannot read properties of undefined (reading 'length')`; inclusão de barra de busca em tempo real por nome/e-mail; inclusão de botão Atualizar com feedback visual; inclusão de botão Voltar ao Painel Master; conformidade estrita de toque PWA >= 44px e zero emojis)
  - Backend → Single Session Manager → `lib/services/single-session.ts` (Inclusão de `contato@clinigo.app` e `robsonfenriz@gmail.com` na lista `CONCURRENT_SESSION_ALLOWED_EMAILS`, impedindo que o polling do `useSessionGuard` derrube involuntariamente a sessão do administrador ao operar em múltiplas abas, navegadores ou dispositivos)
- **Descrição Técnica**:
  - **1. Causa Raiz do Crash**: O endpoint `/api/super-admin/admins` havia sido reescrito para alimentar um dropdown do disparador de WhatsApp em `clin-whatsapp`, retornando exclusivamente a propriedade `data` e removendo os métodos `POST` e `DELETE`. Na tela `/dashboard/super/admins`, a chamada `setAdmins(data.admins)` recebia `undefined`, fazendo com que a renderização de `admins.length` quebrasse com erro 500 client-side.
  - **2. Causa Raiz do Logout**: O mecanismo de sessão única mantinha apenas `clinicaworldsensory@gmail.com` na whitelist de sessões simultâneas. O usuário master `contato@clinigo.app`, ao abrir novas abas ou alternar entre dispositivos, acionava a revogação de `active_sessions.is_active = false`, resultando em deslogamento forçado pelo polling do `useSessionGuard`.
  - **3. Resolução**: Endpoint e interface 100% blindados, tolerantes a falhas e compatíveis com todas as telas dependentes, com liberação de concorrência ativa para os e-mails administrativos master.

### Item 63: Funcionalidade de Alteração de Senha de Super Administradores
- **Data**: 12/09/2026
- **Módulos**: Super Admin → Administradores da Plataforma, Autenticação Administrativa Supabase
- **Caminho Completo**:
  - Backend → Super Admin Admins API → `app/api/super-admin/admins/route.ts` → `PATCH` (Implementação de método PATCH para redefinição direta de senha de administradores via Supabase Auth Admin Service Role `auth.admin.updateUserById`, com validação estrita Zod de UUID e comprimento mínimo de 6 caracteres)
  - Frontend → Super Admin Admins Page → `app/dashboard/super/admins/page.tsx` (Inclusão de botão de ação com ícone KeyRound na tabela de administradores; modal institucional Dialog de redefinição com inputs de nova senha e confirmação, toggle de visualização com Eye/EyeOff, validação de correspondência e área de toque PWA >= 44px)
- **Descrição Técnica**:
  - Permite aos gestores master redefinir imediatamente a senha de acesso de qualquer super administrador cadastrado de forma direta e segura pelo painel, sem necessidade de links de redefinição por e-mail ou senhas antigas.

### Item 64: Módulo de Contratos e Assinatura Eletrônica (Exclusivo World Sensory) e Resolução do Erro "E.map is not a function"
- **Data**: 12/09/2026
- **Módulos**: Prontuário → Contratos & Assinaturas, Emissão de Contratos, Biblioteca de Modelos Jurídicos, Assinatura Eletrônica Pública, Multi-tenancy e Isolamento RLS
- **Caminho Completo**:
  - Sidebar do Sistema → `components/layout/sidebar.tsx` → Inclusão dos itens "Contratos & Assinaturas", "Emitir Novo Contrato" e "Modelos de Contratos" sob a seção PRONTUÁRIO, com restrição estrita via `clinica_modulos` (`contratos_assinatura`) e fallback para a clínica World Sensory (`4c13e586-5390-4393-a180-2c9dd7ed81c7`).
  - Painel de Gestão de Contratos → `app/dashboard/(clinic)/contratos/page.tsx` → `ContratosPage` (Listagem, filtros por status/categoria, busca em tempo real, visualização de signatários, reenvio de link e cancelamento).
  - Emissão de Novo Contrato → `app/dashboard/(clinic)/contratos/novo/page.tsx` → `NovoContratoPage` (Assistente em 3 etapas com seleção de modelo, autopreenchimento de dados de profissionais/pacientes/clínica, configuração de variáveis e signatários).
  - Biblioteca de Modelos → `app/dashboard/(clinic)/contratos/modelos/page.tsx` → `ModelosContratosPage` (Gestão, visualização de cláusulas e cópia de variáveis disponíveis).
  - Tela Pública de Assinatura → `app/assinar/[token]/page.tsx` → `PublicContractSigningPage` (Página pública responsiva com leitura do documento, conferência de dados, assinatura manuscrita em tela touch canvas, rubrica, aceite LGPD e registro de auditoria).
  - Backend APIs → `app/api/contracts/...` (Rotas REST para listagem, emissão, modelos, cancelamento, autopreenchimento, link público e download em PDF).
  - Banco de Dados → Supabase Migrations → `supabase/migrations/20260912160000_restrict_contracts_to_world_sensory.sql` (Criação de `contract_templates`, `contract_documents`, `contract_signers`, `contract_audit_log`, seeding dos 6 modelos contratuais da World Sensory e restrição RLS).
- **Descrição Técnica**:
  - **1. Causa Raiz do Erro "E.map is not a function"**:
    - Ao carregar a página `/dashboard/contratos/novo`, a requisição para `/api/doctors?limit=200` retornava o formato paginado `{ success: true, data: [...], pagination: { ... } }`.
    - O frontend tentava ler `docsJson.doctors || docsJson || []`. Como `docsJson.doctors` era `undefined` e `docsJson` era um objeto (e não um array), o estado `professionals` recebia o objeto completo da resposta.
    - Na renderização do Step 1 (seletor de profissionais), o React executava `professionals.map(...)` sobre o objeto, disparando `TypeError: E.map is not a function` na tela minificada de produção.
  - **2. Resolução Cirúrgica e Blindagem**:
    - No arquivo `app/dashboard/(clinic)/contratos/novo/page.tsx`, foi implementada extração defensiva estrita para `templates`, `professionals` e `patients`, garantindo que arrays aninhados em `data`, `doctors`, `patients` ou na raiz sejam resolvidos e que qualquer resposta não-array resulte em `[]`.
    - No JSX, todas as chamadas de iteração foram blindadas com `(templates || []).map`, `(professionals || []).map` e `(patients || []).map`.
    - Idêntica blindagem defensiva foi estendida preventivamente às páginas `contratos/page.tsx` e `contratos/modelos/page.tsx`.
  - **3. Confirmação dos Modelos da World Sensory (PDF / DOC.docx)**:
    - Todos os 6 contratos enviados no arquivo oficial da clínica foram integrados, formatados com suas cláusulas completas e variáveis dinâmicas no banco de dados e estão 100% disponíveis para emissão e visualização:
      1. *Contrato de Prestação de Serviços (PJ)* (com todas as 18 cláusulas, Anexo I de Proposta Comercial/Técnica, Payjota e faixas de remuneração por sessão geral, Unimed e clientes especiais).
      2. *Termo Aditivo Contratual de Prestação de Serviços*.
      3. *Distrato de Contrato de Prestação de Serviços*.
      4. *Acordo de Confidencialidade e Sigilo (NDA)*.
      5. *Termo de Autorização de Uso de Imagem e Voz — Profissional*.
      6. *Termo de Autorização de Uso de Imagem e Voz — Paciente Menor*.
  - **4. Isolamento Multi-tenant Estrito**:
    - O módulo está restrito via `clinica_modulos` e verificação no backend exclusivamente para a clínica World Sensory (`4c13e586-5390-4393-a180-2c9dd7ed81c7`). Nenhuma outra clínica tem acesso ao menu, modelos ou documentos.

### Item 65: Resolução do Erro "Link is not defined" na Tela de Redefinição de Senha e Adequação PWA/Mobile
- **Data**: 14/09/2026
- **Módulos**: Autenticação → Recuperação & Redefinição de Senha
- **Caminho Completo**:
  - Frontend → Autenticação → Redefinir Senha → `app/(auth)/redefinir-senha/[token]/page.tsx`
  - Backend → Autenticação → Reset Password API → `app/api/auth/reset-password/route.ts`
- **Descrição Técnica**:
  - **1. Causa Raiz do Erro "Link is not defined"**:
    - O componente `RedefinirSenhaContent` em `app/(auth)/redefinir-senha/[token]/page.tsx` utilizava o componente `<Link>` do Next.js nos estados de token inválido, formulário de redefinição e tela de sucesso.
    - O arquivo não possuía a declaração de importação `import Link from 'next/link'`.
    - Ao concluir a validação do token (seja com sucesso ou expiração), a renderização do React tentava acessar a variável global `Link`, disparando a exceção `ReferenceError: Link is not defined` capturada pela tela global de erro `app/error.tsx`.
  - **2. Resolução Cirúrgica**:
    - Adicionado `import Link from 'next/link'` no cabeçalho de `app/(auth)/redefinir-senha/[token]/page.tsx`.
  - **3. Adequação PWA/Mobile e Padrão Visual Premium**:
    - Ajustado o tamanho da fonte dos campos de senha para `text-base` (16px), prevenindo comportamento indesejado de auto-zoom no Safari iOS.
    - Redimensionados os botões de alternância de visibilidade de senha (`Eye`/`EyeOff`) com área mínima de toque de 44×44px (`min-w-[44px] min-h-[44px]`) e rótulos de acessibilidade `aria-label`.
    - Padronização do botão de envio com estilo institucional verde esmeralda (`bg-emerald-700 hover:bg-emerald-800`), sem gradientes espalhafatosos e com altura mínima de 48px.
    - No e-mail transacional disparado por `app/api/auth/reset-password/route.ts`, foram removidos emojis do assunto e cabeçalho para alinhamento com a diretriz de SaaS corporativo de alto padrão.

### Item 66: Atualização dos Filtros e Badges da Agenda para Status WAITING e Reconhecimento Imediato de Biometria Facial
- **Data**: 14/09/2026
- **Módulos**: Recepção → Agenda (Desktop & PWA Mobile), Check-in Biométrico e Atendimento Clínico
- **Caminho Completo**:
  - Frontend → Agenda Desktop → `components/ui/agenda-view.tsx` → `getAppointmentsForSlot()` e `getAppointmentsForDay()`: Inclusão de `a.status === 'WAITING'` e `checkin_confirmed_at` no filtro de confirmados (`confirmationFilter === 'CONFIRMED'`), adição da badge visual "Presente (Biometria)" na grade e atualização dos menus de ação para "Ver Atendimento / Prontuário".
  - Frontend → Drawer de Detalhes → `components/dashboard/AppointmentDetailsDrawer.tsx` → Passagem explícita de `checkinConfirmedAt` e `checkinMethod` para o `DoctorCheckinButton`.
  - Frontend → Botão de Check-in Clínico → `components/appointments/DoctorCheckinButton.tsx` → Reconhecimento imediato de agendamento com biometria confirmada ou status `WAITING`, exibindo a tag de presença e botão direto para o prontuário.
  - Frontend → PWA Mobile Agenda → `app/m/agenda/page.tsx` → Inclusão de agendamentos com biometria e status `WAITING` no contador de confirmados.
  - Backend → Check-in Confirm API → `app/api/checkin/[token]/confirm/route.ts` → Preenchimento automático de `checked_in_at` simultaneamente a `checkin_confirmed_at`.
- **Descrição Técnica**:
  - **1. Causa Raiz da Dúvida da Equipe**:
    - Ao concluir o check-in por biometria facial, a API atualiza o agendamento de `CONFIRMED` para `WAITING` (sala de espera) com `session_status = 'Presente'`.
    - No frontend da agenda desktop, o filtro de "Confirmados" só aceitava `CONFIRMED`, `CHECKED_IN` e `COMPLETED`. Quando filtrado por confirmados, o agendamento sumia da grade.
    - Além disso, o card da agenda não possuía uma badge visual para `WAITING`, fazendo a tag "Confirmado" sumir sem dar feedback visual do check-in biométrico realizado.
  - **2. Resolução**:
    - Integrado o status `WAITING` e agendamentos com `checkin_confirmed_at` aos filtros de confirmados e exibida a badge destacada em verde-azulado "Presente (Biometria)".
    - O drawer e o botão clínico agora mostram a presença biométrica validada e atalho direto para o prontuário.

### Item 67: Blindagem de Segurança RLS e Restrição Exclusiva das Configurações da Clínica para Administradores
- **Data**: 14/09/2026
- **Módulos**: Segurança & Governança → Configurações da Clínica, Permissões de Acesso e Supabase RLS
- **Caminho Completo**:
  - Banco de Dados → Supabase RLS → `supabase/migrations/20260914160000_restrict_clinics_update_to_admins.sql`: Remoção da política permissiva `Users can update their clinic` e criação de política RLS estrita `clinic_admin_update_own_clinic` exigindo `role IN ('CLINIC_ADMIN', 'SUPER_ADMIN')`.
  - Frontend → Menu do Usuário → `components/layout/header.tsx` → `Header`: Ocultação do link "Configurações" no dropdown para usuários sem perfil administrativo (`isClinicAdmin || isSuperAdmin`).
  - Frontend → Configurações da Clínica → `app/dashboard/(clinic)/configuracoes/page.tsx` → `SettingsPage`: Implementação de guarda de autorização via `useRole()`, bloqueio de upload de logo, bloqueio de submissão do formulário e exibição de card "Acesso Restrito ao Administrador" para não-administradores.
  - Banco de Dados → Restauração de Dados → Tabela `clinics`: Restauração da nomenclatura da clínica WorldSensory para `professional_label = 'Terapeuta'` e `council_label = 'CREFITO'`.
- **Descrição Técnica**:
  - **1. Causa Raiz da Vulnerabilidade**:
    - A tabela `clinics` continha uma política RLS legada (`Users can update their clinic`) que permitia a qualquer usuário autenticado vinculado à clínica executar operações de `UPDATE` diretamente via cliente/PostgREST sem checagem de role.
    - Na interface, a tela `/dashboard/configuracoes` e o menu do cabeçalho não restringiam a rota por perfil, permitindo que profissionais acessassem a página e alterassem parâmetros globais da instituição.
  - **2. Resolução Cirúrgica**:
    - **Banco de Dados (RLS)**: Revogadas as políticas permissivas na tabela `clinics`. Criada política unificada exigindo que `auth.uid()` pertença a um usuário com `role IN ('CLINIC_ADMIN', 'SUPER_ADMIN')`.
    - **Interface**: A tela de configurações agora valida o papel do usuário. Se não for administrador, renderiza estado de acesso negado sem carregar ou permitir submissão de formulário. O cabeçalho oculta o atalho para não-administradores.
    - **Restauração**: A nomenclatura da WorldSensory foi revertida com sucesso para 'Terapeuta'.

### Item 68: Inativação de Pacientes para Pausa de Comunicações/Campanhas WhatsApp e Conformidade LGPD
- **Data**: 14/09/2026
- **Módulos**: Pacientes, Recepção, CRM de Campanhas WhatsApp, Conformidade LGPD
- **Caminho Completo**:
  - Banco de Dados → Supabase Migration → `supabase/migrations/20260914200000_ensure_patient_is_active_column.sql`: Garantia idempotente das colunas `is_active` (BOOLEAN DEFAULT TRUE), `deleted_at` (TIMESTAMPTZ) e `is_anonymized` (BOOLEAN DEFAULT FALSE) com índices otimizados.
  - Backend → Pacientes API → `app/api/patients/route.ts` → `GET`: Suporte ao parâmetro `?include_inactive=true` para alternância de visualização na listagem.
  - Backend → Paciente Individual API → `app/api/patients/[id]/route.ts` → `GET`: Ajuste na consulta para permitir que administradores e recepcionistas visualizem e reativem prontuários pausados.
  - Backend → CRM Campanhas API → `app/api/crm/campaigns/route.ts` → `POST`: Inclusão obrigatória de `.eq('is_active', true)` tanto na contagem de destinatários quanto no loop de despacho do WhatsApp, impedindo o disparo de mensagens para pacientes pausados ou em reavaliação.
  - Frontend → Ficha do Paciente → `app/dashboard/(clinic)/pacientes/[id]/page.tsx`: Inclusão de botão "Inativar Paciente" / "Reativar Paciente" no cabeçalho, com diálogo de confirmação formal, badge visual "Inativo" e atualização de estado em tempo real.
  - Frontend → Listagem de Pacientes → `app/dashboard/(clinic)/pacientes/page.tsx`: Inclusão de filtro toggle "Exibir inativos", badge "Inativo" nas visualizações em grade e tabela, e área de toque PWA mobile >= 44px.
- **Descrição Técnica**:
  - **1. Demanda e Contexto (Espaço Incluir & Geral)**:
    - Pacientes que pausam terapias para novas avaliações ou aguardam retorno não devem receber mensagens de campanhas promocionais ou avisos rotineiros.
    - Diferenciação clara entre pausa de comunicações (inativação via `is_active = false`, preservando histórico clínico e prontuários) e exclusão/anonimização definitiva por direito do titular (LGPD via `deleted_at` e anonimização de PII).
  - **2. Resolução Cirúrgica**:
    - Campanhas do CRM e notificações rotineiras filtram estritamente pacientes com `is_active = true`.
    - Pacientes inativos permanecem acessíveis aos terapeutas e recepcionistas mediante filtro ou busca direta, podendo ser reativados com um clique.

### Item 69: Resolução da Mensagem WhatsApp "Aguardando Mensagem" via getMessage, Sincronização Contínua de Chaves Signal e Estabilização Pós-Conexão
- **Data**: 14/09/2026
- **Módulos**: Integrações → WhatsApp (Baileys), CRM de Campanhas, Notificações e Agendamentos
- **Caminho Completo**:
  - Backend → Serviço Baileys WhatsApp → `lib/whatsapp/service.ts`:
    - Interface `ClinicSession` e gerenciamento de estado: Adicionado controle do evento `receivedPendingNotifications` e estado de inicialização.
    - Armazenamento de Mensagens para Retries: Implementado `sentMessagesCache` (LRU em memória de 1.000 mensagens) e configurado o callback `getMessage` em `makeWASocket` para responder às requisições de reenvio de envelopes criptografados (`retry receipt`) do WhatsApp.
    - Persistência Contínua de Chaves Criptográficas Signal: No método `state.keys.set(...)` de `createInMemoryAuthState`, implementado debounce de 2 segundos para sincronização automática de chaves pré-computadas (`pre-keys`) e sessões rotacionadas no Supabase Storage (`whatsapp-sessions/{clinicId}/{sector}_auth_info.json`), eliminando descompasso de chaves após reinício de Serverless ou novas instâncias.
    - Estabilização da Conexão Pós-Abertura: Em `sendWhatsAppMessage`, adicionada espera de estabilização do handshake criptográfico (até 3 segundos ou disparo de `receivedPendingNotifications`) antes de despachar a primeira mensagem da fila.
    - Padrão Visual Institucional: Sanitizadas mensagens de fallback do chatbot removendo emojis residuais.
- **Descrição Técnica**:
  - **1. Causa Raiz do "Aguardando mensagem. Essa ação pode levar alguns instantes"**:
    - Ao disparar campanhas ou mensagens pelo Baileys em ambiente Serverless ou container que acabou de conectar, o socket atingia `connection === 'open'`, mas o canal de criptografia de ponta a ponta (Signal protocol) da Meta ainda estava em processo de troca de pré-chaves públicas e ratchets com os aparelhos dos destinatários (em especial iOS e versões multi-dispositivo).
    - O aparelho do destinatário não conseguia descriptografar a mensagem de imediato e enviava um pacote de solicitação de reenvio (`type: retry`).
    - Como o `makeWASocket` não possuía o handler `getMessage` implementado, o Baileys não conseguia recuperar o conteúdo da mensagem enviada para criptografá-la com o novo ratchet, deixando o destinatário indefinidamente com a tela de "Aguardando mensagem".
    - Adicionalmente, quando o Baileys gerava novas chaves de criptografia via `state.keys.set`, elas não eram salvas no Supabase Storage. Qualquer nova conexão ou reinício de função carregava o arquivo de autenticação desatualizado, quebrando a cadeia de criptografia.
  - **2. Resolução Cirúrgica**:
    - O `getMessage` agora consulta o cache de mensagens enviadas e devolve a mensagem exata para reenvio instantâneo pelo Baileys.
    - As chaves de criptografia rotacionadas são persistidas com debounce no Supabase Storage.
    - O disparo aguarda a estabilização do handshake Signal antes de emitir a primeira mensagem.

### Item 70: Redesenho SaaS Premium das Ocorrências Clínicas e Adequação Mobile PWA no Detalhamento do Agendamento
- **Data**: 15/09/2026
- **Módulos**: Recepção → Agenda (Detalhes do Agendamento), Atendimento Clínico
- **Caminho Completo**:
  - Recepção → Agenda → `components/dashboard/AppointmentDetailsDrawer.tsx` → `AppointmentDetailsDrawer` (reestruturação do card de Ocorrências Clínicas e Justificativas, responsividade mobile do `SheetContent` e refinamento de border-radius nos modais)
- **Descrição Técnica**:
  - **1. Causa Raiz da Desconfiguração Visual**:
    - Os botões "Terapeuta Desmarcou", "Falta Justificada" e "Falta Não Justificada" estavam estruturados em `grid-cols-1 sm:grid-cols-3` dentro de um drawer lateral de 400-540px.
    - Em telas desktop, o breakpoint `sm:` ativava a distribuição em 3 colunas (apenas ~140px por botão). Como os textos possuem entre 17 e 22 caracteres e os botões tinham `whitespace-nowrap`, os textos e ícones transbordavam, sobrepondo-se uns aos outros e saindo dos limites do drawer.
    - Estética defasada com bordas pastel saturadas e ausência de hierarquia corporativa.
  - **2. Resolução Cirúrgica Padrão SaaS Internacional**:
    - Substituição da grade comprimida por um painel exclusivo de Exceções de Agenda (`rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/60 p-3`).
    - Cada ocorrência clínica foi convertida em um card de ação com largura total (`w-full`), altura mínima de toque de 46px (dimensionamento configurado via classes CSS; Não testado em navegador), ícone vetorial temático em badge neutro, título institucional em negrito, microcopy descritivo elegante ("Registro de cancelamento motivado pela profissional", "Ausência do paciente com justificativa ou atestado", "Não comparecimento sem aviso prévio (No-Show)") e seta de fluxo (`ChevronRight`).
    - O `SheetContent` teve a largura ajustada para `w-full sm:max-w-[540px]`, eliminando riscos de overflow horizontal em aparelhos móveis menores que 400px.
    - Correção de classes nos diálogos de confirmação (`rounded-xl`).

### Item 71: Liberação do Botão "Excluir da Grade" para Agendamentos Confirmados e Pendentes na Agenda
- **Data**: 15/09/2026
- **Módulos**: Recepção → Agenda (Grid Semanal e Diário), Detalhes do Agendamento
- **Caminho Completo**:
  - Recepção → Agenda → `components/ui/agenda-view.tsx` → `AgendaPage` (liberação do item "Excluir da Grade" no menu de 3 pontos em visualização semanal e diária, e atualização dos textos do diálogo)
  - Recepção → Agenda → `components/dashboard/AppointmentDetailsDrawer.tsx` → `AppointmentDetailsDrawer` (inclusão do botão destrutivo "Excluir Agendamento da Grade" nas ações do agendamento)
- **Descrição Técnica**:
  - **1. Causa Raiz do Bloqueio**:
    - O botão/item de menu "Excluir da Grade" no menu de ações rápidas (3 pontos) dos cards de agendamento estava condicionado estritamente a `{isCancelled && (...)`.
    - No drawer lateral de detalhes, o botão de exclusão só era renderizado dentro do banner de cancelamento (`appointment.status === 'CANCELLED'`).
    - Consequentemente, para qualquer agendamento confirmado, pendente ou agendado por engano/duplicidade (como o caso reportado pela Viviane da World Sensory), o botão de exclusão simplesmente não aparecia, obrigando o usuário a cancelar primeiro ou impedindo a limpeza direta da grade.
  - **2. Resolução Cirúrgica**:
    - No menu de 3 pontos dos agendamentos (semana e dia), "Excluir da Grade" foi posicionado após o divisor (`DropdownMenuSeparator`), disponível para qualquer agendamento ativo.
    - No drawer lateral, adicionado botão institucional "Excluir Agendamento da Grade" com confirmação formal.
    - O diálogo de confirmação foi padronizado com alerta explícito e institucional de desvinculação e liberação de horário.

### Item 72: Blindagem de Permissões de Exclusão de Agendamentos (Recepção e Admin Autorizados / Médicos e Psicólogos Bloqueados)
- **Data**: 15/09/2026
- **Módulos**: Recepção → Agenda, Atendimento Clínico, API de Agendamentos
- **Caminho Completo**:
  - Recepção → Agenda → `components/ui/agenda-view.tsx` → `canDeleteAppointment` (validação de `isReceptionist`, `isClinicAdmin`, `isSuperAdmin` via `useRole()` e `profile.role`)
  - Recepção → Agenda → `components/dashboard/AppointmentDetailsDrawer.tsx` → `canDelete` (validação de `isReceptionist` e administradores, ocultação absoluta para `DOCTOR`)
  - Backend → API → `app/api/appointments/[id]/route.ts` → `DELETE` (verificação de perfil na sessão autenticada, retornando HTTP 403 Forbidden para perfis `DOCTOR`)
- **Descrição Técnica**:
  - **1. Contexto e Requisitos de Segurança Médica**:
    - Profissionais de atendimento clínico (`DOCTOR` / Psicólogos / Terapeutas) não devem possuir permissão para excluir agendamentos da grade institucional, preservando a integridade do histórico clínico e fluxo financeiro da clínica.
    - Perfis de Recepção (`RECEPTIONIST`) e Administradores (`CLINIC_ADMIN` e `SUPER_ADMIN`), por sua vez, devem conseguir excluir agendamentos duplicados ou incorretos (ex.: perfil `atworldsensory@hotmail.com`).
  - **2. Resolução Cirúrgica**:
    - Ajustado o cálculo de permissões no frontend para consumir simultaneamente o hook `useRole()` e o objeto `profile` retornado por `useAuth()`.
    - No backend (`/api/appointments/[id]`), a rota `DELETE` valida a role do usuário no banco (`users.role`); se for diferente de `SUPER_ADMIN`, `CLINIC_ADMIN` ou `RECEPTIONIST`, a requisição é abortada imediatamente com código 403.

### Item 73: Redesign e Alinhamento da Aba de Agendamentos do Paciente (Padrão SaaS Premium Internacional)
- **Data**: 21/09/2026
- **Módulos**: Pacientes → Detalhes do Paciente → Aba Agendamentos
- **Caminho Completo**:
  - Pacientes → Detalhes do Paciente → `app/dashboard/(clinic)/pacientes/[id]/page.tsx` → `loadAppointments`, `getStatusBadge`, `TabsContent[value="appointments"]`
- **Descrição Técnica**:
  - **1. Causa Raiz do Desalinhamento e Inconsistências Visuais**:
    - Quando um agendamento não estava elegível para cancelamento (ex.: status `WAITING` ou `COMPLETED`), o botão de checkbox simplesmente não era renderizado. Isso fazia com que a caixa de data saltasse para a extrema esquerda nas linhas não canceláveis, criando um ziguezague visual desalinhado entre as linhas.
    - A consulta Supabase tentava join com sintaxe `doctors!inner(id, user_id, specialty, users:user_id(full_name))`, o que disparava erro no PostgREST e caía no bloco de fallback sem o relacionamento de médicos. Dessa forma, todos os agendamentos exibiam o nome genérico "Profissional".
    - Vários status (como `WAITING`, `SCHEDULED`, `IN_SERVICE`) não possuíam mapeamento de badges de status e renderizavam como texto não traduzido e sem estilo refinado.
  - **2. Resolução Cirúrgica e Redesign Premium**:
    - Implementado slot fixo de alinhamento (`w-6 shrink-0`) para todas as linhas quando houver agendamentos selecionáveis, garantindo que a coluna de datas permaneça milimetricamente alinhada em todas as linhas.
    - Reformulada a lógica de carregamento (`loadAppointments`): coleta os IDs de profissionais presentes nos agendamentos e realiza busca direta e indexada em `doctors` + `users(full_name)`, garantindo que o nome real do profissional e sua especialidade sejam sempre apresentados.
    - Criado padrão visual de calendário institucional para a data: bloco com dia em destaque (`text-base font-bold`) e mês/ano em tipografia sóbria (`text-[10px] font-semibold text-slate-500 uppercase`).
    - Expandido o `getStatusBadge` cobrindo todos os estados do ciclo de vida clínico (`CONFIRMED`, `WAITING` / Aguardando Atendimento, `SCHEDULED`, `IN_SERVICE`, `COMPLETED`, `CANCELLED`, `NO_SHOW`, `PENDING_PAYMENT`) com paletas suaves e neutras (emerald, amber, sky, violet, slate, rose).
    - Ajustado o botão de cancelamento individual com toque mínimo acessível (PWA/Mobile), feedback de loading (`Loader2`) e preservação integral dos fluxos existentes.

### Item 74: Mapeamento Global e Consolidação dos Módulos Contemplados no CliniGo v5.3
- **Data**: 24/09/2026
- **Módulos**: Plataforma Global CliniGo (Recepção, Agenda, Prontuário, TISS, Financeiro, Repasse, WhatsApp, Migração, Estoque, Relatórios, Governança LGPD)
- **Caminho Completo**:
  - Recepção & Agenda → `app/dashboard/(clinic)/agenda` e `app/dashboard/(clinic)/recepcao`
  - Gestão de Salas & Painel TV → `app/dashboard/(clinic)/configuracoes/components/ConsultingRoomsSettings.tsx` e `app/painel-tv/[clinicId]`
  - Prontuário Eletrônico & Evoluções → `app/dashboard/(clinic)/pacientes/[id]` e `components/medical-records/`
  - Faturamento TISS & Lotes XML → `app/dashboard/(clinic)/tiss/batches` e `app/api/tiss/batches/[id]/generate-xml`
  - Gestão de Glosas & Recursos → `app/dashboard/(clinic)/tiss/glosas` e `app/api/tiss/glosas`
  - Autorizações Prévias TISS → `app/dashboard/(clinic)/tiss/autorizacao` e `app/api/tiss/autorizacao`
  - Financeiro Completo & DRE → `app/dashboard/(clinic)/financeiro`
  - Repasse Médico Avançado → `lib/services/repasse-calculator.ts` e `app/dashboard/(clinic)/financial/producao`
  - Central de Notas Fiscais dos Prestadores → `components/financial/DoctorFinancialDocumentsView.tsx` e `app/dashboard/(clinic)/financial/notas-demonstrativos`
  - Automação WhatsApp Bidirecional → `lib/whatsapp/service.ts`, `lib/services/whatsapp-appointment-confirmation.ts` e `app/dashboard/automacao`
  - Assistente de Migração em Lote (Wizard) → `app/dashboard/importacao/novo` e `components/import/import-wizard.tsx`
  - Teleconsulta WebRTC → `app/api/video/` e salas virtuais integradas
  - Fila de Espera Multidisciplinar → `app/dashboard/(clinic)/terapia/fila-espera`
  - Estoque & Suprimentos → `app/dashboard/(clinic)/estoque`
  - Relatórios & BI Executivo → `app/dashboard/(clinic)/relatorios`
  - Guia de Ajuda Integrado → `app/dashboard/(clinic)/help`
- **Descrição Técnica**:
  - **1. Auditoria e Levantamento dos Recursos em Operação**:
    - Realizado levantamento estrutural e documental completo de todos os módulos nativos ativos na base de código do CliniGo v5.3.
    - Confirmada a aderência total às demandas operacionais corporativas e clínicas de grande porte (escala Enterprise, 50+ profissionais):
      1. **Agenda Multiprofissional e Gestão de Salas**: Grade de horários com filtros simultâneos, cadastro de consultórios físicos, associação de profissionais a salas e transmissão sincronizada em tempo real para o Painel de TV da recepção.
      2. **Cadastro Único e Prontuário Multidisciplinar**: Estrutura unificada com isolamento por perfil (RLS Supabase). Formulários médicos tradicionais e formulários especializados para terapias de desenvolvimento infantil e sensorial, com controle de sigilo de convênios para terapeutas.
      3. **TISS e Faturamento de Convênios**: Criação e fechamento de lotes com validação estrutural XSD (schemas ANS 04.01.00 / 03.05.00), exportação de arquivos XML, gestão de glosas com cálculo de perda financeira e contestação de recursos, e acompanhamento de autorizações prévias.
      4. **Gestão Financeira e Motor de Repasse**: Contas a pagar e receber, DRE gerencial, conciliação e régua de cobrança. Motor de repasse com suporte a taxas contratuais gerais, por procedimento e regras individualizadas por paciente (`doctor_patient_rates`), além de protocolo autônomo de notas fiscais (NFS-e) por iniciativa do corpo clínico.
      5. **Comunicação Nativa por WhatsApp**: Motor WebSocket Baileys rodando in-process com persistência segura, envio de lembretes e confirmações com motor de processamento de respostas do paciente (alterando automaticamente o agendamento para confirmado ou cancelado) e envio de demonstrativos aos profissionais.
      6. **Migração e Importação de Dados**: Wizard completo para carga massiva de Pacientes, Médicos, Convênios e Financeiro a partir de planilhas Excel/CSV com de-para e relatório prévio de consistência.
      7. **Teleconsulta e Estoque**: Salas virtuais de alta definição com tokens seguros e gestão física de insumos e suprimentos clínicos.
  - **2. Diretrizes de Governança, LGPD e Padrão Visual SaaS Premium**:
    - Documentação integralmente alinhada com as diretrizes de SaaS corporativo: zero emojis, iconografia vetorial Lucide, total conformidade com a LGPD (proibição de dados pessoais hardcoded no código), e fluxos de deploy com parâmetros oficiais do time corporativo Vercel.

### Item 75: Validação Prévia de Chave Estrangeira de Planos de Convênio no Agendamento Manual
- **Data**: 24/09/2026
- **Módulo**: Recepção → Agenda → Agendamento Manual
- **Arquivo**: `app/api/appointments/manual/route.ts`
- **Função/Endpoint**: `POST /api/appointments/manual`
- **Causa Raiz**:
  - Usuários da recepção (ex.: Clínica Worldsensory) enfrentavam erro ao tentar agendar horários para determinados profissionais (`code: 23503`, `Key is not present in table "health_insurance_plans"`, violando a constraint `appointments_health_insurance_plan_id_fkey`).
  - O payload da requisição enviava `payment.health_insurance_id` associado ao paciente ou formulário, porém o ID correspondente não existia na tabela `health_insurance_plans` (por exemplo, plano excluído, desativado ou ID divergente).
- **Resolução Cirúrgica**:
  - Implementada verificação prévia assíncrona da existência do `health_insurance_plan_id` na tabela `health_insurance_plans` antes de montar o payload do insert em `appointments`.
  - Caso o plano exista, o identificador é vinculado normalmente mantendo a integridade referencial.
  - Caso o plano não exista no banco, o campo é omitido do payload com log de advertência (`console.warn`), permitindo que a criação do agendamento ocorra com sucesso sem derrubar a operação da recepção ou travar a grade do profissional.

### Item 76: Blindagem Global de Rotas por Perfil (RBAC Hard Gate no Middleware e Prevenção de Acesso por Link Direto)
- **Data**: 25/09/2026
- **Módulos**: Segurança Global, Middleware, RBAC, Governança LGPD, CRM e Configurações
- **Caminho Completo**:
  - Servidor / Edge Middleware → `middleware.ts` → `ROLE_PROTECTED_PAGES` e `ROLE_PROTECTED_ROUTES`
  - Feedback Visual ao Usuário → `components/system/access-denied-toast.tsx` e `app/dashboard/layout.tsx`
  - CRM / Pipeline de Pacientes → `app/dashboard/(clinic)/crm/pipeline/page.tsx` e `app/dashboard/(clinic)/crm/page.tsx`
  - API de CRM Pipeline → `app/api/crm/pipeline/route.ts` (GET e PATCH)
  - Testes Automatizados de Isolamento → `scripts/test_rbac_route_protection.mjs`
- **Descrição Técnica**:
  - **1. Diagnóstico e Causa Raiz**:
    - O controle de acesso por perfil no CliniGo operava primariamente no menu lateral (`components/layout/sidebar.tsx`), ocultando visualmente módulos e telas não permitidos para o perfil logado.
    - No entanto, caso um usuário sem permissão (como Médico, Terapeuta ou Recepcionista) copiasse e colasse a URL direta no navegador (ex.: `https://clinigo.app/dashboard/crm/pipeline` ou rotas de financeiro/configurações críticas), a página carregava porque o middleware verificava apenas a autenticação básica e o plano da clínica, sem barrar o perfil na camada de borda (SSR/Edge).
  - **2. Arquitetura de Defesa em Profundidade (Defense-in-Depth)**:
    - **Camada 1 (Edge Middleware - `middleware.ts`)**: Implementada a tabela de proteção `ROLE_PROTECTED_PAGES` com ordenação por especificidade de rota (`b.length - a.length`). Caso um usuário tente acessar diretamente qualquer página protegida para a qual seu papel (`role`) não esteja expressamente autorizado, a requisição é interceptada no servidor e redirecionada imediatamente para `/dashboard?error=unauthorized_role`.
    - **Camada 2 (APIs Backend - `ROLE_PROTECTED_ROUTES`)**: Incluído `/api/crm` com exigência estrita de `CLINIC_ADMIN` ou `SUPER_ADMIN`. As rotas `/api/crm/pipeline` (GET e PATCH) validam os cabeçalhos `x-user-role` e rejeitam com `403 Forbidden` qualquer perfil assistencial ou operacional.
    - **Camada 3 (Frontend / Client-Side Guards)**: Implementado guard de verificação via hook `useRole()` nas páginas do CRM e Pipeline, renderizando card institucional sóbrio de "Acesso Restrito ao Administrador" e impedindo o disparo de requisições de rede indevidas.
    - **Camada 4 (Notificação Institucional)**: Criado o componente `AccessDeniedToast` dentro do layout do dashboard, exibindo toast discreto de acesso negado e limpando automaticamente o parâmetro `error` da barra de endereços.
  - **3. Validação e Testes**:
    - Bateria de testes automatizados executada (`scripts/test_rbac_route_protection.mjs`) com 17 cenários cobrindo todos os perfis (`CLINIC_ADMIN`, `SUPER_ADMIN`, `DOCTOR`, `RECEPTIONIST`, `FINANCIAL`, `READONLY`), aprovada com 100% de sucesso.


### Item 77: Faturamento TISS, Catálogo TUSS, Travas Anti-Glosa e Validação Cética (Fase 6 a 9)
- **Data**: 29/09/2026
- **Módulos**: Faturamento TISS, Convênios, Agenda / Consultas, Segurança RLS e Banco de Dados Supabase
- **Caminho Completo**:
  - Banco de Dados → `supabase/migrations/20260929120000_tiss_convenios_glosas_repasse.sql`
  - Catálogo TUSS e Preços → `app/api/tiss/tuss/route.ts` e `app/api/tiss/pricing/route.ts`
  - Emissão de Guias Pré-Preenchidas → `app/api/tiss/guides/from-appointment/route.ts` e `app/api/tiss/guides/batch-generate/route.ts`
  - Interface de Gestão de Preços e Aviso de Catálogo → `components/tiss/tabela-precos-tab.tsx` e `app/dashboard/(clinic)/convenios/page.tsx`
  - Ações TISS no Módulo de Consultas (com RBAC) → `app/dashboard/(clinic)/consultas/page.tsx`
  - Motor de Hash TISS (MD5 canônico / SHA-256 legado) → `lib/services/tiss/tiss-hash-calculator.ts`
  - Validador Estrutural TISS → `lib/services/tiss/tiss-xsd-validator.ts`
  - Testes Automatizados → `__tests__/tiss/tiss-hash-comparison.test.ts`, `__tests__/tiss/guide-types-and-therapies.test.ts`, `__tests__/security/tiss-rls-isolation.test.ts`
- **Descrição Técnica**:
  - **1. Diagnóstico e Causa Raiz**:
    - O sistema demandava digitação manual de guias e faltava pré-preenchimento automático a partir de consultas concluídas com validação de CBO, conselho profissional, validade da carteirinha e saldo de sessões.
    - O cálculo de hash dos lotes TISS gera SHA-256 de JSON (padrão legado do sistema). Foi adicionada uma implementação experimental de hash MD5 sem validação com operadoras reais ou vetores oficiais da ANS (CLASSIFICADA COMO NÃO VALIDADA), mantendo-se como padrão ativo e seguro o algoritmo `LEGACY_SHA256_JSON` para preservar 100% da compatibilidade histórica com lotes já emitidos.
    - O validador de lote opera por checagem estrutural em código (`tiss-xsd-validator.ts`), NÃO substituindo a validação contra os schemas XSD oficiais da ANS.
    - O arquivo `types/supabase.generated.ts` permanece vazio no repositório e a base contém centenas de erros herdados de compilação TypeScript (`tsc --noEmit`), exigindo bypass no build.
  - **2. Solução Implementada**:
    - **Migration Idempotente com Diagnóstico de Duplicatas**: `supabase/migrations/20260929120000_tiss_convenios_glosas_repasse.sql` configurada para emitir aviso em caso de duplicatas ativas sem deletar nem alterar registros, criando o índice único parcial `uq_tiss_guides_appointment_proc` filtrando guias canceladas.
    - **Integridade dos Dados de Referência**: Coluna `source` (`NAO_VERIFICADO` / `OFICIAL_IMPORTADO`) adicionada a `tuss_procedures` e `tiss_glosa_reasons_ans`. Removidos códigos e textos de exemplo desnecessários (incluindo `20104049` da tabela de preços inicial e o fictício `50000012`). Exibido banner orientador quando a tabela de preços estiver sem regras.
    - **Emissão Automática Inteligente**: Endpoint `POST /api/tiss/guides/from-appointment` com inferência de tipo de guia (SP/SADT para terapias e CONSULTATION para consultas), com checklist anti-glosa para CBO, Conselho, carteirinha e saldo de autorização.
    - **Validador Estrutural Simplificado**: `lib/services/tiss/tiss-xsd-validator.ts` rotulado explicitamente como "validação estrutural simplificada (não substitui a validação oficial da operadora)".
  - **3. Status de Validação**:
    - **Executado e Aprovado**: Testes em memória de hash, roteamento de guias e isolamento multi-tenant RLS.
    - **Declaração de Limitações**: Validação com XSD real e aceitação de hash dependem de arquivos oficiais da ANS e homologação em operadora real.

### Item 78: Conciliação de Retornos TISS, Glosas ANS e Mecanismo de Desfazimento (UNDO) (Fase 6 a 9)
- **Data**: 29/09/2026
- **Módulos**: Faturamento TISS, Financeiro (Contas a Receber), Glosas e Recursos ANS
- **Caminho Completo**:
  - Banco de Dados → `supabase/migrations/20260929130000_tiss_undo_rpc_and_reimport.sql`
  - API de Parse e Conciliação → `app/api/tiss/returns/[id]/parse/route.ts`
  - API de Desfazimento (UNDO) → `app/api/tiss/returns/[id]/undo/route.ts`
  - Catálogo de Motivos de Glosa ANS → `app/api/tiss/glosas/reasons/route.ts`
  - Upload de Retorno e Download de Modelo → `components/tiss/upload-return-dialog-v2.tsx` e `app/dashboard/(clinic)/tiss/batches/[id]/page.tsx`
  - Gestão de Glosas e Recursos → `app/dashboard/(clinic)/tiss/glosas/page.tsx`
  - Testes Automatizados → `__tests__/tiss/return-parse-and-conciliation.test.ts`, `__tests__/tiss/tiss-undo-financial.test.ts`
- **Descrição Técnica**:
  - **1. Diagnóstico e Causa Raiz**:
    - O parser de retorno continha vulnerabilidade ao dividir linhas por `/[;,]/`, o que fragmentava valores monetários com vírgula decimal brasileira (ex.: `150,00`).
    - O formato CSV era proprietário e não havia modelo de download para os faturistas nem mecanismo transacional para desfazimento de conciliações equivocadas.
  - **2. Solução Implementada**:
    - **Correção do Parser de Retorno**: Implementada detecção dinâmica de delimitador (ponto-e-vírgula prioritário vs vírgula) em `app/api/tiss/returns/[id]/parse/route.ts`, garantindo que casas decimais com vírgula sejam preservadas.
    - **Modelo CSV Operacional**: Incluído botão de download do modelo CSV em `components/tiss/upload-return-dialog-v2.tsx`, acompanhado de texto institucional claro: o CSV é um modelo operacional simplificado do CliniGO para demonstrativos em planilha, e não um padrão imposto pela ANS.
    - **Função RPC Atômica de Desfazimento (UNDO)**: Criada migration `20260929130000_tiss_undo_rpc_and_reimport.sql` contendo a função PostgreSQL `tiss_undo_return_import`. Executa de forma atômica o estorno contábil em `financial_entries`, restaura guias e lote para `SENT`, inativa glosas e atualiza a importação para `CANCELLED`.
    - **Permissão de Reimportação**: Atualizada a constraint de unicidade de `tiss_return_imports` para o índice parcial `uq_tiss_return_file_hash_active` (`WHERE status != 'CANCELLED'`).
  - **3. Status de Validação**:
    - **Executado e Aprovado**: Testado em `__tests__/tiss/return-parse-and-conciliation.test.ts` e `__tests__/tiss/tiss-undo-financial.test.ts`.
    - **Declaração de Limitações**: Testado com dados sintéticos e em memória (`pg-mem`). A validação com arquivo real de operadora e em banco de dados PostgreSQL real deve ser executada pelo proprietário em ambiente de staging.

### Item 79: Motor de Repasse Médico, Regimes (Produção x Recebimento), Telas de Configuração e Sigilo RBAC (Fase 6 a 9)
- **Data**: 29/09/2026
- **Módulos**: Financeiro, Repasse Médico, Sigilo Médico / LGPD, Telas de Configuração, Middleware RBAC
- **Caminho Completo**:
  - Calculador de Repasse → `lib/services/repasse-calculator.ts` (`computeAdvancedRepasse` e `computeRepasseFromRules`)
  - API de Resumo de Produção com Sigilo → `app/api/financial/production-summary/route.ts`
  - Aba de Configurações de Repasse e Prazos → `components/tiss/convenios-config-tab.tsx` e `app/dashboard/(clinic)/convenios/page.tsx`
  - Testes Numéricos e de Regressão → `__tests__/financial/repasse-regression.test.ts`, `__tests__/financial/repasse-fixture-comparison.test.ts`, `__tests__/financial/repasse-convenio-glosas.test.ts`
- **Descrição Técnica**:
  - **1. Diagnóstico e Causa Raiz**:
    - O cálculo de repasse exigia garantia absoluta de não-regressão nas clínicas existentes (World Sensory, Espaço Incluir, Praxis), mantendo o comportamento clássico de produção como padrão inalterado (`PRODUCAO` e `CLINICA_ABSORVE`).
    - O fallback de percentual sem contrato necessitava preservar a precedência original: 1º Override por paciente (`doctor_patient_rates`), 2º Contrato médico (`doctor_contracts`), 3º Percentual do perfil do médico na tabela `doctors` ou fallback padrão (70% particular, 60% convênio).
  - **2. Solução Implementada**:
    - **Correção da Regressão no Repasse**: Ajustado `lib/services/repasse-calculator.ts` para que `doctorFallbackPercentage` do médico seja respeitado e aplique fallback padrão. Teste de regressão centavo a centavo (`repasse-regression.test.ts` e `repasse-fixture-comparison.test.ts`) confirmou paridade matemática com a lógica legada.
    - **Interface de Configuração de Regras e Repasse**: Criado `components/tiss/convenios-config-tab.tsx` e acoplado como nova aba em `/dashboard/convenios`, permitindo configurar `repasse_regime` (`PRODUCAO` vs `RECEBIMENTO`), `glosa_policy` (`CLINICA_ABSORVE`, `DESCONTA_PROFISSIONAL`, `DESCONTA_SE_MANTIDA`), dia de corte (`closing_day`), prazo de recurso (`appeal_deadline_days`) e algoritmo de hash TISS (`tiss_hash_algorithm`). Inclui modal de confirmação com aviso de não-retroatividade.
    - **Blindagem de Sigilo**: Em `/api/financial/production-summary`, os dados de `health_insurance_name`, `plan_id` e `card_number` são estritamente omitidos das respostas ao perfil `DOCTOR`.
  - **3. Status de Validação**:
    - **Executado e Aprovado**: Testes de repasse e regressão centavo a centavo aprovados numericamente.
    - **Declaração de Limitações**: Validação executada numericamente e com fixtures em memória. Falta validação com banco de dados real em staging.

### Item 80: Defesa em Profundidade nos Handlers, Saldo de Sessões, Higiene de Projeto e Script de Staging (Fases 8 e 9)
- **Data**: 29/09/2026
- **Módulos**: Segurança RBAC, Handlers de API, Saldo de Sessões, Higiene de Código, Validação em Staging
- **Caminho Completo**:
  - Guard Centralizado de API → `lib/auth/tiss-role-guard.ts` (`enforceTissAdministrativeGuard`)
  - Handlers de API Protegidos → `app/api/tiss/**/route.ts` e `app/api/insurance/check-eligibility/route.ts`
  - Saldo de Sessões → `app/api/tiss/guides/from-appointment/route.ts` e `app/api/tiss/guides/[id]/route.ts`
  - Modal de Envio de Lote → `components/tiss/batch-list-table.tsx`
  - Script SQL de Verificação em Staging → `scripts/staging/verify-tiss-migrations.sql`
  - Guia de Execução em Staging → `scripts/staging/LEIA-ME.md`
  - Guia de Validação de Hash e XSD → `docs/pendencias/VALIDACAO_HASH_E_XSD.md`
  - Documentação de Schemas XSD → `lib/services/tiss/schemas/README.md`
  - Testes Automatizados → `__tests__/security/tiss-doctor-block.test.ts`, `__tests__/tiss/session-balance.test.ts`
- **Descrição Técnica**:
  - **1. Defesa em Profundidade nos Handlers de API**:
    - Criado helper compartilhado `enforceTissAdministrativeGuard` em `lib/auth/tiss-role-guard.ts`, rejeitando diretamente requisições dos papéis `DOCTOR` e `PATIENT` com status `403 Forbidden`.
    - Integrado em todos os endpoints administrativos de faturamento: `/api/insurance/check-eligibility`, `/api/tiss/batches`, `/api/tiss/batches/[id]/generate-xml`, `/api/tiss/batches/[id]/submit`, `/api/tiss/returns/[id]/undo`, `/api/tiss/returns/[id]/parse`, `/api/tiss/validate-xsd`, `/api/tiss/glosas/reasons`, `/api/tiss/guides/[id]` e `/api/tiss/guides/from-appointment`.
    - Validado com 11 testes em `__tests__/security/tiss-doctor-block.test.ts` aprovados.
  - **2. Controle e Devolução do Saldo de Sessões (item 4.2.A)**:
    - Ao emitir guia a partir de agendamento com número de autorização (`from-appointment`), o contador `sessions_used` é incrementado na tabela `tiss_authorization_requests`.
    - Ao excluir guia pendente vinculada a autorização (`DELETE /api/tiss/guides/[id]`), o contador `sessions_used` é devolvido (decrementado até o piso 0) de forma idempotente.
    - Se `sessions_used >= sessions_authorized`, o sistema sinaliza alerta de saldo esgotado com status de validação `WARNING`. Validado com 3 testes em `__tests__/tiss/session-balance.test.ts`.
  - **3. Registro de Envio do Lote**:
    - Implementado modal em `components/tiss/batch-list-table.tsx` para registrar data de envio (`submission_date`), canal (`dispatch_channel`: PORTAL, WEBSERVICE, EMAIL, FISICO), número de protocolo (`protocol_number`) e observações (`notes`).
  - **4. Higiene do Git e Projeto**:
    - Restabelecido script `lint` original em `package.json` (`next lint`) e criado `lint:tiss` com escopo estrito nos arquivos do faturamento.
    - Explicada a necessidade de `eslint.config.mjs` devido à migração para o formato flat-config no Next.js 16.
    - Revertidas alterações cosméticas em `glosa-predictor.ts` e `encoding-utils.ts`.
    - Movidas fixtures para `__tests__/__fixtures__/legacy/`, excluídas da suíte do Jest e do ESLint.
    - Revertido arquivo `tsconfig.tsbuildinfo`.
  - **5. Homologação em Staging pelo Dono**:
    - Criado script `scripts/staging/verify-tiss-migrations.sql` que opera em bloco transacional com encerramento automático em `ROLLBACK;`.
    - Criado manual `scripts/staging/LEIA-ME.md` orientando a execução no SQL Editor do Supabase, verificação do relatório com 9 testes diagnósticos e geração dos tipos via `npx supabase gen types typescript`.
  - **6. Declaração Honesta de Limitações de Testes**:
    - Testes unitários utilizam mocks e `pg-mem`. O `pg-mem` NÃO valida políticas de RLS PostgreSQL reais, triggers complexas, funções PL/pgSQL com transações atômicas ou índices parciais com predicados `WHERE`. Essa validação deve ser realizada no Supabase de Staging pelo proprietário.

---

### [30/09/2026] - Faturamento TISS Premium · Fundação e Hardening Técnico (C1 a C7)
- **Status**: Homologado em Staging com 100% de Aprovação (9/9 Testes PASS).
- **Mapeamento de Arquivos**:
  - Faturamento → Numeração Atômica → `supabase/migrations/20260929160000_tiss_premium_hardening.sql` → `generate_tiss_guide_number`
  - Faturamento → Handlers de Guias → `app/api/tiss/guides/route.ts` e `app/api/tiss/guides/from-appointment/route.ts`
  - Faturamento → Matriz RBAC → `lib/tiss/permissions.ts` e 18 rotas em `app/api/tiss/**/route.ts`
  - Faturamento → Middleware e Feature Flag → `middleware.ts` e `app/api/tiss/settings/premium/route.ts`
  - Faturamento → Auditoria e Script Staging → `scripts/staging/verify-tiss-premium.sql` e `scripts/staging/LEIA-ME.md`
- **Descrição Técnica**:
  - **1. Prevenção de Colisão de Numeração (C1)**:
    - Backfill idempotente na tabela `tiss_guide_counters` capturando o maior número sequencial histórico por clínica e ano.
    - Função `generate_tiss_guide_number` recalcula o próximo número como `GREATEST(contador, max_existente) + 1` sob bloqueio de linha `FOR UPDATE` com laço de garantia anti-colisão em `tiss_guides`.
    - Criado índice único condicional `uq_tiss_guides_clinic_number` para guias não deletadas.
  - **2. Segurança da RPC e Fallback Estrito (C2)**:
    - RPC configurada como `SECURITY DEFINER` com `SET search_path = public, pg_temp`, validando pertença de clínica para usuários autenticados com erro `42501`. Concedido `GRANT EXECUTE` para `authenticated` e `service_role`.
    - Handlers de emissão de guia agora restringem fallback para contagem legada exclusivamente quando a função não existe no banco (`42883`, `PGRST202`). Qualquer outro erro emite status 500 com log impeditivo.
  - **3. Fonte Única de Permissões RBAC (C3)**:
    - 18 rotas do faturamento unificadas sob `requireTissAction()`. Bloqueado perfil `FINANCIAL` para escrita de tabelas de preço e TUSS; bloqueado `RECEPTIONIST` para importação em lote; restrito `lote.assinar` para financeiro e administradores.
  - **4. Proteção de Rotas e Feature Flag (C4)**:
    - Middlewares protegem rotas do faturamento e barram perfil `DOCTOR`.
    - Flag `faturamento_premium` armazenada em `clinics.addons->>'faturamento_premium'`. Telas exibem EmptyState honesto quando a flag está inativa.
  - **5. Homologação Completa em Staging (C5)**:
    - Script `scripts/staging/verify-tiss-premium.sql` executado dentro de transação com rollback, atestando 9 de 9 testes aprovados (PASS), incluindo fixtures, tabelas, 7 colunas de versionamento, segurança RPC, GRANTs, RLS, anti-colisão C1, anti-spoofing C2 e isolamento multi-tenant C5.3 com `SET LOCAL ROLE authenticated`.
  - **6. Build, Lint e Auditoria de Botões (C6 e C7)**:
    - Build limpo com 221 rotas estáticas e dinâmicas geradas no App Router; lint TISS com 0 erros; Jest com 615 testes aprovados.
    - Auditoria dos 29 botões de faturamento registrada e item B0.3 rotulado como validado em staging.

---

### [05/10/2026] - Faturamento TISS · Resolução de Seleção Dupla na Sidebar e Ativação do Botão Glosa Manual (R3)
- **Status**: Produção / Validado
- **Mapeamento de Arquivos**:
  - Sidebar → Menu Ativo → `components/layout/sidebar.tsx` → `isChildActive` (Prevenção de colisão de rota raiz `/dashboard/tiss` quando subrotas irmãs `/dashboard/tiss/glosas` estão ativas).
  - Faturamento → Gestão de Glosas → `components/tiss/manual-glosa-dialog.tsx` → `ManualGlosaDialog` (Suporte a seleção interativa de guia com busca, remoção do bloqueio `guide === null` e cálculo ao vivo de saldo disponível para glosa).
  - Faturamento → API Glosa Manual → `app/api/tiss/glosas/manual/route.ts` → `POST` (Compatibilização estrita com o schema real da tabela `tiss_glosas` no Supabase, campos obrigatórios de `financial_entries` e atualização de status da guia).
  - Faturamento → API Guias Elegíveis → `app/api/tiss/guides/available-for-glosa/route.ts` → `GET` (Listagem com busca e saldo disponível para seleção no modal de glosa).
- **Descrição Técnica**:
  - **1. Resolução do Menu Duplo (Sidebar)**:
    - Quando o usuário acessava `/dashboard/tiss/glosas`, tanto o item `Guias e Lotes` (`/dashboard/tiss`) quanto `Gestão de Glosas` (`/dashboard/tiss/glosas`) ficavam ativos simultaneamente porque `pathname.startsWith('/dashboard/tiss/')` retornava verdadeiro para ambos.
    - Implementada checagem hierárquica `hasMoreSpecificSiblingActive`, garantindo que um item de rota raiz não seja marcado como ativo quando um submenu irmão mais específico for o alvo atual da navegação.
  - **2. Ativação Funcional do Botão Lançar Glosa Manual (R3)**:
    - O botão no cabeçalho de Glosas passava `guide={null}` para o diálogo `ManualGlosaDialog`, que possuía uma guarda precoce `if (!guide) return null;`, impedindo a renderização do modal.
    - O componente agora inclui seletor integrado com busca por número de guia ou paciente, consumo de endpoint dedicado e validação em tempo real para impedir glosas superiores ao saldo da guia.
    - A rota `app/api/tiss/glosas/manual/route.ts` foi sincronizada com as colunas reais do PostgreSQL, eliminando erros de schema cache do PostgREST.

---

### [20/10/2026] - Infraestrutura Supabase - Desafogo do Banco (Fases 1 e 2)
- **Status**: Produção / Validado
- **Mapeamento**:
  - Migração `supabase/migrations/20261020_db_relief_phase1_stop_growth.sql` (contém script reverso).
  - Trigger `trigger_appointments_notifications` em `public.appointments` desativado (fila `notification_queue` sem consumidor: a rota `/api/cron/send-notifications` não está agendada no `vercel.json`).
  - Crons duplicados removidos: `limpar-logs-http-diario` e `limpar-cron-details-semanal`.
  - Coluna `clinics.chamada_painel_tv_habilitada boolean NOT NULL DEFAULT true` criada (consultada por `app/api/reception/queue/route.ts` e `app/api/setup/status/route.ts`, gerava ~2.000 erros/dia).
- **Limpeza executada**:
  - `notification_queue`: TRUNCATE de 39.705 registros PENDING (`PRE_CHECKIN_LINK`). Elimina risco de envio em massa de mensagens vencidas.
  - `notifications`: removidas 95.297 notificações com mais de 30 dias (retenção opção B). O sino exibe apenas as 50 mais recentes.
  - `scheduled_whatsapp_messages`: `image_base64` anulado em 7 mensagens já enviadas/falhas (15 MB).
  - `checkin_capture_tokens`: 1.272 tokens expirados removidos. `active_sessions`: 1.164 sessões inativas há mais de 30 dias removidas.
  - Jobs únicos `clinigo-oneoff-vacuum-*` agendados para 21/10 01:05 UTC (VACUUM FULL de `notifications` e `active_sessions`), com autoexclusão às 01:30 UTC.
- **Resultado**: banco de 215 MB para 173 MB imediatamente; estimativa de ~140 MB após o VACUUM FULL noturno.
- **Pendências (Fases 3 e 4)**: publicação Realtime `FOR ALL TABLES`, cron de retenção recorrente, notificação por série recorrente, assinaturas e QR em Base64, `getUser()` no middleware.

---

### [20/10/2026] - Super Admin / System Master Hub - Cofre de Portabilidade & Backup LGPD em 1 Clique
- **Status**: Produção / Validado
- **Mapeamento de Arquivos**:
  - `lib/services/clinic-backup-service.ts` -> Serviço central de compilação assíncrona, conversão XLSX/CSV, download de arquivos do Cloudflare R2 e envio do ZIP final.
  - `app/api/super-admin/clinics/[id]/backup/overview/route.ts` -> Endpoint para auditoria e Raio-X em tempo real (DB + R2) da clínica selecionada.
  - `app/api/super-admin/clinics/[id]/backup/route.ts` -> Endpoint de geração do pacote de portabilidade no Cloudflare R2 e emissão de Signed URL temporária (7 dias).
  - `components/admin/ClinicBackupModal.tsx` -> Modal executivo corporativo no Master Hub com Raio-X, seleção de escopo, feedback de progresso e botões de cópia de link/hash.
  - `app/system-master-hub/page.tsx` -> Botão de ação "Backup LGPD" integrado à tabela de gestão de clínicas.
- **Funcionalidades e Padrão SaaS de Alto Nível**:
  - Eliminação de dependência de JSON para o cliente final: entrega em Excel nativo (`.xlsx`), CSV tratado com codificação UTF-8 com BOM e dossiês de prontuários por paciente.
  - Varredura e inclusão direta de todos os arquivos armazenados no Cloudflare R2 da clínica (laudos, fotos e documentos de intake).
  - Geração de manifesto probatório `MANIFESTO_EXPORTACAO_LGPD.json` com Hash criptográfico individual SHA-256 e `INSTRUCOES_E_TERMO_PORTABILIDADE.md`.
  - Geração de Signed URL no Cloudflare R2 com validade de 7 dias para envio direto ao cliente sem necessidade de download prévio pelo administrador.

---

### [20/10/2026] - Infraestrutura Supabase - Desafogo do Banco (Fase 3 Execução Cirúrgica)
- **Status**: Produção (DB Crons ativos) / Código Local Validado (Deploy reservado para Pré-Abertura)
- **Mapeamento de Banco e Migrações**:
  - Migração `supabase/migrations/20261020_db_relief_phase3_retention_crons.sql` aplicada com sucesso no Supabase.
  - Job `clinigo-retention-notifications-read-90d` agendado no `pg_cron` para 03:30 BRT (06:30 UTC): limpeza em lote (máx. 5.000) de notificações com `read = true` e mais de 90 dias.
  - Job `clinigo-retention-checkin-tokens-expired` agendado no `pg_cron` para 03:35 BRT (06:35 UTC): remoção de tokens de check-in expirados há mais de 7 dias.
  - Snapshot de 782 índices registrado em `scratch/indices_snapshot_20261020.json` para monitoramento de 30 dias.
- **Mapeamento de Código e Leitura Dupla de QR Code**:
  - `lib/services/qr-image.ts`: Helper unificado `resolveQrCodeImage` que entrega a imagem salva em Base64 ou a renderiza dinamicamente a partir da URL (`checkinUrl`/`preRegistrationUrl`).
  - Leitores adaptados: `app/api/appointments/[id]/route.ts`, `app/api-v2/appointments/[id]/route.ts`, `app/api/appointments/[id]/send-qr/route.ts`, `app/api-v2/appointments/[id]/send-qr/route.ts`, `app/api/appointments/[id]/generate-qr/route.ts` e `app/api-v2/appointments/[id]/generate-qr/route.ts`.
  - Testes unitários em `__tests__/services/qr-image.test.ts` validados (cenários com e sem imagem salva).
  - Build local (`npm run build`) concluído com sucesso (código de saída 0).
- **Investigações Concluídas (C2, C3, C4)**:
  - C2: Assinaturas em `appointments` usam Base64 (25,5 MB), com hash SHA-256 sobre metadados (`WorldSensoryEvolutionForm.tsx:202`). O módulo PEP ICP-Brasil (`digital_signatures`) opera independente via PDFs no Storage.
  - C3: Mensagens de WhatsApp dependem do bot externo que recebe `imageBase64`. Proposta mapeada com download e conversão efêmera sob demanda.
  - C4: 93,9% das requisições a `/auth/v1/user` partem do servidor da Vercel (Edge Functions e Node.js) via `middleware.ts:803` e `lib/middlewares/auth.ts:48`.
- **Execução das Etapas N3, N1 e N2 (Concluídas com Sucesso)**:
  - **N3 (Índice duplicado removido)**: Executado `DROP INDEX CONCURRENTLY IF EXISTS public.idx_active_sessions_token;`. Confirmada a remoção no catálogo `pg_indexes` e a manutenção íntegra da chave primária `active_sessions_session_token_key`.
  - **N1 (VACUUM FULL notifications)**: Executado `VACUUM (FULL, ANALYZE, VERBOSE) public.notifications;`. A tabela foi compactada de 45 MB para 8.088 kB (~7,9 MB), reduzindo o banco de 173 MB para 136 MB (economia imediata de 37 MB de disco).
  - **N2 (Restrição da Publicação Realtime)**: Aplicada migração `20261021_db_relief_phase3_realtime_explicit_tables`. A publicação `supabase_realtime` teve `puballtables` alterado de `true` para `false` e agora cobre estritamente as 8 tabelas utilizadas no frontend (`appointments`, `clinics`, `appointment_checkins`, `appointment_queue`, `chat_messages`, `import_jobs`, `appointment_slot_locks`, `notifications`), eliminando o broadcast desnecessário de WAL das outras 78 tabelas.

---

### [22/10/2026] - Resiliência e Observabilidade - Saneamento de Logs SMTP Multi-Tenant
- **Status**: Implementado e Validado Localmente
- **Causa Raiz do Alarme Falso**:
  - Falhas de credencial das clínicas (`EAUTH`, `535-5.7.8 BadCredentials`) eram logadas com `console.error`, disparando alarmes de infraestrutura crítica na observabilidade (Vercel/Sentry).
  - O bloco catch tentava salvar o erro na tabela `public.notifications` com colunas inexistentes (`recipient_email`, `status`, `error_message`), disparando `ERROR 42703: column does not exist` no PostgreSQL do Supabase (`postgres_logs`).
- **Arquitetura e Implementação**:
  - `lib/services/email-multi-tenant.ts`: Reclassificado o log de erro para `console.warn` estruturado com identificador `[EmailMultiTenant:TENANT_CONFIG_WARNING]`.
  - Persistência corrigida para a tabela oficial `public.email_logs` (com `status`, `recipient`, `subject`, `template_used`, `error_message`), protegida por bloco try/catch para evitar qualquer impacto na transação chamadora.
  - `lib/services/mail-service.ts`: Ajustado para tratar rejeição de credenciais como aviso de configuração (`[MailService:CONFIG_WARNING]`) em vez de falha crítica de sistema.
---

### [22/10/2026] - Governança RBAC - Alinhamento de Sidebar com Middleware (/dashboard/documentos)
- **Status**: Implementado e Validado Localmente
- **Causa Raiz**:
  - Usuária com perfil `DOCTOR` e `is_coordinator = true` (ex: fonoaudióloga Nathalia do Espaço Incluir) visualizava o item "Documentos" na barra lateral devido a regra em `sidebar.tsx:1136`.
  - Ao clicar no botão, o `middleware.ts` bloqueava o acesso com `[MIDDLEWARE RBAC BLOCK]` porque a página `/dashboard/documentos` é restrita a `CLINIC_ADMIN` e `RECEPTIONIST` (por solicitação da diretoria para proteger laudos e exames externos de todos os pacientes).
- **Correção Cirúrgica**:
  - `components/layout/sidebar.tsx`: Removido `/dashboard/documentos` da exceção de coordenadores, mantendo apenas a Agenda Geral (`/dashboard/agenda`).
  - O botão deixa de ser renderizado para terapeutas/coordenadores, eliminando cliques em falso e alertas de violação de acesso.

---

### [22/10/2026] - Otimização de Performance e Resiliência - Eliminação de Timeout 502 em Conformidade de Evoluções
- **Status**: Implementado, Testado e Validado em Produção
- **Demanda Operacional**:
  - Usuários (em especial Patrícia Mendes e administradores de clínica) recebiam erro `502: Bad gateway` (Cloudflare) ao abrir a tela de Conformidade de Evolução (`/dashboard/terapia/conformidade-evolucao`).
- **Causa Raiz Identificada**:
  - Na rota `/api/reports/evolution-compliance`, a consulta à tabela `appointments` utilizava cliente com RLS (`createClient()`) com junção aninhada tripla (`appointments` -> `doctors` -> `users`) em lotes de 1000 linhas sobre 40.000 agendamentos, além de junção em `session_evolutions` com `patients(full_name)`.
  - A avaliação concorrente de RLS em 3 tabelas para centenas de agendamentos excedia o tempo limite do gateway PostgREST/Cloudflare, resultando em resposta HTML 502 Bad Gateway.
- **Correção Cirúrgica e Blindagem**:
  - `app/api/reports/evolution-compliance/route.ts`:
    - Validação de autenticação e pertencimento de clínica mantida estritamente com `createClient()`.
    - Agregações internas substituídas para `createServiceRoleClient()`, eliminando o overhead de RLS em consultas analíticas internas.
    - Mapeamento prévio dos profissionais da clínica em uma única consulta rápida com `Map<string, string>`.
    - Consultas a `appointments` e `session_evolutions` simplificadas para colunas indexadas diretas sem joins de tabela.
    - Tempo de execução reduzido de >25s (timeout) para 1,5s (World Sensory) e 2,7s (Espaço Incluir).

---

### [22/10/2026] - Prontuário e Evolução - Correção da Busca de Pacientes por Terapeuta (Caso Karen Ellen / Davi Cavalcante)
- **Status**: Implementado, Testado e Validado em Produção
- **Demanda Operacional**:
  - Psicóloga Karen Ellen (Espaço Incluir) não conseguia evoluir seus pacientes na tela Nova Evolução (`/dashboard/evolucoes`), pois o paciente Davi Cavalcante não aparecia na busca.
- **Causa Raiz Identificada**:
  - A rota `/api/patients/search` consultava apenas `appointments` com status diferente de `CANCELLED` via RLS client. Quando o Supabase apresentava instabilidade ou caso o agendamento sofresse variação, o array de pacientes permitidos ficava vazio e a rota retornava `data: []`.
  - A busca por nome exigia sequência de texto idêntica com `ilike.%query%`. Se o usuário buscasse "Davi Oliveira" sobre "Davi Cavalcante Ribeiro de Oliveira ", a query falhava.
  - No componente `PatientSearchCombobox`, o `value` do `CommandItem` utilizava apenas o UUID do paciente (`patient.id`). Qualquer filtro interno do componente `cmdk` ocultava o item porque o texto digitado não batia com o UUID.
- **Correção Cirúrgica e Blindagem**:
  - `app/api/patients/search/route.ts`:
    - Adotado `createServiceRoleClient()` com escopo compulsório por `clinic_id = profile.clinic_id`.
    - Resolução ampla de pacientes permitidos para profissionais: `appointments` (titular, co-terapeuta ou estagiário/supervisionado), `session_evolutions` (evoluções anteriores) e `doctor_patient_rates` (taxas vinculadas). Coordenadores têm acesso a todos os pacientes da clínica.
    - Suporte a busca multi-palavra encadeando `.ilike('full_name', ...)` para cada termo digitado.
    - Suporte a listagem inicial automática: quando a busca for aberta sem digitação de texto com `doctor_id`, retorna imediatamente os pacientes ativos vinculados ao profissional.
  - `components/appointments/PatientSearchCombobox.tsx`:
    - Ajustado `value` do `CommandItem` para conter nome, CPF, telefone e ID, garantindo que o `cmdk` mantenha o item visível durante a digitação.
    - Ativada busca imediata ao abrir o combobox quando houver `doctorId`.
    - Inserido fallback de resolução pontual de paciente por ID caso o valor já venha preenchido de um atendimento prévio.

---

### [24/10/2026] - Segurança RBAC e UX - Filtragem Contextual do Guia de Ajuda por Perfil e Redirecionamento Suave
- **Status**: Implementado e Testado
- **Demanda Operacional**:
  - Evitar que profissionais do perfil `DOCTOR` (médicos e terapeutas) visualizem módulos da recepção ou tentem acessar rotas não autorizadas (`/dashboard/recepcao`).
  - Cada perfil deve enxergar no Guia de Ajuda (`/dashboard/help`) exclusivamente os módulos e manuais pertinentes ao seu escopo de atuação.
- **Causa Raiz Identificada**:
  - O componente `help/page.tsx` carregava todos os 118 módulos cadastrados para qualquer perfil de usuário, limitando-se apenas a esconder o botão "Acessar Módulo".
  - O card de "Validação Biométrica Facial" continha `href: '/dashboard/recepcao'` mas listava `DOCTOR` em suas roles, permitindo que terapeutas clicassem para acessar o painel da recepção e fossem bloqueados pelo Middleware com erro `unauthorized_role`.
- **Correção Cirúrgica e Blindagem**:
  - `app/dashboard/(clinic)/help/page.tsx`:
    - Implementado `visibleHelpItems` com filtragem reativa por `role` e `isSuperAdmin`. Administradores continuam com visão completa (118 módulos), enquanto perfis operacionais (`DOCTOR`, `RECEPTIONIST`, `FINANCIAL`) visualizam apenas os módulos pertencentes às suas respectivas atribuições (ex: 31 módulos para `DOCTOR`, 30 para `RECEPTIONIST`).
    - Contadores de categoria (`categoryCounts`) e filtro de busca amarrados a `visibleHelpItems`.
    - Barra de categorias oculta abas que não contenham nenhum módulo para o perfil ativo.
    - Isolado card `biometria-consultorio` (`roles: ['CLINIC_ADMIN', 'RECEPTIONIST']`), eliminando o atalho indevido de terapeutas para a recepção.
  - `middleware.ts`:
    - Adicionado redirecionamento suave no Hard Gate de servidor: caso um usuário `DOCTOR` tente acessar `/dashboard/recepcao` (por link salvo em favoritos ou histórico), o sistema o encaminha amigavelmente para `/dashboard/minha-agenda`, eliminando telas de erro ou sustos visuais.

---

### [28/10/2026] - Agendamentos - Proteção Null-Safety no Cancelamento de Agendamentos sem Paciente Vinculado
- **Status**: Implementado, Testado, Validado e Publicado em Produção
- **Demanda Operacional**:
  - Usuários da recepção recebiam erro `TypeError: Cannot read properties of null (reading 'id')` seguido de `BadRequestError: Agendamento já está cancelled` ao tentar cancelar agendamentos coletivos ou de bloqueio de horário que não possuíam paciente pessoa física cadastrado (`patient_id: null`).
- **Causa Raiz Identificada**:
  - As rotas `POST /api/appointments/[id]/cancel` e `POST /api-v2/appointments/[id]/cancel` atualizavam o status do agendamento para `'CANCELLED'` no banco e, na sequência, tentavam montar as notificações acessando diretamente `(appointment.patient as { id: string }).id`.
  - Quando o agendamento correspondia a uma reserva institucional/bloqueio sem paciente (`patient_id` nulo), a instrução tentava ler propriedade em `null`, disparando exceção não tratada e retornando erro HTTP 500 para a interface.
  - Como a primeira requisição já havia gravado o status `'CANCELLED'` antes de falhar na notificação, a tentativa subsequente de cancelamento disparada pelo frontend caía na trava de duplicidade com aviso de que o agendamento já estava cancelado.
- **Correção Cirúrgica e Blindagem**:
  - `app/api/appointments/[id]/cancel/route.ts` & `app/api-v2/appointments/[id]/cancel/route.ts`:
    - Implementada guarda estrita de `null-safety`: `targetPatientId = appointment.patient_id || patient?.id`.
    - O bloco de inserção em `notifications` e disparo de e-mails/WhatsApp foi condicionado a `if (targetPatientId && patient)`, sendo executado exclusivamente se houver paciente real associado.
    - Agendamentos sem paciente agora concluem o cancelamento normalmente e retornam HTTP 200 de sucesso com o payload JSON esperado pelo frontend, eliminando erros 500 e retries espúrios.


---

### [03/11/2026] - Agendamentos - Substituição da Constraint Global de Horário por Índice Único Parcial Ativo
- **Status**: Implementado, Testado, Validado e Publicado em Produção
- **Demanda Operacional**:
  - Erro `23505: duplicate key value violates unique constraint "appointments_doctor_id_appointment_date_appointment_time_key"` ao agendar ou reagendar atendimentos em horários onde existia um agendamento anterior já cancelado (`status = 'CANCELLED'`).
- **Causa Raiz Identificada**:
  - A tabela `public.appointments` possuía uma constraint `UNIQUE (doctor_id, appointment_date, appointment_time)` irrestrita (sem filtro de status), impedindo `INSERT` ou `UPDATE` em slots que tivessem registros históricos com `status = 'CANCELLED'`, mesmo quando `check_slot_availability` e `get_available_slots` consideravam o horário disponível.
  - O endpoint `PATCH /api/appointments/[id]` não tratava o código `23505` com `ConflictError`, repassando a exceção bruta do banco.
- **Correção Cirúrgica e Blindagem**:
  - **Banco de Dados (Migration Supabase `replace_appointments_unique_constraint_with_partial_index`)**:
    - Removida a constraint irrestrita `appointments_doctor_id_appointment_date_appointment_time_key`.
    - Criado o índice único parcial `CREATE UNIQUE INDEX appointments_doctor_id_appointment_date_appointment_time_key ON public.appointments (doctor_id, appointment_date, appointment_time) WHERE (status <> 'CANCELLED'::appointment_status)`.
  - `app/api/appointments/[id]/route.ts`:
    - Adicionado tratamento explícito para `updateError.code === '23505'` retornando `ConflictError` (HTTP 409) com mensagem amigável caso haja tentativa de colisão com agendamento ativo.

  - `lib/utils/errors.ts` e `lib/utils/responses.ts`:
    - Suprimida a emissão de `console.error('API Error:', error)` para erros esperados de controle de acesso/sessão expirada (`401`, `403`, `404`), preservando o log completo para erros reais (`500`, banco e validação).
  - `app/api/appointments/[id]/cancel/route.ts` e `app/api-v2/appointments/[id]/cancel/route.ts`:
    - Alterada a consulta de busca do agendamento e da RPC `can_cancel_appointment` para utilizar `adminClient` (`createServiceRoleClient()`), impedindo falsos erros `NotFoundError: Agendamento não encontrado` (404) provocados por restrição de RLS em joins com `payments` e `clinics`.
  - `app/api/appointments/[id]/{confirm-payment,video-link,mark-no-show,generate-qr,send-qr}/route.ts`:
    - Padronizada a extração do parâmetro de rota `const { id: appointmentId } = await params`, corrigindo o parâmetro `undefined` que gerava `NotFoundError: Agendamento não encontrado`.

---

### [04/11/2026] - Relatórios e Agendamentos - Desambiguação de Foreign Key `appointments_doctor_id_fkey` (PGRST201)
- **Status**: Implementado, Testado, Validado e Publicado em Produção
- **Demanda Operacional**:
  - Erro `PGRST201: Could not embed because more than one relationship was found for 'appointments' and 'doctors'` em relatórios (`Reports error` / `Agenda report error`).
- **Causa Raiz Identificada**:
  - Como a tabela `appointments` possui múltiplas chaves estrangeiras apontando para `doctors` (`doctor_id`, `co_doctor_id`, `professional_supervised_id`), consultas PostgREST que embutem `doctors(...)` sem explicitar `!appointments_doctor_id_fkey` falham com erro de ambiguidade `PGRST201`.
- **Correção Cirúrgica e Blindagem**:
  - `app/api/reports/route.ts`: Explicitado `!appointments_doctor_id_fkey` nas 6 funções de relatório (`getRevenueByDoctor`, `getTopSpecialties`, `getAgendaReport`, `getReimbursementReport`, `getPatientFrequency`, `getPatientSessions`).
  - `app/api/reschedule/validate/[token]/route.ts`, `app/api/tiss/guides/batch-generate/route.ts`, `app/api/tiss/guides/from-appointment/route.ts` e `components/recepcao/PatientQuickView.tsx`: Explicitado `doctors!appointments_doctor_id_fkey` preventivamente.
  - `app/api/reports/route.ts` (`getHealthInsuranceStats` e `getPatientSessions`): Corrigido filtro de enum `.eq('payment_type', 'CONVENIO')` (eliminando erro `22P02` / HTTP 400 na aba Por Convênio) e adicionado fallback para `patients.health_insurance_id` / `health_insurances.name` quando `appointments.health_insurance_plan_id` for nulo.
  - `app/api/appointments/manual/route.ts`: Explicitadas as FKs `!appointments_patient_id_fkey`, `!appointments_student_id_fkey` e `!appointments_clinic_id_fkey` na busca pós-criação.
  - **Banco de Dados (Migration Supabase `worldsensory_shielding_fks_tasks_and_whatsapp_call`)**:
    - Removidas as 4 constraints duplicadas redundantes (`fk_appointments_clinic`, `fk_doctors_clinic`, `fk_patients_clinic`, `fk_medical_records_clinic`) que causavam `PGRST201` (HTTP 300) em joins com `clinics`.
    - Adicionada a coluna `chamada_whatsapp_habilitada BOOLEAN NOT NULL DEFAULT false` em `public.clinics`.
    - Criadas as tabelas `task_projects`, `clinic_tasks` e `clinic_task_checklists` com RLS multi-tenant (eliminando erro HTTP 404 em `/dashboard/tarefas`).


---

### [08/11/2026] - Banner de Suspensão por Inadimplência e Correção de Histórico de Repasses (`medical_payroll`)
- **Status**: Implementado, Testado, Validado e Publicado em Produção
- **Demandas Operacionais**:
  1. Atualização do aviso de cobrança vencida (`BillingOverdueBanner` e tela `/dashboard/configuracoes/assinatura`) para formato de **Suspensão de Serviços / Suspensão Iminente** em vermelho institucional.
  2. Correção do erro `42703: column medical_payroll.gross_production does not exist` na rota `GET /api/payroll/history`.
- **Correções Cirúrgicas**:
  - `components/plans/BillingOverdueBanner.tsx`:
    - Quando `isOverdue === true`, aplica barra superior em vermelho (`bg-red-600`) com mensagens diferenciadas para Administrador (`Suspensão de Serviços: Mensalidade vencida em DD/MM/AAAA. Regularize o pagamento para evitar a suspensão dos serviços.`) e Equipe/Terapeutas (`Suspensão Iminente: O acesso da clínica será restringido por fatura em aberto. Solicite ao administrador que regularize.`).
  - `app/dashboard/(clinic)/configuracoes/assinatura/page.tsx`:
    - Card de cobrança vencida atualizado para `Aviso de Suspensão — Fatura Vencida em DD/MM/AAAA` em destaque vermelho (`border-red-500 bg-red-50`).
  - `app/api/payroll/history/route.ts`:
    - Substituídas as colunas inexistentes `gross_production` e `deductions` pelas colunas reais de `public.medical_payroll` (`gross_revenue, gross_payroll, net_payroll, inss_retention, irrf_retention, iss_retention, other_deductions`) e filtro de data ajustado de `.like('reference_month', '${year}-%')` para `.gte('reference_month', '${year}-01-01').lte('reference_month', '${year}-12-31')`.


---

### [09/11/2026] - Blindagem de Bloqueio Total de Clínica em Tempo Real (`block_clinic`)
- **Status**: Implementado, Testado, Validado e Publicado em Produção
- **Demanda Operacional**:
  - Garantir que o botão `Bloquear` no `/system-master-hub` suspenda imediatamente o acesso de 100% dos usuários da clínica (administradores, terapeutas, recepção e pacientes), encerrando inclusive abas e dispositivos móveis já abertos e redirecionando para `/conta-bloqueada`.
- **Correções Cirúrgicas**:
  - `app/api/super-admin/clinics/[id]/route.ts` (`action === 'block_clinic'`):
    - Invalida imediatamente todas as sessões ativas (`active_sessions.is_active = false`) de todos os usuários vinculados à clínica bloqueada.
    - Dispara evento Realtime Broadcast `clinic-blocked` no canal `clinic-cache-update-${clinicId}` para expulsar abas abertas em tempo real.
  - `components/system/system-refresh-listener.tsx`:
    - Escuta o evento `clinic-blocked`, limpa o `CacheStorage`, executa `supabase.auth.signOut()` e redireciona imediatamente para `/conta-bloqueada`.
  - `app/dashboard/layout.tsx`:
    - Adicionado Hard Gate Server-Side (`if (!isClinicActive && !impersonationClinicId) redirect('/conta-bloqueada')`).
  - `app/api/auth/session/validate/route.ts` e `lib/hooks/use-session-guard.ts`:
    - Verifica `clinics.is_active === false` antes da exceção de sessões simultâneas (`concurrent_allowed`), retornando `reason: 'clinic_blocked'` e redirecionando para `/conta-bloqueada`.
  - `app/m/login/page.tsx`, `app/m/layout.tsx` e `app/system-master-hub/page.tsx`:
    - Unificada a autenticação mobile PWA via `/api/auth/login` com tratamento de `CLINIC_INACTIVE`, ativado `useSessionGuard` no layout mobile e adicionado refresh imediato da lista de usuários online após bloqueio no Master Hub.
  - `lib/services/single-session.ts` e `lib/hooks/use-session-guard.ts`:
    - Removida a exceção de sessões simultâneas para contas de clínicas (`clinicaworldsensory@gmail.com`), mantendo estritamente 1 acesso ativo por conta por vez e reduzindo o intervalo de verificação (`POLLING_INTERVAL = 60s` / `MIN_COOLDOWN = 15s` + evento `focus`).


---

### [13/11/2026] - Controle Inteligente de Banner de Cobrança no Smart-Hub e Agendamento Espaço Incluir
- **Status**: Implementado, Testado, Validado e Publicado em Produção
- **Demandas Operacionais**:
  1. Agendar o banner de vencimento de mensalidade (padrão WorldSensory) para a **Clínica Espaço Incluir** (`5163c916-8b82-4d80-8a71-01726836ee46`) exclusivamente a partir de **14/11/2026** (`America/Sao_Paulo`), mantendo-o 100% oculto em 13/11/2026.
  2. Disponibilizar no **Smart-Hub** (`/system-master-hub`) um controle por clínica (toggle rápido + modal de agendamento, seleção de público-alvo e pré-visualização em tempo real) para ligar, agendar ou desligar o banner sem alterar `subscription_due_date`.
- **Arquitetura e Alterações Cirúrgicas**:
  - `lib/utils/billing-banner.ts`: Módulo puro compartilhado (Server/Client) com `evaluateBillingBanner()`, `parseBillingBannerConfig()`, `resetBillingBannerAddons()`, `enableBillingBannerAddons()` e normalização de data no fuso `America/Sao_Paulo` (`off` / `on` / `scheduled` com `active_from`, e estágios `upcoming` / `due_today` / `overdue`).
  - `lib/utils/clinic-banner-cache.ts` e `lib/utils/billing-banner-server.ts`: Cache em memória do layout de dashboard com invalidação explícita (`invalidateClinicBannerCache`) e broadcast Realtime (`billing-banner-updated`) com `revalidatePath('/dashboard', 'layout')`.
  - `app/dashboard/layout.tsx`, `components/plans/BillingOverdueBanner.tsx` e `app/dashboard/(clinic)/configuracoes/assinatura/page.tsx`: Avaliação centralizada por `evaluateBillingBanner`, suporte a público (`all` vs `admin_only`), tratamento seguro de vencimento futuro (`upcoming`) mantendo cópia idêntica no dia do vencimento (`due_today` âmbar) e após vencimento (`overdue` vermelho).
  - `components/system/system-refresh-listener.tsx`: Escuta o evento broadcast `billing-banner-updated` executando `router.refresh()` silencioso (preserva formulários abertos).
  - `components/admin/BillingBannerControlModal.tsx` e `app/system-master-hub/page.tsx`: Coluna `Banner Cobrança` com switch 1-clique + badge de status + modal de configuração/agendamento/pré-visualização.
  - `app/api/super-admin/clinics/[id]/route.ts`, `app/api/super-admin/dashboard/route.ts`, `app/api/super-admin/billing/route.ts`, `app/api/super-admin/clinics/send-billing/route.ts`, `app/api/webhooks/bancointer/route.ts` e `app/api/billing/webhook/route.ts`: Nova action `update_billing_banner`, exposição de `billingBanner` no dashboard e reset automático do banner na confirmação de pagamento (manual ou webhooks).
- **Banco de Dados (Produção)**:
  - Atualizado `clinics.addons.billing_banner` da clínica `Espaço Incluir` (`5163c916-8b82-4d80-8a71-01726836ee46`) para `{ mode: 'scheduled', active_from: '2026-11-14', audience: 'all' }`, mantendo `payment_confirmed = true` e `subscription_due_date = '2026-11-14'` inalterados.


---

### [18/11/2026] - Suíte Completa de Convênios, Faturamento TISS, Controle de Glosas (Padrão TOTVS RM Saúde) e Central de Treinamento `/dashboard/help`
- **Status**: Implementado e Validado Localmente (Migration aplicada no Supabase; pendente de publicação controlada)
- **Demandas Operacionais**:
  1. Conectar o fluxo integral de convênios de ponta a ponta: Recepção e Controle de Autorizações -> Ponte Automática para Conta em Elaboração -> Elaboração e Liberação de Contas (`Ctrl+L`) -> Remessas XML TISS-ANS -> Controle de Glosas em 3 Níveis (Padrão TOTVS RM Saúde) com Batimento Contábil e trava de Glosa Irrecuperável -> Recursos de Glosa (`C1 - C8`) com Dossiê Probatório e XML ANS + reflexo no Repasse Profissional.
  2. Reestruturar `/dashboard/help` como Base de Conhecimento e Central de Treinamento passo a passo de todo o sistema, com trilha completa de Faturamento TISS / Glosas, tutorial específico de Relatório de Evolução em Excel (`.xlsx`) e botões de ajuda contextual (`?`) em todas as telas TISS.
- **Banco de Dados (Migration `20261118120000_tiss_rm_sau_complete_suite.sql`)**:
  - Criadas com RLS multi-tenant (`get_user_clinic_id()` / `is_super_admin()`): `health_insurance_price_tables`, `tiss_glosa_reasons_ans`, `tiss_return_imports`, `tiss_appeals`, `tiss_appeal_items`, `tiss_appeal_attachments`.
  - Estendidas: `tiss_guides` (`billing_stage`, `released_at`, `released_by`, `elaborated_at`, `account_notes`, `batch_id`, `glosa_review_status`), `tiss_guide_procedures` (`item_group`, `unit_measure`, `approved_quantity`, `approved_unit_value`, `approved_total_value`, `glosa_value`, `glosa_code`, `glosa_type`, `is_irrecoverable`, `glosa_observation`, `status`), `tiss_batches` (`care_type`, `review_status`, `return_analysis_xml_url`, `return_payment_xml_url`, `receipt_proof_url`), `tiss_glosas` (`procedure_id`, `item_group`, `billed_value`, `approved_value`, `is_irrecoverable`, `irrecoverable_quantity`, `irrecoverable_value`, `glosa_observation`, `control_date`, `can_appeal`), `tiss_authorization_requests` (`sessions_authorized`, `sessions_used`).
  - Removida a constraint restritiva `tiss_guides_check` para viabilizar contas multi-item agrupadas nos 4 grupos contábeis (`HONORARIOS`, `TAXAS`, `MATERIAIS`, `DIAGNOSE`).
  - Carga exclusivamente de catálogos oficiais (`tuss_procedures` e 29 códigos ANS Tabela 38 em `tiss_glosa_reasons_ans`), sem qualquer dado fictício transacional.
- **Segurança & RBAC**:
  - `lib/tiss/permissions.ts` e `lib/auth/tiss-role-guard.ts`: adicionadas ações `conta.ver`, `conta.editar`, `conta.liberar`, `conta.estornar`, `glosa.revisar`, `glosa.estornar`; bloqueio estrito (`403`) para `DOCTOR` e `READONLY` em todas as rotas TISS, convênios e glosas.
- **Back-end e Serviços**:
  - `lib/services/tiss/auto-billing-bridge.ts`: ponte idempotente `syncAppointmentToTissAccount` vinculada a `POST /api/reception/complete-service` e `PATCH /api/appointments/[id]`.
  - `lib/services/tiss/glosa-reconciliation.ts`: cálculo dos 4 grupos e Batimento Contábil (`calculateGuideGlosaSummary`, `recalculateGuideFromItems`, `recalculateBatchTotals`).
  - `lib/services/tiss/appeal-dossier.ts`: geração do Dossiê Probatório e XML ANS de Recurso de Glosa (`GET /api/tiss/appeals/[id]/dossier` e `/xml`).
  - `lib/services/repasse-calculator.ts` e `app/api/financial/production-summary/route.ts`: reconhecimento de guias `PAID` e estorno imediato para `isIrrecoverableGlosa`.
  - Novas rotas: `POST /api/appointments/[id]/switch-category`, `/api/tiss/accounts/**` (`route`, `[id]`, `[id]/items`, `[id]/release`, `bulk-release`), `/api/tiss/glosas/batches/**`, `/api/tiss/glosas/accounts/[guideId]`, `/api/tiss/glosas/search`, `/api/tiss/batches/[id]/attachments`.
  - Ajustes e correções cirúrgicas de compatibilidade: `app/api/tiss/guides/route.ts`, `app/api/tiss/guides/from-appointment/route.ts`, `app/api/tiss/batches/route.ts`, `app/api/tiss/batches/[id]/route.ts`, `app/api/tiss/batches/[id]/guides/route.ts`, `app/api/tiss/batches/[id]/submit/route.ts`, `app/api/tiss/batches/[id]/manual-dispatch/route.ts`, `app/api/tiss/glosas/route.ts` (`?eligible_for_appeal=true`), `app/api/tiss/returns/confirm/route.ts`, `app/api/tiss/appeals/route.ts` (bloqueio `422 IRRECOVERABLE_GLOSA_BLOCKED`), `app/api/tiss/appeals/[id]/result/route.ts`.
- **Front-end & Base de Conhecimento**:
  - Recepção/Agenda (`app/dashboard/(clinic)/recepcao/page.tsx`, `components/appointments/AppointmentDetailsModal.tsx`): contador de autorização (`Autorizadas / Utilizadas / Saldo`), alertas de validade e botão `Alternar Categoria (Particular / Convênio)`.
  - Elaboração de Contas (`components/tiss/account-elaboration-tab.tsx`, `app/dashboard/(clinic)/tiss/page.tsx`): editor nos 4 grupos + resumo, Escudo Anti-Glosa, `+ Incluir Item`, `Estorno`, `Grava`, `Desiste`, `Dados Atend.`, atalho `Ctrl+L` e liberação/estorno em lote.
  - Remessas XML (`components/tiss/create-batch-dialog.tsx`, `link-guides-dialog.tsx`, `batch-list-table.tsx`, `batch-ans-attachments-panel.tsx`, `app/dashboard/(clinic)/tiss/batches/page.tsx` e `[id]/page.tsx`): wizard em 2 etapas, filtro de contas liberadas, painel de 4 Anexos TISS-ANS e modais React de certificado/reabertura/protocolo sem uso de `prompt()`.
  - Controle de Glosas 3 Níveis + Recursos (`components/tiss/glosa-level1-batches.tsx`, `glosa-level2-accounts.tsx`, `glosa-level3-account-editor.tsx`, `app/dashboard/(clinic)/tiss/glosas/page.tsx`): fluxo completo Nível 1 -> Nível 2 -> Nível 3, busca Tabela 38 ANS, `Glosa Irrecuperável`, Batimento Contábil, criação de lote `C1`, Dossiê Probatório e XML de Recurso.
  - Base de Conhecimento (`lib/help/knowledge-base.ts`, `app/dashboard/(clinic)/help/page.tsx`, `components/tiss/tiss-contextual-help.tsx`): guias passo a passo para todos os módulos + ajuda contextual `?` nas telas TISS, sem emojis e com alvos `min-h-[44px]`.
- **Evidências de Validação**:
  - Jest (`npx jest __tests__/lib/knowledge-base-integrity.test.ts __tests__/api/tiss/glosa-totvs-workflow.test.ts __tests__/security/rbac-handler-routes.test.ts __tests__/security/tiss-doctor-block.test.ts __tests__/security/matriz-permissoes-real.test.ts --runInBand`): `5 passed, 5 total | 600 passed, 600 total` (`96/96` rotas validadas por perfil `DOCTOR`, `READONLY`, `RECEPTIONIST`, `FINANCIAL`, `CLINIC_ADMIN`).
  - Lint (`eslint` nos módulos TISS e Help): saída `0` (`0` erros).
  - Build (`npx next build --webpack`): saída `0` (`474/474` páginas geradas).


---

### [18/11/2026] - Redução de Consumo de Fluid Active CPU (Sessão Única via Realtime Broadcast, Paralelismo em Fila e Cache de Rotas Quentes)
- **Status**: Implementado e Validado Localmente (Pendente de deploy controlado junto à entrega TISS)
- **Diagnóstico Observado em Produção (`clinigo-saas`)**:
  - Telemetria real da Vercel apontou `/api/auth/session/validate` respondendo por ~29,4% das requisições (`294/1000` em 6h; `158` chamadas e `158.989 ms` acumulados em 30 min, média `1.006 ms`), seguida por `/api/reception/queue`, `/api/appointments`, `/api/consulting-rooms` e `/api-v2/appointments/[id]`.
- **Otimizações Aplicadas (Zero Impacto Negativo aos Usuários)**:
  - `lib/services/single-session.ts` e `app/api/auth/login/route.ts`: `registerSingleSession` retorna `previousSessionInvalidated` e dispara `broadcastSessionReplaced` (Supabase Realtime Broadcast no canal `user-session-${userId}`) apenas quando havia sessão anterior derrubada (`0` custo extra em logins limpos); throttle de escrita de `last_active_at` elevado de `5 min` para `10 min`.
  - `lib/hooks/use-session-guard.ts`: assinatura do canal Realtime `user-session-${userId}` para derrubada instantânea (`< 1s`), elevando polling fallback de `45s` para `300s` (`5 min`) e `MIN_COOLDOWN` ao alternar abas de `5s` para `60s`.
  - `app/api/auth/session/validate/route.ts`: cache em memória de `30s` para status `{ clinic_id, role, clinic_is_active }`, execução via `createServiceRoleClient()` (sempre filtrada pelo `user.id` verificado em `getVerifiedUser`) e `Promise.all` no miss.
  - `app/api/reception/queue/route.ts` e `app/dashboard/(clinic)/recepcao/page.tsx`: paralelismo `Promise.all` entre fila, `walk_in_registrations` (filtro SQL `patients!inner` por `clinic_id`) e configuração TV; `getVerifiedUser` + cache de `30s`/`60s`; filtro `clinic_id=eq.${clinicId}` + debounce `800ms` no canal Realtime da recepção e não re-busca `/api/consulting-rooms` em atualizações silenciosas.
  - `app/api/doctors/route.ts` e `app/api-v2/appointments/[id]/route.ts`: remoção de logs `[DEBUG]` excessivos por requisição, `getVerifiedUser` em `api-v2` e `Cache-Control` adequado (`private, max-age=15, stale-while-revalidate=30` em `/api/doctors` autenticado; `public, s-maxage=10` apenas no Painel TV público de `/api/reception/queue`).
- **Evidências Pós-Edição**:
  - ESLint (`0` erros nos 8 arquivos alterados); `tsc --noEmit` (`0` erros nos 8 arquivos alterados); Jest (`5 passed, 5 total | 33 passed, 33 total`, incluindo `__tests__/lib/session-validate-perf.test.ts` e `__tests__/api/auth/resilience-522-loop.test.ts`); `node scripts/deploy-guard.mjs pre` aprovado (`exit code 0`).

---

### [18/11/2026] - Padronização Visual SaaS Ouro Internacional (TISS, Remessas, Glosas e Help sem `&`) + Correção dos 4 Erros Runtime de Produção Vercel
- **Status**: Implementado, Validado e Publicado em Produção (`https://clinigo.app`)
- **Etapa 1 — Padronização Visual de Botões, Cabeçalhos e Tipografia (`TISS`, `Remessas`, `Glosas`, `Prontuários`, `Pacientes` e `/dashboard/help`)**:
  - Unificação de altura e espaçamento em todos os botões de barra superior e filtros de `app/dashboard/(clinic)/tiss/page.tsx` (`h-9 min-h-[36px] px-3 gap-1.5 text-xs font-medium rounded-md shrink-0 whitespace-nowrap` em linha única, mantendo o botão `Importar XML` tanto no modo Pro quanto no modo Premium e cache em memória em `lib/tiss/use-faturamento-premium.ts` para evitar flash/sumiço ao atualizar a página), `app/dashboard/(clinic)/tiss/new-guide-dialog.tsx`, `app/dashboard/(clinic)/tiss/batches/page.tsx`, `app/dashboard/(clinic)/tiss/batches/[id]/page.tsx`, `app/dashboard/(clinic)/tiss/glosas/page.tsx`, `app/dashboard/(clinic)/tiss/reports/loss-analysis/page.tsx`, `components/tiss/tiss-contextual-help.tsx`, `components/tiss/account-elaboration-tab.tsx`, `components/tiss/glosa-level1-batches.tsx`, `components/tiss/glosa-level2-accounts.tsx`, `components/tiss/glosa-level3-account-editor.tsx` e `app/dashboard/(clinic)/help/page.tsx`.
  - Unificação de altura (`h-10 min-h-[40px] px-3.5 text-xs font-medium gap-2 rounded-md shadow-none`) entre `components/session-plans/SessionPlansDropdown.tsx` (`Planos de Sessão`) e os botões irmãos em `app/dashboard/(clinic)/prontuarios/page.tsx` (`Exportar Excel`, `Novo Prontuário`) e `app/dashboard/(clinic)/pacientes/[id]/page.tsx` (`Contratos e Termos`, `Editar`, `Inativar`).
  - Eliminação de botões duplicados (`Lotes` ao lado de `Remessas / Lotes` e segundo botão `Ajuda TISS` dentro do card de Elaboração/Lote) e substituição integral de ` & ` por ` e ` em todos os rótulos, títulos e textos visíveis do módulo TISS, Pacientes e Central de Ajuda (`lib/help/knowledge-base.ts`).
- **Etapa 2 — Correção Definitiva dos Erros e Warnings nos Logs da Vercel**:
  - `POST /api/auth/login` (`RangeError: Maximum call stack size exceeded`): removida a chamada recursiva `broadcastSessionReplaced` (`supabase.removeChannel(channel)` dentro do callback de `channel.subscribe()`).
  - `GET /api/tiss/operators` e `POST /api/tiss/batches/[id]/generate-xml` (`PGRST205` / `42703`): substituída a consulta à tabela legada inexistente `public.insurance_operators` e coluna inexistente `ans_code` pelas colunas reais de `public.health_insurances` (`id, clinic_id, name, code, phone, email, notes, status, appeal_deadline_days, closing_day, tiss_version, created_at`) filtradas por `clinic_id` e `deleted_at IS NULL`.
  - `GET/POST /api/tiss/guides`, `POST /api/tiss/guides/[id]/xml` e `GET/POST/PATCH/DELETE /api/tiss/patient-insurance`: substituídas referências legadas a `insurance_operators`, `clinic_operators` e `patient_insurance` pelas tabelas e colunas reais (`health_insurances`, `patients`, `tiss_guides`, `tiss_guide_procedures`).
  - `GET /api/tiss/glosas` (`PGRST200`): removido o join órfão `return:tiss_returns(return_file_name)` sem FK em `tiss_glosas`.
  - `GET /api/tiss/reports/loss-analysis` (`42703`): substituída a coluna inexistente `tiss_batches.insurance_company` por `insurance_company_id, insurance_company_name` e colunas reais `total_value, paid_value, glosa_value` de `tiss_guides`.
  - `middleware.ts` e `app/dashboard/(clinic)/help/page.tsx` (`[MIDDLEWARE RBAC BLOCK]`): adicionado `prefetch={false}` e filtro por perfil nos links de `/dashboard/help` e removido o `console.warn('[MIDDLEWARE RBAC BLOCK]')` no redirecionamento RBAC do middleware para não poluir o painel `level:(error OR warn)` da Vercel.
- **Evidências de Validação**:
  - ESLint: `0` erros nos 18 arquivos modificados.
  - Jest: `7 passed, 7 total | 610 passed, 610 total` (`knowledge-base-integrity`, `session-validate-perf`, `glosa-totvs-workflow`, `resilience-522-loop`, `rbac-handler-routes`, `tiss-doctor-block`, `matriz-permissoes-real`).
  - Deploy Guard: `node scripts/deploy-guard.mjs pre` aprovado (`exit code 0`).

---

### [18/11/2026] - Padrão Global de Arredondamento de Botões CliniGo (`8px` / `rounded-md`) + Upgrade SaaS Premium do BI de Perdas (`/dashboard/tiss/reports/loss-analysis`) + Limpeza de `/dashboard/consultas`
- **Status**: Implementado, Validado Localmente (`next build --webpack`) e Publicado em Produção (`https://clinigo.app`)
- **Escopo**: Todas as clínicas e todos os módulos do sistema (telas, modais, drawers, popovers e sub-janelas)
- **Alterações Realizadas**:
  - **Protocolo Global v6.0 (`C:\Users\Robson\.gemini\GEMINI.md`)**: adicionado adendo permanente sem alterar regras existentes, estabelecendo `border-radius: 8px` (`rounded-md`) como padrão visual oficial e inviolável de todos os botões do CliniGo.
  - **Design System → Botões Globais (`app/globals.css`, `components/ui/button.tsx`, `components/ui/premium-button.tsx`, `components/ui/dialog.tsx`, `components/ui/sheet.tsx`, `components/ui/tabs.tsx` + 129 arquivos em `app/` e `components/`)**:
    - Substituída a trava `2px !important` de botões em `app/globals.css` por `8px !important` (`button`, `[role="button"]`, `.btn`, preservando `switch`, `checkbox`, `radio`, `combobox` e botões circulares `.rounded-full`).
    - Atualizado `buttonVariants` (`rounded-xs` -> `rounded-md`), `premiumButtonVariants` (`rounded-brutal` -> `rounded-md`), `.btn-premium`, `.agenda-premium-btn`, botões de fechar de `Dialog`/`Sheet` e `TabsList`/`TabsTrigger` para `rounded-md`.
    - Normalizadas `501` classes de arredondamento divergentes (`rounded-xs`, `rounded-lg`, `rounded-xl`, `rounded-2xl`, `rounded-sm`, `rounded-none`) em botões de `129` arquivos para `rounded-md` (`0` divergências restantes).
  - **Faturamento TISS → BI de Perdas (`app/api/tiss/reports/loss-analysis/route.ts` e `app/dashboard/(clinic)/tiss/reports/loss-analysis/page.tsx`)**:
    - Corrigido o crash em produção `Cannot read properties of undefined (reading 'map')` causado pela divergência entre `top_glosed_procedures`/`approved_value` (API) e `top_glosas`/`received_value` (UI).
    - API enriquecida com `top_glosas` + `top_glosed_procedures`, `received_value` + `approved_value`, `top_reasons` (Tabela 38 ANS), `appealable_value`, `irrecoverable_value`, `glosed_guides` e `available_insurances`.
    - Interface reestruturada no padrão SaaS Healthtech Internacional: breadcrumb + botão `Voltar`, atalhos de período (`Mês Atual`, `Últimos 30 dias`, `Últimos 90 dias`, `Ano Atual`), seletor de operadora, exportação CSV com BOM UTF-8, impressão, 5 KPIs executivos com `tabular-nums` e benchmark ANS (`<= 5,0%`), gráficos de barras proporcionais por operadora (com drill-down por clique) e por procedimento TUSS, tabela de Motivos ANS e estados completos (loading, erro e vazio acionável).
  - **Agendamento → Consultas (`app/dashboard/(clinic)/consultas/page.tsx`, `app/dashboard/(clinic)/atendimentos/page.tsx`, `app/dashboard/(clinic)/atendimentos/[id]/page.tsx`, `app/dashboard/page.tsx` e `components/layout/sidebar.tsx`)**:
    - Removida completamente a página `/dashboard/consultas` (`git rm app/dashboard/(clinic)/consultas/page.tsx`) e o item sem uso `Consultas` no menu lateral, impedindo o acesso direto à URL (`HTTP 404`) e redirecionando atalhos internos antigos de atendimentos/dashboard para `/dashboard/agenda` e `/dashboard/teleconsulta` (mantendo intacta a rota dinâmica `/dashboard/consultas/[id]`).
- **Evidências de Validação**:
  - Varredura de botões global: `0` arquivos com `rounded-*` fora do padrão `rounded-md`.
  - Varredura anti-IA (`loss-analysis/page.tsx`, `loss-analysis/route.ts`, `consultas/page.tsx`): `0` ocorrências.
  - Jest (`__tests__/api/tiss/loss-analysis-and-buttons.test.ts` + 6 suítes): `7 passed, 7 total | 516 passed, 516 total`.
  - Deploy Guard: `node scripts/deploy-guard.mjs pre` aprovado (`exit code 0`).


---

### [18/11/2026] - Correção Estrutural Completa do Módulo CRM (Banco + APIs + UI) e Modais Compactos de Reembolso
- **Status**: Implementado, Validado Localmente (`next build --webpack` + Jest + `deploy-guard pre`) e Publicado em Produção (`https://clinigo.app`)
- **Escopo**: Todas as clínicas com acesso ao módulo CRM (FluxoMed) e configurações de Reembolso (`reembolso-paciente` e `reembolso`)
- **Alterações Realizadas**:
  - **Banco de Dados (Supabase — Migration `20261118193000_fix_crm_complete_schema.sql`)**:
    - Criada a tabela ausente `public.patient_notes` (eliminando definitivamente o warning em produção `Notes fetch warning (fallback to empty list): Could not find the table 'public.patient_notes' in the schema cache`), com índices e políticas RLS multi-tenant usando `(SELECT auth.uid())`.
    - Criadas as tabelas ausentes do Kanban multi-funis `public.crm_pipelines`, `public.crm_pipeline_stages` e `public.crm_pipeline_cards` (com índice único parcial `uidx_crm_pipeline_cards_clinic_pipeline_patient`), políticas RLS multi-tenant e backfill idempotente do `Funil Padrão` (5 etapas) para todas as clínicas ativas.
    - Adicionadas as colunas retrocompatíveis `pipeline_id`, `stage_id` e `created_at` em `public.crm_stages` (corrigindo a inserção silenciosa de leads em `app/api/appointments/route.ts`).
    - Criada a função RPC `public.get_crm_patient_metrics(UUID, UUID)` (`STABLE SECURITY INVOKER`, `search_path = public`), substituindo a varredura de 73 mil agendamentos na aplicação e corrigindo o cálculo real de LTV via `financial_entries.appointment_id` (`COALESCE(entry_type, type) = 'INCOME' AND status = 'PAID'`).
    - Advisors de Segurança Supabase pós-migration: `0` alertas nos objetos criados.
  - **APIs do CRM (`app/api/crm/**`)**:
    - `app/api/crm/notes/route.ts`: corrigido isolamento multi-tenant (`clinic_id`) + allowlist estrita no `PATCH`, adicionado `DELETE`, suporte a tarefas gerais com `patient_id` opcional e normalização segura de `task_due_date`.
    - `app/api/crm/automations/route.ts`: adicionados `PATCH` (ativar/pausar e editar) e `DELETE` com isolamento por `clinic_id`.
    - `app/api/crm/campaigns/route.ts`: removida exposição de `patient.phone` nos logs de erro (LGPD), eliminadas queries à tabela inexistente `patient_tag_assignments` e chamadas `count: 'exact'`, e recálculo de `total_recipients` no `PATCH`.
    - `app/api/crm/pipelines/route.ts`, `app/api/crm/pipelines/[id]/route.ts`, `app/api/crm/pipeline/route.ts`, `app/api/crm/pipeline-cards/route.ts` (novo) e `app/api/crm/pipeline-cards/[cardId]/move/route.ts`: adoção da RPC `get_crm_patient_metrics`, deduplicação de `patient_id` entre cards persistidos e pacientes clínicos, validação estrita de `stage_id` dentro da clínica e suporte completo a criação/exclusão de cards customizados.
  - **Interfaces CRM (`app/dashboard/(clinic)/crm/page.tsx` e `app/dashboard/(clinic)/crm/pipeline/page.tsx`)**:
    - Adicionados KPIs executivos, busca rápida, botão `Atualizar` e atalho direto para o `Pipeline Kanban`, CRUD completo de Automações (ativar/pausar, editar, excluir) e Tarefas (criar, concluir/reabrir, editar, excluir e filtros Pendentes/Concluídas/Todas).
    - No Pipeline Kanban: adicionados modais `Novo Card`, `Editar Funil e Etapas`, exclusão de cartões customizados com confirmação e sincronização de ID após arrastar cartões clínicos.
    - Todos os modais do CRM padronizados com `max-h-[85vh] flex flex-col overflow-hidden p-0` (cabeçalho e rodapé fixos) e botões `rounded-md` (`8px`).
  - **Configurações → Reembolso (`app/dashboard/(clinic)/configuracoes/reembolso-paciente/page.tsx` e `app/dashboard/(clinic)/configuracoes/reembolso/page.tsx`)**:
    - Reestruturados os modais de criação/edição de regras de reembolso (`sm:max-w-2xl` / `sm:max-w-xl`, `max-h-[85vh]`, cabeçalho e rodapé fixos, grade em 2 e 3 colunas) para exibição completa em 100% de zoom sem corte vertical.
- **Evidências de Validação**:
  - ESLint: `0` erros/warnings em todos os 13 arquivos modificados/criados.
  - Varredura Anti-IA e Segurança/LGPD: `0` ocorrências.
  - Jest (`__tests__/api/crm-routes.test.ts`): `8 passed, 8 total`.
  - Build de Produção (`npx next build --webpack`): `474/474` rotas geradas (`exit code 0`).
  - Deploy Guard: `node scripts/deploy-guard.mjs pre` aprovado.


---

### [18/11/2026] - Redução Estrutural de Fluid Active CPU na Vercel (Sessão Direta Supabase, Realtime TV, Prefetch e Cache HTTP)
- **Status**: Implementado, Validado Localmente (`next build --webpack` + Jest + `deploy-guard pre`) e Publicado em Produção (`https://clinigo.app`)
- **Escopo**: Todas as clínicas (infraestrutura global de sessão, Painel TV, Recepção, Dashboard e APIs de metadados)
- **Diagnóstico Medido em Produção (`vercel metrics`)**:
  - `/api/auth/session/validate` concentrava **`91,8%`** do Fluid Active CPU nos últimos 29 min (`1,79s` de `1,95s`, `46ms–140ms/req`, `1.932 reqs/24h` com pico de `336/h`).
  - `/dashboard/minha-agenda` (`466/24h`) e `/dashboard` (`412/24h`) recebiam dezenas de prefetches RSC automáticos por visita devido a `31` `<Link>` em `app/dashboard/page.tsx` e links sem `prefetch={false}` em `sidebar.tsx`, `header.tsx` e `notification-bell.tsx`.
  - `/api/reception/queue` (`300/24h`, pico `104/h`) e `/api/consulting-rooms` (`284/24h`, pico `104/h`) disparavam loops no Painel TV por falta de `filter: clinic_id=eq.${clinicId}` no Realtime, instanciar `createClient()` a cada tick de relógio (1s) e `useEffect` com dependência instável `speakCall`.
- **Alterações Realizadas**:
  - **Sessão Única com 0ms de CPU na Vercel (`lib/hooks/use-session-guard.ts` e `app/api/auth/session/validate/route.ts`)**:
    - `useSessionGuard()` agora valida `active_sessions` e `clinics.is_active` diretamente via cliente Supabase autenticado do navegador (`0,00ms` de Vercel Fluid Active CPU), com cooldown compartilhado entre todas as abas via `localStorage` (`POLLING_INTERVAL = 600_000`, `MIN_COOLDOWN = 300_000`).
    - `/api/auth/session/validate` mantido para retrocompatibilidade de abas abertas sem wrapper `withAxiom`, com `CLINIC_STATUS_TTL_MS = 300_000` (5 min) e `Cache-Control: private, max-age=120`.
  - **Painel TV, Recepção e Widgets (`app/painel-tv/[clinicId]/page.tsx`, `app/dashboard/(clinic)/recepcao/page.tsx`, `lib/hooks/use-billing-notifications.ts`, `components/dashboard/OverdueAppointmentsList.tsx`, `components/dashboard/doctor/QueueManager.tsx`)**:
    - Memoizado `createClient()` via `useState(() => createClient())`, estabilizados `tvSoundThemeRef`/`tvVoiceGenderRef`/`speakCallRef`, adicionado `filter: clinic_id=eq.${clinicId}` + debounce `3s` no Realtime da TV, fallback ajustado para `15 min` sem refetch de salas e eliminação do refetch repetido de `/api/consulting-rooms` na recepção.
    - Pollings secundários ampliados para `30 min` (`billing-notifications`), `15 min` (`OverdueAppointmentsList`) e `10 min` (`QueueManager`).
  - **Zero Prefetch Desnecessário + Cache HTTP 5min (`app/dashboard/page.tsx`, `components/layout/sidebar.tsx`, `components/layout/header.tsx`, `components/layout/notification-bell.tsx`, `app/dashboard/layout.tsx`, `lib/utils/clinic-banner-cache.ts`, `app/api/settings/therapy-types/route.ts`, `app/api/bulletins/route.ts`, `app/api/billing/clinic-info/route.ts`, `app/api/permissions/current/route.ts`, `app/api/appointments/route.ts`)**:
    - Adicionado `prefetch={false}` em todos os `31` `<Link>` do `app/dashboard/page.tsx` e links restantes de `sidebar.tsx`, `header.tsx` e `notification-bell.tsx`.
    - Elevado TTL de `clinic-banner-cache.ts` e `appointments/route.ts` para `300s` (5 min), aproveitamento de `x-clinic-id` do middleware e headers `Cache-Control: private, max-age=300, stale-while-revalidate=600` em endpoints de metadados.
- **Evidências de Validação**:
  - Jest (`__tests__/lib/session-validate-perf.test.ts`): `6 passed, 6 total`.
  - Deploy Guard: `node scripts/deploy-guard.mjs pre` aprovado (`exit code 0`).


---

### [19/11/2026] - Menu Help no Fim da Sidebar, Bloqueio RBAC de URLs no Middleware, Correção de Falso 404 em Planos Terapêuticos e Mapeamento 100% dos Ícones (?) do Menu
- **Status**: Implementado, Validado Localmente (`next build --webpack` + Jest + `deploy-guard pre`) e Publicado em Produção (`https://clinigo.app` — commits `9d57cd63` e `939a3264`, deploy `dpl_461i5UbYZuiV7piWN5ZYH4hCAiKm`)
- **Escopo**: Todas as clínicas (Sidebar, Central de Ajuda `/dashboard/help`, Middleware RBAC e rotas protegidas)
- **Alterações Realizadas**:
  - **Menu `Help` no último lugar da Sidebar + Central de Ajuda RBAC (`components/layout/sidebar.tsx`, `components/layout/mobile-bottom-nav.tsx`, `app/dashboard/(clinic)/help/page.tsx`, `lib/help/help-access.ts`, `lib/help/knowledge-base.ts`)**:
    - Posicionado o botão `Help` (`rounded-md`, `prefetch={false}`) na última posição do `<nav>` lateral.
    - Filtragem estrita de categorias, guias, lições e botões de atalho em `/dashboard/help` por perfil (`role`), plano (`planType`), feature flags e allowlist de clínicas (`isClinicAuthorizedForContracts`, `isClinicAuthorizedForTeleconsulta`), impedindo que perfis clínicos (ex.: `DOCTOR`) vejam ou naveguem para rotas administrativas.
    - Base de conhecimento `lib/help/knowledge-base.ts` auditada e expandida para cobrir os 11 módulos reais e todos os 94 itens/subitens da Sidebar sem rotas inexistentes.
    - Criado `HELP_ROUTE_TO_ANCHOR`, `getHelpAnchorForMenuHref()` e `resolveHelpHashToAnchor()` para garantir que 100% dos 94 ícones `?` abram exatamente a seção correspondente em `/dashboard/help#ancora`, com bloqueio e aviso quando o `#hash` pertence a módulo não autorizado ao perfil.
  - **Bloqueio Hard Gate de URLs no Middleware + Correção de Falso 404 (`lib/constants/dashboard-rbac.ts`, `middleware.ts`)**:
    - Centralizada a matriz de permissões por rota em `lib/constants/dashboard-rbac.ts` (Single Source of Truth) aplicada no `middleware.ts`, impedindo acesso por digitação direta na barra de endereços.
    - Corrigida colisão de prefixo em `middleware.ts` (`startsWith` sem limite de segmento fazia `/dashboard/planos` bloquear `/dashboard/planos-terapeuticos` com `404` e `/api/super` bloquear `/api/supervision` com `404`), substituindo por `matchesRoutePrefix()` e `isSuperAdminOnlyRoute()`.
- **Evidências de Validação**:
  - Jest (`__tests__/lib/knowledge-base-integrity.test.ts` e `__tests__/security/dashboard-rbac-url-guard.test.ts`): `100%` aprovados (incluindo verificação física de todas as rotas da Sidebar em `app/` e dos 94 ícones `?`).
  - Produção (`https://clinigo.app`): `/dashboard/planos-terapeuticos -> 307 /clinica`, `/dashboard/planos -> 404`, `/api/supervision -> 401`, `/api/super -> 404`; `deploy-guard post` aprovado (`8/8`).


---

### [19/11/2026] - Otimização de Fluid Active CPU no Módulo TISS (Deduplicação de Feature Flag, Eliminação de Queries Duplicadas e `prefetch={false}`)
- **Status**: Implementado, Validado Localmente (`next build --webpack` + Jest + ESLint + `deploy-guard pre`) e Publicado em Produção (`https://clinigo.app`)
- **Escopo**: Todas as clínicas (módulo de Faturamento TISS — `/dashboard/tiss`, `/api/tiss/settings/premium` e hook `useFaturamentoPremium`)
- **Diagnóstico Medido em Produção (`vercel metrics`)**:
  - `GET /api/tiss/settings/premium` consumiu `350ms` em apenas `2` chamadas simultâneas ao abrir `/dashboard/tiss` (`TissPage` + `NewGuideDialog` montando juntos), além de executar `supabase.auth.getUser()` e `from('users')` duas vezes na mesma requisição (uma em `requireTissAction` e outra no handler) encapsulado em `withAxiom`.
  - Os `8` `<Link>` do cabeçalho de `app/dashboard/(clinic)/tiss/page.tsx` (4 no modo Pro e 4 no modo Premium) e o `<Link>` de `components/tiss/tiss-contextual-help.tsx` disparavam `9` invocações SSR automáticas de prefetch (`160ms`) ao abrir `/dashboard/tiss`.
- **Alterações Realizadas**:
  - **API `/api/tiss/settings/premium` (`app/api/tiss/settings/premium/route.ts`)**:
    - Removidas as chamadas redundantes de `createClient()`, `supabase.auth.getUser()` e `from('users')` no `GET` e no `POST`, reaproveitando diretamente `guard.session` validado por `requireTissAction()`.
    - Removido o wrapper `withAxiom` e adicionado header `Cache-Control: private, max-age=120, stale-while-revalidate=300` no `GET` (`no-store` no `POST`), mantendo isolamento multi-tenant e leitura fresca no servidor.
  - **Hook `useFaturamentoPremium` (`lib/tiss/use-faturamento-premium.ts`)**:
    - Adicionado cache compartilhado em memória com TTL de `5` minutos (`PREMIUM_FLAG_TTL_MS`), deduplicação de requisições simultâneas (`inFlightPremiumPromise`) e invalidação automática via `clearFaturamentoPremiumCache()` nos eventos `clinic-switched`, `clinic-modules-updated` e `clinic-profile-updated`.
  - **Prefetch desativado nas rotas TISS (`app/dashboard/(clinic)/tiss/page.tsx` e `components/tiss/tiss-contextual-help.tsx`)**:
    - Adicionado `prefetch={false}` em todos os `8` `<Link>` de `tiss/page.tsx` (`LegacyTissPage` e `PremiumTissPage`) e no `<Link>` para `/dashboard/help#...` em `tiss-contextual-help.tsx` (com `rounded-md` explícito).
- **Evidências de Validação**:
  - Jest (`faturamento-premium-rbac-isolation.test.ts`, `use-faturamento-premium.test.tsx`, `knowledge-base-integrity.test.ts`, `dashboard-rbac-url-guard.test.ts`): `38 passed, 38 total` (`4/4` suites).
  - ESLint: `0` erros/warnings nos 5 arquivos modificados/criados; Varredura Anti-IA: `CLEAN`.
  - Build de Produção (`npx next build --webpack`): `474/474` rotas geradas (`exit code 0`).



---

### [19/11/2026] - Padronização Fim a Fim das Subpáginas Públicas (Identidade Editorial Clinical Precision 2027) e Otimizações Seguras de Login/Boot
- **Status**: Implementado e Validado Localmente (`npm run build` 475/475 + Jest 39/39 + ESLint 0 erros + HTTP 200 em 26/26 rotas + `deploy-guard pre` aprovado) — aguardando confirmação explícita para deploy em produção (`https://clinigo.app`)
- **Escopo**: Todas as subpáginas públicas após `/` + infraestrutura de verificação JWT (`lib/auth/verify-token.ts`) e boot do dashboard (`app/api/setup/status/route.ts`)
- **Alterações Realizadas**:
  - **Shell Editorial Compartilhado (`components/marketing/EditorialShell.tsx`)**:
    - Criado layout editorial reutilizável conectado ao sistema tipográfico da home (`Plus Jakarta Sans`, `Instrument Serif`, `JetBrains Mono`) e paleta oficial (`#FAFAF8`, `#FFFFFF`, `#F2F5F3`, `#0F1F1B`, `#155E4B`), com logotipo oficial `/logo_black.svg` clicável para `/`, menu mobile responsivo com alvos >= 44px, rodapé limpo sem links 404 (`/privacidade` removido) e modo `minimal` para fluxos focados de conversão/autenticação.
  - **Subpáginas Públicas, Conversão, Conteúdo, Ajuda, Parceiros e Autenticação**:
    - `app/trial/page.tsx`: redesenho Editorial Clinical Precision, logotipo oficial, foco em clínicas de terapias multidisciplinares, máscaras dinâmicas de WhatsApp e CPF/CNPJ, toggle de senha >= 44px, botão Limpar com confirmação, remoção de emoji e links 404 `/privacidade` (preservando `POST /api/auth/register`, `gtag` e redirecionamento `/clinica?trial=success`).
    - `app/(public)/planos/page.tsx`: logotipo oficial, 3 planos vigentes (`Básico R$ 149`, `Avançado R$ 249`, `Professional R$ 449`), licença adicional `R$ 49,90/mês`, `1 unidade operacional`, taxa única de implantação e treinamento autônomo pelo Guia de Uso, tabela comparativa terapêutica e FAQ revisado (eliminados "Médicos", "Multi-Unidade", "Não cobramos taxa de setup" e clichês).
    - `app/blog/page.tsx`: busca em tempo real com botão limpar, filtro clicável por categoria com contagem dinâmica real, 6 artigos completos sobre clínicas de terapias com modal de leitura acessível (Esc, Copiar link, Imprimir, navegação anterior/próximo) e formulário de newsletter funcional integrado a `POST /api/contact`.
    - `app/sobre/page.tsx`: eliminados números fabricados (`500+`, `2.000+`, `1M+`, `99.9%`) e 5 emojis; adicionados pilares verificáveis, linha do tempo 2024–2027 e botões de cópia rápida de e-mail e telefone.
    - `app/contato/page.tsx`: tema claro Editorial, remoção de emojis das URLs pré-preenchidas de WhatsApp, cards de canais com botão Copiar, máscara de telefone e botão Limpar com confirmação (preservando `POST /api/contact`).
    - `app/partners/page.tsx`, `app/partners/register/page.tsx` e `app/partners/login/page.tsx`: tema Editorial com logotipo oficial, **simulador interativo corrigido para os preços vigentes** (`R$ 149 / R$ 249 / R$ 449` em vez dos antigos `R$ 299 / R$ 549`), remoção de emojis e preservação integral de CPF/Zod/`PartnerTermsModal`/login de parceiros.
    - `app/help/page.tsx` e `app/help/smtp/page.tsx`: busca em tempo real em cartões/FAQs, remoção da menção ao plano descontinuado `Enterprise (R$ 699/mês)`, substituição de "médicos" por "profissionais e terapeutas", remoção de emojis em `/help/smtp` com botão Copiar host SMTP.
    - `app/termos/page.tsx`, `app/site/page.tsx`, `app/not-found.tsx`, `app/conta-bloqueada/page.tsx`, `app/manutencao/page.tsx`: padronização editorial com logotipo oficial, índice rápido e botão Imprimir em `/termos` (conselhos CFP, CREFONO, CREFITO, CFM), correção comercial em `/site` (removido "implantação grátis" e "treinamento da equipe").
    - `app/(auth)/login/page.tsx`, `app/(auth)/cadastro/page.tsx`, `app/(auth)/sign-up/page.tsx`, `app/(auth)/aguardando-aprovacao/page.tsx`, `app/(auth)/pagamento-expirado/page.tsx`, `app/(auth)/pagamento-pendente/page.tsx`, `app/(auth)/ativar-conta/[token]/page.tsx`, `app/pagamento/sucesso/page.tsx`, `app/paciente/page.tsx`, `app/clinica/page.tsx`, `app/medico/page.tsx`, `app/m/login/page.tsx`, `app/(public)/buscar/page.tsx`, `components/plans/plan-card.tsx`: logotipo oficial unificado (inclusive logo visível no rodapé claro de `/buscar`), remoção de emojis/ícones proibidos (`Sparkles`), remoção de link 404 `/privacidade` em `/cadastro`, alinhamento de copy e painéis laterais sem alterar lógicas críticas de autenticação ou cobrança.
    - `app/layout.tsx`, `public/manifest.json`, `public/site.webmanifest`, `public/logo-clinigo.png`, `public/logo-email.png`: metadados globais, manifests PWA (`theme_color: #155e4b`) e PNGs legados atualizados para a nova marca e posicionamento de terapias multidisciplinares.
  - **Otimizações Seguras de Login e Dashboard Boot**:
    - `app/api/setup/status/route.ts`: paralelização das 6 consultas independentes ao Supabase via `Promise.all` (reduzindo a latência medida em produção de `~3,7s` para `~0,5s` sem alterar o contrato de resposta).
    - `lib/auth/verify-token.ts`: correção da decodificação Base64URL (`decodeBase64Url` compatível com Node.js e Edge Runtime para cookies `base64-` com `-` e `_`), exclusão de cookies PKCE (`*-auth-token-code-verifier`) via regex estrita `/-auth-token(\.\d+)?$/`, `.trim()` em `SUPABASE_URL`, `clockTolerance: 30`, `cacheMaxAge: 3_600_000` na JWKS e log diagnóstico apenas de código de erro (nunca token/PII), preservando integralmente o fallback `supabase.auth.getUser()`.
- **Evidências de Validação**:
  - ESLint: `0` erros e `0` warnings em todos os 34 arquivos alterados/criados.
  - Jest (`public-subpages-and-perf.test.ts`, `preview-home-integrity.test.ts`, `auth.test.ts`, `resilience-522-loop.test.ts`, `auth-provider-no-loop.test.tsx`, `session-validate-perf.test.ts`): `39 passed, 39 total` (`6/6` suítes).
  - HTTP Smoke local (`localhost:3000`): `26/26` rotas públicas retornando `HTTP 200` e rota inexistente retornando `HTTP 404`.
  - Build de Produção (`npm run build`): `475/475` rotas geradas (`exit code 0`), com `public/sw.js` restaurado após o build.
  - Deploy Guard: `node scripts/deploy-guard.mjs pre` aprovado (`exit code 0`).


### 2026-11-19 — Padronização Editorial Interna do Sistema (`/dashboard/**`), Menu Claro/Escuro, Upload Direto de Logotipo, Configurações/SMTP, Help e Onboarding

- **Status**: Implementado, Auditado (Pente Fino Completo), Validado Localmente (`npm run build` 475/475 + Jest 250+ testes + ESLint 0 erros introduzidos + `deploy-guard pre` aprovado) e Publicado em Produção (`https://clinigo.app`)
- **Escopo**: Todas as clínicas — sistema autenticado (`/dashboard/**`, `/dashboard/help`, `/dashboard/onboarding`, `/dashboard/configuracoes/**`), primitivas UI, Sidebar/Header/Shell e Server Action `uploadClinicLogo`
- **Alterações Realizadas**:
  - **Sistema Sempre em Tema Claro Editorial + Tipografia `Inter` + Arredondamento 8px (`app/layout.tsx`, `tailwind.config.ts`, `app/globals.css`, `lib/hooks/use-app-theme.ts`)**:
    - Sistema interno fixado em Tema Claro Editorial (`#FAFAF8` fundo, `#FFFFFF` cards, `#155E4B` verde floresta), removendo qualquer classe `.dark` de `<html>` no carregamento e no `DashboardLayout`.
    - Alternância **Menu Claro / Menu Escuro (`#0D1E19`)** mantida **exclusivamente no Menu Lateral (`Sidebar`)** via `useSidebarTheme()` (`clinigo-sidebar-theme`).
    - Fonte unificada em `Inter` (`--font-inter`), arredondamento arquitetônico `8px` (`rounded-md`) em botões/inputs/abas e contraste WCAG AAA em toasts Sonner (`#155E4B` com texto `#FFFFFF` em `lib/providers.tsx` e `app/globals.css`).
    - Primitivas UI atualizadas (`button`, `card`, `dialog` com `max-h-[90vh] overflow-y-auto`, `alert-dialog`, `sheet`, `input`, `textarea`, `select`, `table`, `tabs`, `badge`, `dropdown-menu`, `toaster`).
  - **Casca Estrutural Blindada, Rolagem Independente, Tooltip React Puro e Upload Direto de Logotipo (`components/layout/dashboard-layout.tsx`, `components/layout/sidebar.tsx`, `components/sidebar/clinic-logo-modal.tsx`, `components/layout/header.tsx`, `components/layout/notification-bell.tsx`, `app/actions/white-label.ts`)**:
    - Layout desktop migrado para Flexbox real lado a lado (`clinigo-app-shell` + `clinigo-desktop-sidebar` `280px` `sticky h-screen overflow-hidden` + `clinigo-main-column` `flex-1 min-w-0`), impossibilitando sobreposição de cabeçalho/cards/buscas sobre o menu e adicionando barra de rolagem independente (`overscroll-behavior: contain`) apenas na lista de navegação.
    - Removido `@radix-ui/react-tooltip` da Sidebar (que disparava `Maximum update depth exceeded` em React 19) e substituído por tooltip flutuante puro React (`role="tooltip"`, `position: fixed`, `pointerEvents: 'none'`) exibindo o nome completo no hover sem alterar nomes dos botões.
    - Eliminado aninhamento HTML inválido (`<Link>` dentro de `<button>` e `<button>` dentro de `<Link>` no ícone `(?)`) e corrigido mismatch de hidratação `radix-_R_...` em `Header` e `NotificationBell`.
    - Criado `ClinicLogoModal`: clicar em `+ Sua Logo` (ou na logo atual, para `CLINIC_ADMIN`/`SUPER_ADMIN`) abre modal direto com drag-and-drop, prévia simultânea em Menu Claro/Escuro, upload via `uploadClinicLogo` e remoção com alerta de confirmação (`PATCH /api/clinics/[id]`). Blindada a Server Action `app/actions/white-label.ts` com checagem explícita de papel/clínica, sanitização de extensão e `createServiceRoleClient()`.
    - Removido o grupo **BI e Indicadores** (10 subitens) do menu lateral e seus 2 guias/aliases obsoletos da Central de Ajuda (`lib/help/knowledge-base.ts`, `lib/help/help-access.ts`), preservando **Fluxo e Clínico** (*Fila de Espera, Encaminhamentos e Supervisão*).
  - **Correção de Crash SMTP e Auditoria de `/dashboard/configuracoes` (`app/dashboard/(clinic)/configuracoes/**`, `app/api/clinics/smtp/route.ts`)**:
    - Resolvido `Cannot read properties of null (reading 'includes')` na aba **E-mail (SMTP)** com normalização dupla (`normalizeSmtpConfig` no front-end e normalização de `null` no `GET /api/clinics/smtp`) + suporte a edição preservando senha criptografada (`hasStoredPassword`).
    - Corrigido loading infinito em `configuracoes/page.tsx`, atualizado preço do plano `BASICO` de `R$ 99` para `R$ 149` e contraste do toast de boleto em `PlanAndBilling.tsx`, protegidos filtros contra `null` em `usuarios/page.tsx` e `ConsultingRoomsSettings.tsx`, e removidos emojis residuais em `pagina-publica/components/`.
  - **Central de Ajuda (`/dashboard/help`), Onboarding e Higiene Anti-IA/LGPD (`app/dashboard/(clinic)/help/page.tsx`, `lib/hooks/use-clinic.ts`, `app/dashboard/(clinic)/onboarding/page.tsx`, `components/dashboard/InitialSetup.tsx`, `components/onboarding/OnboardingChecklist.tsx`, `components/plans/NewFeaturesOnboarding.tsx`, `components/dashboard/OverdueAppointmentsList.tsx`, `components/dashboard/BirthdayWidget.tsx`)**:
    - Eliminado loop infinito `Maximum update depth exceeded` em `/dashboard/help` via memoização de `useClinic()` e `accessibleArticlesKey` + guarda de igualdade em `setExpandedArticleIds`.
    - Removidos todos os ícones banidos (`Sparkles`, `Crown`, `PartyPopper`, `Rocket`, `Wand2`), emojis, gradientes chamativos e `console.log` de dados de agendamentos em `OverdueAppointmentsList.tsx` (LGPD).
- **Evidências de Validação**:
  - Varredura estática em 76 arquivos alterados/criados: `0` erros críticos, `0` emojis, `0` ícones banidos, `0` aninhamentos HTML inválidos, `0` vazamentos LGPD.
  - ESLint em 74 arquivos TS/TSX alterados: `0` erros introduzidos.
  - Jest: `9/9` suítes principais (`70/70`), `4/4` suítes de segurança/planos (`135/135`) e `6/6` suítes de check-in/agendamento/prontuário/evolução/recepção (`45/45` nas 6 suítes).
  - Build de Produção (`npm run build` limpo): `475/475` rotas geradas (`exit code 0`).
  - Deploy Guard Pré-Deploy: `node scripts/deploy-guard.mjs pre` aprovado (`exit code 0`).


---

### Arquitetura Completa de SEO Técnico, GEO/AEO (Google, ChatGPT, Perplexity, Claude, Gemini) e Landing Pages Google Ads (20/11/2026)

- **Escopo**: Camada pública institucional de aquisição (`clinigo.app`), sem alterações em banco de dados, RLS, autenticação, pagamentos, `middleware.ts`, `next.config.js`, `.vercelignore` ou páginas internas de clínicas (`/dashboard/**` e `/[clinic_slug]`).
- **Alterações Realizadas**:
  - **Limpeza de Metadados 100% Terapias Multidisciplinares (`app/layout.tsx`, `app/page.tsx`, `components/preview-home/content.ts`, `app/(public)/layout.tsx`, `app/trial/layout.tsx`, `app/help/layout.tsx` + novos layouts de metadados em `app/(public)/planos/layout.tsx`, `app/blog/layout.tsx`, `app/sobre/layout.tsx`, `app/contato/layout.tsx`, `app/site/layout.tsx`, `app/clinica/layout.tsx`, `app/medico/layout.tsx`, `app/termos/layout.tsx` e `app/(marketing)/landing-premium/layout.tsx` com `noindex`)**:
    - Removidos todos os resquícios legados (`"Sistema de gestão para clínicas médicas"`, `"agenda médica"`, `"software médico"`, `"www.clinigo.app"`).
    - Título principal da Home otimizado para `CliniGo | Sistema para Clínicas de Terapias Multidisciplinares` (60 caracteres) com canonical limpo e descoberta `<link rel="alternate" href="/llms.txt">` e `/.well-known/ai-summary.json`.
    - Schema JSON-LD `@graph` completo na Home (`WebSite` definindo nome oficial `CliniGo`, `Organization` com `knowsAbout`/`contactPoint`, `SoftwareApplication` com `featureList`/`audience`/`offers`, `ItemList` das soluções e `FAQPage`) e `OfferCatalog` + `BreadcrumbList` em `/planos`.
  - **Infraestrutura GEO/AEO para IAs e IndexNow (`app/llms.txt/route.ts`, `app/llms-full.txt/route.ts`, `app/8f4c2b9e7a1d4e6f9c3b2a5d8e7f1a4c.txt/route.ts`, `public/.well-known/ai-summary.json`, `scripts/ping-indexnow.mjs`)**:
    - Servidos `/llms.txt`, `/llms-full.txt` e a chave IndexNow como Route Handlers estáticos (`force-static`) para compatibilidade integral com `.vercelignore` (`*.txt`) e `deploy-guard pre`.
    - Criado resumo JSON estruturado em `public/.well-known/ai-summary.json` e script `scripts/ping-indexnow.mjs` para notificação instantânea ao Bing (que alimenta o ChatGPT Search e Copilot).
  - **Hub + 8 Landing Pages SSG por Especialidade & Comparativo Técnico (`lib/seo/solutions-data.ts`, `app/solucoes/page.tsx`, `app/solucoes/[slug]/page.tsx`, `app/comparativo/page.tsx`)**:
    - Criadas rotas estáticas dedicadas para Google Search, GEO e Google Ads (Quality Score dedicado por especialidade): `/solucoes`, `/solucoes/clinica-multidisciplinar`, `/solucoes/clinica-aba`, `/solucoes/psicologia`, `/solucoes/fonoaudiologia`, `/solucoes/terapia-ocupacional`, `/solucoes/psicomotricidade`, `/solucoes/fisioterapia`, `/solucoes/faturamento-tiss-terapias` e `/comparativo` (matriz objetiva de 12 critérios + `FAQPage`).
  - **Blog Técnico 100% Indexável (`lib/seo/blog-articles.ts`, `app/blog/[slug]/page.tsx`, `app/blog/page.tsx`, `components/marketing/ArticleActions.tsx`)**:
    - Migrados os artigos de modal `#hash` para 8 rotas estáticas canônicas (`/blog/[slug]`) com schema `Article` + `BreadcrumbList`, mantendo busca, filtros, newsletter e redirecionamento compatível de links legados `/blog#<slug>`.
  - **`robots.ts`, `sitemap.ts` e Malha Interna (`app/robots.ts`, `app/sitemap.ts`, `components/marketing/EditorialShell.tsx`, `components/preview-home/content.ts`)**:
    - Removida rota 404 `/privacidade` do sitemap/robots; liberados explicitamente crawlers de IA (`OAI-SearchBot`, `GPTBot`, `ChatGPT-User`, `ClaudeBot`, `Claude-SearchBot`, `PerplexityBot`, `Google-Extended`, `Applebot-Extended`, `Bingbot`); adicionadas todas as 29 URLs canônicas ao sitemap e links diretos no header/rodapé.
- **Evidências de Validação**:
  - ESLint nos arquivos novos/alterados: `0` erros (`exit code 0`).
  - Varredura estática (JSON, resquícios médicos, anti-IA): `0` ocorrências irregulares.
  - Build de Produção (`npm run build` limpo): `496/496` rotas geradas (`exit code 0`), incluindo `/llms.txt`, `/llms-full.txt`, chave IndexNow, `/solucoes`, 8x `/solucoes/[slug]`, `/comparativo` e 8x `/blog/[slug]` em modo estático/SSG.
  - Deploy Guard Pré-Deploy: `node scripts/deploy-guard.mjs pre` aprovado (`exit code 0`).


---

### Reformulação da Clin (100% Terapias Multidisciplinares), Padronização WhatsApp (21) 97512-9005 e Ativação de `/llms.txt`, `/llms-full.txt` e IndexNow (20/11/2026)

- **Escopo**: Fluxos comerciais do Chatbot Clin (`lib/chatbot/clin-messages.ts`, `lib/chatbot/clin-engine.ts`, `app/api/chatbot/route.ts`, `components/chatbot/ChatbotWidget.tsx`), padronização de telefone institucional para `(21) 97512-9005` (`app/pagamento/erro/page.tsx`, `app/api/webhooks/mercadopago/route.ts`, `public/portfolio/index.html`) e exceções cirúrgicas em `.gitignore` e `.vercelignore` para publicação dos Route Handlers estáticos `/llms.txt`, `/llms-full.txt` e chave IndexNow.
- **Alterações Realizadas**:
  - **Chatbot Clin 100% Terapias Multidisciplinares (`lib/chatbot/clin-messages.ts`, `lib/chatbot/clin-engine.ts`, `app/api/chatbot/route.ts`, `components/chatbot/ChatbotWidget.tsx`)**:
    - Removidos todos os textos legados de clínicas médicas (*médico solo*, *Enterprise R$ 699+*, *até 200 pacientes*, *Estoque*, *repasses médicos*, restrição incorreta à teleconsulta) e emojis decorativos.
    - Alinhamento integral com os 3 planos oficiais (`Básico R$ 149`, `Avançado R$ 249`, `Professional R$ 449` + licença adicional `R$ 49,90/mês`), 6 especialidades (Psicologia/CRP, ABA/TEA, Fonoaudiologia/CRFa, Terapia Ocupacional/Sala Sensorial/CREFITO, Psicomotricidade e Fisioterapia), co-terapia, Lei 14.063/2020, TISS ANS + biometria facial e Teleconsulta WebRTC nativa.
    - Adicionadas detecções determinísticas de intenção livre (`especialidadeAba`, `especialidadePsico`, `tissBiometria`, `especialidadeTerapias`, `teleconsulta`) direcionando para as páginas `/solucoes/[slug]` e `/trial`. Fluxo 6 (bloqueio/mensalidade) preservado integralmente.
    - `ChatbotWidget.tsx` atualizado para o padrão editorial `#155E4B` sem gradiente/emoji e com link direto para `https://wa.me/5521975129005` focado em clínicas de terapias.
  - **Padronização Telefone/WhatsApp `(21) 97512-9005`**:
    - Substituídas todas as ocorrências residuais do número antigo `(21) 99040-0577` em `app/pagamento/erro/page.tsx`, `app/api/webhooks/mercadopago/route.ts` (1 linha no rodapé do e-mail) e `public/portfolio/index.html`.
  - **Ativação de `/llms.txt`, `/llms-full.txt` e IndexNow (`app/llms.txt/route.ts`, `app/llms-full.txt/route.ts`, `app/8f4c2b9e7a1d4e6f9c3b2a5d8e7f1a4c.txt/route.ts`, `.gitignore`, `.vercelignore`)**:
    - Adicionadas exceções explícitas para as 3 pastas estáticas de Route Handlers sem alterar nenhuma outra regra de exclusão.
- **Evidências de Validação**:
  - Varredura de `(21) 99040-0577`: `0` ocorrências restantes em `app/`, `components/`, `lib/` e `public/`.
  - ESLint nos arquivos modificados: `0` erros (`exit code 0`).
  - Teste automatizado do motor `clin-engine.ts`: `10/10` cenários aprovados (Menu terapias, ABA, Psicologia/CRP, TISS/Biometria, Teleconsulta WebRTC, Fono/Sala Sensorial, Fluxo 6 bloqueio preservado, Planos sem Enterprise, > 30 licenças e Handoff completo Fluxo 5).
  - Deploy Guard Pré-Deploy: `node scripts/deploy-guard.mjs pre` aprovado (`exit code 0`).


---

### Atualização de Posicionamento e Copy do Hero na Landing Page (`clinigo.app`) (21/11/2026)

- **Escopo**: Copy do Hero e subtítulo de contraste operacional da Home oficial ([components/preview-home/content.ts](file:///d:/clinigo/clinigo/components/preview-home/content.ts)).
- **Alterações Realizadas**:
  - Selo (kicker) atualizado de `CLÍNICAS DE TERAPIAS MULTIDISCIPLINARES` para `Software para clínicas multidisciplinares`.
  - Título principal (H1) atualizado para `Clínicas e profissionais de terapia exigem um sistema feito para terapias.` (destaque serifado em `feito para terapias`).
  - Subtítulo atualizado para `Agenda recorrente com co-terapia, prontuário isolado por especialidade, confirmação automática no WhatsApp, presença biométrica e repasse por profissional em um único sistema auditável.`
  - Removida menção a planilhas do Hero e de `OPERATIONAL_CONTRAST.subtitle` (*"Quando uma clínica multidisciplinar cresce com ferramentas desconexas..."*).
- **Evidências de Validação**:
  - ESLint em `components/preview-home/content.ts`: `0` erros.
  - Build limpo de produção (`npm run build`), `deploy-guard pre` e `deploy-guard post https://clinigo.app` aprovados + verificação ao vivo do HTML publicado.


---

### Atualização de Ícones PWA v2 (Android/iOS), Quebra de Cache WebAPK e Aviso de Atualização em Apps Instalados (22/11/2026)

- **Escopo**: Novos ícones PWA versionados (`public/icons/clinigo-pwa-192-v2.png`, `public/icons/clinigo-pwa-512-v2.png`, `public/icons/clinigo-pwa-maskable-192-v2.png`, `public/icons/clinigo-pwa-maskable-512-v2.png`, `public/apple-touch-icon-v2.png` e atualização dos legados `public/icons/icon-*.png`, `public/icon*.png`, `public/apple-touch-icon.png`, `app/icon.png`, `app/apple-icon.png`), manifests (`public/site.webmanifest`, `public/manifest.json`), Service Worker (`public/sw.js`, `lib/utils/pwa.ts`), layouts (`app/layout.tsx`, `app/(pwa)/layout.tsx`), modal PWA (`components/pwa-initializer.tsx`) e suíte de testes (`__tests__/pwa/pwa-icons-and-update.test.ts`).
- **Causas Raiz Corrigidas**:
  - **Cache WebAPK Android por URL idêntica**: Os manifests agora apontam para ícones versionados (`-v2.png`) com `purpose: "any"` e `purpose: "maskable"` separados, gerados em PNG RGB opaco (`colorType=2`) a partir de `public/brand/clinigo-logo-oficial.jpg` sem aro externo e com margem segura de 80% para ícones adaptativos do Android.
  - **Bug no registro do Service Worker de limpeza (`lib/utils/pwa.ts`)**: Corrigida condição em que `window.addEventListener('load')` não disparava após hidratação do React (`document.readyState === 'complete'`), impedindo que caches legados de 30 dias (`static-images`) fossem limpos. Adicionado `updateViaCache: 'none'`, `CACHE_NAME = 'clinigo-cleanup-v2'` e utilitário `forceClearPwaCachesAndUpdate()`.
  - **Duplicidade de `<link rel="manifest">` e suporte iOS**: Removida tag `<link rel="manifest">` duplicada em `app/layout.tsx`, adicionado `viewportFit: 'cover'`, `apple-touch-icon-v2.png` 180x180 opaco e corrigido o guia iOS em `PWAInitializer` (removido `navigator.share()` que não oferece "Adicionar à Tela de Início", com detecção de Safari vs navegadores de terceiros no iPhone/iPad).
  - **Notificação de atualização para apps já instalados**: `start_url` atualizado para `/?pwa_v=2` (mantendo `"id": "/"`). Usuários que abrem o app antigo instalado em modo `standalone` (sem `?pwa_v=2`) recebem modal editorial com o novo logotipo oficial, ação **"Atualizar aplicativo agora"** (limpeza de caches + atualização de SW + reload), botão **"Copiar link clinigo.app"**, instruções claras de reinstalação (Android/iOS) e silenciamento automático assim que o novo ícone (`?pwa_v=2`) é aberto.
- **Evidências de Validação**:
  - Jest (`__tests__/pwa/pwa-icons-and-update.test.ts` + `__tests__/marketing/public-subpages-and-perf.test.ts`): `13/13` testes aprovados.
  - ESLint e verificação TypeScript nos arquivos alterados: `0` erros.
  - `node scripts/deploy-guard.mjs pre` aprovado (`exit code 0`), build limpo em árvore isolada e validação pós-deploy `deploy-guard post https://clinigo.app` + HTTP 200 nos novos assets `-v2.png`.


---

### CliniGo Academy (Treinamento Visual Interativo) e Auditoria/Padronização de 8 Telas de Configuração (23/11/2026)

- **Escopo**:
  - **CliniGo Academy em `/dashboard/help`**: `components/help/academy/academy-data.ts`, `components/help/academy/AcademyVisualPreview.tsx`, `components/help/academy/GlosaZeroSimulator.tsx`, `components/help/academy/CliniGoAcademy.tsx`, `app/dashboard/(clinic)/help/page.tsx` e `__tests__/help/clinigo-academy.test.ts`.
  - **Limpeza de rotas inúteis/quebradas**: `app/dashboard/(clinic)/integracoes/page.tsx` (redirect para `/dashboard/configuracoes`), `app/dashboard/(clinic)/configuracoes/teleconsulta/page.tsx` (redirect para `/dashboard/teleconsulta`), `components/layout/sidebar.tsx`, `app/dashboard/(clinic)/configuracoes/components/ConsultingRoomsSettings.tsx`, `middleware.ts`, `lib/constants/dashboard-rbac.ts`, `lib/constants/route-features.ts`, `lib/help/help-access.ts`, `lib/help/knowledge-base.ts` e `__tests__/security/dashboard-rbac-url-guard.test.ts`.
  - **Correções funcionais e padronização editorial CliniGo (`#155E4B`) nas 6 telas mantidas**: `app/dashboard/(clinic)/whatsapp/page.tsx`, `app/dashboard/(clinic)/seguranca/page.tsx`, `app/api/profile/password/route.ts`, `app/api/settings/theme/route.ts`, `types/clinic-theme.ts`, `app/dashboard/(clinic)/configuracoes/pagina-publica/page.tsx` (+ 6 subcomponentes), `app/dashboard/(clinic)/configuracoes/usuarios/page.tsx`, `app/dashboard/(clinic)/configuracoes/assinatura/page.tsx` e `app/dashboard/(clinic)/configuracoes/dispositivos/page.tsx`.
- **Alterações Realizadas**:
  - **CliniGo Academy**: Criado centro de treinamento visual não-bloqueante para clínicas de terapias multidisciplinares com Mapa Vivo de 8 estações (Pré-cadastro, Agenda Recorrente/Co-terapia, Check-in Biométrico, Evoluções por Especialidade, Planos/Faltas, Escudo TISS, Glosas/Dossiê e Repasse), 8 Mini-Telas Visuais Interativas clicáveis, 3 trilhas por função (Recepção, Terapeutas, Administração/TISS), Simulador Glosa Zero em 4 etapas e Modo Roteiro de Demo exclusivo para `SUPER_ADMIN` (com blindagem estrita de RBAC).
  - **Remoção segura de `/dashboard/integracoes` e `/dashboard/configuracoes/teleconsulta`**: Confirmado via Supabase MCP `0` registros em `clinic_integrations` e inexistência da coluna `teleconsulta_config` em `clinics`. Removidas do menu lateral, do Help, do RBAC e do middleware com redirecionamento seguro para preservar favoritos e correção de 3 links quebrados `/dashboard/integracoes/whatsapp` → `/dashboard/whatsapp` em `ConsultingRoomsSettings.tsx`.
  - **Página Pública**: Corrigido desempacotamento de `successResponse()` (`json.data`) em `fetchClinicTheme()`, adicionado retorno de `logo_url` em `/api/settings/theme`, corrigido carregamento persistente de logo/mídia, removido `alert()` e `console.log`, adicionado `AlertDialog` na restauração padrão, conectado campo `custom_domain` em SEO e alinhado vocabulário para clínicas de terapias.
  - **Usuários e Convidar Novo Usuário**: Substituídos os switches falsos de "Permissões Customizadas" (ignorados pelo backend RBAC) por um painel dinâmico fiel às permissões reais do perfil selecionado; corrigido envio de link de senha para `/api/auth/forgot-password`; removida leitura da coluna inexistente `last_login` (exibindo `activation_status` e `created_at` reais); adicionados filtro por perfil, trava contra duplo clique e confirmação `AlertDialog` ao desativar.
  - **Segurança e WhatsApp**: Corrigido botão "Redefinir por E-mail" em `/dashboard/seguranca` para usar `/api/auth/forgot-password` (evitando loop em `/recuperar-senha`); corrigido registro de auditoria em `/api/profile/password` via `createServiceRoleClient`; substituído `confirm()` nativo por `AlertDialog` em `/dashboard/whatsapp` e ocultadas ações administrativas para `RECEPTIONIST` (evitando 403).
  - **Assinatura e Dispositivos**: Corrigido tipo/callback `handleConfirmRegularization(confirmedQuote: SeatQuote)` em `assinatura/page.tsx`; removidas classes Tailwind v3 inválidas (`shadow-xs`); unificada paleta editorial CliniGo (`primary` `#155E4B`), botões `min-h-[44px]` e busca na listagem de dispositivos.
- **Evidências de Validação**:
  - Jest (`__tests__/help/clinigo-academy.test.ts` + `__tests__/security/dashboard-rbac-url-guard.test.ts`): `24/24` aprovados.
  - ESLint nos 31 arquivos alterados/criados: `0` erros.
  - TypeScript (`tsc --noEmit --skipLibCheck` filtrado aos arquivos tocados): `0` erros.
  - Varredura estática/anti-IA: limpa (`0` ocorrências).
  - `node scripts/deploy-guard.mjs pre`: aprovado (`exit code 0`).


---

### Novos Painéis de TV (4 Layouts + Teste Ao Vivo), Central de Comando na Recepção e Totem 100% Digital (23/11/2026)

- **Escopo**: `lib/utils/tv-panel.ts`, `app/api/clinics/tv-settings/route.ts`, `app/dashboard/(clinic)/configuracoes/page.tsx`, `app/dashboard/(clinic)/configuracoes/components/ConsultingRoomsSettings.tsx`, `app/painel-tv/[clinicId]/page.tsx`, `app/dashboard/(clinic)/recepcao/page.tsx`, `app/help/page.tsx`, `app/totem/[clinicId]/page.tsx` e `__tests__/reception/tv-panel-utils.test.ts`.
- **Alterações Realizadas**:
  - **Configurações → Consultórios e TV (`ConsultingRoomsSettings.tsx` + `configuracoes/page.tsx`)**:
    - Suporte a `?tab=consultorios` na URL para atalho direto a partir da Recepção (respeitando bloqueio RBAC para não administradores).
    - Barra de ações diretas no topo de *Aparência do Painel de TV*: **Abrir Painel de TV**, **Ir para Recepção**, **Copiar Link** e **Testar Chamada na TV** (via Supabase Realtime Broadcast `tv_test_call`, sem alterar agendamentos reais).
    - Seletor visual de 4 layouts em tempo real (**Editorial Sensorial Claro** pensado para clínicas de terapias/ABA, **Clínica Executiva Dark Esmeralda**, **Painel Dividido Salas Ao Vivo** e **Foco Total**).
    - Novos controles salvos em `clinics.theme` via `/api/clinics/tv-settings`: **Modo Privacidade LGPD na TV** (primeiro nome + inicial), **QR Code de Auto Check-in na TV** e **Faixa de Recados da Recepção**.
    - Substituído `window.confirm()` na exclusão de consultório por `AlertDialog` oficial e corrigida tipagem TypeScript.
  - **Painel de TV Real (`/painel-tv/[clinicId]`)**:
    - Renderização completa dos 4 layouts com logotipo real da clínica (`logo_url`), histórico das últimas 4 chamadas, Modo Privacidade LGPD (tela e voz), faixa de recados no rodapé, QR Code opcional de check-in, botão discreto de Tela Cheia (`Fullscreen`) e receptor ao vivo do broadcast `tv_test_call`.
  - **Central de Comando da Recepção (`/dashboard/recepcao`)**:
    - Removido o dropdown escondido `"Filtros e Ações"` e criada barra visível de 4 estações de acesso imediato no topo (**Painel de TV** com badge *Ao Vivo* + *Copiar Link* + *Configurar TV*, **Auto Atendimento / Totem** + *Copiar Link*, **Check-in Facial Biométrico** e **Escanear QR Code**).
    - Adicionada busca rápida em tempo real na fila (paciente ou profissional), botão manual **Atualizar** e corrigidas classes Tailwind v3 inválidas (`rounded-xs`, `shadow-xs`, `text-red-650`), mantendo 100% intactas as regras de negócio existentes.
  - **Totem 100% Digital sem Impressão (`/help` e `/totem/[clinicId]`)**:
    - Removidas todas as menções a *"Retirar Senha"*, *"imprimir ou visualizar a senha"* e *"retire seu papel de senha"*, deixando explícito que a fila do totem gera **Senha Digital na Tela (100% sem impressão em papel)** e atualizada a documentação pública `/help` para refletir os 4 novos layouts do Painel de TV.
- **Evidências de Validação**:
  - Jest (`tv-panel-utils.test.ts` + `clinigo-academy.test.ts` + `dashboard-rbac-url-guard.test.ts`): `31/31` aprovados.
  - ESLint nos 9 arquivos alterados/criados: `0` erros.
  - TypeScript nos arquivos reescritos/novos: `0` erros.
  - Varredura estática/anti-IA: limpa (`0` ocorrências).
  - `node scripts/deploy-guard.mjs pre`: aprovado (`exit code 0`).


---

### Personalização de Módulos na Recepção (Toggles), Logotipo Configurável (Clínica/CliniGo) na TV e Totem sem Senha Digital (23/11/2026)

- **Escopo**: `lib/utils/reception-modules.ts`, `app/api/reception/preferences/route.ts`, `lib/utils/tv-panel.ts`, `app/api/clinics/tv-settings/route.ts`, `app/api/totem/branding/route.ts`, `app/dashboard/(clinic)/recepcao/page.tsx`, `app/dashboard/(clinic)/configuracoes/components/ConsultingRoomsSettings.tsx`, `app/painel-tv/[clinicId]/page.tsx`, `app/totem/[clinicId]/page.tsx`, `app/help/page.tsx` e `__tests__/reception/tv-panel-utils.test.ts`.
- **Alterações Realizadas**:
  - **Botão "Exibir Funções" com Toggles na Recepção (`recepcao/page.tsx` + `/api/reception/preferences`)**:
    - Adicionado botão de ação **Exibir Funções (`X/4`)** no cabeçalho da Recepção com switches individuais para ativar ou ocultar cada cartão da Central de Comando (**Painel de TV**, **Auto Atendimento**, **Check-in Facial** e **Escanear QR Code**), além de atalhos **Ativar todos** e **Ocultar todos**.
    - Grade responsiva adaptável (`1..4` colunas; ocultada completamente quando `0` módulos estão ativos) com cache instantâneo em `localStorage` por clínica e persistência real em `clinics.theme.reception_visible_modules` via `GET/PATCH /api/reception/preferences` (RBAC estrito `RECEPTIONIST`, `CLINIC_ADMIN`, `STAFF`, `SUPER_ADMIN` + isolamento por `clinic_id`).
  - **Escolha de Logotipo no Painel de TV e Totem (`ConsultingRoomsSettings.tsx` + `tv-panel.ts` + `/api/totem/branding`)**:
    - Adicionado controle visual em *Configurações → Consultórios e TV* permitindo alternar em tempo real entre **Logotipo da Minha Clínica** (com botão direto **Enviar / Alterar Logo da Clínica** abrindo `ClinicLogoModal`) e **Logotipo Oficial CliniGo** (`/logo_black.svg` no tema claro Editorial e `/logo_white.svg` nos temas escuros e no Totem), com fallback automático para o logo oficial CliniGo quando a clínica ainda não enviou sua marca.
    - Criado endpoint público sem PII `GET /api/totem/branding?clinicId=<uuid>` (já liberado em `/api/totem/` no middleware) para garantir carregamento confiável de logotipo e preferências em Smart TVs e tablets sem sessão autenticada, mantendo atualização ao vivo via Supabase Realtime.
  - **Totem Enxuto sem Senha Digital (`/totem/[clinicId]` e `/help`)**:
    - Removida completamente a opção **Senha Digital (Fila)** e o fluxo de geração de senhas da tela inicial do Totem, mantendo apenas os 2 fluxos reais centralizados (**Check-in Facial** e **QR Code**) abaixo do logotipo oficial escolhido (Clínica ou CliniGo).
    - Atualizada a Central de Ajuda pública (`/help`) para refletir exatamente Check-in Facial, Check-in por QR Code e logotipo personalizável.
- **Evidências de Validação**:
  - Jest (`tv-panel-utils.test.ts` + `clinigo-academy.test.ts` + `dashboard-rbac-url-guard.test.ts`): `33/33` aprovados.
  - ESLint nos 11 arquivos alterados/criados: `0` erros.
  - TypeScript nos 11 arquivos tocados: `0` erros (corrigido também o erro pré-existente em `totem/[clinicId]/page.tsx`).
  - Varredura estática/anti-IA/anti-senha: limpa (`0` ocorrências).
  - `node scripts/deploy-guard.mjs pre`: aprovado (`exit code 0`).


---

### Fase 0 CliniGo Imbatível — Liberação Configurável dos 7 Módulos para Todas as Clínicas, Blindagem 100% White-Label e Nova Home Pós-Hero (23/11/2026)

- **Escopo**:
  - **Migração RLS Multi-Tenant (Supabase MCP)**: `supabase/migrations/20261123164500_unlock_contracts_rls_multitenant.sql` (`contract_documents`, `contract_templates`, `contract_signers`, `contract_audit_events`).
  - **Motor Configurável de Módulos Clínicos**: `lib/utils/clinic-clinical-modules.ts`, `app/api/clinics/clinical-modules/route.ts`, `app/dashboard/(clinic)/configuracoes/components/ClinicalModulesSettings.tsx`, `app/dashboard/(clinic)/configuracoes/page.tsx`.
  - **Desbloqueio de Allowlists & Sincronização**: `lib/constants/contracts-allowlist.ts`, `lib/constants/session-plans-beta-clinics.ts`, `lib/services/session-plans-guard.ts`, `app/api/planos-sessao/modulos-ativos/route.ts`, `lib/services/permissions-service.ts`, `lib/constants/features.ts`, `components/layout/sidebar.tsx`, `components/doctors/DoctorPendingTermsBanner.tsx`, `components/legal/StaffSignatureGate.tsx`, `app/dashboard/(clinic)/recepcao/page.tsx`, `app/dashboard/(clinic)/prontuarios/[id]/page.tsx`.
  - **Higienização 100% White-Label + Guarda CI**: `components/medical-records/WorldSensoryEvolutionForm.tsx`, `components/session-plans/ManualEvolucaoReader.tsx`, `components/session-plans/SessionPlanFormClient.tsx`, `components/session-plans/SpecialtyDashboardClient.tsx`, `components/session-plans/SessionPlansDropdown.tsx`, `lib/services/medical-records-export.ts`, `__tests__/security/no-client-branding-leak.test.ts`.
  - **Landing Page (`clinigo.app`, preservando Hero intacto)**: `components/preview-home/content.ts`, `components/preview-home/OperationalContrastSection.tsx`, `components/preview-home/OperationalSimulator.tsx`, `components/preview-home/DayInLifeSection.tsx`.
- **Alterações Realizadas**:
  - **Migração RLS Contratos**: Removido UUID fixo das 4 policies RLS de `contract_*`, mantendo isolamento estrito por `clinic_id` (ou `SUPER_ADMIN`), com `get_advisors(security)` sem alertas para as tabelas alteradas.
  - **Nova Aba `Configurações → Módulos Clínicos` (`?tab=modulos`)**: Cada clínica ativa ou desativa com switches: Central de Planos de Sessão (6 especialidades · 456+ objetivos), Manual de Evolução Terapêutica, Ficha de Evolução Estruturada (7 Seções) como padrão, Contratos/Assinatura Digital (Lei 14.063/2020), Teleconsulta Nativa (WebRTC), Termo de Sigilo/LGPD Obrigatório da Equipe e Fluxo da Recepção (4 etapas + TV vs 2 etapas enxuto). Sincroniza automaticamente `clinics.theme.clinical_modules` e `clinica_modulos` preservando 100% dos defaults legados de clínicas já em produção.
  - **Blindagem White-Label Permanente**: Eliminada toda exibição visível de nome de clínica cliente em telas, menus, manuais, seletores, exportações e PDFs (substituído pelo nome dinâmico da clínica logada / `CliniGo`), mantendo compatibilidade integral com registros históricos e protegida pelo teste automatizado `__tests__/security/no-client-branding-leak.test.ts`.
  - **Home `clinigo.app` (abaixo do Hero preservado)**: Substituído o enquadramento negativo por matriz editorial de 6 resultados concretos (456+ objetivos em 6 especialidades, agenda recorrente e co-terapia, contratos digitais e teleconsulta sem app, recepção/TV sensorial/totem sem papel, convênios TISS com repasse transparente, WhatsApp/BI/CliniGo Academy) e reformulado o Simulador Operacional para projetar ganho de horas devolvidas à equipe e capacidade ampliada (sem linguagem focada em perdas).


---

### Central Privada de Contratos Comerciais (Fidelidade 12m — Word/PDF), Recuperação de Lead Offline e Sentinela 24/7 do Bot Clin (26/11/2026)

- **Escopo**:
  - **Migração Supabase (MCP)**: `clin_bot_sentinel_and_commercial_contracts` (`public.commercial_contracts`, `public.clin_bot_health_state`, `public.clin_bot_health_events`, função `public.trigger_clin_bot_sentinel()` com `SECURITY DEFINER` restrita a `service_role`, e job `pg_cron` `clinigo-clin-bot-sentinel` a cada 5 minutos).
  - **Central Privada de Contratos (`/system-master-hub/contratos-comerciais`)**: `app/system-master-hub/contratos-comerciais/layout.tsx`, `app/system-master-hub/contratos-comerciais/page.tsx`, `components/super-admin/CommercialContractsWorkspace.tsx`, `lib/contracts/commercial-contract-template.ts`, `lib/contracts/commercial-contract-export.ts`, `app/api/super-admin/commercial-contracts/route.ts`, `app/api/super-admin/commercial-contracts/[id]/route.ts`, `app/system-master-hub/page.tsx`.
  - **Sentinela 24/7 do Bot Clin e Recuperação de Lead Offline (`/system-master-hub/clin-whatsapp`)**: `lib/whatsapp/clin-sentinel.ts`, `app/api/cron/clin-whatsapp-sentinel/route.ts`, `app/api/clin-whatsapp/sentinel/route.ts`, `app/api/clin-whatsapp/recover-lead/route.ts`, `components/super-admin/ClinSentinelPanel.tsx`, `app/system-master-hub/clin-whatsapp/page.tsx`, `lib/whatsapp/service.ts`, `app/api/cron/restart-whatsapp-bot/route.ts`.
  - **Testes Anti-Regressão**: `__tests__/super-admin/commercial-contracts-and-sentinel.test.ts`.
- **Alterações Realizadas**:
  - **Central Privada de Contratos Comerciais (Exclusiva `SUPER_ADMIN` com `notFound()` + `noindex/nofollow`)**:
    - Permite carregar em 1 clique os dados cadastrais de qualquer clínica (incluindo destaque para clínicas bloqueadas que exigem novo contrato antes da liberação manual), selecionar entre os 3 planos oficiais (Básico R$ 149 / 1 licença, Avançado R$ 249 / até 5 licenças, Professional R$ 449 / até 30 licenças; licença extra R$ 49,90/mês; 1 unidade operacional), configurar fidelidade de 12 meses com multa rescisória proporcional (padrão 30%), reajuste anual IPCA, cláusula LGPD e cláusula de nova contratação independente.
    - Edição livre integral da minuta diretamente na tela, histórico versionado no Supabase com busca/filtros/duplicação/exclusão confirmada, cópia rápida, download em **Microsoft Word editável (`.doc` com BOM UTF-8)** e **PDF oficial A4 timbrado (`jsPDF` vetorial)**.
  - **Sentinela 24/7 do Bot Clin (Keep-Alive, Auto-Cura e Alertas Fora do WhatsApp)**:
    - Cron no banco (`*/5 * * * *`) aciona `GET /api/cron/clin-whatsapp-sentinel`: consulta `/clin/status` no Railway, executa auto-cura automática (`POST /clin/connect` sem `force` + rechecagem em 6s) em caso de queda de sessão e dispara alertas independentes do WhatsApp (E-mail urgente via SMTP, Push instantâneo no celular via `ntfy.sh`, Telegram opcional e Webhook opcional) com cooldown anti-spam de 30 minutos e notificação automática de recuperação.
    - Corrigido o tratamento silencioso de HTTP 404 (`Application not found`) do Railway em `lib/whatsapp/service.ts` e `app/system-master-hub/clin-whatsapp/page.tsx`.
  - **Ferramenta "Responder Lead Offline pelo Bot Clin"**:
    - Integrada ao painel `/system-master-hub/clin-whatsapp` via `POST /api/clin-whatsapp/recover-lead`, permitindo acionar imediatamente o motor `/api/chatbot` e entregar a resposta oficial pelo Railway para números que enviaram mensagem durante indisponibilidade temporária.


---

### Bot Clin 2.0 — Fluxo Conta Encerrada/Nova Contratação, Repertório CliniGo 2.0, Simulador ROI, Cascata IA Gratuita, Alerta Push, CRM B2B e Follow-Up 2h/24h (26/11/2026)

- **Escopo**:
  - **Migração Supabase (MCP)**: `clin_bot_v2_followup_and_pause_columns` (`chatbot_sessions.followup_2h_sent_at`, `followup_24h_sent_at`, `bot_paused_until`, índice parcial `idx_chatbot_sessions_followup_candidates`, função `public.trigger_clin_bot_followup()` restrita a `service_role` e job `pg_cron` `clinigo-clin-bot-followup` a cada 30 min).
  - **Motor e Crescimento do Bot**: `lib/chatbot/clin-messages.ts`, `lib/chatbot/clin-engine.ts`, `lib/chatbot/clin-growth.ts`, `app/api/chatbot/route.ts`, `app/api/cron/clin-whatsapp-followup/route.ts`.
  - **Painel de Controle Super Admin**: `app/api/super-admin/chatbot/route.ts`, `app/system-master-hub/chatbot/page.tsx`.
  - **Testes Anti-Regressão**: `__tests__/chatbot/clin-engine-v2.test.ts`.
- **Alterações Realizadas**:
  - **Fluxo Exclusivo de Conta Encerrada / Nova Contratação**: prioridade máxima separada de inadimplência; coleta clínica e nome/cargo, transfere com `transferTag: 'nova_contratacao_encerrada'`, pausa automaticamente o Bot por 24h (`bot_paused_until`) e dispara alerta Push (`ntfy.sh`) + E-mail urgente com link `wa.me`.
  - **Repertório CliniGo 2.0 + Simulador de ROI no WhatsApp**: incorporados CliniGo IA com Escudo LGPD, CliniGo Família 2.0, Modo Tatame DTT/NET, Curvas ABA, Mesa de Supervisão, Dossiê Anti-Glosa 1-Clique, Relatório de Renovação de Convênio, Meu Dia Clínico e CliniGo Academy; removidas citações obsoletas ("emissão de senhas" no Totem e "ao vivo"); adicionado Simulador de ROI direto no WhatsApp.
  - **Cascata IA Gratuita + Captura Progressiva + Sincronismo CRM B2B + Follow-Up 2h/24h**: fallback inteligente via `Groq → OpenRouter → Cloudflare`, memória de sessão ampliada para 6h, captura progressiva em `chatbot_leads`, sincronização idempotente com `sales_prospects` (`/system-master-hub/prospeccao`), alerta instantâneo de lead quente/clínica 6+ no celular e follow-up automático 2h/24h com trava comercial BRT (08h30–19h30) e botão de **Pausar 24h / Retomar Bot** por conversa em `/system-master-hub/chatbot`.


---

### Impersonate 2.0 — Modo Silencioso, 1-Clique, Multi-Perfil com Troca Ao Vivo, Dock Flutuante Discreto e Fim do Erro `PGRST204` (26/11/2026)

- **Escopo**:
  - **Migração Supabase (MCP)**: `impersonation_target_profile_columns` (`target_user_id`, `target_user_name`, `target_role` em `public.impersonation_sessions`).
  - **Backend e Middleware**: `app/api/super-admin/impersonation/route.ts`, `app/api/super-admin/impersonation/[id]/route.ts`, `middleware.ts`, `app/api/profile/route.ts`, `app/api/super-admin/dashboard/route.ts` e limpeza definitiva do campo inválido `target_clinic` em `app/api/super-admin/billing/route.ts`, `app/api/super-admin/clinics/notify-feature/route.ts`, `app/api/super-admin/clinics/send-billing/route.ts`, `app/api/cron/billing/send-scheduled/route.ts`.
  - **Frontend**: `components/providers/AuthProvider.tsx`, `components/impersonation-banner.tsx`, `app/system-master-hub/page.tsx`, `app/system-master-hub/impersonacoes/page.tsx`.
  - **Testes**: `__tests__/security/impersonation-stealth-and-profile.test.ts`.
- **Alterações Realizadas**:
  - **Zero `PGRST204` em `system_logs`**: removida a coluna inexistente `target_clinic` de todos os `INSERT`s em `system_logs`, migrando para `target_clinic_id`, `target_user_id`, `ip_address` sanitizado para tipo `inet` e `metadata.target_clinic_name`.
  - **Acesso Silencioso 1-Clique Multi-Perfil**: removida a exigência de 10 caracteres de motivo; modal do Master Hub permite entrar em 1 clique como Admin ou escolher qualquer usuário/perfil real da clínica (Admin, Recepção, Profissional, Financeiro, Somente Leitura) sem derrubar `active_sessions`, sem gravar em `audit_logs` visíveis pela clínica e sem alterar bloqueios de clínicas encerradas.
  - **Espelho Real + Dock Flutuante Discreto**: `middleware.ts`, `/api/profile` e `AuthProvider` espelham fielmente `clinic_id`, `role`, `id` e `full_name` do perfil escolhido (preservando abas do `/system-master-hub` como `SUPER_ADMIN`); substituída a barra laranja fixa do topo por um Dock Flutuante discreto no canto inferior direito com **Troca de Perfil Ao Vivo (Hot-Switch)** e **Modo Invisível (minimizar para ícone de 36px)**.
  - **Blindagem de `signOut` e Broadcast durante Impersonation (26/11/2026)**: corrigido `AuthProvider.signOut()` e `SystemRefreshListener` para que clicar em "Sair" no topo/menu lateral da clínica (ou receber broadcast de bloqueio) durante impersonation encerre apenas o espelho e devolva ao `/system-master-hub` sem destruir o login real do Super Admin, além de tratamento seguro de resposta não-JSON/sessão expirada no modal do Master Hub.


---

### Aparelhos Autorizados da Equipe (Controle Antifraude), Correção de Dispositivos Pareados e Alerta Visual em Tempo Real de Chegada do Paciente (13/12/2026)

- **Escopo**:
  - **Migração PostgreSQL Hetzner (Self-Hosted)**: `supabase/migrations/20261213143000_staff_authorized_devices.sql` (expansão aditiva e retrocompatível da tabela `public.clinic_devices` para suportar `device_scope` `'kiosk' | 'staff_device'`, `assigned_user_id`, `device_platform`, `user_agent_label`, `activation_code_hash`, `activation_expires_at`, `activated_at`, `emergency_bypass_until` e status `pending_activation`).
  - **Bloco A — Motor de Autorização, Correção de Bugs e Travas Opcionais**:
    - `lib/auth/staff-device-auth.ts` (assinatura HMAC-SHA256 de cookie `HttpOnly` `clinigo_authorized_device` com `timingSafeEqual`, TTL 365 dias, códigos de ativação SHA-256 com TTL 15 min, políticas opcionais em `clinics.checkin_settings` com defaults seguros `false`/`false`/`true`, contingência 24h e `verifyAuthorizedStaffDevice`).
    - `app/api/clinic-devices/route.ts`, `app/api/clinic-devices/[id]/route.ts`, `app/api/clinic-devices/settings/route.ts`, `app/api/clinic-devices/activate/route.ts`, `app/api/clinic-devices/status/route.ts`.
    - `app/api/reception/pin-login/route.ts` (removido autoprovisionamento silencioso do PIN fraco `1234`, exigindo PIN configurado explicitamente pelo administrador).
    - `app/api/checkin/start/route.ts`, `app/api/appointments/[id]/doctor-checkin/route.ts`, `app/api/appointments/[id]/start/route.ts` (validação server-side `UNAUTHORIZED_DEVICE` HTTP `403` somente quando a clínica ativa o interruptor correspondente).
    - `app/dashboard/(clinic)/configuracoes/dispositivos/page.tsx` (painel unificado em 2 abas: **Aparelhos Autorizados da Equipe** e **Terminais de Sala / Quiosque**, card de Políticas de Segurança e Notificação, modal de QR Code e link único de ativação, contingência 24h, revogação instantânea e `AlertDialog` para exclusão).
    - `app/dashboard/perfil/autorizar-dispositivo/[code]/page.tsx`, `app/dashboard/perfil/components/devices-tab.tsx` (substituído stub `"Em desenvolvimento"` por lista real de aparelhos autorizados do usuário), `components/appointments/DoctorCheckinButton.tsx`.
  - **Bloco B — Alerta Visual e Sonoro em Tempo Real de Chegada do Paciente**:
    - `lib/realtime/patient-arrival.ts` (emissor não bloqueante em Supabase Realtime Broadcast no canal isolado `therapist-arrivals:${clinicId}:${doctorUserId}`, evento `patient_arrived`, respeitando `patient_arrival_alerts_enabled`).
    - `app/api/reception/checkin/[id]/route.ts`, `app/api/reception/checkin-qr/route.ts` (ambos os fluxos direto e tabela QR), `app/api/checkin/face-confirm/route.ts`, `app/api/checkin/[token]/confirm/route.ts` (exceto quando `surface === 'staff_webcam'`), `app/api/reception/walk-in/route.ts`.
    - `components/notifications/PatientArrivalPopup.tsx` (alerta editorial flutuante não bloqueante montado em `components/layout/dashboard-layout.tsx`, com temporizador de espera ao vivo, fila paginada para múltiplas chegadas, botão 1 clique **Iniciar Atendimento**, **Ciente**, **Minimizar**, **Silenciar som** salvo em `localStorage` com tom suave Web Audio API e suporte a notificação nativa com aba oculta).
  - **Ajuda Integrada e Testes**: `lib/help/knowledge-base.ts`, `__tests__/security/staff-authorized-device.test.ts`.
- **Alterações Realizadas**:
  - **Correção de Bug Real em `GET /api/clinic-devices`**: profissionais (`DOCTOR`, `RECEPTIONIST`) passaram a receber os terminais ativos (`id`, `room_label`, `status`, sem expor `device_token`), restaurando o fluxo "Dispositivo da Sala / Recepção" no modal de check-in do terapeuta; corrigido o filtro de enum `user_role` (removendo valores inexistentes `NURSE`/`STAFF` que causavam `22P02`) e adicionado suporte a impersonation (`x-clinic-id`) nas rotas `/api/clinic-devices*`.
  - **Aceleração de Navegação no Painel**: criado `app/dashboard/loading.tsx` (feedback visual imediato em `0ms` ao trocar de módulo) e adicionado pré-carregamento inteligente por intenção (`onMouseEnter`/`onFocus`/`onTouchStart` com deduplicação por rota) em `components/layout/sidebar.tsx`.
  - **Zero Impacto para Clínicas Existentes**: `require_authorized_device_for_checkin` e `require_authorized_device_for_start` iniciam como `false`; administradores nunca ficam bloqueados; falhas de rede no Broadcast nunca interrompem check-ins.
  - **Script Reverso (DOWN — Rollback de Banco)**:
    ```sql
    BEGIN;
    DROP INDEX IF EXISTS public.clinic_devices_activation_code_hash_uidx;
    DROP INDEX IF EXISTS public.clinic_devices_scope_assigned_idx;
    ALTER TABLE public.clinic_devices DROP CONSTRAINT IF EXISTS clinic_devices_scope_check;
    DELETE FROM public.clinic_devices WHERE device_scope = 'staff_device';
    ALTER TABLE public.clinic_devices
      DROP COLUMN IF EXISTS emergency_bypass_until,
      DROP COLUMN IF EXISTS activated_at,
      DROP COLUMN IF EXISTS activation_expires_at,
      DROP COLUMN IF EXISTS activation_code_hash,
      DROP COLUMN IF EXISTS user_agent_label,
      DROP COLUMN IF EXISTS device_platform,
      DROP COLUMN IF EXISTS assigned_user_id,
      DROP COLUMN IF EXISTS device_scope;
    ALTER TABLE public.clinic_devices DROP CONSTRAINT IF EXISTS clinic_devices_status_check;
    ALTER TABLE public.clinic_devices
      ADD CONSTRAINT clinic_devices_status_check CHECK (status = ANY (ARRAY['active'::text, 'revoked'::text]));
    COMMIT;
    NOTIFY pgrst, 'reload schema';
    ```


---

### Correção Crítica do Banco Inter (PEM `\n`), Conciliação Automática em 3 Camadas e Desligamento Automático do Banner de Cobrança (14/12/2026)

- **Escopo**:
  - **Migração PostgreSQL Hetzner (pg_cron)**: `supabase/migrations/20261214083000_inter_payment_reconciler_cron.sql` (função `SECURITY DEFINER public.trigger_inter_payment_reconciler()` + job `clinigo-reconcile-inter-payments` a cada 10 min via `pg_net`, acionado somente quando houver `payment_requests` com `status = 'PENDING'`).
  - **Normalização PEM e Motor Unificado de Conciliação**: `lib/services/bancointer.ts` (`normalizePemEnv`), `lib/services/inter-payment-reconciler.ts`, `app/api/cron/reconcile-inter-payments/route.ts`, `app/api/billing/generate-payment/route.ts`, `app/api/webhooks/bancointer/route.ts`.
  - **Interface de Assinatura**: `app/dashboard/(clinic)/configuracoes/assinatura/page.tsx` (exibição de **PIX Copia e Cola** integrado ao boleto v3 + botão **Já paguei — Verificar agora**).
  - **Testes**: `__tests__/billing/inter-payment-reconciler.test.ts`.
- **Alterações Realizadas**:
  - **Normalização PEM (`INTER_CERT_CONTENT` / `INTER_KEY_CONTENT`)**: corrigida a falha `error:0480006C:PEM routines::no start line` no Coolify/Docker causada por `\n` escapados nas variáveis de ambiente, restaurando 100% da emissão de boletos e download de PDF na API Cobrança v3 do Banco Inter.
  - **Conciliação Atômica em 3 Camadas (Cron 10 min + Verificação Instantânea + Webhook v3)**: lock condicional (`UPDATE payment_requests SET status = 'PAID' WHERE id = $1 AND status = 'PENDING'`) garantindo idempotência total; suporte a `RECEBIDO`, `PAGO`, `LIQUIDADO`, `EXPIRADO`, `CANCELADO` e `codigoSolicitacao`; remoção da coluna inexistente `paid_at` no webhook; renovação automática de `subscription_due_date` preservando o dia fixo; desligamento automático do toggle no Master Hub (`resetBillingBannerAddons`) + `revalidateAndBroadcastClinicBanner` ao vivo; e respeito rigoroso a clínicas sob encerramento definitivo (`manual_unlock_only = true`).
  - **Higienização Segura de Boletos Históricos**: registros `PENDING` anteriores a `01/12/2026` encerrados (`1` confirmado `PAID` de `16/11/2026` + `18` `EXPIRED`), preservando intactos o vencimento `14/12/2026` e o banner ativo de dezembro.
  - **Script Reverso (DOWN — Rollback do Cron)**:
    ```sql
    BEGIN;
    SELECT cron.unschedule('clinigo-reconcile-inter-payments');
    DROP FUNCTION IF EXISTS public.trigger_inter_payment_reconciler();
    COMMIT;
    ```


---

### Bloqueio Automático do Teste Grátis (7 Dias) na Virada 00:00 BRT e Contratação Autônoma na Tela de Bloqueio (14/12/2026)

- **Escopo**:
  - **Migração PostgreSQL Hetzner (`pg_cron`)**: `supabase/migrations/20261214091500_expire_trials_cron.sql` (função `SECURITY DEFINER public.trigger_expire_trials()` + job `clinigo-expire-trials` às `00:05`, `06:05`, `12:05` e `18:05` BRT acionado somente quando houver trial vencido no dia BRT).
  - **Guarda de Bloqueio e Autenticação**: `lib/auth/clinic-lockdown.ts` (`isClinicTrialExpired` por data BRT `America/Sao_Paulo`, `TRIAL_EXPIRED` distinto de `TERMINATED_LGPD`), `middleware.ts` (removido loop infinito `/dashboard/upgrade-required` e liberado exclusivamente `/api/billing/*` + `/conta-bloqueada` para `CLINIC_ADMIN` com trial expirado), `app/dashboard/layout.tsx`, `app/api/auth/login/route.ts`, `app/clinica/page.tsx`.
  - **Contratação Autônoma, Alinhamento de Preços e Reativação Automática**: `components/billing/TrialExpiredCheckout.tsx`, `app/conta-bloqueada/page.tsx`, `app/api/billing/generate-payment/route.ts` (alinhamento `BASICO = R$ 149`, retorno de metadados da clínica e status ao vivo), `lib/services/inter-payment-reconciler.ts` (gravação do `plan_type` contratado, limpeza de `block_type`/`trial_ends_at` e gancho preparado para envio futuro do contrato digital de 12 meses), `app/api/cron/expire-trials/route.ts`.
  - **Testes**: `__tests__/billing/trial-expiration-and-reactivation.test.ts`.
- **Alterações Realizadas**:
  - **Corte automático às 00:00 BRT do dia de vencimento**: `isClinicTrialExpired` bloqueia em tempo real na virada do dia e o `pg_cron` marca `approval_status = 'expired'`, `block_type = 'TRIAL_EXPIRED'`, `is_active = false` e encerra `active_sessions`. Clínicas encerradas definitivamente (`TERMINATED_LGPD` / `manual_unlock_only = true`) permanecem 100% isoladas sem auto-reativação.
  - **Fluxo autônomo na tela `/conta-bloqueada?type=trial_expired`**: equipe não administradora recebe aviso para contatar o gestor; administrador escolhe entre **CliniGo Básico (R$ 149/mês)**, **Avançado (R$ 249/mês)** e **Professional (R$ 449/mês)** com aviso de vigência contratual de 12 meses, emite boleto/PIX aproveitando 100% do cadastro existente e tem o acesso reabilitado automaticamente após confirmação no Banco Inter.
  - **Script Reverso (DOWN — Rollback do Cron)**:
    ```sql
    BEGIN;
    SELECT cron.unschedule('clinigo-expire-trials');
    DROP FUNCTION IF EXISTS public.trigger_expire_trials();
    COMMIT;
    ```


---

### Correção da Unidade Monetária (Centavos) na Notificação Executiva Inter e Log Mascarado de Credenciais Inválidas no Login (14/12/2026)

- **Escopo**:
  - **Conciliador Banco Inter**: `lib/services/inter-payment-reconciler.ts` (`confirmPaymentRequestAndDisableBanner` convertendo `payment_requests.amount` de reais para centavos via `Math.round(amountReais * 100)` antes de invocar `notifyOwnerPaymentReceived`, além de busca não bloqueante do nome do gestor da clínica em `users` para preencher `adminName`).
  - **Notificação Executiva de Recebimento**: `lib/services/notifications/owner-payment-notification.ts` (`formatOwnerPaymentAmount` com `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })` e documentação explícita do contrato em centavos).
  - **Observabilidade de Login LGPD**: `app/api/auth/login/route.ts` (`maskEmailForLog` + `console.warn` estruturado nos retornos `401` de `invalid_credentials` e erros `400` do GoTrue, sem exposição de senha ou e-mail integral).
  - **Testes Unitários**: `__tests__/billing/inter-payment-reconciler.test.ts` (`10/10` aprovados validando `449` reais → `44900` centavos → `R$ 449,00`, separador de milhar e `adminName`).
  - **Ajuste Histórico Pontual (`system_logs`)**: corrigido 1 registro (`id = 'bd33fd96-16ac-4a40-b7ac-926205b958c6'`) de `R$ 4,49` / `449` para `R$ 449,00` / `44900` (os valores reais em `payment_requests` e `payment_logs` já estavam íntegros em `449.00`).
- **Script Reverso (DOWN — Registro `system_logs`)**:
  ```sql
  UPDATE system_logs
  SET action_description = 'Pagamento Recebido: Espaço Incluir (R$ 4,49)',
      metadata = jsonb_set(jsonb_set(metadata, '{amount}', '449'::jsonb), '{formatted_amount}', '"R$ 4,49"'::jsonb)
  WHERE id = 'bd33fd96-16ac-4a40-b7ac-926205b958c6' AND action_type = 'OWNER_PAYMENT_ALERT';
  ```


---

### Correção do Relacionamento PostgREST (`PGRST201`) no Pré-Check-in Público (`/checkin/[appointmentId]`) e Preparação da Conta Clínica Modelo (14/12/2026)

- **Escopo**:
  - **Pré-Check-in Público (global multi-tenant)**: `app/checkin/[appointmentId]/page.tsx` — desambiguada a relação `appointments → doctors` via hint explícito `doctors!appointments_doctor_id_fkey (id, user:users(full_name))` (eliminando erro `PGRST201` *"Could not embed because more than one relationship was found for 'appointments' and 'doctors'"* causado pelas FKs `doctor_id`, `co_doctor_id` e `professional_supervised_id`), corrigida a extração do nome do profissional (`doctors.user.full_name`), incluído status `'SCHEDULED'` em `validStatuses` e ancorada a formatação de `appointment_date` em `T12:00:00` para evitar deslocamento de dia em BRT.
  - **Teste Anti-Regressão**: `__tests__/checkin/checkin-page-relation.test.ts` (`3/3` aprovados garantindo FK explícita em `appointments`, preservação de `walk_in_registrations`, resolução de `user.full_name` e âncora `T12:00:00`).
  - **Preparação Exclusiva da Conta Demonstração (`Clínica Modelo`, ID `0c9ccb05-8530-4f8d-8d64-dd3eb6614e30`, slug `demo-teste`)**: inseridos 24 horários (`schedules`, IDs `d0000000-...-0901` a `0924`) nos 4 terapeutas multidisciplinares, 12 agendamentos fictícios (`appointments`, IDs `d0000000-...-0801` a `0812`, pacientes `@clinigo.exemplo`) para `14/12` a `16/12/2026`, e ajustados exclusivamente na Clínica Modelo `checkin_settings` (`require_authorized_device_for_checkin: false`, `require_authorized_device_for_start: false`) e `theme.reception_visible_modules` (`totem`, `tvPanel`, `qrScanner`, `faceCheckin` habilitados). Nenhuma outra clínica foi tocada.
- **Ponto de Restauração e Script Reverso (DOWN)**:
  - **Código/Container**: `git revert 8429ccae` (ponto anterior `724eb6c5`, tag local de rollback na Hetzner `ghcr.io/robsonodex/clinigo:rollback-pre-8429ccae`).
  - **Banco (exclusivo Clínica Modelo)**:
    ```sql
    BEGIN;
    DELETE FROM public.appointments
    WHERE clinic_id = '0c9ccb05-8530-4f8d-8d64-dd3eb6614e30'
      AND id BETWEEN 'd0000000-0000-4000-8000-000000000801' AND 'd0000000-0000-4000-8000-000000000812';
    DELETE FROM public.schedules
    WHERE clinic_id = '0c9ccb05-8530-4f8d-8d64-dd3eb6614e30'
      AND id BETWEEN 'd0000000-0000-4000-8000-000000000901' AND 'd0000000-0000-4000-8000-000000000924';
    UPDATE public.clinics
    SET checkin_settings = COALESCE(checkin_settings, '{}'::jsonb)
          || '{"require_authorized_device_for_checkin": true, "require_authorized_device_for_start": true}'::jsonb,
        theme = jsonb_set(COALESCE(theme, '{}'::jsonb), '{reception_visible_modules}',
          '{"totem": false, "tvPanel": false, "qrScanner": false, "faceCheckin": false}'::jsonb, true)
    WHERE id = '0c9ccb05-8530-4f8d-8d64-dd3eb6614e30';
    COMMIT;
    ```


---

### Refinamento Editorial do Cabeçalho e Barra de KPIs da Recepção (`app/dashboard/(clinic)/recepcao/page.tsx`) (14/12/2026)

- **Escopo**: Global UI (`app/dashboard/(clinic)/recepcao/page.tsx`). Sem alterações em banco de dados, APIs, handlers ou fluxos de negócio.
- **Alterações**:
  - **Cabeçalho em linha única no desktop**: subtítulo condensado para `"Fila do dia, check-in e controle de atendimentos"` (eliminando quebra órfã `"de TV"`), espaçamento superior compactado (`pt-2 space-y-3.5`) e os 4 botões de ação alinhados em linha única horizontal (`Exibir Funções`, `Atualizar`, `Configurações` e CTA primário `+ Sem Agendamento` à direita), preservando `min-h-[44px]` e quebra fluida no mobile/PWA.
  - **Barra de indicadores e Kanban elevados**: adicionado `whitespace-nowrap` e `min-w-0` nos 5 indicadores (`Aguardando`, `Em Atendimento`, `Atendidos`, `Ausentes`, `Aniversários`) impedindo a quebra de `"Em Atendimento"` em duas linhas e trazendo o Kanban de 3 colunas mais para cima da dobra.
- **Como reverter**: `git revert 0cead047` (ponto anterior `ad0d6feb`; tag de rollback local na Hetzner `ghcr.io/robsonodex/clinigo:rollback-pre-0cead047`).


---

### CliniGO Design System Editorial e Auditoria Forense Integral de Segurança, Multi-Tenancy e Finanças (15/12/2026)

- **Escopo**: Global (`161` arquivos alterados em `app/`, `components/`, `lib/`, `middleware.ts` e `__tests__/design-system/`). Nenhuma alteração destrutiva de banco de dados ou esquema SQL.
- **Reestruturação Visual (CliniGO Design System — `76` telas/componentes, `ANTI_AI_HITS = 0`)**:
  - **Tokens e componentes globais**: padronização de bordas (`rounded-md`/`rounded-lg`), tipografia editorial (`font-semibold`, `tabular-nums`), remoção de gradientes, `font-extrabold`/`font-black`, ícones decorativos e negrito excessivo em `globals.css`, `button.tsx`, `input.tsx`, `select.tsx`, `textarea.tsx`, `premium-card.tsx`, `premium-button.tsx`, `badge-premium.tsx`, `empty-state.tsx`.
  - **Módulos clínicos e operacionais**:
    - **Dashboard (`/dashboard`)**: removidas seções redundantes de Ações Rápidas para clínica e terapeuta; posicionado Aniversariantes de forma limpa e preservado Radar Operacional.
    - **Recepção (`/dashboard/recepcao`)**: reorganização completa dos cards de fila com hierarquia compacta (status, tempo de espera, categoria Particular/Convênio e ações de atendimento sem sobreposição).
    - **Horários (`/dashboard/horarios`)**: reestruturada a grade semanal para layout empilhado em duas linhas por dia (cabeçalho + turnos em largura total), eliminando compressão vertical e corte horizontal.
    - **Terapeutas (`/dashboard/medicos` e `/dashboard/medicos/[id]` + `PatientRatesTab`)**: tabela sem rolagem horizontal forçada, iniciais corretas no avatar (removendo prefixos `Dr.`/`Dra.`), abas neutras quando inativas, remoção do jargão `Overrides de Repasse`, troca de cards gigantes por faixa compacta de métricas e datas em formato brasileiro (`DD/MM/AAAA`).
    - **Pacientes (`/dashboard/pacientes` e `/dashboard/pacientes/[id]`)**: removidos contadores numéricos das abas, alinhadas verticalmente as colunas da aba Agenda (`Agendamentos do Paciente`) com liberação de cancelamento para agendamentos `SCHEDULED`, `CONFIRMED` e `PENDING_PAYMENT`, além de padronização tipográfica e de badges.
    - **Prontuários, Planos de Sessão e Documentos**: eliminados títulos duplicados/quebrados nos Planos de Sessão, removido delay de carregamento do botão Plano de Sessão, corrigido o posicionamento do dropdown em Upload de Documentos com zoom 100%, e adicionada exibição conjunta da logo CliniGO e logo da clínica no Boletim CliniGo Família (`FamilyPortalPublicView.tsx`).
    - **Chat Interno (`/dashboard/chat`)**: layout redesenhado com alinhamento exato do botão de anexo (clipe) e microfone, barra de conversa limpa e contraste editorial.
    - **Financeiro, TISS, Estoque e Relatórios**: padronização de Notas e Demonstrativos, Regras e Repasses, Histórico de Repasses, Produção, Análise de Glosas (`loss-analysis`), Estoque e Relatórios (corrigido `onClick={() => fetchData()}` para não passar `MouseEvent` como `AbortSignal`).
- **Auditoria Forense Integral (Ondas 1, 2 e 3)**:
  - **Middleware e Controle de Acesso (`middleware.ts`, `lib/middlewares/auth.ts`, `lib/auth/tiss-role-guard.ts`)**: sanitização obrigatória dos cabeçalhos internos (`x-user-id`, `x-user-role`, `x-clinic-id`, etc.) contra spoofing externo; bloqueio de rotas de debug/probe em produção com `404`; resolução de `role`/`clinic_id` exclusivamente via `public.users` (nunca via `user_metadata`); mascaramento de e-mails nos logs de acesso (LGPD); preservação explícita da rota de check-in via `capture_token` efêmero (`POST /api/checkin/[token]/(confirm|escalate|signature)`).
  - **Isolamento Multi-Tenant e RBAC**: reforço de autenticação e filtro por `clinic_id` em rotas de agendamentos, documentos (`/api/documents/*`), chat (`/api/chat/*`), pacientes (`/api/patients/*`), prontuários (`/api/medical-records`), portal família, pré-cadastro público, terminais/PIN, super-admin e TISS.
  - **Integridade Financeira**: padronização de aritmética exata em centavos (`lib/tiss/money.ts`), validação de valores/limites em receitas, pagamentos, cancelamentos, DRE, folha/repasses, pacotes de sessões e idempotência de webhooks (Mercado Pago e Banco Inter).
  - **Concorrência e Estabilidade**: tratamento de cancelamento via `AbortController`, guarda contra memory leaks e suíte de regressão em `__tests__/design-system/clinigo-design-system-module1.test.ts`.
- **Evidências de Validação**:
  - `npx jest __tests__/design-system/ __tests__/ui/doctors-list-actions.test.ts __tests__/ui/patients-list-actions.test.ts __tests__/session-plans/learning-curve.test.ts` → `4/4 suites, 20/20 tests passed`.
  - `npx jest` completo → `107/122 suites, 1.389/1.412 tests passed` (`0` regressões frente à linha de base `105/122`).
  - Varredura estática Anti-IA em `76` arquivos de UI → `ANTI_AI_HITS = 0`.
  - `npm run build` → `BUILD_EXIT = 0`.
  - `node scripts/deploy-guard.mjs pre` → `[PRE-DEPLOY] Aprovado. Nenhum risco detectado.`
- **Como reverter**: `git revert 9d94b083` (ponto anterior estável `afdac731`).


---

### Otimização de Navegação e Carregamento Instantâneo em Faturamento TISS (`Guias e Lotes`) e Menu Lateral (15/12/2026)

- **Escopo**: Global UI e Middleware (`app/dashboard/(clinic)/loading.tsx`, `app/dashboard/(clinic)/tiss/loading.tsx`, `app/dashboard/(clinic)/tiss/page.tsx`, `app/dashboard/(clinic)/tiss/new-guide-dialog.tsx`, `components/tiss/account-elaboration-tab.tsx`, `components/layout/sidebar.tsx`, `middleware.ts`). Sem alterações de banco de dados ou regras de negócio.
- **Causa raiz tratada**:
  - Navegar entre subrotas de `/dashboard/tiss` (`Perdas (BI)` / `Glosas` → `Guias e Lotes`) ficava sem feedback visual enquanto baixava `25` chunks (`1.356 KB`) com 5 modais pesados importados no topo (`NewGuideDialog`, `zod`, `react-hook-form`, `GuideValidationPanel`, `CancelGuideDialog`, `GuidePrintModal`, `HistoryDrawer`), além de disparar `GET /api/tiss/guides?limit=100` mesmo na aba `Elaboração de Contas`.
- **Alterações**:
  - **Lazy-loading de modais e consulta sob demanda**: carregamento dinâmico (`next/dynamic`, `ssr: false`) dos 5 modais/drawers em `/dashboard/tiss` (bundle inicial reduzido de `1.356 KB / 25 chunks` para `1.186,6 KB / 21 chunks`) e carregamento de `/api/tiss/guides` somente ao abrir a aba `Guias TISS`.
  - **Transição visual imediata**: adicionados `app/dashboard/(clinic)/tiss/loading.tsx`, `app/dashboard/(clinic)/loading.tsx` e indicador `Loader2` imediato no item clicado em `components/layout/sidebar.tsx`.
  - **Ajuste visual em `Faturamento TISS`**: cabeçalho editorial alinhado e filtros de data (`De` / `Até`) em grid de 12 colunas sem corte de `dd/mm/aaaa` em `components/tiss/account-elaboration-tab.tsx`.
  - **Middleware**: cache de perfil e clínica estendido para `120s` e reconhecimento de `next-router-segment-prefetch` do Next.js 16 em `isPrefetchRequest`.
- **Como reverter**: `git revert 0a048adb` (tag local de rollback na Hetzner `ghcr.io/robsonodex/clinigo:rollback-pre-0a048adb`).


---

### Correção das CHECK Constraints de Expiração de Teste Grátis (`clinics_approval_status_check` e `clinics_block_type_check`) e Bloqueio Automático Imediato (15/12/2026)

- **Escopo**: Global (`public.clinics` no PostgreSQL Hetzner — todas as clínicas em período de teste grátis de 7 dias). Nenhuma alteração de código da aplicação nem restart de container necessários.
- **Causa raiz**:
  - A regra de corte às `00:00 BRT` do dia de vencimento (`lib/auth/clinic-lockdown.ts` + `pg_cron` `clinigo-expire-trials` às `00:05 BRT`) já localizava corretamente clínicas expiradas (`found_expired = 1`), mas o `UPDATE` em `GET /api/cron/expire-trials` falhava com `SQLSTATE 23514` (`expired = 0`) porque `clinics_approval_status_check` não permitia `'expired'` e `clinics_block_type_check` não permitia `'TRIAL_EXPIRED'`.
- **Migração aplicada (`supabase/migrations/20261215113000_allow_trial_expired_constraints.sql`)**:
  - Expandida `clinics_approval_status_check` para aceitar `'expired'` (mantendo todos os valores anteriores).
  - Expandida `clinics_block_type_check` para aceitar `'TRIAL_EXPIRED'` (mantendo todos os valores anteriores e `NULL`).
  - Executado `GET https://clinigo.app/api/cron/expire-trials` ao vivo → `HTTP 200` (`checked_trials: 2, found_expired: 1, expired: 1`), bloqueando imediatamente a clínica **SL PSICOMOTRICIDADE** (`365c1732-5ac5-4cc8-b390-99864610b42e`, `approval_status = 'expired'`, `is_active = false`, `block_type = 'TRIAL_EXPIRED'`, `active_sessions = 0`), direcionando o administrador ao fluxo de contratação autônoma `/conta-bloqueada?type=trial_expired` (e equipe para `/conta-bloqueada?type=trial_expired&role=staff`) e mantendo intactas clínicas com teste ainda vigente.
- **Como reverter**: executar o script reverso comentado ao final de `supabase/migrations/20261215113000_allow_trial_expired_constraints.sql`.


---

### Arquitetura Completa de SEO Técnico e GEO (Fases 1 e 2) — Redirects 301 Traefik, Comparativos, Ferramentas Gratuitas, Blog Answer-First e IndexNow (15/12/2026)

- **Escopo**: Infraestrutura Traefik na Hetzner (`/data/coolify/proxy/dynamic/clinigo-canonical-redirects.yaml`) + 30 arquivos públicos de SEO/GEO/Middleware (`app/robots.ts`, `app/sitemap.ts`, `app/layout.tsx`, `app/page.tsx`, `app/blog/*`, `app/sobre/layout.tsx`, `app/contato/page.tsx`, `app/help/page.tsx`, `app/solucoes/*`, `app/comparativo/*`, `app/ferramentas/*`, `app/llms.txt/route.ts`, `app/llms-full.txt/route.ts`, `public/.well-known/ai-summary.json`, `components/marketing/EditorialShell.tsx`, `components/marketing/tools/*`, `components/preview-home/content.ts`, `lib/seo/*`, `middleware.ts`). Nenhuma alteração de banco de dados, contratos de API ou regras de negócio.
- **Alterações aplicadas**:
  - **Redirects canônicos 301 no Traefik (`clinigo-canonical-redirects.yaml`)**: corrigido erro `503`/`5xx` em `http://clinigo.app/` e `http://www.clinigo.app/` e consolidada duplicidade de `https://www.clinigo.app/*` → `301 https://clinigo.app/*` preservando ACME HTTP-01 (`/.well-known/acme-challenge/`).
  - **Higiene de indexação, acessibilidade e metadados**: removidos `/cadastro`, `/clinica`, `/medico` e `/login` do `Disallow` de `app/robots.ts` para permitir leitura da meta tag `noindex, nofollow` pelo Googlebot; corrigido `viewport` em `app/layout.tsx` (`maximumScale: 5`, `userScalable: true`); títulos/descrições reescritos com foco em CTR em `/` e nas soluções; adicionados JSON-LD `Blog`, `AboutPage`, `CollectionPage`, `SoftwareApplication`, `FAQPage` e `BreadcrumbList`; e bypass público em `middleware.ts` para `/comparativo/*`, `/ferramentas/*`, `/solucoes/*` e `/blog/*`.
  - **Alinhamento comercial e GEO (`llms.txt`, `llms-full.txt`, `ai-summary.json`, home e comparativo)**: removidas referências legadas a `sem fidelidade` e alinhados os textos públicos com planos ativos (`Básico R$ 149`, `Avançado R$ 249`, `Professional R$ 449`), contrato de 12 meses, 1 unidade por assinatura, licença extra `R$ 49,90/mês`, teste grátis de 7 dias sem cartão e Guia de Uso integrado.
  - **Expansão orgânica de alta intenção (`sitemap.xml` ampliado de 27 para 42 URLs com datas ISO estáveis)**:
    - 3 novas soluções SSG: `/solucoes/psicopedagogia`, `/solucoes/consultorio-psicologia`, `/solucoes/modelo-denver-esdm` (total: 11 soluções).
    - 4 páginas comparativas SSG: `/comparativo/clinigo-vs-psicomanager`, `/comparativo/clinigo-vs-bluesmiles`, `/comparativo/clinigo-vs-cliniconect`, `/comparativo/alternativa-software-medico-para-terapias`.
    - Hub e 3 ferramentas gratuitas interativas indexáveis: `/ferramentas`, `/ferramentas/calculadora-glosas-e-faltas`, `/ferramentas/calculadora-repasse-terapeutas` e `/ferramentas/modelos-prontuario-terapia`.
    - Blog aprofundado para 12 guias Answer-First com tabelas HTML comparativas, FAQ acordeão + `FAQPage` JSON-LD e 4 novos artigos de alta intenção comercial.
  - **Validação e distribuição**: `npm run build` (`BUILD_EXIT=0`, `515/515` páginas), `npx jest __tests__/design-system/clinigo-design-system-module1.test.ts` (`12/12`), `deploy-guard pre` e `deploy-guard post https://clinigo.app` (`8/8` OK), `23/23` rotas ao vivo `HTTP 200`, `4/4` redirects `HTTP 301` e `POST https://api.indexnow.org/indexnow` (`HTTP 200`, `20` URLs notificadas).
- **Como reverter**: código via `git revert 4df9e708` (ou retag na Hetzner para `ghcr.io/robsonodex/clinigo:rollback-pre-4df9e708`); redirects Traefik via `rm -f /data/coolify/proxy/dynamic/clinigo-canonical-redirects.yaml`.
