import type { Metadata } from 'next'
import { ReactNode } from 'react'

export const metadata: Metadata = {
    title: 'Encontrar clínicas',
    description: 'Busque clínicas médicas e terapêuticas na sua cidade e agende sua consulta online.',
    alternates: {
        canonical: 'https://clinigo.app/buscar',
    },
    robots: {
        index: false,
        follow: false,
        googleBot: {
            index: false,
            follow: false,
        },
    },
}

export default function BuscarLayout({ children }: { children: ReactNode }) {
    return <>{children}</>
}
