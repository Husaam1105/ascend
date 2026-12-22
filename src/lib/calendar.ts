import type { AppState } from '../types/domain';
import { addDays } from './dates';

type CalendarState = Pick<AppState, 'shifts' | 'settings'>;

/** Curriculum week number to calendar date. Shifts are separate records, so the start date and history never change. */
export function weekStart(s: CalendarState, week: number): string {
  const shifted = s.shifts.reduce((n, x) => (x.fromWeek <= week ? n + x.days : n), 0);
  return addDays(s.settings.startDate, (week - 1) * 7 + shifted);
}
/** A week runs until the day before the next one starts, so it absorbs any break that follows it. */
export const weekEnd = (s: CalendarState, week: number) => (week >= 52 ? addDays(weekStart(s, 52), 6) : addDays(weekStart(s, week + 1), -1));

export function activeWeek(s: CalendarState, today: string): number {
  for (let w = 52; w > 1; w--) if (weekStart(s, w) <= today) return w;
  return 1;
}
