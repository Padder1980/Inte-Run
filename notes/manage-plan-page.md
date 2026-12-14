# Manage plan as a page, the Profile as an account page, and what followed (Track R: R6, R7, R9c, R10)

Split out of `notes/manage-plan.md` on 2026-12-14, word for word, when that file passed 150,000 characters. The earlier
Manage plan chapters (pause, breaks, moves, the plan queue, R1, R3, R4) are still there. A code comment or test that says
"notes/manage-plan.md" for R6, R7, R9c or R10 means this file.

## ✅ R6 — MANAGE PLAN IS A PAGE THAT HOLDS THE TRAINING ANSWERS (Track R, built 2026-12-11)

**The owner's ask** (PLAN.md Track R, item 1): "Training preferences should leave the Profile and live in Manage plan; the
Profile should look like Runna's (an account page)." R6 is the first half; R7 rebuilds the rest of the Profile.

**What the runner gets.** Plan › Manage plan (and Profile › Manage plan) opens a full page, `state.screen = "manage"`,
top title "Manage plan", "‹ Plan" back (`#mgBack`), the Plan tab lit. Under the plan's name and week (`planTitleNow`,
`manageWhere`) and any planned breaks (`plannedBreaksHtml`, unchanged) are four groups, each row showing what is set now:
- **Your goal** — Race, date and target (`goal`) · Add a race / Your extra race (`race`, hidden with no race).
- **Your training** — Level and fitness (`fitness`) · Days and long-run day (`days`) · How it builds (`builds`) ·
  Strength (`strength`) · Coming back (`back`).
- **Life happens** — Pause, Going away, Not feeling 100%, Make a week easier (their sheets, unchanged) and the note.
- **Plans** — Start a new plan, Your plans.

**How it is built.**
- `managePlanHtml()` kept its name and its `row(id, title, sub, icon, colour)` builder (a dozen tests read both); it
  returns the page. `openManagePlan()` closes any sheet, sets the screen and renders. `render()` has a `"manage"` branch
  (wraps the page in `.mg`). The section heads are the Profile's `.pf-sec`, so the two pages share one rhythm.
- **A row id that is in `MANAGE_TOPICS` opens that topic**: `manageAction` → `openProfileEdit(id)`, the scoped editor
  that already existed, in the bottom sheet OVER the page (the sheet is z-index 70; the page is `#view`). The old
  `prefs` row (one row for every rhythm question) is gone.
- **No new save path.** `#saveProfile` → `doSaveProfile` → "What this does to your plan" (`openProfilePreview`) →
  `adoptPlan`. The only change there: after a save from a sheet it returns to `state.screen === "manage" ? "manage" :
  "profile"` — the screen under the sheet never changed, so it is read, not remembered in a new variable.
- **`SETUP_TOPICS` is one question a row now.** `rhythm` and `context` are gone. New: `days` (days, long-run day, start
  date), `builds` (the three dials: growth, hard, `s_longmax`), `strength` (count, minutes, level, focus, kit), `back`
  (returning). `s_volume` (weekly distance) joined `fitness`; `s_age` and `s_sex` joined `you`, which the Profile opens
  as **About you** (age still shapes the plan, through the same save and preview). `voice` gained `coach_on`,
  `coach_vol`, `coach_freq` (below).
- **`SETUP_ASIDES`** (id → field): lines and blocks that are not a `.q`, so the question sweep in `applySetupFocus`
  could not hide them — `hardWhy`, `growthWhy`, `strBegNote`, `strDetail` (it holds the equipment tick list),
  `typePreview`. Each is hidden unless its field's topic is the one open.
- In a scoped edit each shown card gets `.setup-one` (hides the form's own section title — "Training rhythm" is the wrong
  name for one question) and its first shown question gets `.q-first` (no top margin), unless that question sets its own
  gap inline ("Your name" sits 16px under the photo). Both classes are cleared at the top of every `applySetupFocus`.
  `.tp-card:empty` is hidden (it was an empty outlined box until age or sex was changed).
- `manageBuildsValue()` prints only the dials this runner is offered: growth needs a stated weekly distance and a
  non-beginner track (`growthQHtml`'s own rule), hard days only where `hardDialWhy` is empty and there is a race, the
  long-run limit only when one is set. None on offer → "Set by your plan for now".
- **The Profile** (`viewProfile`): the group "You and your plan" — Manage plan (`data-pf="manage"`), About you
  (`setup:you`), Motivation (`setup:why`). Goal, Current fitness, Training rhythm and Current context are gone, and so is
  the section's "Edit" link to the whole form: the whole form is still reached by "Show every question" in any sheet.
- **Tours:** `manage` is a screen tour now (`tourIdNow`, four steps on `data-tour="mg-goal|mg-training|mg-life|mg-plans"`),
  no longer a sheet tour; the Profile tour's second step describes the new group.
- **Wording that pointed at the Profile** now says Manage plan: the checkpoint sheets ("both in Manage plan", "change your
  days later in Manage plan"), the strength swap hint, the strength page's "your Strength answers in Manage plan", plan
  setup's kit line. Age and max heart rate still say "in your profile", which is still true.

**Found by the new sweep and fixed.**
- **Profile › Voice coaching hid three of its own controls.** The topic listed only `coachSel`, and the switch, the
  volume and "How much talking?" are `.q`s that own none of its fields, so they were hidden — the sheet showed the coach
  picker alone. An older comment says "the voice section has no .q wrappers at all"; it has since gained three.
- The equipment tick list showed under Days and under How it builds (first screenshots), and "On four days or fewer…
  nothing to choose" showed under Days, where it reads as being about the days.

**Traps worth knowing.**
- A Manage row for a topic must use the topic's own key as its id; the tests read `MANAGE_TOPICS` from the build.
- Pause / Going away / a cancelled break all `closeSheet()` and `render()` without touching `state.screen`, which is why
  they land back on the page with the break listed. A new action that sets `state.tab = "plan"` must also clear the screen.
- `screen-shots.mjs --full` hangs on this page (`#view` scrolls, not the document): scroll `#view` in a step instead.
- The hard-days reason line comes BEFORE the growth question in How it builds (the form's order). Left as it is.

**Tests.** `test/manage-page.test.ts` (new, 4, real browser at 375 × 812 over the built page): the page and its four
groups, back, and the Profile's link with no training row; **every control of the form is shown by exactly one topic and
every topic is opened from exactly one of Manage plan and the Profile** (derived from the rendered form and
`SETUP_TOPICS`, nothing listed); a days change from the page — one question, over the page, preview first, back on the
page with "6 days a week", race day and target untouched; the dials row and a pause booked from the page. Restated:
`manage-plan` (the row set; a topic row needs no branch of its own), `silent-defects` (the Profile's rows and the You
topic), `screen-tours` (the manage tour is a screen tour), `race-kept` (its topic list; it still saves every topic with a
race chosen). **5 of 5 re-breaks caught** (save lands on the Profile; start date in no topic; the Strength row dropped;
the kit list unhidden; the page opened as a sheet).

**Not done, and known.** The Profile's other groups are R7's. The start-date question rides with Days. A plan that has
not been personalised can still open the page from the Profile (it shows the default plan's answers, as the form did).

## ✅ R7 — THE PROFILE IS AN ACCOUNT PAGE (Track R, built 2026-12-11)

**The owner's ask** (PLAN.md Track R, item 1, second half): "the Profile should look like Runna's (an account page)".
R6 took the training answers to Manage plan; R7 rebuilt what was left.

**What the runner gets** (`viewProfile`, top to bottom):
- Photo, name, the plan line (`profPlanStatus`) and **Edit profile** (`.pf-editp`, `data-pf="setup:you"`). The photo and
  the name still open the same topic. **About you is no longer a row**: Edit profile is its way in.
- **The figures strip** (`profStatsHtml`): runs · km · time · week streak from `logTotals()` (the permanent history,
  `state.hist`) and `logStreakWeeks()`. No runs → no strip. A figure that is not there is not shown: no km cell when
  every run lacks a distance, no streak cell when the streak is 0. Never a 0. (The Logbook's own tile still shows its
  streak as 0 — not touched.)
- One line, `.pf-mgline` (`data-pf="manage"`): "Your plan and training settings are in Manage plan".
- **My stuff** — Apps and devices (`connect`), Shoes, parkrun barcode, Best times (`besttimes` → the Performance tab,
  value from `RC.runBests(runBestRows())`), Motivation (`setup:why`).
- **My preferences** — Voice coaching (`setup:voice`), Notifications, Appearance, Units (`units`, Celsius/Fahrenheit),
  Heart-rate zones (`zones`: a measured max, else "From your age"), Privacy and safety (`safety`), Your data (`data`).
- **Inte-Run** — Find a race (`races`), Pace calculator (`pace`), Replay the tours (`tours` → `tourReplayAll`), Help
  (`help` → the Support hub), Privacy policy and terms (`legal`).
- **Delete everything…** at the foot (`data-pf="delete"`) → `confirmDeleteEverything()`, now the ONE confirm that Your
  data's `#pvDelete` also calls.
- Units, zones, pace and legal open their Support pages with `supportFrom = "profile"`, so back says "‹ Profile". They
  are still in Support's Tools too (`HUB_TOOLS`); two ways in, one page.

**Find a race** (`state.screen = "races"`, `viewRaceBrowse`, render branch above the profile's; back `#racesBack`).
- The one race finder (`raceFinderHtml`) with `{ page: true, browse: true }`: `RACE_FINDER.browse` turns off the parkrun
  row (its panel writes straight into plan setup's form, which is not on this screen) and swaps "Add it yourself" for
  a note pointing at Manage plan › Start a new plan.
- A tapped race opens its confirm sheet (the click handler treats `"races"` like `"wizard"`); the sheet's last line
  says "This starts setting up a new plan… Your current plan doesn't change unless you finish."
- **"Train for this race" → `raceTrainFor(id)`**: `startWizard()` (which renders and seeds the draft), then the race
  goes into `draft.__f` — `s_dist`, `s_date`, `s_raceevent`, the same three a pick on the wizard's race page writes —
  and `draft.goalkind = "race"`. ⚠️ AFTER `startWizard()`, never before: `seedSetupDraft` replaces the whole draft.
  The wizard's race page then shows the race with "Change race" (`wizRaceChosen`). An answer on the way (age, level)
  that takes the distance away makes the race page ask again — the same rule as a pick there.
- Leaving plan setup (Back on its first page → Today) changes nothing: the plan is replaced only by finishing.
- The confirm sheet's old line "change your race later, from your Profile, under Goal" was stale since R6; it now says
  "in Manage plan".

**Design.** One rhythm: the strip and the Manage plan line sit `--s4` apart, the groups keep `.pf-sec`. The strip's
figures are `--t-card` (at `--t-section`, "13h 28m" touched its dividers at 375). Edit profile is 34px with a 44px
`::after`. "Privacy and safety" has no value text (with one it wrapped to two lines). Find a race has no page heading
(the top bar says it). Screenshots: `node tools/screen-shots.mjs account-new account-new-lower account-runs
account-runs-mid account-runs-lower find-race find-race-sheet find-race-wizard` (lower parts scrolled in `#view`).

**Tests.** `test/profile-page.test.ts` (new, real browser): the groups, Edit profile, the line, Delete everything, no
strip with no runs; the figures equal the history's and never read 0 (a gap of weeks drops the streak cell); **every
`[data-pf]` on the rendered page changes something when tapped, and a Support page it opens is one `supportDetail`
knows** (an unknown id falls through to the guides and looks live); Delete everything opens its confirm and is NOT
confirmed; Find a race → a race → Train for this race → plan setup with that race chosen, then out with the plan as it
was. Restated: `silent-defects` (the sections and rows; every action answered by `wire` or `supportDetail`; no
Premium/Subscription/Shop; "you" opened by Edit profile, not a row), `connected-apps-still` (the row's new label), the
Profile tour (five steps: `.pf-id`, `pf-plan`, `pf-stuff`, `pf-prefs`, `pf-app` — not the strip, which a runner with no
runs does not have). **6 of 6 re-breaks caught** (strip with no runs; a streak of 0 shown; Best times unwired; the
confirm going to plan setup's own `raceConfirm`; the race not written into the draft; the Voice row dropped).

**Not done, and known.** A parkrun is not offered on Find a race. "Best times" reads "None yet" for the screenshot runner
(Sam's seeded runs carry no run ids, so `runBests` has nothing) — honest, the Performance tab says the same.

## ✅ R9c — CHANGING YOUR DAYS MID-PLAN (Track R, built 2026-12-14)

**The ask** (PLAN.md Track R, R9c): Manage plan › Days and long-run day gains the tick list; a change takes effect from next
Monday so weeks already run are never re-laid (session ids name their weekday); the preview gains a "Your running days" row
with weekday names, the verdict and the runner's own moves that fall away; the writers that add a day without the form may
never raise days above ticks; the move sheet labels unticked days and still lets a run move there. Started on Opus 5.5 in the
session that built R9a and R9b, and finished on Fable 5.2 (the model the table names) after he switched it mid-stage.

**The engine: a week is laid out on ITS OWN ticks.** `Athlete.availableDaysBefore?: { beforeIso, days? }[]` — before the
Monday `beforeIso` the ticks were `days` (null/absent: any day), oldest first. `athleteDaysAt(a, iso)`
(`src/domain/available-days.ts`) hands back the athlete with the ticks of the week holding `iso` (a date is before a Monday
exactly when its week is, so no Monday arithmetic); with no well-formed entry it returns the SAME object, so a plan with no
change is untouched. `buildWeek` and `buildBeginnerWeek` swap `ctx.athlete` for it on their first line (so the layout, the
strength placement and `avoidBig` all read that week's ticks); `runDayAllowed(a)` is now `(dow, iso?)` and the five race-eve
and B-race call sites pass the week's own start date.
- ⚠️ **MEASURED, AND IT SET A RULE: the invariant holds only while the ticks cover the plan's runs.** With ticks ≥ the day
  answer: 0 of 1,410 pairs of tick sets changed any week before the Monday, and every week from it IS the plan on the new
  ticks. With FEWER ticks than runs a week holds fewer runs, the plan's easy running is shared out differently across the
  whole block, and an earlier week's easy or long run moved a few minutes (144 of 2,268 pairs). So the app never saves that
  state (below), and `test/available-days-change.test.ts` says so in its header. ⚠️ The bound is the day ANSWER
  (`daysPerWeek`), not `runningDaysFor`: a habit-builder's race block runs on more days than their foundation.
- A change of `longRunDay` or of the runs a week still re-lays every week, as it always has (not R9c's; Road Map
  `pc-days-relay-longday`).

**The app.**
- `profile.availDaysWas` = that chain, written by `draftFromForm` through `availDaysChainAfter(profile, d)`: unchanged ticks
  keep it; a change adds `{ beforeIso: next Monday (availDaysFromIso), days: the stored ticks or null }` — once per Monday (a
  second change the same week keeps the first entry; changing back to those days drops it, and the plan is byte for byte the
  plan it was). The wizard (a new plan) carries none; `adoptProf` deletes it (a stored plan started again has no weeks run on
  other days). NOT in `PLAN_PROF_FIELDS` — `availDays` already is. `applyProfile` hands it on INLINE.
  ⚠️ **Three functions are lifted alone by other tests** (`applyProfile`, `draftFromForm`, `addDayEvidence`/`roadDayOffer`), so
  nothing they need may be a new helper: `applyProfile` and the two caps are inline, and `draftFromForm` typeof-guards
  `availDaysChainAfter` and `availDaysProblem` (the `wizFieldVal` precedent). The first verify failed 70 tests on this.
- **The tick list** (`#availQ`, `availQInner`, `wireAvailDays`; topic `days` via the id `availDaysBox`): seven 44 px chips
  Mon–Sun in the profile form, under the long-run select. Form state is `draft.availDays` once touched, else the stored ticks
  (`formTicks`, `draftFromForm`'s own fallback). A tap repaints the question in place, never the form. **No ticks = any day**,
  as for every runner who never answered; some ticks must cover the runs a week and hold the long-run day
  (`availDaysProblem`): the note under the chips turns into the problem (role alert), and `draftFromForm` THROWS the same
  words for any save outside the wizard, so `#setupErr` shows them and no preview opens. The note also says "A change starts
  next Monday; this week stays as it is." ⚠️ The long-run select still lists all seven days; picking an unticked one is
  refused in words rather than silently moved.
- **The preview** (`profileImpact`): when the ticks differ, a row "Your running days" — was/now as short weekday names of the
  days a full week's runs fall on (`runDaysOfProfile` → `RC.availableDaysVerdict`'s layout; "Any day" with no ticks) — then
  `#piDaysFrom` "Your new days start on Monday 21 Dec. This week stays as it is.", and a `.pi-warn` if two harder days are
  back to back. The runner's own moves that fall away are the existing `imp.lost` line (session ids change with the weekday,
  so it counts them without new code).
- **Days never exceed ticks:** `addDayEvidence().maxDays` and `roadDayOffer`'s `maxDays` are `Math.min(…, ticks or 7)`, and
  `applyAddDay` returns if the day would pass the ticks. The form's own raise of the days is refused by `availDaysProblem`.
- **The move row** (`sessionSheetHtml`): for a RUN, days outside that week's ticks (`ticksForIso(the id's week)` — the
  chain's for a week before a change) get `.sd-day-off` (dashed), an aria-label "Wednesday, not one of your running days",
  and `#sdOffNote`; they are NOT disabled. Strength and stretching carry no marks (decision 8).

**Guards:** `test/available-days-change.test.ts` (engine: `athleteDaysAt`/`runDayAllowed` table; before the Monday every week
deep-equals the old-ticks plan and from it the new-ticks plan, over ticks→ticks, any→ticks, ticks→any; two changes chain; no
entry is the old plan). `test/manage-days.test.ts` (real browser, a runner two weeks in): the tick list and both refusals;
the preview row and Monday line; the stored ticks and chain; NO WEEK BEFORE THE MONDAY CHANGES and every later run on a
ticked day; a second change keeps one entry and changing back restores the plan exactly; the review's cap; the move marks.
`test/available-days-app.test.ts` gained the chain through the real `applyProfile` and the wiring of the three caps and
`adoptProf`. ⚠️ The browser test first saves the form unchanged: the seeded runner is a legacy profile whose first form save
also stores strength answers and re-places strength (older, known behaviour), and its seed needs a race 15 weeks out — the
default (20 weeks) builds a block whose first week is next week, leaving no week to protect.

## ✅ R10 — THE PLAN PAGE'S RACE CARD, AND TRACK R'S CLOSE-OUT (built 2026-12-14)

**The ask** (PLAN.md Track R, R10): a race card on the Plan page (name, date, place, days to go; tap for the race sheet;
Change opens Manage plan); add the new screens to `tools/store-shots.mjs` if the App Store pictures should show them; sweep
`notes/`, `PLAN.md`, the Road Map and the screen tours for anything still describing the old Profile. Built on Fable 5.2 in
the session that built R9c (the table names Sonnet 5.5; he asked for it there).

**The card** (`planRaceFacts` → `planRaceCardHtml`, in `viewPlan` after the plan's own card and its notes, before "Your
road" and the chart; under its own `h2.sec` "Your race", like every other block on the page):
- **Every figure is the race's own, or the runner's answer.** A race from the list (`raceDayFixed()`) gives its name, ITS
  date (not `profile.raceDate` — on a plan that has moved off its race's day the head card's "Sort it out" line already
  says so, and the card must not put the plan's date beside the race's name) and its place (`racePlaceLabel`; a parkrun
  has none). A race the runner typed is named for its distance (`RACE_LABEL`) with `profile.raceDate` and NO place — none
  is drawn. Days = whole days from `todayIso()` in UTC; "Race day is today" on the day.
- **No card** with no race (`isNoRace`), on the example plan (`!profile.personalized` — its race is invented), with no
  valid date, or once the day has gone (Today's "what next?" has the floor then).
- **Two buttons, not one inside the other:** the top row (`#planRaceOpen`) opens the sheet; `#planRaceChange` in the foot
  opens the Manage plan page (`planAction("manage")`). Both wired in `wire()` beside the plan tiles. ⚠️ Change is 32 px
  tall with a 1 px border, and `::after` is laid out from the PADDING box: `inset: -6px 0` measured 42 px, not 44 — it is
  `-7px`.
- **The sheet** (`openPlanRaceSheet`, `planRaceSheetHtml`): R2's `.rc-sheet` facts table — Date, Where, Distance, Time to
  go (`raceAwayLabel`, "Today" on the day), Your target (only when `targetChosen`) — and one button, "Change in Manage
  plan". A typed race has no Where row and no Distance row (its heading IS the distance; note `RC.RACE_DIST_LABEL` says
  "Half Marathon" where `RACE_LABEL` says "Half marathon"). The note under it says race day stays put for a named race
  (R1), or where a typed race is changed.

**The close-out.**
- **Tours:** the Plan tour has a step for `#planRace`. A tour is capped at seven steps (`test/screen-tours.test.ts`) and
  the Plan tour had seven, so "Plan tools" and "Manage plan" now share one step on `.pa-row`, whose words say what the
  page holds since R6 ("change your goal or your days, or take a break") instead of what the old sheet held. A step's body
  is capped at 120 characters. A plan with no race drops the step (a step whose part is missing is dropped).
- **Runner-facing words that still said Profile for a training answer** (found by a sweep of `web/app.ts`): the pace
  notice ("Change it any time in your profile" → "in Manage plan, under Level and fitness"); the full form
  (`state.screen = "setup"`, reached by "Show every question") was headed "Sam's profile" / "Your profile" and is now
  "Your answers", heading and top bar. Left alone, correctly: voice coaching and Motivation "in Profile", age and max
  heart rate "in your profile" (R5/R7 kept them there), and Inte-Club's own profile.
- **Road Map:** the open step `pc-goback-carries` said "Change an answer on your Profile"; it says Manage plan.
- **Notes:** `notes/screen-tours.md` has a chapter with the tours as they are now (its table at the top is the 2026-11-29
  one). `notes/plan-setup-wizard.md`'s R2 chapter calls the goal editor "Profile › Goal": since R6 that editor is Manage
  plan › Race, date and target (`openProfileEdit("goal")`, the same function).
- **App Store pictures: no new scene.** `3-plan` is the top of the Plan page and the card sits below the fold; the six
  pictures are the app's main screens and a seventh for one card would not earn its place. His call if he wants one.
- **Found here, FIXED later the same day (the last chapter of this file; Road Map `pc-plan-note-weeks-away`):** the Plan page's "Your race is **N weeks** away" note reads
  `PLAN.summary.totalWeeks`, which the engine counts from the plan's start Monday, so it is right only in week 1 — and the
  card under it now shows the true count.

**Guards:** `test/plan-race-card.test.ts` (real browser, 375 × 812): a typed race's card (days counted in Node), on the
page's grid and rhythm (same edges as the plan card and the chart card; the same gap above and below its heading as every
other heading on the page), 44 px taps; the sheet and both ways to Manage plan; no card with no race / example plan /
after race day / a named race whose own day has gone; "Race day is today"; a parkrun has no place line; a name with
markup in it is text on the card, in its aria-label and in the sheet; a real race from `RC.RACE_DIRECTORY` with its place;
the tour step. 19 of 19 re-breaks caught. Screenshots: `r10-plan`, `r10-plan-named`, `r10-sheet` in
`tools/screen-shots.mjs`.

## The Plan page's "Your race is … away" note counts from today (2026-12-14, the same day as R10)

**The bug (found while building the race card, older than it):** `viewPlan` drew
`Your race is <b>{summary.totalWeeks} weeks</b> away — this is your {structuredWeeks}-week structured build. Until it
begins…` whenever `totalWeeks - structuredWeeks >= 2`. `totalWeeks` is the engine's count from the Monday the plan
**started** to race week (`generate-plan.ts`, `weeksBetween(startWeekMonday, raceMonday) + 1`), and since 2026-10-04 the
start stays where it began — so the figure never moved. A half 25 weeks off said "25 weeks away" on day one, and still
said it, with "until it begins", in the block's tenth week.

**The fix (`planLeadFacts`, `planLeadNoteHtml`, beside `planRaceFacts`):**
- **Who sees it is unchanged:** a plan with two or more weeks before its block, counted from the start as before, and
  never a plan with no race.
- **What it says is today's:** the time to race day from `raceAwayLabel` — the race sheet's own words ("24 weeks and 5
  days"), so the note, the sheet and the card's days agree — and the Monday the block begins:
  `weekMondayOf(race) - (structuredWeeks - 1) weeks`, the engine's own `week1Monday`. The test holds that Monday to
  `PLAN.weeks[firstShownWeek()].startIso`, so it is the plan's real first week and not a sum agreeing with itself.
- **Gone once the block has begun** (`begins > todayIso()`), including on the block's first Monday.
- The race day is the named race's own (`raceDayFixed`) or `profile.raceDate`, the same choice `planRaceFacts` makes. The
  note has an id now, `#planLead`.
- ⚠️ **Why not "N weeks" as before:** the engine's count includes both this week and race week, so a race exactly 20
  weeks off reads "21 weeks" — a week more than the sheet beside it says. One wording for one fact.
- Wording added: "…structured build, **which begins on Mon 18 Jan 2027**." Nothing else in the sentence changed.

**Not touched:** the engine's own note in `PLAN.notes` ("You have ~N weeks before the structured plan begins (date)") —
the Plan page's filter does not show it. A road plan never shows this note (its `totalWeeks` is its own week count).

**Guards:** `test/plan-lead-note.test.ts` (real browser, every figure counted in Node): a plan made today; the same plan
made three weeks ago says the same; no note once the block has begun or in its first week, a note the week before; one
week before the block is still not enough; no race, a blank or non-date race day → nothing; a named race, weeks and days,
on the plan card's edges with nothing sticking out. 9 of 9 re-breaks caught. Screenshot: `plan-lead-note`.
