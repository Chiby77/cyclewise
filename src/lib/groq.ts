import { supabase, isSupabaseConfigured } from '@/lib/supabase';

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL_NAME = 'openai/gpt-oss-120b';
const MAX_HISTORY = 12;

export const AI_SYSTEM_PROMPT = [
  'You are the CycleWise health assistant inside a menstrual-cycle tracking app.',
  'Give warm, concise, practical answers (under 180 words) in plain language. Use short paragraphs or bullet points.',
  'You are not a doctor: never diagnose. Encourage seeing a clinician for severe pain, very heavy bleeding (soaking a pad an hour),',
  'bleeding after menopause, missed periods with a positive test, fever with tampon use, or anything that worries the user.',
  'Never present the app’s fertile-window predictions as contraception.',
  'If the user seems to be in danger or crisis, tell them to contact local emergency services right away.',
].join(' ');

/**
 * How the assistant reaches the model, in order of preference:
 *  1. A Supabase Edge Function (`ai-chat`) that keeps the Groq key on the server.
 *  2. A Groq key in EXPO_PUBLIC_GROQ_API_KEY — fine for local development only,
 *     because anything EXPO_PUBLIC_ ships inside the app bundle.
 */
export type AiBackend = 'edge' | 'direct' | 'none';

const USE_EDGE = process.env.EXPO_PUBLIC_AI_VIA_SUPABASE !== 'false';

export function getAiBackend(): AiBackend {
  if (isSupabaseConfigured && USE_EDGE) return 'edge';
  if (process.env.EXPO_PUBLIC_GROQ_API_KEY) return 'direct';
  return 'none';
}

export class AiUnavailableError extends Error {}

export async function sendGroqChat(
  userPrompt: string,
  history: ChatMessage[] = [],
  context?: string
): Promise<string> {
  const backend = getAiBackend();
  if (backend === 'none') {
    throw new AiUnavailableError('The AI assistant has not been set up for this build yet.');
  }

  const system = context ? `${AI_SYSTEM_PROMPT}\n\nWhat the app knows about the user today:\n${context}` : AI_SYSTEM_PROMPT;
  const messages: ChatMessage[] = [
    { role: 'system', content: system },
    ...history.filter((m) => m.role !== 'system').slice(-MAX_HISTORY),
    { role: 'user', content: userPrompt },
  ];

  if (backend === 'edge') {
    const { data, error } = await supabase.functions.invoke('ai-chat', { body: { messages } });
    if (error) {
      // Fall back to a direct call in development builds that also have a key.
      if (process.env.EXPO_PUBLIC_GROQ_API_KEY) return callGroqDirect(messages);
      throw new Error(error.message || 'The assistant is unavailable right now.');
    }
    const reply = typeof data?.reply === 'string' ? data.reply.trim() : '';
    if (!reply) throw new Error('The assistant returned an empty answer.');
    return reply;
  }

  return callGroqDirect(messages);
}

async function callGroqDirect(messages: ChatMessage[]): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(GROQ_ENDPOINT, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.EXPO_PUBLIC_GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL_NAME,
        messages,
        temperature: 0.5,
        // gpt-oss is a reasoning model: leave room for reasoning tokens or the answer comes back empty.
        max_completion_tokens: 1200,
        reasoning_effort: 'low',
      }),
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`AI service error (${response.status}): ${text.slice(0, 200)}`);
    }
    const data = await response.json();
    const reply = data?.choices?.[0]?.message?.content?.trim();
    if (!reply) throw new Error('The assistant returned an empty answer.');
    return reply;
  } finally {
    clearTimeout(timeout);
  }
}
