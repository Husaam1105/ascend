import type { z } from 'zod';
import type * as S from '../store/schema';

export const CATEGORIES = ['Learn', 'Practice', 'Build', 'Revise', 'Assess', 'Document'] as const;
export type Category = (typeof CATEGORIES)[number];
export const TASK_STATUSES = ['not-started', 'in-progress', 'completed', 'deferred', 'skipped'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const PROJECT_STATUSES = ['Planned', 'Researching', 'Building', 'Testing', 'Completed', 'Archived'] as const;
export const SKILL_LEVELS = ['Not started', 'Introduced', 'Learning', 'Practiced', 'Mastered'] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

export interface Phase { id: string; number: number; title: string; short: string; summary: string; from: number; to: number }
export interface Skill { id: string; title: string; group: string }
export interface Resource {
  id: string; provider: string; title: string; url: string; description: string; topic: string;
  type: 'Course' | 'Documentation' | 'Practice' | 'Video' | 'Dataset' | 'Research' | 'Other';
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
}
export type Task = z.infer<typeof S.taskSchema>;
export interface Week {
  id: string; number: number; phaseId: string; title: string; overview: string; objectives: string[];
  deliverable: string; criteria: string[]; challenge: string; resourceIds: string[]; skillIds: string[]; tasks: Task[];
}
export type TaskProgress = z.infer<typeof S.progressSchema>;
/** A task after personal overrides and progress are applied. */
export type TaskView = Task & { progress: TaskProgress; isCustom: boolean; archived: boolean };
export type WeekView = Omit<Week, 'tasks'> & { tasks: TaskView[] };

export type AppState = z.infer<typeof S.appStateSchema>;
export type Settings = AppState['settings'];
export type Project = z.infer<typeof S.projectSchema>;
export type Milestone = Project['milestones'][number];
export type Exam = AppState['exams'][number];
export type Shift = AppState['shifts'][number];
export type Session = AppState['sessions'][number];
export type Timer = NonNullable<AppState['timer']>;
export type Revision = AppState['revisions'][number];
export type Review = AppState['reviews'][number];
export type JournalEntry = AppState['journal'][number];
export type SatMock = AppState['satMocks'][number];
export type Subject = AppState['subjects'][number];
export type Deadline = AppState['deadlines'][number];
export type RubricItem = Settings['rubric'][number];
export type SkillRecord = AppState['skills'][string];
