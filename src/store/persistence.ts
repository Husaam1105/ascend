import type { AppState } from '../types/domain';
import { localDate } from '../lib/dates';
import { appStateSchema, CURRICULUM_VERSION, SCHEMA_VERSION } from './schema';

export const KEY = 'ascend:app-state';
export const REV_KEY = 'ascend:revision';
export const SNAPSHOT_KEY = 'ascend:last-good';

type Raw = Record<string, unknown>;
/** Keyed by the version being upgraded FROM. Add an entry whenever SCHEMA_VERSION increases. */
export type Migrations = Record<number, (old: Raw) => Raw>;
export const migrations: Migrations = {};

export class DataError extends Error {}

/** Migrates, then validates. Throws DataError without side effects. */
export function parseState(raw: unknown, steps: Migrations = migrations, target: number = SCHEMA_VERSION): AppState {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new DataError('This is not an Ascend data file.');
  let data = raw as Raw;
  let version = data.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version)) throw new DataError('This file has no Ascend version number.');
  if (version > target) throw new DataError(`This data was saved by a newer version of Ascend (format ${version}). Update the app, then try again.`);
  while ((version as number) < target) {
    const from = version as number;
    const step = steps[from];
    if (!step) throw new DataError(`Data format ${from} is not supported.`);
    data = { ...step(data), schemaVersion: from + 1 };
    version = from + 1;
  }
  const result = appStateSchema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new DataError(`Some data is damaged (${first.path.join('.') || 'root'}: ${first.message}).`);
  }
  const s = result.data;
  const groups: { id: string }[][] = [s.customTasks, s.customProjects, s.sessions, s.revisions, s.reviews, s.journal, s.exams, s.shifts, s.satMocks, s.subjects, s.deadlines, s.customResources];
  if (groups.some((g) => new Set(g.map((x) => x.id)).size !== g.length)) throw new DataError('Some records share the same ID.');
  return { ...s, curriculumVersion: CURRICULUM_VERSION };
}

export type LoadResult = { kind: 'empty' } | { kind: 'ok'; state: AppState } | { kind: 'invalid'; raw: string; message: string; snapshot: AppState | null } | { kind: 'unavailable' };

function readSnapshot(store: Storage): AppState | null {
  try { const raw = store.getItem(SNAPSHOT_KEY); return raw ? parseState(JSON.parse(raw)) : null; } catch { return null; }
}
export function load(store: Storage | undefined): LoadResult {
  let raw: string | null;
  try {
    if (!store) return { kind: 'unavailable' };
    raw = store.getItem(KEY);
    if (raw === null) { store.setItem('ascend:probe', '1'); store.removeItem('ascend:probe'); }
  } catch { return { kind: 'unavailable' }; }
  if (raw === null) return { kind: 'empty' };
  try {
    const state = parseState(JSON.parse(raw));
    try { store.setItem(SNAPSHOT_KEY, raw); } catch { /* the snapshot is a bonus copy */ }
    return { kind: 'ok', state };
  } catch (e) {
    return { kind: 'invalid', raw, message: e instanceof DataError ? e.message : 'The saved data is not readable JSON.', snapshot: readSnapshot(store) };
  }
}

export type SaveResult = 'saved' | 'conflict' | 'failed';
/** Writes only if no other tab saved a newer revision since this tab last read or wrote. */
export function save(store: Storage | undefined, state: AppState, knownRevision: number, force = false): SaveResult {
  try {
    if (!store) return 'failed';
    const stored = Number(store.getItem(REV_KEY) ?? 0);
    if (!force && stored > knownRevision) return 'conflict';
    const text = JSON.stringify(state);
    try { store.setItem(KEY, text); } catch {
      // Out of space: current data matters more than the extra copy.
      store.removeItem(SNAPSHOT_KEY);
      store.setItem(KEY, text);
    }
    store.setItem(REV_KEY, String(state.revision));
    return 'saved';
  } catch { return 'failed'; }
}

export const backupName = (now = new Date()) => `ascend-backup-${localDate(now)}.json`;
export const makeBackup = (s: AppState, now = new Date()) => JSON.stringify({ app: 'ascend', exportedAt: now.toISOString(), schemaVersion: s.schemaVersion, data: s }, null, 2);
export function parseBackup(text: string): { state: AppState; exportedAt: string } {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new DataError('This file is not valid JSON.'); }
  const file = raw as Raw | null;
  if (!file || typeof file !== 'object' || file.app !== 'ascend' || !('data' in file)) throw new DataError('This is not an Ascend backup file.');
  return { state: parseState(file.data), exportedAt: typeof file.exportedAt === 'string' ? file.exportedAt : '' };
}
export function countRecords(s: AppState): [string, number][] {
  return [
    ['Completed tasks', Object.values(s.progress).filter((p) => p.status === 'completed').length],
    ['Edited or custom tasks', Object.keys(s.taskOverrides).length + s.customTasks.length],
    ['Study sessions', s.sessions.length], ['Journal entries', s.journal.length], ['Reviews', s.reviews.length],
    ['Revision items', s.revisions.length], ['SAT mocks', s.satMocks.length], ['Exam periods', s.exams.length],
    ['Edited or custom projects', Object.keys(s.projectOverrides).length + s.customProjects.length], ['Skills tracked', Object.keys(s.skills).length],
  ];
}
export function downloadText(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
