import { Bookmark, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AreaField, Button, Card, cx, EmptyState, IconButton, Input, Overlay, PageHeader, Select, SelectField, TextField } from '../components/ui';
import { phases } from '../data/phases';
import { useData, useDraft, useFieldErrors } from '../lib/hooks';
import { deleteResource, saveResource, toggleBookmark } from '../store/actions';
import { selectResources, selectWeeks } from '../store/selectors';
import { newId } from '../store/store';
import type { Resource } from '../types/domain';

const TYPES: Resource['type'][] = ['Course', 'Documentation', 'Practice', 'Video', 'Dataset', 'Research', 'Other'];
const LEVELS: Resource['difficulty'][] = ['Beginner', 'Intermediate', 'Advanced'];
const blank = { provider: '', title: '', url: '', description: '', topic: '', type: 'Other' as Resource['type'], difficulty: 'Beginner' as Resource['difficulty'] };

export function Resources() {
  const s = useData();
  const all = selectResources(s);
  const [f, setF] = useState({ q: '', topic: '', type: '', level: '', phase: '', saved: false });
  const [edit, setEdit] = useState<Resource | 'new' | null>(null);
  const uses = new Map<string, number[]>();
  selectWeeks(s).forEach((w) => new Set([...w.resourceIds, ...w.tasks.filter((t) => !t.archived).flatMap((t) => t.resourceIds)]).forEach((id) => uses.set(id, [...(uses.get(id) ?? []), w.number])));
  const phase = phases.find((p) => p.id === f.phase);
  const q = f.q.trim().toLowerCase();
  const list = all.filter((r) => (!q || `${r.title} ${r.provider} ${r.topic} ${r.description}`.toLowerCase().includes(q)) && (!f.topic || r.topic === f.topic) && (!f.type || r.type === f.type) && (!f.level || r.difficulty === f.level) && (!f.saved || s.bookmarks.includes(r.id)) && (!phase || (uses.get(r.id) ?? []).some((n) => n >= phase.from && n <= phase.to)));
  const pick = (label: string, k: 'topic' | 'type' | 'level' | 'phase', opts: [string, string][]) => <Select aria-label={label} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}><option value="">{label}</option>{opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select>;
  const same = (xs: string[]): [string, string][] => xs.map((x) => [x, x]);
  return (
    <>
      <PageHeader title="Resources" action={<Button onClick={() => setEdit('new')}><Plus aria-hidden className="size-4" />Add resource</Button>}>Official courses and documentation, matched to your weeks.</PageHeader>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-[1.6fr_1fr_1fr_1fr_1.3fr_auto]">
        <Input aria-label="Search resources" type="search" placeholder="Search resources" className="col-span-2 lg:col-span-1" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        {pick('Any topic', 'topic', same([...new Set(all.map((r) => r.topic).filter(Boolean))].sort()))}{pick('Any type', 'type', same(TYPES))}{pick('Any level', 'level', same(LEVELS))}{pick('Any phase', 'phase', phases.map((p) => [p.id, `${p.number}: ${p.title}`]))}
        <Button aria-pressed={f.saved} className={cx('col-span-2 lg:col-span-1', f.saved && 'border-accent bg-accent-soft text-accent')} onClick={() => setF({ ...f, saved: !f.saved })}><Bookmark aria-hidden className="size-4" fill={f.saved ? 'currentColor' : 'none'} />Saved</Button>
      </div>
      <p role="status" className="mb-3 text-sm text-muted">{list.length} of {all.length} resources</p>
      {!list.length ? <EmptyState title={f.saved && !s.bookmarks.length ? 'You have not saved anything yet' : 'No resources match'} action={<Button onClick={() => setF({ q: '', topic: '', type: '', level: '', phase: '', saved: false })}>Clear filters</Button>}>{f.saved && !s.bookmarks.length ? 'Use the bookmark button beside a resource.' : undefined}</EmptyState> : (
        <Card><ul className="divide-y divide-line">{list.map((r) => {
          const weeks = uses.get(r.id) ?? [], on = s.bookmarks.includes(r.id), custom = s.customResources.some((c) => c.id === r.id);
          return (
            <li key={r.id} className="flex items-start gap-2 py-2.5 pl-4 pr-2 sm:pl-5">
              <div className="min-w-0 flex-1">
                <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center font-medium underline-offset-4 hover:text-accent hover:underline">{r.title}<span className="sr-only"> (opens in a new tab)</span></a>
                <p className="text-sm text-muted">{r.description}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted"><span>{[r.provider, r.type, r.difficulty, r.topic].filter(Boolean).join(', ')}</span>{weeks.slice(0, 4).map((n) => <Link key={n} className="inline-flex min-h-9 items-center font-medium text-accent underline decoration-control underline-offset-4 hover:decoration-accent sm:min-h-6" to={`/plan/week/${n}`}>Week {n}</Link>)}{weeks.length > 4 && <span>and {weeks.length - 4} more</span>}</p>
                {custom && <div className="flex gap-2"><Button size="sm" variant="text" onClick={() => setEdit(r)}>Edit</Button><Button size="sm" variant="text" onClick={() => deleteResource(r.id)} aria-label={`Remove ${r.title}`}>Remove</Button></div>}
              </div>
              <IconButton label={`${on ? 'Remove bookmark from' : 'Bookmark'} ${r.title}`} aria-pressed={on} onClick={() => toggleBookmark(r.id)}><Bookmark className={cx('size-[18px]', on && 'text-accent')} fill={on ? 'currentColor' : 'none'} /></IconButton>
            </li>
          );
        })}</ul></Card>
      )}
      {edit && <Editor key={edit === 'new' ? 'new' : edit.id} value={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </>
  );
}
function Editor({ value, onClose }: { value: Resource | null; onClose: () => void }) {
  const d = useDraft(`resource-${value?.id ?? 'new'}`, value ?? { ...blank });
  const v = d.value;
  const { errors, check } = useFieldErrors();
  const save = () => {
    if (!check({ title: !v.title.trim() && 'Enter a title.', url: !/^https?:\/\/\S+$/i.test(v.url.trim()) && 'Enter a link that starts with http:// or https://' })) return;
    saveResource({ ...v, title: v.title.trim(), url: v.url.trim(), id: value?.id ?? newId('resource') });
    d.reset(v); onClose();
  };
  return (
    <Overlay open onClose={onClose} title={value ? 'Edit resource' : 'Add a resource'} footer={<>{d.dirty && <Button variant="ghost" onClick={() => { d.reset(value ?? { ...blank }); onClose(); }}>Discard changes</Button>}<Button variant="primary" onClick={save}>Save resource</Button></>}>
      <div className="space-y-4"><TextField label="Title" maxLength={120} error={errors.title} value={v.title} onChange={(e) => d.set({ title: e.target.value })} /><TextField label="Link" error={errors.url} type="url" value={v.url} onChange={(e) => d.set({ url: e.target.value })} /><div className="grid gap-4 sm:grid-cols-2"><TextField label="Provider" value={v.provider} onChange={(e) => d.set({ provider: e.target.value })} /><TextField label="Topic" value={v.topic} onChange={(e) => d.set({ topic: e.target.value })} /><SelectField label="Type" value={v.type} onChange={(e) => d.set({ type: e.target.value as Resource['type'] })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</SelectField><SelectField label="Level" value={v.difficulty} onChange={(e) => d.set({ difficulty: e.target.value as Resource['difficulty'] })}>{LEVELS.map((t) => <option key={t}>{t}</option>)}</SelectField></div><AreaField label="Description" value={v.description} onChange={(e) => d.set({ description: e.target.value })} /></div>
    </Overlay>
  );
}
