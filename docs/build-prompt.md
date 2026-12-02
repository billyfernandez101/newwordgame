# Build Prompt: "Uttermost," a daily superlative trivia game (v2)

(Working title. Rename freely.)

## What you're building

A free, browser-based, solo daily trivia game. Each day, every player gets the same 5 prompts. Each prompt asks for an answer that is as extreme as possible on some measurable attribute, for example: "Name a US state capital as far north as you can [contiguous US only]." Every valid answer counts, but the closer your answer is to the record, the more points you score. After each answer, the player sees where it landed on a ladder of all valid answers, with the record at the top.

There is no backend. All prompts and answer data ship with the app as static JSON. Player progress and stats live in `localStorage`. It's fine that answers are visible in the page source; this is a casual game. The site should be deployable as a static site (GitHub Pages, Netlify, or Vercel).

Tech: Vite + TypeScript, no framework needed (React is fine if you prefer). Use Vitest for unit tests. The game must work well on both phone and laptop.

## Files provided with this prompt

Put these in `/data` unchanged. The values were checked against Wikipedia on 2026-12-01. Don't change a value without a source.

- `data/datasets/us_states.json`: 50 states with capital, capital latitude/longitude, capital elevation, capital population (2020 census), state total area, statehood date, and tags (`northeast`/`midwest`/`south`/`west` Census regions, `noncontiguous`, `original13`).
- `data/datasets/elements.json`: the 118 elements with atomic numbers.
- `data/datasets/us_presidents.json`: 45 presidents, each counted once, with age in days at first inauguration.
- `data/prompts.json`: 31 verified prompts plus shared near-miss lists. Each prompt lists its `expectedRecord` so the validator can catch data mistakes.

## Core loop

1. **Start screen.** Show today's date, the current streak, and a "Start" button. If today's game is already finished, show the results screen instead.
2. **Prompt.** Show the prompt with its rules in brackets. If the prompt has `rulesDetail` (for example, the list of states in a Census region), show it in a "Which states count?" expander. The input unlocks after a 3-second reading window.
3. **Timer.** The player has 20 seconds once the input unlocks.
   - When a prompt is first shown, store its deadline as a timestamp (`shownAt + 3s + 20s`). Never reset it. Reloading the page or switching tabs doesn't give extra time.
   - If the player returns after the deadline, the prompt scores 0 and goes straight to the reveal.
4. **Answering.** The player types an answer and presses Enter. What happens next follows "Answer matching" below.
   - A valid answer locks in immediately and the reveal appears.
   - An invalid answer shows a short message, and the player can keep trying with no penalty.
   - The clock keeps running while any confirm dialog or chooser is open. If time runs out with no valid answer, the prompt scores 0 and the reveal appears.
5. **Next prompt.** After the reveal, a "Next" button goes to the next prompt. After the 5th prompt, the button opens the results screen.

Save progress after every answer: the prompt index, each prompt's deadline, the answers, and the scores. A reload resumes exactly where the player left off.

A game belongs to the date it was started. If a player starts at 11:58 pm and finishes after midnight, it counts for the earlier date, and the new day's game is available right away.

## Scoring (rank-based)

Each prompt's valid answers (after filters) are sorted by the attribute in the prompt's direction. Rank 1 is the record. Ties share the best rank (standard competition ranking: 1, 2, 2, 4).

Let N be the number of valid answers and r be the answer's rank. Compute p = (r − 1) / (N − 1). Then:

- r = 1 → **100 points, "Record"**
- r ≤ 3 or p ≤ 0.05 → **80, "Podium"**
- p ≤ 0.20 → **50, "Top tier"**
- p ≤ 0.50 → **25, "Upper half"**
- otherwise → **10, "On the board"**
- no valid answer → **0**

The "r ≤ 3" floor matters for small answer sets. A Northeast prompt has only 9 answers, so without the floor, 2nd place would score as "Top tier."

Put the tier cutoffs and `promptsPerDay` (default 5) in one config file. The maximum score is `promptsPerDay × 100`.

## Answer matching

### Normalize

Normalize both player input and every name, alias, and near-miss:

1. Unicode NFD, then remove diacritics (Reykjavík → reykjavik).
2. Lowercase.
3. Convert "&" to " and ".
4. Turn periods, commas, apostrophes, and hyphens into spaces.
5. Collapse whitespace and trim.
6. Drop a leading "the ".

So "St. Paul" becomes "st paul", and "George H. W. Bush" becomes "george h w bush".

### Lookup order

Build each prompt's lookup over **every entity in the dataset**, not just the ones that pass the prompt's filter. Then check, in this order:

1. **Exact match to an entity's name or alias.**
   - The entity passes the filter → valid. Lock it in.
   - The entity is excluded by the filter → reject with the prompt's `excludedMessage`, for example "Juneau is outside the contiguous US." Without this step, a real answer that breaks the rules would get the confusing "Not a valid answer" message.
   - The input matches several entities (a shared alias like "george bush", or a surname in the dataset's `sharedSurnames` like "Roosevelt") → show a "Which one?" chooser with just those entities. Then treat the choice as an exact match.
2. **Exact match to a near-miss** in any of the prompt's `nearMissSets` → show that set's message, with `{answer}` replaced by the near-miss's canonical spelling.
3. **Fuzzy match.** Candidates are all entity names and aliases, plus near-misses. Only try fuzzy matching when all of these are true:
   - the input is at least 4 characters,
   - the candidate starts with the same letter,
   - the edit distance is ≤ 1 for candidates of 5 characters or fewer, and ≤ 2 for longer ones,
   - exactly one entity (or near-miss) is within range.

   If so, show "Did you mean Juneau?" with Yes and No buttons. Yes → treat it as an exact match of that candidate (step 1 or 2). No → back to the input. **Never auto-score a fuzzy match.**
4. **Anything else** → "Not a valid answer for this prompt."

No message may ever reveal a valid answer the player didn't type themselves. The "Did you mean…?" suggestion is fine because it comes from the player's own spelling.

The guard against Krillion-style autocorrect abuse (typing random names and letting autocorrect find high scorers) is the **tight fuzzy limits**: same first letter, minimum length, one candidate only. The confirm step only prevents wrong auto-scoring; it doesn't stop guessing on its own. Keep both.

### Answer input

Set `autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"` on the answer field. Phone autocorrect would otherwise "fix" answers like Pierre. Autofocus the field on desktop. On mobile, keep it visible above the keyboard.

## Per-prompt reveal

This is the payoff of the game, so make it feel good.

- Show a vertical ladder of valid answers with the record at the top, and highlight the player's answer with its formatted value and position, for example "Bismarck · 46.81° N · #2 of 48".
- Always show the record and the top 5 answers. Compress the middle of the ladder so a 118-answer list fits on a phone, and make sure the player's answer is always visible.
- Mark tied answers as "tied".
- One satisfying animation of the player's marker sliding to its spot is the right place for motion. Respect `prefers-reduced-motion`.

Value formats (the `format.type` field):

- `lat` → "47.04° N" (S for negative values)
- `lon` → "122.90° W" (E for positive values)
- `date` → "Aug 21, 1959"
- `number` → thousands separators, plus the optional `prefix` and `unit` fields
- `ageDays` → "42 years, 322 days" (compute from the president's birth and first inauguration dates in the dataset, not by dividing by 365)

## Results screen

- Total score, with each prompt's answer, tier, and record.
- A "Share result" button that copies text like this:
  ```
  Uttermost Dec 4, 2026: 360/500
  🥇🥈🟨⬜🥇
  ```
  Use 🥇 for Record, 🥈 for Podium, 🟨 for Top tier, 🟦 for Upper half, ⬜ for On the board, and ❌ for 0.
- Stats: games played, current streak, best streak, average score, best score, and a tier distribution chart.
- A countdown to the next local midnight.

### Streak rules

- The current streak is the number of consecutive completed dates ending **today or yesterday**. If today isn't played yet, still show yesterday's streak. Don't show 0 every morning.
- Missing a full day resets the streak.
- Do all date math on local calendar date strings (`YYYY-MM-DD`), never by subtracting millisecond timestamps. Daylight-saving changes cause off-by-one bugs otherwise.

## Daily schedule

Don't shuffle prompts at runtime. A runtime shuffle reshuffles every day, including today, whenever a prompt is added. Instead, write `npm run schedule` to append days to a committed `data/schedule.json` (`{ "2026-12-04": ["id", ...], ... }`). The app looks up today's date string there.

Scheduler rules:

- **Append-only.** Never change today or any past day.
- **Verified prompts only.**
- **No two prompts on the same day with the same dataset and attribute.** For example, two capital-latitude prompts can't share a day.
- **Spoiler order (computed automatically).** Prompt A spoils prompt B if they share dataset, attribute, and direction, and B's record appears in A's displayed top 5. B must then be scheduled before A. For example, the all-50 "farthest north capital" ladder shows Olympia at #2, which is the answer to the contiguous version. The validator should report any mutual spoilers as errors.
- **Spacing.** Prompts sharing dataset, attribute, and direction should be at least 7 days apart. If the bank is too small for that, relax the rule and print a warning.
- **Repeats.** No repeats until every verified prompt has been used. After that, a prompt can return only if 180+ days have passed since its last use.
- **Reporting.** Print how many days were added. Warn when fewer than 14 future days remain.

If today has no scheduled game, show "No game scheduled today" along with the player's stats.

I checked the current bank: the 31 verified prompts fill about 6 days at 5 per day.

## Data format

### Datasets

```json
{
  "id": "us_states",
  "fields": { "state": "State name", "capital": "Capital city" },
  "entities": [
    {
      "key": "AK",
      "names": { "state": "Alaska", "capital": "Juneau" },
      "aliases": { "state": [], "capital": [] },
      "values": { "capLat": 58.3, "capLon": -134.4161, "statehood": "1959-01-03" },
      "tags": ["west", "noncontiguous"]
    }
  ]
}
```

Notes:

- One dataset can answer in several fields. Capital prompts use `capital`; state prompts use `state`.
- Dates are ISO strings and compare as strings.
- Longitude is negative west of Greenwich, so "farthest west" is `direction: "min"` on `capLon`.
- `us_presidents.json` also has `sharedSurnames`, which triggers the chooser.

### Prompts

Each prompt has these fields:

- **Required:** `id`, `text`, `rules`, `dataset`, `answerField`, `attribute`, `direction` (`max`/`min`), `filter`, `nearMissSets`, `format`, `expectedRecord`, `validAnswers`, `verified`.
- **Optional:** `rulesDetail`, `excludedMessage`.

How `filter` works:

- `includeTags`: the entity must have at least one of these tags.
- `excludeTags`: the entity must have none of these tags.

`nearMissSets` refers to the shared lists at the top of `prompts.json`.

## Validation script (`npm run validate`)

For every prompt, check that:

- its dataset, field, and attribute exist,
- at least 8 answers pass the filter, and the count equals `validAnswers`,
- the computed record equals `expectedRecord` and is unique (no tie at rank 1),
- `rulesDetail` is present on any prompt filtered by region.

Across each dataset, check that:

- no near-miss normalizes to the same string as any entity name or alias,
- no two entities share a name or alias, except intentional shared aliases. List these, since they trigger the chooser.

Also report spoiler pairs (and fail on mutual ones). For each prompt, print the top 3 answers with values so a human can scan the output quickly.

## Growing the bank

Content is the real bottleneck: 5 prompts a day uses about 150 prompts a month.

- **New datasets.** Build `world_capitals.json`: the capitals of the 193 UN member states plus Vatican City and Palestine, with latitude. For countries with more than one capital (Bolivia, South Africa, and others), make each capital its own entity, tagged with the country, and note which ones you included.
  - `wcap-north`: "Name a national capital as far north as you can." Record: Reykjavík.
  - `wcap-south`: "Name a national capital as far south as you can." Record: Wellington.
  - Near-misses: Nuuk ("Greenland isn't an independent country."), Tórshavn ("The Faroe Islands aren't an independent country."), Stanley ("The Falklands aren't an independent country."), and Longyearbyen ("That isn't a national capital.").
- **Variants.** Region tags and filters can turn one dataset into many prompts. Any region prompt needs `rulesDetail` listing the states.
- **Verification.** Mark everything you add `verified: false`. Unverified prompts never enter the schedule until a human checks the validator's printout and flips the flag.
- **What makes a good prompt:**
  - a closed, complete answer set,
  - an obvious "pretty good" answer and a less-obvious record (Cheyenne edges out Denver for "farthest east Western capital"; Helena edges out Juneau for "smallest Western capital"),
  - wording with no loopholes,
  - no record that everyone gets (avoid prompts like "largest state" → Texas or Alaska).

## Visual direction

The core image is a **measuring ladder**: a vertical scale with the record pinned at the top and the player's answer sliding into place. Build the identity around that, like a record board or a measuring instrument, not a generic quiz app. Pick one clear "how far can you push it" theme (an altitude scale, a thermometer, or a survey rod) and spend the visual boldness on the reveal ladder. Keep the rest quiet.

Requirements:

- light and dark mode,
- visible keyboard focus,
- tap targets of at least 44px,
- messages announced via `aria-live`,
- `prefers-reduced-motion` respected.

## Copy

Keep it plain and short. Write "Not a valid answer for this prompt," not "Oops! 😅". Name buttons by what they do: "Start", "Next", "Share result". Error messages say what was wrong without apologizing.

## Storage

Use one versioned key (`uttermost:v1`) holding the game-in-progress, completed games keyed by date, and stats. Include a migration hook for future versions. Dev mode (`?day=YYYY-MM-DD`) previews any scheduled day using a separate key (`uttermost:dev`), so it never touches real stats.

## Out of scope for v1

No accounts, multiplayer, AI referee, ads, or archive of past days.

## Definition of done

- A full daily game plays start to finish on phone and laptop.
- Reloading mid-prompt keeps the original deadline. Returning after the deadline scores 0 for that prompt.
- Finishing locks the day; reopening shows results. Streaks and stats survive reloads and display correctly the morning after playing.
- `npm run validate` passes. `npm run schedule` has produced at least 6 days, and its output warns about the small bank.
- Unit tests cover:
  - normalization,
  - every branch of answer matching (valid, excluded, chooser, near-miss, fuzzy yes and no, invalid),
  - tier scoring, including ties and small sets,
  - streak calculation across a DST change,
  - the scheduler's no-shared-attribute and spoiler-order rules.
