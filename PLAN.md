# Arnold — Workout App Plan (draft, pending approval)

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
5. **Coach** — generate a workout from a prompt (one tap to start); review progress
   from history.
- **Overlays:** template editor, exercise library (built-in + custom, muscle groups),
  settings.

## Features
- Planning: reusable templates + freestyle logging
- In-workout: rest timer (vibrate/sound), previous performance, interval timer
- Progress: per-exercise charts, PRs, streaks, editable history
- AI coach (Claude): generate workouts, review progress, mid-workout chat.
  Uses the user's own Anthropic API key, stored on device.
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
Units, rest timer default, Anthropic API key, GitHub token + sync status,
backup/restore, backup reminder interval.

## Tech
React + TypeScript (Vite), IndexedDB (Dexie), lightweight charting library,
vite-plugin-pwa. Claude and GitHub APIs called directly from the browser.

## Out of scope for v1
Multi-week programs, weekly calendar scheduling, body metrics/photos, health-app
sync, GPS.

## Open items
- [ ] Visual direction: user is collecting inspiration; then 2–3 clickable
      mockups (Home + live Workout) to choose from.
- [ ] Final approval of this plan before building.
