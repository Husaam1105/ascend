import { Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { HBars, ReviewChart, StudyChart } from '../components/charts';
import { Button, Card, Checkbox, Chips, Confirm, EmptyState, IconButton, Overlay, PageHeader, Section, SelectField, TabPanel, Tabs, TextField, AreaField } from '../components/ui';
import { phases } from '../data/phases';
import { canNotify, notifyOn, primeSound, soundOn } from '../lib/alerts';
import { bucketHours, categoryHours, dailyHours, plannedVsActual, projectProgress, rangeStart, reviewTotal, sessionDate, sessionsBetween, sumSeconds, taskProgress } from '../lib/analytics';
import { activeWeek, weekEnd, weekStart } from '../lib/calendar';
import { fmtHours, fmtMinutes, fmtShort, fmtTime, localDate } from '../lib/dates';
import { useData, useEnded, useFieldErrors, useNow, useToday } from '../lib/hooks';
import { setPref } from '../lib/prefs';
import { isOpen } from '../lib/schedule';
import { fmtClock, nextBreak, remaining } from '../lib/timer';
import { beginTimer, deleteSession, discardTimer, finishEarly, flagTask, pause, resume, saveSession, setTaskStatus } from '../store/actions';
import { selectProjects, selectResources, selectTaskMap, selectWeeks } from '../store/selectors';
import { markSeen, newId } from '../store/store';
import { CATEGORIES, SKILL_LEVELS, type Category, type Session, type TaskView } from '../types/domain';
import { LinkedMilestones } from './Milestones';
import { ResourceLink, useTaskParam } from './shared';

const TYPE = { focus: 'Focus', short: 'Short break', long: 'Long break' };

export function Focus() {
  const [tab, setTab] = useState<'timer' | 'analytics'>('timer');
  return <><PageHeader title="Focus" /><Tabs label="Focus sections" value={tab} onChange={setTab} items={[{ id: 'timer', label: 'Timer and sessions' }, { id: 'analytics', label: 'Analytics' }]} /><TabPanel id={tab}>{tab === 'timer' ? <TimerTab /> : <Analytics />}</TabPanel></>;
}
function TaskSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const s = useData();
  const active = activeWeek(s, useToday());
  const weeks = selectWeeks(s);
  const open = weeks.filter((w) => Math.abs(w.number - active) <= 2).map((w) => ({ w, ts: w.tasks.filter((t) => !t.archived && (isOpen(t) || t.id === value)) })).filter((x) => x.ts.length);
  const extra = value && !open.some((x) => x.ts.some((t) => t.id === value)) ? selectTaskMap(s).get(value) : undefined;
  return <SelectField label="Task (optional)" value={value} onChange={(e) => onChange(e.target.value)}><option value="">No task</option>{extra && <option value={extra.id}>{extra.title}</option>}{open.map(({ w, ts }) => <optgroup key={w.id} label={`Week ${w.number}`}>{ts.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</optgroup>)}</SelectField>;
}

/** What the student needs beside the clock, so nobody has to leave the page to remember the task. */
function TaskBrief({ task }: { task: TaskView }) {
  const s = useData();
  const { open } = useTaskParam();
  const res = selectResources(s).filter((r) => task.resourceIds.includes(r.id));
  return (
    <section aria-label="Task details" className="mt-8 w-full space-y-5 border-t border-line pt-6 text-left">
      {task.description && <p className="max-w-prose">{task.description}</p>}
      {task.criteria.length > 0 && <div><h2 className="mb-1 font-semibold">Done when</h2><ul className="list-disc space-y-1 pl-5 marker:text-muted">{task.criteria.map((c) => <li key={c}>{c}</li>)}</ul></div>}
      {res.length > 0 && <div><h2 className="mb-1 font-semibold">Resources</h2>{res.map((r) => <ResourceLink key={r.id} r={r} />)}</div>}
      <div className="flex flex-wrap gap-2"><Button onClick={() => open(task.id)}>Open task and notes</Button>{isOpen(task) && <Button onClick={() => setTaskStatus(task.id, 'completed')}>Mark task complete</Button>}</div>
    </section>
  );
}
function Alerts() {
  const [sound, setSound] = useState(soundOn());
  const [note, setNote] = useState(notifyOn());
  const [blocked, setBlocked] = useState(false);
  const toggleNote = async (on: boolean) => {
    if (!on) { setPref('notify', 'off'); setNote(false); return; }
    const ok = (await Notification.requestPermission()) === 'granted';
    if (ok) setPref('notify', 'on');
    setNote(ok); setBlocked(!ok);
  };
  return (
    <fieldset className="mt-6 w-full border-t border-line pt-4 text-left"><legend className="sr-only">When time is up</legend>
      <div className="flex flex-wrap gap-x-6"><Checkbox label="Play a sound when time is up" checked={sound} onChange={(v) => { setPref('sound', v ? 'on' : 'off'); setSound(v); if (v) primeSound(); }} />{canNotify() && <Checkbox label="Show a notification too" checked={note} onChange={(v) => void toggleNote(v)} />}</div>
      {blocked && <p role="alert" className="text-sm text-danger">Your browser is blocking notifications for this site. Allow them in the site settings, then try again.</p>}
    </fieldset>
  );
}
/** Stays until the student answers, so a finished session is never missed. */
function Ended({ session }: { session: Session }) {
  const s = useData();
  const task = selectTaskMap(s).get(session.taskId ?? '');
  const rest = nextBreak(s);
  const again = () => beginTimer({ type: 'focus', track: session.track, taskId: session.taskId, projectId: session.projectId, category: session.category });
  const done = task?.progress.status === 'completed';
  return (
    <section aria-label="Session finished" className="mx-auto max-w-xl py-4 sm:py-8">
      <h2 className="text-xl font-semibold">Session finished</h2>
      <p className="mt-1 text-muted">{session.focusedSeconds < 60 ? 'Less than a minute' : fmtMinutes(Math.floor(session.focusedSeconds / 60))} logged{session.track === 'sat' ? ' for SAT practice' : task ? ` on “${task.title}”` : ''}.</p>
      {task && done && <p className="mt-5 font-medium">The task is complete.</p>}
      {task && !done && task.criteria.length > 0 && <div className="mt-5"><h3 className="font-semibold">Is this true yet?</h3><ul className="mt-1 list-disc space-y-1 pl-5 marker:text-muted">{task.criteria.map((c) => <li key={c}>{c}</li>)}</ul></div>}
      <div className="mt-6 flex flex-wrap gap-2">
        {task && !done && <Button variant="primary" onClick={() => setTaskStatus(task.id, 'completed')}>Yes, mark task complete</Button>}
        {!done && <Button onClick={again}>{task ? 'Not yet, do another session' : 'Do another session'}</Button>}
        <Button onClick={() => beginTimer({ type: rest, track: 'technical' })}>Take a {s.settings.timer[rest]} min break</Button>
        <Button variant={done ? 'primary' : 'ghost'} onClick={() => markSeen(session.id)}>{done ? 'Choose what is next' : 'Stop for now'}</Button>
      </div>
      {task && !task.progress.difficult && <p className="mt-4 text-sm"><Button variant="text" size="sm" onClick={() => flagTask(task.id, '')}>This was difficult. Add it to revision</Button></p>}
      {task && done && <div className="mt-6"><LinkedMilestones taskId={task.id} /></div>}
    </section>
  );
}

function TimerTab() {
  const s = useData();
  const today = useToday();
  const t = s.timer;
  const ended = useEnded();
  const now = useNow(t?.status === 'running');
  const map = selectTaskMap(s);
  const sessions = [...s.sessions].sort((a, b) => b.start.localeCompare(a.start));
  const last = sessions[0];
  const lastTask = last && sessionDate(last) === today ? map.get(last.taskId ?? '') : undefined;
  const [track, setTrack] = useState<Session['track']>('technical');
  const [picked, setTaskId] = useState<string | null>(null);
  // Today's unfinished task stays selected until another is chosen.
  const taskId = picked ?? (lastTask && isOpen(lastTask) ? lastTask.id : '');
  const [projectId, setProjectId] = useState('');
  const [category, setCategory] = useState<Category | ''>('');
  const [edit, setEdit] = useState<Session | 'new' | null>(null);
  const [del, setDel] = useState<Session | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [limit, setLimit] = useState(10);
  const breakDue = !t && last?.source === 'timer' && last.focusedSeconds >= s.settings.timer.focus * 60 && now - Date.parse(last.end) < 20 * 60000 ? nextBreak(s) : null;
  const current = t?.taskId ? map.get(t.taskId) : undefined;
  const spent = t ? Math.max(0, t.durationSeconds - remaining(t, now)) : 0;
  const start = () => beginTimer({ type: 'focus', track, ...(track === 'technical' ? { taskId: taskId || undefined, projectId: projectId || undefined, category: taskId ? map.get(taskId)?.category : category || undefined } : {}) });
  return (
    <div className="space-y-12">
      {ended ? <Ended session={ended} /> : <section aria-label="Timer" className="mx-auto flex max-w-xl flex-col items-center py-4 text-center sm:py-8">
        <p className="font-medium text-muted">{t ? `${TYPE[t.type]}${t.status === 'paused' ? ', paused' : ''}` : 'Ready to focus'}</p>
        <p role="timer" aria-label="Time remaining" className="my-2 text-[clamp(4.5rem,20vw,8rem)] font-semibold leading-none tracking-tight tabular-nums">{fmtClock(t ? remaining(t, now) : s.settings.timer.focus * 60)}</p>
        {t?.type === 'focus' && <p className="mb-1 max-w-md text-lg font-semibold">{t.track === 'sat' ? 'SAT practice' : (current?.title ?? selectProjects(s).find((p) => p.id === t.projectId)?.title ?? 'No task selected')}</p>}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {!t && <Button variant="primary" className="min-w-40" onClick={start}><Play aria-hidden className="size-4" />Start focus</Button>}
          {!t && breakDue && <Button onClick={() => beginTimer({ type: breakDue, track: 'technical' })}>Take a {s.settings.timer[breakDue]} min break</Button>}
          {t && (t.status === 'running' ? <Button variant="primary" className="min-w-40" onClick={pause}><Pause aria-hidden className="size-4" />Pause</Button> : <Button variant="primary" className="min-w-40" onClick={resume}><Play aria-hidden className="size-4" />Resume</Button>)}
          {t && <Button onClick={finishEarly}>{t.type === 'focus' ? 'Finish and log' : 'End break'}</Button>}
          {t?.type === 'focus' && <Button variant="ghost" onClick={() => (spent >= 300 ? setDiscarding(true) : discardTimer(spent))}>Discard</Button>}
        </div>
        {!t && <div className="mt-8 w-full space-y-4 text-left">
          <Chips label="Type of study" value={track} onChange={setTrack} items={[{ id: 'technical', label: 'Technical' }, { id: 'sat', label: 'SAT' }]} />
          {track === 'technical' && <><TaskSelect value={taskId} onChange={setTaskId} /><div className="grid gap-4 sm:grid-cols-2"><SelectField label="Project (optional)" value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">No project</option>{selectProjects(s).filter((p) => p.status !== 'Archived').map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</SelectField>{!taskId && <SelectField label="Category (optional)" value={category} onChange={(e) => setCategory(e.target.value as Category | '')}><option value="">No category</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</SelectField>}</div></>}
        </div>}
        {t && <p className="mt-6 text-sm text-muted">You can leave this page or close the tab. The time is still counted correctly.</p>}
        {t?.type === 'focus' && current && <TaskBrief task={current} />}
        <Alerts />
      </section>}
      <Confirm danger open={discarding && !!t} onClose={() => setDiscarding(false)} onConfirm={() => discardTimer(spent)} title="Discard this session?" confirmLabel="Discard session"><p>{fmtMinutes(Math.floor(spent / 60))} of focus will not be logged. Choose “Finish and log” to keep it.</p></Confirm>
      <Section title="Sessions" action={<Button size="sm" onClick={() => setEdit('new')}><Plus aria-hidden className="size-4" />Log time</Button>}>
        {!sessions.length ? <EmptyState title="No sessions yet">Finish a focus session, or log time you studied away from the screen.</EmptyState> : <>
          <Card><ul className="divide-y divide-line">{sessions.slice(0, limit).map((x) => { const d = sessionDate(x); return <li key={x.id} className="flex items-center gap-3 py-1.5 pl-4 pr-2"><div className="min-w-0 flex-1 py-1"><p className="truncate font-medium">{x.track === 'sat' ? 'SAT practice' : (map.get(x.taskId ?? '')?.title ?? selectProjects(s).find((p) => p.id === x.projectId)?.title ?? x.category ?? 'Technical study')}</p><p className="text-xs text-muted">{d === today ? 'Today' : fmtShort(d)}, {fmtTime(x.start)}{x.source === 'manual' && ', logged by hand'}{x.notes && `. ${x.notes}`}</p></div><span className="text-sm tabular-nums">{x.focusedSeconds < 60 ? `${x.focusedSeconds} s` : fmtMinutes(x.focusedSeconds / 60)}</span><span className="flex"><IconButton label="Edit session" onClick={() => setEdit(x)}><Pencil className="size-4" /></IconButton><IconButton label="Delete session" onClick={() => setDel(x)}><Trash2 className="size-4" /></IconButton></span></li>; })}</ul></Card>
          {sessions.length > limit && <Button className="mt-3" onClick={() => setLimit(limit + 20)}>Show more</Button>}
        </>}
      </Section>
      {edit && <SessionEditor value={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      <Confirm danger open={!!del} onClose={() => setDel(null)} onConfirm={() => del && deleteSession(del.id)} title="Delete this session?" confirmLabel="Delete session"><p>Its time is removed from your totals. You can undo this for a few seconds.</p></Confirm>
    </div>
  );
}
function SessionEditor({ value, onClose }: { value: Session | null; onClose: () => void }) {
  const at = value ? new Date(value.start) : new Date();
  const hhmm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  const [f, setF] = useState({ date: localDate(at), time: hhmm, minutes: value ? String(Math.max(1, Math.round(value.focusedSeconds / 60))) : '30', track: value?.track ?? ('technical' as Session['track']), taskId: value?.taskId ?? '', notes: value?.notes ?? '' });
  const { errors, check } = useFieldErrors();
  const map = selectTaskMap(useData());
  const save = () => {
    const m = Number(f.minutes), start = new Date(`${f.date}T${f.time || '00:00'}`);
    if (!check({
      date: Number.isNaN(start.getTime()) ? 'Choose a date and time.' : start.getTime() > Date.now() && 'The start time is in the future.',
      minutes: !(m >= 1 && m <= 1440) && 'Enter 1 to 1440 minutes.',
    })) return;
    const same = value && Math.max(1, Math.round(value.focusedSeconds / 60)) === m;
    const seconds = same ? value.focusedSeconds : Math.round(m * 60);
    const sat = f.track === 'sat';
    saveSession({ id: value?.id ?? newId('session'), start: start.toISOString(), end: new Date(start.getTime() + seconds * 1000).toISOString(), focusedSeconds: seconds, source: value?.source ?? 'manual', track: f.track, taskId: sat ? undefined : f.taskId || undefined, projectId: sat ? undefined : value?.projectId, category: sat ? undefined : (map.get(f.taskId)?.category ?? value?.category), notes: f.notes.trim() });
    onClose();
  };
  return <Overlay open onClose={onClose} title={value ? 'Edit session' : 'Log study time'} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save session</Button></>}><div className="space-y-4"><div className="grid gap-4 sm:grid-cols-3"><TextField label="Date" error={errors.date} type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /><TextField label="Started at" type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /><TextField label="Minutes focused" error={errors.minutes} type="number" min={1} value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })} /></div><SelectField label="Type of study" value={f.track} onChange={(e) => setF({ ...f, track: e.target.value as Session['track'] })}><option value="technical">Technical</option><option value="sat">SAT</option></SelectField>{f.track === 'technical' && <TaskSelect value={f.taskId} onChange={(taskId) => setF({ ...f, taskId })} />}<AreaField label="Notes (optional)" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div></Overlay>;
}

function Analytics() {
  const s = useData();
  const today = useToday();
  const [range, setRange] = useState<'7' | '30' | 'phase' | 'all'>('7');
  const weeks = selectWeeks(s), active = activeWeek(s, today);
  const phase = phases.find((p) => active >= p.from && active <= p.to)!;
  const firstDay = s.sessions.reduce((d, x) => (sessionDate(x) < d ? sessionDate(x) : d), today);
  const from = range === '7' || range === '30' ? rangeStart(today, Number(range)) : range === 'phase' ? [weekStart(s, phase.from), today].sort()[0] : firstDay;
  const list = sessionsBetween(s.sessions, from, today);
  const tech = sumSeconds(list, 'technical'), sat = sumSeconds(list, 'sat');
  const inRange = range === 'phase' ? weeks.filter((w) => w.number >= phase.from && w.number <= phase.to) : range === 'all' ? weeks : weeks.filter((w) => weekStart(s, w.number) <= today && weekEnd(s, w.number) >= from);
  const tasks = taskProgress(inRange.flatMap((w) => w.tasks));
  const ms = selectProjects(s).filter((p) => p.status !== 'Archived').map(projectProgress);
  const daysCounted = (Date.parse(today) - Date.parse(from)) / 86400000 + 1;
  const goal = (h: number) => (h > 0 ? `goal ${Math.round((h * daysCounted) / 7 * 10) / 10} h` : 'no goal set');
  const planned = plannedVsActual(weeks.flatMap((w) => w.tasks), s.sessions).slice(-8);
  const reviews = s.reviews.flatMap((r) => { const total = reviewTotal(r); return total === null ? [] : [{ week: r.weekNumber, total }]; }).sort((a, b) => a.week - b.week);
  const levels = SKILL_LEVELS.slice(1).map((l) => ({ l, n: Object.values(s.skills).filter((x) => x.level === l).length }));
  const stat = (label: string, value: string, sub: string) => <div className="min-w-0"><dt className="text-sm text-muted">{label}</dt><dd className="text-xl font-semibold">{value}</dd><dd className="text-xs text-muted">{sub}</dd></div>;
  return (
    <div className="space-y-9">
      <Chips label="Period" value={range} onChange={setRange} items={[{ id: '7', label: '7 days' }, { id: '30', label: '30 days' }, { id: 'phase', label: 'This phase' }, { id: 'all', label: 'All time' }]} />
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
        {stat('Technical study', fmtHours(tech), goal(s.settings.technicalGoal))}{stat('SAT study', fmtHours(sat), goal(s.settings.satGoal))}{stat('Required tasks', `${tasks.done} of ${tasks.total}`, range === 'all' ? 'all weeks' : `in ${inRange.length === 1 ? 'this week' : `these ${inRange.length} weeks`}`)}{stat('Project milestones', `${ms.reduce((n, p) => n + p.done, 0)} of ${ms.reduce((n, p) => n + p.total, 0)}`, 'all time')}
      </dl>
      {list.length === 0 ? <EmptyState title="No study time in this period">Charts appear after your first logged session. They only ever show real sessions.</EmptyState> : <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="p-5"><StudyChart title={daysCounted > 31 ? 'Hours per week' : 'Hours per day'} data={bucketHours(dailyHours(s.sessions, from, today))} /></Card>
        <Card className="p-5"><h3 className="mb-4 text-sm font-medium">Hours by category</h3><HBars unit="h" items={categoryHours(list).map((c) => ({ name: c.name, value: c.hours }))} /></Card>
      </div>}
      <Section title="Planned and actual time">{planned.length ? <Card className="overflow-x-auto"><table className="w-full text-left text-sm tabular-nums"><thead><tr className="text-muted"><th className="px-4 py-2.5 font-medium">Task</th><th className="px-4 py-2.5 text-right font-medium">Planned</th><th className="px-4 py-2.5 text-right font-medium">Logged</th></tr></thead><tbody>{planned.map((p) => <tr key={p.id} className="border-t border-line"><td className="px-4 py-2.5">{p.title}</td><td className="whitespace-nowrap px-4 py-2.5 text-right">{fmtMinutes(p.planned)}</td><td className="whitespace-nowrap px-4 py-2.5 text-right">{fmtMinutes(p.actual)}</td></tr>)}</tbody></table></Card> : <p className="text-sm text-muted">Link a focus session to a task to compare its estimate with the time it took.</p>}</Section>
      <div className="grid gap-9 lg:grid-cols-2">
        <Section title="Skill levels">{Object.keys(s.skills).length ? <Card className="p-5"><ul className="space-y-1 text-sm">{levels.map(({ l, n }) => <li key={l} className="flex justify-between"><span>{l}</span><span className="tabular-nums">{n}</span></li>)}</ul></Card> : <p className="text-sm text-muted">No skill levels are set yet.</p>}</Section>
        <Section title="Mentor reviews">{reviews.length ? <Card className="p-5"><ReviewChart data={reviews} /></Card> : <p className="text-sm text-muted">Fully scored reviews appear here.</p>}</Section>
      </div>
    </div>
  );
}
