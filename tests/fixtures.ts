import { createDefaultState } from '../src/store/defaults';
import type { AppState, Exam } from '../src/types/domain';

export const START = '2026-12-21'; // a Monday
export function state(patch: Partial<AppState> = {}, settings: Partial<AppState['settings']> = {}): AppState {
  const s = createDefaultState(new Date(2026, 11, 18, 12));
  return { ...s, ...patch, settings: { ...s.settings, startDate: START, onboardingComplete: true, ...settings } };
}
export const exam = (p: Partial<Exam> = {}): Exam => ({ id: 'exam-1', name: 'Finals', start: '2027-01-06', end: '2027-01-12', mode: 'pause', reducedMinutes: 0, ...p });
