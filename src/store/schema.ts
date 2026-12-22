import { z } from 'zod';
import { isValidDate } from '../lib/dates';

export const SCHEMA_VERSION = 1;
export const CURRICULUM_VERSION = '1.0.0';

const date = z.string().refine(isValidDate, 'Expected a real date as YYYY-MM-DD');
const iso = z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Expected a timestamp');
const id = z.string().min(1);
const category = z.enum(['Learn', 'Practice', 'Build', 'Revise', 'Assess', 'Document']);
const url = z.string().refine((s) => s === '' || /^https?:\/\//i.test(s), 'Links must start with http:// or https://');

export const taskSchema = z.object({
  id, weekId: id, title: z.string().min(1), category, description: z.string(), exercise: z.string(),
  priority: z.enum(['high', 'medium', 'low']), estimatedMinutes: z.number().int().min(5).max(1200), optional: z.boolean(),
  resourceIds: z.array(id), skillIds: z.array(id), prerequisiteIds: z.array(id), criteria: z.array(z.string()),
});

export const progressSchema = z.object({
  status: z.enum(['not-started', 'in-progress', 'completed', 'deferred', 'skipped']),
  scheduledDate: date.optional(), scheduledEnd: date.optional(), dueDate: date.optional(), manualSchedule: z.boolean().optional(),
  startedAt: iso.optional(), completedAt: iso.optional(), notes: z.string().optional(),
  difficult: z.boolean().optional(), reference: url.optional(),
});

export const milestoneSchema = z.object({ id, title: z.string().min(1), criteria: z.string(), dueDate: date.optional(), completedAt: iso.optional() });
export const projectSchema = z.object({
  id, title: z.string().min(1), problem: z.string(), motivation: z.string(), difficulty: z.string(), stack: z.array(z.string()),
  status: z.enum(['Planned', 'Researching', 'Building', 'Testing', 'Completed', 'Archived']),
  weekNumbers: z.array(z.number().int().min(1).max(52)), requirements: z.array(z.string()), milestones: z.array(milestoneSchema),
  startDate: date.optional(), targetDate: date.optional(), repoUrl: url, demoUrl: url, testingNotes: z.string(), reflection: z.string(), notes: z.string(),
});

const track = z.enum(['technical', 'sat']);
const mins = z.number().int().min(1).max(240);
const rubricItem = z.object({ id, label: z.string().min(1), weight: z.number().min(0).max(100) });
export const rubricSchema = z.array(rubricItem).min(1).refine((r) => Math.abs(r.reduce((a, x) => a + x.weight, 0) - 100) < 0.01, 'Weights must total 100');
const satScore = z.number().int().min(200).max(800).multipleOf(10);

export const sessionSchema = z.object({
  id, start: iso, end: iso, focusedSeconds: z.number().int().min(0).max(86400), source: z.enum(['timer', 'manual']), track,
  category: category.optional(), taskId: id.optional(), projectId: id.optional(), notes: z.string(),
});
export const examSchema = z.object({ id, name: z.string().min(1), start: date, end: date, mode: z.enum(['reduced', 'pause']), reducedMinutes: z.number().int().min(0).max(720) })
  .refine((e) => e.end >= e.start, 'The end date must be on or after the start date');

export const settingsSchema = z.object({
  startDate: date, studyDays: z.array(z.number().int().min(0).max(6)).min(1), dailyMinutes: z.number().int().min(15).max(720),
  technicalGoal: z.number().min(0).max(60), satGoal: z.number().min(0).max(40), satTarget: z.number().int().min(400).max(1600),
  experience: z.enum(['none', 'some', 'comfortable']), theme: z.enum(['light', 'dark', 'system']),
  timer: z.object({ focus: mins, short: mins, long: mins, longEvery: z.number().int().min(1).max(12) }),
  rubric: rubricSchema, onboardingComplete: z.boolean(), lastBackupAt: iso.optional(), backupReminderDays: z.number().int().min(0).max(365),
});

export const satMockSchema = z.object({ id, date, source: z.string(), math: satScore, readingWriting: satScore, weaknesses: z.string(), notes: z.string() });

export const appStateSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION), curriculumVersion: z.string(), revision: z.number().int().min(0), updatedAt: iso,
  profile: z.object({ name: z.string(), mentorName: z.string() }),
  settings: settingsSchema,
  taskOverrides: z.record(id, taskSchema.omit({ id: true, weekId: true }).partial().extend({ archived: z.boolean().optional(), updatedAt: iso })),
  weekOverrides: z.record(id, z.object({
    title: z.string().min(1).optional(), overview: z.string().optional(), deliverable: z.string().optional(), challenge: z.string().optional(),
    objectives: z.array(z.string()).optional(), taskOrder: z.array(id).optional(), updatedAt: iso,
  })),
  customTasks: z.array(taskSchema),
  progress: z.record(id, progressSchema),
  shifts: z.array(z.object({ id, fromWeek: z.number().int().min(1).max(52), days: z.number().int().min(1).max(366), reason: z.string(), examId: id.optional(), createdAt: iso })),
  exams: z.array(examSchema),
  deadlines: z.array(z.object({ id, name: z.string().min(1), date, kind: z.enum(['application', 'sat', 'other']) })),
  projectOverrides: z.record(id, projectSchema.omit({ id: true }).partial()),
  customProjects: z.array(projectSchema),
  skills: z.record(id, z.object({
    level: z.enum(['Not started', 'Introduced', 'Learning', 'Practiced', 'Mastered']), mentorVerified: z.boolean(),
    evidence: z.string(), notes: z.string(), lastPracticed: date.optional(), difficult: z.boolean(),
  })),
  revisions: z.array(z.object({
    id, sourceType: z.enum(['task', 'skill', 'sat']), sourceId: id, concept: z.string().min(1), reason: z.string(), nextDate: date,
    step: z.number().int().min(0).max(4), confidence: z.enum(['unknown', 'difficult', 'okay', 'confident']), status: z.enum(['active', 'resolved']),
    history: z.array(z.object({ date, outcome: z.enum(['difficult', 'okay', 'confident']) })),
  })),
  bookmarks: z.array(id),
  customResources: z.array(z.object({
    id, provider: z.string(), title: z.string().min(1), url, description: z.string(), topic: z.string(),
    type: z.enum(['Course', 'Documentation', 'Practice', 'Video', 'Dataset', 'Research', 'Other']), difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']),
  })),
  sessions: z.array(sessionSchema),
  timer: z.object({
    id, type: z.enum(['focus', 'short', 'long']), status: z.enum(['running', 'paused']), durationSeconds: z.number().int().positive(),
    startedAt: iso, expectedEndAt: iso, pausedRemaining: z.number().min(0).optional(), track, category: category.optional(),
    taskId: id.optional(), projectId: id.optional(),
  }).nullable(),
  focusCount: z.number().int().min(0),
  journal: z.array(z.object({ id, title: z.string().min(1), date, category: z.string(), content: z.string(), weekNumber: z.number().int().min(1).max(52).optional(), projectId: id.optional(), tags: z.array(z.string()) })),
  reviews: z.array(z.object({
    id, weekNumber: z.number().int().min(1).max(52), rubric: rubricSchema, scores: z.record(id, z.number().min(0).max(10)), reflection: z.record(z.string(), z.string()),
    feedback: z.string(), priorities: z.string(), createdAt: iso, completedAt: iso.optional(), assignedTaskIds: z.array(id),
  })),
  satMocks: z.array(satMockSchema),
  satTopics: z.record(id, z.enum(['unknown', 'low', 'medium', 'high'])),
  subjects: z.array(z.object({ id, name: z.string().min(1), format: z.string(), current: z.string(), target: z.string(), notes: z.string() })),
});
