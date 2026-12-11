import { createEmailWebhookHandler } from 'npm:@lovable.dev/email-js@0.17.0'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { eventLogId, suppressionRecord, type SuppressionReason } from './event-record.ts'

async function recordEvent(event: { event_id: string; data: { recipient: string; message_id?: string } }, reason: SuppressionReason) {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) throw new Error('Server configuration error')
  const client = createClient(url, key)
  const email = event.data.recipient.toLowerCase()
  const { error: suppressionError } = await client.from('suppressed_emails').upsert(
    { email, reason, metadata: null }, { onConflict: 'email' })
  if (suppressionError) {
    console.error('Email event write failed', { event_id: event.event_id, code: suppressionError.code, message: suppressionError.message })
    throw suppressionError
  }
  const record = suppressionRecord(reason)
  const { error: logError } = await client.from('email_send_log').upsert({
    id: await eventLogId(event.event_id), message_id: event.data.message_id ?? null,
    template_name: 'system', recipient_email: email, status: record.status,
    error_message: record.message, metadata: null,
  }, { onConflict: 'id', ignoreDuplicates: true })
  if (logError) {
    console.error('Email event audit failed', { event_id: event.event_id, code: logError.code, message: logError.message })
    throw logError
  }
}
const apiKey = Deno.env.get('LOVABLE_API_KEY')
if (!apiKey) throw new Error('Email service is not configured')

const handler = createEmailWebhookHandler({
  apiKey,
  on: {
    // Retained tables are informational; managed delivery enforces suppression.
    // Throw on failure so the delivery is retried.
    'email.bounced': async (event) => {
      await recordEvent(event, 'bounce')
    },
    'email.complaint': async (event) => {
      await recordEvent(event, 'complaint')
    },
    'email.unsubscribed': async (event) => {
      await recordEvent(event, 'unsubscribe')
    },
  },
})

Deno.serve((req) => handler(req))
