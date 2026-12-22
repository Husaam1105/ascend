import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SatChart } from '../components/charts';
import { AreaField, Badge, Banner, Button, Card, Confirm, EmptyState, IconButton, Overlay, PageHeader, Section, Select, SelectField, TabPanel, Tabs, TextField } from '../components/ui';
import { SAT_TOPICS } from '../data/sat';
import { satSummary, satTotal } from '../lib/analytics';
import { addDays, diffDays, fmtFull, fmtMinutes, fmtRange, fmtShort, localDate, relativeDay } from '../lib/dates';
import { useData, useDraft, useToday } from '../lib/hooks';
import { deadlineWarnings, previewCatchUp, type CatchUp } from '../lib/schedule';
import { addRevision, deleteDeadline, deleteExam, deleteMock, deleteSubject, saveDeadline, saveExam, saveMock, saveSettings, saveSubject, setSatTopic, undoShift } from '../store/actions';
import { satMockSchema } from '../store/schema';
import { selectWeeks } from '../store/selectors';
import { newId } from '../store/store';
import type { AppState, Deadline, Exam, SatMock, Subject } from '../types/domain';
import { PlanPreview } from './PlanDialog';
import { ResourceLink } from './shared';
import { resources } from '../data/resources';

type Tab = 'sat' | 'exams' | 'school';
export function Academics() {
  const [params, setParams] = useSearchParams();
  const q = params.get('tab');
  const tab: Tab = q === 'exams' || q === 'school' ? q : 'sat';
  return <><PageHeader title="SAT and school">School comes first. The plan adjusts around it.</PageHeader><Tabs label="Academics sections" value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })} items={[{ id: 'sat', label: 'SAT' }, { id: 'exams', label: 'Exams and dates' }, { id: 'school', label: 'School subjects' }]} /><TabPanel id={tab}>{tab === 'sat' ? <Sat /> : tab === 'exams' ? <Exams /> : <School />}</TabPanel></>;
}

function Sat() {
  const s = useData();
  const sum = satSummary(s.satMocks);
  const [edit, setEdit] = useState<SatMock | 'new' | null>(null);
  const [target, setTarget] = useState(String(s.settings.satTarget));
  const stat = (label: string, value: number | null, sub: string) => <div><dt className="text-sm text-muted">{label}</dt><dd className="text-xl font-semibold">{value ?? 'None yet'}</dd><dd className="text-xs text-muted">{sub}</dd></div>;
  const gap = sum ? s.settings.satTarget - satTotal(sum.latest) : null;
  const saveTarget = () => { const n = Math.round(Number(target) / 10) * 10; if (n >= 400 && n <= 1600) { setTarget(String(n)); if (n !== s.settings.satTarget) saveSettings({ satTarget: n }, 'Target saved'); } else setTarget(String(s.settings.satTarget)); };
  return (
    <div className="space-y-9">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <dl className="grid flex-1 grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">{stat('Latest', sum ? satTotal(sum.latest) : null, sum ? fmtFull(sum.latest.date) : 'Take a practice test in Bluebook')}{stat('Best', sum ? satTotal(sum.best) : null, sum ? fmtFull(sum.best.date) : '')}{stat('Baseline', sum ? satTotal(sum.baseline) : null, sum ? 'your first mock' : '')}</dl>
        <div className="w-44"><TextField label="Target score" hint={gap === null ? 'A goal, not a requirement' : gap > 0 ? `${gap} above your latest` : 'Reached in your latest mock'} type="number" min={400} max={1600} step={10} value={target} onChange={(e) => setTarget(e.target.value)} onBlur={saveTarget} /></div>
      </div>
      <Section title="Mock tests" action={<Button size="sm" onClick={() => setEdit('new')}><Plus aria-hidden className="size-4" />Add mock</Button>}>
        {!sum ? <EmptyState title="No mock tests yet">Add your first result to set a baseline. One score is enough to start.</EmptyState> : <div className="space-y-5">
          {sum.sorted.length > 1 && <Card className="p-5"><SatChart data={sum.sorted} /></Card>}
          <Card><ul className="divide-y divide-line">{[...sum.sorted].reverse().map((m) => <li key={m.id} className="flex items-center gap-3 py-2 pl-4 pr-2"><div className="min-w-0 flex-1"><p className="font-medium tabular-nums">{satTotal(m)} <span className="font-normal text-muted">Math {m.math}, Reading and Writing {m.readingWriting}</span></p><p className="text-xs text-muted">{fmtFull(m.date)}{m.source && `, ${m.source}`}{m.weaknesses && `. Work on: ${m.weaknesses}`}</p></div><IconButton label="Edit mock" onClick={() => setEdit(m)}><Pencil className="size-4" /></IconButton><IconButton label="Delete mock" onClick={() => deleteMock(m.id)}><Trash2 className="size-4" /></IconButton></li>)}</ul></Card>
        </div>}
      </Section>
      <Section title="Topic confidence"><Card><ul className="divide-y divide-line">{SAT_TOPICS.map((t) => { const queued = s.revisions.some((r) => r.status === 'active' && r.sourceType === 'sat' && r.sourceId === t.id); return <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5"><span className="min-w-0"><span className="font-medium">{t.title}</span><span className="block text-xs text-muted">{t.section}</span></span><span className="flex items-center gap-2"><Select aria-label={`Confidence in ${t.title}`} className="w-36!" value={s.satTopics[t.id] ?? 'unknown'} onChange={(e) => setSatTopic(t.id, e.target.value as AppState['satTopics'][string])}><option value="unknown">Not rated</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></Select><Button size="sm" disabled={queued} onClick={() => addRevision({ sourceType: 'sat', sourceId: t.id, concept: `SAT: ${t.title}`, reason: '' })}>{queued ? 'In revision' : 'Revise'}</Button></span></li>; })}</ul></Card></Section>
      <Section title="Official practice">{resources.filter((r) => r.topic === 'SAT').map((r) => <ResourceLink key={r.id} r={r} />)}</Section>
      {edit && <MockEditor key={edit === 'new' ? 'new' : edit.id} value={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
function MockEditor({ value, onClose }: { value: SatMock | null; onClose: () => void }) {
  const init = { date: value?.date ?? localDate(), source: value?.source ?? 'Bluebook', math: value ? String(value.math) : '', rw: value ? String(value.readingWriting) : '', weaknesses: value?.weaknesses ?? '', notes: value?.notes ?? '' };
  const d = useDraft(`mock-${value?.id ?? 'new'}`, init);
  const v = d.value;
  const [tried, setTried] = useState(false);
  const bad = (x: string) => { const n = Number(x); return !x || n < 200 || n > 800 || n % 10 !== 0; };
  const msg = 'Enter 200 to 800, in steps of 10.';
  const save = () => {
    setTried(true);
    const r = satMockSchema.safeParse({ id: value?.id ?? newId('mock'), date: v.date, source: v.source.trim(), math: Number(v.math), readingWriting: Number(v.rw), weaknesses: v.weaknesses.trim(), notes: v.notes.trim() });
    if (!r.success) return;
    saveMock(r.data); d.reset(init); onClose();
  };
  return <Overlay open onClose={onClose} title={value ? 'Edit mock test' : 'Add a mock test'} footer={<>{d.dirty && <Button variant="ghost" onClick={() => { d.reset(init); onClose(); }}>Discard changes</Button>}<Button variant="primary" onClick={save}>Save mock</Button></>}><div className="space-y-4"><div className="grid gap-4 sm:grid-cols-2"><TextField label="Date" type="date" value={v.date} error={tried && !v.date ? 'Choose a date.' : undefined} onChange={(e) => d.set({ date: e.target.value })} /><TextField label="Source" value={v.source} onChange={(e) => d.set({ source: e.target.value })} /><TextField label="Math" type="number" min={200} max={800} step={10} value={v.math} error={tried && bad(v.math) ? msg : undefined} onChange={(e) => d.set({ math: e.target.value })} /><TextField label="Reading and Writing" type="number" min={200} max={800} step={10} value={v.rw} error={tried && bad(v.rw) ? msg : undefined} onChange={(e) => d.set({ rw: e.target.value })} /></div><p role="status" className="text-sm">Total: <strong>{bad(v.math) || bad(v.rw) ? 'needs both scores' : Number(v.math) + Number(v.rw)}</strong></p><AreaField label="Weak areas" value={v.weaknesses} onChange={(e) => d.set({ weaknesses: e.target.value })} /><AreaField label="Notes" value={v.notes} onChange={(e) => d.set({ notes: e.target.value })} /></div></Overlay>;
}

function Exams() {
  const s = useData();
  const today = useToday();
  const [exam, setExam] = useState<Exam | 'new' | null>(null);
  const [del, setDel] = useState<Exam | null>(null);
  const [date, setDate] = useState<Deadline | null>(null);
  const exams = [...s.exams].sort((a, b) => a.start.localeCompare(b.start));
  return (
    <div className="space-y-9">
      {deadlineWarnings(s).map((w) => <Banner key={w} tone="warn" title="An application date may be at risk">{w} Reduce a calendar change below, or shorten the flagship scope.</Banner>)}
      <Section title="Exam periods" action={<Button size="sm" onClick={() => setExam('new')}><Plus aria-hidden className="size-4" />Add exams</Button>}>
        {!exams.length ? <EmptyState title="No exam periods">Add school exams and choose how the study plan should make room. You see every change before it happens.</EmptyState> : <Card><ul className="divide-y divide-line">{exams.map((e) => <li key={e.id} className="flex items-center gap-3 py-2 pl-4 pr-2"><div className="min-w-0 flex-1"><p className="flex flex-wrap items-center gap-2 font-medium">{e.name}{e.start <= today && e.end >= today && <Badge tone="warn">Now</Badge>}{e.end < today && <Badge>Finished</Badge>}</p><p className="text-sm text-muted">{fmtRange(e.start, e.end)}, {e.mode === 'pause' ? 'technical work paused' : `${e.reducedMinutes} min a day`}</p></div><Button size="sm" onClick={() => setExam(e)}>Adjust plan</Button><IconButton label={`Delete ${e.name}`} onClick={() => setDel(e)}><Trash2 className="size-4" /></IconButton></li>)}</ul></Card>}
      </Section>
      {s.shifts.length > 0 && <Section title="Calendar changes"><Card><ul className="divide-y divide-line">{s.shifts.map((x) => <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"><span>Week {x.fromWeek} onwards moved {x.days} days later for {x.reason}</span><Button size="sm" onClick={() => undoShift(x.id)}>Remove</Button></li>)}</ul></Card></Section>}
      <Section title="Fixed dates" action={<Button size="sm" onClick={() => setDate({ id: newId('date'), name: '', date: '', kind: 'application' })}><Plus aria-hidden className="size-4" />Add date</Button>}>
        {!s.deadlines.length ? <EmptyState title="No fixed dates">Add SAT dates and application deadlines. The study plan never moves them, and Ascend warns you if an exam break pushes the flagship project past an application date.</EmptyState> : <Card><ul className="divide-y divide-line">{[...s.deadlines].sort((a, b) => a.date.localeCompare(b.date)).map((d) => <li key={d.id} className="flex items-center gap-3 py-2 pl-4 pr-2"><div className="min-w-0 flex-1"><p className="font-medium">{d.name}</p><p className="text-sm text-muted">{fmtFull(d.date)}, {{ application: 'application deadline', sat: 'SAT test date', other: 'fixed date' }[d.kind]}{d.date >= today && diffDays(today, d.date) < 7 && ` (${relativeDay(d.date, today).toLowerCase()})`}</p></div><IconButton label={`Edit ${d.name}`} onClick={() => setDate(d)}><Pencil className="size-4" /></IconButton><IconButton label={`Delete ${d.name}`} onClick={() => deleteDeadline(d.id)}><Trash2 className="size-4" /></IconButton></li>)}</ul></Card>}
      </Section>
      {exam && <ExamEditor value={exam === 'new' ? null : exam} onClose={() => setExam(null)} />}
      {date && <Overlay open onClose={() => setDate(null)} title="Fixed date" footer={<><Button onClick={() => setDate(null)}>Cancel</Button><Button variant="primary" disabled={!date.name.trim() || !date.date} onClick={() => { saveDeadline({ ...date, name: date.name.trim() }); setDate(null); }}>Save date</Button></>}><div className="space-y-4"><TextField label="Name" hint="A name and date are both needed to save." placeholder="For example, Early application deadline" value={date.name} onChange={(e) => setDate({ ...date, name: e.target.value })} /><TextField label="Date" type="date" value={date.date} onChange={(e) => setDate({ ...date, date: e.target.value })} /><SelectField label="Type" value={date.kind} onChange={(e) => setDate({ ...date, kind: e.target.value as Deadline['kind'] })}><option value="application">Application deadline</option><option value="sat">SAT test date</option><option value="other">Other</option></SelectField></div></Overlay>}
      <Confirm danger open={!!del} onClose={() => setDel(null)} onConfirm={() => del && deleteExam(del.id)} title={`Delete ${del?.name}?`} confirmLabel="Delete exam period"><p>Any calendar change made for these exams is also removed, so later weeks move back. Completed work is not affected.</p></Confirm>
    </div>
  );
}

const STRATEGIES: { id: CatchUp; title: string; text: string }[] = [
  { id: 'extend', title: 'Extend the year', text: 'Later weeks move back by whole weeks.' },
  { id: 'redistribute', title: 'Spread the work out', text: 'Unfinished tasks are fitted into free study time around the exams.' },
  { id: 'defer', title: 'Defer optional work', text: 'Dates stay. Optional tasks in these weeks are set aside.' },
  { id: 'keep', title: 'Keep the original dates', text: 'Only the exam notice and daily limit change.' },
];
function ExamEditor({ value, onClose }: { value: Exam | null; onClose: () => void }) {
  const s = useData();
  const today = useToday();
  const weeks = selectWeeks(s);
  const [id] = useState(value?.id ?? newId('exam'));
  const [f, setF] = useState({ name: value?.name ?? '', start: value?.start ?? '', end: value?.end ?? '', mode: value?.mode ?? ('reduced' as Exam['mode']), reducedMinutes: String(value?.reducedMinutes ?? 30) });
  const [step, setStep] = useState<'form' | 'preview'>('form');
  const [strategy, setStrategy] = useState<CatchUp>('extend');
  const [error, setError] = useState('');
  const exam: Exam = { id, name: f.name.trim(), start: f.start, end: f.end, mode: f.mode, reducedMinutes: f.mode === 'pause' ? 0 : Math.round(Number(f.reducedMinutes)) };
  const existing = s.shifts.some((x) => x.examId === id);
  const check = () => {
    if (!exam.name || !exam.start || !exam.end) return setError('Enter a name and both dates.');
    if (exam.end < exam.start) return setError('The end date must be on or after the start date.');
    if (!(exam.reducedMinutes >= 0 && exam.reducedMinutes <= 720)) return setError('Minutes must be between 0 and 720.');
    setError(''); if (existing) setStrategy('keep'); setStep('preview');
  };
  const impact = step === 'preview' ? previewCatchUp(s, weeks, exam, strategy, today) : null;
  const options = existing ? STRATEGIES.filter((x) => x.id !== 'extend') : STRATEGIES;
  return (
    <Overlay open side onClose={onClose} title={value ? 'Adjust for exams' : 'Add an exam period'} description={step === 'preview' ? 'Nothing changes until you confirm.' : undefined}
      footer={step === 'form' ? <><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={check}>Preview changes</Button></> : <><Button onClick={() => setStep('form')}>Back</Button><Button variant="primary" onClick={() => { if (impact) saveExam(exam, impact); onClose(); }}>Confirm changes</Button></>}>
      {step === 'form' ? <div className="space-y-5">{error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <TextField label="Name" placeholder="For example, Final exams" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <div className="grid gap-4 sm:grid-cols-2"><TextField label="First day" type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value, end: f.end || (e.target.value && addDays(e.target.value, 6)) })} /><TextField label="Last day" type="date" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></div>
        <SelectField label="Technical work during exams" value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as Exam['mode'] })}><option value="reduced">Reduce it</option><option value="pause">Pause it completely</option></SelectField>
        {f.mode === 'reduced' && <TextField label="Minutes per study day" type="number" min={0} max={720} value={f.reducedMinutes} onChange={(e) => setF({ ...f, reducedMinutes: e.target.value })} />}
      </div> : impact && <div className="space-y-6">
        <p>These dates remove {fmtMinutes(impact.lostMinutes)} of technical study{impact.affectedWeeks.length > 0 && ` from week ${impact.affectedWeeks[0]}${impact.affectedWeeks.length > 1 ? ` to ${impact.affectedWeeks[impact.affectedWeeks.length - 1]}` : ''}`}.{existing && ' The roadmap was already extended for these exams. Remove that calendar change first if you want a different extension.'}</p>
        <fieldset><legend className="mb-2 font-semibold">How should the plan respond?</legend><div className="space-y-2">{options.map((o) => <label key={o.id} className="flex cursor-pointer gap-3 rounded-md border border-line p-3 has-checked:border-accent has-checked:bg-accent-soft"><input type="radio" name="strategy" className="mt-1 size-4 accent-[var(--accent)]" checked={strategy === o.id} onChange={() => setStrategy(o.id)} /><span><span className="font-medium">{o.title}</span><span className="block text-sm text-muted">{o.text}</span></span></label>)}</div></fieldset>
        <section aria-label="Preview" aria-live="polite" className="space-y-3"><h3 className="font-semibold">What will change</h3>
          {impact.shift && <ul className="list-disc space-y-1 pl-5 text-sm marker:text-muted"><li>Week {impact.shift.fromWeek} and later start {impact.shift.days} days later.</li>{impact.replanWeeks.length > 0 && <li>Unfinished tasks in week {impact.replanWeeks.join(' and ')} are planned again around the exams.</li>}<li>The roadmap ends {fmtFull(impact.newEnd)} instead of {fmtFull(impact.oldEnd)}.</li></ul>}
          {strategy === 'defer' && <p className="text-sm">{impact.deferIds.length ? `${impact.deferIds.length} optional ${impact.deferIds.length === 1 ? 'task is' : 'tasks are'} deferred.` : 'There are no optional tasks to defer in these weeks.'}</p>}
          {strategy === 'keep' && <p className="text-sm">No task dates move.</p>}
          {impact.warnings.map((w) => <Banner key={w} tone="warn" title={w} />)}
          {impact.plan && <details><summary className="inline-flex min-h-11 items-center font-medium text-accent">{impact.plan.placements.length} tasks scheduled from {fmtShort(impact.plan.from)}. Show days</summary><PlanPreview plan={impact.plan} /></details>}
          <p className="text-sm text-muted">Completed work, dates you chose yourself, SAT dates and application deadlines stay as they are.</p>
        </section>
      </div>}
    </Overlay>
  );
}
function School() {
  const s = useData();
  const [edit, setEdit] = useState<Subject | null>(null);
  return (
    <Section title="Subjects" action={<Button size="sm" onClick={() => setEdit({ id: newId('subject'), name: '', format: 'Percentage', current: '', target: '', notes: '' })}><Plus aria-hidden className="size-4" />Add subject</Button>}>
      {!s.subjects.length ? <EmptyState title="No subjects yet">Record grades in any format your school uses: percentages, letters or points.</EmptyState> : <Card><ul className="divide-y divide-line">{s.subjects.map((x) => <li key={x.id} className="flex items-center gap-3 py-2 pl-4 pr-2"><div className="min-w-0 flex-1"><p className="font-medium">{x.name}</p><p className="text-sm text-muted">{x.format}: now {x.current || 'not set'}, target {x.target || 'not set'}{x.notes && `. ${x.notes}`}</p></div><IconButton label={`Edit ${x.name}`} onClick={() => setEdit(x)}><Pencil className="size-4" /></IconButton><IconButton label={`Delete ${x.name}`} onClick={() => deleteSubject(x.id)}><Trash2 className="size-4" /></IconButton></li>)}</ul></Card>}
      {edit && <Overlay open onClose={() => setEdit(null)} title="School subject" footer={<><Button onClick={() => setEdit(null)}>Cancel</Button><Button variant="primary" disabled={!edit.name.trim()} onClick={() => { saveSubject({ ...edit, name: edit.name.trim() }); setEdit(null); }}>Save subject</Button></>}><div className="space-y-4"><TextField label="Subject" hint="Needed to save" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /><div className="grid gap-4 sm:grid-cols-3"><TextField label="Grade format" value={edit.format} onChange={(e) => setEdit({ ...edit, format: e.target.value })} /><TextField label="Current" value={edit.current} onChange={(e) => setEdit({ ...edit, current: e.target.value })} /><TextField label="Target" value={edit.target} onChange={(e) => setEdit({ ...edit, target: e.target.value })} /></div><AreaField label="Notes" value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></div></Overlay>}
    </Section>
  );
}
