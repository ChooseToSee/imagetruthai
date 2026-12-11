import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}
export function adminClient() {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) throw new Error('Server configuration error')
  return createClient(url, key)
}
// Use the existing submissions table, not an email queue or new rate-limit table.
export async function acceptSubmission(client: ReturnType<typeof adminClient>, record: {
  id: string; name: string; email: string; subject: string; message: string;
}) {
  const { count, error: countError } = await client.from('contact_submissions')
    .select('id', { count: 'exact', head: true }).gte('created_at', new Date(Date.now() - 3600000).toISOString())
  if (countError) throw countError
  if ((count ?? 0) >= 100) return 'limited'
  const { count: recipientCount, error: recipientError } = await client.from('contact_submissions')
    .select('id', { count: 'exact', head: true }).ilike('email', record.email.replaceAll('%', '\\%').replaceAll('_', '\\_'))
    .gte('created_at', new Date(Date.now() - 3600000).toISOString())
  if (recipientError) throw recipientError
  if ((recipientCount ?? 0) >= 3) return 'limited'
  const { error } = await client.from('contact_submissions').insert(record)
  if (error) throw error
  return 'accepted'
}
