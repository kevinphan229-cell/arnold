import { z } from 'zod';

// Shape of a coach-built workout. Used for structured output from the API and to
// read plans pasted back from the Claude app.

const GeneratedSet = z.object({
  weight: z.number().nullable().describe("Load in the user's weight unit, or null for bodyweight/cardio"),
  reps: z.number().int().nullable(),
  duration_sec: z.number().int().nullable().describe('For timed holds and cardio'),
  distance: z.number().nullable().describe("For cardio, in the user's distance unit"),
  drop: z.boolean().nullable().describe('True for a drop set: right after the set before it, lighter, no rest'),
});

export const GeneratedWorkout = z.object({
  name: z.string().describe('Short workout name, e.g. "Upper Body Dumbbells"'),
  summary: z.string().describe('One or two sentences on the focus and how to approach it'),
  exercises: z.array(
    z.object({
      name: z.string().describe('Exercise name, matching the library when possible'),
      kind: z.enum(['weight', 'reps', 'cardio', 'time']),
      muscles: z.array(z.string()),
      sets: z.array(GeneratedSet),
      note: z.string().nullable().describe('Optional cue, tempo or rest guidance'),
      superset: z
        .string()
        .nullable()
        .describe('Same letter (e.g. "A") on exercises listed next to each other to do them as a superset; null otherwise'),
    }),
  ),
});
export type GeneratedWorkout = z.infer<typeof GeneratedWorkout>;


// ---------- reading a plan pasted from the Claude app ----------

const num = z.preprocess((v) => {
  if (v === '' || v === undefined) return null;
  if (typeof v === 'string') {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : null;
  }
  return v;
}, z.number().nonnegative().nullable());

const LooseSet = z.object({
  weight: num.default(null),
  reps: num.default(null),
  duration_sec: num.default(null),
  distance: num.default(null),
  drop: z.boolean().nullable().catch(null),
});

const LooseWorkout = z.object({
  name: z.string().min(1).default('Coach Workout'),
  summary: z.string().default(''),
  exercises: z
    .array(
      z.object({
        name: z.string().min(1),
        kind: z.enum(['weight', 'reps', 'cardio', 'time']).catch('weight'),
        muscles: z.array(z.string()).catch([]),
        sets: z.array(LooseSet).catch([]),
        note: z.string().nullable().catch(null).default(null),
        superset: z.preprocess((v) => (typeof v === 'string' && v.trim() ? v.trim() : null), z.string().nullable()).catch(null),
      }),
    )
    .min(1),
});

/** Pulls the JSON object out of a pasted reply (code fence or bare) and checks its shape. */
export function parsePastedPlan(text: string): GeneratedWorkout {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  let raw = fenced ?? text;
  const first = raw.indexOf('{');
  const last = raw.lastIndexOf('}');
  if (first < 0) throw new Error("Couldn't find a workout in that text. Copy Claude's whole reply, including the code block.");
  if (last <= first) throw new Error('The workout code looks cut off or broken. Copy the whole code block again.');
  raw = raw.slice(first, last + 1);
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('The workout code looks cut off or broken. Copy the whole code block again.');
  }
  const r = LooseWorkout.safeParse(data);
  if (!r.success) throw new Error("That doesn't look like an Arnold workout. Ask Claude to reply using the format from the prompt.");
  return {
    ...r.data,
    exercises: r.data.exercises.map((e) => ({
      ...e,
      sets: e.sets.map((s) => ({ ...s, reps: s.reps == null ? null : Math.round(s.reps), duration_sec: s.duration_sec == null ? null : Math.round(s.duration_sec) })),
    })),
  } as GeneratedWorkout;
}
