import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { GeneratedWorkout } from './plan';
import { SYSTEM, historyContext } from './prompts';
import type { Exercise, Settings, Workout } from './types';

// Server-side refusal fallback: if the model declines, the API reruns the request on a fallback model.
const FALLBACK = { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const };

function client(s: Settings) {
  if (!s.anthropicKey) throw new Error('Add your Anthropic API key in Settings to use the coach.');
  // The key is the user's own and lives only on their device.
  return new Anthropic({ apiKey: s.anthropicKey, dangerouslyAllowBrowser: true });
}

export function friendlyError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'Your Anthropic API key was rejected. Check it in Settings.';
  if (e instanceof Anthropic.RateLimitError) return 'Rate limited by the API. Try again in a minute.';
  if (e instanceof Anthropic.APIConnectionError) return "Couldn't reach the Claude API. Are you online?";
  if (e instanceof Anthropic.APIError) return `Claude API error${e.status ? ` (${e.status})` : ''}: ${e.message}`;
  return (e as Error)?.message ?? String(e);
}

export { describeWorkout, historyContext } from './prompts';
export type { GeneratedWorkout } from './plan';

// ---------- generate a workout ----------

export async function generateWorkout(
  request: string,
  ctx: { workouts: Workout[]; exercises: Exercise[]; settings: Settings },
): Promise<GeneratedWorkout> {
  const s = ctx.settings;
  const exMap = new Map(ctx.exercises.map((e) => [e.id, e]));
  const library = ctx.exercises.map((e) => `${e.name} (${e.kind})`).join(', ');
  const res = await client(s).beta.messages.parse({
    model: s.model,
    max_tokens: 16000,
    ...FALLBACK,
    output_config: { effort: 'medium', format: betaZodOutputFormat(GeneratedWorkout) },
    system: SYSTEM,
    messages: [
      {
        role: 'user',
        content: `Build a workout for this request: "${request}"

Units: weight in ${s.weightUnit}, distance in ${s.distanceUnit}.
Prefer exercises from this library (use the exact names): ${library}
Base loads on my recent history where it exists; otherwise pick sensible starting loads.

My training history:
${historyContext(ctx.workouts, exMap, s, 12)}`,
      },
    ],
  });
  if (res.stop_reason === 'refusal') throw new Error('The coach declined that request.');
  if (!res.parsed_output) throw new Error("The coach's answer couldn't be read. Try again.");
  return res.parsed_output;
}

// ---------- chat / review (streaming) ----------

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export async function streamChat(
  messages: ChatMessage[],
  context: string,
  settings: Settings,
  onText: (full: string) => void,
  opts: { effort?: 'low' | 'medium' | 'high'; signal?: AbortSignal } = {},
): Promise<string> {
  const stream = client(settings).beta.messages.stream(
    {
      model: settings.model,
      max_tokens: 64000,
      ...FALLBACK,
      output_config: { effort: opts.effort ?? 'medium' },
      system: `${SYSTEM}\n\nWhat the app knows about the user:\n${context}`,
      messages,
    },
    { signal: opts.signal },
  );
  let text = '';
  stream.on('text', (delta) => {
    text += delta;
    onText(text);
  });
  const final = await stream.finalMessage();
  if (final.stop_reason === 'refusal') throw new Error('The coach declined to answer that.');
  return text;
}
