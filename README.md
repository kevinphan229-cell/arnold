# Arnold

A personal workout tracker that runs as an installable web app (PWA) on your phone.
It works offline, keeps your data on your device, and has a free coach that works with the Claude app.

## Features

- **Log any training:** strength (weight × reps), bodyweight reps, cardio (time + distance) and timed holds.
- **Drop sets:** **+ Drop sets** adds one under each set still to do; tap a set's number to add one to just
  that set. Drops are pre-filled about 20% lighter, and the rest timer waits until the last drop is done.
- **Supersets:** select two or more exercises and tap **Add as superset**, or use an exercise's ⋯ menu →
  **Superset with next exercise**. You do them in rounds (A1, A2, rest), the next set is outlined, and the rest
  timer waits for the end of each round. An optional short pause between exercises is in Settings.
- **Templates and freestyle:** save routines and start them with one tap, or start an empty workout.
- **In the gym:** last session's numbers next to every set, an auto-starting rest timer that floats at the bottom of every screen (sound, plus vibration on Android),
  an interval timer (Tabata, EMOM, AMRAP, custom), and the screen stays awake.
- **Progress:** per-exercise charts (est. 1RM, top weight, volume, distance, pace), personal records, weekly streaks,
  a consistency heatmap, and an editable history calendar.
- **Smart suggestions (free, offline):** a "Next" target on each exercise (add weight when you hit your reps,
  hold when you don't, deload when a lift has stalled), with a **Use** button that fills in the sets.
  Home shows insights such as stalled lifts and muscle groups you haven't trained lately.
- **Starter programs:** Push/Pull/Legs, Upper/Lower, Full Body, Dumbbells Only, Bodyweight Circuit and 5K Builder,
  added as templates in one tap.
- **Free Claude coach:** Arnold writes a prompt with your recent training. Copy it, paste it into the Claude app,
  then paste Claude's workout back and tap **Import workout**. Works for building workouts, progress reviews
  and mid-workout questions, at no extra cost.
- **Optional in-app coach:** if you add an Anthropic API key (paid, billed by Anthropic), the same features run
  inside Arnold without switching apps.
- **Your data is safe:** backup and restore with a JSON file, plus automatic sync to a private GitHub Gist after every workout.
- **Two themes:** Deep Navy (dark) and Split (light). The app follows your phone's setting, or you can pick one.

## Use it on your phone

1. Open the app's URL in Safari (iPhone) or Chrome (Android).
2. Install it: on iPhone tap **Share → Add to Home Screen**; on Android tap **⋮ → Install app**.
3. Open **Settings** (gear icon on Home):
   - **Anthropic API key** (optional, paid): runs the coach inside the app. Not needed for the free Claude-app flow.
   - **GitHub token**: enables automatic backup to a private gist. Create a fine-grained token with only
     **Gists: read and write** permission (or a classic token with only the `gist` scope).

Keys and tokens are stored only on your device. They're sent only to Anthropic and GitHub, and they're never
included in backups.

## Development

```bash
npm install
npm run dev        # local dev server
npm test           # unit tests (vitest)
npm run build      # production build in dist/
```

Stack: React + TypeScript (Vite), IndexedDB via Dexie, vite-plugin-pwa, and the Anthropic TypeScript SDK.

### Deploying

`.github/workflows/deploy.yml` tests, builds and publishes to GitHub Pages on every push to `main`.
One-time setup: **repo Settings → Pages → Source: GitHub Actions**. The app is then served at
`https://<user>.github.io/arnold/`. To host somewhere else at the domain root, build with `BASE=/ npm run build`.

## Project layout

```
src/
  lib/        data (db, types, actions, stats, units), backup + gist sync, coach, timers
  data/       built-in exercise library
  components/ shared UI (exercise card, picker, sheets, chart, icons)
  screens/    Home, Workout, Template, History, Progress, Coach, Chat, Timer, Settings
tests/        unit tests
```
