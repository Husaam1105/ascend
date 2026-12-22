import { curriculum } from '../../src/data/curriculum';
import { bucketHours, dailyHours, projectProgress, reviewTotal, satSummary, sumSeconds, taskProgress } from '../../src/lib/analytics';
import { activeWeek, weekEnd, weekStart } from '../../src/lib/calendar';
import { addDays, diffDays, isValidDate, localDate, nextMonday, weekday } from '../../src/lib/dates';
import { flagRevision, reviewRevision } from '../../src/lib/revision';
import { applyCatchUp, applyPlan, buildPlan, capacityOn, planForWeek, previewCatchUp, removeShift, topoSort } from '../../src/lib/schedule';
import { finishTimer, nextBreak, pauseTimer, reconcileTimer, remaining, resumeTimer, startTimer } from '../../src/lib/timer';
import { todayPlan } from '../../src/lib/today';
import { DEFAULT_RUBRIC } from '../../src/store/defaults';
import { rubricSchema, satMockSchema } from '../../src/store/schema';
import { selectWeeks } from '../../src/store/selectors';
import type { AppState, Session } from '../../src/types/domain';
import { exam, START, state } from '../fixtures';

const meta = { id: 'shift-1', now: '2026-12-20T10:00:00.000Z' };

describe('dates', () => {
  it('handles months, leap years and daylight saving changes', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(diffDays('2027-03-27', '2027-03-29')).toBe(2);
    expect(diffDays('2027-10-30', '2027-11-01')).toBe(2);
  });
  it('rejects impossible dates', () => { expect(isValidDate('2027-02-30')).toBe(false); expect(isValidDate('2027-2-3')).toBe(false); expect(isValidDate('2027-02-03')).toBe(true); });
  it('uses the local day, not the UTC day', () => { expect(localDate(new Date(2026, 11, 21, 0, 5))).toBe('2026-12-21'); expect(localDate(new Date(2026, 11, 21, 23, 55))).toBe('2026-12-21'); });
  it('finds the next Monday', () => { expect(nextMonday('2026-12-18')).toBe(START); expect(nextMonday(START)).toBe(START); expect(weekday(START)).toBe(1); });
});

describe('progress', () => {
  it('counts only completed required tasks', () => {
    const w = selectWeeks(state({ progress: { 'w01-setup': { status: 'completed' }, 'w01-variables': { status: 'skipped' }, 'w01-conversion': { status: 'deferred' }, 'w01-extra': { status: 'completed' } } }))[0];
    expect(taskProgress(w.tasks)).toMatchObject({ done: 1, total: 6, optionalDone: 1, optionalTotal: 1 });
  });
  it('handles empty lists', () => { expect(taskProgress([]).ratio).toBe(0); expect(projectProgress({ milestones: [] } as never).ratio).toBe(0); });
});

describe('calendar', () => {
  it('finds the active week and clamps outside the plan', () => {
    const s = state();
    expect(activeWeek(s, '2026-12-18')).toBe(1); expect(activeWeek(s, '2026-12-27')).toBe(1); expect(activeWeek(s, '2026-12-28')).toBe(2); expect(activeWeek(s, '2029-01-01')).toBe(52);
    expect(weekStart(s, 45)).toBe('2027-10-25');
  });
  it('lets the week before a shift absorb the break', () => {
    const s = state({ shifts: [{ id: 'a', fromWeek: 4, days: 7, reason: 'x', createdAt: meta.now }] });
    expect(weekStart(s, 3)).toBe('2027-01-04'); expect(weekEnd(s, 3)).toBe('2027-01-17'); expect(weekStart(s, 4)).toBe('2027-01-18');
  });
});

describe('planning', () => {
  it('reserves SAT time and respects study days and exams', () => {
    const s = state({ exams: [exam({ mode: 'reduced', reducedMinutes: 30 })] });
    expect(capacityOn(s, START)).toBe(90); expect(capacityOn(s, '2026-12-27')).toBe(0); expect(capacityOn(s, '2027-01-07')).toBe(30);
  });
  it('places week 1 in order without exceeding a day by more than the grace period', () => {
    const s = state(), weeks = selectWeeks(s), plan = planForWeek(s, weeks, 1, '2026-12-18');
    expect(plan.overflow).toEqual([]); expect(plan.placements).toHaveLength(6);
    plan.days.forEach((d) => expect(d.used).toBeLessThanOrEqual(d.capacity + 10));
    expect(plan.days.reduce((n, d) => n + d.used, 0)).toBe(420);
    const at = new Map(plan.placements.map((p) => [p.taskId, p]));
    weeks[0].tasks.filter((t) => !t.optional).forEach((t) => t.prerequisiteIds.forEach((p) => expect(at.get(t.id)!.start >= at.get(p)!.end).toBe(true)));
    expect(plan.optional.map((t) => t.id)).toEqual(['w01-extra']);
  });
  it('can plan every default week inside its seven days', () => {
    const s = state(), weeks = selectWeeks(s);
    const over = weeks.filter((w) => planForWeek(s, weeks, w.number, '2026-12-18').overflow.length).map((w) => w.number);
    expect(over).toEqual([]);
  });
  it('keeps manual dates and reports what does not fit', () => {
    const s = state({ progress: { 'w01-marks': { status: 'not-started', scheduledDate: '2026-12-26', manualSchedule: true } } }, { dailyMinutes: 60 });
    const plan = planForWeek(s, selectWeeks(s), 1, START), next = applyPlan(s, plan);
    expect(next.progress['w01-marks'].scheduledDate).toBe('2026-12-26');
    expect(plan.overflow.length).toBeGreaterThan(0);
    plan.overflow.forEach((o) => expect(next.progress[o.taskId]?.scheduledDate).toBeUndefined());
  });
  it('does not schedule anything when there is no capacity', () => {
    const s = state({ exams: [exam({ start: START, end: '2026-12-27' })] });
    const plan = buildPlan(s, selectWeeks(s).slice(0, 1), START, '2026-12-27');
    expect(plan.placements).toEqual([]); expect(plan.overflow).toHaveLength(6);
  });
  it('sorts prerequisites first', () => expect(topoSort([{ id: 'b', prerequisiteIds: ['a'] }, { id: 'a', prerequisiteIds: [] }]).map((t) => t.id)).toEqual(['a', 'b']));
  it('suggests work when the week has no dates and carries unfinished work over', () => {
    const s = state();
    const a = todayPlan(s, selectWeeks(s), START);
    expect(a.suggested).toBe(true); expect(a.next?.id).toBe('w01-setup');
    const late = state({ progress: { 'w01-setup': { status: 'not-started', scheduledDate: START } } });
    expect(todayPlan(late, selectWeeks(late), '2026-12-23').open.map((t) => t.id)).toEqual(['w01-setup']);
  });
});

describe('exam catch-up', () => {
  const planned = () => { const s = state(); return applyPlan(applyPlan(s, planForWeek(s, selectWeeks(s), 3, '2026-12-18')), planForWeek(s, selectWeeks(s), 4, '2026-12-18')); };
  const today = '2026-12-20';
  it('previews without changing anything', () => { const s = planned(), copy = structuredClone(s); previewCatchUp(s, selectWeeks(s), exam(), 'extend', today); expect(s).toEqual(copy); });
  it('extends later weeks but keeps completed, manual, due and external dates', () => {
    const base = planned();
    const s: AppState = { ...base, deadlines: [{ id: 'sat', name: 'SAT', date: '2027-03-13', kind: 'sat' }], progress: { ...base.progress, 'w04-dicts': { ...base.progress['w04-dicts'], status: 'completed', completedAt: meta.now }, 'w04-nested': { status: 'not-started', scheduledDate: '2027-01-15', manualSchedule: true, dueDate: '2027-01-16' } } };
    const impact = previewCatchUp(s, selectWeeks(s), exam(), 'extend', today);
    expect(impact.shift).toMatchObject({ fromWeek: 4, days: 7 });
    expect(diffDays(impact.oldEnd, impact.newEnd)).toBe(7);
    const next = applyCatchUp(s, selectWeeks(s), exam(), impact, meta);
    expect(next.progress['w04-dicts']).toEqual(s.progress['w04-dicts']);
    expect(next.progress['w04-nested']).toEqual(s.progress['w04-nested']);
    expect(next.progress['w04-expense'].scheduledDate).toBe(addDays(s.progress['w04-expense'].scheduledDate!, 7));
    expect(next.deadlines).toEqual(s.deadlines); expect(next.settings.startDate).toBe(START);
  });
  it('moves unfinished tasks in the interrupted week off the paused days', () => {
    const s = planned(), next = applyCatchUp(s, selectWeeks(s), exam(), previewCatchUp(s, selectWeeks(s), exam(), 'extend', today), meta);
    const dates = selectWeeks(next)[2].tasks.flatMap((t) => (t.progress.scheduledDate ? [t.progress.scheduledDate] : []));
    expect(dates.length).toBe(6);
    expect(dates.filter((d) => d >= '2027-01-06' && d <= '2027-01-12')).toEqual([]);
  });
  it('can remove the shift again', () => {
    const s = planned(), next = applyCatchUp(s, selectWeeks(s), exam(), previewCatchUp(s, selectWeeks(s), exam(), 'extend', today), meta);
    const back = removeShift(next, selectWeeks(next), 'shift-1');
    expect(back.shifts).toEqual([]); expect(back.progress['w04-dicts']).toEqual(s.progress['w04-dicts']);
  });
  it('redistributes within capacity, defers optional work, or keeps dates', () => {
    const s = planned(), w = selectWeeks(s);
    const r = previewCatchUp(s, w, exam(), 'redistribute', today);
    r.plan!.days.forEach((d) => expect(d.used).toBeLessThanOrEqual(d.capacity === 0 ? 0 : d.capacity + 10));
    const ex1 = exam({ start: START, end: '2026-12-26' });
    expect(previewCatchUp(s, w, ex1, 'defer', today).deferIds).toEqual(['w01-extra']);
    const kept = applyCatchUp(s, w, exam(), previewCatchUp(s, w, exam(), 'keep', today), meta);
    expect(kept.progress).toEqual(s.progress); expect(kept.exams).toHaveLength(1);
  });
  it('warns when an extension passes an application deadline', () => {
    const s = state({ deadlines: [{ id: 'd', name: 'Early', date: '2027-11-01', kind: 'application' }] });
    expect(previewCatchUp(s, selectWeeks(s), exam({ end: '2027-01-30' }), 'extend', today).warnings[0]).toContain('Early');
    expect(previewCatchUp(s, selectWeeks(s), exam(), 'extend', today).warnings).toEqual([]);
  });
});

describe('timer', () => {
  const t0 = Date.parse('2026-12-21T10:00:00Z'), min = 60000;
  const on = () => startTimer(state(), { type: 'focus', track: 'technical', taskId: 'w01-setup' }, 's1', t0);
  it('derives time from timestamps', () => { expect(remaining(on().timer!, t0 + 10 * min)).toBe(900); expect(remaining(on().timer!, t0 + 99 * min)).toBe(0); });
  it('excludes pauses', () => {
    let s = pauseTimer(on(), t0 + 5 * min);
    expect(remaining(s.timer!, t0 + 60 * min)).toBe(1200);
    s = finishTimer(resumeTimer(s, t0 + 60 * min), t0 + 70 * min);
    expect(s.sessions[0]).toMatchObject({ id: 's1', focusedSeconds: 900 });
  });
  it('logs once when several observers complete it, even long after it ended', () => {
    const s = on(), once = reconcileTimer(s, t0 + 500 * min);
    expect(once.sessions[0]).toMatchObject({ focusedSeconds: 1500, end: new Date(t0 + 25 * min).toISOString() });
    expect(reconcileTimer(once, t0 + 501 * min)).toBe(once);
    expect(finishTimer({ ...once, timer: s.timer }, t0 + 502 * min).sessions).toHaveLength(1);
  });
  it('does not log breaks or zero-length sessions', () => {
    expect(finishTimer(startTimer(state(), { type: 'short', track: 'technical' }, 'b', t0), t0 + 5 * min).sessions).toEqual([]);
    expect(finishTimer(on(), t0).sessions).toEqual([]);
  });
  it('survives the clock moving backwards', () => expect(finishTimer(on(), t0 - 60 * min).sessions).toEqual([]));
  it('offers a long break after four full sessions', () => { expect(nextBreak(state({ focusCount: 3 }))).toBe('short'); expect(nextBreak(state({ focusCount: 4 }))).toBe('long'); });
});

describe('revision', () => {
  const item = { sourceType: 'task' as const, sourceId: 'w01-setup', concept: 'Setup', reason: 'a' };
  it('follows 1, 3, 7, 14 and 30 days and shortens after difficulty', () => {
    let r = flagRevision(state(), item, START, 'r1').revisions[0];
    expect(diffDays(START, r.nextDate)).toBe(1);
    const gaps = [3, 7, 14, 30, 30].map(() => { r = reviewRevision(r, 'confident', START); return diffDays(START, r.nextDate); });
    expect(gaps).toEqual([3, 7, 14, 30, 30]);
    r = reviewRevision(r, 'difficult', START); expect(diffDays(START, r.nextDate)).toBe(14);
    r = reviewRevision(r, 'okay', START); expect(diffDays(START, r.nextDate)).toBe(14); expect(r.history).toHaveLength(7);
  });
  it('keeps one active item per source', () => { const s = flagRevision(flagRevision(state(), item, START, 'r1'), { ...item, reason: 'b' }, START, 'r2'); expect(s.revisions).toHaveLength(1); expect(s.revisions[0].reason).toBe('b'); });
});

describe('scores and study time', () => {
  const scores = Object.fromEntries(DEFAULT_RUBRIC.map((r) => [r.id, 8]));
  it('weights reviews and treats missing scores as unreviewed', () => {
    expect(reviewTotal({ rubric: DEFAULT_RUBRIC, scores })).toBe(80);
    expect(reviewTotal({ rubric: DEFAULT_RUBRIC, scores: { ...scores, understanding: 0 } })).toBe(60);
    expect(reviewTotal({ rubric: DEFAULT_RUBRIC, scores: {} })).toBeNull();
  });
  it('requires rubric weights to total 100', () => { expect(rubricSchema.safeParse(DEFAULT_RUBRIC).success).toBe(true); expect(rubricSchema.safeParse(DEFAULT_RUBRIC.slice(1)).success).toBe(false); });
  it('validates SAT sections and summarises mocks', () => {
    const m = { id: 'm', date: START, source: '', math: 700, readingWriting: 650, weaknesses: '', notes: '' };
    expect(satMockSchema.safeParse(m).success).toBe(true);
    [190, 810, 705].forEach((math) => expect(satMockSchema.safeParse({ ...m, math }).success).toBe(false));
    const s = satSummary([{ ...m, id: 'b', date: '2027-02-01', math: 600 }, m])!;
    expect([s.baseline.id, s.latest.id, s.best.id]).toEqual(['m', 'b', 'm']); expect(satSummary([])).toBeNull();
  });
  it('totals real sessions by local day', () => {
    const ses = (id: string, track: Session['track'], h: number): Session => ({ id, start: new Date(2026, 11, 21, 23, 30).toISOString(), end: new Date(2026, 11, 22, 0, 30).toISOString(), focusedSeconds: h * 3600, source: 'manual', track, notes: '' });
    const all = [ses('a', 'technical', 1), ses('b', 'sat', 0.5)];
    expect(sumSeconds(all)).toBe(5400);
    expect(dailyHours(all, START, '2026-12-22')).toEqual([{ date: START, technical: 1, sat: 0.5 }, { date: '2026-12-22', technical: 0, sat: 0 }]);
    expect(bucketHours(dailyHours(all, START, '2027-02-28')).reduce((n, d) => n + d.technical + d.sat, 0)).toBe(1.5);
  });
});
it('keeps the default content untouched when progress is applied', () => { const s = state({ taskOverrides: { 'w01-setup': { title: 'Mine', updatedAt: meta.now } } }); expect(selectWeeks(s)[0].tasks[0].title).toBe('Mine'); expect(curriculum[0].tasks[0].title).not.toBe('Mine'); });
