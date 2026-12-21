# Arnold — Workout App Plan

## Overview
Single-user mobile web app (PWA). Offline-first, no accounts. Covers all training
types: strength, hypertrophy, cardio, bodyweight, and more.

## Screens
1. **Home** — start workout (template or empty), streak, recent PRs, last session.
2. **Workout (live)** — exercise cards with set rows; last-time numbers next to each
   set; rest timer auto-starts on set check-off; interval/HIIT timer (EMOM, AMRAP,
   Tabata); cardio exercises log time + distance; button to open coach chat.
3. **History** — calendar + feed of past sessions; tap to view/edit.
4. **Progress** — per-exercise charts (weight, estimated 1RM, volume), PR list,
   streak calendar.
5. **Coach** — build a workout, review progress, or ask a question. Free by default:
   copy a prompt into the Claude app and paste the reply back. Optional in-app
   mode with the user's own (paid) API key.
- **Overlays:** template editor, exercise library (built-in + custom, muscle groups),
  settings.

## Features
- Planning: reusable templates + freestyle logging
- In-workout: rest timer (vibrate/sound), previous performance, interval timer
- Progress: per-exercise charts, PRs, streaks, editable history
- Smart suggestions (rule-based, offline): next-set targets with progressive
  overload, plateau detection with deload, insights on Home (stalled lifts,
  neglected muscle groups).
- Starter programs: PPL, Upper/Lower, Full Body, Dumbbells Only, Bodyweight
  Circuit, 5K Builder.
- Coach (Claude): free copy/paste flow with the Claude app for building
  workouts, reviews and questions; optional in-app mode with an API key.
- Units: lb/kg and mi/km toggle

## Data safety
- Request persistent storage (`navigator.storage.persist()`) so the browser
  doesn't evict data on its own.
- **File backup:** export all data to a `.json` file (save to Files / iCloud
  Drive / Google Drive) and restore from it. Settings shows "Last backup: N days
  ago" with a reminder after a set number of days.
- **GitHub Gist auto-sync:** user pastes a GitHub token (gist scope only) once;
  app saves data to a private gist after each workout. Restore on a new device
  by entering the token and tapping Restore.

## Settings
Units, rest timer default, optional Anthropic API key, GitHub token + sync status,
backup/restore, backup reminder interval.

## Tech
React + TypeScript (Vite), IndexedDB (Dexie), lightweight charting library,
vite-plugin-pwa. Claude and GitHub APIs called directly from the browser.

## Out of scope for v1
Multi-week programs, weekly calendar scheduling, body metrics/photos, health-app
sync, GPS.

## Visual design
Layout inspired by a dark card-based workout UI: round header buttons, stats
strip, exercise cards with pill set rows, floating "Add Exercise" button.
Font: Inter. Mockups: https://claude.ai/artifact/Tcjx8Tse82GV9qohNK1WrH

Two themes, following the phone's light/dark setting, with a manual override
in Settings:

| Token | Dark — "Deep Navy" | Light — "Split" |
|---|---|---|
| Background | `#070D1A` | `#F3F5F9` |
| Surface (cards) | `#0F1829` | `#FFFFFF` |
| Chip / input | `#19253B` | `#EEF1F6` |
| Text | `#EEF3FF` | `#0D1424` |
| Muted text | `#8A9AB8` | `#5D6678` |
| Line | `#1F2C44` | `#DDE2EB` |
| Accent | `#7CC4FF` (ice blue) | `#2F6BFF` (cobalt) |
| On accent | `#04203A` | `#FFFFFF` |
| Header / stats panel | same as background | navy `#0B1B3A`, white text |
| Primary button | `#EEF3FF` on `#070D1A` text | `#0B1B3A`, white text |
| Cardio tag | `#F5B544` | `#B45309` |

## Open items
- [x] Visual direction: Deep Navy (dark) + Split (light).
- [x] Plan approved; v1 built.
