import type { adminClient } from './contact-server.ts'
import { EmailAPIError } from 'npm:@lovable.dev/email-js@0.17.0'
import { sendTemplateEmail } from './transactional-email-templates/send-email.ts'

export function emailStatus(result: { sent: boolean; reason?: string }): 'sent' | 'suppressed' | 'failed' {
  return result.sent ? 'sent' : result.reason === 'recipient_suppressed' ? 'suppressed' : 'failed'
}

export async function sendFeatureEmail(
  client: ReturnType<typeof adminClient>, templateName: string, recipient: string,
  templateData: Record<string, unknown>, idempotencyKey: string,
) {
  let result: { sent: boolean; reason?: string } = { sent: false }
  let errorMessage: string | null = null
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        result = await sendTemplateEmail(templateName, recipient, { templateData, idempotencyKey })
        break
      } catch (error) {
        if (error instanceof EmailAPIError && error.status === 429 && attempt === 0) {
          await new Promise(resolve => setTimeout(resolve, (error.retryAfterSeconds ?? 60) * 1000))
          continue
        }
        throw error
      }
    }
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : String(error)
    result = { sent: false, reason: error instanceof EmailAPIError ? (error.code ?? 'send_failed') : 'send_failed' }
  }
  const { error } = await client.from('email_send_log').insert({
    message_id: null, template_name: templateName, recipient_email: recipient,
    status: emailStatus(result), error_message: errorMessage,
  })
  if (error) console.error('Email audit write failed', { code: error.code, message: error.message })
  return result
}
