import { ArrowDown, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, buttonClass, Card, Confirm, cx, EmptyState, IconButton, Input, Overlay, Progress, Section, AreaField, TextField } from '../components/ui';
import { phaseOf } from '../data/phases';
import { projectProgress, taskProgress } from '../lib/analytics';
import { activeWeek, weekEnd, weekStart } from '../lib/calendar';
import { fmtMinutes, fmtRange, fmtShort } from '../lib/dates';
import { useData, useDraft, useToday } from '../lib/hooks';
import { isOpen } from '../lib/schedule';
import { addTasks, editTask, editWeek, hasHistory, moveTask, removeTask, restoreTask, restoreWeek, saveProject } from '../store/actions';
import { selectProjects, selectResources, selectWeeks, weekIsEdited } from '../store/selectors';
import { newId } from '../store/store';
import type { Task, TaskView, WeekView } from '../types/domain';
import { MentorNote } from './MentorNote';
import { PlanDialog } from './PlanDialog';
import { ResourceLink, TaskRow } from './shared';
import { blankTask, TaskEditor } from './TaskEditor';

const GROUPS = [['Learn', ['Learn']], ['Practice', ['Practice']], ['Build', ['Build']], ['Assess and revise', ['Assess', 'Revise']], ['Document', ['Document']]] as const;

export function WeekPage() {
  const s = useData();
  const today = useToday();
  const active = activeWeek(s, today);
  const { number } = useParams();
  const week = selectWeeks(s).find((w) => w.number === (number ? Number(number) : active));
  if (!week) return <EmptyState title="There is no such week" action={<Link className={buttonClass('primary')} to="/plan">Open the current week</Link>}>The plan has weeks 1 to 52.</EmptyState>;
  return <WeekView_ key={week.id} week={week} active={active} />;
}

function WeekDetailsEditor({ week, onClose }: { week: WeekView; onClose: () => void }) {
  const initial = { title: week.title, overview: week.overview, deliverable: week.deliverable, challenge: week.challenge, objectives: week.objectives.join('\n') };
  const d = useDraft(`week-${week.id}`, initial);
  const v = d.value;
  const save = () => {
    if (!v.title.trim()) return;
    editWeek(week.id, { title: v.title.trim(), overview: v.overview, deliverable: v.deliverable, challenge: v.challenge, objectives: v.objectives.split('\n').map((x) => x.trim()).filter(Boolean) }, 'Week saved');
    d.reset(v); onClose();
  };
  return (
    <Overlay open onClose={onClose} title={`Edit week ${week.number} details`} footer={<>{d.dirty && <Button variant="ghost" onClick={() => { d.reset(initial); onClose(); }}>Discard changes</Button>}<Button variant="primary" onClick={save}>Save week</Button></>}>
      <div className="space-y-5">
        <TextField label="Title" maxLength={120} value={v.title} error={v.title.trim() ? undefined : 'Enter a title.'} onChange={(e) => d.set({ title: e.target.value })} />
        <AreaField label="Overview" rows={4} value={v.overview} onChange={(e) => d.set({ overview: e.target.value })} />
        <AreaField label="What you will be able to do" hint="One per line" rows={5} value={v.objectives} onChange={(e) => d.set({ objectives: e.target.value })} />
        <AreaField label="Deliverable" value={v.deliverable} onChange={(e) => d.set({ deliverable: e.target.value })} />
        <AreaField label="Independent challenge" rows={4} value={v.challenge} onChange={(e) => d.set({ challenge: e.target.value })} />
      </div>
    </Overlay>
  );
}
function EditRow({ task, index, count, onEdit, onRemove }: { task: TaskView; index: number; count: number; onEdit: () => void; onRemove: () => void }) {
  const [title, setTitle] = useState(task.title);
  const [min, setMin] = useState(String(task.estimatedMinutes));
  const save = () => {
    const m = Math.round(Number(min));
    if (!title.trim() || !(m >= 5 && m <= 1200)) { setTitle(task.title); setMin(String(task.estimatedMinutes)); return; }
    if (title.trim() === task.title && m === task.estimatedMinutes) return;
    const { progress: _p, isCustom, archived: _a, ...t } = task;
    editTask({ ...t, title: title.trim(), estimatedMinutes: m }, isCustom);
  };
  return (
    <li className="flex flex-wrap items-center gap-2 border-b border-line p-3 last:border-b-0">
      <Input maxLength={120} aria-label={`Title of task ${index + 1}`} className="basis-52 sm:flex-1" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={save} />
      <label className="flex items-center gap-2 text-sm text-muted"><Input aria-label={`Minutes for ${task.title}`} type="number" min={5} max={1200} className="w-20!" value={min} onChange={(e) => setMin(e.target.value)} onBlur={save} />min</label>
      <span className="ml-auto flex">
        <IconButton label={`Move ${task.title} up`} disabled={index === 0} onClick={() => moveTask(task.weekId, task.id, -1)}><ArrowUp className="size-4" /></IconButton>
        <IconButton label={`Move ${task.title} down`} disabled={index === count - 1} onClick={() => moveTask(task.weekId, task.id, 1)}><ArrowDown className="size-4" /></IconButton>
        <IconButton label={`Edit details of ${task.title}`} onClick={onEdit}><Pencil className="size-4" /></IconButton>
        <IconButton label={`Remove ${task.title}`} onClick={onRemove}><Trash2 className="size-4" /></IconButton>
      </span>
    </li>
  );
}

function WeekView_({ week, active }: { week: WeekView; active: number }) {
  const s = useData();
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<'plan' | 'details' | 'restore' | null>(null);
  const [edit, setEdit] = useState<{ task: Task; custom: boolean; isNew: boolean } | null>(null);
  const [remove, setRemove] = useState<TaskView | null>(null);
  const live = week.tasks.filter((t) => !t.archived), removed = week.tasks.filter((t) => t.archived);
  const prog = taskProgress(live);
  const phase = phaseOf(week.number);
  const res = selectResources(s).filter((r) => week.resourceIds.includes(r.id));
  const review = [...s.reviews].reverse().find((r) => r.weekNumber === week.number);
  const prev = selectWeeks(s).filter((w) => w.number < week.number && w.number >= week.number - 2 && taskProgress(w.tasks).ratio < 1);
  const projects = selectProjects(s).filter((p) => p.status !== 'Archived' && p.weekNumbers.includes(week.number));
  const planMeta = (t: TaskView) => (t.progress.scheduledDate && isOpen(t) ? fmtShort(t.progress.scheduledDate) : undefined);
  const startRemove = (t: TaskView) => (hasHistory(s, t.id) ? setRemove(t) : removeTask(t.id));

  const deliverable = <Section title="Deliverable"><p>{week.deliverable}</p><ul className="mt-3 list-disc space-y-1 pl-5 text-sm marker:text-muted">{week.criteria.map((c) => <li key={c}>{c}</li>)}</ul></Section>;
  const resources = res.map((r) => <ResourceLink key={r.id} r={r} />);
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 flex items-center justify-between gap-3 text-sm text-muted">
        <span><Link className="underline-offset-4 hover:underline" to="/plan/year">Your year</Link> <span aria-hidden>/</span> {phase.title}</span>
        <span className="flex">{week.number > 1 && <Link aria-label={`Week ${week.number - 1}`} title="Previous week" className="inline-flex size-11 items-center justify-center rounded-md hover:bg-raised sm:size-9" to={`/plan/week/${week.number - 1}`}><ChevronLeft className="size-5" /></Link>}{week.number < 52 && <Link aria-label={`Week ${week.number + 1}`} title="Next week" className="inline-flex size-11 items-center justify-center rounded-md hover:bg-raised sm:size-9" to={`/plan/week/${week.number + 1}`}><ChevronRight className="size-5" /></Link>}</span>
      </nav>
      <header className="mb-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0"><h1 className="text-2xl font-semibold">Week {week.number}: {week.title}</h1><p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted"><span>{fmtRange(weekStart(s, week.number), weekEnd(s, week.number))}</span>{week.number === active ? <Badge tone="accent">Current week</Badge> : <Link className="text-accent underline decoration-control underline-offset-4 hover:decoration-accent" to="/plan">Go to current week</Link>}</p></div>
          <div className="flex flex-wrap gap-2"><Button onClick={() => setEditing(!editing)} aria-pressed={editing}>{editing ? 'Done editing' : 'Edit week'}</Button>{!editing && <Button variant="primary" onClick={() => setDialog('plan')}>Plan week</Button>}</div>
        </div>
        <div className="mt-5 flex max-w-md items-center gap-4"><Progress className="flex-1" label="Week progress" value={prog.ratio} /><span className="text-sm tabular-nums text-muted">{prog.done} of {prog.total} required{prog.remainingMinutes > 0 && `, ${fmtMinutes(prog.remainingMinutes)} left`}</span></div>
      </header>
      {editing && <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-accent-soft px-4 py-3 text-sm"><p>Your changes stay in this browser and survive app updates.</p><div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => setDialog('details')}>Edit week details</Button>{weekIsEdited(s, week.id, week.tasks.map((t) => t.id)) && <Button size="sm" onClick={() => setDialog('restore')}>Restore defaults</Button>}</div></div>}

      <div className="mb-6 empty:hidden"><MentorNote week={week.number} /></div>
      <details className="group mb-8 max-w-3xl rounded-lg border border-line bg-surface"><summary className="flex min-h-12 items-center justify-between gap-3 px-4 font-semibold">What this week is about<ChevronDown aria-hidden className="size-5 text-muted transition-transform group-open:rotate-180" /></summary><div className="border-t border-line px-4 py-4"><p>{week.overview}</p><h2 className="mb-2 mt-5 font-semibold">By the end of the week you will be able to</h2><ul className="list-disc space-y-1 pl-5 marker:text-muted">{week.objectives.map((o) => <li key={o}>{o}</li>)}</ul></div></details>

      <div className="grid gap-9 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {editing ? (
            <Section title="Edit tasks" action={<Button size="sm" onClick={() => setEdit({ task: blankTask(newId('task'), week.id), custom: true, isNew: true })}><Plus aria-hidden className="size-4" />Add task</Button>}>
              <Card><ul>{live.map((t, i) => <EditRow key={`${t.id}-${t.title}-${t.estimatedMinutes}`} task={t} index={i} count={live.length} onRemove={() => startRemove(t)} onEdit={() => { const { progress: _p, isCustom, archived: _a, ...task } = t; setEdit({ task, custom: isCustom, isNew: false }); }} />)}</ul></Card>
              {removed.length > 0 && <div className="mt-6"><h3 className="mb-2 font-semibold">Removed tasks</h3><ul className="divide-y divide-line">{removed.map((t) => <li key={t.id} className="flex items-center justify-between gap-3 text-sm"><span className="text-muted">{t.title}</span><Button variant="text" size="sm" onClick={() => restoreTask(t.id)} aria-label={`Restore ${t.title}`}>Restore</Button></li>)}</ul></div>}
            </Section>
          ) : live.length === 0 ? <EmptyState title="This week has no tasks" action={<Button variant="primary" onClick={() => setEditing(true)}>Edit week</Button>}>Add a task or restore the defaults.</EmptyState> : (
            <div className="space-y-7">{GROUPS.map(([title, cats]) => { const ts = live.filter((t) => (cats as readonly string[]).includes(t.category)); return ts.length > 0 && <section key={title} aria-label={title}><h2 className="mb-2 font-semibold">{title}</h2><Card><ul>{ts.map((t) => <TaskRow key={t.id} task={t} meta={planMeta(t)} hideCategory={cats.length === 1} />)}</ul></Card></section>; })}</div>
          )}
        </div>
        <aside className="min-w-0 space-y-8" aria-label="Week guide">
          {deliverable}
          {projects.map((p) => {
            const pr = projectProgress(p), nextStep = p.milestones.find((m) => !m.completedAt);
            return <Section key={p.id} title="Project this week"><Link className="font-medium text-accent underline decoration-control underline-offset-4 hover:decoration-accent" to={`/progress/projects/${p.id}`}>{p.title}</Link><p className="mt-1 text-sm text-muted">{pr.done} of {pr.total} milestones done.{nextStep && ` Next: ${nextStep.title}.`}</p><Progress className="mt-3" label={`${p.title} milestones`} value={pr.ratio} />{p.status === 'Planned' && week.number <= active && <Button className="mt-3" size="sm" onClick={() => saveProject({ ...p, status: 'Building' }, 'Project started')}>Mark project as started</Button>}</Section>;
          })}
          <Section title="Independent challenge"><p>{week.challenge}</p></Section>
          {prev.length > 0 && <Section title="Before this week"><p className="text-sm text-muted">These earlier weeks are unfinished. You can continue, but they build towards this one.</p><ul className="mt-2">{prev.map((w) => <li key={w.id}><Link className="inline-flex min-h-9 items-center text-sm font-medium text-accent underline decoration-control underline-offset-4 hover:decoration-accent" to={`/plan/week/${w.number}`}>Week {w.number}: {w.title}</Link></li>)}</ul></Section>}
          <div className="max-lg:hidden"><Section title="Resources">{resources}</Section></div>
          <details className="rounded-lg border border-line bg-surface lg:hidden"><summary className="flex min-h-12 items-center justify-between px-4 font-semibold">Resources <span className="text-sm font-normal text-muted">{res.length}</span></summary><div className="border-t border-line px-4 py-2">{resources}</div></details>
          <Section title="Reflection and review"><p className="text-sm text-muted">{review ? (review.completedAt ? 'This week has been reviewed.' : 'A review is in progress.') : 'Look back when the main work is done.'}</p><div className="mt-3 flex flex-wrap gap-2"><Link className={buttonClass('secondary', 'sm')} to={`/notes?new=1&week=${week.number}`}>Write a reflection</Link><Link className={buttonClass('secondary', 'sm')} to={`/progress/reviews?week=${week.number}`}>{review ? 'Open review' : 'Start review'}</Link></div></Section>
        </aside>
      </div>

      {dialog === 'plan' && <PlanDialog week={week.number} onClose={() => setDialog(null)} />}
      {dialog === 'details' && <WeekDetailsEditor week={week} onClose={() => setDialog(null)} />}
      <Confirm open={dialog === 'restore'} onClose={() => setDialog(null)} onConfirm={() => { restoreWeek(week.id, week.tasks.filter((t) => !t.isCustom).map((t) => t.id)); setEditing(false); }} title="Restore this week’s default content?" confirmLabel="Restore defaults"><p>Edits to the week and its default tasks are removed, and removed default tasks return. Your progress, notes and tasks you added are kept.</p></Confirm>
      <Confirm danger open={!!remove} onClose={() => setRemove(null)} onConfirm={() => remove && removeTask(remove.id)} title="Remove a task with progress?" confirmLabel="Remove task"><p>“{remove?.title}” has recorded progress, notes or study time. It will leave this week, but its history is kept and you can restore it.</p></Confirm>
      {edit && <TaskEditor key={edit.task.id} task={edit.task} draftKey={edit.isNew ? `new-task-${week.id}` : `task-${edit.task.id}`} title={edit.isNew ? 'Add a task' : 'Edit task'} siblings={live} onClose={() => setEdit(null)} onSave={(t) => (edit.isNew ? addTasks([t]) : editTask(t, edit.custom))} />}
      <p className={cx('mt-10 text-sm text-muted', prog.optionalTotal === 0 && 'hidden')}>{prog.optionalDone} of {prog.optionalTotal} optional done. Optional tasks never affect your progress.</p>
    </>
  );
}
