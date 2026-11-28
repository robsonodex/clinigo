import type { Metadata } from 'next'
import type { ReactNode } from 'react'

export const metadata: Metadata = {
    title: 'Portal do Paciente',
    description:
        'Área restrita do paciente para consulta de agendamentos, histórico e acompanhamento na clínica.',
    robots: {
        index: false,
        follow: false,
        googleBot: {
            index: false,
            follow: false,
        },
    },
}

export default function PatientPortalGroupLayout({ children }: { children: ReactNode }) {
    return <>{children}</>
}
