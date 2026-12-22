import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { HBars, ReviewChart, StudyChart } from '../components/charts';
import { Button, Card, Chips, Confirm, EmptyState, IconButton, PageHeader, Section } from '../components/ui';
import { phases } from '../data/phases';
import { bucketHours, categoryHours, dailyHours, plannedVsActual, projectProgress, rangeStart, reviewTotal, sessionDate, sessionsBetween, sumSeconds, taskProgress } from '../lib/analytics';
import { activeWeek, weekEnd, weekStart } from '../lib/calendar';
import { fmtHours, fmtMinutes, fmtShort, fmtTime } from '../lib/dates';
import { useData, useToday } from '../lib/hooks';
import { deleteSession } from '../store/actions';
import { selectProjects, selectTaskMap, selectWeeks } from '../store/selectors';
import { SKILL_LEVELS, type Session } from '../types/domain';
import { SessionEditor } from './Timer';

export function ProgressOverview() {
  return <><PageHeader title="Progress">Real study time and finished work. Nothing here is estimated.</PageHeader><div className="space-y-12"><Analytics /><Sessions /></div></>;
}
function Sessions() {
  const s = useData();
  const today = useToday();
  const map = selectTaskMap(s);
  const sessions = [...s.sessions].sort((a, b) => b.start.localeCompare(a.start));
  const [edit, setEdit] = useState<Session | 'new' | null>(null);
  const [del, setDel] = useState<Session | null>(null);
  const [limit, setLimit] = useState(10);
  return (
    <>
      <Section title="Sessions" action={<Button size="sm" onClick={() => setEdit('new')}><Plus aria-hidden className="size-4" />Log time</Button>}>
        {!sessions.length ? <EmptyState title="No sessions yet">Finish a focus session, or log time you studied away from the screen.</EmptyState> : <>
          <Card><ul className="divide-y divide-line">{sessions.slice(0, limit).map((x) => { const d = sessionDate(x); return <li key={x.id} className="flex items-center gap-3 py-1.5 pl-4 pr-2"><div className="min-w-0 flex-1 py-1"><p className="truncate font-medium">{x.track === 'sat' ? 'SAT practice' : (map.get(x.taskId ?? '')?.title ?? selectProjects(s).find((p) => p.id === x.projectId)?.title ?? x.category ?? 'Technical study')}</p><p className="text-xs text-muted">{d === today ? 'Today' : fmtShort(d)}, {fmtTime(x.start)}{x.source === 'manual' && ', logged by hand'}{x.notes && `. ${x.notes}`}</p></div><span className="text-sm tabular-nums">{x.focusedSeconds < 60 ? `${x.focusedSeconds} s` : fmtMinutes(x.focusedSeconds / 60)}</span><span className="flex"><IconButton label="Edit session" onClick={() => setEdit(x)}><Pencil className="size-4" /></IconButton><IconButton label="Delete session" onClick={() => setDel(x)}><Trash2 className="size-4" /></IconButton></span></li>; })}</ul></Card>
          {sessions.length > limit && <Button className="mt-3" onClick={() => setLimit(limit + 20)}>Show more</Button>}
        </>}
      </Section>
      {edit && <SessionEditor value={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      <Confirm danger open={!!del} onClose={() => setDel(null)} onConfirm={() => del && deleteSession(del.id)} title="Delete this session?" confirmLabel="Delete session"><p>Its time is removed from your totals. You can undo this for a few seconds.</p></Confirm>
    </>
  );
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
