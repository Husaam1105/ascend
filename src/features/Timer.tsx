import { Pause, Play, X } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, Checkbox, Chips, Confirm, IconButton, Overlay, SelectField, TextField, AreaField } from '../components/ui';
import { canNotify, notifyOn, primeSound, soundOn } from '../lib/alerts';
import { sessionDate } from '../lib/analytics';
import { activeWeek } from '../lib/calendar';
import { fmtMinutes, localDate } from '../lib/dates';
import { useData, useEnded, useFieldErrors, useNow, useToday } from '../lib/hooks';
import { setPref } from '../lib/prefs';
import { isOpen } from '../lib/schedule';
import { fmtClock, nextBreak, remaining } from '../lib/timer';
import { beginTimer, discardTimer, finishEarly, flagTask, pause, resume, saveSession, setTaskStatus } from '../store/actions';
import { selectProjects, selectResources, selectTaskMap, selectWeeks } from '../store/selectors';
import { markSeen, newId } from '../store/store';
import { CATEGORIES, type Category, type Session, type TaskView } from '../types/domain';
import { LinkedMilestones } from './Milestones';
import { ResourceLink, useTaskParam } from './shared';

const TYPE = { focus: 'Focus', short: 'Short break', long: 'Long break' };

export function TaskSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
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

/** The focus timer. It lives on Today, so starting work never means changing page. */
export function TimerPanel({ onClose }: { onClose?: () => void }) {
  const s = useData();
  const today = useToday();
  const t = s.timer;
  const ended = useEnded();
  const now = useNow(t?.status === 'running');
  const map = selectTaskMap(s);
  const last = s.sessions.reduce<Session | undefined>((a, x) => (!a || x.start > a.start ? x : a), undefined);
  const lastTask = last && sessionDate(last) === today ? map.get(last.taskId ?? '') : undefined;
  const [track, setTrack] = useState<Session['track']>('technical');
  const [picked, setTaskId] = useState<string | null>(null);
  // Today's unfinished task stays selected until another is chosen.
  const taskId = picked ?? (lastTask && isOpen(lastTask) ? lastTask.id : '');
  const [projectId, setProjectId] = useState('');
  const [category, setCategory] = useState<Category | ''>('');
  const [discarding, setDiscarding] = useState(false);
  const breakDue = !t && last?.source === 'timer' && last.focusedSeconds >= s.settings.timer.focus * 60 && now - Date.parse(last.end) < 20 * 60000 ? nextBreak(s) : null;
  const current = t?.taskId ? map.get(t.taskId) : undefined;
  const spent = t ? Math.max(0, t.durationSeconds - remaining(t, now)) : 0;
  const start = () => beginTimer({ type: 'focus', track, ...(track === 'technical' ? { taskId: taskId || undefined, projectId: projectId || undefined, category: taskId ? map.get(taskId)?.category : category || undefined } : {}) });
  return (
    <div id="timer" className="mb-9 scroll-mt-20"><Card className="relative px-4 sm:px-8">
      {!t && !ended && onClose && <span className="absolute right-2 top-2"><IconButton label="Close timer" onClick={onClose}><X className="size-4" /></IconButton></span>}
      {ended ? <Ended session={ended} /> : <section aria-label="Timer" className="mx-auto flex max-w-xl flex-col items-center py-6 text-center sm:py-8">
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
    </Card></div>
  );
}
export function SessionEditor({ value, onClose }: { value: Session | null; onClose: () => void }) {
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
