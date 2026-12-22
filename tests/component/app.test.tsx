import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/app/App';
import { localDate, addDays } from '../../src/lib/dates';
import { makeBackup } from '../../src/store/persistence';
import { selectWeeks } from '../../src/store/selectors';
import { boot, getData, useStore } from '../../src/store/store';
import type { AppState } from '../../src/types/domain';
import { state } from '../fixtures';

const open = (hash: string, patch: Partial<AppState> = {}) => { useStore.setState({ data: state(patch), recovery: null, saveStatus: 'ok', toasts: [], pendingStart: null, seenSession: null, overlays: [] }); location.hash = hash; return { user: userEvent.setup(), ...render(<App />) }; };

describe('tasks', () => {
  it('completes from the keyboard, announces it and can be undone', async () => {
    const { user } = open('#/plan/week/1');
    const box = screen.getByRole('checkbox', { name: /Set up Python and run a first script/ });
    box.focus(); await user.keyboard(' ');
    expect(getData().progress['w01-setup'].status).toBe('completed');
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(getData().progress['w01-setup']).toBeUndefined();
  });
  it('opens details, saves notes and returns focus on Escape', async () => {
    const { user } = open('#/plan/week/1');
    await user.click(screen.getByRole('button', { name: /^Set up Python and run a first script/ }));
    const d = await screen.findByRole('dialog', { name: 'Set up Python and run a first script' });
    expect(within(d).getByRole('link', { name: /The Python Tutorial/ })).toHaveAttribute('href', expect.stringContaining('docs.python.org'));
    await user.type(within(d).getByLabelText('Notes'), 'Used 3.13'); await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(getData().progress['w01-setup'].notes).toBe('Used 3.13');
  });
  it('flags a difficult task once into revision', async () => {
    const { user } = open('#/plan/week/1?task=w01-variables');
    const d = await screen.findByRole('dialog');
    await user.click(within(d).getByRole('button', { name: 'Flag as difficult' })); await user.type(within(d).getByLabelText('What is difficult about it?'), 'Types'); await user.click(within(d).getByRole('button', { name: 'Add to revision' }));
    expect(getData().revisions).toMatchObject([{ sourceId: 'w01-variables', reason: 'Types', nextDate: addDays(localDate(), 1) }]);
  });
  it('adds a custom task and keeps an unsaved draft after closing', async () => {
    const { user } = open('#/plan/week/2');
    await user.click(screen.getByRole('button', { name: 'Edit week' })); await user.click(screen.getByRole('button', { name: 'Add task' }));
    await user.type(await screen.findByLabelText('Title'), 'Extra loops'); await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Add task' }));
    expect(await screen.findByLabelText('Title')).toHaveValue('Extra loops');
    await user.click(screen.getByRole('button', { name: 'Save task' }));
    expect(getData().customTasks).toMatchObject([{ title: 'Extra loops', weekId: 'week-02' }]);
  });
  it('asks before removing a task with history and keeps the record', async () => {
    const { user } = open('#/plan/week/1', { progress: { 'w01-setup': { status: 'completed', completedAt: '2026-12-21T10:00:00Z' } } });
    await user.click(screen.getByRole('button', { name: 'Edit week' })); await user.click(screen.getByRole('button', { name: 'Remove Set up Python and run a first script' }));
    await user.click(await screen.findByRole('button', { name: 'Remove task' }));
    expect(getData().taskOverrides['w01-setup'].archived).toBe(true); expect(getData().progress['w01-setup'].status).toBe('completed');
    expect(screen.getByRole('button', { name: /Restore Set up Python/ })).toBeInTheDocument();
  });
});

it('requires evidence and a mentor check for Mastered', async () => {
  const { user } = open('#/progress/skills');
  await user.click(await screen.findByRole('button', { name: /^Loops/ })); await user.selectOptions(await screen.findByLabelText('Level'), 'Mastered'); await user.click(screen.getByRole('button', { name: 'Save skill' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Mastered needs both'); expect(getData().skills.loops).toBeUndefined();
  await user.type(screen.getByLabelText('Evidence (required)'), 'Solved an unseen puzzle'); await user.click(screen.getByRole('checkbox', { name: /has checked this evidence/ })); await user.click(screen.getByRole('button', { name: 'Save skill' }));
  expect(getData().skills.loops).toMatchObject({ level: 'Mastered', mentorVerified: true });
});

it('previews exam changes before applying them', async () => {
  const { user } = open('#/progress/school?tab=exams');
  await user.click(await screen.findByRole('button', { name: 'Add exams' })); await user.type(await screen.findByLabelText('Name'), 'Finals');
  fireEvent.change(screen.getByLabelText('First day'), { target: { value: '2027-01-06' } }); fireEvent.change(screen.getByLabelText('Last day'), { target: { value: '2027-01-12' } });
  await user.selectOptions(screen.getByLabelText('Technical work during exams'), 'pause'); await user.click(screen.getByRole('button', { name: 'Preview changes' }));
  expect(await screen.findByText(/Week 4 and later start 7 days later/)).toBeInTheDocument(); expect(getData().exams).toEqual([]);
  await user.click(screen.getByRole('button', { name: 'Confirm changes' }));
  expect(getData().exams).toHaveLength(1); expect(getData().shifts).toMatchObject([{ fromWeek: 4, days: 7 }]);
});

it('scores a review with the weighted rubric and refuses to finish early', async () => {
  const { user } = open('#/progress/reviews?week=1');
  await user.click(await screen.findByRole('button', { name: 'Start review' })); await user.click(screen.getByRole('button', { name: 'Complete review' }));
  expect(getData().reviews[0].completedAt).toBeUndefined(); expect(screen.getByText(/6 of 6 still to score/)).toBeInTheDocument();
  for (const c of getData().reviews[0].rubric) await user.selectOptions(screen.getByLabelText(`Score for ${c.label}`), '7');
  expect(screen.getByText('70')).toBeInTheDocument(); expect(screen.getByText('Targeted review first')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Complete review' })); expect(getData().reviews[0].completedAt).toBeDefined();
});

it('validates SAT sections before saving', async () => {
  const { user } = open('#/progress/school');
  expect(await screen.findByText('No mock tests yet')).toBeInTheDocument(); await user.click(screen.getByRole('button', { name: 'Add mock' }));
  await user.type(await screen.findByLabelText('Math'), '805'); await user.type(screen.getByLabelText('Reading and Writing'), '650'); await user.click(screen.getByRole('button', { name: 'Save mock' }));
  expect(screen.getByRole('alert')).toHaveTextContent('200 to 800'); expect(getData().satMocks).toEqual([]);
  await user.clear(screen.getByLabelText('Math')); await user.type(screen.getByLabelText('Math'), '700'); await user.click(screen.getByRole('button', { name: 'Save mock' }));
  expect(getData().satMocks).toMatchObject([{ math: 700, readingWriting: 650 }]);
});

describe('data safety', () => {
  it('rejects a bad backup and previews a good one before replacing anything', async () => {
    const { user } = open('#/settings');
    const input = await screen.findByLabelText('Backup file');
    await user.upload(input, new File(['{oops'], 'a.json', { type: 'application/json' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('has not changed');
    await user.upload(input, new File([makeBackup(state({ bookmarks: ['cs50p'], progress: { 'w01-setup': { status: 'completed' } } }))], 'b.json', { type: 'application/json' }));
    const d = await screen.findByRole('dialog'); expect(getData().bookmarks).toEqual([]);
    expect(within(d).getByRole('row', { name: /Completed tasks 0 1/ })).toBeInTheDocument();
    await user.click(within(d).getByRole('button', { name: 'Replace data' })); expect(getData().bookmarks).toEqual(['cs50p']);
  });
  it('shows recovery instead of resetting damaged data', () => {
    localStorage.setItem('ascend:app-state', '{bad'); useStore.setState(boot()); render(<App />);
    expect(screen.getByRole('heading', { name: 'Your saved data could not be opened' })).toBeInTheDocument(); expect(localStorage.getItem('ascend:app-state')).toBe('{bad');
  });
  it.each([['conflict', 'Ascend was changed in another tab'], ['failed', 'Your last change was not saved'], ['unavailable', 'This browser is blocking storage']] as const)('explains the %s state', async (saveStatus, text) => { open('#/'); useStore.setState({ saveStatus }); expect(await screen.findByText(text)).toBeInTheDocument(); });
});

it('shows honest empty states at zero progress', async () => {
  open('#/progress'); expect(await screen.findByText('No study time in this period')).toBeInTheDocument(); expect(screen.queryByText(/streak/i)).toBeNull();
  cleanup(); open('#/'); expect(screen.getAllByText('Set up Python and run a first script').length).toBeGreaterThan(0); expect(screen.queryByText(/streak/i)).toBeNull();
});
it('moves old addresses to their new place', async () => {
  open('#/roadmap?phase=phase-2'); expect(await screen.findByRole('heading', { level: 1, name: 'Your year' })).toBeInTheDocument(); expect(location.hash).toBe('#/plan/year?phase=phase-2');
  expect(screen.getByRole('navigation', { name: 'Plan sections' })).toHaveTextContent('This weekYearResources');
});
it('handles unknown routes and weeks', async () => { open('#/nowhere'); expect(screen.getByText('That page does not exist')).toBeInTheDocument(); location.hash = '#/plan/week/99'; expect(await screen.findByText('There is no such week')).toBeInTheDocument(); });

describe('focus sessions', () => {
  const ago = (m: number) => new Date(Date.now() - m * 60000).toISOString();
  const timer = (taskId: string, min: number) => ({ id: 'session-t', type: 'focus' as const, status: 'running' as const, durationSeconds: 1500, startedAt: ago(min), expectedEndAt: new Date(Date.now() + (25 - min) * 60000).toISOString(), track: 'technical' as const, taskId });
  it('asks before switching the timer to another task, then logs the first', async () => {
    const { user } = open('#/plan/week/1', { timer: timer('w01-setup', 12) });
    await user.click(screen.getByRole('button', { name: 'Start focus on Learn variables and input/output' }));
    const d = await screen.findByRole('dialog', { name: 'The timer is already running' });
    expect(d).toHaveTextContent('12 min'); expect(getData().timer!.taskId).toBe('w01-setup');
    await user.click(within(d).getByRole('button', { name: 'Log it and switch' }));
    expect(getData().sessions).toMatchObject([{ taskId: 'w01-setup' }]); expect(getData().timer!.taskId).toBe('w01-variables');
  });
  it('logs the running session when its task is completed', async () => {
    const { user } = open('#/plan/week/1', { timer: timer('w01-setup', 12) });
    await user.click(screen.getByRole('checkbox', { name: /Set up Python and run a first script/ }));
    expect(getData().timer).toBeNull(); expect(getData().sessions).toMatchObject([{ id: 'session-t', taskId: 'w01-setup' }]);
    expect(await screen.findByText('Task completed and 12 min logged')).toBeInTheDocument();
  });
  it('keeps a finished session on screen until it is answered, then keeps the task', async () => {
    const { user } = open('#/?timer=1', { sessions: [{ id: 'session-x', start: ago(26), end: ago(1), focusedSeconds: 1500, source: 'timer', track: 'technical', taskId: 'w01-setup', notes: '' }] });
    expect(await screen.findByRole('heading', { name: 'Session finished' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Stop for now' }));
    expect(screen.getByLabelText('Task (optional)')).toHaveValue('w01-setup');
  });
  it('shows the task’s checks beside the clock and confirms a costly discard', async () => {
    const { user } = open('#/?timer=1', { timer: timer('w01-setup', 12) });
    expect(await screen.findByRole('heading', { name: 'Done when' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(await screen.findByText(/12 min of focus will not be logged/)).toBeInTheDocument(); expect(getData().timer).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Discard session' })); expect(getData().timer).toBeNull(); expect(getData().sessions).toEqual([]);
  });
});

describe('mentor loop', () => {
  const review = { id: 'r1', weekNumber: 1, rubric: state().settings.rubric, scores: {}, reflection: {}, feedback: '', priorities: 'Practise loops aloud', createdAt: '2026-12-25T10:00:00Z', assignedTaskIds: [] };
  it('repeats priorities in the next week', async () => {
    open('#/plan/week/2', { reviews: [review], profile: { name: 'Sam', mentorName: 'Alex' } });
    expect(await screen.findByRole('region', { name: 'From Alex' })).toHaveTextContent('Practise loops aloud');
  });
  it('gives an assignment a day and marks who set it', async () => {
    const { user } = open('#/progress/reviews?week=1', { reviews: [review], profile: { name: 'Sam', mentorName: 'Alex' } });
    await user.click(await screen.findByRole('button', { name: 'Add assignment' })); await user.type(await screen.findByLabelText('Title'), 'Explain loops'); await user.click(screen.getByRole('button', { name: 'Save task' }));
    const id = getData().customTasks[0].id; expect(getData().progress[id].scheduledDate).toBeDefined(); expect(screen.getByText('From Alex')).toBeInTheDocument();
  });
  it('shows notes and flags as evidence, points at missing scores and locks when complete', async () => {
    const { user } = open('#/progress/reviews?week=1', { reviews: [review], progress: { 'w01-setup': { status: 'completed', notes: 'Used 3.13', difficult: true, reference: 'https://example.com/work' } } });
    const work = await screen.findByRole('region', { name: 'Work from this week' });
    expect(work).toHaveTextContent('Used 3.13'); expect(work).toHaveTextContent('Flagged difficult'); expect(within(work).getByRole('link', { name: /See the work/ })).toHaveAttribute('href', 'https://example.com/work');
    await user.click(screen.getByRole('button', { name: 'Complete review' })); expect(screen.getAllByText('Choose a score to finish.')).toHaveLength(6); await waitFor(() => expect(screen.getByLabelText(`Score for ${review.rubric[0].label}`)).toHaveFocus());
    for (const c of review.rubric) await user.selectOptions(screen.getByLabelText(`Score for ${c.label}`), '9');
    await user.click(screen.getByRole('button', { name: 'Complete review' })); expect(screen.queryByLabelText('Written feedback')).toBeNull(); expect(screen.getByRole('button', { name: 'Reopen to edit' })).toBeInTheDocument();
  });
});

describe('setting up', () => {
  const fresh = () => { useStore.setState({ data: state({}, { onboardingComplete: false }), recovery: null, saveStatus: 'ok', toasts: [], overlays: [] }); location.hash = '#/'; render(<App />); return userEvent.setup(); };
  it('keeps an exam that was typed but not added', async () => {
    const user = fresh();
    await user.type(screen.getByLabelText('Exam name'), 'Half-yearly'); fireEvent.change(screen.getByLabelText('First day'), { target: { value: '2027-02-01' } }); fireEvent.change(screen.getByLabelText('Last day'), { target: { value: '2027-02-10' } });
    await user.click(screen.getByRole('button', { name: 'Plan week 1' }));
    expect(getData().exams).toMatchObject([{ name: 'Half-yearly', start: '2027-02-01' }]); expect(await screen.findByRole('heading', { level: 1, name: 'Make today count' })).toBeInTheDocument();
  });
  it('stops on a half-filled exam and moves to the gap', async () => {
    const user = fresh();
    await user.type(screen.getByLabelText('Exam name'), 'Half-yearly'); await user.click(screen.getByRole('button', { name: 'Plan week 1' }));
    expect(getData().settings.onboardingComplete).toBe(false); expect(screen.getByRole('alert')).toHaveTextContent('both dates'); expect(screen.getByLabelText('First day')).toHaveFocus();
  });
});

it('puts each error beside its field and focuses the first', async () => {
  const { user } = open('#/plan/resources'); await user.click(await screen.findByRole('button', { name: 'Add resource' })); await user.click(await screen.findByRole('button', { name: 'Save resource' }));
  expect(screen.getByLabelText('Title')).toHaveAccessibleDescription('Enter a title.'); expect(screen.getByLabelText('Link')).toHaveAccessibleDescription(/http/); await waitFor(() => expect(screen.getByLabelText('Title')).toHaveFocus());
});
it('shows messages inside an open dialog, where the keyboard can reach them', async () => {
  const { user } = open('#/plan/week/1?task=w01-setup'); const d = await screen.findByRole('dialog');
  await user.click(within(d).getByRole('button', { name: 'Mark complete' })); await user.click(await within(d).findByRole('button', { name: 'Undo' }));
  expect(getData().progress['w01-setup']).toBeUndefined();
});
it('lists skills from finished weeks first', async () => {
  const done = Object.fromEntries(selectWeeks(state())[0].tasks.map((t) => [t.id, { status: 'completed' as const }]));
  open('#/progress/skills', { progress: done }); expect(await screen.findByRole('region', { name: 'Ready to rate' })).toHaveTextContent('Variables');
});
