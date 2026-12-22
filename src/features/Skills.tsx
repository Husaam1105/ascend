import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { Badge, AreaField, Banner, Button, Card, Checkbox, Chips, cx, EmptyState, Input, Overlay, PageHeader, SelectField, TextField } from '../components/ui';
import { skills } from '../data/skills';
import { taskProgress } from '../lib/analytics';
import { activeWeek } from '../lib/calendar';
import { useData, useDraft, useToday } from '../lib/hooks';
import { addRevision, EMPTY_SKILL, saveSkill } from '../store/actions';
import { selectWeeks } from '../store/selectors';
import { SKILL_LEVELS, type Skill, type SkillLevel } from '../types/domain';
import { useTaskParam } from './shared';

function Level({ level }: { level: SkillLevel }) {
  const n = SKILL_LEVELS.indexOf(level);
  return <span className="inline-flex items-center gap-2.5 text-sm"><span aria-hidden className="flex gap-1">{[1, 2, 3, 4].map((i) => <span key={i} className={cx('h-2 w-4 rounded-[2px]', i <= n ? 'bg-accent' : 'bg-line')} />)}</span><span className={cx('w-[5.6rem]', n === 0 && 'text-muted')}>{level}</span></span>;
}
export function Skills() {
  const s = useData();
  const [q, setQ] = useState('');
  const groups = [...new Set(skills.map((x) => x.group))];
  const [group, setGroup] = useState('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const list = skills.filter((x) => (group === 'all' || x.group === group) && x.title.toLowerCase().includes(q.trim().toLowerCase()));
  const open = skills.find((x) => x.id === openId);
  const active = activeWeek(s, useToday());
  const filtering = group !== 'all' || !!q.trim();
  const firstWeek = new Map<string, number>(), finished = new Set<string>();
  selectWeeks(s).forEach((w) => {
    const complete = taskProgress(w.tasks).ratio === 1;
    new Set([...w.skillIds, ...w.tasks.filter((t) => !t.archived).flatMap((t) => t.skillIds)]).forEach((id) => { if (!firstWeek.has(id)) firstWeek.set(id, w.number); if (complete) finished.add(id); });
  });
  const ready = list.filter((x) => finished.has(x.id) && (s.skills[x.id]?.level ?? 'Not started') === 'Not started');
  const rows = (xs: Skill[]) => <Card><ul className="divide-y divide-line">{xs.map((x) => { const r = s.skills[x.id] ?? EMPTY_SKILL; return <li key={x.id}><button type="button" onClick={() => setOpenId(x.id)} className="flex min-h-12 w-full flex-col items-start justify-between gap-x-4 gap-y-1 px-4 py-2 text-left hover:bg-raised sm:flex-row sm:items-center"><span className="font-medium">{x.title}{r.difficult && <span className="ml-2"><Badge tone="warn">Difficult</Badge></span>}</span><Level level={r.level} /></button></li>; })}</ul></Card>;
  return (
    <>
      <PageHeader title="Skills">Set levels from what you can do unaided. Finishing tasks never changes a level for you.</PageHeader>
      <div className="mb-6 space-y-4"><Input aria-label="Search skills" type="search" placeholder="Search skills" className="max-w-sm" value={q} onChange={(e) => setQ(e.target.value)} /><Chips label="Category" value={group} onChange={setGroup} items={[{ id: 'all', label: 'All' }, ...groups.map((g) => ({ id: g, label: g }))]} /></div>
      {!list.length && <EmptyState title="No skills match">Try a shorter word or another category.</EmptyState>}
      <div className="space-y-4">
        {ready.length > 0 && <section aria-label="Ready to rate" className="mb-8"><h2 className="font-semibold">Ready to rate</h2><p className="mb-2 text-sm text-muted">You finished the weeks that teach these. What can you do without help?</p>{rows(ready)}</section>}
        {groups.map((g) => {
          const xs = list.filter((x) => x.group === g && !ready.includes(x));
          if (!xs.length) return null;
          const from = Math.min(...xs.map((x) => firstWeek.get(x.id) ?? 52));
          const soon = filtering || from <= active || xs.some((x) => s.skills[x.id]);
          return <details key={`${g}-${filtering}`} open={soon} className="group"><summary className="flex min-h-11 items-center gap-2 rounded-sm"><ChevronDown aria-hidden className="size-4 -rotate-90 text-muted transition-transform group-open:rotate-0" /><h2 className="font-semibold">{g}</h2><span className="text-sm text-muted">{xs.length} {xs.length === 1 ? 'skill' : 'skills'}{!soon && `, from week ${from}`}</span></summary><div className="mt-1">{rows(xs)}</div></details>;
        })}
      </div>
      {open && <SkillPanel key={open.id} skill={open} onClose={() => setOpenId(null)} />}
    </>
  );
}
function SkillPanel({ skill, onClose }: { skill: Skill; onClose: () => void }) {
  const s = useData();
  const saved = s.skills[skill.id] ?? EMPTY_SKILL;
  const d = useDraft(`skill-${skill.id}`, saved);
  const v = d.value;
  const { open } = useTaskParam();
  const [error, setError] = useState('');
  const tasks = selectWeeks(s).flatMap((w) => w.tasks.filter((t) => !t.archived && t.skillIds.includes(skill.id)).map((t) => ({ t, w: w.number })));
  const mastered = v.level === 'Mastered';
  const save = () => {
    if (mastered && (!v.evidence.trim() || !v.mentorVerified)) return setError('Mastered needs both evidence and your mentor’s confirmation. Choose Practiced until then.');
    const next = { ...v, mentorVerified: mastered && v.mentorVerified, lastPracticed: v.lastPracticed || undefined };
    saveSkill(skill.id, next);
    if (next.difficult && !saved.difficult) addRevision({ sourceType: 'skill', sourceId: skill.id, concept: skill.title, reason: next.notes.split('\n')[0] });
    d.reset(next); onClose();
  };
  return (
    <Overlay side open onClose={onClose} title={skill.title} description={skill.group} footer={<>{d.dirty && <Button variant="ghost" onClick={() => { d.reset(saved); onClose(); }}>Discard changes</Button>}<Button variant="primary" onClick={save}>Save skill</Button></>}>
      <div className="space-y-5">
        {error && <Banner tone="danger" title={error} />}
        <SelectField label="Level" value={v.level} onChange={(e) => { d.set({ level: e.target.value as SkillLevel }); setError(''); }} hint={{ 'Not started': 'You have not met it yet.', Introduced: 'You have seen it explained.', Learning: 'You can use it with help or notes.', Practiced: 'You can use it alone on familiar problems.', Mastered: 'You solved an unfamiliar problem, or explained it, without help.' }[v.level]}>{SKILL_LEVELS.map((l) => <option key={l}>{l}</option>)}</SelectField>
        <AreaField label={mastered ? 'Evidence (required)' : 'Evidence'} hint="Which unfamiliar exercise or explanation shows this?" value={v.evidence} onChange={(e) => d.set({ evidence: e.target.value })} />
        {mastered && <Checkbox label={`${s.profile.mentorName || 'My mentor'} has checked this evidence`} checked={v.mentorVerified} onChange={(mentorVerified) => { d.set({ mentorVerified }); setError(''); }} />}
        <TextField label="Last practised" type="date" value={v.lastPracticed ?? ''} onChange={(e) => d.set({ lastPracticed: e.target.value })} />
        <AreaField label="Notes" value={v.notes} onChange={(e) => d.set({ notes: e.target.value })} />
        <Checkbox label="This is difficult. Add it to revision" checked={v.difficult} onChange={(difficult) => d.set({ difficult })} />
        <section><h3 className="mb-1 font-semibold">Linked tasks</h3>{tasks.length ? <ul>{tasks.map(({ t, w }) => <li key={t.id}><button type="button" className="min-h-11 text-left text-sm underline-offset-4 hover:underline sm:min-h-9" onClick={() => { onClose(); open(t.id); }}><span className="font-medium">{t.title}</span><span className="text-muted">, week {w}{t.progress.status === 'completed' && ', completed'}</span></button></li>)}</ul> : <p className="text-sm text-muted">No tasks use this skill.</p>}</section>
      </div>
    </Overlay>
  );
}
