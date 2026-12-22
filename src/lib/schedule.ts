import type { AppState, Exam, Shift, TaskView, WeekView } from '../types/domain';
import { weekEnd, weekStart } from './calendar';
import { addDays, diffDays, eachDay, localDate, maxDate, weekday } from './dates';

export const examOn = (exams: Exam[], d: string) => exams.filter((e) => e.start <= d && d <= e.end);

const satShare = (s: AppState) => Math.round((s.settings.satGoal * 60) / s.settings.studyDays.length);
/** Minutes available for technical work on a date, after reserving the day's share of the SAT goal. */
export function capacityOn(s: AppState, d: string): number {
  const { studyDays, dailyMinutes } = s.settings;
  if (!studyDays.includes(weekday(d))) return 0;
  const normal = Math.max(0, dailyMinutes - satShare(s));
  return examOn(s.exams, d).reduce((cap, e) => Math.min(cap, e.mode === 'pause' ? 0 : e.reducedMinutes), normal);
}
export const weeklyCapacity = (s: AppState) => s.settings.studyDays.length * Math.max(0, s.settings.dailyMinutes - satShare(s));

export const isOpen = (t: TaskView) => t.progress.status === 'not-started' || t.progress.status === 'in-progress';

/** Orders tasks so prerequisites come first, keeping the given order otherwise. */
export function topoSort<T extends { id: string; prerequisiteIds: string[] }>(tasks: T[]): T[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const seen = new Set<string>();
  const out: T[] = [];
  const visit = (t: T) => {
    if (seen.has(t.id)) return;
    seen.add(t.id);
    t.prerequisiteIds.forEach((p) => { const q = byId.get(p); if (q) visit(q); });
    out.push(t);
  };
  tasks.forEach(visit);
  return out;
}
export function findCycle(tasks: { id: string; prerequisiteIds: string[] }[]): string[] | null {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const done = new Set<string>();
  const walk = (id: string, path: string[]): string[] | null => {
    if (path.includes(id)) return [...path, id];
    if (done.has(id)) return null;
    for (const p of byId.get(id)?.prerequisiteIds ?? []) { const c = walk(p, [...path, id]); if (c) return c; }
    done.add(id);
    return null;
  };
  for (const t of tasks) { const c = walk(t.id, []); if (c) return c; }
  return null;
}

/** Minutes a day may run over to finish a task. */
export const GRACE = 10;

export interface Placement { taskId: string; title: string; start: string; end: string; previous?: string; minutes: number }
export interface PlanDay { date: string; capacity: number; used: number; items: { taskId: string; title: string; minutes: number; fixed: boolean; booked?: boolean }[] }
export interface Plan { from: string; to: string; placements: Placement[]; overflow: { taskId: string; title: string; minutes: number }[]; days: PlanDay[]; optional: TaskView[]; overflowMinutes: number }

const loggedMinutes = (s: AppState, id: string) => s.sessions.reduce((n, x) => (x.taskId === id ? n + x.focusedSeconds / 60 : n), 0);
/** What a task still needs: its estimate less logged time, but never nothing while it is open. */
export const leftMinutes = (s: AppState, t: Pick<TaskView, 'id' | 'estimatedMinutes'>) => Math.round(Math.max(Math.min(15, t.estimatedMinutes), t.estimatedMinutes - loggedMinutes(s, t.id)));

const studiedOn = (s: AppState, d: string) => Math.round(s.sessions.reduce((n, x) => (x.track === 'technical' && localDate(new Date(x.start)) === d ? n + x.focusedSeconds / 60 : n), 0));

/** Splits dated, unfinished work over its planned days, counting only days from `from` onwards. */
export function dayShares(s: AppState, tasks: TaskView[], from: string): Map<string, { task: TaskView; minutes: number }[]> {
  const out = new Map<string, { task: TaskView; minutes: number }[]>();
  const queue = topoSort(tasks).map((t) => ({ t, p: s.progress[t.id] ?? t.progress }))
    .filter(({ t, p }) => !t.archived && (p.status === 'not-started' || p.status === 'in-progress') && p.scheduledDate && (p.scheduledEnd ?? p.scheduledDate) >= from)
    .map(({ t, p }) => ({ t, start: maxDate(p.scheduledDate!, from), end: p.scheduledEnd ?? p.scheduledDate!, left: leftMinutes(s, t) }))
    // Work that must finish soonest goes first, so nothing piles up on a last day while earlier days have room.
    .sort((a, b) => a.end.localeCompare(b.end));
  if (!queue.length) return out;
  for (const d of eachDay(from, queue[queue.length - 1].end)) {
    // Time already studied on the first day is no longer available on it.
    let used = d === from ? studiedOn(s, from) : 0;
    for (const x of queue) {
      if (x.left <= 0 || x.start > d || x.end < d) continue;
      const free = Math.max(0, capacityOn(s, d) - used);
      const minutes = x.end === d || (free > 0 && x.left - free <= GRACE) ? x.left : Math.min(free, x.left);
      if (minutes <= 0) continue;
      x.left -= minutes; used += minutes;
      out.set(d, [...(out.get(d) ?? []), { task: x.t, minutes }]);
    }
  }
  return out;
}

/**
 * Spreads open required work over study days. Manual dates are fixed and use capacity first. A long task may
 * continue over several days. Work that does not fit is reported as overflow and is never forced in.
 * `others` is work outside this plan. Its booked time is left alone and is not offered as free.
 */
export function buildPlan(s: AppState, weeks: WeekView[], from: string, to: string, others: TaskView[] = []): Plan {
  const days: PlanDay[] = eachDay(from, to).map((d) => ({ date: d, capacity: capacityOn(s, d), used: 0, items: [] }));
  const all = weeks.flatMap((w) => w.tasks).filter((t) => !t.archived);
  const open = all.filter((t) => isOpen(t) && !t.optional);
  const endOf = new Map<string, string>();
  const isFixed = (t: TaskView) => !!t.progress.manualSchedule && !!t.progress.scheduledDate && t.progress.scheduledDate >= from;
  const booked = dayShares(s, others, from);
  const studied = days.length ? studiedOn(s, days[0].date) : 0;
  if (studied) { days[0].used += studied; days[0].items.push({ taskId: 'studied', title: 'Already studied', minutes: studied, fixed: false, booked: true }); }
  for (const day of days) for (const b of booked.get(day.date) ?? []) { day.used += b.minutes; day.items.push({ taskId: b.task.id, title: b.task.title, minutes: b.minutes, fixed: false, booked: true }); }

  for (const t of open.filter(isFixed)) {
    endOf.set(t.id, t.progress.scheduledDate!);
    const day = days.find((d) => d.date === t.progress.scheduledDate);
    if (day) { const m = leftMinutes(s, t); day.used += m; day.items.push({ taskId: t.id, title: t.title, minutes: m, fixed: true }); }
  }
  const placements: Placement[] = [];
  const overflow: Plan['overflow'] = [];
  const blocked = new Set<string>();
  for (const t of topoSort(open).filter((x) => !isFixed(x))) {
    const need = leftMinutes(s, t);
    let left = need;
    const earliest = t.prerequisiteIds.reduce((d, p) => maxDate(d, endOf.get(p) ?? d), from);
    const slots: { day: PlanDay; minutes: number }[] = [];
    if (!t.prerequisiteIds.some((p) => blocked.has(p))) {
      for (const day of days) {
        if (left <= 0) break;
        const free = day.capacity - day.used;
        if (day.date < earliest || free <= 0) continue;
        // Skip slivers. A few minutes at the end of a day are not useful study time.
        if (free < Math.min(15, left)) continue;
        // Let a task run a few minutes over rather than leave a scrap for the next day.
        const minutes = left - free <= GRACE ? left : free;
        slots.push({ day, minutes });
        left -= minutes;
      }
    }
    if (left > 0) { overflow.push({ taskId: t.id, title: t.title, minutes: need }); blocked.add(t.id); continue; }
    slots.forEach(({ day, minutes }) => { day.used += minutes; day.items.push({ taskId: t.id, title: t.title, minutes, fixed: false }); });
    const start = slots[0].day.date, end = slots[slots.length - 1].day.date;
    endOf.set(t.id, end);
    placements.push({ taskId: t.id, title: t.title, start, end, previous: t.progress.scheduledDate, minutes: need });
  }
  return { from, to, placements, overflow, days, optional: all.filter((t) => isOpen(t) && t.optional), overflowMinutes: overflow.reduce((n, o) => n + o.minutes, 0) };
}

export function planForWeek(s: AppState, weeks: WeekView[], number: number, today: string): Plan {
  const end = weekEnd(s, number);
  // A week that has already ended is planned into the coming seven days.
  const from = maxDate(weekStart(s, number), today);
  return buildPlan(s, weeks.filter((w) => w.number === number), from, end < from ? addDays(from, 6) : end, weeks.filter((w) => w.number !== number).flatMap((w) => w.tasks));
}

export function applyPlan(s: AppState, plan: Plan): AppState {
  const progress = { ...s.progress };
  for (const p of plan.placements) progress[p.taskId] = { ...(progress[p.taskId] ?? { status: 'not-started' }), scheduledDate: p.start, scheduledEnd: p.end, manualSchedule: false };
  for (const o of plan.overflow) {
    const cur = progress[o.taskId];
    if (cur?.scheduledDate && !cur.manualSchedule) progress[o.taskId] = { ...cur, scheduledDate: undefined, scheduledEnd: undefined };
  }
  return { ...s, progress };
}

export type CatchUp = 'extend' | 'redistribute' | 'defer' | 'keep';
export interface ExamImpact {
  strategy: CatchUp; lostMinutes: number; shift?: Omit<Shift, 'id' | 'createdAt'>; plan?: Plan; deferIds: string[];
  oldEnd: string; newEnd: string; affectedWeeks: number[]; warnings: string[];
  /** Interrupted weeks whose existing dates are planned again around the exams. */
  replanWeeks: number[]; today: string;
}

/** Moves automatically scheduled, unfinished work in shifted weeks. Completed work, manual dates and due dates stay put. */
export function moveDates(s: AppState, weeks: WeekView[], fromWeek: number, days: number): AppState['progress'] {
  const progress = { ...s.progress };
  for (const t of weeks.filter((w) => w.number >= fromWeek).flatMap((w) => w.tasks)) {
    const p = t.progress;
    if (!isOpen(t) || p.manualSchedule || !p.scheduledDate) continue;
    progress[t.id] = { ...p, scheduledDate: addDays(p.scheduledDate, days), scheduledEnd: p.scheduledEnd && addDays(p.scheduledEnd, days) };
  }
  return progress;
}

export function previewCatchUp(s: AppState, weeks: WeekView[], exam: Exam, strategy: CatchUp, today: string): ExamImpact {
  const without: AppState = { ...s, exams: s.exams.filter((e) => e.id !== exam.id) };
  const withExam: AppState = { ...without, exams: [...without.exams, exam] };
  const span = eachDay(exam.start, exam.end);
  const lostMinutes = span.reduce((n, d) => n + capacityOn(without, d) - capacityOn(withExam, d), 0);
  const affectedWeeks = weeks.map((w) => w.number).filter((n) => weekStart(s, n) <= exam.end && weekEnd(s, n) >= exam.start);
  const oldEnd = weekEnd(s, 52);
  const base: ExamImpact = { strategy, lostMinutes, deferIds: [], oldEnd, newEnd: oldEnd, affectedWeeks, warnings: [], replanWeeks: [], today };
  if (!affectedWeeks.length) return { ...base, warnings: ['This period falls outside the 52-week plan, so no study dates change.'] };
  if (strategy === 'keep') return base;
  if (strategy === 'defer') return { ...base, deferIds: weeks.filter((w) => affectedWeeks.includes(w.number)).flatMap((w) => w.tasks).filter((t) => t.optional && isOpen(t) && !t.archived).map((t) => t.id) };
  if (strategy === 'redistribute') {
    const first = affectedWeeks[0], last = Math.min(52, affectedWeeks[affectedWeeks.length - 1] + 2);
    const from = maxDate(today, weekStart(s, first));
    const to = maxDate(addDays(from, 6), weekEnd(s, last));
    const plan = buildPlan(withExam, weeks.filter((w) => w.number >= first && w.number <= last), from, to, weeks.filter((w) => w.number < first || w.number > last).flatMap((w) => w.tasks));
    return { ...base, plan, warnings: plan.overflow.length ? [`${plan.overflow.length} tasks do not fit before week ${last} ends. They will stay unscheduled. Extending the roadmap would give them room.`] : [] };
  }
  const extraWeeks = exam.mode === 'pause' ? Math.ceil(span.length / 7) : Math.ceil(lostMinutes / (weeklyCapacity(without) || 1));
  const fromWeek = weeks.map((w) => w.number).find((n) => weekStart(s, n) >= exam.start);
  if (!extraWeeks || !fromWeek) return { ...base, warnings: ['No later weeks need to move for this period.'] };
  const shift = { fromWeek, days: extraWeeks * 7, reason: exam.name, examId: exam.id };
  const after = { ...s, shifts: [...s.shifts, { ...shift, id: 'preview', createdAt: new Date(0).toISOString() }] };
  const replanWeeks = affectedWeeks.filter((n) => n < fromWeek && weeks[n - 1].tasks.some((t) => isOpen(t) && !t.progress.manualSchedule && t.progress.scheduledDate));
  return { ...base, shift, replanWeeks, newEnd: weekEnd(after, 52), warnings: deadlineWarnings(after) };
}

/** The flagship release (week 44) should land before fixed application deadlines. */
export function deadlineWarnings(s: AppState): string[] {
  const release = weekEnd(s, 44);
  return s.deadlines.filter((d) => d.kind === 'application' && d.date < release)
    .map((d) => `The flagship release in week 44 ends ${diffDays(d.date, release)} days after “${d.name}”.`);
}

export function applyCatchUp(s: AppState, weeks: WeekView[], exam: Exam, impact: ExamImpact, meta: { id: string; now: string }): AppState {
  let next: AppState = { ...s, exams: [...s.exams.filter((e) => e.id !== exam.id), exam] };
  if (impact.shift) next = { ...next, shifts: [...next.shifts, { ...impact.shift, id: meta.id, createdAt: meta.now }], progress: moveDates(next, weeks, impact.shift.fromWeek, impact.shift.days) };
  for (const n of impact.replanWeeks) next = applyPlan(next, planForWeek(next, weeks, n, impact.today));
  if (impact.plan) next = applyPlan(next, impact.plan);
  if (impact.deferIds.length) {
    const progress = { ...next.progress };
    impact.deferIds.forEach((id) => { progress[id] = { ...progress[id], status: 'deferred' }; });
    next = { ...next, progress };
  }
  return next;
}
export function removeShift(s: AppState, weeks: WeekView[], id: string): AppState {
  const shift = s.shifts.find((x) => x.id === id);
  if (!shift) return s;
  return { ...s, shifts: s.shifts.filter((x) => x.id !== id), progress: moveDates(s, weeks, shift.fromWeek, -shift.days) };
}
