import type { AppState, Revision } from '../types/domain';
import { addDays } from './dates';

export const INTERVALS = [1, 3, 7, 14, 30] as const;
export type Outcome = 'difficult' | 'okay' | 'confident';

/** Confident moves one interval up, okay repeats the interval, difficult moves one down. */
export function reviewRevision(r: Revision, outcome: Outcome, today: string): Revision {
  const step = Math.min(4, Math.max(0, r.step + (outcome === 'confident' ? 1 : outcome === 'difficult' ? -1 : 0)));
  return { ...r, step, confidence: outcome, nextDate: addDays(today, INTERVALS[step]), history: [...r.history, { date: today, outcome }] };
}
/** Creates the item, or updates the one active item for the same source. */
export function flagRevision(s: AppState, item: Pick<Revision, 'sourceType' | 'sourceId' | 'concept' | 'reason'>, today: string, id: string): AppState {
  const existing = s.revisions.find((r) => r.status === 'active' && r.sourceType === item.sourceType && r.sourceId === item.sourceId);
  if (existing) return { ...s, revisions: s.revisions.map((r) => (r === existing ? { ...r, ...item, step: 0, nextDate: addDays(today, 1) } : r)) };
  return { ...s, revisions: [...s.revisions, { ...item, id, nextDate: addDays(today, 1), step: 0, confidence: 'unknown', status: 'active', history: [] }] };
}
export const dueRevisions = (s: AppState, today: string) => s.revisions.filter((r) => r.status === 'active' && r.nextDate <= today).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
