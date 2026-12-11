import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { replyInput } from '../_shared/contact-input.ts'
import { adminClient, json } from '../_shared/contact-server.ts'
import { sendFeatureEmail } from '../_shared/feature-email.ts'

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const client = adminClient()
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
    if (!token) return json({ error: 'Unauthorized' }, 401)
    const { data: { user }, error: authError } = await client.auth.getUser(token)
    // Preserve the existing server-verified administrator allowlist.
    if (authError || user?.email !== 'jethrun@comcast.net') return json({ error: 'Forbidden' }, 403)
    const parsed = replyInput.safeParse(await req.json())
    if (!parsed.success) return json({ error: 'Please enter a valid reply.' }, 400)
    const { submissionId, replyId, replyMessage } = parsed.data
    const { data: contact, error } = await client.from('contact_submissions').select('name,email,subject,message').eq('id', submissionId).single()
    if (error || !contact) return json({ error: 'Contact submission not found' }, 404)
    const result = await sendFeatureEmail(client, 'contact-reply', contact.email,
      { name: contact.name, originalMessage: contact.message, subject: contact.subject, replyMessage }, `contact-reply-${submissionId}-${replyId}`)
    return json(result, result.sent || result.reason === 'recipient_suppressed' ? 200 : 502)
  } catch {
    return json({ error: 'Failed to send reply' }, 500)
  }
})
