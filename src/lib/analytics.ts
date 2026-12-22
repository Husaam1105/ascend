import type { Project, Review, RubricItem, SatMock, Session, TaskView } from '../types/domain';
import { addDays, eachDay, localDate } from './dates';

export interface Progress { done: number; total: number; ratio: number; optionalDone: number; optionalTotal: number; remainingMinutes: number }
/** Only completed required tasks count. Deferred and skipped required tasks stay unfinished. */
export function taskProgress(tasks: TaskView[]): Progress {
  const live = tasks.filter((t) => !t.archived);
  const req = live.filter((t) => !t.optional), opt = live.filter((t) => t.optional);
  const isDone = (t: TaskView) => t.progress.status === 'completed';
  const done = req.filter(isDone).length;
  return { done, total: req.length, ratio: req.length ? done / req.length : 0, optionalDone: opt.filter(isDone).length, optionalTotal: opt.length, remainingMinutes: req.filter((t) => !isDone(t)).reduce((n, t) => n + t.estimatedMinutes, 0) };
}
export function projectProgress(p: Project) {
  const done = p.milestones.filter((m) => m.completedAt).length;
  return { done, total: p.milestones.length, ratio: p.milestones.length ? done / p.milestones.length : 0 };
}
export const sessionDate = (s: Session) => localDate(new Date(s.start));
export const sessionsBetween = (all: Session[], from: string, to: string) => all.filter((s) => { const d = sessionDate(s); return d >= from && d <= to; });
export const sumSeconds = (all: Session[], track?: Session['track']) => all.reduce((n, s) => (!track || s.track === track ? n + s.focusedSeconds : n), 0);

export interface HoursPoint { date: string; technical: number; sat: number }
export function dailyHours(all: Session[], from: string, to: string): HoursPoint[] {
  const days = new Map(eachDay(from, to).map((d) => [d, { date: d, technical: 0, sat: 0 }]));
  all.forEach((s) => { const day = days.get(sessionDate(s)); if (day) day[s.track] += s.focusedSeconds / 3600; });
  return [...days.values()];
}
/** Groups days into seven-day buckets so long ranges stay readable. */
export function bucketHours(days: HoursPoint[]): HoursPoint[] {
  if (days.length <= 31) return days;
  const out: HoursPoint[] = [];
  for (let i = 0; i < days.length; i += 7) {
    out.push(days.slice(i, i + 7).reduce((a, d) => ({ date: a.date, technical: a.technical + d.technical, sat: a.sat + d.sat }), { date: days[i].date, technical: 0, sat: 0 }));
  }
  return out;
}
export function categoryHours(all: Session[]) {
  const m = new Map<string, number>();
  all.forEach((s) => { const k = s.track === 'sat' ? 'SAT' : (s.category ?? 'Other'); m.set(k, (m.get(k) ?? 0) + s.focusedSeconds / 3600); });
  return [...m].map(([name, hours]) => ({ name, hours })).sort((a, b) => b.hours - a.hours);
}
export function plannedVsActual(tasks: TaskView[], sessions: Session[]) {
  const by = new Map<string, number>();
  sessions.forEach((s) => { if (s.taskId) by.set(s.taskId, (by.get(s.taskId) ?? 0) + s.focusedSeconds / 60); });
  return tasks.filter((t) => by.has(t.id)).map((t) => ({ id: t.id, title: t.title, planned: t.estimatedMinutes, actual: Math.round(by.get(t.id)!) }));
}
export const rangeStart = (today: string, days: number) => addDays(today, 1 - days);

/** Returns null until every criterion has a score. Unreviewed is not zero. */
export function reviewTotal(r: Pick<Review, 'scores'> & { rubric: RubricItem[] }): number | null {
  if (r.rubric.some((c) => r.scores[c.id] === undefined)) return null;
  return Math.round(r.rubric.reduce((n, c) => n + (c.weight * r.scores[c.id]) / 10, 0) * 10) / 10;
}
export const reviewGuidance = (n: number) => (n >= 80 ? 'Ready to move on' : n >= 60 ? 'Targeted review first' : 'Revisit the fundamentals');

export const satTotal = (m: Pick<SatMock, 'math' | 'readingWriting'>) => m.math + m.readingWriting;
export function satSummary(mocks: SatMock[]) {
  const sorted = [...mocks].sort((a, b) => a.date.localeCompare(b.date));
  if (!sorted.length) return null;
  return { sorted, baseline: sorted[0], latest: sorted[sorted.length - 1], best: sorted.reduce((a, b) => (satTotal(b) > satTotal(a) ? b : a)) };
}
