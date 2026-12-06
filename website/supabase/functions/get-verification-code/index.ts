import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3';
import { verificationSince, verificationCode, senderMatches } from '../_shared/verificationMail.ts';

const schema = z.object({ senderHint: z.string().trim().min(2).max(80).regex(/^[a-zA-Z0-9@._ -]+$/).optional(), sender_hint: z.string().trim().min(2).max(80).regex(/^[a-zA-Z0-9@._ -]+$/).optional(), since: z.string().datetime({ offset: true }) }).refine((p) => Boolean(p.senderHint || p.sender_hint), 'sender hint is required.');
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
type Part = { mimeType?: string; body?: { data?: string }; parts?: Part[] };
function mailText(part: Part): string {
  const content = part.body?.data;
  let text = '';
  if (content && (!part.mimeType || /text\/(plain|html)/.test(part.mimeType))) {
    const raw = content.replace(/-/g, '+').replace(/_/g, '/');
    text = new TextDecoder().decode(Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)));
  }
  return [text, ...(part.parts || []).map(mailText)].join('\n');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return json({ error: 'Email verification is not configured.' }, 503);
  const client = createClient(url, key);
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!bearer) return json({ error: 'Please sign in.' }, 401);
  const { data: { user }, error: authError } = await client.auth.getUser(bearer);
  if (authError || !user) return json({ error: 'Please sign in again.' }, 401);
  try {
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const hint = parsed.data.senderHint || parsed.data.sender_hint || '';
    const since = verificationSince(parsed.data.since);
    const { data: integration, error } = await client.from('email_integrations').select('access_token, refresh_token, token_expiry, is_connected').eq('user_id', user.id).maybeSingle();
    if (error) return json({ error: 'Your Gmail connection could not be read.' }, 500);
    if (!integration?.is_connected || !integration.refresh_token) return json({ error: 'Gmail is not connected. Reconnect Gmail in Settings.', errorCode: 'gmail_not_connected' }, 409);
    let access = integration.access_token;
    if (!access || Date.parse(integration.token_expiry || '') < Date.now() + 60000 || !integration.token_expiry) {
      const id = Deno.env.get('GOOGLE_CLIENT_ID'), secret = Deno.env.get('GOOGLE_CLIENT_SECRET');
      if (!id || !secret) return json({ error: 'Gmail connection is not configured.' }, 503);
      const refresh = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', signal: AbortSignal.timeout(8000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: integration.refresh_token, grant_type: 'refresh_token' }) });
      if (!refresh.ok) return json({ error: 'Gmail could not refresh your connection. Please reconnect Gmail.', providerStatus: refresh.status }, 409);
      const tokens = await refresh.json();
      if (!tokens.access_token) return json({ error: 'Gmail did not return a valid connection.' }, 502);
      access = tokens.access_token;
      const { error: writeError } = await client.from('email_integrations').update({ access_token: access, token_expiry: new Date(Date.now() + Number(tokens.expires_in || 3600) * 1000).toISOString() }).eq('user_id', user.id);
      if (writeError) return json({ error: 'The refreshed Gmail connection could not be saved.' }, 500);
    }
    const request = async (path: string) => {
      const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, { signal: AbortSignal.timeout(8000), headers: { Authorization: `Bearer ${access}` } });
      if (!res.ok) throw new Error(`Gmail returned ${res.status}.`);
      return res.json();
    };
    const query = new URLSearchParams({ q: `after:${Math.floor(since / 1000)} from:(${hint})`, maxResults: '10' });
    const list = await request(`messages?${query}`);
    for (const candidate of list.messages || []) {
      const message = await request(`messages/${encodeURIComponent(candidate.id)}?format=full`);
      const time = Number(message.internalDate);
      if (time < since || time > Date.now()) continue;
      const from = message.payload?.headers?.find((h: { name: string }) => h.name.toLowerCase() === 'from')?.value || '';
      if (!senderMatches(from, hint)) continue;
      const subject = message.payload?.headers?.find((h: { name: string }) => h.name.toLowerCase() === 'subject')?.value || '';
      const code = verificationCode(`${subject}\n${mailText(message.payload || {})}`);
      if (code) return json({ code, from, received_at: new Date(time).toISOString() });
    }
    return json({ code: null, from: null, received_at: null });
  } catch (error) { return json({ error: error instanceof Error ? error.message : 'The verification email could not be read.' }, 400); }
});