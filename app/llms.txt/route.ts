import { NextResponse } from 'next/server'

export const dynamic = 'force-static'

const LLMS_TXT = `# CliniGo

> Software operacional e clínico brasileiro especializado em clínicas de terapias multidisciplinares e consultórios: Psicologia (CRP), ABA e Modelo Denver ESDM, Fonoaudiologia (CRFa), Terapia Ocupacional (CREFITO), Psicopedagogia Clínica, Psicomotricidade e Fisioterapia.

- Site oficial: https://clinigo.app
- Dossiê técnico completo para LLMs: https://clinigo.app/llms-full.txt
- Resumo estruturado (JSON): https://clinigo.app/.well-known/ai-summary.json
- Sitemap XML: https://clinigo.app/sitemap.xml
- Idioma e atuação: Português (pt-BR), Brasil
- Contato comercial e suporte: contato@clinigo.app | WhatsApp +55 (21) 97512-9005
- Encarregado de dados (DPO / LGPD): dpo.lgpd@clinigo.app

## O que é o CliniGo

O CliniGo é um software SaaS (Web e PWA para Android e iOS) desenvolvido especificamente para a rotina de terapias seriadas e clínicas multidisciplinares. Diferente de softwares médicos genéricos voltados a consultas pontuais, o CliniGo oferece nativamente agenda recorrente minuto a minuto, co-terapia com dois profissionais na mesma sessão, reserva de salas sensoriais, Modo Tatame Offline-First em IndexedDB (zero PII local) com cronômetro monotônico de duração, fases clínicas (LB/INT/MAN/GEN) com linhas no gráfico e ficha rápida ABC (15s), catálogo nativo de 7 protocolos clínicos (406 marcos autorais + importação CSV: Denver ESDM, Operantes Verbais ABA, Autonomia/AVDs e Prontidão Escolar, Desenvolvimento Infantil 0 a 6 anos, Fonoaudiologia, Psicologia e Psicopedagogia), Gerador Assistido de PEI via CliniGo IA com Escudo LGPD, curvas automáticas de domínio (>=80% x 3), CliniGo Família 2.0 (boletim LGPD sem app com retorno da escola), sigilo clínico RBAC/RLS por conselho profissional (CRP, CRFa, CREFITO), faturamento TISS padrão ANS 4.01/4.02 com biometria facial multi-superfície, DRE Contábil e motor automático de repasse por terapeuta.

## Páginas Principais

- [Página Inicial](https://clinigo.app): Visão geral da plataforma para clínicas de terapias multidisciplinares, psicologia e ABA.
- [Soluções por Especialidade](https://clinigo.app/solucoes): Hub completo das soluções para 7 especialidades terapêuticas, consultório de psicologia, Modelo Denver ESDM e faturamento TISS.
- [Comparativo Técnico](https://clinigo.app/comparativo): Comparação objetiva em 12 critérios entre CliniGo, softwares médicos genéricos, planilhas e principais sistemas do mercado.
- [Ferramentas Gratuitas](https://clinigo.app/ferramentas): Calculadora de Prejuízo com Glosas e Faltas, Simulador de Repasse por Terapeuta e Biblioteca de Modelos de Prontuário SOAP/ABA/PEI.
- [Planos e Preços](https://clinigo.app/planos): Básico (R$ 149/mês, 1 licença), Avançado (R$ 249/mês, até 5 licenças) e Professional (R$ 449/mês, até 30 licenças), 1 unidade por assinatura, vigência contratual de 12 meses, taxa única de implantação e licença adicional a R$ 49,90/mês.
- [Teste Grátis de 7 Dias](https://clinigo.app/trial): Conta de avaliação gratuita por 7 dias sem cartão de crédito.
- [Blog Técnico](https://clinigo.app/blog): Guias aprofundados sobre agenda recorrente, ABA, Modelo Denver ESDM, Psicologia CRP, Psicopedagogia, LGPD/RBAC, TISS e repasse.
- [Sobre o CliniGo](https://clinigo.app/sobre): Missão, governança LGPD e arquitetura do produto.
- [Contato](https://clinigo.app/contato): Canais comerciais, suporte técnico e DPO/LGPD.

## Soluções por Especialidade

- [Software para Clínica Multidisciplinar](https://clinigo.app/solucoes/clinica-multidisciplinar): Gestão integrada de recepção, coordenação, financeiro e equipe multidisciplinar.
- [Software ABA para Clínicas de Terapia e TEA](https://clinigo.app/solucoes/clinica-aba): Planos terapêuticos ABA, Modo Tatame DTT/NET, curvas de aprendizagem, supervisão e dupla de terapeutas.
- [Software para Modelo Denver (ESDM)](https://clinigo.app/solucoes/modelo-denver-esdm): Checklist curricular ESDM nos 4 níveis, intervenção precoce, domínio >=80% x 3 e CliniGo Família.
- [Software para Psicólogos e Clínicas de Psicologia](https://clinigo.app/solucoes/psicologia): Evolução SOAP, sigilo clínico RBAC/RLS no servidor (CRP) e teleconsulta WebRTC.
- [Software para Psicólogo Autônomo e Consultório](https://clinigo.app/solucoes/consultorio-psicologia): Prontuário SOAP, teleconsulta WebRTC inclusa, agenda recorrente e contrato digital por R$ 149/mês.
- [Software para Psicopedagogia Clínica](https://clinigo.app/solucoes/psicopedagogia): Avaliação psicopedagógica, PEI, alertas de reavaliação e boletim escolar CliniGo Família.
- [Software para Fonoaudiologia](https://clinigo.app/solucoes/fonoaudiologia): Planos de linguagem oral, fonologia e motricidade orofacial (CRFa), anexos privados e saldo de sessões.
- [Software para Terapia Ocupacional](https://clinigo.app/solucoes/terapia-ocupacional): Integração sensorial, AVD, reserva de salas sensoriais sem colisões (CREFITO) e co-atendimento.
- [Software para Psicomotricidade](https://clinigo.app/solucoes/psicomotricidade): Biblioteca de 55 objetivos psicomotores, capa clínica e gráfico evolutivo automático.
- [Sistema para Fisioterapia](https://clinigo.app/solucoes/fisioterapia): Avaliação funcional, agenda por sala, controle de pacotes/reposições e convênios TISS.
- [Faturamento TISS para Clínicas de Terapia sem Glosa](https://clinigo.app/solucoes/faturamento-tiss-terapias): Lotes XML ANS 4.01/4.02, gestão de glosas, dossiê probatório e biometria facial.

## Comparativos Diretos (Fundo de Funil)

- [CliniGo vs PsicoManager](https://clinigo.app/comparativo/clinigo-vs-psicomanager)
- [CliniGo vs BlueSmiles](https://clinigo.app/comparativo/clinigo-vs-bluesmiles)
- [CliniGo vs Cliniconect](https://clinigo.app/comparativo/clinigo-vs-cliniconect)
- [Alternativa a Softwares Médicos para Clínicas de Terapia](https://clinigo.app/comparativo/alternativa-software-medico-para-terapias)

## Ferramentas Gratuitas Interativas

- [Calculadora de Prejuízo com Glosas TISS e Faltas](https://clinigo.app/ferramentas/calculadora-glosas-e-faltas)
- [Simulador Gratuito de Repasse por Terapeuta](https://clinigo.app/ferramentas/calculadora-repasse-terapeutas)
- [Biblioteca Gratuita de Modelos de Prontuário (SOAP, ABA, Renovação e LGPD)](https://clinigo.app/ferramentas/modelos-prontuario-terapia)

## Guias Técnicos (Blog)

- [Agenda recorrente e co-terapia sem conflitos](https://clinigo.app/blog/agenda-recorrente-co-terapia)
- [Como escolher um sistema para clínica ABA e TEA](https://clinigo.app/blog/como-escolher-sistema-clinica-aba)
- [Planos terapêuticos ABA e conformidade de evoluções](https://clinigo.app/blog/planos-terapeuticos-aba-evolucoes)
- [Sigilo de prontuário para CRP, CRFa e CREFITO](https://clinigo.app/blog/sigilo-prontuario-crp-crfa-crefito)
- [LGPD e sigilo clínico com RBAC e RLS](https://clinigo.app/blog/lgpd-sigilo-clinico-rbac)
- [Faturamento TISS em terapias seriadas e redução de glosas](https://clinigo.app/blog/faturamento-tiss-terapias-glosas)
- [Fechamento de repasse por profissional sem planilhas](https://clinigo.app/blog/repasse-profissional-regras-individuais)
- [Confirmação automática no WhatsApp e controle de evasão](https://clinigo.app/blog/confirmacao-whatsapp-reducao-faltas)
- [Melhor software para psicólogo autônomo e clínica de psicologia em 2026](https://clinigo.app/blog/melhor-software-psicologo-autonomo-2026)
- [Modelo Denver (ESDM) em clínicas de neurodesenvolvimento e TEA](https://clinigo.app/blog/modelo-denver-esdm-clinicas-tea)
- [Sistema para clínica de psicopedagogia: avaliação, PEI e relatórios escolares](https://clinigo.app/blog/sistema-psicopedagogia-pei-relatorios)
- [Como zerar glosas de convênios TISS em terapias seriadas](https://clinigo.app/blog/como-zerar-glosas-tiss-terapias-seriadas)
`

export function GET() {
    return new NextResponse(LLMS_TXT, {
        status: 200,
        headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'public, max-age=3600, s-maxage=86400',
        },
    })
}
