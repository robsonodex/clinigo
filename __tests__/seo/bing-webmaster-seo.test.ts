import fs from 'fs'
import path from 'path'
import robots from '@/app/robots'
import sitemap from '@/app/sitemap'
import { metadata as authMetadata } from '@/app/(auth)/layout'
import { metadata as patientMetadata } from '@/app/(patient)/layout'
import { metadata as clinicaMetadata } from '@/app/clinica/layout'
import { metadata as medicoMetadata } from '@/app/medico/layout'
import { metadata as buscarMetadata } from '@/app/(public)/buscar/layout'

const ROOT = process.cwd()

describe('Auditoria SEO/GEO e correções do Bing Webmaster Tools', () => {
    it('app/layout.tsx não fixa alternates.canonical na raiz para evitar herança indevida', () => {
        const rootLayout = fs.readFileSync(path.join(ROOT, 'app', 'layout.tsx'), 'utf8')
        expect(rootLayout).not.toMatch(/alternates:\s*\{\s*canonical:\s*['"]https:\/\/clinigo\.app['"]/)
    })

    it('app/page.tsx mantém alternates.canonical explícito para a Home', () => {
        const homePage = fs.readFileSync(path.join(ROOT, 'app', 'page.tsx'), 'utf8')
        expect(homePage).toMatch(/canonical:\s*['"]https:\/\/clinigo\.app['"]/)
    })

    it('sitemap.ts expõe apenas páginas ricas indexáveis e exclui telas de login (/clinica e /medico)', () => {
        const entries = sitemap()
        const urls = entries.map((e) => e.url)

        expect(urls).toContain('https://clinigo.app')
        expect(urls).toContain('https://clinigo.app/solucoes')
        expect(urls).toContain('https://clinigo.app/comparativo')
        expect(urls).toContain('https://clinigo.app/planos')
        expect(urls).toContain('https://clinigo.app/trial')
        expect(urls).toContain('https://clinigo.app/blog')
        expect(urls).toContain('https://clinigo.app/contato')
        expect(urls).toContain('https://clinigo.app/termos')

        expect(urls).not.toContain('https://clinigo.app/clinica')
        expect(urls).not.toContain('https://clinigo.app/medico')
        expect(urls).not.toContain('https://clinigo.app/login')
        expect(urls).not.toContain('https://clinigo.app/cadastro')
        expect(new Set(urls).size).toBe(urls.length)
    })

    it('robots.ts bloqueia rotas utilitárias/autenticação e mantém sitemap.xml declarado', () => {
        const config = robots()
        expect(config.sitemap).toBe('https://clinigo.app/sitemap.xml')

        const rules = Array.isArray(config.rules) ? config.rules : [config.rules]
        const defaultRule = rules.find((r) => r.userAgent === '*')
        const bingRule = rules.find((r) => r.userAgent === 'Bingbot')

        for (const rule of [defaultRule, bingRule]) {
            expect(rule).toBeDefined()
            const disallow = Array.isArray(rule?.disallow) ? rule.disallow : [rule?.disallow]
            const allow = Array.isArray(rule?.allow) ? rule.allow : [rule?.allow]

            for (const blocked of [
                '/login',
                '/cadastro',
                '/recuperar-senha',
                '/entrar',
                '/clinica',
                '/medico',
                '/buscar',
                '/dashboard/',
                '/api/',
                '/pre-cadastro/',
            ]) {
                expect(disallow).toContain(blocked)
            }

            expect(allow).not.toContain('/clinica')
            expect(allow).not.toContain('/medico')
            expect(allow).toContain('/8f4c2b9e7a1d4e6f9c3b2a5d8e7f1a4c.txt')
        }
    })

    it('rotas de autenticação, portal do paciente, login e busca possuem robots noindex, nofollow', () => {
        const metas = [
            { name: '(auth)', meta: authMetadata },
            { name: '(patient)', meta: patientMetadata },
            { name: 'clinica', meta: clinicaMetadata },
            { name: 'medico', meta: medicoMetadata },
            { name: 'buscar', meta: buscarMetadata },
        ]

        for (const { meta } of metas) {
            expect(typeof meta.description).toBe('string')
            expect((meta.description || '').length).toBeGreaterThan(40)
            const robotsObj = meta.robots as { index?: boolean; follow?: boolean } | undefined
            expect(robotsObj?.index).toBe(false)
            expect(robotsObj?.follow).toBe(false)
        }

        expect(buscarMetadata.alternates?.canonical).toBe('https://clinigo.app/buscar')
    })

    it('ping-indexnow.mjs cobre 100% das URLs do sitemap.xml', () => {
        const scriptContent = fs.readFileSync(path.join(ROOT, 'scripts', 'ping-indexnow.mjs'), 'utf8')
        const entries = sitemap()
        for (const entry of entries) {
            const pathOnly = entry.url.replace('https://clinigo.app', '') || '/'
            expect(scriptContent).toContain(`https://\${HOST}${pathOnly}`)
        }
    })

    it('rodapés públicos exibem Desenvolvido por com link https://daxxys.com.br/ e logo /daxxys-logo.png', () => {
        const footerFiles = [
            path.join(ROOT, 'components', 'preview-home', 'FooterSection.tsx'),
            path.join(ROOT, 'components', 'marketing', 'EditorialShell.tsx'),
        ]

        expect(fs.existsSync(path.join(ROOT, 'public', 'daxxys-logo.png'))).toBe(true)

        for (const file of footerFiles) {
            const content = fs.readFileSync(file, 'utf8')
            expect(content).toContain('href="https://daxxys.com.br/"')
            expect(content).toContain('src="/daxxys-logo.png"')
            expect(content).toContain('Desenvolvido por')
            expect(content).not.toContain('nodexsolucoes.com.br')
            expect(content).not.toContain('/nodex-logo.png')
        }
    })
})
