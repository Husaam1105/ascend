import { curriculum } from '../../src/data/curriculum';
import { phases } from '../../src/data/phases';
import { projects } from '../../src/data/projects';
import { resources } from '../../src/data/resources';
import { skills } from '../../src/data/skills';
import { findCycle } from '../../src/lib/schedule';
import { projectSchema, taskSchema } from '../../src/store/schema';

const tasks = curriculum.flatMap((w) => w.tasks);
const has = (xs: { id: string }[]) => { const ids = new Set(xs.map((x) => x.id)); return (id: string) => ids.has(id); };

describe('curriculum', () => {
  it('has exactly 52 weeks in six contiguous phases', () => {
    expect(curriculum.map((w) => w.number)).toEqual(Array.from({ length: 52 }, (_, i) => i + 1));
    expect(phases).toHaveLength(6);
    expect(phases.flatMap((p) => Array.from({ length: p.to - p.from + 1 }, (_, i) => p.from + i))).toHaveLength(52);
    curriculum.forEach((w) => { const p = phases.find((x) => x.id === w.phaseId)!; expect(w.number).toBeGreaterThanOrEqual(p.from); expect(w.number).toBeLessThanOrEqual(p.to); });
  });
  it('uses unique IDs everywhere', () => {
    for (const list of [curriculum, tasks, resources, skills, projects, projects.flatMap((p) => p.milestones)]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
  });
  it('only references skills, resources and tasks that exist', () => {
    const skill = has(skills), res = has(resources), task = has(tasks);
    const bad = [...curriculum.flatMap((w) => [...w.skillIds.filter((x) => !skill(x)), ...w.resourceIds.filter((x) => !res(x))]), ...tasks.flatMap((t) => [...t.skillIds.filter((x) => !skill(x)), ...t.resourceIds.filter((x) => !res(x)), ...t.prerequisiteIds.filter((x) => !task(x))])];
    expect(bad).toEqual([]);
  });
  it('has no circular prerequisites', () => expect(findCycle(tasks)).toBeNull());
  it('links every skill to at least one task', () => expect(skills.filter((s) => !tasks.some((t) => t.skillIds.includes(s.id))).map((s) => s.id)).toEqual([]));
  it.each(curriculum.map((w) => [w.number, w] as const))('week %i is complete and realistic', (_n, w) => {
    expect(w.objectives.length).toBeGreaterThanOrEqual(3); expect(w.objectives.length).toBeLessThanOrEqual(5);
    const req = w.tasks.filter((t) => !t.optional);
    expect(req.length).toBeGreaterThanOrEqual(3); expect(req.length).toBeLessThanOrEqual(6);
    [w.overview, w.deliverable, w.challenge, ...w.objectives, ...w.criteria].forEach((x) => expect(x.trim().length).toBeGreaterThan(14));
    expect(w.criteria.length).toBeGreaterThanOrEqual(3);
    expect(w.resourceIds.length).toBeGreaterThan(0);
    expect(w.tasks.some((t) => t.category === 'Assess')).toBe(true);
    const minutes = req.reduce((n, t) => n + t.estimatedMinutes, 0);
    const light = [45, 48].includes(w.number);
    expect(minutes).toBeGreaterThanOrEqual(light ? 300 : 420); expect(minutes).toBeLessThanOrEqual(540);
    w.tasks.forEach((t) => { expect(taskSchema.safeParse(t).success).toBe(true); expect(t.description.length).toBeGreaterThan(30); expect(t.criteria.length).toBeGreaterThan(0); });
    expect(JSON.stringify(w)).not.toMatch(/lorem|todo|tbd|placeholder text|coming soon/i);
  });
  it('has valid seed projects', () => projects.forEach((p) => { expect(projectSchema.safeParse(p).success).toBe(true); expect(p.milestones.length).toBeGreaterThanOrEqual(6); }));
  it('uses https links only', () => resources.forEach((r) => expect(r.url).toMatch(/^https:\/\//)));
});
