import { Link } from 'react-router-dom';
import { phases } from '../data/phases';
import { taskProgress } from '../lib/analytics';
import { cx } from './ui';
import type { WeekView } from '../types/domain';

/** The year as 52 rising steps. Each step fills with that week's completed required work. Each phase opens in the roadmap. */
export function YearLine({ weeks, active }: { weeks: WeekView[]; active: number }) {
  const ratio = new Map(weeks.map((w) => [w.id, taskProgress(w.tasks).ratio]));
  const complete = (from: number, to: number) => weeks.filter((w) => w.number >= from && w.number <= to && ratio.get(w.id) === 1).length;
  const now = phases.find((p) => active >= p.from && active <= p.to)!;
  return (
    <nav aria-label="The year">
      <div className="flex items-end gap-1.5 sm:gap-3">
        {phases.map((p) => (
          <Link key={p.id} to={`/plan/year?phase=${p.id}`} aria-label={`Phase ${p.number}, ${p.short}: weeks ${p.from} to ${p.to}, ${complete(p.from, p.to)} of ${p.to - p.from + 1} complete`} className="group flex min-h-14 min-w-0 flex-col justify-end rounded-sm" style={{ flex: p.to - p.from + 1 }}>
            <span aria-hidden className="flex items-end gap-px sm:gap-[3px]">
              {weeks.filter((w) => w.phaseId === p.id).map((w) => (
                <span key={w.id} title={`Week ${w.number}: ${w.title}`} className={cx('relative flex-1 overflow-hidden rounded-[2px] transition-colors', w.number === active ? 'bg-accent-soft outline-2 outline-offset-1 outline-accent' : 'bg-line group-hover:bg-control')} style={{ height: 10 + (w.number / 52) * 42 }}>
                  <span className="absolute inset-x-0 bottom-0 bg-accent" style={{ height: `${ratio.get(w.id)! * 100}%` }} />
                </span>
              ))}
            </span>
            <span aria-hidden className={cx('mt-2 truncate text-xs group-hover:text-accent max-sm:hidden', p === now ? 'font-medium text-ink' : 'text-muted')}>{p.short}</span>
          </Link>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted sm:hidden">Week {active} of 52, {now.title}</p>
    </nav>
  );
}
