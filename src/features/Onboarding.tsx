import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, SelectField, TextField } from '../components/ui';
import { StorageBanners } from '../app/Shell';
import { localDate } from '../lib/dates';
import { useData } from '../lib/hooks';
import { applyPlan, planForWeek } from '../lib/schedule';
import { selectWeeks } from '../store/selectors';
import { getData, newId, replaceAll, toast, update } from '../store/store';
import type { AppState, Settings } from '../types/domain';
import { ImportBackup } from './ImportBackup';
import { examError, NO_EXAM, QuickExams, ScheduleFields, scheduleError, type SimpleExam } from './ScheduleFields';

export function Onboarding() {
  const s = useData();
  const nav = useNavigate();
  const [name, setName] = useState('');
  const [mentorName, setMentor] = useState('');
  const [experience, setExperience] = useState<Settings['experience']>('none');
  const [sched, setSched] = useState({ startDate: s.settings.startDate, studyDays: s.settings.studyDays, dailyMinutes: s.settings.dailyMinutes, technicalGoal: s.settings.technicalGoal, satGoal: s.settings.satGoal });
  const [exams, setExams] = useState<SimpleExam[]>([]);
  const [draft, setDraft] = useState(NO_EXAM);
  const [examErr, setExamErr] = useState('');
  const examRow = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');

  const finish = (custom: boolean) => {
    const problem = custom ? scheduleError(sched) : null;
    if (problem) return setError(problem);
    // A filled-in exam row counts even if Add was never pressed.
    const typed = custom && !!(draft.name.trim() || draft.start || draft.end);
    const bad = typed && examError(draft);
    if (bad) {
      setExamErr(bad);
      examRow.current?.querySelectorAll('input')[!draft.name.trim() ? 0 : !draft.start ? 1 : 2]?.focus();
      return;
    }
    const all = typed ? [...exams, { ...draft, name: draft.name.trim() }] : exams;
    update((cur) => {
      const next: AppState = custom
        ? { ...cur, profile: { name: name.trim(), mentorName: mentorName.trim() }, settings: { ...cur.settings, ...sched, experience, onboardingComplete: true }, exams: all.map((e) => ({ ...e, id: newId('exam'), mode: 'reduced' as const, reducedMinutes: 30 })) }
        : { ...cur, settings: { ...cur.settings, onboardingComplete: true } };
      return applyPlan(next, planForWeek(next, selectWeeks(next), 1, localDate()));
    });
    toast('Week 1 is planned');
    nav('/');
  };
  return (
    <main className="mx-auto max-w-2xl px-5 py-10 sm:py-16">
      <StorageBanners />
      <h1 className="text-2xl font-semibold">Set up your year</h1>
      <p className="mt-2 max-w-prose text-muted">Ascend turns 52 weeks of programming, data science and research into one clear next task. This takes about a minute, and everything can be changed later.</p>
      <form className="mt-9 space-y-9" noValidate onSubmit={(e) => { e.preventDefault(); finish(true); }}>
        <section className="space-y-5"><h2 className="text-lg font-semibold">About you</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Your name" autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />
            <TextField label="Mentor’s name (optional)" autoComplete="off" value={mentorName} onChange={(e) => setMentor(e.target.value)} />
          </div>
          <SelectField label="Programming experience" value={experience} onChange={(e) => setExperience(e.target.value as Settings['experience'])} hint={experience === 'none' ? 'Week 1 starts from installing Python.' : 'Open any week you like. In each one, try the Assess task first and skip what you can already do.'}>
            <option value="none">I am new to coding</option><option value="some">I have tried some coding</option><option value="comfortable">I can write small programs alone</option>
          </SelectField>
        </section>
        <section className="space-y-5"><h2 className="text-lg font-semibold">Your study week</h2><ScheduleFields value={sched} onChange={(p) => { setSched({ ...sched, ...p }); setError(''); }} /></section>
        <section className="space-y-3"><div><h2 className="text-lg font-semibold">School exams (optional)</h2><p className="text-sm text-muted">Ascend plans only 30 minutes a day during exams. You can pause completely in Academics.</p></div><div ref={examRow}><QuickExams list={exams} onChange={setExams} draft={draft} onDraft={(d) => { setDraft(d); setExamErr(''); }} error={examErr} onError={setExamErr} /></div></section>
        <section className="rounded-lg bg-raised px-4 py-4 text-sm"><h2 className="font-semibold">Your progress stays in this browser</h2><p className="mt-1 text-muted">It is not uploaded or synced, and clearing browser data removes it. Download a backup regularly from Settings, under Backup.</p></section>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex flex-wrap items-center gap-3"><Button type="submit" variant="primary">Plan week 1</Button><Button variant="ghost" onClick={() => finish(false)}>Skip and use defaults</Button></div>
      </form>
      <div className="mt-10 border-t border-line pt-6"><p className="mb-3 text-sm text-muted">Already use Ascend on another device?</p><ImportBackup onApply={(st) => replaceAll({ ...st, settings: { ...st.settings, onboardingComplete: true }, revision: getData().revision })} /></div>
    </main>
  );
}
