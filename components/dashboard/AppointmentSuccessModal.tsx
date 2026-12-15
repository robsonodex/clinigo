'use client'

import { useState, useRef } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { toast } from 'sonner'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { CheckCircle2, Share2, Printer, Copy, Download, Check } from 'lucide-react'
import { AppointmentVoucher } from '@/components/shared/appointment-voucher'
import { generateVoucherImage, downloadVoucherImage } from '@/lib/utils/voucher-image-generator'
import { useProfessionalLabel } from '@/lib/hooks/use-professional-label'

interface QRCodeData {
    id: string
    token: string
    image: string // base64 data URL
    url: string
    expires_at: string
}

interface AppointmentData {
    id: string
    patient: { full_name: string; phone?: string; email?: string }
    scheduled_at?: string
    appointment_date?: string
    appointment_time?: string
    doctor: { full_name?: string; user?: { full_name: string } }
    qr_code: QRCodeData | null
    appointment_type?: string // 'online' | 'telemedicina' | 'presencial'
    type?: string // fallback field
    clinic?: { name?: string }
}

interface AppointmentSuccessModalProps {
    isOpen: boolean
    onClose: () => void
    appointment: AppointmentData | null
}

export function AppointmentSuccessModal({ isOpen, onClose, appointment }: AppointmentSuccessModalProps) {
    const profLabel = useProfessionalLabel()
    const [copied, setCopied] = useState(false)
    const [isGenerating, setIsGenerating] = useState(false)
    const voucherRef = useRef<HTMLDivElement>(null)

    if (!appointment) return null

    // Handle different date formats
    const scheduledDate = appointment.scheduled_at ||
        `${appointment.appointment_date}T${appointment.appointment_time}`
    const formattedDate = format(new Date(scheduledDate), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })

    // Handle different doctor name formats
    const doctorName = appointment.doctor.full_name ||
        appointment.doctor.user?.full_name ||
        profLabel.singular

    const doctorDisplay = profLabel.singular === 'Médico' ? `Dr(a). ${doctorName}` : doctorName

    // 1. Share via WhatsApp (with PNG image)
    async function handleShareWhatsApp() {
        if (!appointment.qr_code || !voucherRef.current) {
            toast.error('QR Code não disponível')
            return
        }

        setIsGenerating(true)

        try {
            const imageDataUrl = await generateVoucherImage(voucherRef.current)

            // Convert to blob for sharing
            const blob = await fetch(imageDataUrl).then(r => r.blob())
            const file = new File([blob], `comprovante-${appointment.patient.full_name.replace(/\s+/g, '-').toLowerCase()}.png`, { type: 'image/png' })

            const message =
                `*Agendamento Confirmado*\n\n` +
                `Paciente: ${appointment.patient.full_name}\n` +
                `Data: ${formattedDate}\n` +
                `${profLabel.singular}: ${doctorDisplay}\n\n` +
                `Link de check-in:\n${appointment.qr_code.url}\n\n` +
                `Apresente o comprovante anexado na recepção.`

            // Try native share API
            if (navigator.share && navigator.canShare?.({ files: [file], text: message })) {
                await navigator.share({ files: [file], text: message })
                toast.success('Compartilhado com sucesso!')
            } else {
                // Fallback to WhatsApp Web with patient phone
                const patientPhone = appointment.patient.phone?.replace(/\D/g, '')
                console.log('[DEBUG] Patient phone raw:', appointment.patient.phone)
                console.log('[DEBUG] Patient phone cleaned:', patientPhone)
                const formattedPhone = patientPhone ? (patientPhone.startsWith('55') ? patientPhone : `55${patientPhone}`) : ''
                console.log('[DEBUG] Formatted phone:', formattedPhone)
                const whatsappUrl = formattedPhone
                    ? `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`
                    : `https://wa.me/?text=${encodeURIComponent(message)}`
                console.log('[DEBUG] WhatsApp URL:', whatsappUrl)
                window.open(whatsappUrl, '_blank')
                toast.success(formattedPhone ? 'WhatsApp aberto com o número do paciente!' : 'WhatsApp aberto! Selecione o contato.')
            }
        } catch (error) {
            console.error('Share error:', error)
            toast.error('Erro ao compartilhar')
        } finally {
            setIsGenerating(false)
        }
    }

    // 2. Print Voucher (PNG)
    async function handlePrint() {
        if (!appointment.qr_code || !voucherRef.current) {
            toast.error('QR Code não disponível')
            return
        }

        setIsGenerating(true)

        try {
            const imageDataUrl = await generateVoucherImage(voucherRef.current)

            const printWindow = window.open('', '', 'width=450,height=700')
            if (!printWindow) {
                toast.error('Não foi possível abrir janela de impressão')
                return
            }

            printWindow.document.write(`
                <!DOCTYPE html>
                <html>
                    <head>
                        <meta charset="UTF-8">
                        <title>Comprovante de Agendamento</title>
                        <style>
                            * { margin: 0; padding: 0; box-sizing: border-box; }
                            body {
                                font-family: system-ui, -apple-system, sans-serif;
                                display: flex;
                                justify-content: center;
                                align-items: center;
                                min-height: 100vh;
                                background: white;
                            }
                            img {
                                max-width: 100%;
                                height: auto;
                            }
                            @media print {
                                body { padding: 0; }
                                @page { margin: 1cm; }
                            }
                        </style>
                    </head>
                    <body>
                        <img src="${imageDataUrl}" alt="Comprovante de Agendamento" />
                    </body>
                </html>
            `)

            printWindow.document.close()
            setTimeout(() => {
                printWindow.print()
                printWindow.close()
                setIsGenerating(false)
            }, 500)
        } catch (error) {
            console.error('Print error:', error)
            toast.error('Erro ao imprimir')
            setIsGenerating(false)
        }
    }

    // 3. Copy link
    async function handleCopyLink() {
        if (!appointment.qr_code) {
            toast.error('QR Code não disponível')
            return
        }
        try {
            await navigator.clipboard.writeText(appointment.qr_code.url)
            setCopied(true)
            toast.success('Link copiado!')
            setTimeout(() => setCopied(false), 2000)
        } catch (error) {
            toast.error('Erro ao copiar link')
        }
    }

    // 4. Download Voucher (PNG)
    async function handleDownloadQR() {
        if (!appointment.qr_code || !voucherRef.current) {
            toast.error('QR Code não disponível')
            return
        }

        setIsGenerating(true)

        try {
            const imageDataUrl = await generateVoucherImage(voucherRef.current)
            downloadVoucherImage(
                imageDataUrl,
                `comprovante-${appointment.patient.full_name.replace(/\s+/g, '-').toLowerCase()}.png`
            )
            toast.success('Comprovante baixado!')
        } catch (error) {
            console.error('Download error:', error)
            toast.error('Erro ao baixar comprovante')
        } finally {
            setIsGenerating(false)
        }
    }

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-md rounded-xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base font-semibold text-primary">
                        <CheckCircle2 className="h-5 w-5 shrink-0" />
                        Agendamento Confirmado
                    </DialogTitle>
                    <div className="space-y-1 text-left text-xs text-muted-foreground pt-1">
                        <p><span className="font-medium text-foreground">Paciente:</span> {appointment.patient.full_name}</p>
                        <p className="tabular-nums"><span className="font-medium text-foreground">Data:</span> {formattedDate}</p>
                        <p><span className="font-medium text-foreground">{profLabel.singular}:</span> {doctorDisplay}</p>
                    </div>
                </DialogHeader>

                {/* QR CODE — Cartão editorial neutro sem gradiente */}
                {appointment.qr_code ? (
                    <div className="flex flex-col items-center gap-3.5 py-5 px-4 bg-muted/35 rounded-xl border border-border">
                        <p className="text-xs font-medium text-foreground">QR Code para Check-in</p>
                        <div className="bg-card p-3 rounded-lg border border-border">
                            <img
                                src={appointment.qr_code.image}
                                alt="QR Code Check-in"
                                className="w-52 h-52"
                            />
                        </div>
                        <p className="text-xs text-muted-foreground max-w-[280px] text-center">
                            Apresente este código na recepção para realizar o check-in.
                        </p>
                    </div>
                ) : (
                    <div className="flex flex-col items-center gap-2 py-5 px-4 bg-amber-50/70 rounded-xl border border-amber-200">
                        <p className="text-xs font-semibold text-amber-900">QR Code indisponível</p>
                        <p className="text-xs text-amber-800 max-w-[280px] text-center">
                            O agendamento foi criado com sucesso, mas o QR Code não pôde ser gerado.
                        </p>
                    </div>
                )}

                {/* 4 ACTION BUTTONS - Only show if QR code exists */}
                {appointment.qr_code && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                        <Button
                            onClick={handleShareWhatsApp}
                            variant="outline"
                            size="sm"
                            disabled={isGenerating}
                            className="h-9 rounded-md text-xs font-medium shadow-none"
                        >
                            <Share2 className="h-3.5 w-3.5 mr-1.5 text-primary" />
                            {isGenerating ? 'Gerando...' : 'WhatsApp'}
                        </Button>

                        <Button
                            onClick={handlePrint}
                            variant="outline"
                            size="sm"
                            disabled={isGenerating}
                            className="h-9 rounded-md text-xs font-medium shadow-none"
                        >
                            <Printer className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
                            {isGenerating ? 'Gerando...' : 'Imprimir'}
                        </Button>

                        <Button
                            onClick={handleCopyLink}
                            variant="outline"
                            size="sm"
                            disabled={isGenerating}
                            className="h-9 rounded-md text-xs font-medium shadow-none"
                        >
                            {copied ? <Check className="h-3.5 w-3.5 mr-1.5 text-primary" /> : <Copy className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />}
                            {copied ? 'Copiado' : 'Copiar Link'}
                        </Button>

                        <Button
                            onClick={handleDownloadQR}
                            variant="outline"
                            size="sm"
                            disabled={isGenerating}
                            className="h-9 rounded-md text-xs font-medium shadow-none"
                        >
                            <Download className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
                            {isGenerating ? 'Gerando...' : 'Baixar QR'}
                        </Button>
                    </div>
                )}

                <DialogFooter>
                    <Button
                        onClick={onClose}
                        className="w-full h-9 bg-primary hover:bg-primary/90 text-primary-foreground rounded-md text-xs font-medium shadow-none"
                        disabled={isGenerating}
                    >
                        Fechar
                    </Button>
                </DialogFooter>
            </DialogContent>

            {/* Hidden voucher component for PNG generation */}
            {appointment.qr_code && (
                <div className="fixed -left-[9999px] -top-[9999px] pointer-events-none">
                    <AppointmentVoucher
                        ref={voucherRef}
                        patientName={appointment.patient.full_name}
                        appointmentDate={format(new Date(scheduledDate), 'dd/MM/yyyy', { locale: ptBR })}
                        appointmentTime={format(new Date(scheduledDate), 'HH:mm', { locale: ptBR })}
                        doctorName={doctorName}
                        qrCodeImage={appointment.qr_code.image}
                        appointmentType={(appointment as any).appointment_type || (appointment as any).type || 'presencial'}
                    />
                </div>
            )}
        </Dialog>
    )
}
