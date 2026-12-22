import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const problems = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = []; problems.set(page, list);
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') list.push(m.text()); });
  page.on('pageerror', (e) => list.push(e.message));
  page.on('request', (r) => { const u = new URL(r.url()); if (!['localhost', ''].includes(u.hostname)) list.push(`external request: ${r.url()}`); });
  await page.clock.install({ time: new Date(2026, 11, 21, 9, 0) });
});
test.afterEach(({ page }) => expect(problems.get(page)).toEqual([]));

async function onboard(page: Page) {
  await page.goto('./');
  await page.getByLabel('Your name').fill('Sam'); await page.getByLabel('Mentor’s name (optional)').fill('Alex');
  await page.getByRole('button', { name: 'Plan week 1' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Make today count, Sam' })).toBeVisible(); await expect(page.getByText('Week 1 is planned')).toBeVisible();
  await page.goto('./#/plan/week/1'); await expect(page.getByRole('heading', { level: 1, name: 'Week 1: Python foundations' })).toBeVisible();
}
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('ascend:app-state')!));

test('first day: onboard, open a resource, focus, complete, refresh', async ({ page, context }) => {
  await onboard(page);
  await page.getByRole('button', { name: /^Learn variables and input\/output/ }).click();
  const link = page.getByRole('dialog').getByRole('link', { name: /Week 0: Functions, Variables/ });
  await expect(link).toHaveAttribute('href', 'https://cs50.harvard.edu/python/weeks/0/'); await expect(link).toHaveAttribute('target', '_blank');
  await context.route('https://cs50.harvard.edu/**', (r) => r.fulfill({ body: 'ok', contentType: 'text/html' }));
  const [popup] = await Promise.all([context.waitForEvent('page'), link.click()]); await popup.close();
  await page.keyboard.press('Escape'); await page.goto('./#/');
  await page.getByRole('button', { name: 'Start next task' }).click();
  await expect(page.getByRole('timer')).toHaveText('25:00');
  await page.clock.runFor('10:00'); await expect(page.getByRole('timer')).toHaveText('15:00'); await expect(page).toHaveTitle('15:00 focus | Ascend'); await expect(page.getByRole('heading', { name: 'Done when' })).toBeVisible();
  await page.reload(); await expect(page.getByRole('timer')).toHaveText(/^1[45]:\d\d$/);
  await page.getByRole('button', { name: 'Pause' }).click(); await page.clock.runFor('30:00'); await page.getByRole('button', { name: 'Resume' }).click();
  await page.clock.runFor('16:00');
  await expect(page.getByRole('heading', { name: 'Session finished' })).toBeVisible(); await expect(page).toHaveTitle('Session finished | Ascend'); await expect(page.getByRole('button', { name: 'Take a 5 min break' })).toBeVisible();
  const s = await saved(page); expect(s.sessions).toHaveLength(1); expect(s.sessions[0].focusedSeconds).toBe(1500);
  await page.goto('./#/'); await page.getByRole('checkbox', { name: /Set up Python and run a first script/ }).click(); await expect(page.getByRole('checkbox', { name: /Learn variables and input\/output/ })).toBeFocused();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /Set up Python and run a first script/ })).toBeChecked(); await expect(page.getByText('0.4 h of 8 h')).toBeVisible();
});

test('a session that ends while the tab is closed is logged once', async ({ page }) => {
  await onboard(page); await page.goto('./#/?timer=1'); await page.getByRole('button', { name: 'Start focus', exact: true }).click();
  await page.goto('about:blank'); await page.clock.setSystemTime(new Date(2026, 11, 21, 14, 0)); await page.goto('./#/');
  await expect(page.getByRole('heading', { name: 'Session finished' })).toBeVisible(); await page.reload();
  const s = await saved(page); expect(s.sessions).toHaveLength(1); expect(new Date(s.sessions[0].end).getTime() - new Date(s.sessions[0].start).getTime()).toBe(1500000);
});

test('weekly learning: flag, revise, journal, review, assign', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: /^Write conversion and arithmetic scripts/ }).click();
  await page.getByRole('button', { name: 'Flag as difficult' }).click(); await page.getByLabel('What is difficult about it?').fill('The % operator'); await page.getByRole('button', { name: 'Add to revision' }).click();
  await page.keyboard.press('Escape');
  await page.clock.setSystemTime(new Date(2026, 11, 22, 9, 0)); await page.goto('./#/notes/revision'); await page.reload();
  await expect(page.getByText('The % operator')).toBeVisible(); await page.getByRole('button', { name: /^Confident/ }).click();
  await expect(page.getByText('In 3 days')).toBeVisible();
  await page.goto('./#/notes'); await page.getByRole('button', { name: 'Write entry' }).click();
  await page.getByLabel('Title').fill('Week 1'); await page.getByRole('textbox', { name: 'Entry' }).fill('Built a calculator'); await page.getByLabel('Tags').fill('python'); await page.getByRole('button', { name: 'Save entry' }).click();
  await expect(page.getByText('#python')).toBeVisible();
  await page.goto('./#/progress/reviews?week=1'); await page.getByRole('button', { name: 'Start review' }).click();
  for (const c of ['Conceptual understanding', 'Independent implementation', 'Project progress', 'Problem-solving', 'Documentation', 'Consistency']) await page.getByLabel(`Score for ${c}`).selectOption('8');
  await page.getByLabel('Written feedback').fill('Clear work'); await page.getByLabel('Priorities for next week').fill('Draw each loop first'); await page.getByRole('button', { name: 'Add assignment' }).click();
  await page.getByRole('dialog').getByLabel('Title').fill('Explain loops to Alex'); await page.getByRole('button', { name: 'Save task' }).click();
  await page.getByRole('button', { name: 'Complete review' }).click(); await page.reload();
  await expect(page.getByText('Clear work')).toBeVisible(); await expect(page.getByText('Ready to move on')).toBeVisible();
  await page.goto('./#/plan/week/2'); await expect(page.getByRole('button', { name: /^Explain loops to Alex.*From Alex/ })).toBeVisible(); await expect(page.getByText('Draw each loop first')).toBeVisible();
  await page.clock.setSystemTime(new Date(2026, 11, 28, 9, 0)); await page.goto('./#/'); await page.reload(); await expect(page.getByRole('region', { name: 'From Alex' })).toContainText('Draw each loop first');
});

test('exam break: preview, extend, history and SAT date unchanged', async ({ page }) => {
  await onboard(page); await page.getByRole('checkbox', { name: /Set up Python/ }).check();
  const before = await saved(page);
  await page.goto('./#/progress/school?tab=exams');
  await page.getByRole('button', { name: 'Add date' }).click(); await page.getByLabel('Name').fill('March SAT'); await page.getByLabel('Date', { exact: true }).fill('2027-03-13'); await page.getByLabel('Type').selectOption('sat'); await page.getByRole('button', { name: 'Save date' }).click();
  await page.getByRole('button', { name: 'Add exams' }).click(); await page.getByLabel('Name').fill('Half-yearly'); await page.getByLabel('First day').fill('2026-12-23'); await page.getByLabel('Last day').fill('2026-12-30'); await page.getByLabel('Technical work during exams').selectOption('pause');
  await page.getByRole('button', { name: 'Preview changes' }).click(); await expect(page.getByText('Week 2 and later start 14 days later.')).toBeVisible();
  expect((await saved(page)).exams).toEqual([]);
  await page.getByRole('button', { name: 'Confirm changes' }).click();
  const after = await saved(page);
  expect(after.progress['w01-setup']).toEqual(before.progress['w01-setup']); expect(after.deadlines[0].date).toBe('2027-03-13'); expect(after.settings.startDate).toBe('2026-12-21');
  await page.clock.setSystemTime(new Date(2026, 11, 24, 9, 0)); await page.goto('./#/'); await page.reload(); await expect(page.getByText('Half-yearly until 30 Dec')).toBeVisible();
  await page.goto('./#/plan/week/2'); await expect(page.getByText(/11 Jan to 17 Jan 2027/)).toBeVisible();
});

test('project: edit flagship, attach repository, complete a milestone', async ({ page }) => {
  await onboard(page); await page.goto('./#/progress/projects/flagship');
  await page.getByRole('button', { name: 'Edit project' }).click(); await page.getByLabel('Repository link').fill('javascript:alert(1)'); await page.getByRole('button', { name: 'Save project' }).click(); await expect(page.getByRole('alert')).toContainText('http');
  await page.getByLabel('Title', { exact: true }).fill('Waste sorter'); await page.getByLabel('Repository link').fill('https://github.com/example/waste'); await page.getByRole('button', { name: 'Save project' }).click();
  await expect(page.getByRole('link', { name: /Repository/ })).toHaveAttribute('href', 'https://github.com/example/waste');
  await page.getByRole('checkbox', { name: /Select the problem/ }).check(); await expect(page.getByText('1 of 10 done')).toBeVisible();
  await page.goto('./#/'); await expect(page.getByText('Waste sorter')).toBeVisible();
});

test('backup: export, reject a bad file, import on a clean profile', async ({ page, browser }) => {
  await onboard(page); await page.getByRole('checkbox', { name: /Set up Python/ }).check();
  await page.getByRole('button', { name: 'Edit week' }).click(); const title = page.getByLabel('Title of task 2'); await title.fill('My variables'); await title.blur();
  await page.goto('./#/settings'); const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup' }).click()]);
  expect(dl.suggestedFilename()).toBe('ascend-backup-2026-12-21.json'); const text = readFileSync(await dl.path(), 'utf8');
  const clean = await (await browser.newContext({ baseURL: 'http://localhost:47614/any-repo/' })).newPage(); await clean.goto('./');
  const file = clean.getByLabel('Backup file'); await file.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"ascend","data":{"schemaVersion":1}}') });
  await expect(clean.getByRole('alert')).toContainText('Your current data has not changed'); expect(await clean.evaluate(() => localStorage.getItem('ascend:app-state'))).toBeNull();
  await file.setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await clean.getByRole('button', { name: 'Replace data' }).click();
  await clean.goto('./#/plan/week/1'); await expect(clean.getByRole('button', { name: /^My variables/ })).toBeVisible(); await expect(clean.getByRole('checkbox', { name: /Set up Python/ })).toBeChecked(); await clean.context().close();
});

test('two tabs: the older tab cannot overwrite newer data', async ({ page, context }) => {
  await onboard(page); const other = await context.newPage(); await other.goto('./#/plan/week/1');
  await other.getByRole('checkbox', { name: /Set up Python/ }).check(); await expect(page.getByText('Ascend was changed in another tab')).toBeVisible();
  await page.getByRole('checkbox', { name: /Write a bill splitter/ }).check(); expect((await saved(other)).progress['w01-bill'].status).toBe('not-started');
  await page.getByRole('button', { name: 'Reload to continue' }).click(); await expect(page.getByRole('checkbox', { name: /Set up Python/ })).toBeChecked();
});

test('keyboard only: complete a task and use dialogs', async ({ page }) => {
  await onboard(page); await page.goto('./#/'); await page.reload(); await expect(page.getByRole('main')).toBeVisible(); await page.keyboard.press('Tab'); await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused(); await page.keyboard.press('Enter'); await expect(page.getByRole('main')).toBeFocused();
  const row = page.getByRole('button', { name: /^Learn variables and input\/output/ }); await row.focus(); await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toBeHidden(); await expect(row).toBeFocused();
});

test('behind schedule: today stays realistic and late work fits into free time', async ({ page }) => {
  await onboard(page); await page.clock.setSystemTime(new Date(2026, 11, 29, 9, 0)); await page.goto('./#/'); await page.reload();
  const late = page.getByRole('region', { name: 'Carried over' }); await expect(late).toContainText('not part of today’s plan');
  const before = await saved(page);
  await late.getByRole('button', { name: 'Fit these in' }).click();
  const d = page.getByRole('dialog', { name: 'Catch up' }); await expect(d.getByRole('radio', { name: /Fit it into free time/ })).toBeChecked();
  await expect(d.getByRole('region', { name: 'Preview' })).toContainText(/fit/); expect((await saved(page)).progress).toEqual(before.progress);
  await d.getByRole('radio', { name: /Move the year back/ }).check(); await expect(d.getByText(/The roadmap ends .* instead of/)).toBeVisible();
  await d.getByRole('button', { name: 'Confirm changes' }).click(); await expect(late).toBeHidden();
  await page.getByRole('button', { name: 'Undo' }).click(); await expect(late).toBeVisible(); expect((await saved(page)).shifts).toEqual([]);
});
test('the year line opens a phase in the roadmap', async ({ page }) => {
  await onboard(page); await page.goto('./#/'); await page.getByRole('navigation', { name: 'The year' }).getByRole('link', { name: /^Phase 3/ }).click();
  const phase = page.getByRole('button', { name: /^Phase 3/ }); await expect(phase).toHaveAttribute('aria-expanded', 'true'); await expect(phase).toBeInViewport(); await expect(phase).toBeFocused();
});
test('keyboard focus is never hidden behind the phone shortcut bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 }); await onboard(page); await page.getByRole('main').focus();
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    const hidden = await page.evaluate(() => { const e = document.activeElement!, bar = document.querySelector('nav.fixed')!; return bar.contains(e) || e === document.body ? '' : e.getBoundingClientRect().bottom > bar.getBoundingClientRect().top && e.getBoundingClientRect().height < 400 ? e.outerHTML.slice(0, 120) : ''; });
    expect(hidden).toBe('');
  }
});

/** Week 8 of a real-looking year: finished, late, flagged, split and very long work. The checks below once ran only on an empty app and missed problems. */
async function fill(page: Page) {
  await onboard(page); await page.clock.setSystemTime(new Date(2027, 1, 9, 9, 0));
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ascend:app-state')!), long = 'Supercalifragilistic'.repeat(6), at = (d: string) => new Date(`${d}T10:00`).toISOString();
    for (const [w, ids] of Object.entries({ '01': ['setup', 'variables', 'conversion', 'marks', 'bill', 'document'], '02': ['conditions', 'loops', 'retry', 'quiz', 'guess', 'notes'], '04': ['dicts', 'expense'] })) for (const id of ids) s.progress[`w${w}-${id}`] = { status: 'completed', completedAt: at('2027-02-09') };
    s.progress['w05-files'] = { status: 'in-progress', scheduledDate: '2027-01-20', scheduledEnd: '2027-01-20', difficult: true, notes: long, reference: 'https://example.com/a' };
    s.progress['w08-git'] = { status: 'in-progress', scheduledDate: '2027-02-09', scheduledEnd: '2027-02-10' };
    s.progress['w08-branches'] = { status: 'deferred' };
    s.customTasks = [{ id: 'task-long', weekId: 'week-08', title: long, category: 'Practice', description: long, exercise: '', priority: 'high', estimatedMinutes: 45, optional: false, resourceIds: [], skillIds: [], prerequisiteIds: [], criteria: [] }];
    s.progress['task-long'] = { status: 'not-started', scheduledDate: '2027-02-09', scheduledEnd: '2027-02-09' };
    s.sessions = ['2027-02-05', '2027-02-08', '2027-02-09'].map((d, i) => ({ id: `s${i}`, start: at(d), end: new Date(Date.parse(at(d)) + 1500000).toISOString(), focusedSeconds: 1500, source: 'manual', track: i === 1 ? 'sat' : 'technical', ...(i === 1 ? {} : { taskId: 'w08-git', category: 'Learn' }), notes: '' }));
    s.revisions = [{ id: 'r1', sourceType: 'task', sourceId: 'w05-files', concept: long, reason: 'File modes', nextDate: '2027-02-08', step: 1, confidence: 'okay', status: 'active', history: [] }];
    const scores = Object.fromEntries(s.settings.rubric.map((c: { id: string }) => [c.id, 8]));
    s.reviews = [1, 2, 7].map((n) => ({ id: `rev${n}`, weekNumber: n, rubric: s.settings.rubric, scores, reflection: {}, feedback: 'Good', priorities: 'Explain each step aloud', createdAt: at('2027-02-07'), completedAt: at('2027-02-07'), assignedTaskIds: n === 7 ? ['task-long'] : [] }));
    s.reviews.push({ id: 'rev8', weekNumber: 8, rubric: s.settings.rubric, scores: {}, reflection: {}, feedback: '', priorities: '', createdAt: at('2027-02-09'), assignedTaskIds: [] });
    s.satMocks = [['m1', '2027-01-10', 620], ['m2', '2027-02-01', 660]].map(([id, date, math]) => ({ id, date, source: 'Bluebook', math, readingWriting: 600, weaknesses: '', notes: '' }));
    s.skills = { variables: { level: 'Practiced', mentorVerified: false, evidence: '', notes: '', difficult: true } };
    s.journal = [{ id: 'j1', title: long, date: '2027-02-08', category: 'Reflection', content: long, tags: ['python'] }];
    s.exams = [{ id: 'e1', name: 'Unit tests', start: '2027-02-08', end: '2027-02-12', mode: 'reduced', reducedMinutes: 45 }];
    localStorage.setItem('ascend:app-state', JSON.stringify(s));
  });
  await page.reload(); await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

const routes = ['', '?timer=1', 'plan', 'plan/week/30', 'plan/year', 'plan/resources', 'progress', 'progress/skills', 'progress/projects', 'progress/projects/flagship', 'progress/school', 'progress/school?tab=exams', 'progress/school?tab=school', 'progress/reviews', 'notes', 'notes/revision', 'settings'];
const AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
async function checkRoutes(page: Page, list: string[], axe: boolean) {
  for (const r of list) {
    await page.goto(`./#/${r}`); await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const wide = await page.evaluate(() => { const w = document.documentElement.clientWidth; return document.documentElement.scrollWidth > w ? [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > w + 1).slice(0, 3).map((e) => e.outerHTML.slice(0, 140)) : []; });
    expect(wide, `overflow on /${r}`).toEqual([]);
    if (axe) { await expect(page.getByText('Loading')).toHaveCount(0); const a = await new AxeBuilder({ page }).withTags(AXE).analyze(); expect(a.violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`), `axe on /${r}`).toEqual([]); }
  }
}
for (const theme of ['light', 'dark'] as const) {
  for (const width of [360, 390, 768, 1024, 1440]) test(`every route fits at ${width}px in ${theme}${width === 390 || width === 1440 ? ' and passes axe' : ''}`, async ({ page }) => {
    test.slow(); await page.setViewportSize({ width, height: 844 }); await page.emulateMedia({ colorScheme: theme }); await onboard(page);
    await checkRoutes(page, routes, width === 390 || width === 1440);
  });
  for (const width of [360, 1440]) test(`a year in progress fits and passes axe at ${width}px in ${theme}`, async ({ page }) => {
    test.setTimeout(240000); await page.setViewportSize({ width, height: 844 }); await page.emulateMedia({ colorScheme: theme }); await fill(page);
    await checkRoutes(page, [...routes, 'progress/reviews?week=7', 'plan/week/5', 'plan/year?phase=phase-1'], true);
    await page.goto('./#/progress'); await expect(page.getByRole('main')).toContainText('Technical study');
    await page.waitForTimeout(300); const a = await new AxeBuilder({ page }).withTags(AXE).analyze(); expect(a.violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`)).toEqual([]);
    await page.goto('./#/'); await page.getByRole('button', { name: 'Fit these in' }).click(); await expect(page.getByRole('dialog')).toBeVisible();
    // Colours are only final once the panel has finished fading in.
    await page.evaluate(() => Promise.all(document.getAnimations().map((x) => x.finished)));
    const b = await new AxeBuilder({ page }).withTags(AXE).analyze(); expect(b.violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`)).toEqual([]);
  });
}
