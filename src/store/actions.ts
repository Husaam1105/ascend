import type { AppState, Exam, JournalEntry, Milestone, Project, Resource, Review, Revision, SatMock, Session, Settings, SkillRecord, Task, TaskProgress, TaskStatus } from '../types/domain';
import { fmtDow, fmtMinutes, fmtShort, localDate, maxDate } from '../lib/dates';
import { flagRevision, reviewRevision, type Outcome } from '../lib/revision';
import { applyCatchUp, applyPlan, buildPlan, removeShift, type ExamImpact, type Plan } from '../lib/schedule';
import { finishTimer, pauseTimer, remaining, resumeTimer, startTimer, type TimerOptions } from '../lib/timer';
import { selectProjects, selectTaskMap, selectWeeks } from './selectors';
import { applyLate, type LatePreview } from '../lib/catchup';
import { primeSound } from '../lib/alerts';
import { weekEnd, weekStart } from '../lib/calendar';
import { getData, markSeen, newId, toast, update } from './store';

const now = () => new Date().toISOString();
const today = () => localDate();
const upsert = <T extends { id: string }>(list: T[], item: T) => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]);
const drop = <T extends { id: string }>(list: T[], id: string) => list.filter((x) => x.id !== id);

// Settings and onboarding
export const saveSettings = (patch: Partial<Settings>, message?: string) => update((s) => ({ ...s, settings: { ...s.settings, ...patch } }), message);
export const saveProfile = (profile: AppState['profile']) => update((s) => ({ ...s, profile }));

// Tasks
const STATUS_TEXT: Record<TaskStatus, string> = { 'not-started': 'Task reopened', 'in-progress': 'Task started', completed: 'Task completed', deferred: 'Task deferred', skipped: 'Task skipped. It still counts as unfinished' };
export function withStatus(s: AppState, id: string, status: TaskStatus, at: string): AppState {
  const p = s.progress[id] ?? { status: 'not-started' as const };
  return { ...s, progress: { ...s.progress, [id]: { ...p, status, startedAt: status === 'not-started' ? undefined : (p.startedAt ?? (status === 'in-progress' || status === 'completed' ? at : undefined)), completedAt: status === 'completed' ? at : undefined } } };
}
export function setTaskStatus(id: string, status: TaskStatus) {
  const t = getData().timer;
  if (status === 'completed' && t?.type === 'focus' && t.taskId === id) {
    const spent = t.durationSeconds - remaining(t, Date.now());
    update((s) => withStatus(finishTimer(s, Date.now()), id, status, now()), spent >= 60 ? `Task completed and ${fmtMinutes(Math.floor(spent / 60))} logged` : STATUS_TEXT.completed);
    markSeen(t.id);
    return;
  }
  update((s) => withStatus(s, id, status, now()), STATUS_TEXT[status]);
}
export const patchProgress = (id: string, patch: Partial<TaskProgress>, message?: string) => update((s) => ({ ...s, progress: { ...s.progress, [id]: { ...(s.progress[id] ?? { status: 'not-started' }), ...patch } } }), message);
export const scheduleTask = (id: string, date: string | undefined) => patchProgress(id, { scheduledDate: date, scheduledEnd: date, manualSchedule: !!date }, date ? 'Task scheduled' : 'Date removed');
export function flagTask(id: string, reason: string) {
  update((s) => {
    const t = selectTaskMap(s).get(id);
    if (!t) return s;
    const next = flagRevision(s, { sourceType: 'task', sourceId: id, concept: t.title, reason }, today(), newId('rev'));
    return { ...next, progress: { ...next.progress, [id]: { ...t.progress, difficult: true } } };
  }, 'Added to revision. It will appear tomorrow');
}
export const unflagTask = (id: string) => update((s) => ({
  ...s, progress: { ...s.progress, [id]: { ...(s.progress[id] ?? { status: 'not-started' }), difficult: false } },
  revisions: s.revisions.map((r) => (r.sourceType === 'task' && r.sourceId === id && r.status === 'active' ? { ...r, status: 'resolved' as const } : r)),
}), 'Flag removed');

export function editTask(task: Task, isCustom: boolean) {
  update((s) => {
    if (isCustom) return { ...s, customTasks: upsert(s.customTasks, task) };
    const { id, weekId: _week, ...fields } = task;
    return { ...s, taskOverrides: { ...s.taskOverrides, [id]: { ...s.taskOverrides[id], ...fields, updatedAt: now() } } };
  }, 'Task saved');
}
export const addTasks = (tasks: Task[], message = 'Task added') => update((s) => ({ ...s, customTasks: [...s.customTasks, ...tasks] }), message);
export const hasHistory = (s: AppState, id: string) => {
  const p = s.progress[id];
  return s.sessions.some((x) => x.taskId === id) || (!!p && (p.status !== 'not-started' || !!p.notes || !!p.difficult));
};
/** Default tasks and tasks with history are archived. Untouched custom tasks are deleted. */
export function removeTask(id: string) {
  update((s) => {
    const custom = s.customTasks.some((t) => t.id === id);
    if (!custom || hasHistory(s, id)) return { ...s, taskOverrides: { ...s.taskOverrides, [id]: { ...s.taskOverrides[id], archived: true, updatedAt: now() } } };
    const progress = { ...s.progress }, taskOverrides = { ...s.taskOverrides };
    delete progress[id]; delete taskOverrides[id];
    return { ...s, customTasks: drop(s.customTasks, id), progress, taskOverrides, reviews: s.reviews.map((r) => ({ ...r, assignedTaskIds: r.assignedTaskIds.filter((x) => x !== id) })) };
  }, 'Task removed');
}
export const restoreTask = (id: string) => update((s) => ({ ...s, taskOverrides: { ...s.taskOverrides, [id]: { ...s.taskOverrides[id], archived: false, updatedAt: now() } } }), 'Task restored');
export const editWeek = (weekId: string, patch: Omit<AppState['weekOverrides'][string], 'updatedAt'>, message?: string) => update((s) => ({ ...s, weekOverrides: { ...s.weekOverrides, [weekId]: { ...s.weekOverrides[weekId], ...patch, updatedAt: now() } } }), message);
export function moveTask(weekId: string, id: string, by: -1 | 1) {
  const w = selectWeeks(getData()).find((x) => x.id === weekId);
  if (!w) return;
  const order = w.tasks.filter((t) => !t.archived).map((t) => t.id);
  const i = order.indexOf(id), j = i + by;
  if (i < 0 || j < 0 || j >= order.length) return;
  [order[i], order[j]] = [order[j], order[i]];
  editWeek(weekId, { taskOrder: [...order, ...w.tasks.filter((t) => t.archived).map((t) => t.id)] });
}
/** Removes edits to default content. Progress and tasks you added are kept. */
export const restoreWeek = (weekId: string, taskIds: string[]) => update((s) => {
  const weekOverrides = { ...s.weekOverrides }, taskOverrides = { ...s.taskOverrides };
  delete weekOverrides[weekId];
  taskIds.forEach((id) => delete taskOverrides[id]);
  return { ...s, weekOverrides, taskOverrides };
}, 'Default content restored');

// Schedule
export const catchUp = (p: LatePreview) => update((s) => applyLate(s, selectWeeks(s), p, { id: newId('shift'), now: now() }), p.strategy === 'defer' ? 'Late tasks set aside' : p.strategy === 'shift' ? 'The year has moved back' : 'Late tasks have new dates');
export const savePlan = (plan: Plan) => update((s) => applyPlan(s, plan), 'Schedule applied');
export const saveExam = (exam: Exam, impact: ExamImpact) => update((s) => applyCatchUp(s, selectWeeks(s), exam, impact, { id: newId('shift'), now: now() }), 'Exam period saved');
export const deleteExam = (id: string) => update((s) => {
  const next = s.shifts.filter((x) => x.examId === id).reduce((acc, x) => removeShift(acc, selectWeeks(acc), x.id), s);
  return { ...next, exams: drop(next.exams, id) };
}, 'Exam period and its calendar change removed');
export const undoShift = (id: string) => update((s) => removeShift(s, selectWeeks(s), id), 'Calendar change removed');
export const saveDeadline = (d: AppState['deadlines'][number]) => update((s) => ({ ...s, deadlines: upsert(s.deadlines, d) }), 'Date saved');
export const deleteDeadline = (id: string) => update((s) => ({ ...s, deadlines: drop(s.deadlines, id) }), 'Date removed');

// Projects
export function saveProject(p: Project, message?: string) {
  update((s) => {
    if (s.customProjects.some((x) => x.id === p.id)) return { ...s, customProjects: upsert(s.customProjects, p) };
    const { id, ...rest } = p;
    return { ...s, projectOverrides: { ...s.projectOverrides, [id]: rest } };
  }, message);
}
export const addProject = (p: Project) => update((s) => ({ ...s, customProjects: [...s.customProjects, p] }), 'Project added');
export function toggleMilestone(projectId: string, m: Milestone) {
  const p = selectProjects(getData()).find((x) => x.id === projectId);
  // Finishing something means work has begun.
  const status = p?.status === 'Planned' && !m.completedAt ? 'Building' : p?.status;
  if (p) saveProject({ ...p, status: status!, milestones: p.milestones.map((x) => (x.id === m.id ? { ...x, completedAt: x.completedAt ? undefined : now() } : x)) }, m.completedAt ? 'Milestone reopened' : 'Milestone completed');
}

// Skills and revision
export const EMPTY_SKILL: SkillRecord = { level: 'Not started', mentorVerified: false, evidence: '', notes: '', difficult: false };
export const saveSkill = (id: string, rec: SkillRecord) => update((s) => ({ ...s, skills: { ...s.skills, [id]: rec } }), 'Skill saved');
export const addRevision = (item: Pick<Revision, 'sourceType' | 'sourceId' | 'concept' | 'reason'>) => update((s) => flagRevision(s, item, today(), newId('rev')), 'Added to revision. It will appear tomorrow');
export const recordRevision = (id: string, outcome: Outcome) => update((s) => ({ ...s, revisions: s.revisions.map((r) => (r.id === id ? reviewRevision(r, outcome, today()) : r)) }), 'Review recorded');
export const patchRevision = (id: string, patch: Partial<Revision>, message: string) => update((s) => ({ ...s, revisions: s.revisions.map((r) => (r.id === id ? { ...r, ...patch } : r)) }), message);

// Resources
export const toggleBookmark = (id: string) => update((s) => ({ ...s, bookmarks: s.bookmarks.includes(id) ? s.bookmarks.filter((x) => x !== id) : [...s.bookmarks, id] }));
export const saveResource = (r: Resource) => update((s) => ({ ...s, customResources: upsert(s.customResources, r) }), 'Resource saved');
export const deleteResource = (id: string) => update((s) => ({ ...s, customResources: drop(s.customResources, id), bookmarks: s.bookmarks.filter((x) => x !== id) }), 'Resource removed');

// Focus
export function beginTimer(o: TimerOptions) {
  if (getData().timer) { toast('A timer is already running. Finish or discard it first.', undefined, 'error'); return; }
  primeSound();
  // Starting something new answers the question left by the last session.
  const last = getData().sessions.filter((x) => x.source === 'timer').sort((a, b) => b.end.localeCompare(a.end))[0];
  if (last) markSeen(last.id);
  update((s) => {
    const next = startTimer(s, o, newId('session'), Date.now());
    return o.taskId && (s.progress[o.taskId]?.status ?? 'not-started') === 'not-started' ? withStatus(next, o.taskId, 'in-progress', now()) : next;
  });
}
export const pause = () => update((s) => pauseTimer(s, Date.now()));
export const resume = () => update((s) => resumeTimer(s, Date.now()));
export const finishEarly = () => { const t = getData().timer; update((s) => finishTimer(s, Date.now())); if (t?.type !== 'focus') toast('Break ended'); };
export const discardTimer = (spent: number) => update((s) => ({ ...s, timer: null }), spent < 60 ? 'Session discarded' : `${fmtMinutes(Math.floor(spent / 60))} discarded, not logged`);
/** Logs the running session where it belongs, then starts one for another task. */
export function switchTimer(task: Pick<Task, 'id' | 'category'>) {
  const old = getData().timer;
  update((s) => finishTimer(s, Date.now()));
  if (old) markSeen(old.id);
  beginTimer({ type: 'focus', track: 'technical', taskId: task.id, category: task.category });
}
export const saveSession = (x: Session) => update((s) => ({ ...s, sessions: upsert(s.sessions, x) }), 'Session saved');
export const deleteSession = (id: string) => update((s) => ({ ...s, sessions: drop(s.sessions, id) }), 'Session deleted');

// Academics
export const saveMock = (m: SatMock) => update((s) => ({ ...s, satMocks: upsert(s.satMocks, m) }), 'Mock result saved');
export const deleteMock = (id: string) => update((s) => ({ ...s, satMocks: drop(s.satMocks, id) }), 'Mock result deleted');
export const setSatTopic = (id: string, v: AppState['satTopics'][string]) => update((s) => ({ ...s, satTopics: { ...s.satTopics, [id]: v } }));
export const saveSubject = (x: AppState['subjects'][number]) => update((s) => ({ ...s, subjects: upsert(s.subjects, x) }), 'Subject saved');
export const deleteSubject = (id: string) => update((s) => ({ ...s, subjects: drop(s.subjects, id) }), 'Subject deleted');

// Journal and reviews
export const saveEntry = (e: JournalEntry) => update((s) => ({ ...s, journal: upsert(s.journal, e) }), 'Entry saved');
export const deleteEntry = (id: string) => update((s) => ({ ...s, journal: drop(s.journal, id) }), 'Entry deleted');
export const saveReview = (r: Review, message?: string) => update((s) => ({ ...s, reviews: upsert(s.reviews, r) }), message);
export const deleteReview = (id: string) => update((s) => ({ ...s, reviews: drop(s.reviews, id) }), 'Review deleted');
/** Adds the mentor's task and gives it the first free day in its week, so it cannot be overlooked. */
export function assignTask(review: Review, task: Task) {
  const add = (s: AppState): AppState => ({ ...s, customTasks: [...s.customTasks, task], reviews: upsert(s.reviews, { ...review, assignedTaskIds: [...review.assignedTaskIds, task.id] }) });
  const s = add(getData()), weeks = selectWeeks(s);
  const week = weeks.find((w) => w.id === task.weekId)!, all = weeks.flatMap((w) => w.tasks);
  const plan = buildPlan(s, [{ ...week, tasks: week.tasks.filter((t) => t.id === task.id) }], maxDate(today(), weekStart(s, week.number)), weekEnd(s, week.number), all.filter((t) => t.id !== task.id));
  const at = plan.placements[0]?.start;
  update((x) => applyPlan(add(x), plan), at ? `Assignment added for ${fmtDow(at)} ${fmtShort(at)}` : `Assignment added to week ${week.number}. No day has room, so it has no date yet`);
}
