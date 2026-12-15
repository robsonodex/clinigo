import { Skeleton } from '@/components/ui/skeleton'

export default function TissLoading() {
    return (
        <div className="space-y-5 animate-in fade-in duration-100" aria-busy="true" aria-label="Carregando Faturamento TISS">
            <div className="h-0.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full w-2/5 rounded-full bg-[#155E4B] animate-pulse" />
            </div>
            <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
                <div className="space-y-1.5">
                    <Skeleton className="h-7 w-56" />
                    <Skeleton className="h-3.5 w-96 max-w-full" />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                    <Skeleton className="h-9 w-28 rounded-md" />
                    <Skeleton className="h-9 w-24 rounded-md" />
                    <Skeleton className="h-9 w-28 rounded-md" />
                    <Skeleton className="h-9 w-28 rounded-md" />
                </div>
            </div>
            <div className="rounded-lg border border-border bg-card p-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <Skeleton className="h-28 rounded-lg" />
                    <Skeleton className="h-28 rounded-lg" />
                    <Skeleton className="h-28 rounded-lg" />
                </div>
            </div>
            <div className="rounded-lg border border-border bg-card p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                    <Skeleton className="h-5 w-64" />
                    <Skeleton className="h-9 w-48 rounded-md" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                    <Skeleton className="h-9 rounded-md" />
                    <Skeleton className="h-9 rounded-md" />
                    <Skeleton className="h-9 rounded-md" />
                    <Skeleton className="h-9 rounded-md" />
                </div>
                <div className="space-y-2 pt-2">
                    <Skeleton className="h-12 w-full rounded-md" />
                    <Skeleton className="h-12 w-full rounded-md" />
                    <Skeleton className="h-12 w-full rounded-md" />
                </div>
            </div>
        </div>
    )
}
