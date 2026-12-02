# Uttermost

A daily superlative trivia game. Static site: Vite + TypeScript, no backend.

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Start the dev server |
| `npm test` | Run unit tests (Vitest) |
| `npm run validate` | Check `/data` and print each prompt's top 3 answers |
| `npm run try -- <prompt-id> "<answer>" ...` | Run answers through the matcher and scorer |
| `npm run schedule [-- --days N --start YYYY-MM-DD --dry-run --rebuild-future]` | Append days to `data/schedule.json`. Never changes today or past days; `--rebuild-future` re-plans the days after today |
| `npm run build:countries [-- --write-prompts]` | Fetch UN member population and area from Wikipedia into `data/datasets/countries.json` |
| `npm run build:world-capitals [-- --write-prompts]` | Fetch capital coordinates from Wikipedia into `data/datasets/world_capitals.json` (needs access to en.wikipedia.org) |
| `npm run build` | Typecheck and build the static site into `dist/` |

## Layout

- `data/`: datasets, prompts, and the committed schedule. Values come from sources; don't edit them without one.
- `src/config.ts`: tier cutoffs, `promptsPerDay`, timings, fuzzy limits, and the shared-alias allowlist.
- `src/core/`: pure logic with no DOM access, shared by the app, the scripts, and the tests.
- `src/data/index.ts`: the only file that imports `/data`. Register new datasets here.
- `scripts/`: `validate` and `schedule`.
- `docs/build-prompt.md`: the original spec.

## Dev mode

Open `/?day=YYYY-MM-DD` to preview any scheduled day. It uses a separate save (`uttermost:dev`), so real stats are never touched. The banner has a "Reset preview" button.

## Deploying

Every push to `main` runs the tests and publishes the site to GitHub Pages (`.github/workflows/deploy.yml`); pull requests run the same checks without publishing. The site is at https://billyfernandez101.github.io/newwordgame/.


`npm run build` writes a static site to `dist/`. It uses relative asset paths, so it works from a domain root or a subfolder (GitHub Pages project sites included). Upload `dist/` to GitHub Pages, Netlify, or Vercel; there's no server or environment config.

## Design notes

- The reveal ladder is a surveyor's leveling rod: alternating red and white segments, the record at the top, hatched segments where answers are folded away, and a sighting marker that slides to your rung (skipped with `prefers-reduced-motion`).
- Light and dark mode follow the system setting. The tier-chart bar color was checked with a palette validator (chroma, lightness, ≥ 3:1 contrast) in both modes.
- Accessibility: axe-core reports no violations on any screen at 320px, 390px, 412px and 1280px widths in either mode; every control is at least 44px; messages and the verdict are announced via `aria-live`; focus is always visible.

## World capitals

`scripts/world-capitals/capitals.ts` lists which city counts as each country's capital (193 UN members, Vatican City, Palestine; countries with several capitals get one entry per capital, with the choices documented at the top of the file). `npm run build:world-capitals -- --write-prompts` reads each city's coordinates from its Wikipedia article, writes the dataset (with the article revision id per entity), and adds `wcap-north` / `wcap-south` as `verified: false`. The dataset is registered in `src/data/index.ts`. Both prompts stay out of the schedule until a human checks the `npm run validate` printout and sets `verified: true`. Ramallah is pending: its Wikipedia article has no coordinates yet (see `capitals.ts`).

## Retired prompts

A prompt with `"retired": true` stays in `data/prompts.json` (so past games still show it) but is never scheduled again. The 15 Census-region prompts (Northeast, Midwest, South, West) are retired in favor of prompts with no regional qualifier.
