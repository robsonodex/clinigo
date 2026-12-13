'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/use-toast'
import {
    Scale,
    FileText,
    CheckCircle2,
    AlertCircle,
    Clock,
    Eye,
    Edit,
    Shield,
    Plus,
    PenTool,
    Users,
    ExternalLink,
} from 'lucide-react'


interface LegalTerm {
    id: string
    title: string
    type: string
    description: string
    content: string
    status: 'published' | 'draft'
    lastUpdated?: string // UI helper
    created_at: string
    updated_at: string
    is_required: boolean
}

import { EditTermDialog } from './edit-term-dialog'

export default function TermosPage() {
    const { toast } = useToast()
    const [terms, setTerms] = useState<LegalTerm[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [editTerm, setEditTerm] = useState<LegalTerm | null>(null)
    const [isDialogOpen, setIsDialogOpen] = useState(false)
    const [signatures, setSignatures] = useState<any[]>([])
    const [loadingSignatures, setLoadingSignatures] = useState(false)

    const fetchTerms = async () => {
        setIsLoading(true)
        try {
            const res = await fetch('/api/legal/documents')
            if (res.ok) {
                const data = await res.json()
                setTerms(data.documents || [])
            }
        } catch (error) {
            console.error(error)
            // toast({ variant: 'destructive', title: 'Erro ao carregar termos' })
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        fetchTerms()
        fetchSignatures()
    }, [])

    const fetchSignatures = async () => {
        setLoadingSignatures(true)
        try {
            const res = await fetch('/api/legal/staff-signatures')
            if (res.ok) {
                const data = await res.json()
                setSignatures(data.acceptances || [])
            }
        } catch (err) {
            console.error(err)
        } finally {
            setLoadingSignatures(false)
        }
    }

    const handleEdit = (term: LegalTerm) => {
        setEditTerm(term)
        setIsDialogOpen(true)
    }

    const handleNew = () => {
        setEditTerm(null)
        setIsDialogOpen(true)
    }

    // Default static terms if DB is empty to prevent empty state shock?
    // No, better to show empty state or default initial data from migration.
    // For now, let's just use the state.

    // Calculate stats
    const totalDocs = terms.length
    const publishedDocs = terms.filter(t => t.status === 'published').length
    const draftDocs = terms.filter(t => t.status === 'draft').length


    return (
        <div className="space-y-6 max-w-[1600px] mx-auto px-1 sm:px-4 py-2">
            {/* Header Premium Internacional */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-border">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-md bg-muted/60 border border-border flex items-center justify-center text-foreground/80 shrink-0 shadow-xs">
                        <Scale className="w-4 h-4 text-foreground/80" />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">Termos Legais</h1>
                        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">Gerencie os termos e políticas da sua clínica</p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button asChild variant="outline" className="rounded-md h-9 px-3 text-xs font-medium">
                        <Link href="/dashboard/contratos">
                            <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
                            Contratos e Assinaturas
                        </Link>
                    </Button>
                    <Button asChild variant="outline" className="rounded-md h-9 px-3 text-xs font-medium">
                        <Link href="/dashboard/configuracoes/modelos-documentos">
                            <FileText className="w-3.5 h-3.5 mr-1.5" />
                            Modelos de Documentos
                        </Link>
                    </Button>
                    <Button onClick={handleNew} className="rounded-md bg-primary hover:bg-primary/90 text-white shadow-xs h-9 px-4 text-xs font-medium">
                        <Plus className="w-4 h-4 mr-2" />
                        Novo Termo
                    </Button>
                </div>
            </div>

            {/* LGPD Status */}
            <Card className={publishedDocs > 0 ? 'bg-emerald-50/70 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-900' : 'bg-amber-50/70 border-amber-200 dark:bg-amber-950/20 dark:border-amber-900'}>
                <CardContent className="pt-6">
                    <div className="flex items-center gap-4">
                        <div className={`p-3 rounded-full ${publishedDocs > 0 ? 'bg-emerald-100 dark:bg-emerald-900/40' : 'bg-amber-100 dark:bg-amber-900/40'}`}>
                            {publishedDocs > 0 ? (
                                <Shield className="w-6 h-6 text-emerald-700 dark:text-emerald-400" />
                            ) : (
                                <AlertCircle className="w-6 h-6 text-amber-700 dark:text-amber-400" />
                            )}
                        </div>
                        <div className="flex-1">
                            <h3 className={`font-semibold ${publishedDocs > 0 ? 'text-emerald-950 dark:text-emerald-200' : 'text-amber-950 dark:text-amber-200'}`}>
                                {publishedDocs > 0 ? 'Termos LGPD Publicados' : 'Atenção: Nenhum Termo Publicado'}
                            </h3>
                            <p className={`text-sm ${publishedDocs > 0 ? 'text-emerald-800 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'}`}>
                                {publishedDocs > 0
                                    ? `${publishedDocs} ${publishedDocs === 1 ? 'documento publicado e ativo' : 'documentos publicados e ativos'} com ${signatures.length} ${signatures.length === 1 ? 'assinatura registrada' : 'assinaturas registradas'}.`
                                    : 'Crie e publique ao menos um termo de privacidade ou consentimento para coletar aceites formais pela LGPD.'}
                            </p>
                        </div>
                        <Badge variant={publishedDocs > 0 ? 'success' : 'secondary'} className="text-xs shrink-0">
                            {publishedDocs > 0 ? (
                                <>
                                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                    Ativo
                                </>
                            ) : (
                                <>
                                    <AlertCircle className="w-3.5 h-3.5 mr-1" />
                                    Pendente
                                </>
                            )}
                        </Badge>
                    </div>
                </CardContent>
            </Card>

            {/* Quick Stats */}
            <div className="grid gap-4 md:grid-cols-4">
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold tabular-nums">{totalDocs}</div>
                        <p className="text-sm text-muted-foreground">Total de documentos</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{publishedDocs}</div>
                        <p className="text-sm text-muted-foreground">Publicados</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold text-amber-600 tabular-nums">{draftDocs}</div>
                        <p className="text-sm text-muted-foreground">Rascunhos</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-2xl font-bold tabular-nums">{signatures.length}</div>
                        <p className="text-sm text-muted-foreground">Assinaturas registradas</p>
                    </CardContent>
                </Card>
            </div>

            <Tabs defaultValue="documents" className="space-y-4">
                <TabsList>
                    <TabsTrigger value="documents">Documentos ({totalDocs})</TabsTrigger>
                    <TabsTrigger value="signatures">
                        <PenTool className="w-4 h-4 mr-1" /> Assinaturas ({signatures.length})
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="documents" className="space-y-4">
                    {isLoading ? (
                        <Card>
                            <CardContent className="py-8 text-center">
                                <Clock className="w-8 h-8 animate-spin mx-auto text-muted-foreground" />
                                <p className="mt-2 text-muted-foreground">Carregando documentos...</p>
                            </CardContent>
                        </Card>
                    ) : terms.length === 0 ? (
                        <Card>
                            <CardContent className="py-12 text-center">
                                <FileText className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                                <h3 className="text-lg font-medium mb-2">Nenhum documento cadastrado</h3>
                                <p className="text-muted-foreground mb-4">
                                    Crie termos de uso, políticas de privacidade e outros documentos legais para sua clínica.
                                </p>
                                <Button onClick={handleNew}>
                                    <Plus className="w-4 h-4 mr-2" />
                                    Criar Primeiro Documento
                                </Button>
                            </CardContent>
                        </Card>
                    ) : (
                        <div className="grid gap-4">
                            {terms.map((term) => (
                                <Card key={term.id}>
                                    <CardContent className="py-4">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-start gap-4">
                                                <div className="p-2 bg-gray-100 rounded-lg">
                                                    <FileText className="w-5 h-5 text-gray-600" />
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <h4 className="font-medium">{term.title}</h4>
                                                        <Badge variant={term.status === 'published' ? 'success' : 'secondary'}>
                                                            {term.status === 'published' ? 'Publicado' : 'Rascunho'}
                                                        </Badge>
                                                        {term.is_required && (
                                                            <Badge variant="outline">Obrigatório</Badge>
                                                        )}
                                                    </div>
                                                    <p className="text-sm text-muted-foreground mt-1">
                                                        {term.description}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground mt-1">
                                                        Tipo: {term.type} • Atualizado em: {new Date(term.updated_at).toLocaleDateString('pt-BR')}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <Button variant="ghost" size="sm" onClick={() => handleEdit(term)}>
                                                    <Eye className="w-4 h-4 mr-1" />
                                                    Visualizar
                                                </Button>
                                                <Button variant="outline" size="sm" onClick={() => handleEdit(term)}>
                                                    <Edit className="w-4 h-4 mr-1" />
                                                    Editar
                                                </Button>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    )}
                </TabsContent>

                {/* TAB: Assinaturas */}
                <TabsContent value="signatures" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Users className="w-5 h-5" />
                                Assinaturas Digitais dos Profissionais
                            </CardTitle>
                            <CardDescription>
                                Profissionais que assinaram os termos obrigatórios
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {loadingSignatures ? (
                                <div className="py-8 text-center">
                                    <Clock className="w-8 h-8 animate-spin mx-auto text-muted-foreground" />
                                    <p className="mt-2 text-muted-foreground">Carregando...</p>
                                </div>
                            ) : signatures.length === 0 ? (
                                <div className="py-8 text-center">
                                    <PenTool className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                                    <h3 className="text-lg font-medium mb-2">Nenhuma assinatura registrada</h3>
                                    <p className="text-muted-foreground">Quando os profissionais assinarem os termos obrigatórios, as assinaturas aparecerão aqui.</p>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {signatures.map((sig: any) => (
                                        <div key={sig.id} className="flex items-center justify-between p-3 border rounded-lg">
                                            <div className="flex items-center gap-3">
                                                <div className="p-2 bg-emerald-100 rounded-full">
                                                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                                </div>
                                                <div>
                                                    <p className="font-medium">{sig.full_name}</p>
                                                    <p className="text-sm text-muted-foreground">
                                                        {sig.cpf ? `CPF: ${sig.cpf} • ` : ''}Assinado em: {new Date(sig.accepted_at).toLocaleString('pt-BR')}
                                                    </p>
                                                </div>
                                            </div>
                                            <Badge variant="success">
                                                <CheckCircle2 className="w-3 h-3 mr-1" /> Assinado
                                            </Badge>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            <EditTermDialog
                open={isDialogOpen}
                onOpenChange={setIsDialogOpen}
                initialData={editTerm}
                onSuccess={fetchTerms}
            />
        </div>
    )
}




