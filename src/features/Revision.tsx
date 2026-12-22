import { useState } from 'react';
import { AreaField, Badge, Button, Card, EmptyState, Field, Input, Overlay, PageHeader, Section, TextField } from '../components/ui';
import { fmtShort, relativeDay } from '../lib/dates';
import { useData, useToday } from '../lib/hooks';
import { dueRevisions, INTERVALS } from '../lib/revision';
import { addRevision, patchRevision, recordRevision } from '../store/actions';
import { selectTaskMap } from '../store/selectors';
import { newId } from '../store/store';
import type { Revision as Item } from '../types/domain';
import { useTaskParam } from './shared';

const CONF = { unknown: 'Not reviewed yet', difficult: 'Last time: difficult', okay: 'Last time: okay', confident: 'Last time: confident' };

function Row({ r, due }: { r: Item; due?: boolean }) {
  const today = useToday();
  const s = useData();
  const { open } = useTaskParam();
  const [edit, setEdit] = useState(false);
  const hasTask = r.sourceType === 'task' && selectTaskMap(s).has(r.sourceId);
  const gap = (n: number) => `${INTERVALS[n]} ${INTERVALS[n] === 1 ? 'day' : 'days'}`;
  return (
    <li className="px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1">
        <div className="min-w-0 flex-1 basis-40"><p className="font-semibold">{r.concept}</p>{r.reason && <p className="text-sm">{r.reason}</p>}<p className="mt-0.5 text-xs text-muted">{CONF[r.confidence]}{r.history.length > 0 && `, reviewed ${r.history.length} ${r.history.length === 1 ? 'time' : 'times'}`}</p></div>
        {r.status === 'active' && <Badge tone={r.nextDate < today ? 'warn' : due ? 'accent' : 'neutral'}>{r.nextDate < today ? 'Overdue, ' : ''}{r.nextDate < today ? fmtShort(r.nextDate) : relativeDay(r.nextDate, today)}</Badge>}
      </div>
      {due && <div role="group" aria-label={`How did “${r.concept}” go?`} className="mt-3 grid grid-cols-3 gap-2 sm:flex">
        <Button className="flex-col gap-0! px-2!" onClick={() => recordRevision(r.id, 'difficult')}>Difficult<span className="text-xs font-normal text-muted">{gap(Math.max(0, r.step - 1))}</span></Button>
        <Button className="flex-col gap-0! px-2!" onClick={() => recordRevision(r.id, 'okay')}>Okay<span className="text-xs font-normal text-muted">{gap(r.step)}</span></Button>
        <Button className="flex-col gap-0! px-2!" onClick={() => recordRevision(r.id, 'confident')}>Confident<span className="text-xs font-normal text-muted">{gap(Math.min(4, r.step + 1))}</span></Button>
      </div>}
      <div className="mt-2 flex flex-wrap items-center gap-x-2">
        {hasTask && <Button variant="text" size="sm" onClick={() => open(r.sourceId)}>Open task</Button>}
        {r.status === 'active' ? <><Button variant="text" size="sm" onClick={() => setEdit(!edit)} aria-expanded={edit}>Change date</Button><Button variant="text" size="sm" onClick={() => patchRevision(r.id, { status: 'resolved' }, 'Marked as resolved')}>Resolve</Button></> : <Button variant="text" size="sm" onClick={() => patchRevision(r.id, { status: 'active', nextDate: today }, 'Reopened. It is due today')}>Reopen</Button>}
      </div>
      {edit && <div className="mt-2 max-w-52"><Field label="Next review">{(a) => <Input {...a} type="date" value={r.nextDate} onChange={(e) => e.target.value && patchRevision(r.id, { nextDate: e.target.value }, 'Review date changed')} />}</Field></div>}
      {r.history.length > 0 && <details className="mt-1 text-sm"><summary className="inline-flex min-h-9 items-center text-muted hover:text-ink">History</summary><ul className="text-muted">{[...r.history].reverse().map((h, i) => <li key={i}>{fmtShort(h.date)}: {h.outcome}</li>)}</ul></details>}
    </li>
  );
}
export function Revision() {
  const s = useData();
  const today = useToday();
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ concept: '', reason: '' });
  const due = dueRevisions(s, today);
  const later = s.revisions.filter((r) => r.status === 'active' && r.nextDate > today).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  const resolved = s.revisions.filter((r) => r.status === 'resolved');
  const add = () => { if (!f.concept.trim()) return; addRevision({ sourceType: 'skill', sourceId: newId('concept'), concept: f.concept.trim(), reason: f.reason.trim() }); setF({ concept: '', reason: '' }); setAdding(false); };
  const list = (xs: Item[], isDue?: boolean) => <Card><ul className="divide-y divide-line">{xs.map((r) => <Row key={r.id} r={r} due={isDue} />)}</ul></Card>;
  return (
    <>
      <PageHeader title="Revision" action={<Button onClick={() => setAdding(true)}>Add a concept</Button>}>Explain each idea from memory first, then say how it went.</PageHeader>
      <div className="space-y-9">
        <Section title="Due today">{due.length ? list(due, true) : <EmptyState title="Nothing is due">{s.revisions.length ? 'The next review appears here on its date.' : 'Flag a task or skill as difficult and it comes back after 1, 3, 7, 14 and 30 days.'}</EmptyState>}</Section>
        {later.length > 0 && <Section title="Upcoming">{list(later)}</Section>}
        {resolved.length > 0 && <Section title="Resolved">{list(resolved)}</Section>}
      </div>
      <Overlay open={adding} onClose={() => setAdding(false)} title="Add a concept to revise" footer={<Button variant="primary" onClick={add} disabled={!f.concept.trim()}>Add to revision</Button>}><div className="space-y-4"><TextField label="Concept" hint="Needed before you can add it" value={f.concept} onChange={(e) => setF({ ...f, concept: e.target.value })} /><AreaField label="What is difficult about it?" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></div></Overlay>
    </>
  );
}
