import { slug } from './exercises';

// Starter programs. Each day becomes a template. Loads are left blank so the app
// shows your previous numbers instead; targets are reps, seconds or minutes.

type Item = [name: string, sets: number, target: number, unit?: 'reps' | 'sec' | 'min'];
export interface ProgramDay {
  name: string;
  items: Item[];
}
export interface Program {
  id: string;
  name: string;
  level: string;
  description: string;
  days: ProgramDay[];
}

export const PROGRAMS: Program[] = [
  {
    id: 'ppl',
    name: 'Push / Pull / Legs',
    level: '3–6 days a week',
    description: 'A classic hypertrophy split. Run it once or twice a week.',
    days: [
      { name: 'Push', items: [['Bench Press', 4, 8], ['Overhead Press', 3, 8], ['Incline Dumbbell Press', 3, 10], ['Lateral Raise', 3, 12], ['Triceps Pushdown', 3, 12]] },
      { name: 'Pull', items: [['Deadlift', 3, 5], ['Pull-up', 3, 8], ['Barbell Row', 3, 8], ['Face Pull', 3, 15], ['Dumbbell Curl', 3, 12]] },
      { name: 'Legs', items: [['Back Squat', 4, 6], ['Romanian Deadlift', 3, 8], ['Leg Press', 3, 10], ['Leg Curl', 3, 12], ['Calf Raise', 4, 12], ['Plank', 3, 45, 'sec']] },
    ],
  },
  {
    id: 'ul',
    name: 'Upper / Lower',
    level: '4 days a week',
    description: 'Strength and size, with each muscle trained twice a week.',
    days: [
      { name: 'Upper', items: [['Bench Press', 4, 6], ['Barbell Row', 4, 8], ['Dumbbell Shoulder Press', 3, 10], ['Lat Pulldown', 3, 10], ['Hammer Curl', 2, 12], ['Overhead Triceps Extension', 2, 12]] },
      { name: 'Lower', items: [['Back Squat', 4, 6], ['Romanian Deadlift', 3, 8], ['Bulgarian Split Squat', 3, 10], ['Leg Extension', 3, 12], ['Calf Raise', 3, 15], ['Hanging Leg Raise', 3, 10]] },
    ],
  },
  {
    id: 'fb',
    name: 'Full Body A / B',
    level: '3 days a week',
    description: 'Alternate A and B. Simple and great for building strength.',
    days: [
      { name: 'Full Body A', items: [['Back Squat', 3, 5], ['Bench Press', 3, 5], ['Barbell Row', 3, 8], ['Plank', 3, 45, 'sec']] },
      { name: 'Full Body B', items: [['Deadlift', 3, 5], ['Overhead Press', 3, 5], ['Pull-up', 3, 8], ['Walking Lunge', 3, 10]] },
    ],
  },
  {
    id: 'db',
    name: 'Dumbbells Only',
    level: 'Home or hotel gym',
    description: 'A full-body session with just a pair of dumbbells.',
    days: [
      { name: 'Dumbbell Full Body', items: [['Dumbbell Bench Press', 4, 10], ['Dumbbell Row', 4, 10], ['Goblet Squat', 4, 12], ['Dumbbell Shoulder Press', 3, 10], ['Walking Lunge', 3, 12], ['Hammer Curl', 3, 12], ['Overhead Triceps Extension', 3, 12]] },
    ],
  },
  {
    id: 'bw',
    name: 'Bodyweight Circuit',
    level: 'No equipment',
    description: 'Do one set of each, rest, and repeat 3 rounds.',
    days: [
      { name: 'Bodyweight Circuit', items: [['Push-up', 3, 15], ['Bodyweight Squat', 3, 20], ['Inverted Row', 3, 10], ['Glute Bridge', 3, 15], ['Mountain Climber', 3, 20], ['Plank', 3, 45, 'sec']] },
    ],
  },
  {
    id: '5k',
    name: '5K Builder',
    level: '3 runs a week',
    description: 'An easy run, intervals and a longer run each week.',
    days: [
      { name: 'Easy Run', items: [['Running', 1, 25, 'min'], ['Stretching', 1, 300, 'sec']] },
      { name: 'Run Intervals', items: [['Walking', 1, 5, 'min'], ['Running', 6, 3, 'min'], ['Walking', 1, 5, 'min']] },
      { name: 'Long Run', items: [['Running', 1, 40, 'min'], ['Stretching', 1, 300, 'sec']] },
    ],
  },
];

export const programExerciseIds = (p: Program) => p.days.flatMap((d) => d.items.map(([name]) => slug(name)));
