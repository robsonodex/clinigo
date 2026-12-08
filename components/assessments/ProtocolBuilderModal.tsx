'use client'

import React, { useMemo, useState } from 'react'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import { toast } from 'sonner'
import {
    Copy,
    FileSpreadsheet,
    Loader2,
    Plus,
    Trash2,
    Upload,
    CheckCircle2,
    AlertCircle,
} from 'lucide-react'
import { parseCustomProtocolCsv } from '@/lib/assessments/scoring'
import type { ClinicalAssessmentProtocol } from '@/lib/assessments/types'

const SAMPLE_CSV = `nivel;dominio;codigo;descricao;criterio
1;Comunicação Receptiva;CR01;Atende ao chamado pelo próprio nome em contexto lúdico;4 de 5 chamadas
1;Comunicação Expressiva;CE01;Utiliza gesto ou palavra funcional para solicitar item preferido;Inicia pedido espontâneo
2;Imitação;IM01;Imita sequência de duas ações motoras com brinquedo;Após modelo único
2;Brincar;BR01;Realiza esquema simples de faz de conta com boneco ou utensílios;3 ações funcionais`

interface ProtocolBuilderModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    customProtocols: ClinicalAssessmentProtocol[]
    onCreated: (protocol: ClinicalAssessmentProtocol) => void
    onDeleted: (protocolId: string) => void
}

export function ProtocolBuilderModal({
    open,
    onOpenChange,
    customProtocols,
    onCreated,
    onDeleted,
}: ProtocolBuilderModalProps) {
    const [name, setName] = useState('')
    const [specialty, setSpecialty] = useState('denver_esdm')
    const [description, setDescription] = useState('')
    const [defaultDays, setDefaultDays] = useState('90')
    const [csvText, setCsvText] = useState('')
    const [isSaving, setIsSaving] = useState(false)
    const [archiveTarget, setArchiveTarget] = useState<ClinicalAssessmentProtocol | null>(null)
    const [isArchiving, setIsArchiving] = useState(false)

    const preview = useMemo(() => {
        if (!csvText.trim()) return null
        return parseCustomProtocolCsv(csvText)
    }, [csvText])

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        try {
            const text = await file.text()
            setCsvText(text)
            if (!name.trim()) {
                const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim()
                if (baseName) setName(baseName)
            }
            toast.success('Arquivo CSV carregado na prévia.')
        } catch {
            toast.error('Não foi possível ler o arquivo selecionado.')
        } finally {
            e.target.value = ''
        }
    }

    const handleUseSample = () => {
        setCsvText(SAMPLE_CSV)
        if (!name.trim()) {
            setName('Checklist Personalizado da Clínica')
        }
        toast.info('Modelo de exemplo inserido. Edite ou substitua pelos itens da sua clínica.')
    }

    const handleCopySample = async () => {
        try {
            await navigator.clipboard.writeText(SAMPLE_CSV)
            toast.success('Modelo CSV copiado para a área de transferência.')
        } catch {
            toast.error('Não foi possível copiar o modelo.')
        }
    }

    const handleCreate = async () => {
        if (name.trim().length < 3) {
            toast.error('Informe um nome para o protocolo (mínimo 3 caracteres).')
            return
        }
        if (!preview || preview.items.length === 0) {
            toast.error('Adicione ao menos 1 item válido no campo CSV antes de salvar.')
            return
        }

        setIsSaving(true)
        try {
            const res = await fetch('/api/clinical-assessments/protocols', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: name.trim(),
                    specialty,
                    description: description.trim(),
                    default_reassessment_days: Number(defaultDays) || 90,
                    csv_text: csvText,
                }),
            })
            const json = await res.json()
            if (!res.ok || !json.success) {
                toast.error(json.error || 'Erro ao salvar protocolo personalizado.')
                return
            }

            toast.success(`Protocolo "${json.data.name}" salvo com ${json.data.items.length} itens.`)
            setName('')
            setDescription('')
            setCsvText('')
            onCreated(json.data)
            onOpenChange(false)
        } catch {
            toast.error('Erro de conexão ao salvar protocolo.')
        } finally {
            setIsSaving(false)
        }
    }

    const handleConfirmArchive = async () => {
        if (!archiveTarget?.id) return
        setIsArchiving(true)
        try {
            const res = await fetch(`/api/clinical-assessments/protocols/${archiveTarget.id}`, {
                method: 'DELETE',
            })
            if (!res.ok) {
                toast.error('Erro ao arquivar protocolo.')
                return
            }
            toast.success('Protocolo arquivado. Avaliações antigas permanecem preservadas.')
            onDeleted(archiveTarget.id)
            setArchiveTarget(null)
        } catch {
            toast.error('Erro de conexão ao arquivar protocolo.')
        } finally {
            setIsArchiving(false)
        }
    }

    return (
        <>
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent className="max-w-2xl w-[96vw] max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="text-base font-semibold flex items-center gap-2">
                            <FileSpreadsheet className="w-4 h-4 text-[#155E4B]" />
                            Protocolos Personalizados e Importação CSV
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                            Importe checklists licenciados ou próprios da sua clínica (ex.: itens complementares ESDM, VB-MAPP, Portage, Fonoaudiologia ou Psicopedagogia) para usar os gráficos automáticos e alertas de reavaliação.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="protocol-name" className="text-xs">
                                    Nome do Protocolo
                                </Label>
                                <Input
                                    id="protocol-name"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Ex.: Checklist Denver Completo da Clínica"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-xs">Área / Especialidade</Label>
                                <Select value={specialty} onValueChange={setSpecialty}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="denver_esdm">Intervenção Precoce / Denver (ESDM)</SelectItem>
                                        <SelectItem value="fonoaudiologia">Fonoaudiologia</SelectItem>
                                        <SelectItem value="psicologia">Psicologia</SelectItem>
                                        <SelectItem value="psicopedagogia">Psicopedagogia</SelectItem>
                                        <SelectItem value="custom">Multidisciplinar / Personalizado</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="sm:col-span-2 space-y-1.5">
                                <Label htmlFor="protocol-desc" className="text-xs">
                                    Descrição breve (opcional)
                                </Label>
                                <Input
                                    id="protocol-desc"
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    placeholder="Ex.: Protocolo interno de avaliação e reavaliação trimestral"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-xs">Ciclo de Reavaliação</Label>
                                <Select value={defaultDays} onValueChange={setDefaultDays}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="90">90 dias (12 semanas)</SelectItem>
                                        <SelectItem value="180">180 dias (Semestral)</SelectItem>
                                        <SelectItem value="60">60 dias (Bimestral)</SelectItem>
                                        <SelectItem value="365">365 dias (Anual)</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <Label htmlFor="protocol-csv" className="text-xs">
                                    Itens do Protocolo (CSV: nível;domínio;código;descrição;critério)
                                </Label>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <label className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md border border-border bg-background hover:bg-muted text-xs font-medium cursor-pointer">
                                        <Upload className="w-3.5 h-3.5" />
                                        Importar arquivo .csv
                                        <input
                                            type="file"
                                            accept=".csv,.txt,text/csv,text/plain"
                                            className="hidden"
                                            onChange={handleFileUpload}
                                        />
                                    </label>
                                    <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={handleUseSample}>
                                        Usar exemplo
                                    </Button>
                                    <Button type="button" variant="ghost" size="sm" className="h-8 text-xs gap-1" onClick={handleCopySample}>
                                        <Copy className="w-3.5 h-3.5" />
                                        Copiar modelo
                                    </Button>
                                </div>
                            </div>

                            <Textarea
                                id="protocol-csv"
                                rows={7}
                                value={csvText}
                                onChange={(e) => setCsvText(e.target.value)}
                                placeholder={SAMPLE_CSV}
                                className="font-mono text-xs"
                            />

                            {preview && (
                                <div className="rounded-lg border border-border bg-[#FAFAF8] dark:bg-slate-900/40 p-3 space-y-1.5 text-xs">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <CheckCircle2 className="w-4 h-4 text-[#155E4B]" />
                                        <span className="font-semibold text-foreground">
                                            Prévia pronta: {preview.items.length} item(ns)
                                        </span>
                                        <Badge variant="secondary" className="text-[11px]">
                                            {preview.levels.length} nível(is)
                                        </Badge>
                                        <Badge variant="secondary" className="text-[11px]">
                                            {preview.domains.length} domínio(s)
                                        </Badge>
                                    </div>
                                    {preview.errors.length > 0 && (
                                        <div className="text-amber-700 flex items-start gap-1.5 text-[11px]">
                                            <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                                            <span>{preview.errors[0]}</span>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Lista de protocolos customizados ja cadastrados pela clinica */}
                        {customProtocols.length > 0 && (
                            <div className="space-y-2 pt-2 border-t border-border">
                                <p className="text-xs font-semibold text-foreground">
                                    Protocolos personalizados ativos desta clínica ({customProtocols.length})
                                </p>
                                <div className="space-y-1.5">
                                    {customProtocols.map((p) => (
                                        <div
                                            key={p.key}
                                            className="rounded-md border border-border px-3 py-2 flex items-center justify-between gap-2 text-xs bg-background"
                                        >
                                            <div className="min-w-0">
                                                <p className="font-medium text-foreground truncate">{p.name}</p>
                                                <p className="text-[11px] text-muted-foreground">
                                                    {p.items.length} itens · {p.domains.length} domínios · reavaliação a cada {p.defaultReassessmentDays}d
                                                </p>
                                            </div>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="h-8 text-xs text-destructive border-destructive/30 hover:bg-destructive/10 shrink-0"
                                                onClick={() => setArchiveTarget(p)}
                                            >
                                                <Trash2 className="w-3.5 h-3.5 mr-1" />
                                                Arquivar
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                            disabled={isSaving}
                            className="min-h-[44px]"
                        >
                            Fechar
                        </Button>
                        <Button
                            type="button"
                            onClick={handleCreate}
                            disabled={isSaving || !preview || preview.items.length === 0}
                            className="min-h-[44px] bg-[#155E4B] hover:bg-[#114D3E] text-white"
                        >
                            {isSaving ? (
                                <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    Salvando...
                                </>
                            ) : (
                                <>
                                    <Plus className="w-4 h-4 mr-2" />
                                    Salvar Protocolo
                                </>
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <AlertDialog open={Boolean(archiveTarget)} onOpenChange={(o) => !o && setArchiveTarget(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Arquivar protocolo personalizado?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Deseja arquivar o protocolo &quot;{archiveTarget?.name}&quot;? Ele deixará de aparecer para novas avaliações, mas todas as avaliações já realizadas permanecem preservadas no prontuário.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isArchiving}>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(e) => {
                                e.preventDefault()
                                handleConfirmArchive()
                            }}
                            disabled={isArchiving}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            {isArchiving ? 'Arquivando...' : 'Sim, arquivar'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}
