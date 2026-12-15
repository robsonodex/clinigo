'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatCurrency } from '@/lib/utils';
import { useProfessionalLabel } from '@/lib/hooks/use-professional-label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
    Download, 
    Users, 
    TrendingUp, 
    DollarSign, 
    Activity, 
    FileSpreadsheet, 
    FileText, 
    RefreshCcw, 
    Calendar,
    Filter,
    Wallet,
    AlertTriangle
} from 'lucide-react';
import { toast } from 'sonner';

interface SummaryType {
    total_atendimentos: number;
    receita_total: number;
    total_repasse?: number;
    ticket_medio_geral: number;
}

export default function ProducaoProfissionalPage() {
    const profLabel = useProfessionalLabel();
    
    // Funções utilitárias de período
    const getWeekRange = () => {
        const now = new Date();
        const dayOfWeek = now.getDay(); // 0 = Dom, 1 = Seg, ...
        // Segunda-feira da semana atual
        const monday = new Date(now);
        const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
        monday.setDate(now.getDate() + diffToMonday);
        // Sábado da semana atual
        const saturday = new Date(monday);
        saturday.setDate(monday.getDate() + 5);

        return {
            start: monday.toISOString().split('T')[0],
            end: saturday.toISOString().split('T')[0],
        };
    };

    const getMonthRange = () => {
        const now = new Date();
        const first = new Date(now.getFullYear(), now.getMonth(), 1);
        const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        return {
            start: first.toISOString().split('T')[0],
            end: last.toISOString().split('T')[0],
        };
    };

    const initialMonth = getMonthRange();
    const [periodStart, setPeriodStart] = useState(initialMonth.start);
    const [periodEnd, setPeriodEnd] = useState(initialMonth.end);
    const [doctorId, setDoctorId] = useState<string>('all');
    const [isExporting, setIsExporting] = useState(false);

    // Buscar lista de profissionais
    const { data: doctors } = useQuery({
        queryKey: ['doctors-list'],
        queryFn: async () => {
            const res = await fetch('/api/doctors?is_active=true&pageSize=100');
            const json = await res.json();
            const list = json.data || [];
            return list.sort((a: any, b: any) => {
                const nameA = a.user?.full_name || a.name || '';
                const nameB = b.user?.full_name || b.name || '';
                return nameA.localeCompare(nameB);
            });
        }
    });

    // Buscar produção
    const { data: prodRes, isLoading, refetch, isFetching, isError, error } = useQuery({
        queryKey: ['financial-producao', periodStart, periodEnd, doctorId],
        enabled: Boolean(periodStart && periodEnd),
        retry: 1,
        queryFn: async ({ signal }) => {
            const url = `/api/financial/producao?period_start=${periodStart}&period_end=${periodEnd}${doctorId !== 'all' ? `&doctor_id=${doctorId}` : ''}`;
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 20000);
            signal?.addEventListener('abort', () => controller.abort());
            try {
                const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
                const text = await res.text();
                let json: any = null;
                try { json = JSON.parse(text); } catch { /* non-JSON (gateway error) */ }
                if (!res.ok || !json?.success) {
                    throw new Error(json?.error || `Falha ao carregar produção (HTTP ${res.status}). Tente novamente.`);
                }
                return json;
            } catch (e: any) {
                if (e?.name === 'AbortError') throw new Error('O servidor demorou para responder. Tente novamente.');
                throw e;
            } finally {
                clearTimeout(timeout);
            }
        }
    });

    const handleFilter = () => {
        if (!periodStart || !periodEnd) {
            toast.error('Informe a data inicial e a data final.');
            return;
        }
        if (periodStart > periodEnd) {
            toast.error('A data inicial não pode ser posterior à data final.');
            return;
        }
        refetch({ cancelRefetch: true });
    };

    const data = prodRes?.data || [];
    const summary: SummaryType = prodRes?.summary || { 
        total_atendimentos: 0, 
        receita_total: 0, 
        total_repasse: 0, 
        ticket_medio_geral: 0 
    };

    // Atalhos rápidos de data
    const handleSetThisWeek = () => {
        const week = getWeekRange();
        setPeriodStart(week.start);
        setPeriodEnd(week.end);
    };

    const handleSetThisMonth = () => {
        const m = getMonthRange();
        setPeriodStart(m.start);
        setPeriodEnd(m.end);
    };

    const handleSetLastMonth = () => {
        const now = new Date();
        const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const last = new Date(now.getFullYear(), now.getMonth(), 0);
        setPeriodStart(first.toISOString().split('T')[0]);
        setPeriodEnd(last.toISOString().split('T')[0]);
    };

    // Exportação Excel (.xlsx) profissional
    const handleExportExcel = async () => {
        if (!data || data.length === 0) {
            toast.error('Não há dados disponíveis no período para exportar.');
            return;
        }

        setIsExporting(true);
        try {
            const ExcelJS = (await import('exceljs')).default;
            const wb = new ExcelJS.Workbook();
            wb.creator = 'CliniGo Gestão em Saúde';
            wb.created = new Date();

            const ws = wb.addWorksheet('Produção e Repasses');

            // Cabeçalho Principal
            ws.mergeCells('A1:H1');
            const titleCell = ws.getCell('A1');
            titleCell.value = 'CLINIGO — DEMONSTRATIVO DE PRODUÇÃO E REPASSES DE PROFISSIONAIS';
            titleCell.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
            titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
            titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
            ws.getRow(1).height = 32;

            // Metadados do Relatório
            ws.getCell('A3').value = 'Período Apurado:';
            ws.getCell('B3').value = `${periodStart} até ${periodEnd}`;
            ws.getCell('A3').font = { bold: true };

            ws.getCell('D3').value = 'Data de Emissão:';
            ws.getCell('E3').value = new Date().toLocaleDateString('pt-BR');
            ws.getCell('D3').font = { bold: true };

            ws.getCell('A4').value = 'Filtro de Profissional:';
            const selectedDocObj = doctors?.find((d: any) => d.id === doctorId);
            ws.getCell('B4').value = doctorId === 'all' ? 'Todos os profissionais ativos' : (selectedDocObj?.user?.full_name || selectedDocObj?.name || 'Individual');
            ws.getCell('A4').font = { bold: true };

            // Bloco de Totais
            ws.mergeCells('A6:B6');
            ws.getCell('A6').value = 'RESUMO DO PERÍODO';
            ws.getCell('A6').font = { bold: true, color: { argb: 'FF1E293B' } };

            ws.getCell('A7').value = 'Total de Atendimentos:';
            ws.getCell('B7').value = summary.total_atendimentos;
            ws.getCell('A8').value = 'Receita Bruta Total (R$):';
            ws.getCell('B8').value = summary.receita_total;
            ws.getCell('B8').numFmt = 'R$ #,##0.00';
            ws.getCell('A9').value = 'Total Geral a Repassar (R$):';
            ws.getCell('B9').value = summary.total_repasse || 0;
            ws.getCell('B9').numFmt = 'R$ #,##0.00';
            ws.getCell('B9').font = { bold: true, color: { argb: 'FF15803D' } };

            // Cabeçalho da Tabela
            const startRow = 11;
            const headers = [
                'Profissional',
                'Especialidade',
                'Atendimentos Concluídos',
                'Faltas (No-Show)',
                'Taxa No-Show (%)',
                'Receita Bruta (R$)',
                'Ticket Médio (R$)',
                'Repasse a Receber (R$)'
            ];

            const headerRow = ws.getRow(startRow);
            headers.forEach((h, idx) => {
                const cell = headerRow.getCell(idx + 1);
                cell.value = h;
                cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
                cell.alignment = { vertical: 'middle', horizontal: idx >= 2 ? 'right' : 'left' };
            });
            headerRow.height = 24;

            // Linhas de dados
            let currentRow = startRow + 1;
            data.forEach((row: any) => {
                const r = ws.getRow(currentRow);
                r.getCell(1).value = row.doctor_name;
                r.getCell(2).value = row.specialty;
                r.getCell(3).value = row.total_atendimentos;
                r.getCell(4).value = row.total_faltas;
                r.getCell(5).value = Number((row.taxa_noshow || 0).toFixed(1));
                r.getCell(6).value = Number(row.receita_total || 0);
                r.getCell(6).numFmt = 'R$ #,##0.00';
                r.getCell(7).value = Number(row.ticket_medio || 0);
                r.getCell(7).numFmt = 'R$ #,##0.00';
                r.getCell(8).value = Number(row.repasse_calculado || 0);
                r.getCell(8).numFmt = 'R$ #,##0.00';
                r.getCell(8).font = { bold: true, color: { argb: 'FF15803D' } };

                r.getCell(3).alignment = { horizontal: 'center' };
                r.getCell(4).alignment = { horizontal: 'center' };
                r.getCell(5).alignment = { horizontal: 'right' };
                r.getCell(6).alignment = { horizontal: 'right' };
                r.getCell(7).alignment = { horizontal: 'right' };
                r.getCell(8).alignment = { horizontal: 'right' };

                currentRow++;
            });

            // Linha de Total Geral no rodapé
            const footerRow = ws.getRow(currentRow);
            footerRow.getCell(1).value = 'TOTAL GERAL';
            footerRow.getCell(1).font = { bold: true };
            footerRow.getCell(3).value = summary.total_atendimentos;
            footerRow.getCell(3).font = { bold: true };
            footerRow.getCell(3).alignment = { horizontal: 'center' };
            footerRow.getCell(6).value = summary.receita_total;
            footerRow.getCell(6).numFmt = 'R$ #,##0.00';
            footerRow.getCell(6).font = { bold: true };
            footerRow.getCell(6).alignment = { horizontal: 'right' };
            footerRow.getCell(8).value = summary.total_repasse || 0;
            footerRow.getCell(8).numFmt = 'R$ #,##0.00';
            footerRow.getCell(8).font = { bold: true, color: { argb: 'FF15803D' } };
            footerRow.getCell(8).alignment = { horizontal: 'right' };

            // Ajustar largura das colunas
            ws.columns = [
                { width: 34 }, // Profissional
                { width: 26 }, // Especialidade
                { width: 22 }, // Atendimentos
                { width: 18 }, // Faltas
                { width: 18 }, // Taxa No-Show
                { width: 20 }, // Receita Bruta
                { width: 18 }, // Ticket Médio
                { width: 24 }, // Repasse a Receber
            ];

            const buffer = await wb.xlsx.writeBuffer();
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `repasses_profissionais_${periodStart}_a_${periodEnd}.xlsx`;
            a.click();
            URL.revokeObjectURL(url);

            toast.success('Relatório em Excel gerado com sucesso!');
        } catch (err: any) {
            console.error('[ExportExcel] Erro:', err);
            toast.error('Erro ao gerar planilha Excel: ' + (err.message || 'Tente novamente'));
        } finally {
            setIsExporting(false);
        }
    };

    // Exportação CSV com BOM UTF-8
    const handleExportCSV = () => {
        if (!data || data.length === 0) {
            toast.error('Não há dados disponíveis no período para exportar.');
            return;
        }

        const rows = [
            ['Profissional', 'Especialidade', 'Atendimentos Concluidos', 'Faltas', 'Taxa No-Show (%)', 'Receita Bruta (R$)', 'Ticket Medio (R$)', 'Repasse a Receber (R$)'],
            ...data.map((r: any) => [
                `"${r.doctor_name.replace(/"/g, '""')}"`,
                `"${(r.specialty || '').replace(/"/g, '""')}"`,
                r.total_atendimentos,
                r.total_faltas,
                (r.taxa_noshow || 0).toFixed(1),
                (r.receita_total || 0).toFixed(2),
                (r.ticket_medio || 0).toFixed(2),
                (r.repasse_calculado || 0).toFixed(2),
            ]),
            [],
            [
                '"TOTAL GERAL"',
                '""',
                summary.total_atendimentos,
                '',
                '',
                (summary.receita_total || 0).toFixed(2),
                (summary.ticket_medio_geral || 0).toFixed(2),
                (summary.total_repasse || 0).toFixed(2)
            ]
        ];

        const csvContent = rows.map((e) => e.join(';')).join('\n');
        const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `repasses_profissionais_${periodStart}_a_${periodEnd}.csv`;
        link.click();
        URL.revokeObjectURL(url);

        toast.success('Arquivo CSV exportado com sucesso!');
    };

    return (
        <div className="space-y-5 px-1 sm:px-4 py-2 max-w-[1600px] mx-auto">
            {/* Cabeçalho Editorial Padronizado */}
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 pb-4 border-b border-border">
                <div>
                    <h1 className="text-xl font-semibold text-foreground tracking-tight whitespace-nowrap">
                        Produção e Repasses por {profLabel.singular}
                    </h1>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Consolidado de atendimentos, faturamento bruto e valores a receber no período
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => refetch()}
                        disabled={isFetching}
                        className="h-9 min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium border-border bg-card shadow-none"
                    >
                        <RefreshCcw className={`w-3.5 h-3.5 mr-1.5 text-muted-foreground ${isFetching ? 'animate-spin' : ''}`} />
                        Atualizar
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleExportCSV}
                        disabled={isExporting || data.length === 0}
                        className="h-9 min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium border-border bg-card shadow-none"
                    >
                        <FileText className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
                        CSV
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        onClick={handleExportExcel}
                        disabled={isExporting || data.length === 0}
                        className="h-9 min-h-[44px] sm:min-h-[36px] px-3.5 text-xs font-medium bg-primary hover:bg-primary/90 text-primary-foreground shadow-none"
                    >
                        <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />
                        {isExporting ? 'Exportando...' : 'Exportar Excel'}
                    </Button>
                </div>
            </div>

            {/* Barra Compacta de Filtros (em 1 linha enxuta, sem card gigante) */}
            <div className="rounded-xl border border-border bg-card p-3.5 space-y-3">
                <div className="flex flex-wrap items-end gap-3">
                    <div className="space-y-1 w-[150px]">
                        <label className="text-[11px] font-medium text-muted-foreground">Data inicial</label>
                        <Input
                            type="date"
                            value={periodStart}
                            onChange={(e) => setPeriodStart(e.target.value)}
                            className="h-9 text-xs tabular-nums"
                        />
                    </div>
                    <div className="space-y-1 w-[150px]">
                        <label className="text-[11px] font-medium text-muted-foreground">Data final</label>
                        <Input
                            type="date"
                            value={periodEnd}
                            onChange={(e) => setPeriodEnd(e.target.value)}
                            className="h-9 text-xs tabular-nums"
                        />
                    </div>
                    <div className="space-y-1 flex-1 min-w-[200px] max-w-[320px]">
                        <label className="text-[11px] font-medium text-muted-foreground">{profLabel.singular}</label>
                        <Select value={doctorId} onValueChange={setDoctorId}>
                            <SelectTrigger className="h-9 text-xs">
                                <SelectValue placeholder={`Filtrar ${profLabel.singular.toLowerCase()}`} />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Todos os profissionais</SelectItem>
                                {doctors?.map((d: any) => (
                                    <SelectItem key={d.id} value={d.id}>
                                        {d.user?.full_name || d.name}{d.specialty ? ` (${d.specialty})` : ''}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <Button
                        type="button"
                        size="sm"
                        className="h-9 min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium bg-primary hover:bg-primary/90 text-primary-foreground shadow-none whitespace-nowrap"
                        onClick={handleFilter}
                    >
                        {isFetching
                            ? <RefreshCcw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                            : <Calendar className="w-3.5 h-3.5 mr-1.5" />}
                        {isFetching ? 'Carregando...' : 'Aplicar'}
                    </Button>

                    <div className="flex flex-wrap items-center gap-1.5 lg:ml-auto">
                        <Button type="button" variant="outline" size="sm" onClick={handleSetThisWeek} className="h-8 px-2.5 text-xs font-normal border-border bg-card shadow-none">
                            Esta semana
                        </Button>
                        <Button type="button" variant="outline" size="sm" onClick={handleSetThisMonth} className="h-8 px-2.5 text-xs font-normal border-border bg-card shadow-none">
                            Este mês
                        </Button>
                        <Button type="button" variant="outline" size="sm" onClick={handleSetLastMonth} className="h-8 px-2.5 text-xs font-normal border-border bg-card shadow-none">
                            Mês anterior
                        </Button>
                    </div>
                </div>
            </div>

            {/* Faixa Compacta de Indicadores — sem blocos gigantes nem ícones pastel coloridos */}
            <div className="rounded-xl border border-border bg-card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border">
                <div className="px-4 py-3">
                    <p className="text-[11px] font-medium text-muted-foreground">Atendimentos</p>
                    {isLoading ? (
                        <Skeleton className="h-6 w-16 mt-1" />
                    ) : (
                        <p className="text-lg font-semibold text-foreground tabular-nums mt-0.5">{summary.total_atendimentos}</p>
                    )}
                </div>

                <div className="px-4 py-3">
                    <p className="text-[11px] font-medium text-muted-foreground">Receita bruta</p>
                    {isLoading ? (
                        <Skeleton className="h-6 w-28 mt-1" />
                    ) : (
                        <p className="text-lg font-semibold text-foreground tabular-nums mt-0.5">{formatCurrency(summary.receita_total)}</p>
                    )}
                </div>

                <div className="px-4 py-3">
                    <p className="text-[11px] font-medium text-muted-foreground">Total a repassar</p>
                    {isLoading ? (
                        <Skeleton className="h-6 w-28 mt-1" />
                    ) : (
                        <p className="text-lg font-semibold text-primary tabular-nums mt-0.5">{formatCurrency(summary.total_repasse || 0)}</p>
                    )}
                </div>

                <div className="px-4 py-3">
                    <p className="text-[11px] font-medium text-muted-foreground">Ticket médio geral</p>
                    {isLoading ? (
                        <Skeleton className="h-6 w-24 mt-1" />
                    ) : (
                        <p className="text-lg font-semibold text-foreground tabular-nums mt-0.5">{formatCurrency(summary.ticket_medio_geral)}</p>
                    )}
                </div>
            </div>

            {/* Tabela de Produção e Repasses Detalhada */}
            <Card className="rounded-xl border border-border shadow-none overflow-hidden">
                <CardHeader className="py-3.5 px-5 border-b border-border bg-muted/20">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                            <CardTitle className="text-sm font-semibold">Tabela de Produção e Repasses</CardTitle>
                            <CardDescription className="text-xs mt-0.5">
                                Comparativo individual de produção, faltas e repasse calculado no período selecionado
                            </CardDescription>
                        </div>
                        {data.length > 0 && (
                            <span className="text-xs text-muted-foreground tabular-nums">
                                {data.length} {data.length === 1 ? 'profissional' : 'profissionais'}
                            </span>
                        )}
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading || (isFetching && !prodRes) ? (
                        <div className="p-5 space-y-2.5">
                            {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-11 w-full rounded-lg" />)}
                        </div>
                    ) : isError ? (
                        <div className="flex flex-col items-center gap-3 py-12 text-center px-4">
                            <AlertTriangle className="w-6 h-6 text-amber-600" />
                            <p className="text-sm text-foreground font-medium">Não foi possível carregar a produção do período.</p>
                            <p className="text-xs text-muted-foreground">{(error as Error)?.message}</p>
                            <Button variant="outline" size="sm" onClick={handleFilter} className="h-9 text-xs">
                                <RefreshCcw className="w-3.5 h-3.5 mr-1.5" />
                                Tentar novamente
                            </Button>
                        </div>
                    ) : data.length === 0 ? (
                        <div className="text-center py-12 text-xs text-muted-foreground">
                            Nenhum atendimento ou produção encontrada para o período selecionado.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader className="bg-muted/30">
                                    <TableRow>
                                        <TableHead>{profLabel.singular}</TableHead>
                                        <TableHead className="text-center">Atendimentos</TableHead>
                                        <TableHead className="text-center">Faltas</TableHead>
                                        <TableHead className="text-center">Taxa No-show</TableHead>
                                        <TableHead className="text-right">Receita Bruta</TableHead>
                                        <TableHead className="text-right">Ticket Médio</TableHead>
                                        <TableHead className="text-right">Repasse a Receber</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {data.map((row: any) => (
                                        <TableRow key={row.doctor_id} className="hover:bg-muted/25">
                                            <TableCell>
                                                <div className="font-medium text-foreground">{row.doctor_name}</div>
                                                <div className="text-xs text-muted-foreground">{row.specialty}</div>
                                            </TableCell>
                                            <TableCell className="text-center tabular-nums">{row.total_atendimentos}</TableCell>
                                            <TableCell className="text-center text-muted-foreground tabular-nums">
                                                {row.total_faltas}
                                            </TableCell>
                                            <TableCell className="text-center tabular-nums">
                                                <Badge variant="outline" className={`text-xs font-medium ${row.taxa_noshow > 15 ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-muted/40 text-muted-foreground border-border'}`}>
                                                    {row.taxa_noshow.toFixed(1)}%
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums text-foreground">
                                                {formatCurrency(row.receita_total)}
                                            </TableCell>
                                            <TableCell className="text-right text-muted-foreground tabular-nums">
                                                {formatCurrency(row.ticket_medio)}
                                            </TableCell>
                                            <TableCell className="text-right font-semibold text-primary tabular-nums">
                                                {formatCurrency(row.repasse_calculado)}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}

