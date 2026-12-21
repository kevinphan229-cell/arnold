import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { fmtClock, fmtDistance, fmtWeight } from './units';
import { computePRs, isFinished, workoutVolumeKg, PR_LABEL } from './stats';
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

// ---------- context for the model ----------

const SYSTEM = `You are Arnold, a knowledgeable, encouraging strength and fitness coach inside a personal workout-tracking app.
The user trains a mix of strength, hypertrophy, cardio, bodyweight and conditioning.
Be concise and practical: short paragraphs or bullet lists, specific numbers where useful. Use the user's units.
You are not a doctor; for pain or injury, suggest seeing a professional.`;

export function describeWorkout(w: Workout, exercises: Map<string, Exercise>, s: Settings) {
  const date = new Date(w.startedAt).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const lines = [`${date} — ${w.name}${w.endedAt ? '' : ' (in progress)'}`];
  for (const we of w.exercises) {
    const ex = exercises.get(we.exerciseId);
    const sets = we.sets
      .map((st) => {
        const parts: string[] = [];
        if (st.weightKg) parts.push(`${fmtWeight(st.weightKg, s.weightUnit)}${s.weightUnit}`);
        if (st.reps) parts.push(`${st.reps} reps`);
        if (st.durationSec) parts.push(fmtClock(st.durationSec));
        if (st.distanceKm) parts.push(`${fmtDistance(st.distanceKm, s.distanceUnit)}${s.distanceUnit}`);
        return (parts.join(' × ') || 'empty') + (st.done ? '' : ' (not done)');
      })
      .join('; ');
    lines.push(`  - ${ex?.name ?? 'Unknown'}: ${sets}`);
  }
  return lines.join('\n');
}

export function historyContext(workouts: Workout[], exercises: Map<string, Exercise>, s: Settings, limit = 30) {
  const done = workouts.filter(isFinished).sort((a, b) => b.startedAt - a.startedAt);
  if (!done.length) return 'No workouts logged yet.';
  const recent = done.slice(0, limit).map((w) => describeWorkout(w, exercises, s));
  const { best } = computePRs(workouts, exercises);
  const prs = [...best.entries()]
    .filter(([k]) => k.endsWith(':e1rm') || k.endsWith(':reps') || k.endsWith(':distance'))
    .map(([k, v]) => {
      const [id, type] = k.split(':') as [string, keyof typeof PR_LABEL];
      const name = exercises.get(id)?.name ?? id;
      const val =
        type === 'distance' ? `${fmtDistance(v, s.distanceUnit)}${s.distanceUnit}` : type === 'reps' ? `${v} reps` : `${fmtWeight(v, s.weightUnit)}${s.weightUnit}`;
      return `${name} ${PR_LABEL[type]}: ${val}`;
    });
  const totalVol = done.slice(0, 10).reduce((a, w) => a + workoutVolumeKg(w), 0);
  return [
    `Total workouts logged: ${done.length}. First: ${new Date(done[done.length - 1].startedAt).toDateString()}.`,
    `Volume over last 10 sessions: ${fmtWeight(totalVol, s.weightUnit)}${s.weightUnit}.`,
    prs.length ? `Best marks:\n${prs.map((p) => `  - ${p}`).join('\n')}` : '',
    `Most recent ${recent.length} workouts (newest first):\n${recent.join('\n')}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

// ---------- generate a workout ----------

const GeneratedSet = z.object({
  weight: z.number().nullable().describe("Load in the user's weight unit, or null for bodyweight/cardio"),
  reps: z.number().int().nullable(),
  duration_sec: z.number().int().nullable().describe('For timed holds and cardio'),
  distance: z.number().nullable().describe("For cardio, in the user's distance unit"),
});

const GeneratedWorkout = z.object({
  name: z.string().describe('Short workout name, e.g. "Upper Body Dumbbells"'),
  summary: z.string().describe('One or two sentences on the focus and how to approach it'),
  exercises: z.array(
    z.object({
      name: z.string().describe('Exercise name, matching the library when possible'),
      kind: z.enum(['weight', 'reps', 'cardio', 'time']),
      muscles: z.array(z.string()),
      sets: z.array(GeneratedSet),
      note: z.string().nullable().describe('Optional cue, tempo or rest guidance'),
    }),
  ),
});
export type GeneratedWorkout = z.infer<typeof GeneratedWorkout>;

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
