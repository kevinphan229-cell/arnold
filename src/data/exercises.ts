import type { Exercise, ExerciseKind } from '../lib/types';

type Row = [name: string, kind: ExerciseKind, muscles: string, equipment: string];

// Built-in library. Muscles are comma-separated; ids are derived from names so
// they stay stable across app updates.
const ROWS: Row[] = [
  // Chest
  ['Bench Press', 'weight', 'Chest,Triceps,Shoulders', 'Barbell'],
  ['Incline Bench Press', 'weight', 'Chest,Shoulders,Triceps', 'Barbell'],
  ['Dumbbell Bench Press', 'weight', 'Chest,Triceps', 'Dumbbell'],
  ['Incline Dumbbell Press', 'weight', 'Chest,Shoulders', 'Dumbbell'],
  ['Dumbbell Fly', 'weight', 'Chest', 'Dumbbell'],
  ['Cable Crossover', 'weight', 'Chest', 'Cable'],
  ['Chest Press Machine', 'weight', 'Chest,Triceps', 'Machine'],
  ['Push-up', 'reps', 'Chest,Triceps,Shoulders', 'Bodyweight'],
  ['Dip', 'reps', 'Chest,Triceps', 'Bodyweight'],
  // Back
  ['Deadlift', 'weight', 'Back,Glutes,Hamstrings', 'Barbell'],
  ['Barbell Row', 'weight', 'Back,Biceps', 'Barbell'],
  ['Dumbbell Row', 'weight', 'Back,Biceps', 'Dumbbell'],
  ['Lat Pulldown', 'weight', 'Back,Biceps', 'Cable'],
  ['Seated Cable Row', 'weight', 'Back,Biceps', 'Cable'],
  ['T-Bar Row', 'weight', 'Back', 'Barbell'],
  ['Pull-up', 'reps', 'Back,Biceps', 'Bodyweight'],
  ['Chin-up', 'reps', 'Back,Biceps', 'Bodyweight'],
  ['Inverted Row', 'reps', 'Back,Biceps', 'Bodyweight'],
  ['Face Pull', 'weight', 'Shoulders,Back', 'Cable'],
  ['Back Extension', 'reps', 'Lower Back,Glutes', 'Bodyweight'],
  // Shoulders
  ['Overhead Press', 'weight', 'Shoulders,Triceps', 'Barbell'],
  ['Dumbbell Shoulder Press', 'weight', 'Shoulders,Triceps', 'Dumbbell'],
  ['Arnold Press', 'weight', 'Shoulders', 'Dumbbell'],
  ['Lateral Raise', 'weight', 'Shoulders', 'Dumbbell'],
  ['Rear Delt Fly', 'weight', 'Shoulders', 'Dumbbell'],
  ['Upright Row', 'weight', 'Shoulders,Traps', 'Barbell'],
  ['Shrug', 'weight', 'Traps', 'Dumbbell'],
  ['Pike Push-up', 'reps', 'Shoulders,Triceps', 'Bodyweight'],
  ['Handstand Push-up', 'reps', 'Shoulders,Triceps', 'Bodyweight'],
  // Arms
  ['Barbell Curl', 'weight', 'Biceps', 'Barbell'],
  ['Dumbbell Curl', 'weight', 'Biceps', 'Dumbbell'],
  ['Hammer Curl', 'weight', 'Biceps,Forearms', 'Dumbbell'],
  ['Preacher Curl', 'weight', 'Biceps', 'Machine'],
  ['Cable Curl', 'weight', 'Biceps', 'Cable'],
  ['Triceps Pushdown', 'weight', 'Triceps', 'Cable'],
  ['Overhead Triceps Extension', 'weight', 'Triceps', 'Dumbbell'],
  ['Skull Crusher', 'weight', 'Triceps', 'Barbell'],
  ['Close-Grip Bench Press', 'weight', 'Triceps,Chest', 'Barbell'],
  ['Wrist Curl', 'weight', 'Forearms', 'Dumbbell'],
  // Legs
  ['Back Squat', 'weight', 'Quads,Glutes', 'Barbell'],
  ['Front Squat', 'weight', 'Quads,Core', 'Barbell'],
  ['Goblet Squat', 'weight', 'Quads,Glutes', 'Dumbbell'],
  ['Leg Press', 'weight', 'Quads,Glutes', 'Machine'],
  ['Romanian Deadlift', 'weight', 'Hamstrings,Glutes', 'Barbell'],
  ['Bulgarian Split Squat', 'weight', 'Quads,Glutes', 'Dumbbell'],
  ['Walking Lunge', 'weight', 'Quads,Glutes', 'Dumbbell'],
  ['Hip Thrust', 'weight', 'Glutes,Hamstrings', 'Barbell'],
  ['Leg Extension', 'weight', 'Quads', 'Machine'],
  ['Leg Curl', 'weight', 'Hamstrings', 'Machine'],
  ['Calf Raise', 'weight', 'Calves', 'Machine'],
  ['Hack Squat', 'weight', 'Quads', 'Machine'],
  ['Bodyweight Squat', 'reps', 'Quads,Glutes', 'Bodyweight'],
  ['Jump Squat', 'reps', 'Quads,Glutes', 'Bodyweight'],
  ['Pistol Squat', 'reps', 'Quads,Glutes', 'Bodyweight'],
  ['Glute Bridge', 'reps', 'Glutes', 'Bodyweight'],
  ['Step-up', 'reps', 'Quads,Glutes', 'Bodyweight'],
  // Core
  ['Plank', 'time', 'Core', 'Bodyweight'],
  ['Side Plank', 'time', 'Core,Obliques', 'Bodyweight'],
  ['Hollow Hold', 'time', 'Core', 'Bodyweight'],
  ['Crunch', 'reps', 'Core', 'Bodyweight'],
  ['Hanging Leg Raise', 'reps', 'Core', 'Bodyweight'],
  ['Russian Twist', 'reps', 'Core,Obliques', 'Bodyweight'],
  ['Ab Wheel Rollout', 'reps', 'Core', 'Ab Wheel'],
  ['Cable Crunch', 'weight', 'Core', 'Cable'],
  ['Mountain Climber', 'reps', 'Core,Full Body', 'Bodyweight'],
  ['Dead Bug', 'reps', 'Core', 'Bodyweight'],
  // Full body / conditioning
  ['Burpee', 'reps', 'Full Body', 'Bodyweight'],
  ['Kettlebell Swing', 'weight', 'Glutes,Hamstrings,Full Body', 'Kettlebell'],
  ['Clean and Press', 'weight', 'Full Body', 'Barbell'],
  ['Power Clean', 'weight', 'Full Body', 'Barbell'],
  ['Thruster', 'weight', 'Full Body', 'Barbell'],
  ['Box Jump', 'reps', 'Quads,Glutes', 'Box'],
  ['Farmer Carry', 'time', 'Forearms,Traps,Core', 'Dumbbell'],
  ['Battle Ropes', 'time', 'Shoulders,Full Body', 'Ropes'],
  ['Jumping Jacks', 'reps', 'Full Body', 'Bodyweight'],
  ['Wall Sit', 'time', 'Quads', 'Bodyweight'],
  // Cardio
  ['Running', 'cardio', 'Cardio', 'None'],
  ['Treadmill Run', 'cardio', 'Cardio', 'Treadmill'],
  ['Walking', 'cardio', 'Cardio', 'None'],
  ['Incline Walk', 'cardio', 'Cardio', 'Treadmill'],
  ['Cycling', 'cardio', 'Cardio', 'Bike'],
  ['Stationary Bike', 'cardio', 'Cardio', 'Bike'],
  ['Rowing Machine', 'cardio', 'Cardio,Back', 'Rower'],
  ['Elliptical', 'cardio', 'Cardio', 'Elliptical'],
  ['Stair Climber', 'cardio', 'Cardio,Glutes', 'Machine'],
  ['Swimming', 'cardio', 'Cardio,Full Body', 'Pool'],
  ['Jump Rope', 'time', 'Cardio,Calves', 'Rope'],
  ['Hiking', 'cardio', 'Cardio', 'None'],
  // Mobility
  ['Stretching', 'time', 'Mobility', 'None'],
  ['Yoga', 'time', 'Mobility', 'Mat'],
  ['Foam Rolling', 'time', 'Mobility', 'Foam Roller'],
];

export const slug = (name: string) =>
  'x-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const BUILTIN_EXERCISES: Exercise[] = ROWS.map(([name, kind, muscles, equipment]) => ({
  id: slug(name),
  name,
  kind,
  muscles: muscles.split(','),
  equipment,
}));
