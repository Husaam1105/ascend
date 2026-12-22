import type { Phase } from '../types/domain';

export const phases: Phase[] = [
  { id: 'phase-1', number: 1, title: 'Programming', short: 'Programming', summary: 'Write and debug independent Python programs.', from: 1, to: 8 },
  { id: 'phase-2', number: 2, title: 'Software engineering', short: 'Software', summary: 'Build, test and deploy a small application.', from: 9, to: 16 },
  { id: 'phase-3', number: 3, title: 'Data science and machine learning', short: 'Data and ML', summary: 'Evaluate models honestly on real data.', from: 17, to: 24 },
  { id: 'phase-4', number: 4, title: 'Applied AI', short: 'Applied AI', summary: 'Develop a scoped flagship project and pilot.', from: 25, to: 36 },
  { id: 'phase-5', number: 5, title: 'Research', short: 'Research', summary: 'Improve, experiment and write reproducible findings.', from: 37, to: 44 },
  { id: 'phase-6', number: 6, title: 'Consolidation', short: 'Consolidation', summary: 'Refine projects and plan independent next steps.', from: 45, to: 52 },
];
export const phaseOf = (week: number) => phases.find((p) => week >= p.from && week <= p.to)!;
