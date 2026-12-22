import { ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Badge, Card, Chips, cx, EmptyState, Button, PageHeader, Progress } from '../components/ui';
import { YearLine } from '../components/YearLine';
import { phases } from '../data/phases';
import { taskProgress } from '../lib/analytics';
import { activeWeek, weekEnd, weekStart } from '../lib/calendar';
import { fmtMinutes, fmtRange, fmtShort } from '../lib/dates';
import { useData, useToday } from '../lib/hooks';
import { selectWeeks } from '../store/selectors';
import type { WeekView } from '../types/domain';

const FILTERS = [{ id: 'all', label: 'All' }, { id: 'current', label: 'Current' }, { id: 'upcoming', label: 'Upcoming' }, { id: 'complete', label: 'Complete' }, { id: 'incomplete', label: 'Incomplete' }, { id: 'revision', label: 'Needs revision' }] as const;
type Filter = (typeof FILTERS)[number]['id'];

export function Roadmap() {
  const s = useData();
  const weeks = selectWeeks(s);
  const active = activeWeek(s, useToday());
  const [params, setParams] = useSearchParams();
  const raw = params.get('show') as Filter | null;
  const filter: Filter = FILTERS.some((f) => f.id === raw) ? raw! : 'all';
  const activePhase = phases.find((p) => active >= p.from && active <= p.to)!.id;
  const [closed, setClosed] = useState<string[]>(() => phases.map((p) => p.id).filter((id) => id !== activePhase));
  // The year line links here with a phase to show.
  const target = params.get('phase'), { key } = useLocation();
  const [shownKey, setShownKey] = useState('');
  if (target && shownKey !== key) { setShownKey(key); setClosed(closed.filter((x) => x !== target)); }
  useEffect(() => {
    if (!target) return;
    const f = requestAnimationFrame(() => { const el = document.getElementById(target); el?.scrollIntoView({ block: 'start' }); el?.focus({ preventScroll: true }); });
    return () => cancelAnimationFrame(f);
  }, [target, key]);
  const needs = (w: WeekView) => w.tasks.some((t) => s.revisions.some((r) => r.status === 'active' && r.sourceType === 'task' && r.sourceId === t.id));
  const ratio = (w: WeekView) => taskProgress(w.tasks).ratio;
  const test: Record<Filter, (w: WeekView) => boolean> = { all: () => true, current: (w) => w.number === active, upcoming: (w) => w.number > active, complete: (w) => ratio(w) === 1, incomplete: (w) => ratio(w) < 1, revision: needs };
  const shown = weeks.filter(test[filter]);
  const total = taskProgress(weeks.flatMap((w) => w.tasks));
  return (
    <>
      <PageHeader title="Your year">{total.done} of {total.total} required tasks complete. The plan ends {fmtRange(weekStart(s, 52), weekEnd(s, 52)).split(' to ')[1]}.</PageHeader>
      <div className="mb-9"><YearLine weeks={weeks} active={active} /></div>
      <div className="mb-6"><Chips label="Show weeks" value={filter} onChange={(v) => setParams(v === 'all' ? {} : { show: v }, { replace: true })} items={[...FILTERS]} /></div>
      {shown.length === 0 && <EmptyState title={filter === 'complete' ? 'No weeks are complete yet' : filter === 'revision' ? 'No weeks need revision' : 'No weeks match'} action={<Button onClick={() => setParams({}, { replace: true })}>Show all weeks</Button>}>{filter === 'revision' ? 'Flag a difficult task and its week appears here.' : filter === 'complete' ? 'A week is complete when all its required tasks are done.' : undefined}</EmptyState>}
      <div className="space-y-4">
        {phases.map((p) => {
          const list = shown.filter((w) => w.phaseId === p.id);
          if (!list.length) return null;
          const open = filter !== 'all' || !closed.includes(p.id);
          const prog = taskProgress(weeks.filter((w) => w.phaseId === p.id).flatMap((w) => w.tasks));
          return (
            <Card key={p.id} className="overflow-hidden">
              <h2><button type="button" id={p.id} disabled={filter !== 'all'} aria-expanded={open} onClick={() => setClosed(open ? [...closed, p.id] : closed.filter((x) => x !== p.id))} className="flex w-full items-center gap-4 px-4 py-4 text-left hover:bg-raised disabled:cursor-default disabled:hover:bg-transparent sm:px-5">
                <span className="min-w-0 flex-1"><span className="block text-lg font-semibold">Phase {p.number}: {p.title}</span><span className="block text-sm font-normal text-muted">Weeks {p.from} to {p.to}. {p.summary}</span></span>
                <span className="hidden w-40 shrink-0 sm:block"><span className="mb-1 block text-right text-xs font-normal tabular-nums text-muted">{prog.done} of {prog.total} tasks</span><Progress label={`Phase ${p.number} progress`} value={prog.ratio} /></span>
                {filter === 'all' && <ChevronDown aria-hidden className={cx('size-5 shrink-0 text-muted transition-transform', open && 'rotate-180')} />}
              </button></h2>
              {open && <ul className="border-t border-line">{list.map((w) => {
                const pr = taskProgress(w.tasks), isNow = w.number === active;
                return (
                  <li key={w.id} className="border-b border-line last:border-b-0">
                    <Link to={`/plan/week/${w.number}`} className={cx('grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 border-l-[3px] py-3 pl-3 pr-4 hover:bg-raised sm:grid-cols-[2.25rem_minmax(0,1fr)_9rem] sm:pr-5', isNow ? 'border-accent' : 'border-transparent')}>
                      <span className="pt-px text-right text-sm tabular-nums text-muted">{w.number}</span>
                      <span className="min-w-0"><span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-medium">{w.title}</span>{isNow && <Badge tone="accent">Current</Badge>}{pr.ratio === 1 && <Badge tone="success">Complete</Badge>}{pr.ratio < 1 && pr.done > 0 && <Badge>Started</Badge>}{needs(w) && <Badge tone="warn">Needs revision</Badge>}</span><span className="block text-sm text-muted">{w.deliverable}</span></span>
                      <span className="col-start-2 mt-1 text-xs tabular-nums text-muted sm:col-start-3 sm:mt-0.5 sm:text-right"><span className="sm:block">{fmtShort(weekStart(s, w.number))}</span><span className="sm:hidden">, </span><span className="sm:block">{pr.done} of {pr.total}, {fmtMinutes(w.tasks.filter((t) => !t.optional && !t.archived).reduce((n, t) => n + t.estimatedMinutes, 0))}</span></span>
                    </Link>
                  </li>
                );
              })}</ul>}
            </Card>
          );
        })}
      </div>
    </>
  );
}
