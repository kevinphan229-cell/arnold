import { fmtClock, fmtDistance, fmtWeight } from './units';
import { computePRs, isFinished, workoutVolumeKg, PR_LABEL } from './stats';
import type { Exercise, Settings, Workout } from './types';
import { supersetLabels } from './supersets';

// Prompt text and training context, shared by the in-app (API) coach and the free
// copy-to-Claude flow. No SDK imports here so the free flow stays lightweight.

// ---------- context for the model ----------

export const SYSTEM = `You are Arnold, a knowledgeable, encouraging strength and fitness coach inside a personal workout-tracking app.
The user trains a mix of strength, hypertrophy, cardio, bodyweight and conditioning.
Be concise and practical: short paragraphs or bullet lists, specific numbers where useful. Use the user's units.
You are not a doctor; for pain or injury, suggest seeing a professional.`;

export function describeWorkout(w: Workout, exercises: Map<string, Exercise>, s: Settings) {
  const date = new Date(w.startedAt).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const lines = [`${date} — ${w.name}${w.endedAt ? '' : ' (in progress)'}`];
  const ss = supersetLabels(w.exercises);
  for (const we of w.exercises) {
    const ex = exercises.get(we.exerciseId);
    const sets = we.sets
      .map((st) => {
        const parts: string[] = [];
        if (st.weightKg) parts.push(`${fmtWeight(st.weightKg, s.weightUnit)}${s.weightUnit}`);
        if (st.reps) parts.push(`${st.reps} reps`);
        if (st.durationSec) parts.push(fmtClock(st.durationSec));
        if (st.distanceKm) parts.push(`${fmtDistance(st.distanceKm, s.distanceUnit)}${s.distanceUnit}`);
        return (st.drop ? 'drop ' : '') + (parts.join(' × ') || 'empty') + (st.done ? '' : ' (not done)');
      })
      .join('; ');
    const tag = ss.get(we.id);
    lines.push(`  - ${tag ? `[superset ${tag}] ` : ''}${ex?.name ?? 'Unknown'}: ${sets}`);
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


// ---------- prompts for the free copy-to-Claude flow ----------

export interface PromptCtx {
  workouts: Workout[];
  exercises: Map<string, Exercise>;
  settings: Settings;
}

const role = (s: Settings) =>
  `You're my strength and fitness coach. I log workouts in an app called Arnold. I use ${s.weightUnit} for weight and ${s.distanceUnit} for distance. Be concise and practical.`;

const PLAN_FORMAT = `Reply with a short intro, then the workout as ONE JSON code block in exactly this format so I can import it into my app:

\`\`\`json
{
  "name": "Short workout name",
  "summary": "One or two sentences on the focus",
  "exercises": [
    {
      "name": "Bench Press",
      "kind": "weight",
      "muscles": ["Chest", "Triceps"],
      "note": "Optional cue or rest guidance, or null",
      "superset": null,
      "sets": [
        { "weight": 135, "reps": 8, "duration_sec": null, "distance": null, "drop": false }
      ]
    }
  ]
}
\`\`\`

Rules: "kind" is "weight" (weight × reps), "reps" (bodyweight reps), "cardio" (duration_sec + distance) or "time" (duration_sec only). List every set separately. "drop": true marks a drop set: done right after the set before it with less weight and no rest (only for "weight" exercises). To pair exercises as a superset, list them next to each other with the same "superset" letter ("A", then "B" for the next one); otherwise "superset" is null. Use null for fields that don't apply.`;

export function planPrompt(request: string, c: PromptCtx) {
  const library = [...c.exercises.values()].map((e) => e.name).join(', ');
  return `${role(c.settings)}

Build me a workout: ${request.trim() || 'a balanced session based on my recent training'}

Base loads on my history where possible. Prefer these exercise names (exact spelling) when they fit: ${library}

${PLAN_FORMAT}

My recent training:
${historyContext(c.workouts, c.exercises, c.settings, 12)}`;
}

export function reviewPrompt(focus: string, c: PromptCtx) {
  return `${role(c.settings)}

Review my recent training.${focus.trim() ? ` I especially want to know: ${focus.trim()}` : ''}
Cover consistency, progress on key lifts and cardio, plateaus, muscle-group balance, and 3 specific changes for the next 2–4 weeks. Keep it under 350 words.

My training data:
${historyContext(c.workouts, c.exercises, c.settings, 40)}`;
}

export function questionPrompt(question: string, c: PromptCtx, current?: Workout) {
  return `${role(c.settings)}

${question.trim()}

${current ? `I'm in the middle of this workout right now:\n${describeWorkout(current, c.exercises, c.settings)}\n\n` : ''}My recent training, for context:
${historyContext(c.workouts, c.exercises, c.settings, 8)}`;
}
