export type SuppressionReason = 'bounce' | 'complaint' | 'unsubscribe'
export function suppressionRecord(reason: SuppressionReason) {
  switch (reason) {
    case 'bounce': return { status: 'bounced', message: 'Permanent bounce — email address is invalid or rejected' }
    case 'complaint': return { status: 'complained', message: 'Spam complaint — recipient marked email as spam' }
    case 'unsubscribe': return { status: 'suppressed', message: 'Recipient unsubscribed' }
  }
}
export async function eventLogId(eventId: string) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`email-event:${eventId}`)))
  digest[6] = (digest[6] & 15) | 80
  digest[8] = (digest[8] & 63) | 128
  const hex = Array.from(digest.slice(0, 16), value => value.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`
}
