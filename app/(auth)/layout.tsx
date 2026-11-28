import type { Metadata } from 'next'
import type { ReactNode } from 'react'

export const metadata: Metadata = {
    title: 'Acesso à conta',
    description:
        'Área restrita de autenticação, ativação e recuperação de acesso para usuários da plataforma CliniGo.',
    robots: {
        index: false,
        follow: false,
        googleBot: {
            index: false,
            follow: false,
        },
    },
}

export default function AuthLayout({ children }: { children: ReactNode }) {
    return <>{children}</>
}
