import { getEmailUnsubscribe, setEmailUnsubscribe } from 'npm:@lovable.dev/email-js@0.17.0'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { z } from 'npm:zod@3.25.76'
import { adminClient, json } from '../_shared/contact-server.ts'

// Compatibility for links already sent; new emails use Lovable's hosted page.
const input = z.object({ token: z.string().regex(/^[0-9a-f]{64}$/) })
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'GET' && req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const parsed = input.safeParse(req.method === 'GET' ? { token: new URL(req.url).searchParams.get('token') } : await req.json())
    if (!parsed.success) return json({ error: 'Invalid link' }, 400)
    const client = adminClient()
    const { data: record, error } = await client.from('email_unsubscribe_tokens').select('email,used_at').eq('token', parsed.data.token).maybeSingle()
    if (error) throw error
    if (!record) return json({ error: 'Invalid or expired link' }, 404)
    const apiKey = Deno.env.get('LOVABLE_API_KEY')
    if (!apiKey) throw new Error('Email service unavailable')
    const address = { recipient: record.email, domain: 'notify.imagetruthai.com' }
    if (req.method === 'GET') {
      const state = await getEmailUnsubscribe(address, { apiKey })
      return json(state.subscribed ? { valid: true } : { valid: false, reason: 'already_unsubscribed' })
    }
    await setEmailUnsubscribe({ ...address, subscribed: false }, { apiKey })
    const { error: updateError } = await client.from('email_unsubscribe_tokens').update({ used_at: new Date().toISOString() }).eq('token', parsed.data.token)
    if (updateError) console.error('Legacy link audit failed', { code: updateError.code, message: updateError.message })
    return json({ success: true })
  } catch {
    return json({ error: 'Could not update email preferences. Please try again later.' }, 500)
  }
})
