import { Play } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Banner, Button, buttonClass, Card, Checkbox, Chips, EmptyState, PageHeader, Progress, Section } from '../components/ui';
import { YearLine } from '../components/YearLine';
import { dailyHours, projectProgress, rangeStart, sessionsBetween, sumSeconds, taskProgress } from '../lib/analytics';
import { weekStart } from '../lib/calendar';
import { diffDays, fmtFull, fmtHours, fmtLong, fmtMinutes, fmtShort, localDate, relativeDay } from '../lib/dates';
import { useData, useToday } from '../lib/hooks';
import { dueRevisions } from '../lib/revision';
import { capacityOn, deadlineWarnings, examOn, GRACE, leftMinutes } from '../lib/schedule';
import { todayPlan } from '../lib/today';
import { beginTimer, setTaskStatus, toggleMilestone } from '../store/actions';
import { backupName, downloadText, makeBackup } from '../store/persistence';
import { selectProjects, selectWeeks } from '../store/selectors';
import { getData, toast, update } from '../store/store';
import { CatchUpDialog } from './CatchUpDialog';
import { MentorNote } from './MentorNote';
import { readyMilestones } from './milestoneData';
import { PlanDialog } from './PlanDialog';
import { MentorBadge, TaskRow, taskTime, useStartFocus, useTaskParam } from './shared';

const StudyChart = lazy(() => import('../components/charts').then((m) => ({ default: m.StudyChart })));

export function backupNow() {
  downloadText(backupName(), makeBackup(getData()));
  update((s) => ({ ...s, settings: { ...s.settings, lastBackupAt: new Date().toISOString() } }));
  toast('Backup downloaded');
}
/** A ticked item leaves its place, so the keyboard moves on to the one that replaces it. */
const refocus = (selector: string) => requestAnimationFrame(() => (document.querySelector<HTMLElement>(selector) ?? document.getElementById('main'))?.focus());
function Goal({ label, seconds, goal }: { label: string; seconds: number; goal: number }) {
  return <div><div className="mb-1.5 flex justify-between gap-3 text-sm"><span>{label}</span><span className="tabular-nums text-muted">{fmtHours(seconds)}{goal > 0 && ` of ${goal} h`}</span></div>{goal > 0 && <Progress label={`${label} time this week`} value={seconds / 3600 / goal} />}</div>;
}

export function Today() {
  const s = useData();
  const today = useToday();
  const weeks = selectWeeks(s);
  const { open, done, late, undated, minutes, suggested, next, week } = todayPlan(s, weeks, today);
  const focus = useStartFocus();
  const { open: openTask } = useTaskParam();
  const [range, setRange] = useState<'7' | '30'>('7');
  const [planning, setPlanning] = useState(false);
  const [catching, setCatching] = useState(false);
  const [allLate, setAllLate] = useState(false);
  const exam = examOn(s.exams, today)[0];
  const prog = taskProgress(week.tasks);
  const start = weekStart(s, week.number);
  const before = today < s.settings.startDate;
  const weekSessions = sessionsBetween(s.sessions, start, today);
  const due = dueRevisions(s, today);
  const planned = open.reduce((n, t) => n + (minutes.get(t.id) ?? 0), 0);
  const capacity = capacityOn(s, today);
  const lateMinutes = late.reduce((n, t) => n + leftMinutes(s, t), 0);
  const ready = readyMilestones(s);
  const lead = next && open.includes(next) ? next : null;
  const rest = open.filter((t) => t !== lead);
  const dates = [...s.deadlines.map((d) => ({ id: d.id, name: d.name, date: d.date })), ...s.exams.map((e) => ({ id: e.id, name: e.name, date: e.start }))].filter((d) => d.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const milestones = selectProjects(s).filter((p) => p.status !== 'Archived' && p.status !== 'Completed' && (p.weekNumbers.includes(week.number) || projectProgress(p).done > 0)).map((p) => ({ p, m: p.milestones.find((m) => !m.completedAt) })).filter((x) => x.m && !ready.some((r) => r.m.id === x.m!.id)).slice(0, 3);
  const sinceBackup = diffDays(s.settings.lastBackupAt ? localDate(new Date(s.settings.lastBackupAt)) : s.settings.startDate, today);
  const remind = s.settings.backupReminderDays > 0 && sinceBackup >= s.settings.backupReminderDays && Object.keys(s.progress).length > 0;
  const data = dailyHours(s.sessions, rangeStart(today, Number(range)), today);
  const finished = !open.length && done.length > 0;

  return (
    <>
      <PageHeader title={s.profile.name ? `Make today count, ${s.profile.name}` : 'Make today count'}>{fmtLong(today)}. Week {week.number}: {week.title}</PageHeader>
      <div className="mb-8"><YearLine weeks={weeks} active={week.number} /></div>
      <div className="mb-6 space-y-3 empty:hidden">
        {exam && <Banner tone="warn" title={`${exam.name} until ${fmtShort(exam.end)}`} action={<Link className={buttonClass('secondary', 'sm')} to="/revision">Light revision</Link>}>{exam.mode === 'pause' ? 'Technical work is paused. Nothing is expected here until exams end.' : `Technical work is limited to ${exam.reducedMinutes} minutes a day.`}</Banner>}
        {before && <Banner title={`Week 1 starts ${fmtFull(s.settings.startDate)}`}>You can begin early. Anything you finish now counts.</Banner>}
        {remind && <Banner title={s.settings.lastBackupAt ? `Your last backup was ${sinceBackup} days ago` : 'You have not made a backup yet'} action={<Button size="sm" onClick={backupNow}>Download backup</Button>}>Progress lives only in this browser.</Banner>}
        {deadlineWarnings(s).map((w) => <Banner key={w} tone="warn" title="An application date may be at risk" action={<Link className={buttonClass('secondary', 'sm')} to="/academics?tab=exams">Review the calendar</Link>}>{w}</Banner>)}
      </div>
      <div className="mb-8 empty:hidden"><MentorNote week={week.number} dismissible /></div>

      <div className="grid gap-9 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-9">
          {finished && <Card className="p-5 sm:p-7"><h2 className="text-xl font-semibold">Today’s plan is done</h2><p className="mt-1 max-w-prose text-muted">You completed {done.length} {done.length === 1 ? 'task' : 'tasks'}. Stopping here is a good choice.</p><div className="mt-5 flex flex-wrap gap-2"><Link className={buttonClass('primary')} to="/journal?new=1">Write a short reflection</Link>{due.length > 0 && <Link className={buttonClass()} to="/revision">Review {due.length} due {due.length === 1 ? 'item' : 'items'}</Link>}{next && <Button variant="ghost" onClick={() => openTask(next.id)}>Look at the next task</Button>}</div></Card>}
          {next || done.length > 0 ? <Section title={finished ? 'Done today' : suggested ? 'Suggested for today' : 'Today’s plan'} action={open.length > 0 && <span className="text-sm tabular-nums text-muted">{planned ? `${fmtMinutes(planned)} ${suggested ? 'suggested' : 'left'}` : 'Today’s time is used'}</span>}>
            {open.length + done.length > 0 ? <Card><ul>
              {lead && <li data-lead className="flex items-start gap-1 border-b border-line px-2 pb-5 pt-3 last:border-b-0 sm:px-3">
                <Checkbox hideLabel checked={false} onChange={() => { setTaskStatus(lead.id, 'completed'); refocus('[data-lead] input'); }} label={`Mark “${lead.title}” done`} />
                <div className="min-w-0 flex-1 pr-2 pt-1.5">
                  <h3 className="text-xl font-semibold">{lead.title}</h3>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm tabular-nums text-muted"><span>{lead.category}</span><span>{taskTime(lead, minutes.get(lead.id))}</span>{lead.progress.status === 'in-progress' && <Badge tone="accent">In progress</Badge>}<MentorBadge taskId={lead.id} /></p>
                  <p className="mt-2 max-w-prose">{lead.description}</p>
                  <div className="mt-4 flex flex-wrap gap-2"><Button variant="primary" onClick={() => focus(lead)}><Play aria-hidden className="size-4" />{lead.progress.status === 'in-progress' ? 'Continue task' : 'Start next task'}</Button><Button onClick={() => openTask(lead.id)}>See details</Button></div>
                </div>
              </li>}
              {[...rest, ...done].map((t) => <TaskRow key={t.id} task={t} minutes={minutes.get(t.id)} meta={!suggested && t.progress.status !== 'completed' && !minutes.get(t.id) ? 'Enough for today' : undefined} />)}
            </ul></Card>
              : <EmptyState title="Nothing is planned for today" action={<>{next && !late.length && <Button onClick={() => focus(next)}>Start “{next.title}” early</Button>}<Link className={buttonClass()} to="/week">View the week</Link></>}>{late.length ? 'Rest, or catch up on the work below.' : next?.progress.scheduledDate ? `The next task is planned for ${fmtLong(next.progress.scheduledDate)}. Rest, or get ahead with it.` : 'Open your week to choose something.'}</EmptyState>}
            {!suggested && planned > capacity + GRACE && capacity > 0 && <p className="mt-3 text-sm text-muted">This is more than the {fmtMinutes(capacity)} you set aside for a study day. Move something if it feels like too much.</p>}
            {suggested && <p className="mt-3 text-sm text-muted">This week has no dates yet. <button type="button" className="min-h-11 font-medium text-accent underline underline-offset-4 sm:min-h-9" onClick={() => setPlanning(true)}>Plan the week</button></p>}
          </Section> : <EmptyState title="All required work is complete" action={<Link className={buttonClass('primary')} to="/roadmap">Open the roadmap</Link>}>Every required task in the plan is done. Optional tasks are still available.</EmptyState>}
          {late.length > 0 && <Section title="Carried over" action={<Button size="sm" variant={open.length ? 'secondary' : 'primary'} onClick={() => setCatching(true)}>Fit these in</Button>}>
            <p className="mb-3 text-sm text-muted">{late.length} {late.length === 1 ? 'task' : 'tasks'} from earlier days, {fmtMinutes(lateMinutes)}. {late.length === 1 ? 'It is' : 'They are'} not part of today’s plan.</p>
            <Card><ul>{(allLate ? late : late.slice(0, 3)).map((t) => <TaskRow key={t.id} task={t} meta={t.progress.scheduledDate ? `From ${fmtShort(t.progress.scheduledDate)}` : `From week ${Number(t.weekId.slice(-2))}`} />)}</ul></Card>
            {late.length > 3 && <Button className="mt-3" size="sm" onClick={() => setAllLate(!allLate)}>{allLate ? 'Show fewer' : `Show all ${late.length}`}</Button>}
          </Section>}
          {!suggested && undated.length > 0 && <Section title="No day yet" action={<Button size="sm" onClick={() => setPlanning(true)}>Plan the week</Button>}>
            <p className="mb-3 text-sm text-muted">{undated.length === 1 ? 'This task belongs to this week but has no date.' : 'These tasks belong to this week but have no date.'}</p>
            <Card><ul>{undated.map((t) => <TaskRow key={t.id} task={t} />)}</ul></Card>
          </Section>}
          <Section title="Study activity" action={<Chips label="Period" value={range} onChange={setRange} items={[{ id: '7', label: '7 days' }, { id: '30', label: '30 days' }]} />}>
            <Card className="p-4 sm:p-5">{data.some((d) => d.technical + d.sat > 0) ? <Suspense fallback={<p className="h-64 text-sm text-muted">Loading chart…</p>}><StudyChart title={`Hours studied, last ${range} days`} data={data} /></Suspense> : <p className="py-6 text-sm text-muted">No sessions in this period. Finish a focus session and it appears here.</p>}</Card>
          </Section>
        </div>
        <div className="min-w-0 space-y-9">
          <Section title="This week" action={<Link className="text-sm font-medium text-accent underline decoration-control underline-offset-4 hover:decoration-accent" to="/week">View week</Link>}>
            <Card className="space-y-5 p-5">
              <div><div className="mb-1.5 flex justify-between gap-3 text-sm"><span>Required tasks</span><span className="tabular-nums text-muted">{prog.done} of {prog.total}</span></div><Progress label="Required tasks this week" value={prog.ratio} /></div>
              <Goal label="Technical study" seconds={sumSeconds(weekSessions, 'technical')} goal={s.settings.technicalGoal} />
              <Goal label="SAT study" seconds={sumSeconds(weekSessions, 'sat')} goal={s.settings.satGoal} />
              {s.settings.satGoal > 0 && !s.timer && <Link to="/focus" onClick={() => beginTimer({ type: 'focus', track: 'sat' })} className={buttonClass('secondary', 'sm')}>Start SAT practice</Link>}
            </Card>
          </Section>
          {due.length > 0 && <Section title="Revision due" action={<Link className="text-sm font-medium text-accent underline decoration-control underline-offset-4 hover:decoration-accent" to="/revision">Review</Link>}><Card><ul className="divide-y divide-line">{due.slice(0, 4).map((r) => <li key={r.id} className="px-4 py-3 text-sm"><span className="font-medium">{r.concept}</span><span className="block text-xs text-muted">Due {relativeDay(r.nextDate, today).toLowerCase()}</span></li>)}</ul></Card></Section>}
          {ready.length > 0 && <Section title="Finished a milestone?"><Card className="px-4"><ul className="divide-y divide-line">{ready.slice(0, 4).map(({ p, m, task }) => <li data-ready key={m.id} className="py-2"><Checkbox checked={false} onChange={() => { toggleMilestone(p.id, m); refocus('[data-ready] input'); }} label={<><span className="font-medium">{m.title}</span><span className="block text-xs text-muted">{p.title}, from “{task.title}”. {m.criteria}</span></>} /></li>)}</ul></Card></Section>}
          {milestones.length > 0 && <Section title="Project milestones"><Card><ul className="divide-y divide-line">{milestones.map(({ p, m }) => <li key={p.id}><Link to={`/projects/${p.id}`} className="block px-4 py-3 text-sm hover:bg-raised"><span className="font-medium">{m!.title}</span><span className="block text-xs text-muted">{p.title}{m!.dueDate ? `, due ${fmtShort(m!.dueDate)}` : ''}</span></Link></li>)}</ul></Card></Section>}
          {dates.length > 0 && <Section title="Coming up"><Card><ul className="divide-y divide-line">{dates.map((d) => <li key={d.id} className="flex justify-between gap-3 px-4 py-3 text-sm"><span className="font-medium">{d.name}</span><span className="shrink-0 tabular-nums text-muted">{relativeDay(d.date, today)}</span></li>)}</ul></Card></Section>}
        </div>
      </div>
      {planning && <PlanDialog week={week.number} onClose={() => setPlanning(false)} />}
      {catching && <CatchUpDialog onClose={() => setCatching(false)} />}
    </>
  );
}
