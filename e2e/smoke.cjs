// End-to-end smoke test: drives the built app in Chromium at phone size, with the
// Claude and GitHub APIs mocked. Run `npm run build && npx vite preview` first, then
// `npm run e2e`. Needs Playwright (npm i -D playwright && npx playwright install chromium).
const { chromium } = require('playwright');
const OUT = process.env.SHOTS ?? require('os').tmpdir();
const APP = process.env.APP_URL ?? 'http://localhost:4173/arnold/';
const errors = [];
let step = '';
const log = (s) => { step = s; console.log('•', s); };

const PLAN = {
  name: 'Dumbbell Upper', summary: 'Upper body push/pull with dumbbells.',
  exercises: [
    { name: 'Dumbbell Bench Press', kind: 'weight', muscles: ['Chest'], sets: [{ weight: 50, reps: 10, duration_sec: null, distance: null, drop: null }, { weight: 50, reps: 10, duration_sec: null, distance: null, drop: null }], note: 'Control the descent', superset: 'A' },
    { name: 'Renegade Row', kind: 'weight', muscles: ['Back'], sets: [{ weight: 30, reps: 8, duration_sec: null, distance: null, drop: null }], note: null, superset: 'A' },
  ],
};
function sse(text) {
  const ev = (type, data) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  return ev('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } }) +
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }) +
    text.match(/.{1,20}/gs).map((t) => ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: t } })).join('') +
    ev('content_block_stop', { index: 0 }) +
    ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 10 } }) +
    ev('message_stop', {});
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  globalThis.__page = page;
  page.on('pageerror', (e) => errors.push(`[${step}] pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`[${step}] console: ${m.text()}`));

  // ---- mocks ----
  const anthropicCalls = [];
  await ctx.route('https://api.anthropic.com/**', async (route) => {
    const body = JSON.parse(route.request().postData() || '{}');
    anthropicCalls.push({ headers: route.request().headers(), body });
    if (body.stream) {
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' }, body: sse('## Summary\n- **Consistency** is solid.\n- Add a set to bench.\n\nKeep going!') });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text: JSON.stringify(PLAN) }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }) });
  });
  let gist = null;
  const ghCalls = [];
  await ctx.route('https://api.github.com/**', async (route) => {
    const r = route.request(); const u = new URL(r.url());
    ghCalls.push(`${r.method()} ${u.pathname}`);
    const json = (o, s = 200) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
    if (r.method() === 'GET' && u.pathname === '/gists') return json(gist ? [gist] : []);
    if (r.method() === 'POST' && u.pathname === '/gists') { const b = JSON.parse(r.postData()); gist = { id: 'g1', public: b.public, files: { 'arnold-backup.json': b.files['arnold-backup.json'] } }; return json(gist, 201); }
    if (r.method() === 'PATCH') { const b = JSON.parse(r.postData()); gist.files = b.files; return json(gist); }
    if (r.method() === 'GET' && u.pathname === '/gists/g1') return json(gist);
    return json({ message: 'nf' }, 404);
  });

  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
  const byRole = (r, name) => page.getByRole(r, { name, exact: true });

  log('home loads');
  await page.goto(APP);
  await page.getByText('Start empty workout').waitFor();
  await shot('01-home-empty-dark');

  log('create template');
  await page.getByRole('button', { name: '+ New' }).click();
  await page.getByLabel('Template name').fill('Push Day');
  await page.getByLabel('Template name').blur();
  await page.getByRole('button', { name: /Add Exercise/ }).click();
  await page.getByLabel('Search exercises').fill('bench press');
  await page.getByRole('button', { name: /^Bench Press/ }).click();
  await page.getByLabel('Search exercises').fill('');
  await page.getByLabel('Search exercises').fill('treadmill');
  await page.getByRole('button', { name: /^Treadmill Run/ }).click();
  await shot('02-picker');
  await page.getByRole('button', { name: 'Add 2 exercises' }).click();
  await page.getByLabel('Set 1 weight in lb').fill('135');
  await page.getByLabel('Set 1 reps').fill('8');
  await shot('03-template');
  await byRole('button', 'Done').click();
  await page.getByText('Push Day').waitFor();

  log('start template workout (first session)');
  await page.getByRole('button', { name: 'Start Push Day' }).click();
  await page.getByText('In progress').waitFor();
  await page.getByLabel('Set 1 weight in lb').fill('135');
  await page.getByLabel('Set 1 reps').fill('8');
  await page.getByRole('button', { name: 'Mark set 1 done' }).first().click();
  await page.getByRole('timer', { name: 'Rest timer' }).waitFor();
  await page.getByRole('button', { name: 'Add 15 seconds' }).click();

  log('floating rest timer');
  const timer = page.getByRole('timer', { name: 'Rest timer' });
  const vh = page.viewportSize().height;
  const inView = async (what) => {
    const b = await timer.boundingBox();
    if (!b || b.y < 0 || b.y + b.height > vh) throw new Error(`rest timer off screen (${what})`);
    return b;
  };
  const above = async (t, loc, what) => {
    const o = await loc.boundingBox();
    if (t.y + t.height > o.y + 1) throw new Error(`rest timer covers ${what}`);
  };
  await page.evaluate(() => document.querySelector('.overlay:not([hidden])').scrollTo(0, 1e5));
  await page.waitForTimeout(250);
  await above(await inView('scrolled workout'), page.getByRole('button', { name: /Add Exercise/ }), 'Add Exercise');
  await shot('04a-rest-float');
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: 'Discard workout' }).waitFor();
  if (await timer.isVisible()) throw new Error('rest timer shows on top of an open menu');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Discard workout' }).waitFor({ state: 'detached' }).catch(async () => {
    await page.locator('.sheet-scrim').click({ position: { x: 10, y: 10 } });
  });
  await timer.waitFor();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: /Resume/ }).waitFor();
  const onHome = await inView('home tab');
  await above(onHome, page.getByRole('button', { name: /Resume/ }), 'the Resume bar');
  await page.getByRole('button', { name: 'History' }).click();
  await inView('history tab');
  await page.waitForTimeout(400); // let the fade-in finish for the screenshot
  await shot('04a-rest-float-tab');
  await page.getByRole('button', { name: 'Home' }).click();
  await page.getByRole('button', { name: /Resume/ }).click();
  await page.getByText('In progress').waitFor();
  await page.getByLabel('Set 1 minutes').fill('20');
  await page.getByLabel('Set 1 distance in mi').fill('2');
  await page.getByRole('button', { name: 'Mark set 1 done' }).click();
  await shot('04-workout-live-dark');

  log('finish workout');
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Finish' }).click();
  await page.getByText('Workout complete').waitFor();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByText('Last session').waitFor();

  log('second session with PR, using previous values');
  // backdate first workout so they're different days
  await page.evaluate(async () => {
    const req = indexedDB.open('arnold');
    await new Promise((r) => (req.onsuccess = r));
    const db = req.result;
    const tx = db.transaction('workouts', 'readwrite');
    const store = tx.objectStore('workouts');
    const all = await new Promise((r) => { const q = store.getAll(); q.onsuccess = () => r(q.result); });
    for (const w of all) { w.startedAt -= 3 * 86400000; w.endedAt -= 3 * 86400000; store.put(w); }
    await new Promise((r) => (tx.oncomplete = r));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Start Push Day' }).click();
  await page.getByText('In progress').waitFor();
  const prevText = await page.getByRole('button', { name: /Use previous: 135 × 8/ }).first().textContent();
  if (!prevText.includes('135')) throw new Error('previous column missing');
  log('progression suggestion');
  await page.getByText('Next: 140 lb × 8').waitFor();
  await page.getByRole('button', { name: 'Use suggestion 140 lb × 8' }).click();
  await page.waitForTimeout(200);
  if ((await page.getByLabel('Set 2 weight in lb').first().inputValue()) !== '140') throw new Error('suggestion not applied');
  await shot('04b-suggestion');
  await page.getByLabel('Set 1 weight in lb').fill('145');
  log('drop set');
  await page.getByRole('button', { name: 'Set 1 options' }).first().click();
  await page.getByRole('button', { name: 'Add drop set' }).waitFor();
  await page.waitForTimeout(350);
  await shot('04c-set-menu');
  await page.getByRole('button', { name: 'Add drop set' }).click();
  const dropW = page.getByLabel('Set 1 drop 1 weight in lb');
  await dropW.waitFor();
  if ((await dropW.inputValue()) !== '115') throw new Error('drop weight not ~20% lighter: ' + (await dropW.inputValue()));
  if ((await page.getByLabel('Set 2 weight in lb').first().inputValue()) !== '140') throw new Error('drop set shifted set numbers');
  await page.getByText('3 sets + 1 drop').waitFor();
  await shot('04c-drop-open');
  await page.getByRole('button', { name: 'Mark set 1 done' }).first().click(); // reps filled from previous
  const reps = await page.getByLabel('Set 1 reps').inputValue();
  if (reps !== '8') throw new Error('reps not filled from previous: ' + reps);
  await page.waitForTimeout(300);
  if (await page.getByRole('timer', { name: 'Rest timer' }).count()) throw new Error('rest timer started before a drop set');
  await page.getByLabel('Set 1 drop 1 reps').fill('6');
  await page.getByRole('button', { name: 'Mark set 1 drop 1 done' }).click();
  await page.getByRole('timer', { name: 'Rest timer' }).waitFor();
  await shot('04c-drop-set');
  await page.getByRole('button', { name: 'Add a drop set under each set' }).first().click();
  await page.getByText('3 sets + 3 drops').waitFor(); // only sets 2 and 3 were still to do
  if ((await page.getByLabel('Set 2 drop 1 weight in lb').inputValue()) !== '110') throw new Error('set 2 drop not under set 2');
  await page.getByLabel('Set 3 drop 1 weight in lb').waitFor();
  if (await page.getByLabel('Set 1 drop 2 weight in lb').count()) throw new Error('drop added to a finished set');
  await shot('04d-drops-each');
  await page.getByRole('button', { name: 'Mark set 2 done' }).first().click();
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Finish' }).click();
  await page.getByText('New personal records').waitFor();
  await page.waitForTimeout(400);
  await shot('05-summary-pr');
  await page.getByRole('button', { name: /Update “Push Day”/ }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await shot('06-home-dark');

  log('history');
  await page.getByRole('button', { name: 'History' }).click();
  await page.getByText('This month').waitFor();
  await page.locator('.card', { hasText: 'Push Day' }).first().waitFor();
  if (await page.getByText('No workouts yet').count()) throw new Error('history empty state shown with data');
  await shot('07-history');
  await page.locator('.card', { hasText: 'Push Day' }).first().click();
  await page.getByRole('button', { name: 'Workout options' }).waitFor();
  await page.getByLabel('Set 1 reps').first().fill('9');
  await page.getByRole('button', { name: 'Back', exact: true }).click();

  log('progress');
  await page.getByRole('button', { name: 'Progress' }).click();
  await page.getByText('Personal bests').waitFor();
  await shot('08-progress');
  await page.getByRole('button', { name: /Exercise: .*Change/ }).click();
  await page.getByRole('button', { name: 'Treadmill Run' }).click();
  await page.getByRole('button', { name: 'Pace' }).click();
  await shot('09-progress-cardio');

  log('timer');
  await page.getByRole('button', { name: 'Home' }).click();
  await page.getByRole('button', { name: 'Start empty workout' }).click();
  await page.getByRole('button', { name: 'Interval timer' }).click();
  await page.getByRole('button', { name: 'EMOM' }).click();
  await page.getByRole('button', { name: 'Tabata' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.waitForTimeout(1200);
  await shot('10-timer');
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();

  log('coach from workout (free, no key)');
  await page.getByRole('button', { name: 'Ask the coach' }).click();
  await page.getByRole('button', { name: 'The bench is taken. What can I swap in?' }).click();
  await page.getByRole('button', { name: 'Copy question for Claude' }).click();
  await page.getByRole('button', { name: 'Copied' }).waitFor();
  const askClip = await page.evaluate(() => navigator.clipboard.readText());
  if (!askClip.includes('The bench is taken') || !askClip.includes('middle of this workout')) throw new Error('ask prompt wrong: ' + askClip.slice(0, 200));
  await shot('16b-free-ask');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  log('discard empty workout');
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard workout' }).click();
  await page.getByRole('button', { name: 'Start empty workout' }).waitFor();

  log('superset');
  await page.getByRole('button', { name: 'Start empty workout' }).click();
  await page.getByText('In progress').waitFor();
  await page.getByRole('button', { name: /Add Exercise/ }).click();
  await page.getByLabel('Search exercises').fill('dumbbell curl');
  await page.getByRole('button', { name: /^Dumbbell Curl/ }).click();
  await page.getByLabel('Search exercises').fill('triceps pushdown');
  await page.getByRole('button', { name: /^Triceps Pushdown/ }).click();
  await page.getByRole('button', { name: 'Add as superset' }).click();
  const ss = page.getByRole('group', { name: 'Superset A' });
  await ss.waitFor();
  const curl = page.locator('section[aria-label="Dumbbell Curl"]');
  const push = page.locator('section[aria-label="Triceps Pushdown"]');
  await curl.getByText('A1').waitFor();
  await push.getByText('A2').waitFor();
  const outlined = async (card) => card.locator('[aria-current="step"]').count();
  if ((await outlined(curl)) !== 1 || (await outlined(push)) !== 0) throw new Error('A1 set 1 should be up next');
  await curl.getByLabel('Set 1 weight in lb').fill('30');
  await curl.getByLabel('Set 1 reps').fill('12');
  await curl.getByRole('button', { name: 'Mark set 1 done' }).click();
  await page.waitForTimeout(300);
  if (await page.getByRole('timer', { name: 'Rest timer' }).count()) throw new Error('rest timer started mid-superset');
  if ((await outlined(push)) !== 1 || (await outlined(curl)) !== 0) throw new Error('A2 set 1 should be up next');
  await shot('19-superset-mid');
  await push.getByLabel('Set 1 weight in lb').fill('50');
  await push.getByLabel('Set 1 reps').fill('12');
  await push.getByRole('button', { name: 'Mark set 1 done' }).click();
  await page.getByRole('timer', { name: 'Rest timer' }).waitFor();
  if ((await outlined(curl)) !== 1) throw new Error('A1 set 2 should be up next after the round');
  await shot('19-superset-round');
  await page.getByRole('button', { name: 'Triceps Pushdown options' }).click();
  await page.getByRole('button', { name: 'Remove from superset' }).click();
  await ss.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Dumbbell Curl options' }).click();
  await page.getByRole('button', { name: 'Superset with next exercise' }).click();
  await ss.waitFor();
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: 'Discard workout' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).click();
  await page.getByRole('button', { name: 'Start empty workout' }).waitFor();

  log('starter programs');
  await page.getByRole('button', { name: 'Browse starter programs' }).click();
  await page.getByRole('button', { name: /Push \/ Pull \/ Legs/ }).click();
  await shot('18-program');
  await page.getByRole('button', { name: 'Add 3 templates' }).click();
  await page.getByRole('button', { name: 'Start Legs' }).waitFor();

  log('free coach build (copy prompt, paste reply)');
  await page.getByRole('button', { name: 'Coach' }).click();
  await page.getByRole('button', { name: 'Leg day focused on strength' }).click();
  await page.getByRole('button', { name: 'Copy prompt for Claude' }).click();
  await page.getByRole('button', { name: 'Copied' }).waitFor();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  if (!clip.includes('Build me a workout: Leg day focused on strength') || !clip.includes('```json') || !clip.includes('Bench Press: 145lb')) throw new Error('plan prompt wrong:\n' + clip.slice(0, 600));
  if (await page.getByText('Build in app instead').count()) throw new Error('API button shown without key');
  await page.locator('#build-reply').fill('Great choice!\n```json\n' + JSON.stringify(PLAN, null, 2) + '\n```\nEnjoy.');
  await page.getByRole('button', { name: 'Import workout' }).click();
  await page.locator('p', { hasText: 'Upper body push/pull with dumbbells.' }).waitFor();
  await shot('14b-free-build');
  await page.getByRole('button', { name: 'Save template' }).click();
  await page.getByRole('button', { name: 'Home' }).click();
  await page.getByRole('button', { name: 'Start Dumbbell Upper' }).waitFor();
  if (anthropicCalls.length) throw new Error('free mode called the API');

  log('settings: key, gist, theme');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('textbox', { name: 'Anthropic API key' }).fill('sk-ant-test');
  await page.getByRole('textbox', { name: 'Anthropic API key' }).blur();
  await page.getByRole('textbox', { name: 'GitHub token' }).fill('ghp_test');
  await page.getByRole('textbox', { name: 'GitHub token' }).blur();
  await page.getByText(/Last synced just now|GitHub|Gist/).first().waitFor({ timeout: 8000 }); await page.getByText('Last synced just now').waitFor({ timeout: 8000 });
  if (!gist || gist.public !== false) throw new Error('gist not created private: ' + JSON.stringify(gist ? { public: gist.public } : null) + ' ' + ghCalls.join(','));
  const uploaded = gist.files['arnold-backup.json'].content;
  if (uploaded.includes('sk-ant-test') || uploaded.includes('ghp_test')) throw new Error('SECRET LEAKED IN GIST');
  await shot('11-settings-dark');
  await page.getByRole('button', { name: 'Split' }).click();
  await page.waitForTimeout(200);
  await shot('12-settings-light');
  log('restore from gist');
  await page.getByRole('button', { name: 'Restore', exact: true }).nth(1).click();
  await page.getByRole('alertdialog').getByText(/2 workouts/).waitFor();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await shot('13-home-light');

  log('coach build');
  await page.getByRole('button', { name: 'Coach' }).click();
  await page.getByRole('button', { name: 'Leg day focused on strength' }).click();
  await page.getByRole('button', { name: 'Build in app instead (uses API key)' }).click();
  await page.locator('p', { hasText: 'Upper body push/pull with dumbbells.' }).waitFor();
  await shot('14-coach-build-light');
  const gen = anthropicCalls[anthropicCalls.length - 1];
  if (gen.body.model !== 'claude-opus-5-5' || !gen.headers['anthropic-dangerous-direct-browser-access']) throw new Error('bad coach request ' + JSON.stringify(gen.headers));
  await page.getByText('Superset A ·').first().waitFor(); // preview shows the pairing
  await page.getByRole('button', { name: 'Start now' }).click();
  await page.getByText('Renegade Row').waitFor();
  await page.getByRole('group', { name: 'Superset A' }).waitFor(); // imported as a superset
  await page.getByText('Control the descent').waitFor();
  await shot('15-workout-light');
  await page.getByRole('button', { name: 'Ask the coach' }).click();
  await page.getByRole('button', { name: 'The bench is taken. What can I swap in?' }).click();
  await page.getByText('Keep going!').waitFor();
  await shot('16-chat');
  const chat = anthropicCalls[anthropicCalls.length - 1];
  if (!JSON.stringify(chat.body.system).includes('Current workout in progress')) throw new Error('chat missing workout context');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: /Resume/ }).waitFor();
  log('active workout guard');
  await page.getByRole('button', { name: 'Home' }).click();
  await page.getByRole('button', { name: 'Start empty workout' }).click();
  await page.getByText('Renegade Row').waitFor();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Coach' }).click();
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Review in app instead (uses API key)' }).click();
  await page.getByText('Keep going!').waitFor();
  await shot('17-review');

  log('offline reload (service worker)');
  await page.reload();
  await page.waitForTimeout(1500);
  await ctx.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'Home' }).waitFor({ timeout: 8000 });
  await ctx.setOffline(false);

  console.log('anthropic calls:', anthropicCalls.length, 'github calls:', ghCalls.join(', '));
  await browser.close();
  if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exit(1); }
  console.log('E2E OK');
})().catch(async (e) => { console.log(`FAILED at "${step}":`, e.message.split("\n").slice(0, 6).join("\n")); console.log(errors.join("\n")); try { if (process.env.SHOTS) await globalThis.__page?.screenshot({ path: `${process.env.SHOTS}/FAIL.png` }); } catch {} process.exit(1); });
