import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { contactInput } from '../_shared/contact-input.ts'
import { adminClient, acceptSubmission, json } from '../_shared/contact-server.ts'
import { sendFeatureEmail } from '../_shared/feature-email.ts'

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const parsed = contactInput.safeParse(await req.json())
    if (!parsed.success) return json({ error: 'Please check your contact details and message.' }, 400)
    const { submissionId, ...data } = parsed.data
    const client = adminClient()
    if (await acceptSubmission(client, { id: submissionId, ...data }) === 'limited') {
      return json({ error: 'Too many messages. Please try again later or email support@imagetruthai.com.' }, 429)
    }
    const notifications = ['jethrun@comcast.net', 'imagetruthai.test@proton.me', 'jason.thrun@colliers.com']
    // Preserve the existing template override: all three notifications go to support.
    const emails = await Promise.all([
      sendFeatureEmail(client, 'contact-confirmation', data.email, { name: data.name, message: data.message }, `contact-confirm-${submissionId}`),
      ...notifications.map((_, index) => sendFeatureEmail(client, 'contact-notification', 'support@imagetruthai.com',
        { ...data, subject: data.subject || 'No subject' }, `contact-notify-${submissionId}-${index}`)),
    ])
    return json({ success: true, emails })
  } catch (error) {
    console.error('Contact submission failed', { message: error instanceof Error ? error.message : 'Unknown error' })
    return json({ error: 'Failed to save your message. Please try again.' }, 500)
  }
})
