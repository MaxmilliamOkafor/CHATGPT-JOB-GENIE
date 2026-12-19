import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { profileAnswer, profileIdentityQuestion, secretQuestion, answerCountry } from '../_shared/applicationAnswers.ts';

const schema = z.object({
  questions: z.array(z.object({ id: z.string().min(1).max(200), label: z.string().min(1).max(1000), type: z.string().max(50).optional(), options: z.array(z.string().max(300)).max(100).optional(), required: z.boolean().optional() })).max(100),
  company: z.string().max(300).optional(), jobTitle: z.string().max(300).optional(),
  jobCountry: z.string().max(200).optional(), location: z.string().max(300).optional(), jobLocation: z.string().max(300).optional(), jobDescription: z.string().max(100000).optional(),
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const normal = (s: unknown) => String(s || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ');
serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return json({ error: 'Application answers are not configured.' }, 503);
  const client = createClient(url, key);
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Please sign in.' }, 401);
  const { data: { user }, error: authError } = await client.auth.getUser(token);
  if (authError || !user) return json({ error: 'Please sign in again.' }, 401);
  try {
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const input = parsed.data;
    const { data: profile, error } = await client.from('profiles').select('*').eq('user_id', user.id).single();
    if (error || !profile) return json({ error: 'Your saved profile could not be loaded.' }, 400);
    const country = answerCountry(input.jobCountry || input.jobLocation || input.location);
    const preferences = profile.learned_preferences as Record<string, unknown> | null;
    const saved = Array.isArray(preferences?.screening_answers) ? preferences.screening_answers as Record<string, any>[] : [];
    const answers = input.questions.map((q) => {
      let answer = profileAnswer(q, profile, { company: input.company, country });
      let fromMemory = false;
      // Identity and eligibility never come from old answers. Only explicitly
      // confirmed, exact-in-scope non-legal free-text answers can be reused.
      const factual = /citizen|authori[sz]|sponsor|graduate|employ|reseller|personnel|tax|ethnic|race|hispanic|latin|non.compete|agree|consent|marketing|job.alert/i.test(q.label);
      if (answer === null && !factual && !profileIdentityQuestion(q.label) && !secretQuestion(q.label) && q.type === 'textarea') {
        const memory = saved.find((item) => normal(item.question) === normal(q.label) && item.confirmed_at && !item.review_after && (!item.scope || item.scope === 'Any employer' || normal(item.scope) === normal(input.company)) && !secretQuestion(q.label, item.answer));
        if (memory && typeof memory.answer === 'string') { answer = memory.answer; fromMemory = true; }
      }
      const filled = answer !== null && !secretQuestion(q.label, answer);
      return { id: q.id, answer: filled ? answer : '', selectValue: filled ? answer : '', confidence: filled ? 'high' : 'low', needsReview: !filled, directAnswer: filled && !fromMemory, fromMemory, reasoning: filled ? (fromMemory ? 'Previously confirmed answer for this exact question.' : 'Saved profile or stated application preference.') : 'Not stated in the profile or no exact matching option; left unanswered.' };
    });
    return json({ answers, totalQuestions: answers.length, reviewCount: answers.filter((a) => a.needsReview).length, knockoutRisks: [], reviewRecommendations: answers.filter((a) => a.needsReview).map((a) => `Please answer question ${a.id}.`), memoryStats: { cached: answers.filter((a) => a.fromMemory).length, direct: answers.filter((a) => a.directAnswer).length, generated: 0 } });
  } catch { return json({ error: 'The application questions could not be read.' }, 400); }
});
