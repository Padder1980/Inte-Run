# First-visit screen tours (built 2026-11-29)

The owner, after TestFlight testers said it was unclear what to do on each screen: "For the first time they go on each
screen within the app, I would like there to be a pop up tutorial that shows the user what each part of the page does and
how to use each function within each menu. This would include for the current users."

He approved the proposal (artifact "Inte-Run Screen Tours", with three real screenshots) with "Yes, use your picks":
1. Tours stay 3–7 steps (a cap of 5 would have made some steps say two things).
2. Every tour can be skipped; a skipped tour counts as seen.
3. Support › Learn has **Replay the screen tours**.
4. A finished run's page gets a tour too. (Training log, Progress and the reminders bell were offered and not taken.)

## What it is

Eleven tours, 61 steps, all in `tourDefs()` in `web/app.ts`:

| id | screen | how it is asked for | steps |
|---|---|---|---|
| today | Today | `tourIdNow()` (tab) | 7 |
| plan | Your Plan | tab | 7 |
| logbook | Logbook, Runs sub-tab only | tab + `state.actTab === "workouts"` | 6 |
| club | Inte-Club | tab | 5 |
| support | Support (not a guide page inside it) | tab + `!state.support` | 7 |
| profile | Profile & settings | `state.screen` | 5 |
| calendar | Training calendar | screen | 4 |
| alfie | Ask Alfie | screen | 4 |
| run | a finished run's page (`runview`) | screen | 7 |
| session | a run's session sheet | `openSessionSheet` → `maybeTour("session")` | 6 |
| manage | Manage plan sheet | `openManagePlan` → `maybeTour("manage")` | 3 |

A step is `{ t, u, h, b }`: `t` one selector or a list tried in order (first one on screen wins), `u` a list lit together
(one window round all of them), `h` the heading, `b` one or two plain sentences. A sheet's tour also has `when`, a selector
that must be in `#sheetBody` (the session sheet also shows strength sessions, which have no `.sd-stage`).
`data-tour="…"` was added only where no stable class existed: Profile's four cards (`pf-training`, `pf-connect`,
`pf-prefs`, `pf-account`) and Support's Tools and Learn cards (`sup-tools`, `sup-learn`).

⚠️ `tourDefs` is a FUNCTION, not a const: render() asks for a tour on the launch's first render, and a const that far down
the file would be read in its dead zone (launch-order.test.ts).

## How it works

- **Store** `interun_tour_seen_v1` = `{ [id]: day shown }`. New key → empty for everyone, existing runners included.
  Marked the moment a tour OPENS (a tour cut short by a run arriving is not asked again). Replay removes the key.
  `TOUR_KEY`, `TOUR`, `TOUR_TIMER`, `TOUR_PENDING` are declared with the store keys (after `SHARE_OFFER_HOLD`), because the
  share offer and the road checkpoint read `TOUR` from the launch's first Today render.
- **Overlay** `#tourOv` on `document.body` (never inside `.app`), z-index **84**: above `.sheet-ov` 70 and `.guide-ov` 80
  (a sheet's tour lights a row INSIDE the sheet; `.app` is inert behind it), below `.caltip-ov` 85, the launch overlays 90,
  the share studio 92 and the club viewer 96. The overlay takes every tap, so the page cannot scroll away under the window.
- **Spotlight** `.tour-hole`: a clear window cut out of the dim by `box-shadow: … 0 0 0 200vmax rgba(3,11,9,.7)`, ringed in
  the accent. One dark veil in both themes: the guide's `var(--ink)`-based scrim turns PALE in dark mode.
- **Card** `.guide-card.tour-card`: the guide's surface, with the tour's own type (`--t-section` heading, `--t-card` 17px
  body and buttons) and 44px buttons (`--tap`). Skip tour / Back / Next; the last step says Done and hides Skip.
- **Each step** (`renderTourStep`): find the parts (`tourEls`; a part with no size counts as missing), scroll its box
  (`#view` or `#sheetOv .sheet`) so the part has room for the card above or below it (`tourScrollFor`), then place the
  window and the card (`tourPlace`). No frames are waited for: getBoundingClientRect after setting scrollTop is laid out.
  A step whose part is missing is dropped when the tour opens, and again if a repaint takes it away.
- **Sticky bars** (`tourStickyInsets`): Logbook's Runs/Strength/Performance tabs and the run page's top bar are sticky
  inside `#view`, so a part scrolled to the very top sat UNDER them and the window lit the tabs. Their height is taken off
  the box before scrolling and before clamping the window.
- **Modal rules**: `overlayModal(ov, true, "#tourNext")` inerts `.app`, moves focus to Next and remembers where it was;
  Escape skips; Tab goes round the card's buttons; focus goes back on close. The scroll position before the tour is put back.
- **Reduce Motion**: the window glides (transitions, killed by the global rule) and the card rises in (a keyframe, which the
  global rule does NOT cover — it has its own multi-line block).

## One pop-up at a time

- A tour waits **1.1 s** and is the last to ask: the guide 550 ms, the road checkpoint 600 ms, the share offer 900 ms.
- `tourBlocked`: no plan yet, the wizard / setup / live / watchlive / trialrun screens, a phone, watch or pending wrist run,
  a 2 km waiting, the app in the background, the wrong screen, a sheet up (for a screen's tour), or `tourOtherPopup()`:
  the named ones (splash, welcome-back, GUIDE, EXTRAS, STUDIO, DRAG, the calendar lesson) and then a DERIVED sweep — any
  `position: fixed` layer showing over half the screen — so a pop-up added later is respected without being listed.
- The others refuse while a tour is up: `shareOfferBlocked` and `maybeRoadPopup` (`if (TOUR) …` on lines of their own, so
  the existing guards' regexes still match), `maybeAutoGuide` (`!tourUp()`), `maybeCalTip` (`|| TOUR`).
- **`tourKick()`** — every closer asks again with the WHOLE wait from now: `closeSheet`, `closeGuide`, `closeExtras`,
  `closeCalTip`, the welcome-back leaving, Replay. ⚠️ Found in the browser test: a repaint during the welcome-back's fade
  started the timer early, and the tour beat the share offer to the screen. render() does NOT restart a pending timer (a
  screen that repaints every second would postpone its tour for ever).
- When a tour on Today closes, `closeTour` calls `maybeAutoGuide(); maybeRoadPopup(); maybeShareOffer();` — the fourth
  place that line appears (road-app.test.ts counts them).
- For a brand-new runner Today goes: plan setup → the coach/motivation offer → "Understanding your sessions" → the Today tour.
- `render()` calls `tourOnRender()` beside the calendar lesson's line, above the first screen branch (every branch
  returns): a tour cannot outlive its screen (a wrist run arriving re-renders with no tap), and a new screen asks for its own.
  `wire()` calls `tourReflow()` first: a repaint under a tour moves its parts, so it measures again (no scroll).

## Traps met building it

- **Focus order**: `renderTourStep` focuses Next. Called before `overlayModal`, the modal saw focus already inside the
  overlay, remembered nothing, and Escape dropped the runner on `<body>`. `overlayModal` now runs first.
- **`ICON.map` does not exist** — the Replay row printed "undefined". Check `Object.keys(ICON)` in the page; it uses `ICON.play`.
- **A privacy promise in tour copy is a new promise**: "nothing you type leaves it" on the Alfie step failed
  privacy-copy.test.ts. The step now points at the switch's own (registered) line instead of restating it.
- **The radius ratchet** (design-system.test.ts) counts literal off-ladder radii: the hole's default is `var(--r-card)`
  (its real radius is set inline from the part it lights).
- **One-line `@media … { … }` blocks** break move-workout.test.ts's reader, which takes a block to the first line-start `}`:
  write reduce-motion blocks across lines.
- Five test files lift functions into sandboxes with hand-listed globals; they gained `TOUR` / `closeTour` / `maybeTour`
  stubs (share-offer, road-blocks-app, setup-stale-sheet, pace-prompt-edit).
- **Tapping the welcome-back in the splash's last 0.6 s fade** leaves the splash in the page when the welcome-back hands
  over, so that launch's share offer and sessions guide stand down until Today next redraws (pre-existing; the tour,
  asked a moment later, then comes first). On the Road Map as a small find; the test taps after the splash has gone.

## The test (`test/screen-tours.test.ts`)

Static half: the store key and where it is declared; every tour 3–7 steps, headings ≤ 28 characters, bodies ≤ 120 and at
most three sentences; every tour has a way in; who waits for whom and who asks again; the z-index ladder; Reduce Motion.
Browser half — headless Chrome through `share-export-harness.ts` (`openBrowser`, which gained a raw `cdp()` call), the App
Store screenshots' made-up runner (`tools/store-shots.mjs` now exports `CLOCK`, `SEED`, `RUNS`), frozen on a Sunday,
London time, 375×812:
- an existing runner (weeks of runs, empty tour store) meets Today's tour once — after the share offer, never on top of it;
- **every step of every tour**, read from `tourDefs()` in the page, each screen opened with its own button (`OPEN`; a tour
  with no entry fails by name): no step dropped, the window over the part, the card on screen and not over a short part,
  no sideways scroll, Done closes and remembers;
- Next / Back / Skip / Escape, focus in / round / back, `.app` inert;
- never over the wizard, during a phone or watch run (and one already up closes when a run starts), or over the guide or a
  sheet (each hands over on closing); Today's own pop-ups wait for a tour;
- Replay clears the store and starts Support's tour;
- 16px text, 44px buttons, z-index 84, and with Reduce Motion the card does not animate and the window does not glide.
About 45 s per time zone. Re-broken once per guard: see the commit and the Road Map batch for the count.

## The three things found on the way — fixed the same day (his "Fix the three small things found on the way")

- **Top-bar titles (`pc-title-wrap`).** Measured at 375 wide: the bar is two 36px buttons on the left (80px) and three on
  the right (124px), or four on the Club's grid (168px, the create button), with 16px padding — so the title had **115px**,
  and **71px** on the Club. "Support & guidance" (158px), "Profile & settings" (137px) and "Training calendar" (138px)
  folded onto two lines and "Inte-Club" (75px) broke at its hyphen. Now: the headings are **Support**, **Profile** and
  **Calendar** (the buttons' own words; the buttons' accessible names are unchanged), the bar's gap is 8px not 12px (the
  Club's title gets 79px), and `.topbar .title` is `white-space: nowrap; overflow: hidden; text-overflow: ellipsis` with
  `.tb-left, .tb-right { flex: none }` — a name that ever outgrows its room is cut, never folded under the buttons.
  ⚠️ Found with it: `syncClubNew()` sat below render()'s screen branches, every one of which returns, so the Club's own
  Posts and Edit profile pages kept the grid's create button (a fourth button; "Edit profile" squeezed to 79px). It is now
  called above every branch, beside `tourOnRender()`.
- **Ask Alfie's limits line (`pc-alfie-limits-squeeze`).** `.alf-limq` was `flex: 1; min-width: 0` beside the 224px
  "AI coach · not medical advice" pill, so it SHRANK to a 50px column instead of wrapping. It is `flex: 1 1 12em` now: with
  no room it goes to its own line under the pill (8px row gap), chevron with it.
- **A quick tap on the welcome-back (`pc-welcome-quick-tap`).** Only the welcome-back's removal asked Today's pop-ups, half
  a second after the tap; a tap in the splash's 0.6 s fade-out asked while the splash was still in the page, so the share
  offer and the guide stood down for that launch. Now both removals call `launchOverlaysGone()`, which acts only when
  neither overlay is left (the last one out asks).
- Tests: four more in `test/screen-tours.test.ts` — every title string render() can set (derived from the source, plus
  `TITLES`) fits one line uncut, each tab opened by its button, the create button only on the Club's grid and not on its
  Edit profile; the Alfie line is one line over 60% of its row; and a tap the instant the welcome-back appears (asserting
  the splash is still there) still brings "Share your run?". 6 of 6 re-breaks caught.

## ✅ THE TOURS AS THEY ARE NOW (2026-12-14, R10's close-out)

The table under "What it is" is the 2026-11-29 one. Since Track R (R6, R7, R10):

| id | what changed |
|---|---|
| manage | **A screen tour, not a sheet's.** Manage plan is a page (`state.screen = "manage"`), so `tourIdNow()` asks for it; 4 steps on `data-tour="mg-goal"`, `mg-training`, `mg-life`, `mg-plans`. `openManagePlan` → `maybeTour("manage")` is gone. Only `session` is a sheet's tour now. |
| profile | 5 steps; the cards' hooks are `pf-plan`, `pf-stuff`, `pf-prefs`, `pf-app` (were `pf-training`, `pf-connect`, `pf-prefs`, `pf-account`). Step 2 says the goal, level and days are in Manage plan. |
| plan | Still 7 (the cap): "Plan tools" and "Manage plan" share one step on `.pa-row`, and "Your race" (`#planRace`, the R10 card) is new, before the chart. A plan with no race has no card, so that step is dropped when the tour opens. |

Eleven tours, 62 steps: today 7, plan 7, logbook 6, club 5, support 7, profile 5, calendar 4, alfie 4, run 7, session 6,
manage 4. The caps (`test/screen-tours.test.ts`): 3 to 7 steps a tour, a body of at most 120 characters.
