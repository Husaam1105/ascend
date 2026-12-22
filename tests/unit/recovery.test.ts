import links from '../../src/data/milestoneLinks';
import { curriculum } from '../../src/data/curriculum';
import { projects } from '../../src/data/projects';
import { weekEnd } from '../../src/lib/calendar';
import { applyLate, lateTasks, previewLate } from '../../src/lib/catchup';
import { applyPlan, capacityOn, dayShares, GRACE, leftMinutes, planForWeek } from '../../src/lib/schedule';
import { todayPlan } from '../../src/lib/today';
import { selectWeeks } from '../../src/store/selectors';
import type { AppState, Session } from '../../src/types/domain';
import { exam, state } from '../fixtures';

const plan = (s: AppState, week: number, today: string) => applyPlan(s, planForWeek(s, selectWeeks(s), week, today));
const finish = (s: AppState, week: number): AppState => ({ ...s, progress: { ...s.progress, ...Object.fromEntries(curriculum[week - 1].tasks.map((t) => [t.id, { ...s.progress[t.id], status: 'completed' as const }])) } });
const session = (taskId: string, start: string, minutes: number): Session => ({ id: `s-${start}`, start: new Date(`${start}T10:00`).toISOString(), end: new Date(`${start}T11:00`).toISOString(), focusedSeconds: minutes * 60, source: 'manual', track: 'technical', taskId, notes: '' });
/** Minutes booked on each day by every dated task. */
const load = (s: AppState, from: string) => [...dayShares(s, selectWeeks(s).flatMap((w) => w.tasks), from)].map(([d, xs]) => ({ d, n: xs.reduce((a, x) => a + x.minutes, 0) }));
const meta = { id: 'shift-1', now: '2027-01-04T08:00:00Z' };
// Week 1 was planned and never started. It is now Monday of week 3.
const behind = () => plan(plan(state(), 1, '2026-12-21'), 3, '2027-01-04');
const MONDAY = '2027-01-04';

describe('planning around other weeks', () => {
  it('does not offer time that another week already uses', () => {
    let s = plan(state(), 2, '2026-12-28');
    // Week 1 is planned again late, inside week 2.
    s = plan(s, 1, '2026-12-29');
    for (const { d, n } of load(s, '2026-12-28')) expect(n, d).toBeLessThanOrEqual(capacityOn(s, d) + GRACE);
  });
  it('shows the other work in the preview without moving it', () => {
    const s = plan(state(), 2, '2026-12-28');
    const p = planForWeek(s, selectWeeks(s), 1, '2026-12-29');
    expect(p.days.some((d) => d.items.some((i) => i.booked && i.taskId.startsWith('w02')))).toBe(true);
    expect(p.placements.every((x) => x.taskId.startsWith('w01'))).toBe(true);
  });
  it('plans only the time a task still needs', () => {
    const t = curriculum[0].tasks.find((x) => x.estimatedMinutes >= 60)!;
    const s = state({ sessions: [session(t.id, '2026-12-21', 25)] });
    expect(leftMinutes(s, t)).toBe(t.estimatedMinutes - 25);
    expect(leftMinutes(state({ sessions: [session(t.id, '2026-12-21', 600)] }), t)).toBe(15);
  });
});

describe('today', () => {
  it('keeps late work apart so the day stays within its time', () => {
    const s = behind(), p = todayPlan(s, selectWeeks(s), MONDAY);
    expect(p.late.map((t) => t.weekId)).toContain('week-01');
    expect(p.open.every((t) => t.weekId === 'week-03')).toBe(true);
    expect([...p.minutes].filter(([id]) => p.open.some((t) => t.id === id)).reduce((n, [, m]) => n + m, 0)).toBeLessThanOrEqual(capacityOn(s, MONDAY) + GRACE);
    expect(p.next!.weekId).toBe('week-03');
  });
  it('counts undated work from a week that has ended as late', () => {
    const late = lateTasks(state(), selectWeeks(state()), MONDAY);
    expect(new Set(late.map((t) => t.weekId))).toEqual(new Set(['week-01', 'week-02']));
  });
  it('shows only today’s share of a split task', () => {
    const s = plan(state(), 1, '2026-12-21'), w = selectWeeks(s);
    const split = w[0].tasks.find((t) => t.progress.scheduledEnd && t.progress.scheduledEnd > t.progress.scheduledDate!)!;
    const p = todayPlan(s, w, split.progress.scheduledDate!);
    expect(p.minutes.get(split.id)).toBeLessThan(split.estimatedMinutes);
  });
  it('lists tasks without a day even when others in the week have one', () => {
    const s = state({ progress: { 'w01-setup': { status: 'not-started', scheduledDate: '2026-12-21', scheduledEnd: '2026-12-21', manualSchedule: true } } });
    const p = todayPlan(s, selectWeeks(s), '2026-12-21');
    expect(p.suggested).toBe(false); expect(p.undated.length).toBeGreaterThan(0);
  });
});

describe('catching up', () => {
  it('fits late work into free time without overloading a day or moving anything else', () => {
    const s = behind(), w = selectWeeks(s), p = previewLate(s, w, 'fit', MONDAY);
    expect(p.plan!.placements.length).toBeGreaterThan(0);
    const next = applyLate(s, w, p, meta);
    for (const t of w[2].tasks) expect(next.progress[t.id]).toEqual(s.progress[t.id]);
    for (const { d, n } of load(next, MONDAY)) expect(n, d).toBeLessThanOrEqual(capacityOn(next, d) + GRACE);
    expect(next.shifts).toEqual([]);
  });
  it('says what does not fit and leaves it listed as late', () => {
    const s = behind(), w = selectWeeks(s), p = previewLate(s, w, 'fit', MONDAY);
    expect(p.plan!.placements.length + p.plan!.overflow.length).toBe(p.tasks.length);
    const next = applyLate(s, w, p, meta);
    expect(lateTasks(next, selectWeeks(next), MONDAY).map((t) => t.id).sort()).toEqual(p.plan!.overflow.map((o) => o.taskId).sort());
  });
  it('holds back time for weeks that are not planned yet', () => {
    const s = behind(), p = previewLate(s, selectWeeks(s), 'fit', MONDAY);
    const weekFour = p.plan!.days.filter((d) => d.date > weekEnd(s, 3) && d.date <= weekEnd(s, 4));
    expect(weekFour.some((d) => d.items.some((i) => i.booked && i.taskId.startsWith('w04')))).toBe(true);
  });
  it.each([[[] as AppState['exams']], [[exam({ start: '2027-01-06', end: '2027-01-12' })]]])('moves the year back far enough for everything to fit', (exams) => {
    const s = { ...behind(), exams }, w = selectWeeks(s), p = previewLate(s, w, 'shift', MONDAY);
    expect(p.plan!.overflow).toEqual([]);
    const next = applyLate(s, w, p, meta), after = selectWeeks(next);
    expect(next.shifts).toMatchObject([{ fromWeek: 4, days: p.shift!.days }]);
    expect(weekEnd(next, 52)).toBe(p.newEnd); expect(lateTasks(next, after, MONDAY)).toEqual([]);
  });
  it('keeps completed work and can set late work aside', () => {
    const s = finish(behind(), 1), w = selectWeeks(s), p = previewLate(s, w, 'defer', MONDAY);
    expect(p.tasks.every((t) => t.weekId === 'week-02')).toBe(true);
    const next = applyLate(s, w, p, meta);
    expect(p.tasks.every((t) => next.progress[t.id].status === 'deferred')).toBe(true); expect(next.progress['w01-setup'].status).toBe('completed');
  });
});

it('links tasks to milestones that exist, each once', () => {
  const tasks = new Set(curriculum.flatMap((w) => w.tasks.map((t) => t.id))), all = projects.flatMap((p) => p.milestones.map((m) => m.id));
  expect(Object.keys(links).filter((id) => !tasks.has(id))).toEqual([]);
  expect(Object.values(links).flat().sort()).toEqual([...all].sort());
});
