import { useState } from 'react';
import { Banner, Button, cx, Overlay } from '../components/ui';
import { fmtDow, fmtMinutes, fmtRange, fmtShort } from '../lib/dates';
import { useData, useToday } from '../lib/hooks';
import { GRACE, planForWeek, type Plan } from '../lib/schedule';
import { savePlan } from '../store/actions';
import { selectWeeks } from '../store/selectors';

export function PlanPreview({ plan }: { plan: Plan }) {
  return (
    <div className="space-y-4">
      {plan.overflow.length > 0 && <Banner tone="warn" title={`${fmtMinutes(plan.overflowMinutes)} of work does not fit`}>These stay unscheduled: {plan.overflow.map((o) => o.title).join(', ')}. Add study time, defer something, or let it carry over.</Banner>}
      <ul className="divide-y divide-line">
        {plan.days.filter((d) => d.capacity > 0 || d.items.length > 0).map((d) => { const booked = d.items.filter((i) => i.booked).reduce((n, i) => n + i.minutes, 0); return (
          <li key={d.date} className="grid grid-cols-[4.5rem_1fr] gap-3 py-3 text-sm">
            <span><span className="font-medium">{fmtDow(d.date)}</span><span className="block text-xs text-muted">{fmtShort(d.date)}</span></span>
            <div className="min-w-0">
              {d.items.length ? d.items.filter((i) => !i.booked).map((i) => <p key={i.taskId} className="flex justify-between gap-3"><span className="min-w-0">{i.title}{i.fixed && <span className="text-muted"> (your date)</span>}</span><span className="shrink-0 tabular-nums text-muted">{fmtMinutes(i.minutes)}</span></p>) : <p className="text-muted">Free</p>}
              {booked > 0 && <p className="flex justify-between gap-3 text-muted"><span>Already planned or studied</span><span className="shrink-0 tabular-nums">{fmtMinutes(booked)}</span></p>}
              <p className={cx('mt-1 text-xs tabular-nums', d.used > d.capacity + GRACE ? 'font-medium text-warn' : 'text-muted')}>{d.used > d.capacity + GRACE ? `Over by ${fmtMinutes(d.used - d.capacity)}` : `${fmtMinutes(d.used)} of ${fmtMinutes(d.capacity)} used`}</p>
            </div>
          </li>
        ); })}
      </ul>
    </div>
  );
}
export function PlanDialog({ week, onClose }: { week: number; onClose: () => void }) {
  const s = useData();
  const [today] = useState(useToday());
  const plan = planForWeek(s, selectWeeks(s), week, today);
  const changes = plan.placements.filter((p) => p.previous !== p.start).length;
  return (
    <Overlay open onClose={onClose} title={`Plan week ${week}`} description={`${fmtRange(plan.from, plan.to)}. Nothing changes until you apply it.`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!plan.placements.length} onClick={() => { savePlan(plan); onClose(); }}>Apply schedule</Button></>}>
      {plan.placements.length + plan.overflow.length === 0 ? <p className="text-sm">There is no open required work left to schedule in this week.</p> : <>
        <p className="mb-2 text-sm text-muted">{changes === 0 ? 'Your dates are already up to date' : changes === 1 ? '1 task gets a new date' : `${changes} tasks get a new date`}. SAT time is already set aside, and dates you chose yourself stay fixed.{plan.optional.length > 0 && ` Optional and left out: ${plan.optional.map((t) => t.title).join(', ')}.`}</p>
        <PlanPreview plan={plan} />
      </>}
    </Overlay>
  );
}
