import { Flag, Play } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Badge, Banner, Button, Field, Overlay, SelectField, TextField, Textarea } from '../components/ui';
import { skills } from '../data/skills';
import { sumSeconds } from '../lib/analytics';
import { fmtHours, fmtMinutes } from '../lib/dates';
import { useData, useDraft } from '../lib/hooks';
import { flagTask, patchProgress, scheduleTask, setTaskStatus, unflagTask } from '../store/actions';
import { selectResources, selectTaskMap, selectWeeks } from '../store/selectors';
import { TASK_STATUSES, type TaskStatus, type TaskView } from '../types/domain';
import { LinkedMilestones } from './Milestones';
import { AutoSaveText, MentorBadge, ResourceLink, STATUS_LABEL, useStartFocus, useTaskParam } from './shared';

export function TaskDrawer() {
  const { taskId, close } = useTaskParam();
  const task = selectTaskMap(useData()).get(taskId ?? '');
  return taskId && task ? <Panel key={task.id} task={task} onClose={close} /> : null;
}
function FlagForm({ task }: { task: TaskView }) {
  const [open, setOpen] = useState(false);
  const d = useDraft(`flag-${task.id}`, { reason: '' });
  if (task.progress.difficult) return <Button onClick={() => unflagTask(task.id)}><Flag aria-hidden className="size-4 text-warn" />Remove difficult flag</Button>;
  if (!open) return <Button onClick={() => setOpen(true)}><Flag aria-hidden className="size-4" />Flag as difficult</Button>;
  return (
    <form ref={(el) => { el?.scrollIntoView?.({ block: 'nearest' }); }} className="space-y-3 rounded-lg bg-raised p-4" onSubmit={(e) => { e.preventDefault(); flagTask(task.id, d.value.reason.trim()); d.reset({ reason: '' }); setOpen(false); }}>
      <Field label="What is difficult about it?" hint="This creates one revision item, due tomorrow.">{(a) => <Textarea {...a} autoFocus value={d.value.reason} onChange={(e) => d.set({ reason: e.target.value })} />}</Field>
      <div className="flex gap-2"><Button type="submit" variant="primary" size="sm">Add to revision</Button><Button size="sm" onClick={() => setOpen(false)}>Cancel</Button></div>
    </form>
  );
}
const H = ({ children }: { children: string }) => <h3 className="mb-1.5 font-semibold">{children}</h3>;

function Panel({ task, onClose }: { task: TaskView; onClose: () => void }) {
  const s = useData();
  const map = selectTaskMap(s);
  const week = selectWeeks(s).find((w) => w.id === task.weekId)!;
  const focus = useStartFocus();
  const nav = useNavigate();
  const loc = useLocation();
  const [refUrl, setRefUrl] = useState(task.progress.reference ?? '');
  const [refError, setRefError] = useState('');
  const p = task.progress;
  const pre = task.prerequisiteIds.map((id) => map.get(id)).filter((t) => t !== undefined);
  const waiting = pre.filter((t) => t.progress.status !== 'completed');
  const res = selectResources(s).filter((r) => task.resourceIds.includes(r.id));
  const logged = sumSeconds(s.sessions.filter((x) => x.taskId === task.id));
  const done = p.status === 'completed';
  const saveRef = () => {
    const v = refUrl.trim();
    if (v && !/^https?:\/\/\S+$/i.test(v)) return setRefError('Start the link with http:// or https://');
    setRefError('');
    if (v !== (p.reference ?? '')) patchProgress(task.id, { reference: v || undefined }, 'Link saved');
  };
  return (
    <Overlay side open onClose={onClose} title={task.title} description={`Week ${week.number}, ${task.category}, ${fmtMinutes(task.estimatedMinutes)}${task.optional ? ', optional' : ''}`}
      footer={<><Button onClick={() => focus(task)}><Play aria-hidden className="size-4" />Start focus</Button>{done ? <Button onClick={() => setTaskStatus(task.id, 'not-started')}>Reopen task</Button> : <Button variant="primary" onClick={() => setTaskStatus(task.id, 'completed')}>Mark complete</Button>}</>}>
      <div className="space-y-7">
        {task.archived && <Banner tone="warn" title="This task was removed from the week">Its history is kept.</Banner>}
        {waiting.length > 0 && !done && <Banner tone="warn" title="Better after something else">Finish {waiting.map((t) => `“${t.title}”`).join(' and ')} first if you can. You may still start.</Banner>}
        <div className="flex flex-wrap items-center gap-2"><Badge tone={done ? 'success' : p.status === 'in-progress' ? 'accent' : p.status === 'not-started' ? 'neutral' : 'warn'}>{STATUS_LABEL[p.status]}</Badge><Badge>{task.priority === 'high' ? 'High priority' : task.priority === 'medium' ? 'Medium priority' : 'Low priority'}</Badge>{logged > 0 && <span className="text-sm text-muted">{fmtHours(logged)} logged</span>}<MentorBadge taskId={task.id} /></div>
        <FlagForm task={task} />
        <section><H>What to do</H><p>{task.description || 'No instructions yet. Add them from Edit week.'}</p></section>
        {(task.exercise || task.category === 'Assess') && <section><H>Try it yourself</H><p>{task.exercise || week.challenge}</p></section>}
        {task.criteria.length > 0 && <section><H>Done when</H><ul className="list-disc space-y-1 pl-5 marker:text-muted">{task.criteria.map((c) => <li key={c}>{c}</li>)}</ul></section>}
        {res.length > 0 && <section><H>Resources</H>{res.map((r) => <ResourceLink key={r.id} r={r} />)}</section>}
        {pre.length > 0 && <section><H>Comes after</H><ul className="text-sm">{pre.map((t) => <li key={t.id}><button type="button" className="min-h-9 text-left font-medium text-accent underline decoration-control underline-offset-4 hover:decoration-accent" onClick={() => nav(`${loc.pathname}?task=${t.id}`, { replace: true })}>{t.title}</button><span className="text-muted">, {STATUS_LABEL[t.progress.status].toLowerCase()}</span></li>)}</ul></section>}
        <section className="grid gap-4 border-t border-line pt-6 sm:grid-cols-2">
          <TextField label="Planned for" type="date" value={p.scheduledDate ?? ''} onChange={(e) => scheduleTask(task.id, e.target.value || undefined)} hint={p.manualSchedule ? 'Your date. Planning will not move it.' : p.scheduledDate ? 'Set by the planner' : undefined} />
          <TextField label="Due (optional)" type="date" value={p.dueDate ?? ''} onChange={(e) => patchProgress(task.id, { dueDate: e.target.value || undefined })} />
          <SelectField label="Status" value={p.status} onChange={(e) => setTaskStatus(task.id, e.target.value as TaskStatus)} hint="Skipped and deferred tasks still count as unfinished.">{TASK_STATUSES.map((x) => <option key={x} value={x}>{STATUS_LABEL[x]}</option>)}</SelectField>
          <TextField label="Link to your work (optional)" type="url" placeholder="https://github.com/…" value={refUrl} error={refError || undefined} onChange={(e) => setRefUrl(e.target.value)} onBlur={saveRef} />
          <div className="sm:col-span-2"><Field label="Notes" hint="Saved when you leave this box.">{(a) => <AutoSaveText {...a} rows={4} value={p.notes ?? ''} onSave={(notes) => patchProgress(task.id, { notes })} />}</Field></div>
        </section>
        <LinkedMilestones taskId={task.id} />
        {task.skillIds.length > 0 && <p className="text-sm text-muted">Builds: {task.skillIds.map((id) => skills.find((x) => x.id === id)?.title).filter(Boolean).join(', ')}</p>}
      </div>
    </Overlay>
  );
}
