import { create } from 'zustand';
import type { AppState } from '../types/domain';
import { chime, notify } from '../lib/alerts';
import { getPref, setPref } from '../lib/prefs';
import { reconcileTimer } from '../lib/timer';
import { createDefaultState } from './defaults';
import { KEY, load, REV_KEY, save, SNAPSHOT_KEY } from './persistence';

const storage = (): Storage | undefined => { try { return window.localStorage; } catch { return undefined; } };
export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;

export interface Toast { id: number; message: string; undo?: () => void; tone?: 'default' | 'error' }
export interface Store {
  data: AppState;
  recovery: { raw: string; message: string; snapshot: AppState | null } | null;
  saveStatus: 'ok' | 'conflict' | 'failed' | 'unavailable';
  toasts: Toast[];
  /** A task waiting for a decision because another timer is running. */
  pendingStart: string | null;
  /** The last finished session the student has responded to. */
  seenSession: string | null;
  /** Open dialogs, last on top. Toasts show inside the top one so the keyboard can reach them. */
  overlays: string[];
}
export function boot(): Store {
  const r = load(storage());
  const base: Store = { data: createDefaultState(), recovery: null, saveStatus: 'ok', toasts: [], pendingStart: null, seenSession: getPref('seen-session'), overlays: [] };
  if (r.kind === 'ok') return { ...base, data: r.state };
  if (r.kind === 'invalid') return { ...base, recovery: r };
  if (r.kind === 'unavailable') return { ...base, saveStatus: 'unavailable' };
  return base;
}
export const useStore = create<Store>(() => boot());
export const getData = () => useStore.getState().data;

function commit(next: AppState, force = false) {
  const { data, saveStatus, recovery } = useStore.getState();
  if (recovery && !force) return;
  const stamped = { ...next, revision: data.revision + 1, updatedAt: new Date().toISOString() };
  // After a conflict this tab stays readable but must not overwrite the newer data.
  if (saveStatus === 'conflict' && !force) { useStore.setState({ data: stamped }); return; }
  const result = save(storage(), stamped, data.revision, force);
  useStore.setState({ data: stamped, saveStatus: result === 'saved' ? 'ok' : result === 'conflict' ? 'conflict' : saveStatus === 'unavailable' ? 'unavailable' : 'failed' });
}

let toastId = 0;
export const dismissToast = (id: number) => useStore.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
export function toast(message: string, undo?: () => void, tone: Toast['tone'] = 'default') {
  const id = ++toastId;
  useStore.setState((s) => ({ toasts: [...s.toasts.slice(-1), { id, message, undo, tone }] }));
}

export function markSeen(sessionId: string) { setPref('seen-session', sessionId); useStore.setState({ seenSession: sessionId }); }

/** Applies a pure change. With a message, shows a toast whose Undo restores only the slices this change touched. */
export function update(fn: (s: AppState) => AppState, message?: string) {
  const before = getData();
  const next = fn(before);
  if (next === before) return;
  commit(next);
  if (!message) return;
  const after = getData();
  const keys = (Object.keys(after) as (keyof AppState)[]).filter((k) => k !== 'revision' && k !== 'updatedAt' && before[k] !== after[k]);
  toast(message, () => {
    const cur = getData();
    if (keys.some((k) => cur[k] !== after[k])) { toast('That can no longer be undone because newer changes depend on it.', undefined, 'error'); return; }
    commit(Object.assign({ ...cur }, Object.fromEntries(keys.map((k) => [k, before[k]]))));
    toast('Change undone');
  });
}

/** Replaces everything: import, restore and reset. The current data is kept as the snapshot first. */
export function replaceAll(next: AppState) {
  const s = storage();
  try { const raw = s?.getItem(KEY); if (raw && !useStore.getState().recovery) s?.setItem(SNAPSHOT_KEY, raw); } catch { /* best effort */ }
  let stored = 0;
  try { stored = Number(s?.getItem(REV_KEY) ?? 0); } catch { /* storage blocked */ }
  const revision = Math.max(stored, getData().revision);
  useStore.setState((x) => ({ data: { ...x.data, revision } }));
  commit({ ...next, timer: null }, true);
  useStore.setState({ recovery: null });
}
/** Starts again from a damaged save. The unreadable text is set aside, not deleted. */
export function recoverWith(next: AppState | null) {
  const { recovery } = useStore.getState();
  try { if (recovery) storage()?.setItem(`ascend:damaged-${Date.now()}`, recovery.raw); } catch { /* it can still be downloaded */ }
  replaceAll(next ?? createDefaultState());
}

export function tickTimer() {
  if (useStore.getState().saveStatus === 'conflict') return;
  const before = getData();
  const next = reconcileTimer(before, Date.now());
  if (next === before) return;
  commit(next);
  if (useStore.getState().saveStatus === 'conflict') return;
  const focus = before.timer?.type === 'focus';
  if (!focus) toast('Break finished');
  // A timer that ended long ago, for example overnight, should not make a noise now.
  if (Date.now() - Date.parse(before.timer!.expectedEndAt) > 120000) return;
  chime();
  notify(focus ? 'Focus session finished' : 'Break finished', focus ? 'Your time is logged. Open Ascend to say how it went.' : 'Ready when you are.');
}

export function initStore() {
  window.addEventListener('storage', (e) => {
    if (e.key === REV_KEY && Number(e.newValue ?? 0) > getData().revision) useStore.setState({ saveStatus: 'conflict' });
  });
  tickTimer();
  const tick = () => { if (getData().timer) tickTimer(); };
  setInterval(tick, 1000);
  // Browsers slow timers in hidden tabs to one a minute. A worker keeps the end of a session on time.
  let worker: Worker | undefined;
  const sync = () => {
    if (getData().timer && !worker) {
      try { worker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 1000)'], { type: 'text/javascript' }))); worker.onmessage = tick; } catch { /* the interval above still works */ }
    } else if (!getData().timer && worker) { worker.terminate(); worker = undefined; }
  };
  sync();
  useStore.subscribe(sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tickTimer(); });
}
