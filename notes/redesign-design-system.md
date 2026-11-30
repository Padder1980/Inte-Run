# The redesign and the design system

> Part of Inte-Run's project notes. Moved out of `CLAUDE.md` word for word on 2026-09-28: CLAUDE.md loads
> into every Claude session and had grown to 1.29 MB (about 400,000 tokens), which kept filling the context
> window. The rules that apply to every task stay in `CLAUDE.md`; this file keeps the history, measurements
> and traps for one area. **Add new findings for this area at the END of this file**, dated, in the same style.
> When a code comment or a test says "CLAUDE.md records…", it means these notes now.
>
> Tokens, ladders, ratchets, the ui* components, the Support/Logbook/Performance phases. See also DESIGN.md.

## THE REDESIGN (brief 2026-08-08) — PHASE 0 STARTED, TESTFLIGHT HELD

The owner commissioned an Experience Design Brief (20pp, 6 concept screens) and decided the redesign
goes in **before** TestFlight: *"i think the redesign is best before we go to test flight"*. The
phased plan is at https://claude.ai/code/artifact/46e85e7b-bbc3-4ee8-8698-c2916a2e6b40 — read it
before continuing the work.

⚠️ **THE BRIEF REVIEWED DARK SCREENSHOTS ONLY, AND THE REAL DEFECT WAS IN LIGHT MODE.** It scored
accessibility 2.6/5 and asked for 4.5:1 on body text. Measured: in DARK every text token already
passed — the brief's own secondary target (9.33:1) was within a rounding error of what shipped
(9.23:1). In LIGHT, `--accent` measured **4.14:1 on white and 3.64:1 on the canvas** — the primary
action colour, on every button and every link, failing AA. Fixed to `#0c7b70`: same hue, darker.

**Phase 0 slice 1 (tokens + contrast) is in.** Dark moved to the brief's targets; `--ink-faint` was
lifted in both themes (dark 4.32 → 5.25, light 3.30 → 4.56). Every text token now clears 4.5:1 on
canvas, surface and surface-2 in both themes.

⚠️ **THE ACCENT IS BOTH A TEXT COLOUR AND A BUTTON BACKGROUND.** Darkening it until it passes as text
can push the label on top of it the other way. `test/contrast.test.ts` checks both directions.

⚠️ **FOUR PLACES DEFINE THESE TOKENS** — `:root`, the `prefers-color-scheme` block, and the two
`data-theme` blocks. A change applied to three leaves the fourth stale, and which one a runner gets
depends on their OS setting, so it reproduces for some people and not others. Guarded.

⚠️ **AND CHANGING `--bg` IS COUPLED TO TWO OTHER VALUES** — the `theme-color` meta and the first stop
of `--splash-bg`, both per-theme. Miss either and the iOS status strip mismatches the app for the
whole session (documented at length above). Both guarded.

⚠️ **TWO OF THAT TEST'S OWN GUARDS COULD NOT FAIL WHEN FIRST WRITTEN, AND WERE CAUGHT BY RE-BREAKING.**
The media-query check sliced to the end of the DOCUMENT, which contains the `data-theme` block, so
every value was "found"; and the identity check ("green and blue both beat red") is satisfied by a
BLUE — swapping the accent for `#3a7ce8` passed it. Both tightened. Six deliberate regressions were
each watched failing their own guard.

**Phase 0 slice 2 (the ladders) is in.** Measured first: the stylesheet carried **TEN distinct
border-radius values and TWELVE font sizes**, which is the brief's "everything competes" made
countable. `--r-*`, `--s1..6`, `--t-*` and `--tap` are now the ladders, plus a shared `.ui-*`
vocabulary (eyebrow, display, section, pill, bar) generalised from the Shoe Rack, which got there
first by being built to his mockup.

⚠️ **THE 200-ODD OFF-LADDER VALUES ARE NOT REWRITTEN, AND THAT IS THE DESIGN.** A blind sweep across
1,900 lines of CSS is a large regression risk for no visible gain, and this project's history says the
dangerous changes are the ones that look mechanical. `test/design-system.test.ts` **counts the drift
and refuses to let it grow** — 143 off-ladder radii of 225, 323 font sizes of 442, measured
2026-08-08. Migration then happens screen by screen inside the phase that touches that screen.
⚠️ **When you migrate a screen, LOWER THE CEILING to what it then measures.** Leaving it high is how a
ratchet quietly becomes a rubber band.

⚠️ **There were FOUR `:focus-visible` rules in the whole stylesheet** — a keyboard or switch-control
user could not see where they were. Now global, plus per-element for button/a/input/select/textarea
and `[role=button]`. Reduce Motion is honoured **globally**; there were 14 per-component blocks, and a
rule per component is a rule the next component forgets.
⚠️ That last one caught its own test: `indexOf` found the FIRST of the 14 pre-existing blocks, so the
guard failed while the global rule sat two hundred lines below it — and the obvious "fix" would have
been to delete the assertion. It scans all of them now.

**Phase 0 slice 3 (the components) is in, and PHASE 0 IS COMPLETE.** `uiDecisionHero`,
`uiSessionRow`, `uiCoachNote`, `uiReadinessTile` and `uiActionBar` — **31 states across five
components**, every one from the brief's build specification, all exercised by
`test/design-system.test.ts` rather than only the happy path.

⚠️ **THE STATES ARE THE COMPONENT.** "Implement loading, empty, error and accessibility states — not
only the ideal state." A component with one state is a mockup. Specifically guarded: a disabled row
is a `div` with `aria-disabled`, not a button that silently does nothing; a low-confidence note says
**"Low confidence"** in words rather than hedging by colour; a stale readiness score says **when it
was taken**; every session-row status carries a word (Done / Next / Moved / Missed / Optional).

⚠️ **THE RATCHET CAUGHT MY OWN NEW CODE** on its first outing — one off-ladder `font-size: 18px` on a
chevron, which is exactly what it is for.

⚠️ **`.ui-bar-wrap` IS `position: sticky`, so ANY SCREEN USING IT NEEDS BOTTOM PADDING** or the bar
covers the last card. Three of them in one scroll container all pin and overlap, which is a gallery
artefact rather than a defect — but the padding requirement is real and Phase 1 must honour it.

**Phase 1 (Today) is next**, and it assembles exactly these five components.

### PHASES 1, 2 AND MOST OF 3 ARE IN (2026-08-08)

**Phase 1 (Today)** assembles the five components. **Phase 2 (Plan + session preview)** is complete:
the session is staged into warm-up / main set / cool-down, each with its own colour and its own time
and a chevron; "Why this session?" carries the rationale the sheet used to open with; every week of
the block is a one-line summary with the selected one expanded; and the phase legend names WEEK
RANGES ("Base wk 1–20"), because a swatch reading "Build" only helps if you can match its colour to
a bar, which is the one task a colour-blind runner cannot do. **Phase 3** has landed the Logbook, the
Support/Alfie safety work and the Profile preview; Performance provenance and Support search remain.

⚠️ **`#weekDetail` CARRIED THE CARD STYLING FROM WHEN IT WAS THE CARD.** Once it wrapped a list it
drew a card round every week and `.wk-open` drew a second inside it — the nested cards the brief
exists to remove, introduced by not moving a rule. Its two child rules were also addressed by
POSITION (`> div:first-child`, `> div:nth-child(2)`), which worked only while it held exactly one
week; with a list they landed on whichever week came first, and the second stopped matching at all
because a summary row is a button, not a div. Position is not a name.

⚠️ **THE RATCHET CAME DOWN TO 322** when that subtitle's 12.5px went onto the type ladder. Radii
unchanged at 143. Migrating a screen lowers the ceiling — leaving it high is how a ratchet becomes a
rubber band.

### EIGHT SILENT DEFECTS FOUND BY SURVEYING BEFORE BUILDING (2026-08-08)

Surveying the app against the brief before starting Phase 3 turned up eight faults, ALL of them
behind a green suite of 437 tests, two of them four days old and mine. `test/silent-defects.test.ts`
holds the guards; every one was watched failing against the pre-fix build (0 pass / 8 fail).

⚠️ **NONE OF THEM THREW**, and that is the lesson. Inside one 20,000-line template literal there is
no typechecking and no linting, so the only thing that can see any of this is a test asking the
question a runner would ask.

1. **A MISSING `+` ENDED A RETURN STATEMENT.** `treadmillDistanceHtml` rendered its heading and
   paragraph and stopped — no distance box, no button. **Every treadmill run AND every outdoor run
   that failed to get GPS** (`gpsFallback` lands in `startIndoor`) was logged by time with no way,
   ever, to add its distance. The dead line below it was the ORIGINAL paragraph, left behind when the
   denied/indoor conditional replaced it: it read as harmless duplication and was a severed return.
2. **`w.index === CURRENT_WEEK` compares 1-based to 0-based.** `curWeekNo()` exists to convert. The
   week AFTER the current one was marked current, and in week 1 nothing matched, so a runner in their
   first week never saw "Next". Must also be gated on `TODAY_IN_PLAN`.
3. **`w.plannedDistanceMeters` IS NOT ON `WeekView`** (it is `distanceKm`; the other name is the
   engine's `PlannedWeek` field and does not survive `weekView()`). The week's mileage never rendered.
4. **THE READINESS SCALE HAD A DEAD BRANCH AND COULD NOT REACH ITS OWN TOP.** It branched on
   `soreness === "some"`, which nothing writes — the check-in offers none/mild/moderate/high — so a
   runner answering **Sore scored identically to Fine**. And the base was 4 with no positive term, so
   5 was unreachable: a four-point scale printed as n/5, the same false precision the owner's "whole
   numbers" ruling rejected in the mockup's 7.6/10. ⚠️ **CLAUDE.md's own "exactly five reachable
   values" was describing intent, not the code.** Now none 5 / mild 4 / moderate 3 / high 2, and
   `feelSquare`'s `ready` state is renderable for the first time. Safe at the engine boundary:
   `buildWarmup` only acts on readiness ≤ 2 and the change can only move a runner INTO that band.
5. **`esc()` DID NOT ESCAPE QUOTES** while user text already reached ATTRIBUTES through it — the four
   "your why" answers, the why name, the shoe name. A shoe called `5" Racer` lost its row.
6. **`data-wk` MEANS TWO THINGS** — a week NUMBER on the chart, a workout FORMAT ID on the
   add-a-session library rows — and `wire()` bound it from `document`. `#sheetOv` is outside `#view`
   and survives a render, so any background render while the builder sheet was open rebound those
   rows to `state.planWeek = Number("vo2-10x1")` = NaN and killed the sheet. ⚠️ **There were TWO
   selectors in one line**; fixing one left the aria-pressed sweep.
7. **`$("readySlot").innerHTML` with no such element**, bound on every render to any `[data-seg]`.
   The live check-in uses `data-fseg` by accident of naming, so it has never fired — one natural
   attribute name away from taking the render with it.
8. **THE RED-FLAG SCREEN SAT ON THE FAILURE PATH OF WHAT IT SCREENS.** `alfieAsk` dispatches to the
   remote proxy when one is configured and only reaches `alfieRedFlags` via `alfieLocalAnswer`, which
   the SUCCESS path never touches — so "chest pain" got a language model's reply and no escalation.
   It runs first now, and a hit is answered locally and never sent.

⚠️ **AND A NINTH, IN MY OWN NEW LOGBOOK CODE: `new Date(iso + "T00:00:00")` HAS NO Z.** It parses as
LOCAL midnight, and `toISOString()` on that returns the PREVIOUS day for the whole of British Summer
Time — so the week boundary was one day early for half the year, and on a Monday the "this week"
total silently included Sunday's long run. The biggest run of the week, so it would have looked
plausible almost every time. `todayIso()` and `isoAdd()` are UTC; anything computing a date must be.
Guarded by a **400-day sweep**, because one fixture passes under the bug five days in seven.

⚠️ **`node --check` OVER THE EMITTED SCRIPT BLOCKS IS NOW A TEST, NOT A DOCUMENTED MANUAL STEP.** I
broke the app completely during this work (a dangling `).join("")` left by an edit) and
`node web/app.ts` exited 0, tsc was clean, and **451 tests passed against a page that would not
boot**. A check nobody can forget beats a documented one.

⚠️ **AND EVERY `$("id")` LOOKUP MUST RESOLVE TO A REAL `id=`.** The profile confirm button clicked
`#saveSetup`, which is nowhere in the app: it built, typechecked, passed everything, and did nothing.
Third outing of the invented-identifier trap. The guard names the five string-built ids as exempt.
It also found **`refreshTypePreview` writing into `#typePreview`, which does not exist** — the same
computed-and-discarded trap as `CLASS`, `MASTERS` and `PLAN.notes`. Inert, guarded, NOT built.

⚠️ **FOUR OF THE GUARDS TRIPPED ON THEIR OWN EXPLANATORY COMMENTS**, which quote the strings they
forbid. `fnSrc()` strips comments for exactly this. Two more sliced to a function that turned out to
sit 68,000 characters LATER in the file, swallowing a third of the app.

### THE PROFILE EDIT NOW PREVIEWS, CONFIRMS AND UNDOES (2026-08-08)

⚠️ **`applyProfile` IS PURE; `adoptPlan` AND `recompute` COMMIT.** They are one line apart and the
familiar one is the committing one — and `adoptPlan` fires `syncNativeReminders()` and `syncWatch()`
inside try/catch. Building a preview with it pushes a plan the runner has not accepted to the iOS
notification scheduler and to the wrist, where it becomes what the watch runs from when it stands
alone. Nothing throws; the runner meets it as reminders for sessions they declined. `profileImpact`
uses `applyProfile` only, and a test fails if the other two ever appear in it.

⚠️ **THE UNDO SNAPSHOT IS TAKEN BEFORE THE REBUILD, AND THAT IS THE WHOLE FEATURE.** `seedDone()`
prunes `state.dayOverride` of every session id the new plan lacks and **persists the prune**, so by
the time a toast appears the runner's own reschedules — made on a different screen, the session
sheet's day picker — are already gone from disk. An undo restoring only the profile, which is what
the existing `toastUndo` precedent models, hands back a plan with those moves deleted under a button
labelled Undo. Guarded by ORDERING, not by presence.

⚠️ **`doSaveProfile` WAS THE ONE REBUILD PATH THAT NEVER RESTORED TODAY'S TICKS.** Every other one
brackets `seedDone` with `todayTicks()`/`restoreTicks()`; this one did not, so editing your profile
silently un-ticked the run you had already done today. Fixed in the same change.

⚠️ **`PROFILE_CONFIRMED` IS ONE-SHOT**, cleared the instant `doSaveProfile` reads it. Left set, the
next edit saves silently — the exact behaviour this removes, reintroduced by a variable nobody would
think to look at.

### SUPPORT, ALFIE AND THE CHECK-INS (2026-08-08)

⚠️ **ALFIE'S LIMITS SIT ABOVE `#alfieLog`, NOT INSIDE IT.** `alfieRenderLog()` rebuilds that element's
innerHTML on every message and it is a scroller pinned to its own bottom, so a label placed in there
is destroyed by the first question — the precise moment the brief's criterion is about. The guard
compares the two POSITIONS, not presence.

⚠️ **THE ESCALATION ROUTE IS A BUTTON, NOT A SENTENCE.** The red-flag screener could only be reached
by typing a symptom AT Alfie and having it matched; a runner worried about their knee had no way to
go and find it. The machinery was complete, good and invisible.

⚠️ **THE CONSENT COPY HAD TO BE CHECKED AGAINST THE CODE, AND CHECKING IT WAS THE WORK.** "Saved on
this device" would have been FALSE: `chkValues()` reads the boxes straight out of the DOM and nothing
writes them anywhere, so the answers do not survive leaving the screen. `test/silent-defects.test.ts`
fails on saved / stored / we keep / remembered. A consent line that overstates what is kept is worse
than none — it is the sentence a worried runner reads most carefully.

⚠️ **A HUB CARD NAMED IN NO GROUP DOES NOT APPEAR AT ALL. THIS FILE CLAIMED THE OPPOSITE FOR MONTHS**
— it promised a "More" catch-all, and there has never been one. `viewSupport` renders exactly Alfie,
`HUB_CHECKINS`, `HUB_LEARN`, `HUB_TOOLS` and the Safety footer, so an entry added to `SUPPORT_HUB`
without naming a group ships as an unreachable page with nothing looking wrong. Corrected 2026-08-15
and guarded by `test/support-hub.test.ts`… which is to say `test/support-tools.test.ts`, whose first
test fails on any hub id that no group names.
⚠️ **`why`, `connect`, `shoes` and `data` are ungrouped ON PURPOSE** — they are rows on the Profile
screen, where a thing about the runner belongs, and a code comment records that `why` was moved there
deliberately. They are the reason the guard carries a named exemption list and then checks each of
those four is genuinely reachable from Profile, rather than demanding every entry be grouped.

### THE LOGBOOK'S TOTALS ARE NO LONGER BOUNDED BY THE 50-RUN CAP (rewritten 2026-08-15)

⚠️ **THE CAP IS STILL 50 RUNS, BUT THE FACTS OF EVERY RUN ARE NOW KEPT FOREVER.** `saveRuns()` still
slices `interun_runs` to 50, because a run carries its GPS route and heart-rate series (~1.7 KB). It
also calls `syncHist()`, which merges each run into **`interun_hist_v1`** — one ~63-byte row of
`{i,d,k,s,t,e}` (id, date, km, seconds, type, elevation), **never capped**. Five years at four runs a
week is about 65 KB. `logTotals`, `logWeekBuckets` and `logStreakWeeks` all read `state.hist`.
- ⚠️ **It is written INSIDE `saveRuns()`, not at its fourteen call sites**, so a fifteenth cannot
  forget. The runs are written FIRST, in their own `try` — losing the history must never cost
  somebody the run they just finished.
- ⚠️ **`deleteRun` must call `histForget(run)`**; merging never deletes, so without it a deleted run
  counts toward every total forever. Undo needs no partner call — the run returns to `state.logged`
  and the next merge re-adds it.
- ⚠️ **`state.hist` is the in-memory copy and readers must use it.** Re-parsing a thousand-row store
  on every render costs most for the people who have used the app longest.
- ⚠️ **THE OLD "Last 50 runs" THIRD COLUMN DESCRIBED HERE HAD ALREADY BEEN REMOVED** before this was
  written, leaving only an orphaned `.lb-cs` CSS class. Both facts in that sentence were stale.

⚠️ **`logStreakWeeks()` READ THE CAPPED STORE AND THEREFORE GOT SHORTER THE MORE CONSISTENTLY SOMEBODY
RAN.** Measured against a genuine 40-week streak: it displayed **11 weeks**, and a runner going out
seven days a week topped out near seven. The one number whose job is to reward consistency was being
reduced by it, silently. Fixed 2026-08-15; `test/run-history.test.ts` proves the streak does not
depend on `state.logged` at all.

⚠️ **TWO SCREENS MUST REFUSE TO INVENT A REST DAY, and the store being uncapped does not remove the
need.** History still starts when the runner did. The month calendar will not page back past the
first recorded run, and Progress captions any range that reaches further back than the records do —
otherwise a flat line reads as months of not running rather than months of no data.

⚠️ **THE TRAINING LOG ONLY MAKES A RUN TAPPABLE IF ITS FULL RECORD SURVIVES.** History is uncapped but
`state.logged` is still 50, so on a real training year most days describe a run whose map and splits
are gone: measured on an eight-month fixture, **148 dots, 50 openable, 98 landing on "Run not
found."** Those days keep their distance and are `aria-disabled` spans, never buttons — the same rule
`test/design-system.test.ts` already enforces on session rows.

⚠️ **CONSISTENCY IS NEVER TAKEN FROM `state.done`.** `seedDone()` rebuilds it at every boot by marking
every non-rest session dated before today as done, run or not — so a figure from there reads 100% for
somebody who has not run at all. Logged runs against `RAW.weeks` is the only honest pair. And days
that have not happened yet are not counted, or every week reads as a failure until Sunday. It states
the evidence ("2 of 4 planned runs done this week"), never a percentage.

⚠️ **RUN ROWS CARRY AN ID, NOT AN ARRAY INDEX.** The index was already documented as "not a handle"
because `state.logged` is unshifted whenever a watch run arrives; filtering breaks it a SECOND way,
because position in the rendered list stops matching position in the array — deleting the third row
of a filtered list would delete the third run of the store. `migrateRunRoutes` backfills ids on runs
logged before they existed.

### PHASE 3 IS COMPLETE; PHASE 4 IS HALF IN (2026-08-08)

Performance, Support search and the accessibility pass landed after the notes above.

⚠️ **EVERY PART OF THE PERFORMANCE "PROVENANCE" WORK WAS ALREADY COMPUTED AND DISCARDED.** Each
dimension is an `Estimate` carrying `.low/.high/.confidence/.method`; `RC.rangeText` exists to format
exactly that and had **zero callers**; `FITNESS.summary` is a ready-made honest provenance sentence
rendered nowhere; and `uiCoachNote`, built in Phase 0 with all its states, had no production caller at
all. The screen was three numbers with no source, no date and no uncertainty.

⚠️ **A NUMBER WITH NO DATE READS AS A MEASUREMENT OF TODAY.** All three dimensions come from ONE input
— the 5 km time typed into setup, or a 2 km trial — so the meter labelled "endurance base" only ever
moves when that input changes, however much training has happened.

⚠️ **A SEEDED ANCHOR IS NOT EVIDENCE.** `buildProfileFromDraft` seeds a 5 km time for a beginner and
sets `noRecent` — a time nobody ran. This app already refuses to raise adaptive flags off a seeded
anchor; printing a fitness estimate from one as measured is the same mistake somewhere else.

⚠️ **`durability` IS PERMANENTLY EMPTY** (`confidence` is always `"none"`; nothing computes it). The
old copy — *"We'll learn this from your long runs"* — was a promise the app never keeps. It is the
`unavailable` state now and says **why**: no method behind it yet, rather than not enough data.

⚠️ **`refreshTypePreview` HAD NO CONTAINER.** Wired to three call sites including `oninput` on the two
fields above it, it computed `classifyRunner` and `assessMasters` on every keystroke and returned at
`if (!tp) return` — `#typePreview` was nowhere in the markup. That is the only place `CLASS` and
`MASTERS` were ever going to be read, so this trap was holding its own last two examples. It also
matters because `classifyRunner` caps self-assessment at tier 4 and this panel is where the app was
supposed to SAY so. Given its container.

⚠️ **THE `$("id")` GUARD HAD TO BE RESTATED, because its first version rejected a correct fix.** The
invariant is **"something produces this id"**, not "it appears as a literal `id=`" — several real ids
are string-built (`uiActionBar`'s `id`, `uiDecisionHero`'s `actionId`), and a hand-written exemption
list goes stale the first time somebody adds a builder and then gets deleted rather than updated.
⚠️ **And the obvious fix for it tripping on a comment — strip comments first — was tried, MEASURED and
REVERTED:** a regex doing that over 1.6 MB of generated page ate real markup and reported sixteen live
ids as missing. Far worse than the false positive. The app's comment was reworded instead.

⚠️ **SUPPORT SEARCH READS THE ARTICLE BODIES.** Somebody typing "gel" is not looking for an article
called that. `GUIDES` and `SUPPORT_HUB` are both DATA, so the index is a filter — no backend, exactly
as the owner said. While searching, the hub groups are **hidden, not filtered**: a grid that quietly
loses eight of its eleven tiles reads as the app having lost them. A guide is keyed on its **slug**
now, so a result can open the right one. ⚠️ `ICON.search` **did not exist**, so `(ICON.search || "")`
drew an empty slot in silence.
⚠️ **16px ON A SEARCH FIELD FAILS THE TYPE RATCHET, and both constraints are real** — under 16px iOS
auto-zooms and pinch is disabled, so the runner can never zoom back. `var(--t-card)` is **17px**: on
the ladder AND above the floor. Do not widen the ladder to admit 16px.
⚠️ **Re-rendering on every keystroke rebuilds the field under the runner's finger**, so the caret is
captured and restored — otherwise every character types to the front of the box.

⚠️ **THIRTEEN FORM LABELS NAMED NOTHING.** The setup form is `<div class="q"><label>Age</label><select
id="s_age">` — a label that is a SIBLING of its field with no `for`, so a screen reader announces an
unlabelled combo box. It is the most form-heavy screen in the app and the first one a runner meets.
`linkFormLabels()` fixes it **at runtime**, so it cannot drift and covers questions added later.
⚠️ **It must re-run wherever form markup is REPLACED** — the goal block is rebuilt after `wire()`, which
is why its three fields stayed unnamed while the static ones above them were fixed.
⚠️ **FOUR GROUP SHAPES, NOT ONE**: `.seg`, `.opts`, `.statuscards`, `.coachsel`. Written against the
first two it left the two biggest questions on the screen — what kind of runner you are, and which
coach speaks to you — announced as unlabelled buttons.

⚠️ **NOTHING HAD A 44px HIT AREA** despite `--tap` existing since Phase 0: icon buttons 36, back button
20, Alfie chips 35, logbook filters 34, a calendar tick 24, segmented buttons 38. **THE HIT AREA GROWS,
NOT THE BOX** — growing the boxes relayouts the top bar and every segmented control.

**Measured clean:** no horizontal page scroll on any screen with a 40-character name and 100-character
free-text answers; every wide element sits inside a deliberate scroller (`#chart`, `.weekstrip`).

**Still open in Phase 4:** content-preserving transitions (160–220 ms), and Dynamic Type — the app is
px throughout, so it does not honour the phone's text-size setting at all. That is 443 font sizes and
a large regression risk; the brief itself scopes it separately.

### PHASE 4 IS COMPLETE — THE REDESIGN IS DONE (2026-08-08)

⚠️ **THE TYPE LADDER IS THE DYNAMIC TYPE MECHANISM, and that is the payoff for having built one.**
Every size in the app is px, so it honoured the phone's text-size setting nowhere at all. The seven
tokens are now `calc(Npx * var(--tscale))`, so every screen already migrated onto the ladder scales
for free — and the off-ladder ratchet gains a second meaning: an off-ladder value is no longer merely
inconsistent, it is one that **does not grow for somebody who needs it to**. Do not convert the 443
individual sizes; migrate screens onto the ladder instead.

⚠️ **`font: -apple-system-body` IS THE ONLY THING THAT TRACKS DYNAMIC TYPE INSIDE A WKWebView.** `rem`
follows the page, not the phone, and there is no API to ask. An off-screen probe is measured at boot
and on `visibilitychange` — **iOS never notifies a web view that the setting changed**, so returning to
the app is the only moment it can be caught.

⚠️ **CLAMPED TO 1.0–1.3, WHICH IS A LIMITATION, NOT A PREFERENCE.** The app is full of fixed-height
controls (the 44px target, the nav, the live hero), so an unclamped 235% overlaps rather than reflows.
Never below 1 either. Measured at the cap across six screens: no horizontal page scroll, nothing
escaping a scroller. Lifting the cap means making those controls reflow first.

⚠️ **`.view-in` MUST BE REMOVED, A REFLOW READ, THEN ADDED.** Otherwise a second render inside the
180 ms window finds the class present, the animation does not restart, and the screen simply appears —
which is most tab switches, because `render()` is called from many paths.

⚠️ **TWO HAPTICS WERE SILENT IN THE NATIVE APP.** The stretch player called `navigator.vibrate`
directly and **WKWebView has no vibrate API at all**, so the guided routine buzzed in a browser and did
nothing on the phone. `haptic()` and its native bridge is the only path that reaches a real generator;
a test allows exactly one raw call, the one inside `haptic()`.

**`test/silent-defects.test.ts` now holds 24 guards** covering every defect found in this work, each
watched failing against a deliberate re-break before being believed.

### The seven mockup features that do not exist — his ruling, 2026-08-08

*"I would build those features in advance and leave a place holder message like coming soon"* — build
the shell now so the navigation is complete, and fill in behaviour later.

⚠️ **BUT THEY ARE NOT ALL THE SAME THING, AND THREE NEED NO PLACEHOLDER AT ALL.** Treating them
uniformly would add seven unfinished surfaces where three could simply be finished — and a
"coming soon" on something the app can already compute is worse than no feature, because it says the
app cannot do a thing it demonstrably can.

| Mockup feature | Verdict | Why |
|---|---|---|
| Logbook period totals, consistency, filters | **BUILD IT** | Every run is in `interun_runs` with `dateIso`, distance, time and type. Nothing is missing. |
| Support search | **BUILD IT** | The articles are markup in the build; a client-side index over them needs no backend. |
| Apps & devices | **BUILD IT, partially** | `WatchBridge` already knows `isPaired` / `isWatchAppInstalled`. Show the real state; "coming soon" only for the things that are not the watch. |
| Subscription / PREMIUM badge | ❌ **CUT** | *"Leave the subscription one out.....thats not something we are doing (yet)"* (owner, 2026-08-08). Not a placeholder — it does not appear at all. Do not reinstate it from the mockup. |
| Community | **PLACEHOLDER** | Needs a backend the app deliberately does not have. |
| Shoes | ✅ **BUILD IT — "Shoe Rack"** | *"I want the shoes one....it will be called 'shoe rack' and it will allow users to choose what trainers they're wearing and be able to track the milage in them so they know when to retire the trainers"* (owner, 2026-08-08). His name, his framing — keep both. |
| Plan move / swap / skip + impact sheet | **ENGINE WORK, not a placeholder** | The engine can rebuild a plan; it cannot move one session and describe the consequence. The largest genuinely new capability in the brief. |

### The readiness score is a WHOLE NUMBER OUT OF FIVE (owner, 2026-08-08)

*"The readiness score needs to be whole numbers."*

⚠️ **AND THE SCALE IS FIVE, NOT THE MOCKUP'S TEN.** `readinessScore()` already returns a whole 1–5,
built from two questions worth ±2 each — so there are exactly five reachable values. Rescaling to /10
would print 2, 4, 6, 8, 10: a ten-point scale with five possible answers, which is the same false
precision as the mockup's "7.6 / 10" wearing a different disguise. The brief's own insight contract
(meaning, evidence, freshness, confidence) argues against it. Show `n/5` with the plain-language
label beside it. If the inputs ever grow, the scale can grow with them.

⚠️ **A "coming soon" placeholder was REMOVED on 2026-08-08** (the stretch-video box, offered after
every run) because the TestFlight audit called it the most visible unfinished surface in the app, and
separately predicted the Community tab's "on the way" would be a leading piece of tester feedback.
Adding placeholders is therefore a deliberate reversal, made safe only by the redesign landing BEFORE
TestFlight. If that ordering ever changes, revisit this.

## THE CSS TOKEN GUARD, AND WHY THE RATCHETS WERE BLIND TO IT (2026-08-15)

⚠️ **AN UNDECLARED CUSTOM PROPERTY INVALIDATES THE WHOLE DECLARATION, SILENTLY.** `var(--r-sm)` was
invented and used four times — **two of them in the plan drag-and-drop that had already shipped in
build 373**, where it left the drag highlight and the floating card with square corners. It passed the
build, the typecheck, 573 tests and a screenshot review, because "slightly less rounded than intended"
is not something an eye catches. Chasing it found `--wc`, used three times in the weather CSS and
declared nowhere, which had made the bullet dots on the weather advice invisible.

The radius and type ratchets count **literal** off-ladder values, so they are structurally incapable
of seeing this. `test/design-system.test.ts` now asserts every bare `var()` resolves.
⚠️ **DECLARATIONS ARE SCANNED ACROSS THE WHOLE PAGE, USES ONLY IN THE STYLESHEET** — nine tokens
(`--hc`, `--phase`, `--rc`, `--p` and friends) are legitimately set per element as inline
`style="--hc: …"`, and a stylesheet-only scan reports every one of them as missing.

## THE WELCOME-BACK SCREEN LANDS ON TODAY BY ITSELF (owner, 2026-08-21)

*"when the app loads, when the welcome back message comes on with the quote, I want that screen to last 4
seconds before automatically landing on the today page. I've decided i don't wan't the user to keep
needing to press the lets go button."*

`WELCOME_BACK_MS = 4000`, a `setTimeout` in `showWelcomeBack`, and the `#wbGo` button is gone.
**Measured on the served build: the welcome appears at 2.3s, holds 4.6s (4.0 plus the 0.5s cross-fade),
and Today is up at 6.9s with `state.tab === "today"`.**

⚠️ **THE WHOLE LAUNCH IS WHAT THE RUNNER FEELS, NOT THE 4000.** The splash holds 2.2s before this appears,
so a return to the app is now ~6.9 seconds to Today where it used to be ~2.5 plus however long the runner
took to tap. That is the cost of the ask; `WELCOME_BACK_MS` is the one constant to lower if it ever feels
long, and the figure is written beside it so nobody has to rediscover it.

⚠️ **THE SCREEN IS STILL TAPPABLE, AND THAT IS NOT A CONTRADICTION OF THE ASK.** He removed the
REQUIREMENT to press something, not the ability to move on — so `ov.onclick = dismiss` skips the wait with
no control on screen to look at and wonder about. Nobody impatient is held for four seconds.

⚠️ **THE BUTTON IS DELETED, NOT HIDDEN,** and its `.wb-cta` rule went with it. A control that is merely
invisible is still announced by a screen reader and still reachable by keyboard — and an orphaned style
rule is what the next screen copies.

⚠️ **THE FIRST-RUN WELCOME IS DELIBERATELY UNTOUCHED.** Its `#welcomeGo` leads into the setup wizard,
which is a choice rather than a pause; auto-advancing somebody into a form is worse than asking them to
tap. Guarded, so a future tidy-up cannot make the two consistent by breaking the one that should not
change.

⚠️ **THE TIMER IS CLEARED ON A TAP**, so nothing runs against a node that has been removed — the `gone`
flag already made a second dismissal harmless, this stops the work happening at all.

⚠️ **AND THREE OTHER PLACES NAMED `#wbGo`, WHICH IS HOW A REMOVAL BREAKS A HARNESS.**
`tools/story-shots.mjs`, `tools/debrief-shots.mjs` and this file's own Playwright recipe all clicked that
button to get past the welcome. All three now click `#welcomeback`, the overlay itself. **Grep for an id
before deleting it** — the app was clean, the tooling was not.

## The readiness bar on the How you feel sheet (pc-feel-meter-light, 2026-11-19)

`.meter` / `.meter > i` (white on a 30%-white track) were made for the coloured readiness card (`.band`, painted `--bc`). The
How you feel sheet (`feelSheetHtml`) draws the same bar on the plain sheet (`--surface`), so in light mode it was white on
white: measured fill rgb(255,255,255) on a white sheet, 1.00:1. Dark mode showed it only because its sheet is dark.

- **Fix: two sheet-scoped rules beside `.meter`**: `.sheet .meter { background: var(--surface-2) }` and `.sheet .meter > i {
  background: var(--bc, var(--accent)); border-radius: var(--r-pill) }` (a ladder radius: the
  design-system ratchet refuses a new raw `5px`) — the band colour the sheet already set inline (`--bc`) on the
  design system's own bar track, as `.ui-bar` does (same 7 px, same radius). The card keeps its white bar (`.meter > i`).
- ⚠️ **Measured on the rendered sheet:** light — ready 3.37:1, ease 2.76:1 against the white sheet (steady 3.16, rest 5.11 from
  the tokens); dark — ready 7.37, ease 7.27. Ease under 3:1 in light is the same orange `.ui-bar.watch > i` already uses on light
  ground; the band's headline and advice say the same thing in words.
- Guarded by `test/feel-meter-light.test.ts`, read like `test/contrast.test.ts`: the generated CSS and the
  `:root[data-theme]` token blocks, every band reached by answering the sheet, the bar's colour resolved as the browser would
  (most specific `.meter > i` rule that can match inside `.sheet`, then the last); at least 2.5:1 in both themes. Re-broken
  (the two rules removed): "light, ready: the bar is 1.00:1 against the sheet — it cannot be seen at all".

## A screen fades in when you arrive, not every time it redraws (pc-redraw-fade, 2026-11-20)

`render()` ended in `viewEnter(v)` for the five tabs and Profile, and `viewEnter` replays the 180 ms `viewIn` (take
`.view-in` off `#view`, read layout, put it back) — on EVERY render. So any redraw of the screen the runner was already on
blinked it from opacity 0: a day tapped in Today's week strip, a Logbook filter, a sheet closing, and Today on every update
from the watch during a wrist run (`window.__interunWatchLive` redraws Today each tick, about every 2 s). Found while fixing
the Connected apps loop (end of `notes/strava-and-alfie.md`): it is what made 24 redraws a second look like flicker.

- **Fix: one answer to "is this a different screen?", used twice.** `const sameScreen = scrollKey === LAST_SCROLL_KEY;`
  feeds the scroll (`keepScroll`) and the fade (`viewEnter(v, !sameScreen)`); `viewEnter(v, arrived)` returns unless
  `arrived`. A redraw leaves `.view-in` alone, so an arrival still under way runs to its end instead of starting again from 0.
- ⚠️ **A local handed to `viewEnter`, never a top-level flag it reads.** `wire()` runs between the key and `viewEnter`, and a
  `render()` it causes is a same-screen redraw; through a shared flag that inner redraw would swallow the arrival around it.
  Re-broken that way, the test's nested-redraw case fails.
- **What counts as arriving is the scroll key**: tab, screen, Support page, Logbook sub-tab, run, wizard step. A Logbook
  sub-tab or a Support page fades; a filter, a week-strip day or the Plan page's week does not. Re-tapping the tab you are
  already on is a redraw now (no fade), as it already was for the scroll. The screens that never had a fade (calendar, run
  debrief, the wrist mirror and the rest) still have none, and coming back from one to a tab fades. Reduce Motion unchanged.
- **Measured in a browser at 375×812, light and dark**, the same probe on the fixed build and on the build before it
  (HEAD's `docs/index.html` served from the scratchpad). Restarts counted by the identity of `#view`'s `viewIn` animation in
  `getAnimations()` before and after each step (a restart is a new object), redraws by a MutationObserver on `#view`. Fixed:
  **11 of 11 moves fade** (the five tabs, Profile, two Logbook sub-tabs, back from the wrist view) and **0 of 20 redraws do**
  (two week-strip days, three `render()`s, Profile, the Logbook's Filter button twice and two filter chips, nine updates from
  the watch on Today through the real `__interunWatchLive`, the run ending). Before: 20 of 20 redraws faded, 9 of 9 watch
  updates. The Logbook's Filter button only shows with runs; three were added through the app's own `saveManualRun`.
- ⚠️ **The hidden in-app Browser pane draws no frames**: 0 animation-frame callbacks in 600 ms, `document.timeline.currentTime`
  0, every animation frozen on its first frame (so `#view` reads opacity 0). `animationstart` never fires there and a
  screenshot is blank or stale — but animation identity still works, because `getAnimations()` flushes style. That is why the
  count, not a picture, is the evidence; a still picture cannot show a blink anyway.
- **Guard: `test/redraw-no-fade.test.ts`** runs the real `render()`, `viewEnter()`, `watchLiveActive()`,
  `window.__interunWatchLive` and the wrist view's back button, lifted from the built page with the top-level lets they read,
  inside a `with` scope whose stand-ins draw a marker per view builder. `#view` is modelled as the browser treats an
  animation: it restarts at a style recalculation that finds the class present after one that found it absent
  (`viewEnter`'s layout read, and the end of the task). It sweeps every screen named in `render()` and every tab (both
  derived), and checks that every `viewEnter` call sits in `render()`, passes `!sameScreen` and was reached. Re-broken twice,
  copying `web/app.ts` aside and back: the old `viewEnter` (ignoring `arrived`) fails 4 of 8, "Today blinked on 9 of 9
  updates from the watch"; a shared top-level flag fails 2, "an arrival with a redraw inside it did not fade in".
- `test/silent-defects.test.ts`'s static guard "a render of the same screen keeps its scroll position" now reads the
  `sameScreen` form; the behaviour is also run for real in the new test.

## Toasts were drawn behind sheets and full-screen overlays (2026-11-20, his yes)

Found while fixing the Strava sheet (notes/strava-and-alfie.md, the same day). `.app-toast` was **z-index 70, the bottom
sheet's own number**, and `toast()` and `ensureSheet()` both append to `.app` the first time they run, so page order
settled the tie: after any toast that came before the session's first sheet, every later toast sat hidden behind an open
sheet. Proved in a browser with the toast's `pointer-events` switched on for the probe (it is `none`, so
`elementFromPoint` otherwise sees straight through it — a probe that cannot see the thing it measures): the hit at the
toast's centre was the sheet's own text. The full-screen overlays covered it outright — share studio 92, club editor 96,
photo library 97, club question 98 — though they raise toasts of their own ("Those could not be read from your
library.", "That video could not be read.").

- **Fix: `.app-toast` is z-index 99** — above every layer the runner can act in, below only the launch splash (100), the
  run's count-in (120) and the calendar's drag ghost (300). `.app` sets `position: relative` and no z-index, so it forms
  no stacking context and every fixed overlay's number compares directly, whether it was appended to `.app` or `body`.
- The z-index ladder as of this change: topbar/bottom nav 20 · debrief nav 30 · live pill, trial overlay 60 · sheet 70 ·
  session guide 80 · recap story, welcome, club story 90 · share studio 92 · photo lightbox, plan moment 95 · club
  editor/viewer 96 · club photo library 97 · club question 98 · **toast 99** · splash 100 · count-in 120 · drag ghost 300.
- **Guard: `test/toast-layer.test.ts`**, derived from the built stylesheet (comments stripped first — they quote numbers):
  the toast is above the sheet, and every other z-index is below the toast unless it is in `ABOVE_ON_PURPOSE`
  (`.splash`, `.countin`, `.cal-ghost`), so a new overlay above toasts fails until somebody decides. A sanity test checks
  the known layers were all found (a parser that ate the stylesheet would otherwise pass). Re-broken (back to 70): "the
  toast (z 70) is not above the sheet (z 70)" and ".welcome (z 90) is drawn over toasts".
- Checked in the in-app browser at phone size, light and dark, in the order that hid it (a toast before the first sheet):
  "That must be an https:// address." shows over the open Strava sheet. Toasts now also show over the welcome-back
  screen; none fires during a normal launch (no `#appToast` existed at boot in any run).

## The session sheet's travelling outline (owner's ask, 2026-11-30)

> ⚠️ **Superseded the same day** by "The moving line at a steady pace" below: the conic-gradient mechanics described
> here (`@property` angles, `::after` lights, `.sd-lights`, `--rr-r`, `syncMovingLines`) are gone. The rest stands.

He wanted the session detail on a session's sheet to catch the eye on opening: "a pulsing line that travels around that
section, in the app's two secondary colours, blue and red". Built web-only.

- **What it wraps.** `sessionStages()` now returns `{ lead, cards }`. `sessionDetailHtml(cards, why)` puts the step cards
  and the Why row in one `.sd-detail`; the easy run's quiet "no warm-up needed" sentence is the `lead` and stays ABOVE the
  frame (a sentence inside it sat 4px from the line). A lone Why row and the strength exercise list (rows, not cards, with
  text to the edge) get no frame. `sessionSheetHtml` composes `body + sessionDetailHtml(cards, whyThisSession(sess))` where
  the cards and Why row always were.
- **Three layers, all absolute, 4px outside the cards** (`inset: calc(-1 * var(--s1))`, radius `--r-card + --s1`, so the
  corners stay concentric; no taps): `::before` the quiet line (a 135deg gradient `--steady` → `--eff-hard`, 0.5),
  `::after` the two crisp lights (a conic gradient turned by the registered `@property --sdo`), and an empty
  `<span class="sd-lights">` LAST in the block carrying their glow. ⚠️ **A blur has to sit on the PARENT of the masked
  ring** — on the ring itself the mask runs after the filter and cuts the glow away (the older `.start-btn::before`
  `drop-shadow` has this problem). The glow is `z-index: -1` inside the block's own stacking context (`isolation:
  isolate`), so it shows only in the gaps and never over a card.
- ⚠️ **Nothing moves, measured:** with and without the wrapper every card, the Why row and "Move to another day" sat at the
  same place on an interval session, easy + strides, a tempo with a briefing card and a long run with a fuelling card.
  `isolation` makes a stacking context, not a block formatting context, so the cards' margins still collapse through it.
- **How long:** 2.6s a lap, three laps, a gentle 1 → 0.7 pulse, then the lights fade and the line comes up from 0.16 to 0.5
  (about 8 seconds). Not for ever: a light still circling while the runner reads competes with the words. No `infinite`.
- **When:** `openSessionSheet` adds `.play` to the node it has just written, so every opening starts from the beginning;
  the in-place redraws (`reopenSessionSheet` after a picker's Back or Expand with Alfie, the heat card's clear) do not, so
  the lights never replay while the runner reads something else. A class on a fresh node, no listener.
- **Reduced motion:** every animation is `none`, and the still two-colour line at full strength is the whole effect.
- **Seeing it:** the in-app pane reported the page `hidden`, so its screenshots were stale; headless Chrome over CDP took
  them (light, dark, reduced motion), with the animations paused at fixed times via `getAnimations()` + `currentTime`.
- **Guard: `test/session-outline.test.ts`** — the real `sessionStages` / `sessionDetailHtml` / `whyThisSession` lifted
  (dependencies derived) over real plan sessions and the engine's own `buildWarmup`; the composition and the one `play`
  starter; the outline's colour vars are exactly `--steady` and `--eff-hard` and declared in all four theme blocks; every
  animated outline rule is stopped under reduced motion; the wrapper sets only `position` and `isolation`. Re-broken six
  ways (Why row outside, an undeclared red, no reduced-motion rule, lights never started, a margin on the wrapper,
  `--eff-hard` missing from the dark `data-theme` block): each caught with its own message.

## The moving line on buttons, this week and today (owner's ask, 2026-11-30)

> ⚠️ **Superseded the same day** by "The moving line at a steady pace" below: the conic-gradient mechanics described
> here (`@property` angles, `::after` lights, `.sd-lights`, `--rr-r`, `syncMovingLines`) are gone. The rest stands.

"A moving line that circulates the buttons on pages where they exist ... using the primary colours of the app", and on
"the current week ... on the plan page along with the current day on 'this week'". Built web-only, the same day as the
session outline above.

- **The colours:** `--accent` (DESIGN.md: "Brand green — primary actions, highlights", four theme blocks) and a lighter shade
  of it, `color-mix(in srgb, var(--accent) 62%, #fff)` (as `.primary`'s own highlight is made). One light in each, opposite,
  on a conic gradient turned by the registered `@property --rr`; a lap every 5s, a 1 → 0.6 breathe.
  ⚠️ **NOT `--mark`.** The first build used the logo's teal as the second light and `test/community.test.ts` failed it:
  the brand-mark gradient MEANS "live or unseen" in this app (an unseen story, the live plan block, the launch marks).
  ⚠️ **A second bare rule for one class trips `test/community.test.ts`'s duplicate-class ratchet** (20): the corners of
  `.guide-next`, `.wk-sum` and `.wk-open` sit in those components' own rules, not beside the line. **For ever, by design:** it marks where to act and
  where you are, so it stays while you are there (the session outline, by contrast, plays on opening and settles).
- **What wears it (one `::before` rule):** `.primary` that is not `.road-later`, `.share-btn`, `[disabled]` or
  **repainted inline** (`[style*="background"]`: Cancel/No are `.primary` painted grey, Finish is orange, and the red
  confirm for deleting something is `.primary` too); the sheet's go-toned Start bar; Today's View session
  (`.ui-hero-act` — ⚠️ NOT `.primary`, which the first pass assumed); `.ap-yes`; `.guide-next`; `.fit-banner .fb-yes`;
  `.wk-sum.cur` and `.wk-open.cur` (this week as a row AND opened out — `weekList` now adds `cur` to the open card with
  `weekSummaryRow`'s own test); `.weekstrip .d.today`. Not the small green icon buttons in lists or chosen options.
- **Geometry:** `inset: -3px`, 2px thick, `pointer-events: none`, `will-change: transform` (its own layer, so a frame
  repaints the line, not the page). The corner is `calc(var(--rr-r, 14px) + 3px)` and each element declares `--rr-r` as
  its own radius, including the screens that re-shape one (`#saveProfile` 15px, the Today hero's start button 16px, the
  hero week strip's days 12px, the plan page's open week 18px). Elements gain only `position: relative`.
- ⚠️ **The old "marching" outline on `.start-btn::before` is gone:** accent beside an accent button and white on a white
  card, so nobody could see it, and its hero override still read `var(--ma)` — an unresolvable var() turns the WHOLE
  background to nothing rather than falling back. Its two literal corners went with it: **the radius ratchet came down
  from 143 to 141.**
- **One clock:** every render rebuilds `#view`, so each ringed node is new and its animation would start at 0deg on every
  redraw. `syncMovingLines()`, called at the top of `wire()`, sets `startTime = 0` on the `rrSpin`/`rrBreathe` animations
  inside `#view` only (a sheet's Start bar starts when its sheet opens and is left alone). Measured in headless Chrome:
  `render()` replaced the View session node and its light stayed at 38°. No listener.
- **Reduced motion:** no line at all (each element keeps its own still mark: the green fill, the week's border, today's day).
- **Guard: `test/moving-lines.test.ts`** — the ringed set and its exclusions, reachability of each class, the colour (only
  `--accent`, white only mixed into it, never `--mark`) and its token blocks, every `--rr-r` equal to its element's real radius AND every radius re-shape of a ringed element covered,
  reduced motion, the clock, nothing moves, no second `::before` painting. 9 of 9 re-breaks caught (with the chip's).

## The moving line at a steady pace — one SVG line, not a turning gradient (owner, 2026-11-30, later)

After seeing the first build: "the other moving lines need to move at a consistent pace", and for the session outline
"I don't want two separate lines moving around. I want the blue and red colours to merge into each other as a gradient.
with one moving line, moving at a consistent pace."

- ⚠️ **A conic gradient sweeps a constant ANGLE**, so on any rectangle its light rushed along the far edges and crawled round
  the near ones, and stretched with them. Not tunable away: the fix is a different technique.
- **Now:** the `mline*` functions (beside the launch wiring, after `syncThemeColor`) draw an `<svg class="mline">` as the
  element's last child, 3px outside it (4px for the outline), its box set INLINE from the element's own size (so
  `.primary svg`'s 18px icon rule cannot shrink it). The line is the rounded rectangle at the element's own corner + the gap
  (`mlineRect`, read from `getComputedStyle(el).borderTopLeftRadius`, so no `--rr-r` list to keep in step), its length the
  browser's own `getTotalLength()`. The light is a run of short abutting dashes (`mlinePlan`), each animated by WAAPI from
  its offset to offset − length, linear: **the same pixels per second everywhere** — `MLINE_SPEED` 120 px/s for every
  green light (a lap of at least `MLINE_MIN_LAP` 3.5s, so today's small day does not race), and 2.6s laps for the outline.
- **The outline is ONE light**, blue at its head melting into red behind, `color-mix(in oklch longer hue, …)`: blue,
  violet, pink, red. ⚠️ **Mixed in sRGB its middle was a muddy grey-brown** (measured rgb(130, 124, 115)) and read as a
  dull smear. The still line uses the same blend (`linear-gradient(135deg in oklch longer hue, …)`), after a plain
  gradient as the fallback for a browser without gradient interpolation.
- ⚠️ **Stripes:** ten segments per light showed as stripes (each a step in shade), and an element `opacity` per segment
  left darker seams where neighbours met. Now 22 segments per green light (about 3px), 40 on the outline, the fade baked
  into each colour (`color-mix(..., transparent)`), no overlap. The outline's glow is a second, blurred SVG behind the
  cards (`z-index: -1` in the block's stacking context), from every other segment, twice as long.
- **When:** a MutationObserver (childList + `class`/`disabled` attributes, ignoring records that only touch `.mline`)
  and a ResizeObserver, both started ONCE (`try { mlineStart(); } catch (e) {}`), never from `wire()`. A line is rebuilt
  only when its element's size or corner changes (`data-k`), so a light is not restarted idly. Green lights start at
  document time 0 (a redraw that rebuilds a button carries on where its light was); the outline's at the moment its sheet
  opened (`el.__mlT0`), three laps (`MLINE_DETAIL = ".sd-detail.play"`), so a stage opening mid-lap continues it.
- **Reduced motion:** `mlineDraw` draws nothing (and the stylesheet hides `svg.mline`); the outline keeps its still line.
- **Checked in WebKit**, not only Chrome: Safari on the iPhone 17 Pro simulator (iOS 26.5) served a copy of the build
  with a seed page — the outline's single light blending blue → violet → pink → red, then settling to the still line in
  the same blend; the green lights moving between frames on View session and today's day.
- **Guard: `test/moving-lines.test.ts`** (rewritten): the real `mlineRect`/`mlinePlan` with their constants — every green
  light's speed equal (above the shortest lap), two opposite lights of equal dashes ≤ 64px, the length an independent
  perimeter, the dashes sliding one line length per lap linearly; the outline one contiguous light from `--steady` to
  `--eff-hard` in oklch longer hue, fading at its tail; the green colours only `--accent` and its lighter shade; the
  selectors, exclusions and reachability; started once, never from `wire()`, its own SVGs ignored; reduced motion; the
  conic build gone. 7 of 7 re-breaks caught on this version (16 of 16 across both).
- **Found on the way (Road Map `pc-mobility-unwell`, not changed):** a mobility session's sheet shows the warm-up card
  "You have told us you are unwell or sore…": `warmupCardFor` returns null for mobility ON PURPOSE, and `warmupHtml` reads
  null as the unwell gate. A health message shown to someone who said no such thing; the wording is the owner's to approve.
- **Brighter and longer (his next ask, the same day):** "I'd like the green lines to be a brighter green colour and for the
  circling line to be much longer (where they're almost touching each other as they move)". The green lights are now
  `--accent-bright` — a NEW token, in all four theme blocks: `#17c29d` light (about 2.3:1 on white, against the deep
  `#0c7b70` brand green's 5:1 — it read as a dull line) and `#4feccf` dark. Not `--signal-*` (DESIGN.md: dark media only)
  and not `--mark` (live or unseen). Each light is `len / 2 - min(14, 4% of len)`: two lights nearly touching, each fading
  from its head (100%) to its tail (12%), 28 segments each. Guarded in `test/moving-lines.test.ts` (the gap between
  lights is above 0 and at most 14px on every real size; only `--accent-bright`; declared in all four blocks); 2 of 2
  re-breaks caught.
- **Rounded, glowing, breathing, and one animation per line (his next asks, the same day):** "Why isn't the corner
  rounded?" — ⚠️ `.sd-detail` is a plain block with NO radius (the cards inside are rounded), and `mlineDraw` read the corner
  from the element, so the outline's light turned a near-square corner beside the round still line. It now takes its corner
  from the still line itself (`getComputedStyle(el, "::before")`, less the gap), so the two cannot disagree. And "subtle but
  glowing on every button/section": every green line now has the outline's blurred glow layer (a wider copy, `z-index: -1`)
  with the crisp line at 90%, and breathes 1 → 0.55 over 2.8s (document clock). Then "The glowing element ... needs to be
  far more subtle": the green glow is 20% in a band 2× the line (was 55%, 2.5×); guarded as ≤ 25% and ≤ 2×. ⚠️ **The glow needs
  each element to be its own stacking context** (`isolation: isolate` beside `position: relative`): without it the
  `z-index: -1` glow fell behind the card the button stands on and could not be seen.
- ⚠️ **One animation per line, not per segment (measured):** 56 WAAPI animations per green line (112 on Today) kept the idle
  page's main thread 6–15% busy in headless Chrome. Each segment's place is now in its own dash pattern (`mlineDash`:
  nothing, the gap up to it, the dash, the rest) and ONE `strokeDashoffset` animation on their `<g>` slides them all
  (dashoffset is inherited) — about 5%, 60 fps either way. Fewer segments (18) showed steps in the faint tail; 28 stay.
- **WebKit traces a rounded `<rect>` the other way round from Chrome**, so the lights circle anticlockwise in Safari and
  clockwise in Chrome — every line on one engine goes the same way and the head always leads; not something to "fix".
- **Found on the way, fixed:** `test/share-render.test.ts` read the dark tokens as a FIXED 2,400-character window from the
  dark @media block, which ran on through the light and dark `data-theme` lines with the last value winning; it passed
  only because the window ended just after the dark line's `--eff-moderate`. Adding `--accent-bright` moved the end and the
  LIGHT amber won ("a tempo card's ground is not the amber token"). Both readers now cut each block at its own brace.
- **No gap (his next ask, the same day: "There's too much of a gap"):** a green line stood 3px out from its element, and on
  this week's card that left a strip of background between the card's own green border and the light — a double line. A
  green line's gap is now HALF ITS STROKE (`gap = stroke / 2`), so its inner edge is the element's outer edge and its corner
  the element's own radius. The session outline keeps 4px: it runs in the space round a group of cards. Guarded in
  `test/moving-lines.test.ts` (re-broken back to 3px: caught).
- **"Still a gap" — measured, a placement error:** with `left/top: -gap` the SVG was placed from the element's PADDING edge
  (inside its border), and sized from `offsetWidth/Height`, which round — so on this week's card (1px border, 63.5px tall)
  the whole line sat 1–1.5px down and to the right, entirely off the border on the right and bottom, and the dark border
  showed beside the light. Now: the line is placed from the OUTER edge (`left: -gap - borderLeft`, `top: -gap - borderTop`),
  sized from the ResizeObserver's exact `borderBoxSize`, and CENTRED ON THE ELEMENT'S BORDER (`gap = stroke / 2 - border / 2`;
  on a borderless button, on its edge), so the light covers the border instead of running beside it. Measured after: the
  light's centre line 0.5px in from the card's edge on all four sides — the middle of its 1px border. Guarded (placement,
  exact size, the observer handing the size over, the centre on the border's middle for 0/1/1.5px borders); re-broken.
