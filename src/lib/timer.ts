import type { AppState, Session, Timer } from '../types/domain';

export type TimerOptions = Pick<Timer, 'type' | 'track'> & Partial<Pick<Timer, 'taskId' | 'projectId' | 'category'>>;

/** Seconds left, always derived from timestamps and never from tick counts. */
export const remaining = (t: Timer, now: number) =>
  t.status === 'paused' ? (t.pausedRemaining ?? 0) : Math.min(t.durationSeconds, Math.max(0, (Date.parse(t.expectedEndAt) - now) / 1000));

export function startTimer(s: AppState, o: TimerOptions, id: string, now: number): AppState {
  const durationSeconds = s.settings.timer[o.type] * 60;
  return { ...s, timer: { ...o, id, status: 'running', durationSeconds, startedAt: new Date(now).toISOString(), expectedEndAt: new Date(now + durationSeconds * 1000).toISOString() } };
}
export function pauseTimer(s: AppState, now: number): AppState {
  const t = s.timer;
  return t?.status === 'running' ? { ...s, timer: { ...t, status: 'paused', pausedRemaining: remaining(t, now) } } : s;
}
export function resumeTimer(s: AppState, now: number): AppState {
  const t = s.timer;
  if (t?.status !== 'paused') return s;
  return { ...s, timer: { ...t, status: 'running', expectedEndAt: new Date(now + (t.pausedRemaining ?? 0) * 1000).toISOString(), pausedRemaining: undefined } };
}
/** Ends the timer and logs focused time once. The session reuses the timer ID, so repeat calls cannot duplicate it. */
export function finishTimer(s: AppState, now: number): AppState {
  const t = s.timer;
  if (!t) return s;
  if (t.type !== 'focus') return { ...s, timer: null };
  const focusedSeconds = Math.round(t.durationSeconds - remaining(t, now));
  if (focusedSeconds < 1 || s.sessions.some((x) => x.id === t.id)) return { ...s, timer: null };
  const ended = t.status === 'running' ? Math.min(now, Date.parse(t.expectedEndAt)) : now;
  const session: Session = {
    id: t.id, start: t.startedAt, end: new Date(ended).toISOString(), focusedSeconds, source: 'timer', track: t.track,
    category: t.category, taskId: t.taskId, projectId: t.projectId, notes: '',
  };
  return { ...s, timer: null, sessions: [...s.sessions, session], focusCount: focusedSeconds >= t.durationSeconds ? s.focusCount + 1 : s.focusCount };
}
/** Completes a timer whose end has passed, for example while the tab was closed. */
export const reconcileTimer = (s: AppState, now: number): AppState => (s.timer?.status === 'running' && remaining(s.timer, now) <= 0 ? finishTimer(s, now) : s);
export const nextBreak = (s: AppState): 'short' | 'long' => (s.focusCount > 0 && s.focusCount % s.settings.timer.longEvery === 0 ? 'long' : 'short');
export const fmtClock = (sec: number) => { const n = Math.ceil(sec); return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; };
