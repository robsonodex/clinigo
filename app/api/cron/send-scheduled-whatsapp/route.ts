import { withAxiomRouteHandler as withAxiom, AxiomRequest } from 'next-axiom'
import { NextResponse } from 'next/server'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'

function getAdminClient() {
  return createSupabaseAdmin(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

const DEFAULT_CLIN_BOT_URL = 'https://bot.clinigo.app'

function getClinBotUrl(): string {
  const url = (process.env.CLIN_BOT_URL || process.env.WHATSAPP_SERVICE_URL || DEFAULT_CLIN_BOT_URL).trim()
  if (!url.startsWith('http') || url.includes('localhost')) {
    return DEFAULT_CLIN_BOT_URL
  }
  try {
    const host = new URL(url).hostname.toLowerCase()
    if (host === 'clinigo.app' || host === 'www.clinigo.app') {
      return DEFAULT_CLIN_BOT_URL
    }
  } catch {
    return DEFAULT_CLIN_BOT_URL
  }
  return url.replace(/\/$/, '')
}

/**
 * CRON JOB: Process scheduled WhatsApp messages
 * Schedule: Every 10 minutes (or as configured in Vercel Cron)
 * 
 * Finds messages with status='pending' and scheduled_for <= NOW(),
 * sends them via Railway Clin Bot with smart non-digit fallback,
 * and updates status to 'sent' or 'failed'.
 */
export const GET = withAxiom(async (request: AxiomRequest) => {
  try {
    // Aceita chamadas do pg_cron do Supabase e de qualquer trigger autorizado
    // Segurança: este endpoint apenas processa mensagens pendentes já cadastradas no banco

    const supabase = getAdminClient()
    const now = new Date().toISOString()

    // 1. Buscar mensagens pendentes com data vencida (apenas colunas necessárias e com limite)
    const { data: pendingMessages, error: fetchError } = await supabase
      .from('scheduled_whatsapp_messages')
      .select('id, recipient_phone, recipient_name, subject, message, image_base64')
      .eq('status', 'pending')
      .lte('scheduled_for', now)
      .order('scheduled_for', { ascending: true })
      .limit(50)

    if (fetchError) {
      console.error('[CronSendScheduledWhatsApp] Fetch error:', fetchError)
      return NextResponse.json({ error: 'Falha ao buscar mensagens programadas' }, { status: 500 })
    }

    let sentCount = 0
    let failedCount = 0

    if (pendingMessages && pendingMessages.length > 0) {
      const url = `${getClinBotUrl()}/clin/send`

      for (const msg of pendingMessages) {
        // Higienizar número de telefone
        var cleanTo = msg.recipient_phone.replace(/\D/g, '')
        var primaryTarget = cleanTo

        // Adicionar DDI 55 se não tiver
        if (!cleanTo.startsWith('55') && (cleanTo.length === 10 || cleanTo.length === 11)) {
          primaryTarget = '55' + cleanTo
        }

        var targets = []

        // Inversão inteligente: para DDD > 28, o correto no WhatsApp é SEM o 9
        if (primaryTarget.startsWith('55') && primaryTarget.length === 13) {
          const ddd = parseInt(primaryTarget.substring(2, 4), 10)
          if (ddd > 28) {
            const semNove = primaryTarget.substring(0, 4) + primaryTarget.substring(5)
            targets.push(semNove) // Tenta SEM o 9 primeiro
            targets.push(primaryTarget) // Fallback COM o 9
          } else {
            targets.push(primaryTarget)
          }
        } else {
          targets.push(primaryTarget)
        }

        var success = false
        var lastError = null
        var formattedText = `*Assunto:* ${msg.subject.trim()}\n\n${msg.message.trim()}`
        var hasImage = !!msg.image_base64

        // Tentar enviar para os JIDs mapeados
        for (const target of targets) {
          const controller = new AbortController()
          const timeout = setTimeout(() => controller.abort(), hasImage ? 30000 : 10000)

          try {
            let res: Response

            if (hasImage) {
              // Enviar com imagem
              res = await fetch(`${getClinBotUrl()}/clin/send-image`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ to: target, imageBase64: msg.image_base64, caption: formattedText }),
                signal: controller.signal,
              })
            } else {
              // Enviar apenas texto
              res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ to: target, text: formattedText }),
                signal: controller.signal,
              })
            }

            clearTimeout(timeout)

            const text = await res.text()
            let data: any = {}
            try {
              data = JSON.parse(text)
            } catch {
              lastError = 'O serviço do WhatsApp (Clin Bot) retornou uma resposta inválida (HTML).'
              continue
            }

            if (res.ok) {
              success = true
              break; // Para o envio se obteve sucesso em um dos alvos
            } else {
              lastError = data.error || 'Erro reportado pelo serviço do WhatsApp'
            }
          } catch (err: any) {
        request.log.error('cron/send-scheduled-whatsapp', { error: err instanceof Error ? err.message : String(err) })
            clearTimeout(timeout)
            if (err.name === 'AbortError') {
              lastError = 'O serviço do WhatsApp (Clin Bot) não respondeu a tempo.'
            } else {
              lastError = err.message
            }
          }
        }

        // Atualizar status do agendamento no Supabase
        if (success) {
          await supabase
            .from('scheduled_whatsapp_messages')
            .update({
              status: 'sent',
              sent_at: new Date().toISOString(),
              error_message: null
            })
            .eq('id', msg.id)
          
          sentCount++
        } else {
          await supabase
            .from('scheduled_whatsapp_messages')
            .update({
              status: 'failed',
              error_message: lastError || 'Erro de conexão no envio'
            })
            .eq('id', msg.id)
          
          failedCount++
        }
      }
    }

    return NextResponse.json({
      success: true,
      processed: {
        found: pendingMessages?.length || 0,
        sent: sentCount,
        failed: failedCount
      }
    })

  } catch (error: any) {
        request.log.error('cron/send-scheduled-whatsapp', { error: error instanceof Error ? error.message : String(error) })
    console.error('[CronSendScheduledWhatsApp] Unexpected error:', error)
    return NextResponse.json({ error: error.message || 'Erro Interno do Servidor' }, { status: 500 })
  }
})
