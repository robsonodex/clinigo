import { Skeleton } from '@/components/ui/skeleton'

export default function ClinicRouteLoading() {
    return (
        <div className="space-y-5 animate-in fade-in duration-100" aria-busy="true" aria-label="Carregando página">
            <div className="h-0.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full w-1/3 rounded-full bg-[#155E4B] animate-pulse" />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1.5">
                    <Skeleton className="h-6 w-52" />
                    <Skeleton className="h-3.5 w-80 max-w-full" />
                </div>
                <div className="flex items-center gap-2">
                    <Skeleton className="h-9 w-28 rounded-md" />
                    <Skeleton className="h-9 w-32 rounded-md" />
                </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <Skeleton className="h-24 rounded-lg" />
                <Skeleton className="h-24 rounded-lg" />
                <Skeleton className="h-24 rounded-lg" />
            </div>
            <div className="rounded-lg border border-border bg-card p-5 space-y-3">
                <Skeleton className="h-5 w-48" />
                <div className="space-y-2.5 pt-1">
                    <Skeleton className="h-11 w-full rounded-md" />
                    <Skeleton className="h-11 w-full rounded-md" />
                    <Skeleton className="h-11 w-full rounded-md" />
                    <Skeleton className="h-11 w-full rounded-md" />
                </div>
            </div>
        </div>
    )
}
