# The plan setup wizard (first run and every new plan)

Started 2026-11-29 (PLAN.md B15). How a goal and the runner's answers become a profile is in `notes/plan-profile.md`;
this file is the wizard itself: its steps, the suggestion, the big goal, and what it shows from the engine.

## Plan setup redesigned: a wizard that explains itself (B15, 2026-11-29)

**Why.** The owner's first TestFlight friends said a new runner "might find it difficult to know what they're doing as it's not
totally clear what they need to do". Walking the old wizard as a newcomer found five causes: "Where are you at?" asked people to
label themselves with the card descriptions cut (to fit 375×812); nothing said why a question was asked or what an answer did;
a wrong label cost a lot silently (measured: a comeback runner as "Building the habit" got no harder session in the whole plan,
as "Regular runner" about 20 after Rebuild — his own November case); the engine knew things the wizard never showed (the
feasibility verdict, the earliest race date a full road needs); and it ended without saying what to do next. The plan, with
wording for every step and four worked runners, was approved by him on 2026-11-29 (five decisions, all "yes").

**The steps now** (`wizStepIds`): safety → you → today → lately (skipped for "Not yet") → level → fitness (by the level CHOSEN,
as before) → dream → goal → plan → schedule → summary, in six chapters (`WIZ_CHAPTERS`, `WIZ_STEP_CHAPTER`, the bar
`wizChapterBar`). Every step: the question in the hero, `wzWhy` ("Why we ask:"), answer cards with "Pick this if…" (`wzOpts`,
a `[data-set]` group), and `wzMeans` ("What this means for your plan"), filled from the engine.
- ⚠️ **"you" is in BOTH paths now** — it holds the age, which must be asked on every plan, before the level and the goal (the
  youth cap). Only the name and photo are first-run only. `test/manage-plan.test.ts` and `test/youth-limits.test.ts` were
  RESTATED for this, not relaxed: the steps are identical for a second plan; s_name appears only on a first run; s_age once.
- The comeback question moved from "Details" to "today" (it shapes where the plan starts); sex moved to "you"; hard days and
  mileage growth moved to "schedule" under a folded "Fine-tune", hard days now gated by `hardDialWhy` itself (one definition,
  as the profile form), after the days are chosen. The "details" and "volume" steps are gone; the weekly distance is asked in
  "lately" (30-minute runners) or on a regular/competitive fitness step otherwise.

**The suggestion** (`recommendLevel`, pure, `test/level-recommendation.test.ts`): the level cards' own words turned into
questions — can't run 20 min → new; ~20 → building; 30+ and coming back after ≥1 year of running → regular (decision 5);
30+ and the engine's own `classifyRunner` tier 4 (6+ runs, 3+ years, 64+ km) → competitive; 30+ and 3+ runs → regular; else
building. ⚠️ It is a SUGGESTION: on a first run no card is pre-selected, the runner taps one (no silent promotion, the 2026-08-25
ruling). `suggestedRunDays`: one more than they run now, inside the level's choices and a young runner's `maxRunDays`.

**The big goal** (`profile.ambition = { kind, dist, timeS, when, setIso }`, `wizAmbitionOf`) and the running answers
(`profile.intake`, `wizIntakeOf`) are kept by `draftFromForm` (whole-object rule) and seeded back for a second plan
(`seedSetupDraft`, wizard only). ⚠️ NEVER ENGINE INPUTS: `test/plan-wizard-redesign.test.ts` holds that `applyProfile` never
reads them and that every reader of `.ambition` is a wizard or display function (derived, not listed). `suggestNextGoal`: the
big goal itself when this level and age allow it, else the furthest allowed below; "Just getting started" always starts at 5K;
"fit" → no race (never 12–17). Applied when leaving the dream step only if the big goal or level CHANGED
(`wizApplyDreamSuggestion`, `draft.__sugKey`), so a runner's own later choice survives Back/Next.

**Engine facts shown, never estimated.** The earliest date = the engine's `fullFitsRaceMondayIso` from a road laid for a race a
year away (`wizEarliestRaceIso`; no road → nothing said, e.g. 12–17). The realism line = `out.plan.feasibility` of the plan the
wizard would build (road included), in the Plan screen's own pill and words; "Use X instead" only when unrealistic. Paces on
the fitness step = the plan's `paces.easy` / `paces.threshold`. A race at 10K/half/marathon reaches the engine as its 5 km
equivalent by `RC.riegelPredict` and is recorded `fitSrc: "predicted"` (`draftFromForm`, wizard only). The day cards are built
WITH the road `wizardFinish` would save (`pf.road = wizRoadFor(pf)`), which closed the recorded "cards ignore the road" bug.
Previews go through `wizPreviewPf(over)`: `WIZ_FIELD_OVERRIDE` answers fields not reached yet (read first by `wizFieldVal`,
typeof-guarded because tests lift it alone), and the suggested days stand in; both are restored in `finally`.
Results are memoised per exact answers (`wizMemo`, cleared by `startWizard`): each engine build is 10–30 ms on a Mac.

**Traps found on screen (each guarded).**
- ⚠️ Before `adoptPlan` snaps weeks to Mondays, the FIRST week's `startIso` is the start day itself while `dayOfWeek` counts
  from Monday: a Sunday start put Sunday's long run on the next Saturday in "Your first week". Count from
  `weekMondayOf(w.startIso)`.
- ⚠️ A 12–17 runner far from race day (no road) gets a block laid back from race day and EMPTY weeks before it, so the first
  seven days can hold nothing: the summary says when the first sessions are, with the engine's own note (Road Map
  `pc-youth-gap`). The week counts use `structuredWeeks` (with a road it equals the road's weeks).
- ⚠️ A regex in a runtime string lost its backslashes (single `\(` in app.ts): the guard caught "2027-02-15" leaking into a
  sentence. Double every backslash.
- ⚠️ A sandboxed guard (`test/profile-inputs.test.ts`) requires every `classifyRunner` call in the app to derive its training
  years: the elite sentence beside "Competitive" is `RC.TOP_TIER_NOTE`, exported from classification.ts, not a call.
- In the wizard every `[data-set]` tap now redraws the step (`bindSegButtons`), so its panel follows the answer; typed fields
  repaint only their help (`wizGoalInfoPaint`, `wizPaceMeansPaint`, `addEventListener` beside `bindTimeInput`).
- Light-mode contrast measured from computed colours: "Suggested for you" 4.24:1 and the old plan-card "Suggested" tag
  4.13:1 → both now `color-mix(accent 78%, ink)`. (A contrast script must read `color(srgb …)` values as 0–1.)

**Measured on the real builder, start Sun 29 Nov 2026** (the wizard's own numbers): Jo (41, can't run 20 min, big goal a half)
→ Just getting started, next goal 5K, earliest 20 Jun 2027, 3 runs a week, 30 weeks, biggest week 17 km, 17 harder sessions
from week 14; road Walk-run 1 5 → Walk-run 2 4 → Rebuild 4 → Base 5 → race block 12. Sam (38, 30+ min, calf injury, 1–2 runs,
3+ years, 15 km, ~25:00 5K guess, big goal sub-1:50 half) → Regular runner, 3 runs, half 16 May 1:52:00 "achievable", 25 weeks,
32 km, 21 harder sessions from week 5; Rebuild 4 → Base 5 → race block 16. Priya (27, 7+ runs, 110 km, 15:55) → Competitive,
marathon 25 Apr: 2:26 "ambitious", 2:29 "achievable"; 7 runs, 22 weeks, 135 km, 30 harder. Ella (15, ~20 min) → Building the
habit; offered 5K/10K/faster only; limits 10K, 5 runs, 12 km a run.

**For the clinical reviewer:** the "Why we ask" line on the health question, and the comeback "What this means"
(`wizReturnMeans`) — neither changes what the app does (Road Map `pc-wizard-clinical`). **His decisions:** `pc-beginner-5k-road`
(a complete beginner's full road to a 5K is ~30 weeks), `pc-comeback-longrun` (a comeback's first long run ignores the
longest recent run), `pc-youth-gap`.

## Later the same day: one spacing rhythm, and strength on/off (2026-11-29)

**His words**, with five screenshots: "some of the new wizard screens have sections where there isn't a consistent design or
gap in between sections. Remember this needs to be premium in design in all areas and this should be something that is always
considered." And: "there needs to be a clear option to turn off the strength training sessions as part of the plan. This needs
to be a clear toggle on and off at all times in the plan page and should be asked in the wizard." The premium rule is now a
standing instruction in CLAUDE.md.

**The rhythm.** Every step is `.wz-body` (a flex column, gap `--s4`) of `wzSec(...)` sections; a section after another gets a
hairline and `--s4` padding; inside a section everything is `--s3` apart and NOTHING keeps a margin of its own
(`.wz-sec:not(.wz-sec-raw) > * { margin: 0 }`) — that one rule is what stops a panel butting against the card above. A section's
own question is `wzSub(title, why)` or a `.q` whose label is styled as a title inside the wizard. The safety screener keeps its own
designed spacing (`wz-sec-raw`). The summary is its own stack (`--s5`). Measured on every step at 375×812: 16 between sections,
12 inside. ⚠️ Build new steps from `wzSec`; an ad-hoc margin is the defect the owner photographed. Guard:
`test/wizard-strength-and-rhythm.test.ts` (every step id, derived from `wizStepIds`, is built from sections).

**Strength.** One answer, as before: `profile.strengthDays` (0 = none; `draft.strength` in a form). The wizard's new step
`strength` (chapter "Your week", after "plan"): Yes/No (`strengthOn`, which only flips `draft.strength` in `bindSegButtons` and
remembers the count in `draft.strLast`), then "How many a week?" capped by `maxStrengthSessions` under 18. The Plan page:
`strengthToggleHtml()` in both kinds of plan header (only for a personalised profile — the example plan has none to change, and
saving one would end the first run), an `rm-switch` with role="switch"; `setStrengthOn(on)` is doSaveProfile's commit step for
step (applyProfile → undo snapshot → planMoment → adoptPlan → seedDone/restoreTicks/saveProfileStore → toastUndo). Off keeps the
count in `profile.strengthDaysLast` (carried by `draftFromForm`), so On brings it back. ⚠️ Measured on 48 plans and guarded on the
engine: strength off changes NO run — the strength day becomes a rest placeholder; mobility sessions stay. The toast says so.

## Times are scrolled to, not typed: the time wheel (owner, 2026-12-01)

*"for any screens where we are asking the user to input a predicted time, I want it to be as a scrollable window"* (with
Runna's H : M : S wheels as the picture). `timeWheelHtml(id, value, o)` + `bindTimeWheels` (near the top of the runtime
script, beside `bindTimeInput`) now draw: the wizard's recent/guessed race time (`s_rectime`), target (`s_target`, both
the required and the optional goal card), dream time (`s_ambtime`), easy pace (`s_easypace`, two wheels, 2–15 min), and
the plan form's `s_rectime`, `s_easypace`, `s_2km`. The pace calculator's three boxes and the PB/"Add a run" selects
(already the platform's own picker) are unchanged.
- ⚠️ **The field is still an input with its OLD ID, now `type="hidden"`**, and the wheels write "m:ss"/"h:mm:ss" into it and
  dispatch `input` and `change`. So `wizFieldVal`, `captureSetupFields`, `draftFromForm`, every validator and the repaint
  listeners read exactly what they read when the runner typed. `bindTimeInput` skips a hidden field.
- **Required** wheels start on a real value and hold it (the stored answer, else the field's example; the target starts on
  `goalWheelStart` = the time the plan would aim at anyway via `wizTargetFallback`), with a sentence saying it in words
  ("I can run a 5K in 25:30"). **Optional** wheels start BLANK behind "Add …" and can be removed (absent stays absent). A
  wheel at nothing writes "" (never "0:00"), so a required step still asks. An untouched fitness wheel FOLLOWS the
  distance (`wizRecTimeVal`, `draft.__recAuto`); a time the runner scrolled to stays.
- ⚠️ **A wheel built hidden is placed when it is shown** (ResizeObserver per wheel, re-placed on each show — a hidden scroller
  has no height and loses its scrollTop), and ⚠️ **a wheel inserted AFTER `wire()` is wired by a MutationObserver**
  (`twWatch`): the plan form fills its goal section in a second pass (`gb.innerHTML = goalCardInner(...)`), and that
  target wheel showed its value and ignored every scroll until this. Placing the wheels fires scroll events; inside the
  300 ms quiet window they only move the highlight, and a runner's scroll commits 120 ms after it settles.
- ⚠️ **The regex lost its backslashes on the way in** (written from a Python patch with `\\d` in a normal string, so app.ts
  got `\d` and the template literal ate it): `twParse("25:00")` returned null and every required wheel started at 0:00.
  The new test caught it on its first run. Write runtime regexes into app.ts with `\\d`, and from Python use raw strings.
- Seen at 375×812, dark and light: the wizard fitness step (scroll 25 → 30 min changed the field, the sentence and
  aria-valuenow), the dream step's Add, the goal step, the profile form's goal card. `test/time-wheel.test.ts` (driven
  parser/formatter/markup, every field derived as a wheel and never a text box, the wiring, the follow-the-distance rule);
  four goal-card lifts (`plan-adapts`, `road-norace-app`, `youth-limits`, and `fuelling-guide`'s landmark) now carry it.

## Find your race: a searchable race list, and the plan named after the race (owner, 2026-12-01)

*"when it asks if they're training for a race, I want the app to pull up a list of all the races from a source and for the
user to be able to search for their race … This is what the training plan will then be called"* (Runna's race search as the
picture). In the wizard's goal step AND the plan form's goal card ("Manage plan" → your goal).
- ⚠️ **THE SOURCE IS OUR OWN CHECKED LIST.** No free public race API exists for UK road races (runABC, Find a Race, Let's Do
  This keep theirs private; RunDida covers ~300 marathons only). `tools/race-directory.json` is the source of truth: **261
  races** (180 UK — 36 in the North East, Hartlepool Half 23 May 2027 among them — and 81 international), each with the
  organiser's page that states its date (`src`); compiled 2026-12-01 by two research passes that re-fetched every page. A race
  whose next date was not published was LEFT OUT, never guessed (lists in the research: Abingdon, Redcar Half, Darlington
  10K, Athens, Paris (site refused), …). `node tools/build-race-directory.mjs` validates (real dates, a source, not past,
  2-letter country, one of four distances) and writes `src/plan/race-directory.ts` (no `src`; bundled into RC, so it
  reaches the phone over the air with the web layer and no search leaves the phone). **It needs refreshing as races publish
  2027–28 dates** — re-check the same `src` pages.
- `src/plan/races.ts`: `searchRaces` (every typed word must START a word of the name, town, region, country name or a
  distance word; names starting with the query first, then soonest), `racePlanName` ("… Plan", a trailing "(Sunday)"-style
  note in brackets left off), `raceFlag`, `raceCountryName`, `raceId` (slug of name + distance + date).
- **On screen:** `goalCardInner` stays the plain builder the guards lift — it only emits `<!--rf-->` after the race question
  and marks the distance and date questions `rf-field`; **`goalCardWithFinder` is what the three screens draw** (viewSetup,
  refreshGoalBlock, the wizard's goal step). Search box = the help search's own `.sup-search`; distance chips (short words,
  one line at 375); results repaint only `#rfList` on input (never the step); only the distances the card offers (level and
  age) are searched. A pick fills `s_dist` and `s_date` (hidden by `rf-hide` while the race is chosen), writes the hidden
  `s_raceevent` (JSON), and redraws; "Change race" clears it. Listeners are delegated on `document`, added once
  (`wireRaceFinder`), because the plan form rebuilds the card after `wire()`.
- **Saved** as `profile.raceEvent` (`draftFromForm` → `raceEventFor`: only while the goal is still that race's distance and
  date, null with no race) and kept by stored plans (`PLAN_PROF_FIELDS`). **Named:** `planName` (Your plans, the queue, the
  rename sheet's default) and the Plan screen's header (`planHeadHtml`: the race's plan name, the distance · time moved to
  the line below).
- ⚠️ **Three traps found on screen, all fixed and guarded:** (1) picking a race at another distance kept the old target (a
  half's 1:57:18 on a marathon) — `racePick` clears a target set for another distance, and an untouched target wheel follows
  the distance (`goalWheelStart` records `draft.__tgtAuto`; `wizGoalTarget`); (2) **`restoreSetupFields` puts the captured
  answers back after every render**, which silently undid both "follow the distance" rules in the real flow while their unit
  tests passed — the builders now move the captured value too; (3) the goal's help is built before the new card exists, so
  after a pick it judged the cleared target ("Set a target time…") — `raceFinderRedraw` repaints it (`wizGoalInfoPaint`).
  Also: `goalWheelStart` derives the start itself (`wiz5kEquivalent` → `derivedGoalS`) because `wizTargetFallback` stands
  down whenever any time is on screen; a wheel's sentence is re-said from its field whenever it is placed.
- ⚠️ A guard (`onboarding-wizard`) finds render()'s wizard branch by the FIRST `if (state.screen === "wizard") {` in the
  build — new code must not use that exact text (`raceFinderRedraw` uses `const inWizard = …`).
- Tests: `test/race-search.test.ts` (the search, names, every directory row well-formed, the shipped list = the sourced list),
  `test/race-finder-app.test.ts` (results from the real directory with real pick ids, distance limits, the chosen card, the
  wiring, save-only-while-matching, the name). Five draftFromForm lifts now carry `raceEventFor`/`raceEventOf`.

## ✅ R2 — FIND YOUR RACE, ITS OWN PAGE (Track R, built 2026-12-03)

**The owner's ask** (PLAN.md Track R, from his recording of Runna's journey): the wizard's race question "should be its own
page: popular races first, then a search bar", with a confirm before the race is used and "Don't see your race? Add it
yourself". R1's rulings stand under it: race day never moves while a race from the list is chosen; a typed date is the
runner's to move ("No, list races only").

**The steps now** (`wizStepIds`): … dream → **aim** → **race** → goal → plan …, all in chapter 4 (`WIZ_STEP_CHAPTER`).
- **aim — "What is this plan for?"** The old "Are you training for a race?" (`draft.goalkind`), as two `wzOpts` cards. Only
  for an adult (`goalKindAsked()`, unchanged). ⚠️ Nothing is lit until the runner taps, or their big goal suggested it on
  the page before (`wizApplyDreamSuggestion`); with neither, `wizStepError("aim")` waits ("Not sure yet" is the one path).
- **race — "Find your race".** Only when the plan is for a race (`!goalNoRaceNow()`). So: an adult's race = dream, aim,
  race, goal; an adult with no race = dream, aim, goal; **a 12–17 runner = dream, race, goal** (never asked, never a plan
  with no race). Both steps come AFTER aim in the list, so an answer changed on aim never moves the page you are on.
- **goal** — the target; the distance and date only when no race was picked. ⚠️ `goalCardInner` NO LONGER ASKS THE KIND
  (`cur.askKind` is gone; `cur.setup` only stops the no-race card saying "start a new plan in plan setup" inside plan setup).
- ⚠️ **Five guards lift `wizStepIds` alone** (plan-wizard-redesign, youth-limits, manage-plan, wizard-safety,
  wizard-strength-and-rhythm). It now calls `goalKindAsked()` and `goalNoRaceNow()`, so each harness answers them for the
  three plans there are (`KINDS`: adult race, adult no race, 12–17) and sweeps all three — which is what puts `aim` and
  `race` under the chapter, "Why we ask" and one-spacing-rhythm guards. `test/race-page.test.ts` runs the step list with
  the REAL two functions and real ages.

**The popular flag.** `"popular": true` on a row of `tools/race-directory.json` → `node tools/build-race-directory.mjs` (it
refuses anything but `true`, and writes the key only where it is set) → `RaceEntry.popular` → `searchRaces(dir, "", …)` lists
the flagged races first, each group soonest first. ⚠️ A typed search is NEVER reordered by the flag (the runner asked for a
name). ⚠️ A FLAG ONLY: no popularity figure exists, and the guard fails by name on any new key in a row (decision 2 of the
track). **58 flagged on 2026-12-03, hand-picked by Claude, the owner's to edit** — the UK's biggest and the North East's
main ones: 25 halves (Great North Run, Hartlepool, Sunderland City, Middlesbrough, Darlington, Newcastle, Newcastle-Gateshead,
London Landmarks, The Big Half, Royal Parks, Hackney, Cardiff, Great Scottish Run, Manchester, Great Manchester Run, Great
Birmingham Run, Great Bristol Run, Bath, Reading, Brighton, Edinburgh, Leeds, Sheffield, Cambridge, Oxford), 16 10Ks (Great
North 10K, Sunderland City, Middlesbrough, Durham City, Newcastle-Gateshead, Great Manchester Run, Vitality London 10,000,
London 10K, London Winter Run, Leeds Abbey Dash, Leeds, York, Great Scottish Run, Great Bristol Run, Great Birmingham Run,
Cardiff), 11 marathons (London ×2 days, Manchester, Brighton, Edinburgh, Yorkshire, Rob Burrow Leeds, Belfast City, Loch
Ness, Chester, Newcastle-Gateshead) and 6 5Ks (Great North 5K, Sunderland City, Durham City, Ali Brownlee, Great South,
Edinburgh Marathon Festival). To change it: add or remove the one line `"popular": true,` on a race, run the builder.

**The list on screen** (`raceResultsHtml`, `raceRowsHtml`):
- Nothing typed → `Popular races` + rows (`RACE_POPULAR_FIRST = { page: 6, card: 3 }`) + "Show more popular races"
  (`data-rfmore`, `RACE_FINDER.more`, repaints `#rfList` only) when there are more.
- ⚠️ NEVER A BLANK BOX: no popular race ahead at these distances → the soonest races under `Coming up`; none at all → one
  sentence naming the way out. A 12–14 year old is offered 5K only (6 popular 5Ks; the last is 16 Oct 2027, the last 5K of
  any kind 14 Nov 2027 — the directory needs its 2027–28 refresh before then, as its own chapter above already says).
- The way out is named where it IS: "Tap ‘Add it yourself’ below." on the race page, "Choose your distance and date below
  instead." in the goal card. `RACE_FINDER.page` remembers which, set by `raceFinderHtml` every time the finder is drawn.
- **From tomorrow** (`raceFromIso`): a race being run today used to be offered, and the goal's own checks refuse today's
  date — with the date box hidden behind the chosen race, a dead end.
- The distance chips are drawn only when there is more than one distance (a 13-year-old saw "All · 5K").

**The race page** = `raceFinderHtml({ raceEvent: wizRaceChosen(), page: true }, raceFinderDists())` inside `wzSec`: no label
(the hero is the title), the search (`.sup-search`), the chips, the list, then `.rf-manual` — "Don't see your race?" + **Add
it yourself** (`data-rfmanual` → `raceManualGo`: clears any race picked earlier, sets `draft.raceManual = "1"`, moves on).
A race already chosen (the runner came Back) stands in the list's place with "Change race", as on the goal card.
`wizStepError("race")`: a chosen race, or Add it yourself — because the next page is different for each.

**The confirm sheet** (`openRaceConfirm` → `raceConfirmHtml`; `data-rfconfirm` → `raceConfirm`; `data-rfcancel`): the race's
name, date, place, distance, time to go (`raceAwayLabel`: days under a fortnight, then "24 weeks and 3 days"), "Your plan
will be called … Plan", **Train for this race** (the one primary button), "Not this one". Opening it writes nothing;
`raceConfirm` = `closeSheet()` → `racePick(id)` (still the ONE function that writes a race into the draft) → `wizAdvance()`.
- ⚠️ **ONLY IN THE WIZARD** (the delegated listener in `wireRaceFinder` decides by `state.screen`). In the goal editor a
  pick still lands at once: the editor IS a sheet, a second sheet would replace it and `dropSheetForm` would drop its form;
  the card that replaces the search is the read-back there, and the save has its preview (R1).
- ⚠️ Nothing about the PLAN is promised on the sheet (no weeks of training, no verdict): the goal page says what the
  engine makes of the date and the target. Guarded.
- `wizRaceChosen()` is the one answer to "is a race chosen in setup": the draft's race, while the goal is still its
  distance and date AND it is a distance this runner may choose (a level or age changed on an earlier page takes it away,
  and the race page then asks again). The race page, its check, the goal's date help and the suggestion all ask it.

**The goal page in setup** (`cur.setup`, `cur.racePage` on the wizard's `goalCardWithFinder` call and in `refreshGoalBlock`):
with a race chosen it shows the chosen card (the hidden `s_raceevent` inside it, the distance and date kept in the page
under `rf-hide` for the save) and the target; with none, the distance, target and date and NO search (`<!--rf-->` → "").
- **"Change race" there goes BACK to the race page** (`raceClear` → `raceFinderRedraw(true)` sets `state.wizStep` to the
  race step). Redrawn in place, the page would have quietly become "add it yourself".
- ⚠️ **Found and fixed — race day was on offer:** `wizEarliestHtml` drew "Use ‹another date›" under a chosen race, whose
  date box is hidden. One tap moved the plan off race day and dropped the race's name without a word (against "A race day
  should never change"). With a list race it now says only what the engine's road makes of the race's own day ("far
  enough ahead for the full road" / "the full road would run to …, so you'll be offered a shorter race block") and offers
  nothing. A date the runner typed keeps its button (his answer: list races only).
- ⚠️ **Found and fixed — the help ignored the wheel:** the goal's help is built WITH the page, before its fields exist, so
  on arrival it said "Set a target time and pick a date…" beside a wheel already standing on one. A pick on the page used
  to repaint it; the pick is on the page before now, so `wireWizard` calls `wizGoalInfoPaint()` on every arrival (one box
  written, never a render — it cannot loop).
- **A pick beats the suggestion** (`wizApplyDreamSuggestion`): the suggested distance is not written over a chosen race's
  (Back to the big goal, change it, Next used to drop the race). The suggestion still sets `goalkind`, and the race stays
  in the draft for a runner who taps back to "a race".

**The goal editor** (Profile › Goal; `viewSetup`, `refreshGoalBlock`): the same finder in the card, opening on THREE popular
races so the distance and date below stay within reach; no confirm sheet; "Don't see your race? Choose the distance and
date below." unchanged.

**`tools/screen-shots.mjs`** (R2 item 1; every later stage uses it): any screen at 375×812, light AND dark, headless Chrome
through `openBrowser()`. `--list`, scene names, `--all`, `--scenes file.mjs` (a stage's own scenes), or `--seed`/`--js`/
`--name` for a one-off; `--date YYYY-MM-DD` freezes the page's clock; `--full` for the whole scrolled page. It serves
`docs/index.html` itself on a port the system picks (no stale server, no stored practice profile), seeds localStorage on a
blank page of the same origin BEFORE the app first loads (theme, every tour seen, the guide seen, then the scene's runner:
`new`, `sam`, or `profileSeed({…})`), and says beside each picture if the page is wider than the screen. `wizardAt(step,
who, extra)` drives plan setup to a step by NAME with a first run's answers (`adult`, `youth13`); the browser guard imports
it. Output goes to `screen-shots/` (ignored by git). ⚠️ Never while `npm run verify` runs.

**Traps found on the way.**
- ⚠️ `restoreSetupFields` refills a BLANK field from `draft.__f` after every render, so a hidden `s_raceevent` drawn empty
  does not clear a stale race: clear it in `draft.__f` where the runner sets it aside (`raceManualGo`, `raceClear`).
- ⚠️ A search input's `clientWidth` in Chrome came back WITHOUT its padding (247 for a 331px box with 82px of padding):
  measure room for text from the box's own width less borders and padding. The old hint ("Search races by name, town or
  country", ~300px at 17px) was cut off mid-word in a 247px space; it is "Race name, town or country" now, and measured.
- ⚠️ In a `new Function` sandbox a lifted function DECLARATION shadows a stand-in of the same name passed in as an argument:
  do not both lift and stub a name (`timeWheelHtml` was drawn for real, and wanted `WIZ_REC_EG`).
- The chips (`.seg.rf-seg`) wrapped to two lines inside the goal editor's card (303px): they have their own no-wrap rule now.
- `.rc-facts` sits on the sheet's own `--surface`, so it is `--surface-2`; the sheet is one flex column on `--s4` with no
  margins of its own (`.rc-sheet > * { margin: 0 }`), `.primary`'s 16px top margin included.

**Found, NOT fixed (Road Map `pc-close-race-weeks`, older than this work):** for a race under about four weeks away the
engine lays its shortest block back from race day, so its first weeks are already past — and the wizard's "runs a week"
cards and summary count the block (`structuredWeeks`): Darlington Half, 3 days off, reads "4 weeks · biggest week 30 km".
The goal page calls the target "unrealistic" and the sheet says "3 days", so it is not silent; the count is wrong. The
same happens with a typed date. **And seen in the tool's first picture (Road Map `pc-today-greeting-gap`):** on Today the
"Hi, ‹name›" line sits about 6px under the "Getting back on track" card.

**Tests.** `test/race-page.test.ts` (new, 16): the engine's order (popular first for an EMPTY search only); the flag is the
checked list's, a row's keys held by name (no figure can be added), the builder's refusal; **the popular list never empty**
for every allowed-distance set (derived: `GOAL_BY_STATUS` × ages 12–40) × every chip × page and card, on the directory's own
day; the stand-ins once the popular races have gone (dates derived from the directory); tomorrow onwards; the step list with
the REAL two questions and real ages; each page's check; the aim page; the race page (an adult, a 13-year-old, a chosen
race, a race the level took away); the sheet (its time to go worked out from the two dates, not the app's arithmetic);
every `data-rf…` button any state draws has a listener (derived from the drawn markup), and the real delegated listener
driven on a recording document; Train for this race / Not this one / Add it yourself on the real functions; a pick beats
the suggestion; the goal page and the goal editor; no date move under a list race; Change race goes back.
`test/race-page-browser.test.ts` (new, 4; headless Chrome at 375×812, the clock frozen two days after the directory's day,
the race DERIVED from the directory so a refreshed list does not strand it): every step of setup fits 375 wide for an
adult's race, a plan with no race and a 13-year-old; a new runner from the welcome's own button through aim → popular list
→ search → sheet → goal → Start my plan, ending on `profile.raceEvent` and the Plan page's heading; the goal editor (three
rows, one-line chips, a pick with no sheet, closed without saving keeps the race — R1's rule); a 13-year-old's page.
Restated, not relaxed: `plan-wizard-redesign` (the step pairs end at the NEXT branch; `KINDS`), `youth-limits` (the age
comes before aim and race too), `manage-plan`, `wizard-safety`, `wizard-strength-and-rhythm` (`KINDS`, which puts aim and
race under the rhythm guard), `race-finder-app` (nothing typed = popular; the card's placeholder; the race page as a
drawer of the finder), `race-kept` (harness lists), `road-norace-app` (the card never asks the kind).
**56 of 56 re-breaks caught** against the final code (files copied aside and copied back, never `git checkout`; the
runner refuses an anchor that is not unique and a re-break that does not build).
`npm run verify`: "verify OK · build 0 · voices clean · 3 blocks · tsc 1 pinned · tests 2433/0 ×3 tz · audits ok · 8m14s".
Seen at 375×812 in light and dark with the new tool: the aim page, the popular list, typed "hart", no match, the confirm
sheet, a 13-year-old's list, the goal page with the race on it, and the goal editor.
**Pushed 2026-12-03 (`9b9586d`, Pages deployed) and confirmed by the owner on his phone the same day: "It looks good".**
**The two found problems wait, by his word (2026-12-03, asked with both on screen): "Leave the two small things for later."**
Do not re-ask; they stay on the Road Map (`pc-close-race-weeks`, `pc-today-greeting-gap`) until he raises them.

## ✅ R4 — A PARKRUN AS A RACE (Track R, built 2026-12-03)

**The owner's ask** (PLAN.md Track R, from planning): "a parkrun is one Saturday he picks", and he wants "a built-in UK
parkrun list". PLAN.md R4: the finder gains "A parkrun" — which parkrun, then which Saturday — saved as
`{ kind: "parkrun", name: "Hartlepool parkrun", dist: "5k", date }`, the plan called "Hartlepool parkrun Plan"; a 5K main race
at every age from 12; an extra race inside a longer plan; no room in a 5K plan, said plainly with the checkpoint test; the
list only from a lawful source; "parkrun" in lower case, no logo, one line that Inte-Run is not affiliated.

**The engine piece** (`src/plan/parkruns.ts`, pure, exported through `web/entry.ts`): `parkrunName(typed)` ("hartlepool" →
"Hartlepool parkrun": the word parkrun / parkruns / park run taken out wherever it was and added back in lower case,
capitals put on a place typed all in one case, anything else kept as typed, the place held to `PARKRUN_PLACE_MAX` = 40,
"" when no place is left; idempotent), `parkrunEvent(name, date)` (null unless a named parkrun on a real Saturday),
`isParkrunEvent`, `isSaturday`, `saturdaysFrom(from, to, n)` (itself if a Saturday; `to` inclusive, "" = no end),
`saturdayOnOrBefore`, `mentionsParkrun(q)` ("parkrun", "park run", or its start from FIVE letters — "park" alone is not
enough: "Hyde Park 10K" is a race), `parkrunPlaceTyped(q)`, and `searchParkruns(dir, q)` (the race search's rule: every
typed word starts a word of the name, town or region; "parkrun" is not a search word; names starting with it first, then
A to Z; nothing typed lists nothing).

**⚠️⚠️ THE BUILT-IN UK LIST SHIPS EMPTY, ON PURPOSE.** parkrun's site blocks automated collection and gives data access by
application, so nothing was taken from it. `tools/parkrun-directory.json` (`asOf`, `permission`, `events`) →
`node tools/build-parkrun-directory.mjs` (`--check`; `--src`/`--out` for another file) → `src/plan/parkrun-directory.ts`
(`PARKRUN_DIRECTORY`, `PARKRUN_DIRECTORY_AS_OF`). The builder REFUSES any rows without `asOf` (a real day) and `permission`
(who said yes and when, or the official feed), a name not ending in lower-case " parkrun", a row with no town, any key
but name / town / region, and a name listed twice. **The app searches the list only while it has rows** — it switches
itself on with no code change. A late-2025 report (a change.org petition update) says parkrun now gives official API access
by application, with approval criteria; planning could not confirm their terms. **His part: send `PARKRUN-REQUEST.md`**
(written 2026-12-03, Road Map `pc-parkrun-permission`); on a yes, fill the JSON from the source they name and run the builder.

**On screen — one finder, three shapes, as R3 left it** (`raceFinderHtml`; the wrapper now carries `data-rfshape` = `page` /
`card` / `b`):
- **The row.** `parkrunRowsFor(q, dist, dists, bw)` → `{ html, said }`, called by `raceResultsHtml` and `bRaceResultsHtml`.
  Nothing typed: **"A parkrun"** (`parkrunRowHtml("")`, a 5 badge, "A Saturday you pick · 5K", "Choose your parkrun and the
  Saturday") FIRST, above "Popular races" / "Coming up" / the no-race note — only where a 5K may be chosen (`dists`), the
  chip is All or 5K, and a Saturday fits (`parkrunSats(bw, 1)`; in Add a race, inside the window). So a 12–14 year old whose
  5K list has run dry still has a 5K to pick. Typed and naming a parkrun ("hartlepool parkrun", "hartlepool parkr"): that
  parkrun's row first, the races matching after it, and NO "No race in our list matches" (`said`). Typed otherwise: the race
  list as before, then any matches from the built-in list (none while it is empty).
- **The panel** (`RACE_FINDER.pr = { shape, name, date, err }` while open, else null — a question in flight, never stored;
  `parkrunOpen(name, shape)` from the row, drawn only in the shape it was opened in, so a race-page panel never appears in
  the goal card or Add a race): "All races" (`data-prback`), **Which parkrun?** (`#prName`, text, the list's matches under
  it in `#prList` once there is a list), **Which Saturday?** (`parkrunSatsHtml`: the next eight as a 4×2 grid of the pause
  sheet's `.po-day` chips, `data-prsat`), "Another Saturday" (`#prDate`, `type=date`, `min` = the first Saturday, `step="7"`,
  `max` = the window's last Saturday in Add a race only), the refusal (`#prErr`), the read-back (`#prSum`: the parkrun's row
  exactly as it will be saved — no place line, the app knows none — the time to go, "Your plan will be called … Plan" for the
  main race, and ONE button: **Train for this parkrun** on the race page, **Use this parkrun** in the goal card and Add a
  race, `data-pruse`), then "Inte-Run is not affiliated with parkrun." under a hairline.
- **The date box refuses rather than snaps** (`parkrunDateChange`): "Sun 7 Mar 2027 is not a Saturday. Pick a Saturday." ·
  "Pick a Saturday from ‹first› on." · in Add a race, "That is too close to your half marathon: pick a Saturday up to
  ‹last›." — and the choice already made stands. A chip clears the box.
- ⚠️ **TYPING REPAINTS THE PANEL'S PARTS, NEVER THE BOX** (`parkrunPaint`: the chips, the refusal, the read-back, the matches).
  The delegated listeners in `wireRaceFinder` (added once, on the document) now also take `input` on `#prName`, a NEW
  `change` listener for `#prDate`, and clicks on `data-rfparkrun`, `data-prback`, `data-prsat`, `data-prname`, `data-pruse`.
  Which finder a tap is in is read from the DOM (`data-rfshape`, `data-rfb`), as R3's rule is.

**Where it goes** (`parkrunUse(inB)`, which returns "" or what is missing: "Type the name of your parkrun." / "Pick the
Saturday of your parkrun."):
- **The main race → `racePick(ev)`** — still the one writer of a race into the draft. It now takes a parkrun object as well
  as a directory id, and REMAKES it through `RC.parkrunEvent` (a forged Sunday or a nameless one is refused). It writes
  `s_dist` = 5k, `s_date` = the Saturday and `s_raceevent`, clears a target set for another distance (as for any race), and
  in plan setup `wizAdvance()` follows. **Next on the race page takes a finished panel too** (`wizNext`, before the page's own
  check; an unfinished one shows its reason as `state.wizErr`). Everything after is R1/R2's, unchanged: `raceEventOf`
  accepts the shape, `raceEventFor` keeps it while the goal is its 5K and Saturday, **`raceDayFixed` holds its day** (a parkrun
  is a named race; the runner moves it by changing the race — his R1 ruling), `racePlanName` names the plan, `wizRaceChosen`,
  the goal page's chosen card and "Race day is …" line, Change race (which now also closes a panel).
- **A smaller race → Add a race's `RACE_DRAFT = { distance: "5k", dateIso, event }`** — R3's "race from the list" state: its
  card, "What this does to your plan" naming it ("Week 9: Albert parkrun on 20 Mar, with one sharp session before it"), Add
  this race, the toast, Planned breaks, `sessionTitleShown`. ⚠️ Display only, as R3's: the engine gets `{ distance, dateIso }`
  (measured: byte-identical weeks to an unnamed 5K on that day) and no stored title is renamed.
- **A 5K plan has no room** (`bRaceWindow()` is null: the engine takes only races shorter than the goal). The no-room sheet
  adds `parkrunNoRoomHtml()`: "**A parkrun?** A parkrun is a 5K, the same distance as your race, so this plan has no room for
  one as a race of its own." and, where it is true, "It already has a place for one: your next checkpoint is the week of
  ‹Mon›, and a parkrun can be its test run[ once your longest run is about 4.5 km]." (`parkrunTestAhead()`: the road's next
  checkpoint — the last week of a block, never the last block, whose end is race day; not one already answered — only where
  `RC.blockTestsFor` can offer a parkrun at all: never "Just getting started" or back from injury; gated as the checkpoint is,
  by `roadTestOffer`). A plan with no road is told the first sentence only. PLAN.md assumed every 5K plan offers a parkrun at
  its checkpoints; it does not, so the pointer is derived rather than promised.

**Wording.** "parkrun" is lower case everywhere, so no sentence starts with it; it is never put in `.rf-h` (the list's heading
is `text-transform: uppercase`); no image. ⚠️ `.q label` (12.5px, `--ink-soft`) out-ranks a class on a label: the panel's
question style is `.pr-q .pr-l`. The app's date boxes stop at 230px (`input.sel[type="date"]`); the panel's takes its width.

**Tests.** `test/parkrun-race.test.ts` (new, 10): **the engine** — a 5K main race on a Saturday (three Saturdays × ages 12, 13,
15, 17, 40 × 3–5 days: one race, on the Saturday, nothing after it, nothing hard the day before); a parkrun inside a half plan
(first, middle and last Saturday of the window: a 5K race on it marked as the B-race's, no run the day after, nothing hard the
day before, the half still on its day and its race week byte-identical; in the taper nothing changes); a 5K plan's window
has no 5K and a second 5K changes nothing — then the name, the Saturdays (400 days swept against the calendar), the shape, the
search words, the list shipped empty and `--check`, the builder's eight refusals on a throwaway file, and the search the day
it has rows. `test/parkrun-app.test.ts` (new, 11), lifted from the build: the row in every shape and chip, a named search, the
list switching on (a fixture), the panel, the date box, the main race through the REAL `racePick` / `raceEventFor` /
`raceDayFixed` (and a 13-year-old), the refusals, a parkrun in a half plan through the REAL engine and R3's sheet, a 5K plan's
no-room with the checkpoint pointer (the real `returnKind` — a stand-in is shadowed by the lifted function), every control
wired and the real listeners driven, and the lower-case sweep (string literals, `.rf-h`, CSS, no image).
`test/parkrun-browser.test.ts` (new, 1; R2's harness): a new runner's real taps and typing at 375×812 — the row, the panel,
Next refused, the box never rebuilt, a Sunday refused, a chip, the read-back, Train for this parkrun, the goal page, Start my
plan → `profile.raceEvent` the parkrun, `raceDayFixed`, the race on the Saturday in RAW, "Hartlepool parkrun Plan" on the Plan
page — then the same plan's Add a race (no room); every state fits 375 wide and every word "parkrun" on screen is drawn with
`text-transform: none`. Restated for the new markup (not relaxed): `race-page` (the parkrun row first exactly where a 5K is
on offer; the dry list still offers it), `race-finder-app`, `b-race-app`, `race-kept` (harness lists: `parkrunSats`,
`parkrunRowsFor`, `parkrunRowHtml`, and in b-race-app `parkrunNoRoomHtml`, `parkrunTestAhead` — a lifted function calls them).
`tools/screen-shots.mjs`: eight `parkrun-*` scenes (panel, filled, goal, typed, addrace-panel, addrace-chosen, 5k-noroom,
5k-checkpoint); seen at 375×812 in light and dark, `--date 2027-03-07`.
**52 of 52 re-breaks caught** against the final code (files copied aside and copied back, never `git checkout`; the runner
refuses an anchor that is not unique and a re-break that does not build). The first pass caught 50: the parkrun list's
"names first" order passed because every fixture name started with the query, and a Saturday past Add a race's window was
only ever refused by the date box in front of it — both tests were strengthened (a parkrun found by its town; a taper
Saturday handed straight to Use) and the whole set run again. `npm run verify` also caught a Road Map batch comment that
quoted "parkrun" (its guard reads every quoted word there as a step id): reworded.
`npm run verify`: "verify OK · build 0 · voices clean · 3 blocks · tsc 1 pinned · tests 2463/0 ×3 tz · audits ok · 8m12s".

**R4 follow-up (2026-12-03, his report from his phone):** a parkrun added in Add a race on a Base Saturday showed as a
rest day — a road asked only its race block to place a B-race. Fixed in the engine for every B-race on a road; the full
record is the last chapter of `notes/plan-engine-models.md`.

## ✅ R5 — YOUR PARKRUN BARCODE (Track R, built 2026-12-04)

**The ask** (PLAN.md R5): your parkrun ID on the Profile, drawn as a barcode ready to scan; its own store; on a Saturday
with a parkrun in the plan, Today offers "Show my barcode". Built by Opus 5.5 (the table names Sonnet 5.5).

**⚠️ The barcode type — PLAN.md's "first step" could not be done as written.** It asked for the type to be checked against
his printed barcode; there is no picture of it here. parkrun barcodes are believed to be Code 128 (an A and the digits),
and that is what was built. What WAS checked, independently of our own table: `tools/scan-barcode.swift` hands pictures to
Apple's Vision framework (the barcode reader iPhones use). Fed bar lists from `RC.code128Bars` (A1 … A9876543210, mixed
text) and then the app's own 375×812 screenshots of the page and the Today sheet, light and dark, it read every one as
`VNBarcodeSymbologyCode128` with the right text. macOS only, so it is a tool, not part of `npm run verify`. **His part**
(Road Map `pc-parkrun-barcode-scan`): scan the screen with the parkrun Virtual Volunteer app on a second phone, and hold
his printed barcode beside it.

**The engine piece — `src/barcode/code128.ts`** (pure, exported through `web/entry.ts`: `code128Bars`, `code128Values`,
`code128Decode`, `parkrunIdFrom`). `CODE128_PATTERNS` is the standard's 107-symbol table (ISO/IEC 15417). Code B for
letters; runs of digits go into Code C (two to a symbol) when that is shorter — 4+ at the end, 6+ in the middle, an odd run
sending its first digit in B; text that opens with 4+ digits starts in C. Only a size choice: a scanner gives back the same
text either way, and a shorter barcode has wider bars on the same screen. `code128Bars(text)` → `{ bars: [{x, w}], width }`
in modules, with the 10-module quiet zone each side included in `width`. `parkrunIdFrom(typed)`: spaces and hyphens
dropped, upper-cased, "A" + 1–10 digits; the digits alone get the A; anything else is "".

**In the app** (`web/app.ts`, beside `shoeRackView`):
- **The store**: `PARKRUN_KEY = "interun_parkrun_v1"` (declared with the other store keys, after `SHAREOFFER_KEY`),
  `{ id, savedIso }`, through `loadParkrunId()` (re-checked by `parkrunIdFrom`, so a hand-edited value cannot draw a bad
  barcode) and `saveParkrunId(id)` ("" removes it). ⚠️ NOT a profile field — profile saves rebuild the profile. The
  `interun_` prefix means `backupKeys`, restore and `wipeAppStorage` (Delete everything) find it with no code change.
- **The page**: Profile › Connections › "parkrun barcode" (lower case even at the start of the row; value = the ID or
  "Not added"; `action: "parkrun"`) → `supportDetail("parkrun")` → `parkrunBarcodeView()`, back to Profile as Shoes is.
  `parkrunBodyHtml()` (the page's and the sheet's): with no ID, or after Change, the box (`#pbId`, 17px, `autocapitalize=
  characters`, Enter saves) with "The letter A and the numbers printed under your barcode…", `#pbSave` "Save my barcode",
  a refusal in `#pbErr` without a redraw, and "Keep my barcode" (`#pbCancel`) when one is saved. With an ID: the card
  (`parkrunCardHtml`: the SVG, the ID in `--t-display`, the runner's name), the brightness tip, "Change my ID" and
  "Remove" (toastUndo brings it back). Always last: "Your barcode stays on this phone: it is never sent anywhere. Inte-Run
  is not affiliated with parkrun." `PARKRUN_EDITING` is memory only.
- **⚠️ The card is `#fff` with `#000` bars and `#111` text in both themes, ON PURPOSE** (a scanner needs dark bars on a
  light ground); it is set once and never redefined in a theme block (the test counts the selector). The SVG is
  `preserveAspectRatio="none"` + `shape-rendering="crispEdges"`, stretched to the card's width (the bars scale together).
- **Today**: `parkrunToday()` — today is a Saturday AND either the main race is a parkrun (`profile.raceEvent`) on today
  with `profile.raceDate` still today, or the extra race (`profile.bRace.event`) is a parkrun on today, its `dateIso` today
  and `bRacePlaced()` (the engine placed it, raced or easy in Rebuild). `parkrunTodayHtml()` sits under the hero (after the
  heat chip): "<parkrun> today" / "Show my barcode", or "Add your barcode, ready to scan" with none saved. `#pbToday` →
  `openParkrunSheet()`: the same body in the bottom sheet, wired to refill the sheet. ⚠️ `wire()` binds the page's
  buttons only when `state.support === "parkrun"` and no sheet is open, because the sheet uses the same ids and binds
  them to its own refill. A parkrun used as a checkpoint test is not offered (it has no date of its own in the plan).
- `ICON.barcode` (six vertical strokes) for the row and the Today tile.

**Privacy.** Nothing leaves the phone, so `PRIVACY_FLOWS` is unchanged. DPIA §2.1 (the localStorage row), the privacy
policy ("Your parkrun ID, if you add it, so the app can show your barcode. It is never sent anywhere.") and the simple
version name it. The new promise is registered in `CLAIMS` (`test/privacy-copy.test.ts`). ⚠️ The legal pages share ONE
"Updated" date with the app's `LEGAL_UPDATED`, so the terms page's date moved to 4 December 2026 too, with no change to
the terms themselves.

**House rules met on the way:** every new font size is on the `--t-*` ladder and the tile's radius is `--r-ctl`
(`test/design-system.test.ts` ratchets: off-ladder sizes 322, radii 141 — the first build broke both).

**Tests: `test/parkrun-barcode.test.ts`** (new, 10): the table (107, unique, 11 modules, even bar parity, published
start/stop and value 0), every barcode read back by walking the drawn bars against the table, the quiet zone, the Code C
packing, refusals, `parkrunIdFrom`; then, lifted from the build: the store (prefix in `BACKUP_PREFIXES`, not in
`BACKUP_NEVER`, no `profile.parkrun`), the page in both states (the rects equal `RC.code128Bars`), Save / Enter / Change /
Keep / Remove / Undo, `parkrunToday` (main race, the race moved off the day, not a parkrun, a Friday, the Saturday after,
the B-race placed and not placed), and reachability (the Profile row, `supportDetail`, `viewToday`, both wirings, every
drawn id wired and every wired id drawn). **16 of 16 re-breaks caught** (one missed at first — the start-in-C rule, only
reached by a string the other clause also covered — and the test was tightened). Screenshot scenes `parkrun-barcode-empty`,
`parkrun-barcode`, `parkrun-barcode-today`, `parkrun-barcode-sheet` (`--date 2026-12-05`, a Saturday).
⚠️ **The class prefix is `pk-`, not `pb-`:** `pb-` already belongs to the pause/breaks sheet (`.pb-note`, `.pb-row`, …),
and the first build's `.pb-note` collided with it — caught by the "no new CSS class is declared twice" ratchet. The
element ids stay `pb*` (`#pbId`, `#pbSave`, `#pbToday`, …); no other screen uses them.

## ✅ R8a — PLAN SETUP, ONE TAP PER PAGE (Track R, built 2026-12-13)

**The ask** (PLAN.md Track R, R8a, from his recording of Runna's setup): Back as a chevron at the top-left beside the progress
bar, with a close; ONE full-width Continue at the foot with a reassurance line above it; "Why we ask" kept as one quiet line
(B15, on purpose) with anything longer behind a "?"; and a new start page — "When do you want to start?": Today / Tomorrow /
Next Monday / Pick a date, each with the weeks to race day from the real preview — moved out of `schedule`.

**The frame** (`viewWizard`): `.wz-top` = `#wizBack` (a `.wz-icon` with `ICON.chevLeft`) · `wizChapterBar` · `#wizClose` (an
inline ×), ABOVE the hero; the bar no longer sits under the hero (`.wz-hero:has(.wz-badge)` now gets `margin-bottom: 28px`
for the hanging badge instead). `.wz-foot` = `.wz-reassure` (`wizReassure(id)`) over the one `#wizNext` ("Continue", "Start my
plan" on the summary). The old "Back"/"Exit" text button and `.wz-back` are gone.
- ⚠️ **The first page's Back keeps its place** (`.wz-icon-off`: `visibility: hidden`, `pointer-events: none`, `aria-hidden`,
  `tabindex="-1"`), so the bar does not jump between page 1 and page 2. It is still wired (every rendered button is), and
  `wizBack` on page 0 still leaves (`wizLeave`) — `test/profile-page.test.ts` relies on that.
- **Close** (`wizClose`): page 0 leaves at once; later pages ask in `confirmSheet` ("Leave plan setup?" — "Your answers so far
  won’t be kept." + "The plan you’re on carries on as it is." when one runs). Leaving changes nothing: `wizardFinish` is still
  the one commit point. The draft is NOT cleared on leaving (it never was); `startWizard` clears it.
- **The reassurance line** says only what is true: "Your plan isn’t built until the last step." (safety — the screener answers
  are not a setting, so "change this later" would be false there); "Your current plan carries on until you press Start my plan."
  (summary, with a plan running); otherwise "You can change this later in Manage plan." (R6 made that true for every training
  answer). ⚠️ No "stays on this phone" sentence: those are registered claims (`CLAIMS`, `test/privacy-copy.test.ts`).
- The footer is taller (line + button), so `.wz-step` bottom padding went 92 → 132 px, and the foot's fade sits ABOVE its line
  (`padding-top: 32px`, solid from `calc(100% - 28px)`): with a 24 px fade the safety page's last note showed through the line.

**"Why we ask" behind a "?"** (`wzWhy`): split at the first ". " — the first sentence stays visible in a `<summary>`, the rest
is in the `<details>` (`.wz-why-d`, `.wz-q`, `.wz-why-more`). `wzSub` and the safety line now go through `wzWhy` too, so EVERY
reason is one sentence by construction. A details/summary needs no handler; the whole line is the tap target, grown to 44 px
with `summary::after` (a `min-height` made one-line reasons 24 px taller). ⚠️ An answer tap re-renders the step, so an open
"?" closes again — accepted. ⚠️ Chrome lays out closed details content (`::details-content`), so a guard must ask
`checkVisibility()`, not measure a height (the first version of the guard measured 21 px on a closed "?").
- ⚠️ Other lines BORROW the `.wz-why` style and are not reasons (the goal page's earliest date, the level note, the first-week
  note) — they are engine facts and may be two sentences. The guard reads only lines starting "Why we ask:".

**The start page** (`start`, chapter 4 "Your week", between `schedule` and `summary`): `wizStartOpts()` (Today, Tomorrow, the
Monday after today — a week on when today is Monday — and Pick a date; on a Sunday "Next Monday" IS tomorrow and stands
down), `wizStartPick()` (the tap, else the card the remembered date matches, else Today — the old default), `wizStartIso()`,
`wizStartWeeks(iso)` (memoised: `wizPreviewPf({ s_startdate })` + `wizTargetFallback()` → `wizRoadFor` → `applyProfile` →
`summary.totalWeeks`), `wizStartDay(iso)` ("Monday 14 Dec"), `wizFirstWeekDays(iso)`. The answer is still the ONE field
`s_startdate` (hidden for a card, a date box for Pick a date), so `draftFromForm` → `formStartIso` is unchanged.
- ⚠️ **`wizStartIso` writes `draft.__f.s_startdate`** — `restoreSetupFields` puts the captured answers back after every render,
  and a card tapped after the box held another date showed one start and built from the other. Same trap as `wizRecTimeVal`.
- "N weeks to race day" is the engine's plan length for that start (the save's own path, road included); a start the engine
  cannot build shows the date alone; a plan with no race shows the date alone (there is no race day). Today and Tomorrow can
  differ by a week (a Sunday start is a one-day week 1): measured 23 vs 22 weeks for a half on 16 May 2027, from Sunday 13 Dec.
- "What this means": the start day and, for a mid-week start, "Week 1 is short (N days), so every week after it runs Monday to
  Sunday." — checked against the engine first: `applyPartialFirstWeek` deletes week 1's sessions before the start day.
- `wizStepError("start")`: today or later. A date box change redraws the page (`wireWizard`, a change, never a keystroke).
- The schedule page lost its start field; `onboarding-wizard`'s "fits" guards are unchanged.

**Guards:** `test/wizard-one-tap.test.ts` (real browser, 375×812, every page derived from `wizStepIds`): one button in the foot,
full width, under the reassurance line; Back · bar · close above the hero, both ≥ 44 px, the first page's Back hidden and
silent; every reason one sentence; nothing wider than 375; the "?" opens; each start card's weeks = the engine's for that start;
Tomorrow → Continue → Start my plan saves `profile.startDateIso` = tomorrow; Pick a date redraws, survives Back, a past date is
refused; close asks, Cancel stays, leaving changes nothing, page 0's close just leaves; Back goes back one page. **9 of 9
re-breaks caught** (a Back button back in the foot; no split; weeks + 1; no capture write; past date allowed; close without
asking; page-1 Back shown; no date-box wiring; no start page). `test/race-page-browser.test.ts` walks "start" now.
Screenshots: `node tools/screen-shots.mjs` scenes `r8a-*` (safety, today, today-why, level, goal, plan, schedule, start,
start-pick, start-norace, summary, close); `R8A_RACE` in the tool gives the scenes a half on a typed date — and `days`, or the
summary shows 0 weeks (a skipped "plan" page; unreachable for a runner, but the summary's 0 tiles for a failed build are a
pre-existing "absent shown as 0" — Road Map step `pc-wizard-summary-zero`).

## ✅ R8b — SET FOR YOU, THE READ-BACK, AND "YOUR PLAN IS READY" (Track R, built 2026-12-13)

**The ask** (PLAN.md Track R, R8b): a "Set for you" page — the three dials as the app has chosen them, each with its reason
in words, Edit opening the SAME controls Manage plan uses (one component, two ways in); the summary becomes "Your plan is
nearly ready" (plan name, weeks · distance · race date, every answer read back as a sentence, the first week, the road);
after Start my plan the existing plan moment with the finish-time estimate the stickers show (`stickerFacts`), then Today.

**Set for you** (`tuned`, chapter 6 "Your plan", between `start` and `summary`; the schedule page's folded "Fine-tune" is gone):
- Rows from `wizDials(pf)` → `{ k, on, label, val, why }` for growth, hard, long. `on` = the plan can honour a choice there, by
  the controls' own rules (growth: not a beginner, a stated mileage; hard: `hardDialWhy` + no race; long: `longMaxRange` has
  choices or a limit is set). A closed dial reads "Set by your plan" with the same reason the control shows.
- Reasons: "The usual amount." / "The usual." for the default, "Your choice." otherwise (decided by the VALUE, so a second
  plan's growth carried from the last profile — `draftFromForm` falls back to `profile.volGrowth` — is called a choice, which it
  was). ⚠️ No "eased because you are coming back from injury": the engine does not move a dial for that (the dials are fixed
  defaults; `returning` acts inside `qualityByPhase` and the road), so that sentence would have been invented. Figures: the
  runner's mileage, the engine's biggest week (`summary.peakKm` of the plan the save builds) and the engine's longest long run
  (`longRunRangeFor`'s `maxMinutes`).
- **One component, two ways in: `buildsQsHtml(p)`** = `hardQHtml` + `growthQHtml` + `#longMaxWrap`(`longMaxQHtml`). The profile
  form draws it (Manage plan's `builds` topic scopes to it) and Edit draws it with the wizard's profile. The form's order
  changed to days · mileage · long-run day · the three dials (each below the answer it depends on). In the wizard the
  component's own closed-dial lines (`#hardWhy`, `#growthWhy`) are hidden by CSS — the rows already say them.
- ⚠️ **The page reads `wizBuilt().pf`, the profile the save stores WITH ITS ROAD**, not `wizPreviewPf()`. The long-run choices
  are asked of the plan, and a half at 25 km a week offered none without the road; a 10K at 40 km a week offered 83/90/105.
- ⚠️ **The wizard now saves a long-run limit** (`draftFromForm`: `longMax` in the wizard = `s_longmax` or 0). A new plan still
  never inherits the old plan's limit (guarded, restated in `test/preference-dials-app.test.ts`).
- Edit/Done toggle `draft.tuneEdit`; a seg tap redraws through `bindSegButtons`; the select redraws on change (`wireWizard`).
  ⚠️ Picking "Challenging" changes the plan, so the long-run choices change with it.

**Your plan is nearly ready** (`summary`): `wizBuilt()` (memoised per answers: `draftFromForm` → road AS SHOWN, short or not →
`applyProfile`; `{ pf, prop, out, err }`). Head: `planName` + "Half marathon · Sunday 16 May 2027". Tiles: weeks
(`structuredWeeks`), km in total (sum of the engine's weeks), km biggest week. Then "Your answers" = `wizReadBack(pf, rm)`,
then `wizFirstWeekHtml`, then `wizRoadHtml` (the spec's order; the short-runway tick is in the road, and the error names it).
"What happens next" went — the screen tours teach.
- **`wizReadBack(pf, rm)`** → `[{ k, t }]`, `k` the stored field it reads (`dials` and `remind` excepted). Made from `pf` only:
  level, the 5K time (or "an estimated 5K" when `fitSrc` is predicted), easy pace, weekly km, the race (its name, or "a half
  marathon") and day, the target if chosen, days and long-run day (`dayAnswerOf`, `DAY_NAMES_FULL`), strength, start day,
  coming back, How it builds (the dials this plan honours, in their options' words), reminders, the big goal.
- **pc-wizard-summary-zero fixed:** no tiles unless the plan is built; `.wz-sum-fail` (role alert) says "We can’t build this
  plan yet." with `draftFromForm`'s own reason, or a generic one when the engine refuses.
- **Found and fixed: reminders.** The schedule page drew "On" when `draft.wizRemind` was unset, and `wizardFinish` enabled them
  only on `=== "1"`, so a runner who left it as shown got none. `wizRemindOn()` is now the one rule (page, read-back, save).

**Your plan is ready:** `planMoment(commit, then, { title, ready })`. With `ready`, the moment always shows: the real stages
first when there are two or more (titled "Building your plan"), then `ready()`'s card; `then()` runs on its `#pmGo` tap.
⚠️ The commit is still synchronous (before the first await) either way — tests read `profile` straight after Start.
`planReadyHtml()` reads `stickerFacts()` only: name, weeks, race day, and the estimate block (`est.now`, `est.goal`, verdict ·
"race day in N weeks" — the sticker's own words). `wizardFinish` runs its whole old commit (render of Today included) inside
the moment; `then` opens the extras offer. ⚠️ **Today's pop-ups wait for it:** `maybeAutoGuide` (and its 550 ms timer),
`maybeRoadPopup` and `shareOfferBlocked` return while `#pmoment` exists; tours are already blocked by any full-screen fixed
layer (`tourOtherPopup`). `closeExtras` asks them again.

**Guards:** `test/wizard-ready.test.ts` (real browser, 375×812): the three controls drawn once each, by `buildsQsHtml`, called by
both doors; the rows and reasons with every figure accounted for; Edit = the same questions and answers as Manage plan's door
on the saved plan; Challenging and a limit picked are saved; every read-back sentence names a stored answer, its figures are
that profile's, a changed answer changes its sentence, and the sentences shown ARE `wizReadBack(the saved profile)`; reminders
left as shown are saved on; an unbuilt plan (start after race day; `applyProfile` made to throw) shows no figures; the ready card's
estimate = `stickerFacts().est`, nothing opens under it, Go to Today is 44 px and on top, then the extras. **10 of 10 re-breaks
caught** (a read-back figure + 5; the target sentence dropped; tiles for an unbuilt plan; Edit drawing its own hard-days copy;
the wizard's long-run limit dropped; the card's estimate swapped; no ready card; the guide's two `#pmoment` checks removed —
removing only one is NOT caught, the 550 ms timer's own check still holds; reminders back to `=== "1"`; a row's peak + 1). Restated (not relaxed): `preference-dials-app` (the wizard's long-run limit; the hard-days rule now via the
shared component), `plan-wizard-redesign` (wireWizard's new controls), and the walks in `wizard-one-tap`, `race-page-browser`,
`parkrun-browser` (the `tuned` page, and Go to Today). Screenshots: scenes `r8b-*` in `tools/screen-shots.mjs` (`R8B_TEN`, a 10K
at 40 km on five days, so all three dials can be chosen).

## ✅ R9b — WHICH DAYS CAN YOU RUN? (Track R, built 2026-12-14)

**The ask** (PLAN.md Track R, R9b): a wizard step `days` after `plan` — "Which days can you run?", a tick list, "Pick at
least N", then the long-run day as chips of the ticked days only (moved out of `schedule`); the read-back names the days;
`wizMemoKey` gains the key. Built by Opus 5.5, as the table names. The engine half is R9a (`notes/plan-engine-models.md`,
last chapter); Manage plan's half is R9c.

**The page** (`days`, chapter 5 "Your week", between `plan` and `strength`):
- Seven rows Monday→Sunday (`.wz-day`, `data-wizavail`, `aria-pressed`, a tick box), several on at once; a tap toggles
  `draft.availDays` (sorted numbers, 0 = Monday) and redraws (a tap, never a keystroke). **A first plan starts with nothing
  ticked**; a later plan starts on the stored ticks (`wizTicks()` = the draft's answer, else `profile.availDays`, else
  none — the same fallback `draftFromForm` makes, so the page shows what the save would keep).
- "Pick at least **N** days · k picked" (`#wizDaysCount`). **N = `wizDaysNeeded()`** = `dayAnswerOf(wizPreviewPf())` (the
  engine's own reading of the runs-a-week answer), capped by `RC.youthLimitsFor(age).maxRunDays` — 3 at 14, even when a stale
  `draft.days` says 5 (the plan page's choices are already capped; this is belt and braces, and guarded).
- **The long-run day** is chips (`.seg.wz-longs`, `data-wizlong`, 44 px) of the ticked days only, short names. The answer is
  still the ONE field `s_longday` (a hidden input on this page), so `draftFromForm` is unchanged. ⚠️ The chip tap writes
  `draft.__f.s_longday` as well as the input — `restoreSetupFields` puts captured answers back after every render (the
  `wizStartIso` trap; re-broken and caught). A stored long-run day that is not ticked lights no chip, and Continue refuses.
- **Errors** (`wizStepError("days")`): "Tick at least N days — you’ve picked k." · "Pick the day for your long run." ⚠️ The
  page is long, so ITS error is drawn under the count line (`.wz-err-top`, in `wizBody`), and `viewWizard` skips its own
  bottom error for this page only — at the bottom it was below the fold, under seven rows.
- **What this means** (`wizDaysMeans`) is the engine's `RC.availableDaysVerdict` for these ticks, never a local rule: "Most
  weeks you’ll run on …, with your long run on …" (the layout's long + quality + easy, or long + begEasy for the beginner
  track — `experienceFor(pf) === "beginner"`, the engine's own test); "You ticked 6 days; your plan uses the 4 that space your
  runs best." when ticks > runs; where the harder run(s) go ("…, and on X in weeks with two" — the layout's quality[0] is used
  first); back-to-back harder days in ONE sentence however many pairs, "We’ll build it as you ticked it, but a rest day
  between harder runs is easier on your legs." (decision 9: built as ticked, nothing changed); otherwise "Some of your runs
  are on back-to-back days, but never two harder ones." Shown only once N days and a ticked long-run day are chosen.
- **The schedule page** is now reminders only: title "Training-day reminders", question "A reminder on the days you run?".
  The profile form's own `s_longday` select (Manage plan › Days and long-run day) is untouched — R9c's.
- **Read-back:** `wizReadBack` adds `{ k: "availDays", t: "The days you can run: Monday, Tuesday, Thursday and Saturday." }`
  (`wizDayList`) after the days sentence, which still names the long-run day. All seven ticked is "any day": `availableDaysOf`
  gives null, nothing is stored, and no sentence is written.
- `wizMemoKey` keys on `availDays` (an array stringifies to "1,3,5,6"), so `wizBuilt`, the variants and the start-page weeks
  are rebuilt when a tick changes.

**Guards:** `test/wizard-days.test.ts` (real browser, 375×812): the page straight after `plan`, seven 44 px rows, real taps
tick and untick; N = the engine's day answer, in words; too few days and an unticked long-run day are refused; the chips are
the ticked days and a chip is the long-run day the save reads; What this means = `availableDaysVerdict`'s layout, including
six ticked for four runs; the memo key changes with the ticks; at 14, N = 3 with `draft.days = '5'`; end to end — ticks and
long-run day SAVED (`profile.availDays`, `profile.longRunDay`), the read-back sentence keyed `availDays`, every run in `RAW`
on a ticked day, and the schedule page without `s_longday`. **11 of 11 re-breaks caught** (no days step; no count check; no
long-run check; chips for every day; no youth cap; no read-back sentence; no capture write; memo key without the ticks; the
means line from the ticks instead of the layout; no untick; the schedule page asking the long-run day again). Restated, not
relaxed: the walks in `race-page-browser`, `parkrun-browser` (they tick five days with real taps) and `wizard-one-tap`
(Back from strength now lands on `days`). Screenshots: scenes `r9b-*` in `tools/screen-shots.mjs` (empty, ticked, the means
panel, six ticked, back-to-back harder days, the error, the schedule page, the summary).

**Not done here (R9c's):** Manage plan › Days and long-run day has no tick list yet, and a change mid-plan must start next
Monday; `applyAddDay` and the checkpoint offer may still raise days above the ticks. The one-tap suggestions of decision 9
("move your hard day to …") are not built — the note says what is awkward and builds as ticked.
