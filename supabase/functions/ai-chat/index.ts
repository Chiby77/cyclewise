// Supabase Edge Function: proxies CycleWise chat requests to Groq so the API key
// never ships inside the mobile app.
//
// Deploy:
//   supabase secrets set GROQ_API_KEY=gsk_...
//   supabase functions deploy ai-chat
//
// Only signed-in users can call it (Supabase verifies the JWT by default).

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = Deno.env.get('GROQ_MODEL') ?? 'openai/gpt-oss-120b';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type Msg = { role: 'system' | 'user' | 'assistant'; content: string };

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const apiKey = Deno.env.get('GROQ_API_KEY');
    if (!apiKey || apiKey === 'placeholder') return json({ error: 'GROQ_API_KEY is not set' }, 500);

    const body = await req.json().catch(() => null);
    const messages: Msg[] = Array.isArray(body?.messages) ? body.messages : [];
    const clean = messages
      .filter((m) => m && ['system', 'user', 'assistant'].includes(m.role) && typeof m.content === 'string')
      .slice(-14)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
    if (!clean.length) return json({ error: 'No messages' }, 400);

    const res = await fetch(GROQ_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: MODEL,
        messages: clean,
        temperature: 0.5,
        max_completion_tokens: 1200,
        reasoning_effort: 'low',
      }),
    });
    if (!res.ok) return json({ error: `Upstream error ${res.status}` }, 502);
    const data = await res.json();
    const reply = data?.choices?.[0]?.message?.content ?? '';
    return json({ reply });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
