import { Link } from 'react-router-dom';
import { Checkbox } from '../components/ui';
import { useData } from '../lib/hooks';
import { toggleMilestone } from '../store/actions';
import { linkedMilestones } from './milestoneData';

/** The milestones one task contributes to, so the student can tick what is really done. */
export function LinkedMilestones({ taskId }: { taskId: string }) {
  const list = linkedMilestones(useData(), taskId);
  if (!list.length) return null;
  const p = list[0].p;
  return (
    <section aria-label="Project milestones">
      <h3 className="font-semibold">Part of <Link className="text-accent underline decoration-control underline-offset-4 hover:decoration-accent" to={`/progress/projects/${p.id}`}>{p.title}</Link></h3>
      <p className="text-sm text-muted">Tick only what this task really finished.</p>
      <ul>{list.map(({ m }) => <li key={m.id}><Checkbox checked={!!m.completedAt} onChange={() => toggleMilestone(p.id, m)} label={<>{m.title}<span className="block text-xs text-muted">{m.criteria}</span></>} /></li>)}</ul>
    </section>
  );
}
