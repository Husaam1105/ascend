import { Button, cx, TextField } from '../components/ui';
import { fmtMinutes } from '../lib/dates';
import type { Settings } from '../types/domain';

const DAYS: [number, string, string][] = [[1, 'Mon', 'Monday'], [2, 'Tue', 'Tuesday'], [3, 'Wed', 'Wednesday'], [4, 'Thu', 'Thursday'], [5, 'Fri', 'Friday'], [6, 'Sat', 'Saturday'], [0, 'Sun', 'Sunday']];
export type ScheduleValue = Pick<Settings, 'startDate' | 'studyDays' | 'dailyMinutes' | 'technicalGoal' | 'satGoal'>;

export function scheduleError(v: ScheduleValue): string | null {
  if (!v.startDate) return 'Choose a start date.';
  if (!v.studyDays.length) return 'Choose at least one study day.';
  if (!(v.dailyMinutes >= 15 && v.dailyMinutes <= 720)) return 'Daily time must be between 15 minutes and 12 hours.';
  if (!(v.technicalGoal >= 0 && v.technicalGoal <= 60) || !(v.satGoal >= 0 && v.satGoal <= 40)) return 'Weekly goals are out of range.';
  return null;
}
export function ScheduleFields({ value, onChange }: { value: ScheduleValue; onChange: (p: Partial<ScheduleValue>) => void }) {
  const available = value.studyDays.length * value.dailyMinutes, wanted = (value.technicalGoal + value.satGoal) * 60;
  const enough = available >= wanted;
  return (
    <div className="space-y-5">
      <TextField label="Start date" hint="Week 1 begins here. You can change it later." type="date" value={value.startDate} onChange={(e) => onChange({ startDate: e.target.value })} required />
      <fieldset><legend className="mb-1.5 text-sm font-medium">Study days</legend>
        <div className="grid grid-cols-7 gap-1 sm:flex sm:gap-2">
          {DAYS.map(([n, s, long]) => { const on = value.studyDays.includes(n); return <button key={n} type="button" aria-pressed={on} title={long} onClick={() => onChange({ studyDays: on ? value.studyDays.filter((d) => d !== n) : [...value.studyDays, n].sort() })} className={cx('min-h-11 rounded-md border text-sm sm:min-w-13', on ? 'border-accent bg-accent-soft font-medium text-accent' : 'border-control bg-surface text-muted hover:text-ink')}>{s}</button>; })}
        </div>
      </fieldset>
      <div className="grid gap-5 sm:grid-cols-3">
        <TextField label="Minutes per study day" type="number" inputMode="numeric" min={15} max={720} step={5} value={value.dailyMinutes || ''} onChange={(e) => onChange({ dailyMinutes: Math.round(Number(e.target.value)) })} />
        <TextField label="Technical hours a week" type="number" inputMode="decimal" min={0} max={60} step={0.5} value={value.technicalGoal} onChange={(e) => onChange({ technicalGoal: Number(e.target.value) })} />
        <TextField label="SAT hours a week" type="number" inputMode="decimal" min={0} max={40} step={0.5} value={value.satGoal} onChange={(e) => onChange({ satGoal: Number(e.target.value) })} />
      </div>
      <p role="status" className={cx('rounded-md px-3 py-2.5 text-sm', enough ? 'bg-success-soft' : 'bg-warn-soft')}>
        {enough ? `Your week has ${fmtMinutes(available)} available for ${fmtMinutes(wanted)} of goals.` : `Your goals need ${fmtMinutes(wanted)} a week, but these days give ${fmtMinutes(available)}. Add ${fmtMinutes(wanted - available)}, or lower a goal.`}
      </p>
    </div>
  );
}

export interface SimpleExam { name: string; start: string; end: string }
export const NO_EXAM: SimpleExam = { name: '', start: '', end: '' };
export const examError = (d: SimpleExam) => (!d.name.trim() || !d.start || !d.end ? 'Enter a name and both dates, or clear this row.' : d.end < d.start ? 'The last day must be on or after the first day.' : null);
/** The unfinished row belongs to the parent, so submitting the form can include it. */
export function QuickExams({ list, onChange, draft: d, onDraft: setD, error: err, onError: setErr }: { list: SimpleExam[]; onChange: (l: SimpleExam[]) => void; draft: SimpleExam; onDraft: (d: SimpleExam) => void; error: string; onError: (m: string) => void }) {
  const add = () => {
    const bad = examError(d);
    if (bad) return setErr(bad);
    onChange([...list, { ...d, name: d.name.trim() }]); setD(NO_EXAM);
  };
  return (
    <div className="space-y-3">
      {list.length > 0 && <ul className="divide-y divide-line rounded-md border border-line">{list.map((e, i) => <li key={`${e.name}${i}`} className="flex items-center justify-between gap-3 py-1 pl-3 text-sm"><span>{e.name}, {e.start} to {e.end}</span><Button variant="text" size="sm" onClick={() => onChange(list.filter((_, j) => j !== i))} aria-label={`Remove ${e.name}`}>Remove</Button></li>)}</ul>}
      <div className="grid grid-cols-2 gap-3 items-end sm:grid-cols-[1.4fr_1fr_1fr_auto]">
        <div className="col-span-2 sm:col-span-1"><TextField label="Exam name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></div>
        <TextField label="First day" type="date" value={d.start} onChange={(e) => setD({ ...d, start: e.target.value })} />
        <TextField label="Last day" type="date" value={d.end} onChange={(e) => setD({ ...d, end: e.target.value })} />
        <Button onClick={add} className="col-span-2 sm:col-span-1">Add</Button>
      </div>
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
    </div>
  );
}
