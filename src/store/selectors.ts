import { curriculum } from '../data/curriculum';
import { projects as defaultProjects } from '../data/projects';
import { resources as defaultResources } from '../data/resources';
import type { AppState, Project, Resource, Task, TaskView, WeekView } from '../types/domain';
import { NO_PROGRESS } from './defaults';

/** Remembers the last result while the listed inputs keep the same reference. */
function memo<A extends unknown[], R>(deps: (s: AppState) => A, fn: (s: AppState) => R): (s: AppState) => R {
  let last: A | undefined, result: R;
  return (s) => {
    const d = deps(s);
    if (!last || d.some((x, i) => x !== last![i])) { result = fn(s); last = d; }
    return result;
  };
}

/** Default curriculum, then personal overrides, then custom tasks, then progress. All merged by stable ID. */
export const selectWeeks = memo((s) => [s.taskOverrides, s.weekOverrides, s.customTasks, s.progress], (s): WeekView[] => {
  const view = (t: Task, isCustom: boolean): TaskView => {
    const o = s.taskOverrides[t.id];
    const changed = o ? Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== undefined && k !== 'updatedAt' && k !== 'archived')) : {};
    return { ...t, ...changed, isCustom, archived: !!o?.archived, progress: s.progress[t.id] ?? NO_PROGRESS };
  };
  return curriculum.map((w) => {
    const o = s.weekOverrides[w.id];
    const tasks = [...w.tasks.map((t) => view(t, false)), ...s.customTasks.filter((t) => t.weekId === w.id).map((t) => view(t, true))];
    if (o?.taskOrder) {
      const at = new Map(o.taskOrder.map((id, i) => [id, i]));
      tasks.sort((a, b) => (at.get(a.id) ?? 999) - (at.get(b.id) ?? 999));
    }
    return { ...w, title: o?.title ?? w.title, overview: o?.overview ?? w.overview, deliverable: o?.deliverable ?? w.deliverable, challenge: o?.challenge ?? w.challenge, objectives: o?.objectives ?? w.objectives, tasks };
  });
});
export const selectTaskMap = memo((s) => [selectWeeks(s)], (s) => new Map(selectWeeks(s).flatMap((w) => w.tasks).map((t) => [t.id, t])));
export const selectProjects = memo((s) => [s.projectOverrides, s.customProjects], (s): Project[] => [...defaultProjects.map((p) => ({ ...p, ...s.projectOverrides[p.id] })), ...s.customProjects]);
/** Tasks a mentor added in a review. */
export const selectMentorTasks = memo((s) => [s.reviews], (s) => new Set(s.reviews.flatMap((r) => r.assignedTaskIds)));
export const selectResources = memo((s) => [s.customResources], (s): Resource[] => [...defaultResources, ...s.customResources]);
export const weekIsEdited = (s: AppState, weekId: string, taskIds: string[]) => !!s.weekOverrides[weekId] || s.customTasks.some((t) => t.weekId === weekId) || taskIds.some((id) => s.taskOverrides[id]);
