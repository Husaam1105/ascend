import { useState } from 'react';
import { AreaField, Button, Checkbox, Overlay, SelectField, TextField } from '../components/ui';
import { skills } from '../data/skills';
import { useData, useDraft, useFieldErrors } from '../lib/hooks';
import { findCycle } from '../lib/schedule';
import { selectResources, selectTaskMap } from '../store/selectors';
import { CATEGORIES, type Category, type Resource, type Task, type TaskView } from '../types/domain';

export const blankTask = (id: string, weekId: string): Task => ({ id, weekId, title: '', category: 'Practice', description: '', exercise: '', priority: 'medium', estimatedMinutes: 45, optional: false, resourceIds: [], skillIds: [], prerequisiteIds: [], criteria: [] });

function Picks({ title, items, value, onChange }: { title: string; items: { id: string; label: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  return <details className="rounded-md border border-line"><summary className="flex min-h-11 items-center justify-between px-3 text-sm font-medium"><span>{title}</span><span className="text-muted">{value.length} selected</span></summary><div className="max-h-56 overflow-y-auto border-t border-line px-3">{items.map((i) => <Checkbox key={i.id} className="w-full" label={i.label} checked={value.includes(i.id)} onChange={(v) => onChange(v ? [...value, i.id] : value.filter((x) => x !== i.id))} />)}{!items.length && <p className="py-3 text-sm text-muted">Nothing to choose from.</p>}</div></details>;
}
export function TaskEditor({ task, draftKey, title, siblings, onSave, onClose }: { task: Task; draftKey: string; title: string; siblings: TaskView[]; onSave: (t: Task) => void; onClose: () => void }) {
  const s = useData();
  const d = useDraft(draftKey, { ...task, criteriaText: task.criteria.join('\n') });
  const { errors, check } = useFieldErrors();
  const [error, setError] = useState('');
  const v = d.value;
  const save = () => {
    setError('');
    if (!check({ title: !v.title.trim() && 'Enter a title.', minutes: !(v.estimatedMinutes >= 5 && v.estimatedMinutes <= 1200) && 'Enter 5 to 1200 minutes.' })) return;
    const { criteriaText, ...rest } = v;
    const next: Task = { ...rest, id: task.id, weekId: task.weekId, title: v.title.trim(), criteria: criteriaText.split('\n').map((x) => x.trim()).filter(Boolean) };
    if (findCycle([...[...selectTaskMap(s).values()].filter((t) => t.id !== next.id), next])) return setError('Those prerequisites form a loop. Remove one of them.');
    onSave(next); d.reset(v); onClose();
  };
  return (
    <Overlay open onClose={onClose} title={title} description={d.dirty ? 'Unsaved changes are kept if you close this.' : undefined}
      footer={<>{d.dirty && <Button variant="ghost" onClick={() => { d.reset({ ...task, criteriaText: task.criteria.join('\n') }); onClose(); }}>Discard changes</Button>}<Button variant="primary" onClick={save}>Save task</Button></>}>
      <form noValidate className="space-y-5" onSubmit={(e) => { e.preventDefault(); save(); }}>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <TextField label="Title" maxLength={120} error={errors.title} value={v.title} onChange={(e) => d.set({ title: e.target.value })} />
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField label="Type" value={v.category} onChange={(e) => d.set({ category: e.target.value as Category })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</SelectField>
          <TextField label="Minutes" error={errors.minutes} type="number" min={5} max={1200} value={v.estimatedMinutes || ''} onChange={(e) => d.set({ estimatedMinutes: Math.round(Number(e.target.value)) })} />
          <SelectField label="Priority" value={v.priority} onChange={(e) => d.set({ priority: e.target.value as Task['priority'] })}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></SelectField>
        </div>
        <AreaField label="Instructions" rows={4} value={v.description} onChange={(e) => d.set({ description: e.target.value })} />
        <AreaField label="Independent exercise (optional)" value={v.exercise} onChange={(e) => d.set({ exercise: e.target.value })} />
        <AreaField label="Done when" hint="One check per line" value={v.criteriaText} onChange={(e) => d.set({ criteriaText: e.target.value })} />
        <Checkbox label="Optional task" checked={v.optional} onChange={(optional) => d.set({ optional })} />
        <Picks title="Comes after" items={siblings.filter((t) => t.id !== task.id).map((t) => ({ id: t.id, label: t.title }))} value={v.prerequisiteIds} onChange={(prerequisiteIds) => d.set({ prerequisiteIds })} />
        <Picks title="Resources" items={selectResources(s).map((r: Resource) => ({ id: r.id, label: `${r.provider}: ${r.title}` }))} value={v.resourceIds} onChange={(resourceIds) => d.set({ resourceIds })} />
        <Picks title="Skills" items={skills.map((x) => ({ id: x.id, label: x.title }))} value={v.skillIds} onChange={(skillIds) => d.set({ skillIds })} />
      </form>
    </Overlay>
  );
}
