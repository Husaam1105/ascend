import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AreaField, Badge, Button, buttonClass, Card, Checkbox, Chips, EmptyState, Field, IconButton, Input, Overlay, PageHeader, Progress, Section, SelectField, TextField } from '../components/ui';
import { projectProgress } from '../lib/analytics';
import { fmtShort } from '../lib/dates';
import { useData, useDraft, useFieldErrors } from '../lib/hooks';
import { addProject, saveProject, toggleMilestone } from '../store/actions';
import { selectProjects } from '../store/selectors';
import { newId } from '../store/store';
import { PROJECT_STATUSES, type Milestone, type Project } from '../types/domain';
import { AutoSaveText } from './shared';

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const tone = (st: Project['status']) => (st === 'Completed' ? 'success' : st === 'Planned' || st === 'Archived' ? 'neutral' : 'accent');
const blank = (id: string): Project => ({ id, title: '', problem: '', motivation: '', difficulty: 'Beginner', stack: [], status: 'Planned', weekNumbers: [], requirements: [], milestones: [], repoUrl: '', demoUrl: '', testingNotes: '', reflection: '', notes: '' });

export function Projects() {
  const all = selectProjects(useData());
  const [show, setShow] = useState<'active' | 'archived'>('active');
  const [adding, setAdding] = useState<Project | null>(null);
  const nav = useNavigate();
  const list = all.filter((p) => (p.status === 'Archived') === (show === 'archived'));
  return (
    <>
      <PageHeader title="Projects" action={<Button onClick={() => setAdding(blank(newId('project')))}><Plus aria-hidden className="size-4" />Add project</Button>}>Progress counts finished milestones and nothing else.</PageHeader>
      <div className="mb-5"><Chips label="Show projects" value={show} onChange={setShow} items={[{ id: 'active', label: 'Active' }, { id: 'archived', label: 'Archived' }]} /></div>
      {list.length === 0 ? <EmptyState title="No archived projects">Set a project’s status to Archived and it moves here.</EmptyState> : (
        <Card><ul className="divide-y divide-line">{list.map((p) => {
          const pr = projectProgress(p), next = p.milestones.find((m) => !m.completedAt);
          return <li key={p.id}><Link to={`/progress/projects/${p.id}`} className="grid gap-x-6 gap-y-3 px-4 py-4 hover:bg-raised sm:grid-cols-[minmax(0,1fr)_11rem] sm:px-5">
            <span className="min-w-0"><span className="flex flex-wrap items-center gap-2"><span className="font-semibold">{p.title}</span><Badge tone={tone(p.status)}>{p.status}</Badge></span><span className="mt-0.5 block text-sm text-muted">{p.problem}</span>{next && <span className="mt-1.5 block text-sm">Next: {next.title}</span>}</span>
            <span className="self-center"><span className="mb-1.5 flex justify-between text-xs tabular-nums text-muted"><span>{p.difficulty}</span><span>{pr.done} of {pr.total}</span></span><Progress label={`${p.title} milestones`} value={pr.ratio} /></span>
          </Link></li>;
        })}</ul></Card>
      )}
      {adding && <ProjectEditor project={adding} draftKey="new-project" title="Add a project" onClose={() => setAdding(null)} onSave={(p) => { addProject(p); nav(`/progress/projects/${p.id}`); }} />}
    </>
  );
}

function ProjectEditor({ project, draftKey, title, onSave, onClose }: { project: Project; draftKey: string; title: string; onSave: (p: Project) => void; onClose: () => void }) {
  const form = (p: Project) => ({ title: p.title, problem: p.problem, motivation: p.motivation, difficulty: p.difficulty, stack: p.stack.join(', '), weeks: p.weekNumbers.join(', '), requirements: p.requirements.join('\n'), startDate: p.startDate ?? '', targetDate: p.targetDate ?? '', repoUrl: p.repoUrl, demoUrl: p.demoUrl, milestones: p.milestones });
  const d = useDraft(draftKey, form(project));
  const v = d.value;
  const { errors, check } = useFieldErrors();
  const setM = (id: string, patch: Partial<Milestone>) => d.set({ milestones: v.milestones.map((m) => (m.id === id ? { ...m, ...patch } : m)) });
  const save = () => {
    const weekNumbers = v.weeks.split(',').map((x) => x.trim()).filter(Boolean).map(Number);
    const badLink = (u: string) => !!u.trim() && !/^https?:\/\/\S+$/i.test(u.trim()) && 'Start the link with http:// or https://';
    if (!check({
      title: !v.title.trim() && 'Enter a title.', weeks: weekNumbers.some((n) => !Number.isInteger(n) || n < 1 || n > 52) && 'Use numbers from 1 to 52, separated by commas.',
      repo: badLink(v.repoUrl), demo: badLink(v.demoUrl), target: !!v.startDate && !!v.targetDate && v.targetDate < v.startDate && 'Choose a date after the start date.',
      milestones: v.milestones.some((m) => !m.title.trim()) && 'Give every milestone a title, or remove it.',
    })) return;
    onSave({ ...project, title: v.title.trim(), problem: v.problem, motivation: v.motivation, difficulty: v.difficulty, stack: v.stack.split(',').map((x) => x.trim()).filter(Boolean), weekNumbers, requirements: lines(v.requirements), startDate: v.startDate || undefined, targetDate: v.targetDate || undefined, repoUrl: v.repoUrl.trim(), demoUrl: v.demoUrl.trim(), milestones: v.milestones.map((m) => ({ ...m, title: m.title.trim(), dueDate: m.dueDate || undefined })) });
    d.reset(v); onClose();
  };
  return (
    <Overlay open side onClose={onClose} title={title} description={d.dirty ? 'Unsaved changes are kept if you close this.' : undefined} footer={<>{d.dirty && <Button variant="ghost" onClick={() => { d.reset(form(project)); onClose(); }}>Discard changes</Button>}<Button variant="primary" onClick={save}>Save project</Button></>}>
      <div className="space-y-5">
        <TextField label="Title" maxLength={120} error={errors.title} value={v.title} onChange={(e) => d.set({ title: e.target.value })} />
        <AreaField label="Problem" value={v.problem} onChange={(e) => d.set({ problem: e.target.value })} />
        <AreaField label="Why it matters to you" value={v.motivation} onChange={(e) => d.set({ motivation: e.target.value })} />
        <div className="grid gap-4 sm:grid-cols-2"><TextField label="Difficulty" value={v.difficulty} onChange={(e) => d.set({ difficulty: e.target.value })} /><TextField label="Tools" hint="Separate with commas" value={v.stack} onChange={(e) => d.set({ stack: e.target.value })} />
          <TextField label="Start date" type="date" value={v.startDate} onChange={(e) => d.set({ startDate: e.target.value })} /><TextField label="Target date" error={errors.target} type="date" value={v.targetDate} onChange={(e) => d.set({ targetDate: e.target.value })} /></div>
        <TextField label="Related weeks" error={errors.weeks} hint="For example, 4, 5, 8" value={v.weeks} onChange={(e) => d.set({ weeks: e.target.value })} />
        <AreaField label="Requirements" hint="One per line" rows={4} value={v.requirements} onChange={(e) => d.set({ requirements: e.target.value })} />
        <TextField label="Repository link" error={errors.repo} type="url" value={v.repoUrl} onChange={(e) => d.set({ repoUrl: e.target.value })} /><TextField label="Demo link" error={errors.demo} type="url" value={v.demoUrl} onChange={(e) => d.set({ demoUrl: e.target.value })} />
        <fieldset><legend className="mb-2 font-semibold">Milestones</legend>{errors.milestones && <p role="alert" className="mb-2 text-sm text-danger">{errors.milestones}</p>}<ul className="space-y-3">{v.milestones.map((m, i) => <li key={m.id} className="rounded-md border border-line p-3"><div className="flex gap-2"><Input maxLength={120} aria-invalid={errors.milestones && !m.title.trim() ? true : undefined} aria-label={`Milestone ${i + 1} title`} value={m.title} onChange={(e) => setM(m.id, { title: e.target.value })} /><IconButton label={`Remove milestone ${i + 1}`} onClick={() => d.set({ milestones: v.milestones.filter((x) => x.id !== m.id) })}><Trash2 className="size-4" /></IconButton></div><div className="mt-2 grid gap-2 sm:grid-cols-[1fr_10rem]"><Input aria-label={`Milestone ${i + 1} check`} placeholder="Done when…" value={m.criteria} onChange={(e) => setM(m.id, { criteria: e.target.value })} /><Input aria-label={`Milestone ${i + 1} due date`} type="date" value={m.dueDate ?? ''} onChange={(e) => setM(m.id, { dueDate: e.target.value })} /></div></li>)}</ul><Button className="mt-3" size="sm" onClick={() => d.set({ milestones: [...v.milestones, { id: newId('milestone'), title: '', criteria: '' }] })}><Plus aria-hidden className="size-4" />Add milestone</Button></fieldset>
      </div>
    </Overlay>
  );
}

export function ProjectDetail() {
  const { id } = useParams();
  const p = selectProjects(useData()).find((x) => x.id === id);
  const [editing, setEditing] = useState(false);
  if (!p) return <EmptyState title="There is no such project" action={<Link className={buttonClass('primary')} to="/progress/projects">Open projects</Link>} />;
  const pr = projectProgress(p);
  const link = (url: string, text: string) => url && <a className={buttonClass()} href={url} target="_blank" rel="noreferrer"><ExternalLink aria-hidden className="size-4" />{text}<span className="sr-only"> (opens in a new tab)</span></a>;
  return (
    <>
      <p className="mb-2 text-sm text-muted"><Link className="underline-offset-4 hover:underline" to="/progress/projects">Projects</Link></p>
      <PageHeader title={p.title} action={<>{link(p.repoUrl, 'Repository')}{link(p.demoUrl, 'Demo')}<Button onClick={() => setEditing(true)}>Edit project</Button></>}>{p.problem}</PageHeader>
      <div className="grid gap-9 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-9">
          <Section title="Milestones" action={<span className="text-sm tabular-nums text-muted">{pr.done} of {pr.total} done</span>}>
            {p.milestones.length ? <><Progress className="mb-4" label="Milestones" value={pr.ratio} /><Card><ul className="divide-y divide-line">{p.milestones.map((m) => <li key={m.id} className="flex items-start gap-1 px-2 py-1.5 sm:px-3"><Checkbox hideLabel checked={!!m.completedAt} onChange={() => toggleMilestone(p.id, m)} label={`Mark “${m.title}” ${m.completedAt ? 'not done' : 'done'}`} /><div className="min-w-0 py-2"><p className={m.completedAt ? 'font-medium text-muted line-through' : 'font-medium'}>{m.title}</p><p className="text-sm text-muted">{m.criteria}{m.dueDate && `${m.criteria ? ' ' : ''}Due ${fmtShort(m.dueDate)}.`}</p></div></li>)}</ul></Card></> : <EmptyState title="No milestones yet" action={<Button onClick={() => setEditing(true)}>Add milestones</Button>}>Split the project into checks you can finish.</EmptyState>}
          </Section>
          <Section title="Your records"><div className="space-y-5">
            {([['testingNotes', 'Testing notes', 'What did you test, and what failed?'], ['reflection', 'Reflection', 'What would you do differently?'], ['notes', 'Notes', undefined]] as const).map(([k, label, hint]) => <Field key={k} label={label} hint={hint}>{(a) => <AutoSaveText {...a} rows={4} value={p[k]} onSave={(x) => saveProject({ ...p, [k]: x })} />}</Field>)}
          </div></Section>
        </div>
        <aside className="min-w-0 space-y-8" aria-label="Project facts">
          <SelectField label="Status" value={p.status} onChange={(e) => saveProject({ ...p, status: e.target.value as Project['status'] }, 'Status updated')}>{PROJECT_STATUSES.map((x) => <option key={x}>{x}</option>)}</SelectField>
          {p.requirements.length > 0 && <Section title="Requirements"><ul className="list-disc space-y-1 pl-5 marker:text-muted">{p.requirements.map((r) => <li key={r}>{r}</li>)}</ul></Section>}
          {p.motivation && <Section title="Why it matters"><p>{p.motivation}</p></Section>}
          <Section title="Details"><dl className="space-y-2 text-sm"><div className="flex justify-between gap-4"><dt className="text-muted">Difficulty</dt><dd>{p.difficulty}</dd></div>{p.stack.length > 0 && <div className="flex justify-between gap-4"><dt className="text-muted">Tools</dt><dd className="text-right">{p.stack.join(', ')}</dd></div>}{p.startDate && <div className="flex justify-between gap-4"><dt className="text-muted">Started</dt><dd>{fmtShort(p.startDate)}</dd></div>}{p.targetDate && <div className="flex justify-between gap-4"><dt className="text-muted">Target</dt><dd>{fmtShort(p.targetDate)}</dd></div>}</dl>
            {p.weekNumbers.length > 0 && <p className="mt-3 flex flex-wrap items-center gap-x-1 text-sm"><span className="mr-1 text-muted">Weeks</span>{p.weekNumbers.map((n) => <Link key={n} aria-label={`Week ${n}`} className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md font-medium text-accent hover:bg-raised" to={`/plan/week/${n}`}>{n}</Link>)}</p>}
          </Section>
        </aside>
      </div>
      {editing && <ProjectEditor project={p} draftKey={`project-${p.id}`} title="Edit project" onClose={() => setEditing(false)} onSave={(x) => saveProject(x, 'Project saved')} />}
    </>
  );
}
