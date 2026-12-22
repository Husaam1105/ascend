import type { AppState, TaskView, WeekView } from '../types/domain';
import { activeWeek } from './calendar';
import { lateTasks } from './catchup';
import { localDate } from './dates';
import { capacityOn, dayShares, isOpen, leftMinutes, topoSort } from './schedule';

export interface TodayPlan {
  /** Today's work only. Late work is kept apart so the day stays realistic. */
  open: TaskView[]; done: TaskView[]; late: TaskView[]; undated: TaskView[];
  /** Minutes planned today per task, after time already logged. */
  minutes: Map<string, number>; suggested: boolean; next: TaskView | null; week: WeekView;
}

export function todayPlan(s: AppState, weeks: WeekView[], today: string): TodayPlan {
  const week = weeks[activeWeek(s, today) - 1];
  const all = weeks.flatMap((w) => w.tasks).filter((t) => !t.archived);
  const done = all.filter((t) => t.progress.completedAt && localDate(new Date(t.progress.completedAt)) === today);
  let late = lateTasks(s, weeks, today);
  const isLate = new Set(late.map((t) => t.id));
  let open = all.filter((t) => isOpen(t) && t.progress.scheduledDate && t.progress.scheduledDate <= today && (t.progress.scheduledEnd ?? t.progress.scheduledDate) >= today);
  const order = new Map(topoSort(open).map((t, i) => [t.id, i]));
  open.sort((a, b) => a.progress.scheduledDate!.localeCompare(b.progress.scheduledDate!) || order.get(a.id)! - order.get(b.id)!);
  const minutes = new Map<string, number>((dayShares(s, all, today).get(today) ?? []).map((x) => [x.task.id, x.minutes]));

  const todo = topoSort(week.tasks.filter((t) => !t.archived && isOpen(t) && !t.optional && !isLate.has(t.id)));
  let undated = todo.filter((t) => !t.progress.scheduledDate);
  let suggested = false;
  if (!open.length && !done.length && undated.length === todo.length && todo.length + late.length > 0) {
    suggested = true;
    let left = capacityOn(s, today) || 60;
    for (const t of topoSort([...late, ...todo])) {
      const need = leftMinutes(s, t);
      if (open.length && left < need) break;
      open = [...open, t]; left -= need; minutes.set(t.id, need);
    }
    const picked = new Set(open.map((t) => t.id));
    late = late.filter((t) => !picked.has(t.id));
    undated = undated.filter((t) => !picked.has(t.id));
  }
  const byDate = [...todo].sort((a, b) => (a.progress.scheduledDate ?? '9').localeCompare(b.progress.scheduledDate ?? '9'));
  const next = open.find((t) => t.progress.status === 'in-progress') ?? open[0] ?? late[0] ?? byDate[0]
    ?? weeks.slice(week.number).flatMap((w) => topoSort(w.tasks.filter((t) => !t.archived && isOpen(t) && !t.optional)))[0] ?? null;
  return { open, done, late, undated, minutes, suggested, next, week };
}
