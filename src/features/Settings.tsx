import { Download } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, Chips, Confirm, Input, PageHeader, SelectField, TextField } from '../components/ui';
import { fmtFull, localDate } from '../lib/dates';
import { useData, useDraft } from '../lib/hooks';
import { saveProfile, saveSettings } from '../store/actions';
import { createDefaultState, DEFAULT_RUBRIC } from '../store/defaults';
import { CURRICULUM_VERSION } from '../store/schema';
import { newId, replaceAll, toast, update } from '../store/store';
import type { Settings as S } from '../types/domain';
import { ImportBackup } from './ImportBackup';
import { ScheduleFields, scheduleError } from './ScheduleFields';
import { backupNow } from './Today';

const Group = ({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) => <section aria-label={title} className="grid gap-4 border-t border-line py-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10"><div><h2 className="text-lg font-semibold">{title}</h2>{text && <p className="mt-1 text-sm text-muted">{text}</p>}</div><div className="min-w-0 max-w-2xl">{children}</div></section>;

export function Settings() {
  const s = useData();
  const [confirm, setConfirm] = useState<'content' | 'all' | null>(null);
  const [word, setWord] = useState('');
  const edits = Object.keys(s.taskOverrides).length + Object.keys(s.weekOverrides).length;
  return (
    <>
      <PageHeader title="Settings" />
      <Group title="Profile"><Profile /></Group>
      <Group title="Appearance"><Chips<S['theme']> label="Theme" value={s.settings.theme} onChange={(theme) => saveSettings({ theme })} items={[{ id: 'system', label: 'Match device' }, { id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }]} /></Group>
      <Group title="Schedule" text="Saving changes the calendar. Task dates stay until you plan a week again."><Schedule /></Group>
      <Group title="Focus timer"><TimerForm /></Group>
      <Group title="Review rubric" text="Past reviews keep the rubric they were scored with."><Rubric /></Group>
      <Group title="Backup" text="Progress exists only in this browser. Use a backup file to move to another device.">
        <p className="mb-4 text-sm">{s.settings.lastBackupAt ? `Last backup: ${fmtFull(localDate(new Date(s.settings.lastBackupAt)))}` : 'You have not made a backup yet.'}</p>
        <div className="flex flex-wrap items-start gap-2"><Button variant="primary" onClick={backupNow}><Download aria-hidden className="size-4" />Download backup</Button><ImportBackup onApply={(x) => { replaceAll(x); toast('Backup restored'); }} /></div>
        <div className="mt-5 max-w-60"><SelectField label="Remind me" value={s.settings.backupReminderDays} onChange={(e) => saveSettings({ backupReminderDays: Number(e.target.value) })}><option value={7}>Every week</option><option value={14}>Every two weeks</option><option value={30}>Every month</option><option value={0}>Never</option></SelectField></div>
        <p className="mt-4 text-sm text-muted">Backup files are not encrypted. Keep them somewhere private.</p>
      </Group>
      <Group title="Reset" text="These actions affect everything.">
        <Card className="divide-y divide-line"><div className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0 flex-1 basis-56"><p className="font-medium">Restore the default curriculum</p><p className="text-sm text-muted">{edits ? `Removes ${edits} edits to weeks and default tasks. Progress and added tasks stay.` : 'You have not edited any default content.'}</p></div><Button disabled={!edits} onClick={() => setConfirm('content')}>Restore curriculum</Button></div><div className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0 flex-1 basis-56"><p className="font-medium">Delete all progress</p><p className="text-sm text-muted">Clears everything and returns to setup.</p></div><Button variant="danger" onClick={() => { setWord(''); setConfirm('all'); }}>Delete all progress</Button></div></Card>
      </Group>
      <p className="text-sm text-muted">Ascend 1.0.0, curriculum {CURRICULUM_VERSION}. No accounts, tracking or AI services.</p>
      <Confirm open={confirm === 'content'} onClose={() => setConfirm(null)} title="Restore the default curriculum?" confirmLabel="Restore curriculum" onConfirm={() => update((x) => ({ ...x, taskOverrides: Object.fromEntries(Object.entries(x.taskOverrides).filter(([id]) => x.customTasks.some((t) => t.id === id))), weekOverrides: {} }), 'Default curriculum restored')}><p>All your edits to weeks and default tasks are removed, in every week. Progress, notes and tasks you added are kept.</p></Confirm>
      <Confirm danger open={confirm === 'all'} onClose={() => setConfirm(null)} title="Delete all progress?" confirmLabel="Delete everything" onConfirm={() => { if (word.trim().toLowerCase() === 'delete') replaceAll(createDefaultState()); else toast('Nothing was deleted. Type “delete” to confirm.', undefined, 'error'); }}>
        <p>This removes every completed task, session, journal entry, review and setting in this browser. Only a backup file can bring it back.</p><Button onClick={backupNow}>Download backup first</Button><TextField label="Type delete to confirm" autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} />
      </Confirm>
    </>
  );
}
function Profile() {
  const s = useData();
  const d = useDraft('profile', { ...s.profile });
  return <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const v = { name: d.value.name.trim(), mentorName: d.value.mentorName.trim() }; saveProfile(v); d.reset(v); toast('Profile saved'); }}><div className="grid gap-4 sm:grid-cols-2"><TextField label="Your name" value={d.value.name} onChange={(e) => d.set({ name: e.target.value })} /><TextField label="Mentor’s name" value={d.value.mentorName} onChange={(e) => d.set({ mentorName: e.target.value })} /></div>{d.dirty && <Button type="submit" variant="primary">Save profile</Button>}</form>;
}
function Schedule() {
  const s = useData();
  const pick = ({ startDate, studyDays, dailyMinutes, technicalGoal, satGoal }: S) => ({ startDate, studyDays, dailyMinutes, technicalGoal, satGoal });
  const d = useDraft('schedule', pick(s.settings));
  const [error, setError] = useState('');
  return <form className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); const p = scheduleError(d.value); setError(p ?? ''); if (p) return; saveSettings(d.value, 'Schedule saved'); d.reset(d.value); }}><ScheduleFields value={d.value} onChange={d.set} />{error && <p role="alert" className="text-sm text-danger">{error}</p>}{d.dirty && <div className="flex gap-2"><Button type="submit" variant="primary">Save schedule</Button><Button onClick={() => d.reset(pick(s.settings))}>Discard</Button></div>}</form>;
}
function TimerForm() {
  const s = useData();
  const str = (t: S['timer']) => ({ focus: String(t.focus), short: String(t.short), long: String(t.long), longEvery: String(t.longEvery) });
  const d = useDraft('timer', str(s.settings.timer));
  const [error, setError] = useState('');
  const save = () => {
    const t = { focus: Number(d.value.focus), short: Number(d.value.short), long: Number(d.value.long), longEvery: Number(d.value.longEvery) };
    if ([t.focus, t.short, t.long].some((n) => !Number.isInteger(n) || n < 1 || n > 240) || !Number.isInteger(t.longEvery) || t.longEvery < 1 || t.longEvery > 12) return setError('Use whole minutes from 1 to 240, and 1 to 12 sessions.');
    setError(''); saveSettings({ timer: t }, 'Timer saved. It applies to the next session'); d.reset(str(t));
  };
  const f = (k: keyof typeof d.value, label: string) => <TextField label={label} type="number" min={1} value={d.value[k]} onChange={(e) => d.set({ [k]: e.target.value })} />;
  return <form className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}><div className="grid grid-cols-2 items-end gap-4 sm:grid-cols-4">{f('focus', 'Focus (min)')}{f('short', 'Short break')}{f('long', 'Long break')}{f('longEvery', 'Long break after')}</div>{error && <p role="alert" className="text-sm text-danger">{error}</p>}{d.dirty && <Button type="submit" variant="primary">Save timer</Button>}</form>;
}
function Rubric() {
  const s = useData();
  const d = useDraft('rubric', { items: s.settings.rubric });
  const items = d.value.items;
  const total = Math.round(items.reduce((n, x) => n + (Number(x.weight) || 0), 0) * 100) / 100;
  const ok = total === 100 && items.every((x) => x.label.trim() && x.weight >= 0);
  const set = (id: string, p: Partial<(typeof items)[number]>) => d.set({ items: items.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!ok) return; saveSettings({ rubric: items.map((x) => ({ ...x, label: x.label.trim() })) }, 'Rubric saved'); d.reset({ items }); }}>
      <ul className="space-y-2">{items.map((x, i) => <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_5.5rem_auto] items-center gap-2"><Input aria-label={`Criterion ${i + 1}`} value={x.label} onChange={(e) => set(x.id, { label: e.target.value })} /><Input aria-label={`Weight for ${x.label || `criterion ${i + 1}`}, percent`} type="number" min={0} max={100} value={x.weight} onChange={(e) => set(x.id, { weight: Number(e.target.value) })} /><Button size="sm" variant="text" disabled={items.length === 1} aria-label={`Remove ${x.label || `criterion ${i + 1}`}`} onClick={() => d.set({ items: items.filter((y) => y.id !== x.id) })}>Remove</Button></li>)}</ul>
      <p role="status" className={total === 100 ? 'text-sm text-muted' : 'text-sm font-medium text-warn'}>Total {total}%{total !== 100 && '. Weights must add up to 100% before you can save.'}</p>
      <div className="flex flex-wrap gap-2">{d.dirty && <Button type="submit" variant="primary" disabled={!ok}>Save rubric</Button>}<Button onClick={() => d.set({ items: [...items, { id: newId('criterion'), label: '', weight: 0 }] })}>Add criterion</Button><Button variant="ghost" onClick={() => d.set({ items: DEFAULT_RUBRIC })}>Use default rubric</Button></div>
    </form>
  );
}
