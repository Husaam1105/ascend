import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, Banner, Button, Card, Confirm, cx, EmptyState, Field, PageHeader, Section, Select, SelectField } from '../components/ui';
import { projectProgress, reviewGuidance, reviewTotal, sessionsBetween, sumSeconds, taskProgress } from '../lib/analytics';
import { activeWeek, weekEnd, weekStart } from '../lib/calendar';
import { fmtFull, fmtHours, fmtRange, fmtShort, localDate } from '../lib/dates';
import { useData, useFieldErrors, useToday } from '../lib/hooks';
import { assignTask, deleteReview, saveReview } from '../store/actions';
import { selectProjects, selectTaskMap, selectWeeks } from '../store/selectors';
import { newId } from '../store/store';
import type { Review as R, Task, WeekView } from '../types/domain';
import { PROMPTS } from './Journal';
import { AutoSaveText, STATUS_LABEL, TaskRow, useTaskParam } from './shared';
import { blankTask, TaskEditor } from './TaskEditor';

export function Review() {
  const s = useData();
  const today = useToday();
  const active = activeWeek(s, today);
  const [params, setParams] = useSearchParams();
  const q = Number(params.get('week'));
  const number = Number.isInteger(q) && q >= 1 && q <= 52 ? q : active;
  const week = selectWeeks(s)[number - 1];
  const review = [...s.reviews].reverse().find((r) => r.weekNumber === number);
  const prog = taskProgress(week.tasks);
  const ses = sessionsBetween(s.sessions, weekStart(s, number), weekEnd(s, number));
  const milestones = selectProjects(s).flatMap((p) => p.milestones.filter((m) => m.completedAt && localDate(new Date(m.completedAt)) >= weekStart(s, number) && localDate(new Date(m.completedAt)) <= weekEnd(s, number)).map((m) => `${p.title}: ${m.title}`));
  const active_ = selectProjects(s).filter((p) => p.weekNumbers.includes(number));
  const mentor = s.profile.mentorName || 'your mentor';
  const start = () => saveReview({ id: newId('review'), weekNumber: number, rubric: s.settings.rubric, scores: {}, reflection: {}, feedback: '', priorities: '', createdAt: new Date().toISOString(), assignedTaskIds: [] }, 'Review started');
  const past = [...s.reviews].sort((a, b) => b.weekNumber - a.weekNumber).filter((r) => r.weekNumber !== number);
  return (
    <>
      <PageHeader title="Weekly review">{`Reflect first, then go through the week with ${mentor}.`}</PageHeader>
      <div className="mb-8 max-w-sm"><SelectField label="Week" value={number} onChange={(e) => setParams({ week: e.target.value })}>{selectWeeks(s).map((w) => <option key={w.id} value={w.number}>{w.number}: {w.title}{w.number === active ? ' (current)' : ''}</option>)}</SelectField></div>
      <Section title="What happened"><p className="mb-3 text-sm text-muted">{fmtRange(weekStart(s, number), weekEnd(s, number))}</p>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">{([['Required tasks', `${prog.done} of ${prog.total}`], ['Technical study', fmtHours(sumSeconds(ses, 'technical'))], ['SAT study', fmtHours(sumSeconds(ses, 'sat'))], ['Flagged difficult', String(week.tasks.filter((t) => t.progress.difficult).length)]] as const).map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="text-xl font-semibold">{v}</dd></div>)}</dl>
        {(milestones.length > 0 || active_.length > 0) && <p className="mt-4 text-sm">{milestones.length ? `Milestones finished: ${milestones.join(', ')}.` : `Related projects: ${active_.map((p) => `${p.title} (${projectProgress(p).done} of ${projectProgress(p).total})`).join(', ')}.`}</p>}
      </Section>
      <div className="mt-10">{review ? <Editor key={review.id} r={review} /> : <EmptyState title="This week has not been reviewed" action={<Button variant="primary" onClick={start}>Start review</Button>}>Not reviewed is not a score of zero. Start when the main work is done.</EmptyState>}</div>
      {past.length > 0 && <div className="mt-12"><Section title="Other reviews"><Card><ul className="divide-y divide-line">{past.map((r) => { const t = reviewTotal(r); return <li key={r.id}><button type="button" className="flex min-h-12 w-full items-center justify-between gap-4 px-4 py-2 text-left hover:bg-raised" onClick={() => setParams({ week: String(r.weekNumber) })}><span className="font-medium">Week {r.weekNumber}</span><span className="text-sm tabular-nums text-muted">{t === null ? 'Not fully scored' : `${t} of 100`}</span></button></li>; })}</ul></Card></Section></div>}
    </>
  );
}
/** The week's actual work, so scores rest on something both people can see. */
function Evidence({ week }: { week: WeekView }) {
  const s = useData();
  const { open } = useTaskParam();
  const reason = (id: string) => s.revisions.find((x) => x.sourceType === 'task' && x.sourceId === id && x.status === 'active')?.reason;
  return (
    <section aria-label="Work from this week" className="min-w-0"><h3 className="mb-3 text-lg font-semibold">Work from this week</h3>
      <Card><ul className="divide-y divide-line">{week.tasks.filter((t) => !t.archived).map((t) => {
        const p = t.progress;
        return <li key={t.id} className="px-4 py-3 text-sm">
          <div className="flex items-start justify-between gap-3"><button type="button" className="min-h-6 min-w-0 text-left font-medium underline-offset-4 hover:text-accent hover:underline" onClick={() => open(t.id)}>{t.title}</button><Badge tone={p.status === 'completed' ? 'success' : p.status === 'in-progress' ? 'accent' : p.status === 'not-started' ? 'neutral' : 'warn'}>{STATUS_LABEL[p.status]}</Badge></div>
          {p.difficult && <p className="mt-1 text-warn">Flagged difficult{reason(t.id) && `: ${reason(t.id)}`}</p>}
          {p.notes?.trim() && <p className="mt-1 max-w-prose whitespace-pre-line text-muted">{p.notes}</p>}
          {p.reference && <p className="mt-1"><a className="inline-flex min-h-6 items-center font-medium text-accent underline decoration-control underline-offset-4 hover:decoration-accent" href={p.reference} target="_blank" rel="noreferrer">See the work<span className="sr-only"> for {t.title} (opens in a new tab)</span></a></p>}
        </li>;
      })}</ul></Card>
      <h4 className="mt-5 font-semibold">Deliverable</h4><p>{week.deliverable}</p><ul className="mt-2 list-disc space-y-1 pl-5 text-sm marker:text-muted">{week.criteria.map((c) => <li key={c}>{c}</li>)}</ul>
    </section>
  );
}
function Editor({ r }: { r: R }) {
  const s = useData();
  const [assign, setAssign] = useState<Task | null>(null);
  const [del, setDel] = useState(false);
  const total = reviewTotal(r);
  const save = (patch: Partial<R>, m?: string) => { const cur = s.reviews.find((x) => x.id === r.id); if (cur) saveReview({ ...cur, ...patch }, m); };
  const tasks = r.assignedTaskIds.map((id) => selectTaskMap(s).get(id)).filter((t) => t !== undefined);
  const target = Math.min(52, r.weekNumber + 1);
  const missing = r.rubric.filter((c) => r.scores[c.id] === undefined).length;
  const { errors, check, clear } = useFieldErrors();
  const complete = () => { if (check(Object.fromEntries(r.rubric.map((c) => [c.id, r.scores[c.id] === undefined && 'Choose a score to finish.'])))) save({ completedAt: new Date().toISOString() }, 'Review completed'); };
  const who = s.profile.mentorName || 'your mentor';
  const locked = !!r.completedAt;
  const week = selectWeeks(s)[r.weekNumber - 1];
  const text = (label: string, value: string) => <div key={label}><dt className="text-sm font-medium">{label}</dt><dd className={cx('max-w-prose whitespace-pre-line', !value.trim() && 'text-muted')}>{value.trim() || 'Nothing written'}</dd></div>;
  return (
    <div className="space-y-12">
      {locked && <Banner tone="success" title={`Review completed ${fmtFull(localDate(new Date(r.completedAt!)))}`} action={<Button size="sm" onClick={() => save({ completedAt: undefined }, 'Review reopened')}>Reopen to edit</Button>} />}
      <Section title="Your reflection">
        {locked ? <dl className="grid gap-5 md:grid-cols-2">{PROMPTS.map((p) => text(p, r.reflection[p] ?? ''))}</dl> : <><p className="mb-4 text-sm text-muted">Write this on your own, before you meet.</p><div className="grid gap-5 md:grid-cols-2">{PROMPTS.map((p) => <Field key={p} label={p}>{(a) => <AutoSaveText {...a} value={r.reflection[p] ?? ''} onSave={(x) => save({ reflection: { ...r.reflection, [p]: x } })} />}</Field>)}</div></>}
      </Section>
      <section aria-label={`With ${who}`} className="space-y-9 border-t border-line pt-9">
        <div><h2 className="text-xl font-semibold">With {who}</h2>{!locked && <p className="text-sm text-muted">Look at the work together, then score what you can see.</p>}</div>
        <div className="grid items-start gap-9 lg:grid-cols-2">
          <Evidence week={week} />
          <section aria-label="Scores" className="min-w-0"><h3 className="mb-3 text-lg font-semibold">Scores</h3>
            <Card><ul className="divide-y divide-line">{r.rubric.map((c) => <li key={c.id} className="grid items-center gap-x-6 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_11rem]"><span><span className="font-medium">{c.label}</span><span className="block text-xs text-muted">{c.weight}% of the total</span>{errors[c.id] && <span id={`need-${c.id}`} className="block text-xs text-danger">{errors[c.id]}</span>}</span>{locked ? <span className="tabular-nums sm:text-right">{r.scores[c.id]} of 10</span> : <Select aria-label={`Score for ${c.label}`} aria-invalid={errors[c.id] ? true : undefined} aria-describedby={errors[c.id] ? `need-${c.id}` : undefined} value={r.scores[c.id] ?? ''} onChange={(e) => { clear(c.id); const scores = { ...r.scores }; if (e.target.value === '') delete scores[c.id]; else scores[c.id] = Number(e.target.value); save({ scores }); }}><option value="">Not scored</option>{Array.from({ length: 11 }, (_, i) => <option key={i} value={i}>{i}{i === 0 ? ' (no evidence)' : i === 5 ? ' (partly)' : i === 10 ? ' (excellent)' : ''}</option>)}</Select>}</li>)}</ul>
              <div role="status" className="flex flex-wrap items-baseline justify-between gap-3 border-t border-line bg-raised px-4 py-4"><span className="font-semibold">Weighted total</span>{total === null ? <span className="text-muted">{missing} of {r.rubric.length} still to score</span> : <span><strong className="text-xl">{total}</strong> of 100 <Badge tone={total >= 80 ? 'success' : total >= 60 ? 'accent' : 'warn'}>{reviewGuidance(total)}</Badge></span>}</div></Card>
            <p className="mt-2 text-sm text-muted">The total guides the conversation. It does not lock or unlock anything.</p>
          </section>
        </div>
        <section aria-label="Feedback"><h3 className="mb-3 text-lg font-semibold">Feedback</h3>{locked ? <dl className="grid gap-5 md:grid-cols-2">{text('Written feedback', r.feedback)}{text('Priorities for next week', r.priorities)}</dl> : <div className="grid gap-5 md:grid-cols-2"><Field label="Written feedback">{(a) => <AutoSaveText {...a} rows={5} value={r.feedback} onSave={(feedback) => save({ feedback })} />}</Field><Field label="Priorities for next week" hint="Shown on Today and at the top of next week.">{(a) => <AutoSaveText {...a} rows={5} value={r.priorities} onSave={(priorities) => save({ priorities })} />}</Field></div>}</section>
        <section aria-label={`Assignments for week ${target}`}><div className="mb-3 flex min-h-9 flex-wrap items-center justify-between gap-3"><h3 className="text-lg font-semibold">Assignments for week {target}</h3>{!locked && <Button size="sm" onClick={() => setAssign(blankTask(newId('task'), `week-${String(target).padStart(2, '0')}`))}>Add assignment</Button>}</div>{tasks.length ? <Card><ul>{tasks.map((t) => <TaskRow key={t.id} task={t} meta={t.progress.scheduledDate ? fmtShort(t.progress.scheduledDate) : 'No date yet'} />)}</ul></Card> : <p className="text-sm text-muted">{locked ? 'None were added.' : `Add a task here and it gets a day in week ${target}.`}</p>}</section>
      </section>
      <div className="flex flex-wrap gap-2 border-t border-line pt-6">{!locked && <Button variant="primary" onClick={complete}>Complete review</Button>}<Button variant="danger" onClick={() => setDel(true)}>Delete review</Button></div>
      {assign && <TaskEditor task={assign} draftKey={`assign-${r.id}`} title={`Add to week ${target}`} siblings={selectWeeks(s)[target - 1].tasks.filter((t) => !t.archived)} onClose={() => setAssign(null)} onSave={(t) => { const cur = s.reviews.find((x) => x.id === r.id); if (cur) assignTask(cur, t); }} />}
      <Confirm danger open={del} onClose={() => setDel(false)} onConfirm={() => deleteReview(r.id)} title="Delete this review?" confirmLabel="Delete review"><p>Scores, reflection and feedback for week {r.weekNumber} are removed. Assigned tasks stay in their week.</p></Confirm>
    </div>
  );
}
