'use client'

import { LucideIcon, PackageOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface EmptyStateProps {
    icon?: LucideIcon
    title: string
    description: string
    action?: {
        label: string
        onClick?: () => void
        href?: string
    }
    className?: string
}

/**
 * EmptyState Component
 * Professional empty state for when there's no data
 */
export function EmptyState({
    icon: Icon = PackageOpen,
    title,
    description,
    action,
    className = '',
}: EmptyStateProps) {
    return (
        <div className={`flex flex-col items-center justify-center py-12 px-4 ${className}`}>
            <div className="w-11 h-11 rounded-lg border border-border bg-muted/50 flex items-center justify-center mb-3.5">
                <Icon className="w-5 h-5 text-muted-foreground" />
            </div>

            <h3 className="text-sm font-semibold text-foreground mb-1.5 text-center">
                {title}
            </h3>

            <p className="text-xs text-muted-foreground text-center max-w-md mb-5 leading-relaxed">
                {description}
            </p>

            {action && (
                action.href ? (
                    <a href={action.href}>
                        <Button>{action.label}</Button>
                    </a>
                ) : (
                    <Button onClick={action.onClick}>
                        {action.label}
                    </Button>
                )
            )}
        </div>
    )
}

/**
 * Specific Empty States for common scenarios
 */
export function NoPatientsState() {
    return (
        <EmptyState
            title="Nenhum paciente cadastrado"
            description="Cadastre ou importe seus pacientes para começar a gerenciá-los."
            action={{
                label: 'Cadastrar Paciente',
                href: '/dashboard/pacientes/novo',
            }}
        />
    )
}

export function NoDoctorsState({ label }: { label?: { plural: string; cadastrar: string } } = {}) {
    const singular = label?.plural || 'médico'
    const pluralLabel = label?.plural || 'médicos'
    const cadastrarLabel = label?.cadastrar || 'Cadastrar Médico'
    return (
        <EmptyState
            title={`Nenhum ${singular.toLowerCase()} cadastrado`}
            description={`Adicione os ${pluralLabel.toLowerCase()} da sua clínica para habilitar agendamentos.`}
            action={{
                label: cadastrarLabel,
                href: '/dashboard/medicos',
            }}
        />
    )
}

export function NoAppointmentsState() {
    return (
        <EmptyState
            title="Nenhuma consulta agendada"
            description="Quando pacientes agendarem consultas, elas aparecerão aqui."
            action={{
                label: 'Ver Agenda',
                href: '/dashboard/agenda',
            }}
        />
    )
}

export function NoInvoicesState() {
    return (
        <EmptyState
            title="Nenhuma fatura encontrada"
            description="As faturas das consultas aparecerão aqui após os atendimentos."
        />
    )
}

export function NoDataState({ entity = 'registros' }: { entity?: string }) {
    return (
        <EmptyState
            title={`Nenhum ${entity} encontrado`}
            description={`Quando você adicionar ${entity}, eles aparecerão aqui.`}
        />
    )
}
