import { ExternalLink, Flag, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Badge, Checkbox, cx, IconButton, Textarea } from '../components/ui';
import { fmtMinutes } from '../lib/dates';
import { useData } from '../lib/hooks';
import { beginTimer, setTaskStatus, switchTimer } from '../store/actions';
import { selectMentorTasks } from '../store/selectors';
import { getData, useStore } from '../store/store';
import type { Resource, TaskStatus, TaskView } from '../types/domain';

export const STATUS_LABEL: Record<TaskStatus, string> = { 'not-started': 'Not started', 'in-progress': 'In progress', completed: 'Completed', deferred: 'Deferred', skipped: 'Skipped' };

/** The open task lives in the URL, so it can be linked to and the Back button closes it. */
export function useTaskParam() {
  const [params, setParams] = useSearchParams();
  return {
    taskId: params.get('task'),
    open: (id: string) => setParams((p) => { p.set('task', id); return p; }),
    close: () => setParams((p) => { p.delete('task'); return p; }, { replace: true }),
  };
}
export function useStartFocus() {
  const nav = useNavigate();
  return (t?: TaskView) => {
    const cur = getData().timer;
    if (cur?.type === 'focus' && t && cur.taskId !== t.id) { useStore.setState({ pendingStart: t.id }); return; }
    // Starting work ends a break. There is nothing to lose, so it does not ask.
    if (cur && cur.type !== 'focus' && t) switchTimer(t);
    else if (!cur) beginTimer({ type: 'focus', track: 'technical', taskId: t?.id, category: t?.category });
    nav('/?timer=1');
  };
}

/** Time for a task. A task split over several days shows today's part first. */
export const taskTime = (t: TaskView, today?: number) => (today !== undefined && today > 0 && today < t.estimatedMinutes ? `${fmtMinutes(today)} today, ${fmtMinutes(t.estimatedMinutes)} in all` : fmtMinutes(t.estimatedMinutes));

export function MentorBadge({ taskId }: { taskId: string }) {
  const s = useData();
  return selectMentorTasks(s).has(taskId) ? <Badge tone="accent">From {s.profile.mentorName || 'your mentor'}</Badge> : null;
}

export function TaskRow({ task, meta, hideCategory, minutes }: { task: TaskView; meta?: string; hideCategory?: boolean; minutes?: number }) {
  const { open } = useTaskParam();
  const focus = useStartFocus();
  const st = task.progress.status;
  const done = st === 'completed';
  return (
    <li className="flex items-center gap-1 border-b border-line px-2 py-1 last:border-b-0 sm:px-3">
      <Checkbox hideLabel checked={done} onChange={(v) => setTaskStatus(task.id, v ? 'completed' : 'not-started')} label={`Mark “${task.title}” ${done ? 'not done' : 'done'}`} />
      <button type="button" onClick={() => open(task.id)} className="group min-h-12 min-w-0 flex-1 rounded-sm py-1.5 pr-1 text-left">
        <span className={cx('block font-medium group-hover:underline underline-offset-4', done && 'text-muted line-through decoration-1')}>{task.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          {!hideCategory && <span>{task.category}</span>}<span className="tabular-nums">{done ? fmtMinutes(task.estimatedMinutes) : taskTime(task, minutes)}</span><MentorBadge taskId={task.id} />
          {meta && <span>{meta}</span>}{task.optional && <span>Optional</span>}{task.isCustom && !selectMentorTasks(getData()).has(task.id) && <span>Added</span>}
          {task.progress.notes && <span>Has notes</span>}
          {task.progress.difficult && <span className="inline-flex items-center gap-1 text-warn"><Flag aria-hidden className="size-3" />Difficult</span>}
          {st !== 'not-started' && !done && <Badge tone={st === 'in-progress' ? 'accent' : 'warn'}>{STATUS_LABEL[st]}</Badge>}
        </span>
      </button>
      {!done && <IconButton label={`Start focus on ${task.title}`} onClick={() => focus(task)}><Play className="size-4" /></IconButton>}
    </li>
  );
}

export function ResourceLink({ r }: { r: Resource }) {
  return (
    <a href={r.url} target="_blank" rel="noreferrer" className="group flex min-h-11 items-start gap-3 rounded-sm py-1.5">
      <ExternalLink aria-hidden className="mt-1 size-4 shrink-0 text-muted group-hover:text-accent" />
      <span className="min-w-0"><span className="block text-sm font-medium underline-offset-4 group-hover:underline">{r.title}<span className="sr-only"> (opens in a new tab)</span></span><span className="block text-xs text-muted">{r.provider}, {r.type.toLowerCase()}</span></span>
    </a>
  );
}

/** Saves when focus leaves, and also when the component closes, so typed text is never lost. */
export function AutoSaveText({ value, onSave, ...p }: { value: string; onSave: (v: string) => void } & Omit<React.ComponentProps<typeof Textarea>, 'value' | 'onChange' | 'onBlur'>) {
  const [text, setText] = useState(value);
  const latest = useRef({ text, value, onSave });
  useEffect(() => { latest.current = { text, value, onSave }; });
  const flush = () => { const l = latest.current; if (l.text !== l.value) l.onSave(l.text); };
  useEffect(() => {
    const f = () => { const l = latest.current; if (l.text !== l.value) l.onSave(l.text); };
    window.addEventListener('pagehide', f);
    return () => { window.removeEventListener('pagehide', f); f(); };
  }, []);
  return <Textarea {...p} value={text} onChange={(e) => setText(e.target.value)} onBlur={flush} />;
}
