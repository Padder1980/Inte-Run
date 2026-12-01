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
