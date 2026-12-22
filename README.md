# Ascend

A private 52-week learning planner that takes one student from first Python scripts to applied AI and a small research project, around school and the SAT. It runs entirely in the browser: no accounts, server, tracking or AI services.

![Today screen with sample data](docs/screenshots/today.png)

| Roadmap | Review |
| --- | --- |
| ![Roadmap](docs/screenshots/roadmap.png) | ![Weekly review](docs/screenshots/review.png) |

Screenshots come from the running app with invented sample data. A new installation starts empty.

## Run it

Needs Node 22.

```sh
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run build` | Type-checks and builds to `dist/` |
| `npm run preview` | Serves the build locally |
| `npm run lint`, `npm run typecheck` | Static checks |
| `npm test` | Unit and component tests |
| `npm run test:e2e` | Builds, then runs browser tests under a subpath. Run `npx playwright install chromium` once first |
| `npm run check:links` | Requests every curriculum link and reports failures |

## Your data

Everything is saved in this browser's local storage, for this web address only. Clearing site data, using a private window or changing browser means starting empty.

- **Back up** in Settings. The app reminds you every two weeks by default.
- **Move to another device** by downloading a backup there and restoring it here. There is no automatic sync, and restoring replaces the data rather than merging it.
- Backup files are plain, unencrypted JSON and include journal text. Do not commit them to a public repository.
- Use one tab at a time. If another tab saves first, the older tab stops saving and asks to reload.
- The mentor section is a layout choice, not a lock. Anyone using this browser can edit it.

## Deploy to GitHub Pages

1. Create a GitHub repository and push the `main` branch.
2. In **Settings > Pages**, set **Source** to **GitHub Actions**.
3. Run the **Deploy** workflow, or push again.

The build uses relative paths and hash routes, so any repository name works. A public Pages site can be opened by anyone with the address, but progress stays in each visitor's own browser.

## Change the curriculum

Single changes are easiest in the app: open a week and choose **Edit week**. To change the defaults, edit `src/data/curriculum/`, then run `npm test`. Never change or reuse a task ID, because saved progress is attached to it. Increase `CURRICULUM_VERSION` in `src/store/schema.ts` when you publish content changes.

## Troubleshooting

- **"Your saved data could not be opened"**: nothing was deleted. Download the damaged copy, then restore the last good copy or a backup.
- **"This browser is blocking storage"**: leave private browsing, or allow site data.
- **Blank page after deploying**: check that the Pages source is GitHub Actions, not a branch.
- **A resource link is dead**: run `npm run check:links`, then update `src/data/resources.ts`.
