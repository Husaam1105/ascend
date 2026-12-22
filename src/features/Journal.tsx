import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AreaField, Badge, Button, Card, Confirm, EmptyState, Input, Overlay, PageHeader, SelectField, TextField } from '../components/ui';
import { activeWeek } from '../lib/calendar';
import { fmtFull, localDate } from '../lib/dates';
import { useData, useDraft, useFieldErrors, useToday } from '../lib/hooks';
import { deleteEntry, saveEntry } from '../store/actions';
import { selectProjects, selectWeeks } from '../store/selectors';
import { newId } from '../store/store';
import type { JournalEntry } from '../types/domain';

export const PROMPTS = ['What did I learn or build independently?', 'Which concept was hardest?', 'Which bug did I solve, and how?', 'Where do I need help?', 'What can I explain confidently?', 'What will I improve next?'];
const KINDS = ['Reflection', 'Learning note', 'Bug solved', 'Idea', 'Other'];

export function Journal() {
  const s = useData();
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const isNew = params.get('new') === '1', id = params.get('entry');
  const entry = s.journal.find((e) => e.id === id);
  const week = Number(params.get('week')) || activeWeek(s, today);
  const term = q.trim().toLowerCase();
  const list = [...s.journal].filter((e) => !term || `${e.title} ${e.content} ${e.tags.join(' ')}`.toLowerCase().includes(term)).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <PageHeader title="Journal" action={<Button variant="primary" onClick={() => setParams({ new: '1' })}><Plus aria-hidden className="size-4" />Write entry</Button>}>Short and honest is enough.</PageHeader>
      {s.journal.length > 0 && <Input aria-label="Search journal" type="search" placeholder="Search title, text or tags" className="mb-5 max-w-sm" value={q} onChange={(e) => setQ(e.target.value)} />}
      {!list.length ? <EmptyState title={term ? 'No entries match' : 'Your journal is empty'} action={term ? <Button onClick={() => setQ('')}>Clear search</Button> : undefined}>{term ? undefined : 'Write what you built, what was hard and what you will try next.'}</EmptyState> : (
        <Card><ul className="divide-y divide-line">{list.map((e) => <li key={e.id}><button type="button" onClick={() => setParams({ entry: e.id })} className="block w-full px-4 py-4 text-left hover:bg-raised sm:px-5"><span className="flex flex-wrap items-baseline justify-between gap-x-4"><span className="font-semibold">{e.title}</span><span className="text-sm text-muted">{fmtFull(e.date)}</span></span><span className="mt-1 line-clamp-2 block text-sm text-muted">{e.content}</span><span className="mt-2 flex flex-wrap gap-2"><Badge>{e.category}</Badge>{e.weekNumber && <Badge>Week {e.weekNumber}</Badge>}{e.tags.map((t) => <Badge key={t}>#{t}</Badge>)}</span></button></li>)}</ul></Card>
      )}
      {(isNew || entry) && <Editor key={entry?.id ?? 'new'} entry={entry} week={week} onClose={() => setParams({}, { replace: true })} />}
    </>
  );
}
function Editor({ entry, week, onClose }: { entry?: JournalEntry; week: number; onClose: () => void }) {
  const s = useData();
  const init = { title: entry?.title ?? '', date: entry?.date ?? localDate(), category: entry?.category ?? 'Reflection', content: entry?.content ?? '', weekNumber: String(entry ? (entry.weekNumber ?? '') : week), projectId: entry?.projectId ?? '', tags: entry?.tags.join(', ') ?? '' };
  const d = useDraft(`journal-${entry?.id ?? 'new'}`, init);
  const v = d.value;
  const { errors, check } = useFieldErrors();
  const [del, setDel] = useState(false);
  const save = () => {
    if (!check({ title: !v.title.trim() && 'Enter a title.', date: !v.date && 'Choose a date.' })) return;
    saveEntry({ id: entry?.id ?? newId('entry'), title: v.title.trim(), date: v.date, category: v.category, content: v.content, weekNumber: v.weekNumber ? Number(v.weekNumber) : undefined, projectId: v.projectId || undefined, tags: [...new Set(v.tags.split(',').map((x) => x.trim().replace(/^#/, '')).filter(Boolean))] });
    d.reset(init); onClose();
  };
  return (
    <Overlay side open onClose={onClose} title={entry ? 'Edit entry' : 'New entry'} description={d.dirty ? 'Your draft is kept if you close this.' : undefined} footer={<>{entry && <Button variant="danger" className="mr-auto" onClick={() => setDel(true)}>Delete</Button>}{d.dirty && <Button variant="ghost" onClick={() => { d.reset(init); onClose(); }}>Discard</Button>}<Button variant="primary" onClick={save}>Save entry</Button></>}>
      <div className="space-y-5">
        <TextField label="Title" maxLength={120} error={errors.title} value={v.title} onChange={(e) => d.set({ title: e.target.value })} />
        <AreaField label="Entry" rows={12} value={v.content} onChange={(e) => d.set({ content: e.target.value })} />
        <div><p className="mb-2 text-sm font-medium">Add a prompt</p><div className="flex flex-wrap gap-2">{PROMPTS.map((p) => <Button key={p} size="sm" className="text-left!" onClick={() => d.set({ content: `${v.content}${v.content.trim() ? '\n\n' : ''}${p}\n` })}>{p}</Button>)}</div></div>
        <div className="grid gap-4 sm:grid-cols-2"><TextField label="Date" error={errors.date} type="date" value={v.date} onChange={(e) => d.set({ date: e.target.value })} /><SelectField label="Type" value={v.category} onChange={(e) => d.set({ category: e.target.value })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</SelectField><SelectField label="Week" value={v.weekNumber} onChange={(e) => d.set({ weekNumber: e.target.value })}><option value="">No week</option>{selectWeeks(s).map((w) => <option key={w.id} value={w.number}>{w.number}: {w.title}</option>)}</SelectField><SelectField label="Project" value={v.projectId} onChange={(e) => d.set({ projectId: e.target.value })}><option value="">No project</option>{selectProjects(s).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</SelectField></div>
        <TextField label="Tags" hint="Separate with commas" value={v.tags} onChange={(e) => d.set({ tags: e.target.value })} />
        {entry?.weekNumber && <p className="text-sm"><Link className="font-medium text-accent underline decoration-control underline-offset-4 hover:decoration-accent" to={`/plan/week/${entry.weekNumber}`}>Open week {entry.weekNumber}</Link></p>}
      </div>
      <Confirm danger open={del} onClose={() => setDel(false)} onConfirm={() => { if (entry) deleteEntry(entry.id); d.reset(init); onClose(); }} title="Delete this entry?" confirmLabel="Delete entry"><p>You can undo this for a few seconds.</p></Confirm>
    </Overlay>
  );
}
