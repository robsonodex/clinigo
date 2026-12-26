import fs from 'fs'
import path from 'path'
import sitemap from '@/app/sitemap'
import { detectIntent, processStep, createInitialState } from '@/lib/chatbot/clin-engine'

const ROOT = process.cwd()

const PUBLIC_FILES_TO_AUDIT = [
    'app/page.tsx',
    'components/preview-home/content.ts',
    'components/preview-home/ClinigoAiShowcaseSection.tsx',
    'app/solucoes/page.tsx',
    'lib/seo/solutions-data.ts',
    'app/comparativo/page.tsx',
    'lib/seo/comparisons-data.ts',
    'app/ferramentas/page.tsx',
    'app/ferramentas/modelos-prontuario-terapia/page.tsx',
    'components/marketing/tools/ClinicalTemplatesLibrary.tsx',
    'app/ferramentas/calculadora-glosas-e-faltas/page.tsx',
    'app/ferramentas/calculadora-repasse-terapeutas/page.tsx',
    'app/(public)/planos/page.tsx',
    'app/trial/page.tsx',
    'app/trial/layout.tsx',
    'app/sobre/page.tsx',
    'app/site/page.tsx',
    'app/contato/page.tsx',
    'lib/seo/blog-articles.ts',
    'lib/seo/blog-articles-extra.ts',
    'app/llms.txt/route.ts',
    'app/llms-full.txt/route.ts',
    'public/.well-known/ai-summary.json',
    'lib/chatbot/clin-messages.ts',
]

describe('Fase 3 — Paridade Integral das 39 Páginas Públicas, SEO/GEO, Bot Clin e Padrão Premium', () => {
    it('mantém paridade exata 1:1 entre as 39 URLs do app/sitemap.ts e scripts/ping-indexnow.mjs', () => {
        const entries = sitemap()
        expect(entries).toHaveLength(39)

        const indexNowSrc = fs.readFileSync(path.join(ROOT, 'scripts/ping-indexnow.mjs'), 'utf8')
        const urlsBlockMatch = indexNowSrc.match(/const URLS = \[([\s\S]*?)\]/)
        expect(urlsBlockMatch).not.toBeNull()
        const indexNowMatches = (urlsBlockMatch?.[1] || '').match(/`https:\/\/\$\{HOST\}[^`]*`/g) || []
        expect(indexNowMatches).toHaveLength(39)

        for (const entry of entries) {
            const pathOnly = entry.url.replace('https://clinigo.app', '') || '/'
            expect(indexNowSrc).toContain(`https://\${HOST}${pathOnly}`)
        }
    })

    it('reflete Modo Tatame Offline, Cronômetro, Fases, ABC, 7 Protocolos e Gerador de PEI IA nas páginas públicas e GEO', () => {
        const mustContainIn = [
            {
                file: 'components/preview-home/content.ts',
                terms: ['Modo Tatame Offline-First', 'IndexedDB', 'LB/INT/MAN/GEN', 'ABC', 'Gerador Assistido de PEI', '406 marcos'],
            },
            {
                file: 'app/page.tsx',
                terms: ['Modo Tatame Offline-First', 'IndexedDB', 'LB/INT/MAN/GEN', 'Operantes Verbais ABA', 'Gerador Assistido de PEI'],
            },
            {
                file: 'lib/seo/solutions-data.ts',
                terms: ['Modo Tatame Offline-First', 'IndexedDB', 'cronômetro monotônico', 'LB/INT/MAN/GEN', 'ABC', 'Gerador Assistido de PEI'],
            },
            {
                file: 'lib/seo/comparisons-data.ts',
                terms: ['Modo Tatame Offline-First', 'LB/INT/MAN/GEN', 'ABC', 'Gerador Assistido de PEI', '449'],
            },
            {
                file: 'app/llms.txt/route.ts',
                terms: ['Modo Tatame Offline-First', 'IndexedDB', 'LB/INT/MAN/GEN', 'Operantes Verbais ABA', 'Gerador Assistido de PEI'],
            },
            {
                file: 'app/llms-full.txt/route.ts',
                terms: ['Modo Tatame Offline-First', 'IndexedDB', 'LB/INT/MAN/GEN', 'Operantes Verbais ABA', 'Autonomia Funcional', 'Desenvolvimento Infantil 0 a 6 anos', 'Gerador Assistido de PEI'],
            },
            {
                file: 'public/.well-known/ai-summary.json',
                terms: ['Modo Tatame Offline-First', 'IndexedDB', 'LB/INT/MAN/GEN', '406 marcos', 'Gerador Assistido de PEI'],
            },
            {
                file: 'components/marketing/tools/ClinicalTemplatesLibrary.tsx',
                terms: ['LB/INT/MAN/GEN', 'cronômetro monotônico', 'FICHA RÁPIDA DE REGISTRO COMPORTAMENTAL ABC', 'Avaliação'],
            },
        ]

        for (const check of mustContainIn) {
            const content = fs.readFileSync(path.join(ROOT, check.file), 'utf8')
            for (const term of check.terms) {
                expect(content).toContain(term)
            }
        }
    })

    it('garante que o Bot Clin responde corretamente sobre Modo Tatame Offline, protocolos ABA/ESDM e Gerador de PEI IA', () => {
        expect(detectIntent('O modo tatame funciona offline sem wi-fi na sala?')).toBe('especialidadeAba')
        expect(detectIntent('Vocês têm protocolos de operantes verbais e desenvolvimento 0 a 6?')).toBe('especialidadeAba')
        expect(detectIntent('Como funciona o gerador de PEI com IA?')).toBe('clinigoIA')

        const offlineReply = processStep(createInitialState(), 'Funciona offline sem wifi no tatame?')
        expect(offlineReply.messages.join('\n')).toContain('IndexedDB')
        expect(offlineReply.messages.join('\n')).toContain('LB/INT/MAN/GEN')

        const peiReply = processStep(createInitialState(), 'Vocês têm gerador de PEI com IA?')
        expect(peiReply.messages.join('\n')).toContain('Gerador Assistido de PEI')
        expect(peiReply.messages.join('\n')).toContain('Escudo LGPD')
    })

    it('assegura zero emojis, zero Sparkles/gradientes, zero "&" em textos pt-BR e zero termos comerciais proibidos', () => {
        const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u
        const forbiddenIconRegex = /\b(Sparkles|PartyPopper|Crown|Rocket|Wand2)\b/
        const forbiddenCommercialRegex =
            /\b(fluxo de caixa|nota fiscal|notas fiscais|emiss[aã]o de nf|evolu[cç][aã]o cl[ií]nica por voz|transcri[cç][aã]o de voz|recebimento em esp[eé]cie|implantação gratuita|treinamento ao vivo|aulas ao vivo)\b/i

        for (const relPath of PUBLIC_FILES_TO_AUDIT) {
            const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8')
            expect({ file: relPath, hasEmoji: emojiRegex.test(content) }).toEqual({
                file: relPath,
                hasEmoji: false,
            })
            expect({ file: relPath, hasForbiddenIcon: forbiddenIconRegex.test(content) }).toEqual({
                file: relPath,
                hasForbiddenIcon: false,
            })
            expect({ file: relPath, hasGradient: /bg-gradient-to-/.test(content) }).toEqual({
                file: relPath,
                hasGradient: false,
            })

            // Ignora linha específica de "sem depender de agenda de aulas ao vivo" se houver negação explícita
            const withoutNegation = content.replace(/sem depender de agenda de aulas ao vivo/gi, '')
            expect({
                file: relPath,
                hasForbiddenTerm: forbiddenCommercialRegex.test(withoutNegation),
            }).toEqual({
                file: relPath,
                hasForbiddenTerm: false,
            })
        }

        // Verifica zero "&" isolado em content.ts e ClinigoAiShowcaseSection.tsx (além de solutions/comparisons/ai-summary/llms)
        const zeroAmpersandTextFiles = [
            'components/preview-home/content.ts',
            'lib/seo/solutions-data.ts',
            'lib/seo/comparisons-data.ts',
            'app/llms.txt/route.ts',
            'app/llms-full.txt/route.ts',
            'public/.well-known/ai-summary.json',
            'lib/chatbot/clin-messages.ts',
        ]
        for (const relPath of zeroAmpersandTextFiles) {
            const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8')
            // Remove query strings em URLs caso existam antes de checar & em texto pt-BR
            const strippedUrls = content.replace(/https?:\/\/[^\s'"`]+/g, '')
            expect({ file: relPath, hasSingleAmp: /(?<!&)&(?!&)/.test(strippedUrls) }).toEqual({
                file: relPath,
                hasSingleAmp: false,
            })
        }
    })

    it('mantém páginas comparativas e índices SEO livres de menções nominais a concorrentes', () => {
        const competitorNameRegex = /\b(bluesmiles|psicomanager|cliniconect|iclinic|feegow|doctoralia)\b/i
        const filesWithoutCompetitorNames = [
            'lib/seo/comparisons-data.ts',
            'app/comparativo/page.tsx',
            'app/comparativo/[slug]/page.tsx',
            'app/llms.txt/route.ts',
            'app/llms-full.txt/route.ts',
            'scripts/ping-indexnow.mjs',
        ]

        for (const relPath of filesWithoutCompetitorNames) {
            const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8')
            expect({ file: relPath, hasCompetitorName: competitorNameRegex.test(content) }).toEqual({
                file: relPath,
                hasCompetitorName: false,
            })
        }

        const urls = sitemap().map((e) => e.url)
        expect(urls).not.toContain('https://clinigo.app/comparativo/clinigo-vs-bluesmiles')
        expect(urls).not.toContain('https://clinigo.app/comparativo/clinigo-vs-psicomanager')
        expect(urls).not.toContain('https://clinigo.app/comparativo/clinigo-vs-cliniconect')
        expect(urls).toContain('https://clinigo.app/comparativo')
        expect(urls).toContain('https://clinigo.app/comparativo/alternativa-software-medico-para-terapias')

        const contactAndDpoFiles = [
            'app/contato/page.tsx',
            'app/contato/layout.tsx',
            'app/termos/page.tsx',
            'app/llms.txt/route.ts',
            'app/llms-full.txt/route.ts',
            'public/.well-known/ai-summary.json',
        ]
        for (const relPath of contactAndDpoFiles) {
            const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8')
            expect({ file: relPath, hasInvalidDpoEmail: content.includes('dpo.lgpd@clinigo.app') }).toEqual({
                file: relPath,
                hasInvalidDpoEmail: false,
            })
        }

        const bookingTemplates = fs
            .readFileSync(path.join(ROOT, 'app/(marketing)/booking-templates/page.tsx'), 'utf8')
            .replace(/^import\s+.*$/gm, '')
        expect(bookingTemplates).not.toMatch(/['"`][^'"`\r\n]*Doctoralia[^'"`\r\n]*['"`]|>[^<\r\n]*Doctoralia[^<\r\n]*</i)
    })

    it('evita NoFallbackError no Next.js 16 standalone em /comparativo/[slug] preservando 404 via notFound()', () => {
        const compSlugPage = fs.readFileSync(path.join(ROOT, 'app/comparativo/[slug]/page.tsx'), 'utf8')
        expect(compSlugPage).not.toMatch(/export\s+const\s+dynamicParams\s*=\s*false/)
        expect(compSlugPage).toContain('export function generateStaticParams()')
        expect(compSlugPage).toContain('if (!item) notFound()')
    })
})
