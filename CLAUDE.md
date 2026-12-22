# Ascend

Private 52-week learning planner. React 19, strict TypeScript, Vite, Tailwind 4, Zustand, Zod, Recharts. Static site, browser storage only. Read `PRODUCT_SPEC.md` before changing scope and `DEVELOPMENT_PLAN.md` for decisions and known gaps.

## Check your work

`npm run lint && npm run typecheck && npm test && npm run test:e2e`

## Where things are

- `src/data`: default curriculum, resources, skills, projects. Content only.
- `src/lib`: pure logic (dates, calendar, scheduling, timer, revision, analytics). No React, no storage.
- `src/store`: schema, persistence, actions, selectors. `src/features`: one file per screen. `src/components`: shared UI.

## Rules

- All changes to saved data go through `update()` via `src/store/actions.ts`. Pass a message for anything the user should be able to undo.
- Default content is never saved. Progress and edits are stored by stable ID and merged in `selectors.ts`. Never rename or reuse an ID.
- Changing the shape of saved data needs a schema version bump, a step in the migrations and a test. Never discard data that fails validation.
- Calendar days are `YYYY-MM-DD` strings in local time. Use `src/lib/dates.ts`, not `toISOString().slice()`.
- Timer state derives from timestamps. The session ID equals the timer ID, so completion can run twice safely.
- Never show invented progress, scores or streaks. Use an empty state.
- No AI features, accounts, backend, analytics or paid services.
- Design: colours only from the tokens in `src/styles/index.css`, in both themes. Sentence case, plain verbs, no gradients or decoration. Touch targets at least 44px on mobile. Every chart has a table view.
