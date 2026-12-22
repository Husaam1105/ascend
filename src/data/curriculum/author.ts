import type { Category, Task, Week } from '../../types/domain';
import { phaseOf } from '../phases';

/** Compact authoring format. `after` names slugs in the same week. IDs are built from week number and slug, never position. */
export interface TaskSeed {
  slug: string; cat: Category; min: number; title: string; text: string; ex?: string; done: string[];
  res?: string[]; skills?: string[]; after?: string[]; optional?: true;
}
export interface WeekSeed {
  n: number; title: string; overview: string; objectives: string[]; deliverable: string; criteria: string[]; challenge: string;
  res: string[]; skills: string[]; tasks: TaskSeed[];
}
export function week(w: WeekSeed): Week {
  const nn = String(w.n).padStart(2, '0');
  const weekId = `week-${nn}`;
  const tasks: Task[] = w.tasks.map((t) => ({
    id: `w${nn}-${t.slug}`, weekId, title: t.title, category: t.cat, description: t.text, exercise: t.ex ?? '', estimatedMinutes: t.min,
    priority: t.optional ? 'low' : t.cat === 'Build' || t.cat === 'Assess' ? 'high' : 'medium', optional: !!t.optional,
    resourceIds: t.res ?? [], skillIds: t.skills ?? w.skills.slice(0, 2), prerequisiteIds: (t.after ?? []).map((a) => `w${nn}-${a}`), criteria: t.done,
  }));
  return { id: weekId, number: w.n, phaseId: phaseOf(w.n).id, title: w.title, overview: w.overview, objectives: w.objectives, deliverable: w.deliverable, criteria: w.criteria, challenge: w.challenge, resourceIds: w.res, skillIds: w.skills, tasks };
}
