import { db, getSettings, onDataChange, updateSettings } from './db';
import { BACKUP_FILE, makeBackup, parseBackup, type Backup } from './backup';

const API = 'https://api.github.com';

async function gh(token: string, path: string, init: RequestInit = {}) {
  const res = await fetch(API + path, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (res.status === 401) throw new Error('GitHub rejected the token. Check it in Settings.');
  if (res.status === 404) throw Object.assign(new Error('Gist not found.'), { notFound: true });
  if (!res.ok) throw new Error(`GitHub error ${res.status}`);
  return res.json();
}

interface GistFile {
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}
interface Gist {
  id: string;
  files: Record<string, GistFile>;
  updated_at: string;
}

/** Looks through the user's gists for an Arnold backup. */
async function findGist(token: string): Promise<Gist | undefined> {
  for (let page = 1; page <= 5; page++) {
    const list: Gist[] = await gh(token, `/gists?per_page=100&page=${page}`);
    const hit = list.find((g) => g.files[BACKUP_FILE]);
    if (hit) return hit;
    if (list.length < 100) return undefined;
  }
}

/** Uploads a backup to the private gist, creating it the first time. */
export async function pushToGist(): Promise<void> {
  const s = await getSettings();
  if (!s.githubToken) throw new Error('Add a GitHub token in Settings first.');
  const content = JSON.stringify(await makeBackup());
  const body = JSON.stringify({ description: 'Arnold workout backup', files: { [BACKUP_FILE]: { content } } });
  let gistId = s.gistId;
  if (!gistId) gistId = (await findGist(s.githubToken))?.id ?? '';
  try {
    if (gistId) {
      await gh(s.githubToken, `/gists/${gistId}`, { method: 'PATCH', body });
    } else {
      const created: Gist = await gh(s.githubToken, '/gists', {
        method: 'POST',
        body: JSON.stringify({ ...JSON.parse(body), public: false }),
      });
      gistId = created.id;
    }
  } catch (e) {
    if ((e as { notFound?: boolean }).notFound && gistId) {
      // Gist was deleted on GitHub: start a new one.
      await updateSettings({ gistId: '' });
      return pushToGist();
    }
    throw e;
  }
  await updateSettings({ gistId, lastSyncAt: Date.now(), lastSyncError: '' });
}

/** Downloads the backup from the gist (does not apply it). */
export async function pullFromGist(): Promise<Backup> {
  const s = await getSettings();
  if (!s.githubToken) throw new Error('Add a GitHub token in Settings first.');
  const gist: Gist | undefined = s.gistId ? await gh(s.githubToken, `/gists/${s.gistId}`) : await findGist(s.githubToken);
  const file = gist?.files[BACKUP_FILE];
  if (!gist || !file) throw new Error('No Arnold backup found in your gists.');
  let text = file.content ?? '';
  if (file.truncated && file.raw_url) text = await (await fetch(file.raw_url)).text();
  if (gist.id !== s.gistId) await updateSettings({ gistId: gist.id });
  return parseBackup(text);
}

// ---------- automatic sync ----------

let timer: ReturnType<typeof setTimeout> | undefined;
let running = false;

export async function syncNow() {
  if (running) return;
  running = true;
  try {
    await pushToGist();
  } catch (e) {
    await updateSettings({ lastSyncError: (e as Error).message });
  } finally {
    running = false;
  }
}

/** Sync after data changes settle. Called on finish too, with a shorter delay. */
export function scheduleSync(delayMs = 30_000) {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const s = await getSettings();
    if (!s.githubToken || !navigator.onLine) return;
    // Don't upload on every keystroke mid-workout; finishing triggers a sync.
    const active = await db.workouts.filter((w) => w.endedAt == null).count();
    if (active && delayMs > 5000) return;
    await syncNow();
  }, delayMs);
}

export function startAutoSync() {
  onDataChange(() => scheduleSync());
  window.addEventListener('online', () => scheduleSync(2000));
}
