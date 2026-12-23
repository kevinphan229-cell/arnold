import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSettings } from '../lib/hooks';
import { useNav } from '../lib/nav';
import { Seg, useUI } from '../components/ui';
import { Icon } from '../components/Icon';
import { updateSettings, requestPersistentStorage } from '../lib/db';
import { backupSummary, exportToFile, parseBackup, restoreBackup } from '../lib/backup';
import { pullFromGist, syncNow } from '../lib/gist';
import { MODELS } from '../lib/models';
import type { Settings } from '../lib/types';

const ago = (t: number) => {
  if (!t) return 'never';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
};

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <div className="section-title">
        <span>{title}</span>
      </div>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {children}
      </div>
    </>
  );
}

function Secret({ label, value, onSave, placeholder, help }: { label: string; value: string; onSave: (v: string) => void; placeholder: string; help: ReactNode }) {
  const [v, setV] = useState(value);
  const [show, setShow] = useState(false);
  useEffect(() => setV(value), [value]);
  const id = label.replace(/\W+/g, '-').toLowerCase();
  return (
    <div className="field">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <div className="row" style={{ gap: 8 }}>
        <input
          id={id}
          className="input"
          type={show ? 'text' : 'password'}
          value={v}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setV(e.target.value)}
          onBlur={() => v.trim() !== value && onSave(v.trim())}
        />
        <button className="pill" onClick={() => setShow((s) => !s)} aria-label={show ? `Hide ${label}` : `Show ${label}`}>
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
      <span className="meta">{help}</span>
    </div>
  );
}

export function SettingsScreen() {
  const s = useSettings();
  const { close } = useNav();
  const { confirm, toast } = useUI();
  const file = useRef<HTMLInputElement>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [busy, setBusy] = useState('');
  const set = (patch: Partial<Settings>) => updateSettings(patch);

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted);
  }, []);

  const restoreFromFile = async (f: File) => {
    try {
      const b = parseBackup(await f.text());
      if (
        await confirm({
          title: 'Restore this backup?',
          message: `${backupSummary(b)} from ${new Date(b.exportedAt).toLocaleString()}. This replaces the workouts and templates on this phone.`,
          confirm: 'Restore',
          danger: true,
        })
      ) {
        await restoreBackup(b);
        toast('Backup restored');
      }
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const restoreFromGist = async () => {
    setBusy('pull');
    try {
      const b = await pullFromGist();
      if (
        await confirm({
          title: 'Restore from GitHub?',
          message: `${backupSummary(b)}, saved ${new Date(b.exportedAt).toLocaleString()}. This replaces the workouts and templates on this phone.`,
          confirm: 'Restore',
          danger: true,
        })
      ) {
        await restoreBackup(b);
        toast('Restored from GitHub');
      }
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="overlay-inner">
      <header className="top">
        <div className="top-row">
          <button className="icon-btn outline" aria-label="Back" onClick={close}>
            <Icon name="back" />
          </button>
          <div className="top-center">
            <h1>Settings</h1>
          </div>
          <span style={{ width: 44 }} />
        </div>
      </header>
      <div className="body">
        <Group title="Appearance">
          <div className="field">
            <span className="label">Theme</span>
            <Seg
              label="Theme"
              value={s.theme}
              onChange={(theme) => set({ theme })}
              options={[
                { value: 'system', label: 'Auto' },
                { value: 'dark', label: 'Deep Navy' },
                { value: 'light', label: 'Split' },
              ]}
            />
            <span className="meta">Auto follows your phone’s light/dark setting.</span>
          </div>
        </Group>

        <Group title="Units & timer">
          <div className="field">
            <span className="label">Weight</span>
            <Seg label="Weight unit" value={s.weightUnit} onChange={(weightUnit) => set({ weightUnit })} options={[{ value: 'lb', label: 'lb' }, { value: 'kg', label: 'kg' }]} />
          </div>
          <div className="field">
            <span className="label">Distance</span>
            <Seg label="Distance unit" value={s.distanceUnit} onChange={(distanceUnit) => set({ distanceUnit })} options={[{ value: 'mi', label: 'miles' }, { value: 'km', label: 'km' }]} />
          </div>
          <div className="field">
            <span className="label">Default rest</span>
            <div className="row" style={{ gap: 6 }}>
              <button className="icon-btn" aria-label="Less rest" onClick={() => set({ restSec: Math.max(15, s.restSec - 15) })}>
                <Icon name="minus" />
              </button>
              <div className="grow num" style={{ textAlign: 'center', fontWeight: 650, fontSize: 17 }}>
                {Math.floor(s.restSec / 60)}:{String(s.restSec % 60).padStart(2, '0')}
              </div>
              <button className="icon-btn" aria-label="More rest" onClick={() => set({ restSec: Math.min(600, s.restSec + 15) })}>
                <Icon name="plus" />
              </button>
            </div>
            <span className="meta">Starts when you check off a set.</span>
          </div>
          <div className="field">
            <span className="label">Rest between superset exercises</span>
            <Seg
              label="Rest between superset exercises"
              value={String(s.supersetRestSec)}
              onChange={(v) => set({ supersetRestSec: Number(v) })}
              options={[0, 10, 15, 20, 30].map((n) => ({ value: String(n), label: n ? `${n}s` : 'None' }))}
            />
            <span className="meta">A short pause when you switch exercises mid-round. Full rest comes after each round.</span>
          </div>
          <div className="field">
            <span className="label">Timer sound</span>
            <Seg label="Timer sound" value={s.restSound ? 'on' : 'off'} onChange={(v) => set({ restSound: v === 'on' })} options={[{ value: 'on', label: 'Sound + vibrate' }, { value: 'off', label: 'Vibrate only' }]} />
          </div>
        </Group>

        <Group title="Backup to a file">
          <p className="muted">
            Saves everything to a file you keep (Files, iCloud Drive or Google Drive). Restore it here any time. Last file
            backup: <strong>{ago(s.lastBackupAt)}</strong>.
          </p>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn primary" style={{ flex: 1 }} onClick={async () => (await exportToFile()) && toast('Backup saved')}>
              <Icon name="download" size={18} /> Back up
            </button>
            <button className="btn" style={{ flex: 1 }} onClick={() => file.current?.click()}>
              <Icon name="upload" size={18} /> Restore
            </button>
          </div>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void restoreFromFile(f);
            }}
          />
          <div className="field">
            <span className="label">Remind me after</span>
            <Seg
              label="Backup reminder"
              value={String(s.backupReminderDays)}
              onChange={(v) => set({ backupReminderDays: Number(v) })}
              options={[
                { value: '3', label: '3 days' },
                { value: '7', label: '1 week' },
                { value: '14', label: '2 weeks' },
                { value: '30', label: '1 month' },
              ]}
            />
          </div>
        </Group>

        <Group title="Auto-sync to GitHub Gist">
          <p className="muted">
            After every workout, Arnold saves a backup to a <strong>private</strong> gist on your GitHub account. On a new phone,
            paste the same token and tap Restore.
          </p>
          <Secret
            label="GitHub token"
            value={s.githubToken}
            placeholder="github_pat_… or ghp_…"
            onSave={(githubToken) => {
              void set({ githubToken, lastSyncError: '' });
              if (githubToken) setTimeout(() => void syncNow(), 300);
            }}
            help={
              <>
                Create one at github.com → Settings → Developer settings → Personal access tokens. A fine-grained token needs only
                “Gists: read and write”; a classic token needs only the <code>gist</code> scope. It never leaves this phone except to
                talk to GitHub.
              </>
            }
          />
          {s.githubToken && (
            <>
              <div className="row" style={{ fontSize: 14 }}>
                <span style={{ color: s.lastSyncError ? 'var(--danger)' : 'var(--success)' }}>
                  <Icon name={s.lastSyncError ? 'close' : 'check'} size={18} />
                </span>
                <span className="grow">
                  {s.lastSyncError ? s.lastSyncError : `Last synced ${ago(s.lastSyncAt)}`}
                </span>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <button
                  className="btn primary"
                  style={{ flex: 1 }}
                  disabled={!!busy}
                  onClick={async () => {
                    setBusy('push');
                    await syncNow();
                    setBusy('');
                  }}
                >
                  <Icon name="cloud" size={18} /> {busy === 'push' ? 'Syncing…' : 'Sync now'}
                </button>
                <button className="btn" style={{ flex: 1 }} disabled={!!busy} onClick={restoreFromGist}>
                  <Icon name="download" size={18} /> {busy === 'pull' ? 'Loading…' : 'Restore'}
                </button>
              </div>
            </>
          )}
        </Group>

        <Group title="In-app coach (optional, paid)">
          <p className="muted">
            The Coach tab works for free with the Claude app. Adding an Anthropic API key also lets Arnold talk to Claude
            directly, but API usage is billed separately by Anthropic.
          </p>
          <Secret
            label="Anthropic API key"
            value={s.anthropicKey}
            placeholder="sk-ant-…"
            onSave={(anthropicKey) => set({ anthropicKey })}
            help="Get one at console.anthropic.com. It's stored only on this phone and sent only to Anthropic. Usage is billed to your Anthropic account."
          />
          {s.anthropicKey && (
          <div className="field">
            <label className="label" htmlFor="model">
              Model
            </label>
            <select id="model" className="input" value={s.model} onChange={(e) => set({ model: e.target.value })}>
              {MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          )}
        </Group>

        <Group title="Storage">
          <div className="row">
            <span style={{ color: persisted ? 'var(--success)' : 'var(--muted)' }}>
              <Icon name={persisted ? 'check' : 'close'} size={18} />
            </span>
            <span className="grow" style={{ fontSize: 14 }}>
              {persisted
                ? 'Persistent storage is on: the browser won’t clear your data on its own.'
                : 'The browser may clear data when space is low. Install Arnold to your home screen and keep backups on.'}
            </span>
          </div>
          {!persisted && (
            <button className="btn" onClick={async () => setPersisted(await requestPersistentStorage())}>
              Ask for persistent storage
            </button>
          )}
          <p className="meta">Arnold v{__APP_VERSION__} · Your data lives on this device.</p>
        </Group>
      </div>
    </div>
  );
}
