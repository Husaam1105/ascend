# Development plan

## Status

- [x] Foundation: schema, persistence, calendar, scheduling, timer
- [x] 52-week curriculum with checked links
- [x] All screens, light and dark, 360 to 1440px
- [x] Backup, restore, recovery and two-tab protection
- [x] Unit, component and browser tests
- [x] Pages workflow written
- [ ] Published to GitHub Pages. The workflow has never run

## Decisions

- Progress lives in one validated record in local storage, with a last good copy and a revision number.
- Exam shifts are separate records instead of rewriting the start date, so they can be undone.
- A planned day may run up to 10 minutes over rather than split a task into a scrap.
- SAT time is reserved before technical tasks are placed.
- Required work in a normal week totals 7 to 9 hours. Weeks 45 and 48 are lighter on purpose.
- Late work is kept apart from today's plan. Catching up first offers free time over the next four weeks, and always shows what does not fit. Time for weeks without dates is held back.
- Planning counts work from other weeks and time already studied, so a day cannot be booked twice.
- A finished focus session stays on screen until the student answers. Which session was answered, the sound and notification choices and the hidden mentor note are device preferences, not part of a backup.
- Finishing a task suggests project milestones (`src/data/milestoneLinks.ts`) but never ticks them.
- While a dialog is open, messages appear inside it. Anything outside an open dialog cannot be reached by keyboard.
- Menu: four places (Today, Plan, Progress, Notes) plus Settings, chosen on 23 December 2026 because twelve items were too many for a school student. The timer lives on Today. Old addresses redirect.
- Look: Soft, chosen by the owner on 23 December 2026 from three mock-ups. Figtree for text and Outfit for headings, self-hosted. Cards have no outlines and float on a grey page in light mode; in dark mode they are a lighter surface with no shadow. Buttons are pills.
- Palette: graphite and yellow, chosen by the owner on 18 December 2026. Yellow marks the current or selected thing. Links are underlined because the light accent is close to the text colour.
- Application dates are entered by the user. The app warns if an exam break pushes week 44 past one.

## Known gaps

- Tested in Chromium only. Safari, Firefox and real phones have not been checked.
- Accessibility was checked with axe and keyboard tests, on empty and filled data, not with a screen reader or by disabled users.
- The end of session sound and notification were not checked on real devices. Some phones block both, and a closed tab can do neither.
- The design critique of 18 December 2026 listed 21 small polish items. Most are still open, in `.impeccable/critique/`.
- No sync. Restoring a backup replaces data and does not merge.
- Local storage holds about 5 MB. The app reports a failed save but does not archive old data.
- Link checks confirm that pages respond, not that their teaching content still matches the task.
- Nobody has yet worked through the curriculum, so time estimates are informed guesses.
