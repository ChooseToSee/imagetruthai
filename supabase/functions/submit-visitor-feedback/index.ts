import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { feedbackInput } from '../_shared/contact-input.ts'
import { adminClient, acceptSubmission, json } from '../_shared/contact-server.ts'
import { sendFeatureEmail } from '../_shared/feature-email.ts'

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const parsed = feedbackInput.safeParse(await req.json())
    if (!parsed.success) return json({ error: 'Please enter valid feedback.' }, 400)
    const client = adminClient()
    if (await acceptSubmission(client, parsed.data) === 'limited') return json({ error: 'Please try again later.' }, 429)
    const { id, ...data } = parsed.data
    const email = await sendFeatureEmail(client, 'contact-notification', 'support@imagetruthai.com', data, `feedback-notify-${id}`)
    return json({ success: true, email })
  } catch {
    return json({ error: 'Failed to save feedback. Please try again.' }, 500)
  }
})
