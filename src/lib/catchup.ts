import type { AppState, Shift, TaskView, WeekView } from '../types/domain';
import { activeWeek, weekEnd, weekStart } from './calendar';
import { addDays, maxDate } from './dates';
import { applyPlan, buildPlan, deadlineWarnings, isOpen, leftMinutes, moveDates, weeklyCapacity, type Plan } from './schedule';

/** How far ahead late work may be spread. */
export const HORIZON_DAYS = 28;

/** Required work whose planned days have passed, or that was left undated in a week that has ended. */
export function lateTasks(s: AppState, weeks: WeekView[], today: string): TaskView[] {
  return weeks.flatMap((w) => w.tasks.filter((t) => {
    if (t.archived || t.optional || !isOpen(t)) return false;
    const { scheduledDate, scheduledEnd } = t.progress;
    return scheduledDate ? (scheduledEnd ?? scheduledDate) < today : weekEnd(s, w.number) < today;
  }));
}

export type LateStrategy = 'fit' | 'shift' | 'defer';
export interface LatePreview {
  strategy: LateStrategy; tasks: TaskView[]; minutes: number; plan?: Plan;
  shift?: Omit<Shift, 'id' | 'createdAt'>; oldEnd: string; newEnd: string; warnings: string[];
}
const only = (w: WeekView, tasks: TaskView[]): WeekView[] => [{ ...w, tasks }];
/** Late tasks lose a date the student chose, because that day has gone. */
const released = (tasks: TaskView[]) => tasks.map((t) => ({ ...t, progress: { ...t.progress, manualSchedule: false } }));

export function previewLate(s: AppState, weeks: WeekView[], strategy: LateStrategy, today: string): LatePreview {
  const tasks = lateTasks(s, weeks, today), lateIds = new Set(tasks.map((t) => t.id));
  const minutes = tasks.reduce((n, t) => n + leftMinutes(s, t), 0);
  const oldEnd = weekEnd(s, 52);
  const base: LatePreview = { strategy, tasks, minutes, oldEnd, newEnd: oldEnd, warnings: [] };
  const all = weeks.flatMap((w) => w.tasks);
  if (strategy === 'defer') return base;

  if (strategy === 'fit') {
    const end = addDays(today, HORIZON_DAYS - 1);
    // Weeks without dates still need their time, so hold it back before looking for free space.
    let held = s;
    for (const w of weeks) {
      if (weekStart(s, w.number) > end || weekEnd(s, w.number) < today) continue;
      const undated = w.tasks.filter((t) => isOpen(t) && !t.optional && !t.archived && !t.progress.scheduledDate && !lateIds.has(t.id));
      if (!undated.length) continue;
      const ids = new Set(undated.map((t) => t.id));
      held = applyPlan(held, { ...buildPlan(held, only(w, undated), maxDate(today, weekStart(s, w.number)), weekEnd(s, w.number), all.filter((t) => !ids.has(t.id) && !lateIds.has(t.id))), overflow: [] });
    }
    return { ...base, plan: buildPlan(held, only(weeks[0], released(tasks)), today, end, all.filter((t) => !lateIds.has(t.id))) };
  }

  const active = activeWeek(s, today), capacity = weeklyCapacity(s);
  if (active >= 52 || !capacity) return { ...base, warnings: ['There are no later weeks to move.'] };
  const current = weeks[active - 1].tasks.filter((t) => !lateIds.has(t.id));
  const own = new Set([...lateIds, ...current.map((t) => t.id)]);
  // Exams can shrink the extra weeks, so add room until everything fits.
  for (let extra = Math.max(1, Math.ceil(minutes / capacity)); ; extra++) {
    const shift = { fromWeek: active + 1, days: extra * 7, reason: 'catching up' };
    const after: AppState = { ...s, shifts: [...s.shifts, { ...shift, id: 'preview', createdAt: new Date(0).toISOString() }], progress: moveDates(s, weeks, shift.fromWeek, shift.days) };
    const plan = buildPlan(after, only(weeks[active - 1], [...released(tasks), ...current]), today, weekEnd(after, active), all.filter((t) => !own.has(t.id)));
    if (!plan.overflow.length || extra >= 12) return { ...base, shift, plan, newEnd: weekEnd(after, 52), warnings: deadlineWarnings(after) };
  }
}

/** Applies a preview. Late work that did not fit keeps its old date, so it stays visible as late. */
export function applyLate(s: AppState, weeks: WeekView[], p: LatePreview, meta: { id: string; now: string }): AppState {
  if (p.strategy === 'defer') {
    const progress = { ...s.progress };
    p.tasks.forEach((t) => { progress[t.id] = { ...t.progress, status: 'deferred' }; });
    return { ...s, progress };
  }
  const moved: AppState = p.shift ? { ...s, shifts: [...s.shifts, { ...p.shift, id: meta.id, createdAt: meta.now }], progress: moveDates(s, weeks, p.shift.fromWeek, p.shift.days) } : s;
  return p.plan ? applyPlan(moved, { ...p.plan, overflow: [] }) : moved;
}
