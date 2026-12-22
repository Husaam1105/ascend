import links from '../data/milestoneLinks';
import { selectProjects, selectTaskMap } from '../store/selectors';
import type { AppState, Milestone, Project, TaskView } from '../types/domain';

export const linkedMilestones = (s: AppState, taskId: string) => {
  const ids = links[taskId] ?? [];
  return selectProjects(s).filter((p) => p.status !== 'Archived').flatMap((p) => p.milestones.filter((m) => ids.includes(m.id)).map((m) => ({ p, m })));
};
/** Milestones whose task is finished but which nobody has ticked yet. */
export function readyMilestones(s: AppState): { p: Project; m: Milestone; task: TaskView }[] {
  const map = selectTaskMap(s);
  return Object.keys(links).flatMap((id) => {
    const task = map.get(id);
    return task?.progress.status === 'completed' ? linkedMilestones(s, id).filter((x) => !x.m.completedAt).map((x) => ({ ...x, task })) : [];
  });
}
