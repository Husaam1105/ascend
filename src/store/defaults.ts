import { localDate, nextMonday } from '../lib/dates';
import type { AppState, TaskProgress } from '../types/domain';
import { CURRICULUM_VERSION, SCHEMA_VERSION } from './schema';

export const DEFAULT_RUBRIC = [
  { id: 'understanding', label: 'Conceptual understanding', weight: 25 },
  { id: 'independence', label: 'Independent implementation', weight: 25 },
  { id: 'project', label: 'Project progress', weight: 20 },
  { id: 'problem-solving', label: 'Problem-solving', weight: 15 },
  { id: 'documentation', label: 'Documentation', weight: 10 },
  { id: 'consistency', label: 'Consistency', weight: 5 },
];
export const NO_PROGRESS: TaskProgress = { status: 'not-started' };

export function createDefaultState(now: Date = new Date()): AppState {
  return {
    schemaVersion: SCHEMA_VERSION, curriculumVersion: CURRICULUM_VERSION, revision: 0, updatedAt: now.toISOString(),
    profile: { name: '', mentorName: '' },
    settings: {
      startDate: nextMonday(localDate(now)), studyDays: [1, 2, 3, 4, 5, 6], dailyMinutes: 120, technicalGoal: 8, satGoal: 3, satTarget: 1550,
      experience: 'none', theme: 'system', timer: { focus: 25, short: 5, long: 15, longEvery: 4 }, rubric: DEFAULT_RUBRIC,
      onboardingComplete: false, backupReminderDays: 14,
    },
    taskOverrides: {}, weekOverrides: {}, customTasks: [], progress: {}, shifts: [], exams: [], deadlines: [], projectOverrides: {}, customProjects: [],
    skills: {}, revisions: [], bookmarks: [], customResources: [], sessions: [], timer: null, focusCount: 0, journal: [], reviews: [],
    satMocks: [], satTopics: {}, subjects: [],
  };
}
