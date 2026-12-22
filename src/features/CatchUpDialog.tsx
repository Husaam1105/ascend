import { useState } from 'react';
import { Banner, Button, Overlay } from '../components/ui';
import { previewLate, type LateStrategy } from '../lib/catchup';
import { fmtFull, fmtMinutes } from '../lib/dates';
import { useData, useToday } from '../lib/hooks';
import { catchUp } from '../store/actions';
import { selectWeeks } from '../store/selectors';
import { PlanPreview } from './PlanDialog';

const OPTIONS: { id: LateStrategy; title: string; text: string; suggested?: boolean }[] = [
  { id: 'fit', title: 'Fit it into free time', text: 'Late tasks go into unused study time over the next four weeks. Nothing else moves.', suggested: true },
  { id: 'shift', title: 'Move the year back', text: 'This week gets longer and later weeks start later, so the pace stays the same.' },
  { id: 'defer', title: 'Set it aside', text: 'Late tasks are marked as deferred. They still count as unfinished, and you can reopen them.' },
];
export function CatchUpDialog({ onClose }: { onClose: () => void }) {
  const s = useData();
  const [today] = useState(useToday());
  const [strategy, setStrategy] = useState<LateStrategy>('fit');
  const p = previewLate(s, selectWeeks(s), strategy, today);
  const left = p.plan?.overflow ?? [];
  const placed = p.plan?.placements.length ?? 0;
  const nothing = strategy === 'fit' ? !placed : strategy === 'shift' && !p.shift;
  return (
    <Overlay side open onClose={onClose} title="Catch up" description={`${p.tasks.length} late ${p.tasks.length === 1 ? 'task' : 'tasks'}, ${fmtMinutes(p.minutes)}. Nothing changes until you confirm.`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={nothing} onClick={() => { catchUp(p); onClose(); }}>Confirm changes</Button></>}>
      <div className="space-y-6">
        <fieldset><legend className="mb-2 font-semibold">What should happen to the late work?</legend><div className="space-y-2">{OPTIONS.map((o) => (
          <label key={o.id} className="flex cursor-pointer gap-3 rounded-md border border-line p-3 has-checked:border-accent has-checked:bg-accent-soft"><input type="radio" name="late" className="mt-1 size-4 accent-[var(--accent)]" checked={strategy === o.id} onChange={() => setStrategy(o.id)} /><span><span className="font-medium">{o.title}{o.suggested && ' (suggested)'}</span><span className="block text-sm text-muted">{o.text}</span></span></label>
        ))}</div></fieldset>
        <section aria-label="Preview" aria-live="polite" className="space-y-3">
          <h3 className="font-semibold">What will change</h3>
          {strategy === 'fit' && <p className="text-sm">{placed === 0 ? 'There is no free study time in the next four weeks.' : left.length ? `${placed} of ${p.tasks.length} late tasks fit.` : 'All of it fits.'}</p>}
          {strategy === 'fit' && left.length > 0 && <Banner tone="warn" title={`${fmtMinutes(p.plan!.overflowMinutes)} does not fit`}>{left.map((o) => o.title).join(', ')}. This stays listed as late. Moving the year back would make room for everything.</Banner>}
          {p.shift && <ul className="list-disc space-y-1 pl-5 text-sm marker:text-muted"><li>Week {p.shift.fromWeek} and later start {p.shift.days} days later.</li><li>The roadmap ends {fmtFull(p.newEnd)} instead of {fmtFull(p.oldEnd)}.</li><li>You can undo this later in Academics, under Exams and dates.</li></ul>}
          {strategy === 'shift' && left.length > 0 && <Banner tone="warn" title={`${fmtMinutes(p.plan!.overflowMinutes)} still does not fit`}>Your exams leave too little study time. It stays listed as late.</Banner>}
          {strategy === 'defer' && <ul className="list-disc space-y-1 pl-5 text-sm marker:text-muted">{p.tasks.map((t) => <li key={t.id}>{t.title}</li>)}</ul>}
          {p.warnings.map((w) => <Banner key={w} tone="warn" title={w} />)}
          {p.plan && placed > 0 && <PlanPreview plan={{ ...p.plan, overflow: [], days: p.plan.days.filter((d) => d.items.some((i) => !i.booked)) }} />}
        </section>
      </div>
    </Overlay>
  );
}
