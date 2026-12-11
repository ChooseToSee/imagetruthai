import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts'
import { suppressionRecord, eventLogId } from '../handle-email-events/event-record.ts'
import { contactInput, feedbackInput, replyInput } from './contact-input.ts'
import { emailStatus } from './feature-email.ts'

Deno.test('bounce preserves legacy stored status and exact message', () => {
  assertEquals(suppressionRecord('bounce'), { status: 'bounced', message: 'Permanent bounce — email address is invalid or rejected' })
})
Deno.test('complaint preserves legacy stored status and exact message', () => {
  assertEquals(suppressionRecord('complaint'), { status: 'complained', message: 'Spam complaint — recipient marked email as spam' })
})
Deno.test('unsubscribe preserves legacy stored status and exact message', () => {
  assertEquals(suppressionRecord('unsubscribe'), { status: 'suppressed', message: 'Recipient unsubscribed' })
})
Deno.test('redelivered events use the same audit row but distinct events do not', async () => {
  const id = await eventLogId('delivery-1')
  assertEquals(await eventLogId('delivery-1'), id)
  assertEquals(await eventLogId('delivery-2') === id, false)
})
Deno.test('send outcomes preserve sent suppressed and failed statuses', () => {
  assertEquals(emailStatus({ sent: true }), 'sent')
  assertEquals(emailStatus({ sent: false, reason: 'recipient_suppressed' }), 'suppressed')
  assertEquals(emailStatus({ sent: false, reason: 'send_failed' }), 'failed')
})
Deno.test('contact and feedback reject invalid input; reply has no browser recipient', () => {
  assertEquals(contactInput.safeParse({ submissionId: crypto.randomUUID(), name: 'Test', email: 'bad', message: 'hello' }).success, false)
  assertEquals(feedbackInput.safeParse({ id: crypto.randomUUID(), name: 'Test', email: 'test@example.com', subject: 'other', message: 'hello' }).success, false)
  const result = replyInput.parse({ submissionId: crypto.randomUUID(), replyId: crypto.randomUUID(), replyMessage: 'Hello', recipient: 'other@example.com' })
  assertEquals('recipient' in result, false)
})
