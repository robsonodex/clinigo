import { MetadataRoute } from 'next'
import { SOLUTIONS_DATA } from '@/lib/seo/solutions-data'
import { BLOG_ARTICLES } from '@/lib/seo/blog-articles'
import { COMPARISONS_DATA } from '@/lib/seo/comparisons-data'

const LAST_CONTENT_UPDATE = new Date('2026-12-15T15:30:00Z')
const LAST_EVERGREEN_UPDATE = new Date('2026-12-15T15:30:00Z')

const FREE_TOOL_SLUGS = [
    'calculadora-glosas-e-faltas',
    'calculadora-repasse-terapeutas',
    'modelos-prontuario-terapia',
] as const

export default function sitemap(): MetadataRoute.Sitemap {
    const baseUrl = 'https://clinigo.app'

    const staticPages: MetadataRoute.Sitemap = [
        {
            url: baseUrl,
            lastModified: LAST_CONTENT_UPDATE,
            changeFrequency: 'weekly',
            priority: 1.0,
        },
        {
            url: `${baseUrl}/solucoes`,
            lastModified: LAST_CONTENT_UPDATE,
            changeFrequency: 'weekly',
            priority: 0.95,
        },
        {
            url: `${baseUrl}/comparativo`,
            lastModified: LAST_CONTENT_UPDATE,
            changeFrequency: 'weekly',
            priority: 0.9,
        },
        {
            url: `${baseUrl}/ferramentas`,
            lastModified: LAST_CONTENT_UPDATE,
            changeFrequency: 'weekly',
            priority: 0.9,
        },
        {
            url: `${baseUrl}/planos`,
            lastModified: LAST_CONTENT_UPDATE,
            changeFrequency: 'weekly',
            priority: 0.9,
        },
        {
            url: `${baseUrl}/trial`,
            lastModified: LAST_CONTENT_UPDATE,
            changeFrequency: 'weekly',
            priority: 0.9,
        },
        {
            url: `${baseUrl}/blog`,
            lastModified: LAST_CONTENT_UPDATE,
            changeFrequency: 'weekly',
            priority: 0.85,
        },
        {
            url: `${baseUrl}/sobre`,
            lastModified: LAST_CONTENT_UPDATE,
            changeFrequency: 'monthly',
            priority: 0.7,
        },
        {
            url: `${baseUrl}/site`,
            lastModified: LAST_EVERGREEN_UPDATE,
            changeFrequency: 'monthly',
            priority: 0.7,
        },
        {
            url: `${baseUrl}/contato`,
            lastModified: LAST_CONTENT_UPDATE,
            changeFrequency: 'monthly',
            priority: 0.7,
        },
        {
            url: `${baseUrl}/help`,
            lastModified: LAST_CONTENT_UPDATE,
            changeFrequency: 'monthly',
            priority: 0.65,
        },
        {
            url: `${baseUrl}/termos`,
            lastModified: LAST_EVERGREEN_UPDATE,
            changeFrequency: 'yearly',
            priority: 0.3,
        },
    ]

    const solutionPages: MetadataRoute.Sitemap = SOLUTIONS_DATA.map((solution) => ({
        url: `${baseUrl}/solucoes/${solution.slug}`,
        lastModified: LAST_CONTENT_UPDATE,
        changeFrequency: 'weekly',
        priority: 0.95,
    }))

    const comparisonPages: MetadataRoute.Sitemap = COMPARISONS_DATA.map((comparison) => ({
        url: `${baseUrl}/comparativo/${comparison.slug}`,
        lastModified: new Date(`${comparison.isoDate}T12:00:00Z`),
        changeFrequency: 'monthly',
        priority: 0.9,
    }))

    const toolPages: MetadataRoute.Sitemap = FREE_TOOL_SLUGS.map((slug) => ({
        url: `${baseUrl}/ferramentas/${slug}`,
        lastModified: LAST_CONTENT_UPDATE,
        changeFrequency: 'monthly',
        priority: 0.88,
    }))

    const blogPages: MetadataRoute.Sitemap = BLOG_ARTICLES.map((article) => ({
        url: `${baseUrl}/blog/${article.id}`,
        lastModified: new Date(`${article.isoDate}T12:00:00Z`),
        changeFrequency: 'monthly',
        priority: 0.82,
    }))

    return [
        ...staticPages,
        ...solutionPages,
        ...comparisonPages,
        ...toolPages,
        ...blogPages,
    ]
}
