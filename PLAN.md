<!-- The working plan for going past Runna. Written 20 Sept 2026 after researching Runna and interviewing the owner. The live copy this session edits is ~/.claude/plans/fizzy-herding-feigenbaum.md; this file is the committed record so either Claude account can read it. Update it when a stage lands: tick the stage, keep the rest. -->

# Inte-Run → better than Runna: status, audit, and the staged plan

**Planning mode: EXISTING APP / BULK IMPROVEMENT.**
Date: 20 September 2026. Repo at `813f63b`, tree clean, 1,533 tests passing, nothing changed since 9 September.

**Your next actions (nothing I can do moves these):**
1. One locked-phone run and one start-on-watch run, then read the `coach:`, `steps:` and web-layer lines in Support › Your data. That closes six waiting items.
2. An App Store Connect API key (App Manager role) saved to `~/.appstoreconnect/private_keys/` — that is what puts a build on testers' phones.
3. Garmin form: **sent** ✓. When the approval email lands, say so — Track C starts that day.
4. **New: `wrangler deploy` from `alfie-proxy/`, whenever you next touch a terminal.** A8 landed today —
   strength can reach Strava as Weight Training — but the server half only ships when you deploy it by
   hand. Nothing sends wrong in the meantime: the app checks what the server understands before it sends
   anything, so it just stays quiet until the deploy happens.

**Progress:** T1 ✅ done · A1 ✅ done (log survives a plan rebuild) · A2 ✅ done (17→62 exercises, one catalogue, equipment filter) · A3 ✅ done (five questions; sessions built to the time you have) · A4 ✅ done (swap any exercise; it sticks) · A5 ✅ done (guided player: supersets alternate, one-tap logging, holds count down, and a rest timer measured against the clock so it stays right when the phone is backgrounded — measured 20 s away, 0 s drift) · A6 ✅ done (estimated 1RM, this week's volume and a trend arrow on every lift; the kg box suggests a next load as a placeholder — never written into a row as if typed — and says why; a toast on a genuine new best) · A7 ✅ done (4–12 week programmes: blocks that progress with an ease-off every fourth week, an A/B(/C) rotation, sessions placed on days that do not fight the running and movable by hand, and the plan's own strength steps aside with a note saying so) · A8 ✅ done (a finished strength session reaches Strava as Weight Training — never a Run — using the exact same connection and auto-send switch a run already uses; a handshake in `/strava/status` refuses to send until the deployed Worker has confirmed it understands the sport type, so deploy skew fails closed) · D3a ✅ done (the wizard opens on one health question; four answers stop a plan being built at all, two require an explicit “I understand, continue”, and nothing you tick is stored anywhere — which is what makes the promise on that screen true) · **D3b IS REPLACED BY TRACK Y — a tailored 12-17 programme, your instruction of 21 Sept, not a gate.** Research done and committed as `YOUTH.md`; the double-check overturned three things, including the table you first supplied (it is the 1987 IAAF folklore set and every row exceeds UKA's own rule). Your rulings: **UKA's competition rule** as the basis, **18 is an adult**, and your frequency column adopted unchanged. Y0 ✅ research · Y1 ✅ done (age asked before the goal; only goals that age may race are offered, enforced at the picker AND at save) · Y2 ✅ done (the ceilings reach the plan itself: long run, weekly volume, running days, one key day a week, and no goal-pace rehearsal under 15 — 16 and 17 fully inside both limits; two structural residuals recorded in YOUTH.md 5.7) · Y3 ✅ done (weight training by age — offered at every age, because both position stands say there is no minimum and the growth-plate fear is a myth; what changes is HOW. A 12-17 session is prescribed by a rep range and never by a percentage of a one-rep max, because naming one tells a 14-year-old to go and test theirs and that is the single thing both sources forbid outright. Sets capped at 3, jumps at 6 reps a set, 3 sessions a week, and a supervision line on every session saying the app can tell you what to do and cannot watch you do it. The estimated 1RM is withheld on screen — the trend arrow is not. **0 of 72 adult plans changed**; the one adult-visible difference is 40 of 144 programme descriptions that were overstating their own set count and now do not) · Y4 ✅ done (Strava's own age rules, verified on Strava's pages: nothing under 13, no heart rate under 16. Found under it: the app never handed the age to the plan builder, so Y2/Y3 reached no real plan until now — a 13-year-old was being given sessions up to 14 km and five runs a week — and "Prefer not to say" was stored as 0 and read as a 12-year-old. Both fixed; 20 of 20 re-breaks caught) · Y5 ✅ done (the ICO's Children's Code: for anyone under 18, or who has not given an age, the settings that send things off the phone start switched off — Ask Alfie's online answers, town names, Apple Health — and a default is never a lock; a share card leaves their heart rate off unless they add it; a Your data page lists every flow from one table the tests keep honest, with a Delete everything button; locations rounded to about 1 km; `DPIA.md` written. It also fixed four things that were wrong for everybody: Ask Alfie's red-flag screen missed a capitalised or curly-apostrophe question on an iPhone and sent it, the chat history leaked what that screen had kept back, the Safety page named two flows while six existed, and the web version served a stale forecast. 28 of 28 re-breaks caught. Still yours: a privacy contact address, the DPIA's sign-off, and a privacy policy a 12-year-old can read) · Y6 ✅ done (the App Store answers, in `APPSTORE.md`: every age-rating question answered with its reason, an eight-row privacy label that matches the privacy files inside the app, and review notes — a test keeps all three and the app's own privacy table in step. Found under it: Apple's guideline 5.1.2(i) now needs explicit permission before anyone's data goes to a third-party AI, so Ask Alfie asks everybody first (adults once, at their first question); the watch app had no privacy file; the iPhone's still said "no server"; and Open-Meteo's weather credit was missing. **Your decision:** there is no 12+ rating any more, so how the D1 terms word the minimum age decides whether 12-year-olds can install it — `APPSTORE.md` 1.3) · D1 ✅ done 2026-09-28 (the privacy policy, the terms, a simple version a 12-year-old can read — measured at a Flesch-Kincaid grade of 2.6, and the suite fails above 6 — and a support page, published on Pages at `/privacy/`, `/terms/`, `/simple/` and `/support/`, linked from Support › Tools, the Safety page and Your data. `test/privacy-copy.test.ts` holds every fact they state to the code: the flows and their addresses, the AI company and model, the ages, the time limits, the caps, the contact address, the date and the reading level, plus a register of every in-app sentence that promises something stays on the phone; 30 of 30 re-breaks caught. **Your rulings:** Adam Palmer, law of England and Wales; "designed for 12 and up", with no minimum age, so the calculated rating stands; Ask Alfie's online answers and town names **off until 13**, like Strava (UK GDPR Article 8 — the DPIA had missed it); the pain promise corrected rather than the screen widened. **Found under it:** "anything about pain or feeling unwell stays on your phone" was false in five places and in the App Store review notes (only the listed warning signs do); two "Inte-Run has no server" sentences; Strava connections were kept for ever, even for a deleted app — now a year, and deployed with the athlete-number removal; the watch keeps the runner's first name after Delete everything (stated truly; the watch-side fix is for another day); email links were not declared to iOS (fixed; needs a build). **Still yours:** a data-protection read of the pages before external testers, the DPIA sign-off, and an Xcode build) · D3c ✅ done 2026-09-28 (the four wellbeing tick-boxes have a home again — Support › Private check-ins › Wellbeing — so the crisis route no longer needs typing; **UK crisis lines** (Samaritans 116 123, Shout 85258, Childline 0800 1111, NHS 111, 999) appear when self-harm or struggling mentally is ticked or typed, read on each service's own page; **Ask Alfie recognises the eight limb warning signs**, with a list of ordinary questions that must stay unflagged; the two "symptom checker" promises are two honestly named doors; Alfie no longer points at a page that never existed. Found under it: the app named no crisis line anywhere; a phone-number link could never have dialled in the iPhone app (`tel` undeclared — added, behind a capability flag; needs a build); and every check-in's result headline was below the contrast minimum, the emergency one at 2.93:1 in dark mode — now 5.0–9.3:1 in both themes. 26 of 26 re-breaks caught. **All new wording awaits the clinical review**) · D2 ✅ done 2026-09-30 for the first tester (build 562 on his phone through TestFlight; inviting 5–10 more is his) · **B1 ✅ done 2026-10-02** (a run added by hand — Logbook "Add a run" and a session's "I did this run elsewhere" — a run linked to the session it fulfilled, and Best times at the top of Performance. **His ruling:** Strava "Ask me each time": a switch per run, off by default, needing a start time, shown only once the Worker advertises `origins: ["recorded","added"]` — so it waits on his deploy. Found under it and fixed: a run finished today was unticked by the next launch (state.done is never stored — links now are, from all three commit points); the phone ticked sessions only in PLAN.weeks[0]; "Done for today" was unreachable (a RAW session has no .day); "Post every run" never posted a phone run; the hero of every run without a route was blank (its label sat at opacity 0). 36 of 36 re-breaks caught. Detail: `notes/manual-runs-and-records.md`) · **B2 ✅ done 2026-10-02** (Skip this session on a planned session's sheet: one row in the break store, applied after the windows and the race guard, kept six weeks so it never counts as a miss, listed under Planned breaks with Cancel, and Today says "Skipped today". Found under it: `adjustFor` would have let a skip hide a holiday's level or an easier week; `saveAdjust`'s shared cap of twelve would have let skips push out a booked holiday. 17 of 17 re-breaks caught. Detail: the B2 chapter at the end of `notes/manage-plan.md`) · **B3 ✅ done 2026-10-02** (Time of day on a planned session's sheet: the calendar file gets a timed event with the plan's length and an alert 30 minutes before, the main reminder moves to 30 minutes before and names the time, and Today and the plan rows show it. Stored as `{ sid: { t, iso } }` and matched on week and id; pruned by date only, so a cancelled holiday or skip brings the time back. 18 of 18 re-breaks caught. Detail: the B3 chapter at the end of `notes/manage-plan.md`) · **B4 ✅ done 2026-10-04** (A week earlier / A week later on a planned run's sheet: the other week's seven days with the greyed ones explained, and both weeks' distance before you choose; Undo; a moved session offers the way back. Applied by the rebuild BEFORE the breaks — a move says where a session is — through one set of rules the sheet reads too: no second run on a day, nothing into or out of race week, nothing hard on race eve, one week at most, nothing into or out of an easier week you chose. **Found under it and fixed:** session ids carried the week's NUMBER, which drops by one every Monday because the plan is rebuilt from today — so a dragged day repeated on the next week's session, a B2 skip of a future session came back, and a B3 time vanished. Ids now name the calendar week (`RC.sessionIdFor`), and every store keyed on an id carries its old ids across (`legacySid`). Also: Today's card ate the last letter of a description (a regex lost its backslash in the build). 23 of 23 re-breaks caught. Detail: the B4 chapter at the end of `notes/manage-plan.md`) · **B5 ✅ done 2026-10-04** (when a Going away or Not feeling 100% break that took running out ends, Today asks once, in the first week back, "How quickly do you want to build back up?" — Slowly (two easier weeks), Balanced (one), Quickly (carry on) — recommended by `pauseTierFor`, each quoting the distance it produces to one decimal, one tap with Undo, and the weekly review silent while it is open. The break is recorded in `interun_reentry_v1` by `reentryCapture` at the top of `saveAdjust` and at launch, because the break store prunes an ended break on its next write. 16 of 16 re-breaks caught. Detail: the B5 chapter at the end of `notes/plan-adaptation.md`) · **✅ THE PLAN NEVER GOT HARDER — FIXED 2026-10-04** (found under B5; his ruling: "counting from this week"). `applyProfile` rebuilt the block from today on every launch, so the runner always lived in week 1 (the long run 80 minutes every week, never leaving base). Now `planStartIso` keeps the stored start as it is, `anchorMigrate` moves a plan from before the fix to start today ONCE (never from its old start — no jump), every adopting path writes a date, and a profile edit keeps the start. Also: the plan history never recorded at launch (`PLAN_PROF_FIELDS` in its dead zone). 11 of 11 re-breaks caught. Detail: the end of `notes/plan-profile.md` · **B6 ✅ done 2026-10-04** (Getting back on track, on Today: three missed runs → ease back in / carry on; a week without a run → pick up where you left off (block and target date move later by the whole weeks missed) / start again from this week / carry on; four weeks → a new plan / start again with the gentler start / carry on. From runs logged against the plan, never state.done; a booked break or a pause is never a lapse; once per lapse, again only if it gets worse; replaces the weekly review while up — which is silent in a week with no runs, exactly when this is needed. "Rearrange" left out on purpose: the engine's rule is not to cram missed work forward. 16 of 16 re-breaks caught. Detail: the B6 chapter at the end of `notes/plan-adaptation.md`. And the same day, on his ruling: a PAUSE now picks up where you left off — the block and the target date move later by the weeks away (`blockFromIso`), the weeks before the restart are held empty and out of sight but kept, so week N is still `PLAN.weeks[N - 1]`; 24 of 24 re-breaks caught; the last chapter of `notes/manage-plan.md`) · **B7 ✅ done 2026-10-04** (Add a race on Manage plan: a smaller race shapes its fortnight through the engine — the week before eased, race week one sharpener + the race at its own predicted pace, then rest and a 25′ jog — inside `secondaryRaceWindow`; applied after the volume fit so the goal race's week is byte-identical; 25 of 25 re-breaks caught. Found, then ruled by him on 2026-10-05: easier weeks keep the long run the longest run — `easeWeek` holds every caller to it (Road Map `pc-easelongest`; the last chapter of `notes/plan-adaptation.md`). Detail: the last chapter of `notes/plan-engine-models.md`) · **B8 ✅ done 2026-10-05** (three questions on Training rhythm, each shown in the preview before saving and hidden exactly where the plan would ignore it: how much your weekly mileage grows — about a fifth (the usual), a tenth or about the same, only with a stated mileage; how many hard days — Comfortable, Balanced, Challenging, not below five days, on a beginner track or under 18; and how long your long run may get — only lengths the engine keeps exactly as offered, never under what the race needs. Defaults are byte-identical. **Changed from the plan, on purpose:** the growth dial moves the PEAK's height above what you run, not growth from week one (measured — the fit takes both ends down together), and the question says so; a long-run limit is held to the plan without it on easy running, week one and the long run staying the longest, and the picker asks the engine for each choice because holding is not monotonic (65–69 minutes held, 70–81 did not, 82+ did, on one 5K). **Found under it and fixed:** Challenging never added a hard day (0 of 576 plans); less growth shallowed the taper (8 of 310 plans on Gradual, 19 on Steady — now it steps back, and says so); a cap could lengthen the long run (146 against 145 minutes); a limit under the race's floor was ignored in silence; a growth question stayed on screen on a beginner track. Every limit or dial the plan cannot honour says why in the runner's words. 29 of 31 re-breaks caught — the two that escape are safety nets that never fire on any plan tried (6,912 and 1,152 plans). Detail: the last chapter of `notes/plan-profile.md`) · **B9 ✅ done 2026-10-05** (Save it for later on the wizard's last step, so the next plan can be ready while this one runs; Your plans in five lists — active, Up next, Saved for later, Finished, Stopped early; one sheet to start any stored plan, today or after the race you are training for; and after race day Today asks what next — the plan up next, a recovery week first, or not now — with the dates each means, once per race, one tap with Undo. A race logged that day becomes an offer to update your paces, never a change. **Changed on purpose:** a stored plan is built with your newer fitness, mileage and age — "Use this plan again" used to restore a year-old fitness. **Found under it and fixed:** a pause, a restart or a moved race date split one plan into two in the plan history (the old one listed as stopped early); the day after a race, Today showed last week's session as today's and next; a March half was offered a start after an April marathon. 28 of 28 re-breaks caught. Detail: the last chapter of `notes/manage-plan.md`) · **B10 ✅ done 2026-10-05** (a briefing on a run's sheet, today or tomorrow: what it is for, the work, the week, what last time says about this time, the warm-up and fuelling, today's heat and this morning's readiness — and an insight on a run's page once you say how it felt, thumbs up or down: the debrief's read, your effort, the week, and what is next. Both are rule-based from fact packs read off what the screen already shows, so every number in the text is in the pack (B11's AI will be held to the same numbers). Free and offline. Found under it: a briefing quoting the forecast owes Open-Meteo's credit (shown). Found, not changed: the Ready? sheet shows made-up watch numbers — raised as its own task. 26 of 26 re-breaks caught. Detail: `notes/briefings-and-insights.md`) · **B11 ✅ done 2026-10-05** (Expand with Alfie on a briefing or a run's insight: the same facts go, through Inte-Run's server, to the AI to write up in its own words — only with Ask Alfie online on and 13 or over, never your morning check-in or whether anything hurt, three a day a phone and forty for everyone, checked before the model. The app shows Alfie's version only if every number in it is one it sent and no medical word is in it; otherwise its own stays. The app asks the server first and offers nothing until the new server is deployed. **Found under it and fixed:** B10's cache stored the morning check-in, which the DPIA and the App Store answers promise is kept nowhere. The privacy policy, the simple version, the App Store answers and the DPIA say what an expansion sends. 29 of 29 re-breaks caught. **Waiting on you:** deploy the server; read the policy change. Detail: `notes/briefings-and-insights.md`) · **D4 ✅ the submit kit is ready 2026-10-06** (one page, `docs/submit/`, with every step left in order; the store listing in `APPSTORE.md` section 9 — name, subtitle, description and keywords inside Apple's limits; 17 screenshots, iPhone 6.9" and 6.5" from `tools/store-shots.mjs` with a made-up runner and Apple Watch from the simulator's preview scenes; a test that holds the page word for word to APPSTORE.md and every "done" line to the project files, deriving the permission messages and background modes from the code. **Found under it and fixed:** CARTO's free map tiles all read "API KEY REQUIRED", so an archive now stops without a Mapbox token; the permission messages said "InteRun". **Found, not changed (Road Map steps):** the Ready? check's made-up watch numbers (step 0 of the checklist — fix before the build), interval debriefs saying "no prescribed pace", a tempo that says walk and plays a jog, and the web version's maps. 28 of 28 re-breaks caught. **The submission itself is yours:** the token, the server, the build, App Store Connect, the dry run and the DPIA. Detail: the D4 chapter of `notes/privacy-and-app-store.md`).

**Resuming after a `/clear`?** Read this file and `CLAUDE.md` (its "Write down…" chapters record what each finished stage actually did, in detail this file doesn't repeat), `git pull`, then start the stage named in Progress above using the model below. Do not re-plan or re-research — the plan is done; the job now is executing stages one at a time.

### Which model for which stage
Rule: **Opus** where a mistake would be silent — engine guardrails, data migrations, the commit points this repo has broken six times before, credentials, native Swift. **Sonnet** where the spec is concrete and mechanical — content, UI built from an existing pattern, tooling, checklists.

| Stage | Model | Stage | Model | Stage | Model |
|---|---|---|---|---|---|
| T1 verify ✅ | Opus | A9 watch (native) | Opus | B7 B-race ✅ | Opus |
| T2–T6 tooling | Sonnet | D3a ✅ · **Y0–Y6 youth** · D3c ✅ | **Opus** | B8 preference dials | Opus |
| A1 data foundation ✅ | Opus | D1 privacy policy ✅ | Opus | B9 plan queue | Sonnet |
| A2 exercise library ✅ | Sonnet | D2 testers · D4 submit | Sonnet | B10 fact packs | Sonnet |
| A3 preferences + builder ✅ | Opus | S Strava club row | Sonnet | B11 AI via Worker | Opus |
| A4 swap ✅ | Sonnet | B1 manual/link/PRs ✅ | Opus | B12 yoga/pilates | Sonnet |
| A5 session player ✅ | Opus | B2 skip ✅ · B3 time of day ✅ | Sonnet | C1/C2 Garmin | Opus |
| A6 e1RM/progression ✅ | Sonnet | B4 move ±1 week ✅ | Opus | C3 hardware test | (you) |
| A7 standalone programmes ✅ | Opus | B5 return speed ✅ · B6 realignment ✅ | Opus | | |
| A8 Strava WeightTraining ✅ | Sonnet | | | | |

**Track R (approved 2026-12-03 — plan setup, Manage plan and Profile to the Runna standard) has its own stage and model table in Part 4:** Fable 5.2 for R1, R6, R8a, R9a, R9c · Opus 5.5 for R2, R3, R4, R7, R8b, R9b · Sonnet 5.5 for R5, R10. The same rule as above, moved up one tier now that Fable sits above Opus.

Non-race modes and the accounts/sync/network/Android round are each a **separate planning round** — do not start them from inside a stage; flag it and stop.

---

## Part 1 — Where we are

⚠️ **THIS PART IS DATED 20 SEPTEMBER. The current picture is the development plan, `docs/plan/` (live at
https://padder1980.github.io/Inte-Run/plan/, written 30 September 2026).** The owner's ruling that day, asked
because this plan and the Road Map's version-1 rule disagreed: **FEATURES FIRST, THEN LAUNCH** — B1–B11 (and S)
come before D4, as the recommended sequence below already says, while his reviews and the tester round run
alongside.

### Done and on your phone (highlights of the last fortnight)
- Days question offers only days the plan can use, and says why. Profile row and Alfie corrected.
- Strength toggle "nothing changes" lie fixed. Progress card fixed (it had shipped broken).
- Watch "deaf wrist" bug fixed twice (the first fix shipped a worse bug — both mine). Installed.
- The Hudson coaching-book work: hill sprints as a weekly staple, shorter blocks, beginner quality, tier-3 recovery weeks, "make a week easier", the app offering an easier week.

### In progress (built, waiting on a real-world check)
| What | Waiting on |
|---|---|
| Strength → Strava as Weight Training | `wrangler deploy` from `alfie-proxy/` (server half); a real send once deployed |
| Watch: start-on-watch after an unfinished run | **You** running with it |
| Watch batch (ends at distance, companion controls, clock clash, four rows, countdown, cadence, route thinning, per-point times) | Same run — all native, installed 8 Sept, none verified on a wrist |
| Coach speaking with the phone locked | A locked-phone run; read the `coach:` line after |
| Lock-screen distance keeps moving | A locked-phone run; read `steps:` and `settled` after |
| Share picture (`pc-share`) | 5 checklist items that need a real iPhone |
| Distance-set runs: the **long run** is still timed | 6 ladder guards must be made gate-agnostic first (~half a day, engine) |
| **Garmin** | Approval email (form sent) |

### Not started
| Area | Roadmap ids | One line |
|---|---|---|
| Launch hygiene | `p2-legal`, `p2-test`, `p2-submit`, `p2-launch` | No privacy policy or terms in the repo. Build 434 on TestFlight, **no testers**; project is already at build 495. |
| Safety questions before the plan | `pc-safety`, `pc-youth`, `pc-wellbeing` | Red-flag questions, an under-18 gate, a home for the wellbeing tick-boxes |
| Watch face complication | `p3-face` | Today's session on the watch face |
| Garmin build | `p5-server`, `p5-in`, `p5-out` | Starts on approval |
| Running-partner matching | `p6-*` | Needs accounts + server — separate planning round |
| Money / rhythm / identity | `p7-*`, `p1-*` | Not decided |

### Open decisions that are yours (unchanged)
Hill sprints for run-walk beginners · re-test as 5 × 1 km at goal pace · "how long can you be out on a weekday?" question · "longest run last month" field · masters advice (needs your clinical reviewer).

### Known and not fixed
"Ease off" adds 19% training time · move-a-session has no undo · `LaunchRequest.companionOnly` can strand the wrist · goal projection credits days the plan ignores.

---

## Part 2 — What Runna actually has (researched 20 Sept 2026)

Sources: runna.com; 70 articles in "App Features, Subscriptions & FAQs"; 186 in "Strength & Mobility"; Training Hub (46), Injury (20), Nutrition (24), Triathlon (7), Races (17); Runna press (29 Jul 2026); Strava/Runna FAQs; Wareable, 9to5mac, the5krunner, Running Genie, runwithrachel, Runner Beans. URLs at the end.

Legend: ✅ have · 🟡 partial · ❌ missing · ⭐ Inte-Run ahead.

### A. Plans
| Runna | Inte-Run |
|---|---|
| Race plans 5k / 10k / half / marathon / **50 km** | ✅ 5k–marathon · ❌ 50 km |
| Distance plans, custom 5–50 km | ✅ |
| Run Faster / **Run to Maintain** / **Run Further** / **Train Your Way** (mileage-only, no race) | ❌ |
| New to Running, Return to Running, Path to parkrun | ✅ run-walk + habit tracks · ❌ parkrun-specific |
| **Post-Race Recovery** (auto), Post-Injury, Postpartum | ❌ |
| Hyrox / Functional Fitness; Triathlon (running only) | ❌ |
| Capped 26 weeks, min 6 (3 for maintain) | ✅ ours 14–24 (Hudson), 28 beginners |
| Current / **Upcoming** / **Draft** / Completed / Incomplete; queue a year ahead | 🟡 history + new plan · ❌ drafts, queue |
| Free tier; $19.99/mo, $119.99/yr; Strava bundle $149.99/yr; gifts | ❌ no payments |

### B. Inputs and adaptation
| Runna | Inte-Run |
|---|---|
| Ability, mileage, **longest run**, recent times, days, goal | ✅ except longest run |
| **Training Preferences**: volume Progressive/Steady/Gradual; difficulty Challenging/Balanced/Comfortable; max long/easy/hard lengths; hard runs/week | ❌ |
| Pace Insights (5 statuses; suggest only) | ⭐ flags engine + weekly review |
| Mileage Insights (4 cards → mileage, long run, runs/week) | 🟡 add-a-day, ease-week offers |
| Plan Realignment (>3 missed / a week / a month; irreversible) | 🟡 ease-week, pause · ❌ the tiered prompt |
| Not Feeling 100% (4 levels, 3–14 days, **return speed** Slowly/Balanced/Quickly) | ✅ levels + windows · ❌ return speed |
| Holidays; Pause; change race date | ✅ |
| Adapt for Heat (launched 29 Jul 2026) | ✅ had it first, incl. race day |
| **B-race** (shorter than A, in plan, not within 7–10 days of A) | ❌ |
| Skip vs rearrange; drag **±1 week**; one run/day; **Add Time**; calendar-app sync; watch re-sync | ✅ same-week drag, .ics · ❌ ±1 week, time, per-session skip |

### C. Workouts, recording, insight
| Runna | Inte-Run |
|---|---|
| Easy, intervals, tempo, hill reps, long, time trial, race, parkrun | ⭐ 62+ formats, evidence-cited |
| Instant Workouts (runs only; Premium) | ✅ build-your-own |
| **Workout Briefings** — AI, day before: focus, last-workout insight, weather, nutrition, context | 🟡 preview has why/heat/warm-up/fuel · ❌ AI, last-workout carry-over |
| **Workout Insights** — AI post-run, unlocked by thumbs up/down; not for strength | 🟡 honest rule-based debrief · ❌ AI narrative |
| Audio cues: TTS voices, pace alerts, laps, halfway, nutrition reminders | ⭐ 9 recorded coaches, name packs |
| Phone tracking; treadmill; treadmill on watch | ✅ phone + treadmill · ❌ treadmill on watch |
| **Follow a Route** on Apple Watch (Strava public route / GPX; off-track alert; offline maps) | ❌ |
| Log / **Link activity to session** / **Manually add** | ✅ log · ❌ link · ❌ manual |
| Personal Records: 5K/10K/half/marathon + 5 mi/10 mi, auto + manual | 🟡 typed PBs + best effort · ❌ auto PR system |
| **Runna Score** (Premium) · **Runna Levels** (points, Bronze→Champion, badges, partner offers) | ❌ score · 🟡 achievements engine, no points |
| Human coaches via chat | ❌ humans · ✅ Alfie |

### D. Strength, mobility, cross-training — the battleground
| Runna | Inte-Run |
|---|---|
| Up to **4 sessions/week** in the calendar | 🟡 auto 1–2/week |
| **30/45/60 min**; **Beginner/Intermediate/Advanced**; **Running Focus / All-Round** | ❌ |
| Equipment: bands, barbell, box, bench, dumbbells, kettlebells, pull-up bar, Swiss ball, bodyweight | ❌ |
| ~175 exercises (133 strength, 25 mobility, 17 drills, 11 plyo) with animation + tips | ❌ **17** (and a second copy of the catalogue in the Learn hub) |
| **Log reps + weight; "Weight Lifted" over time** | 🟡 kg/reps boxes + "Best kg" card, but the log is index-keyed, undated, **lost on plan rebuild** |
| ❌ custom workouts · ❌ swap · ❌ watch · ❌ rest timer · ❌ 1RM · ❌ progression | ❌ same |
| Strength → Strava activity | ❌ (Worker hardcodes every upload as "Run") |
| Phased programming | ⭐ technique → heavy → maintenance, %1RM, plyo dose |
| Yoga / Pilates / Stretch & Stability (weekly unlock, no equipment) | ❌ (post-run stretch routine only) |
| Cycling/swimming etc. loggable only | ❌ |

### E. Devices
Runna: Garmin, Apple Watch, COROS, Suunto, Fitbit, Amazfit; **two weeks pushed every Monday**, runs back automatically, runs only; Apple Watch standalone with screen templates, auto-pause, double-tap lap, routes/maps; Strava sign-in + auto-upload + media. Inte-Run: Apple Watch standalone (no routes), Strava upload, Apple Health write; ❌ Garmin (approval pending), ❌ others, ❌ Android (PWA runs there without watch/background GPS).

### F. Community — Runna closed theirs on 7 September
Community tab "will no longer be accessible" after 7 September; "the Team Runna Club on Strava is the place where community connection will continue". Strava has owned Runna since April 2025; the apps stay separate. **Inte-Club already does more in-app than Runna does today**; what we lack is the network.

### G–H. Content, account, business
Runna: 46 training articles, 20 injury guides, 24 nutrition, race-day FAQs for 12 majors, podcast, gear; sign-up/login (email or Strava), age requirements, deletion, subscriptions, refunds, T&Cs, iOS + Android, 4.9★/76k. Inte-Run: fewer, deeper guides (clinically reviewed); none of the account/business layer.

### Where Inte-Run is already ahead
Recorded coach voices · evidence-cited engine with measured guardrails · honest debrief · heat incl. race day · strength programming science · share studio · Inte-Club editor · Shoe Rack · privacy · "make a week easier" and tier-3 recovery weeks.

### Where reviewers say Runna is weak
No heart-rate-based training; one style of training; Apple Watch sync needing both apps open; only two weeks visible unless annual; basic layout.

---

## Part 3 — The plan

### What we are building (ELI5)
A running coach that already beats Runna on coaching, plus a **real strength gym** inside it (programmes, set-by-set logging, rest timers, records, suggested weights — the things Runna cannot do), plus the handful of running-plan conveniences Runna has and we don't, plus Garmin, plus the paperwork an App Store launch needs. Accounts, a shared network and Android are a **separate plan** afterwards.

### What I think the real problem is
"Everything Runna has" is two jobs in one sentence. **Coaching-layer parity** is finite: each gap below is half a day to two days. **Platform parity** (accounts, sync, Android, payments, moderation) is a company. The strength differentiator lives entirely in the first job. Build it there, ship it over the air, and keep the second job as its own decision.

### Existing state (what the stages build on)
- Engine `src/`: `StrengthExercise` (`src/domain/types.ts:164-192`) — no id, no rest, no weight, no hold; 17-exercise `EX` catalogue and phased `strengthSession()` (`src/plan/session-templates.ts:1866-2030`); placement `addStrength()` (`generate-plan.ts:2489-2517`), beginner count rule (`:1929-1938`); `mobilitySession()` has no exercise list.
- Web `web/app.ts`: `exerciseBlock()` (`:10966`) with kg/reps inputs; store `interun_slog` keyed `sessId|exIdx|setIdx`, no date, orphaned on rebuild (`:10954-10961`, `strengthHistory()` `:13738`); "Best kg" card `viewStrengthHistory()` (`:13762`); a **second** exercise catalogue `STRENGTH_LIB` (`:19281`); `startSession()` is GPS-only (`:24591`); stretch player `STRETCH` (`:10820-10947`) and Shoe Rack (`:6253-6400`) are the patterns to copy; `extraSession()` (`:11661`) is the seam for programme sessions; strength never reaches `interun_hist_v1`.
- Watch: strength excluded by `PRIMARY_TYPES` (`:7349`) and an **unguarded** Swift mirror `isRunnable` (`ios/InteRunWatch/SessionStore.swift:99`).
- Server: one Worker, 7 routes, one KV, per-install device keys, `BRAIN = "cloudflare"` (`alfie-proxy/src/worker.ts:53`), Strava `sport_type: "Run"` hardcoded (`strava.ts:272,292`), no cron, no user identity.
- Adaptation: adjustment store `interun_adjust_v1` applied in `adoptPlan`; overrides `interun_dayov_v1` pruned by `seedDone`; weekly review with one-question-a-week; `returnToRunningPlan`, `assessInjury`, `applyInjuryAdjustment` still have zero callers.
- Copy that is already false or fragile: `dataView` `:20716` ("nothing is uploaded anywhere, because Inte-Run has no server" — Alfie and Strava exist), `connectView` `:20017`, stale comments in `PrivacyInfo.xcprivacy` and the entitlements; `alfie-proxy/README.md` names the wrong model.

### Important decisions made (interview rounds 1–2)
| Decision | Choice | Why |
|---|---|---|
| Strength depth | **Full gym**: parity + programmes, rest timers, supersets, 1RM, progression; watch strength as a later native stage | It is the differentiator; Runna is weakest exactly here |
| Accounts / server | **After strength + launch hygiene, own planning round** | COMPLEX by your rules; nothing built now is thrown away |
| Order | **Strength first, then launch hygiene**, parity gaps interleaved | You see the differentiator on your phone soonest |
| Community | **Strava club now; Inte-Club kept for the accounts round** | Runna closed theirs; parity is zero code |
| Parity gaps | All four groups incl. non-race modes | Non-race modes flagged COMPLEX → own planning round (below) |
| AI coach | **Both** briefing + insight, grounded in our own numbers, free brain first, gated | Cheapest visible parity; must never contradict the screen |
| Yoga / Pilates | Later stage in this plan, animated poses, no video | Content-heavy; no licensing |
| Devices / platform | Garmin form sent; **iOS only for v1** | Android is a platform, not a feature |

### Pushback / improvements
1. **Fix the strength log before building on it.** It loses data on every plan rebuild. Foundation stage first.
2. **Extend our strength spine, don't copy Runna's.** Phases/%1RM/plyo dose stay; equipment, sessions/week, duration, level, swap go on top; then programmes, timers, 1RM, progression go past them.
3. **Keep strength out of `interun_hist_v1`** (every reader counts a row as a run) — give it its own completion store and show it in the Logbook from there.
4. **One exercise catalogue.** Delete the Learn hub's duplicate; the hub reads the engine's.
5. **Don't chase Runna's community.** Strava club (zero code) + Inte-Club preserved.
6. **AI text must be a view over facts the screen already shows**, with a no-new-numbers filter, and capped — the free brain covers ~70 answers a day for everyone.
7. **Training Preferences dials must each demonstrably change the plan** (your own days-question ruling), and be hidden where they can't.
8. **Non-race modes are COMPLEX** — every reader of "race" in the app must tolerate no race. Own planning round, after B-race/dials/queue land.
9. **One verify command before anything else.** Six documented harness faults came from steps quoted from memory.
10. **Launch hygiene is cheap and blocking** — and three in-app privacy sentences are already false.

### Gaps identified → fix
| Gap | Fix (stage) |
|---|---|
| Strength log orphaned on rebuild | A1 |
| 17 exercises + duplicate catalogue | A2 |
| No equipment/duration/level/sessions-per-week | A3 |
| No swap | A4 |
| No rest timer / supersets / guided player / completion | A5 |
| No 1RM / progression / records | A6 |
| No standalone programmes | A7 |
| Strength never reaches Strava | A8 |
| No watch strength | A9 (native) |
| No yoga/pilates | B12 |
| No manual/link activity, no PR system | B1 (+ PRs in B1) |
| No skip / time / ±1 week / return speed / realignment | B2–B6 |
| No B-race, no preference dials, no drafts/queue/post-race | B7–B9 |
| No AI briefing/insight | B10–B11 |
| No non-race modes | separate planning round |
| No privacy policy/terms; false privacy copy; no testers; no safety gate | D1–D4 |
| No Garmin | C1–C3 |
| Weak tooling (no verify, ad-hoc harnesses, doc drift) | T1–T6 |
| Accounts / sync / Android | separate planning round |

---

## Part 4 — Stages

Every stage: **A** objective · **B** ELI5 · **C** work · **D** verification · **E** risk/rollback. Every stage ends with `npm run verify` (T1) green, the CLAUDE.md "Write down…" entry, and a new dated `BATCHES` key in `docs/roadmap/index.html` when a step is genuinely done. Web + engine ship over the air; native stages (A9, C3 hardware) need Xcode-beta and an unlocked phone.

**Recommended sequence:** T1 → A1 → A2 → A3 → A4 → A5 → A6 → A7 → A8 → D3a/b/c → D1 → D2 → S → B1 → B2 → B3 → B4 → B5 → B6 → B7 → B8 → B9 → B10 → B11 → D4 → A9 → B12, with T2–T6 interleaved and C1–C3 slotted in the day Garmin approval lands. Two separate planning rounds after: non-race modes; accounts/network/Android.

### Track T — Tooling

**T1 · One-command verify**
- A. `npm run verify` runs the whole documented recipe so no step is ever quoted from memory.
- B. One command, one summary line. If it's green, the app is safe to push.
- C. `tools/verify.mjs`: build and read the exit code; `git status --short docs/voices/` must be empty (fail with the restore hint, never auto-restore); `node --check` every emitted `<script>` block (count derived); `tsc --noEmit` allowing only the one pinned pre-existing error; `node --test` under UTC, `Pacific/Kiritimati`, `Pacific/Pago_Pago` with `CHROME_PATH`, parsing both `ℹ fail N` and `# fail N`, requiring 0 fails and equal pass counts; run `tools/audit-*.mjs`; write `.verify-ok` (HEAD tree hash + counts); print one summary line.
- D. Break each step deliberately (a voices diff, a stray backtick, a failing test) — each caught and named.
- E. Pure tooling; no app change.

**T2 · Re-break harness** — `tools/rebreak.mjs`: JSON list of {file, find, replace, tests}; abort unless the anchor occurs exactly once; copy aside (never `git checkout`); rebuild if `web/app.ts`; parse both fail formats; report CAUGHT / ESCAPED / UNPARSABLE (unparsable ≠ success); restore and check sha256-identical. Node, not zsh.
**T3 · Store-key registry test** — derive every storage key literal in the built page; each `interun_*` or `rc_profile_v1`; `_vN` suffix except a pinned legacy list; each either in `BACKUP_NEVER` (credentials) or under `BACKUP_PREFIXES`; IndexedDB names listed. Catches a credential leaking into backups.
**T4 · Doc-drift guards** — `alfie-proxy/README.md` model/token cap equal the constants; every `BATCHES` id exists as a `data-id`, batch keys unique; a short `MILESTONE.md` checklist embedded in every Opus prompt.
**T5 · Pre-push hook (with your consent)** — refuse push without a matching `.verify-ok`; refuse commit messages quoting counts that differ from it; refuse `docs/voices/` changes unless `ALLOW_VOICES=1`; refuse `.p8`, `strava-secret.txt`, `mapbox-token.txt`, new `tmp-*`. Follow-up: untrack the `tmp-*` probe files already in the public repo.
**T6 · Worker typecheck + tests** — `alfie-proxy/tsconfig.json`, `npm run typecheck:worker` inside verify; pure modules unit-tested with node's runner. Required before C1.

### Track A — Strength

**Data model (read once).**
- Exercise **id** = stable slug (today's `EX` key: `squat`, `rdl`, …), added as `StrengthExercise.id`, set by `mkEx`. Never renamed or reused.
- **Set log** `interun_slog_v2` = `{ rows: [{ d, s, x, i, w, r, h, rpe?, at, m? }], bests: { [exId]: { w, e1rm, d } }, meta }` — `d` = date (plan ids recur across rebuilds), `s` session id, `x` exercise id, `i` set index, `w` kg, `r` reps, `h` hold seconds, `m:1` = migrated. Newest first, soft cap 12,000 rows. `bests` updated on write so pruning can't lower an all-time best (Shoe Rack rationale).
- **Completion** `interun_strengthlog_v1` = `[{ i, d, s, sec, sets, volKg, src: "plan"|"programme"|"adhoc", strava? }]` — one row per finished session, **not** in `interun_hist_v1`.
- **Per-exercise history** is derived (`slogFor(exId)`), never stored.
- **Programme** `interun_prog_v1` — `{ id, name, startIso, weeks, sessionsPerWeek, minutes, level, goal, equipment[], template[], moved, status }`; loads never stored ("suggested load" is a view over the log).
- **Preferences** live on the profile and reach the engine as `Athlete.strength?: { sessionsPerWeek, minutes, level, goal, equipment[] }` — the runner's answer, never clamped.
- `interun_slog` is never deleted; a one-shot idempotent migration stamps `d` from the planned date and `m:1`.

**A1 · Strength data foundation**
- A. Stable exercise ids and a dated, id-keyed, rebuild-proof set log.
- B. Nothing new on screen. Every set you log is now filed under the exercise and the day, so rebuilding your plan no longer throws the history away. Old entries carried across once.
- C. `types.ts:164-192` add `id`, `restSeconds?`, `holdSec?`, `equipment?`, `superset?`; `mkEx` (`session-templates.ts:1895`) sets `id = key`. `web/app.ts`: declare `SLOG_KEY`/`SLIFT_KEY` beside the other store keys at `:6253` (documented TDZ trap); `loadSlog2/slogWrite/slogFor/slogForSession` with caps and try/catch; `migrateSlog()` once from `adoptPlan` (`:7120`) guarded by `meta.migratedAt`; `exerciseBlock(sessId, iso, e)` inputs carry `data-x/data-i/data-d`, the `oninput` at `:11326` writes v2; `strengthHistory()` reads v2 by `x`.
- D. New `test/strength-log.test.ts` driven via the emitted block: every `EX` key equals its `id`; 16 legacy ids pinned; migration yields rows with `d`, `x`, `m:1` and is idempotent; a row survives a rebuild with a different long-run day; new keys appear in `backupKeys()`; key declared before `adoptPlan`. Re-break: drop `id` from `mkEx`; make migration re-run; move the key below `adoptPlan`.
- E. Migration dates rows by planned date, flagged `m:1`. Rollback: delete the v2 key; the archive is untouched.

**A2 · Exercise library — one definition, 60+ exercises, designed to reach 150+**
- A. Move the catalogue into the engine, grow it across Runna's equipment list, make the Learn hub read the same definition.
- B. A browsable library with equipment filters; every exercise has muscles, a cue and a demo (animation where drawn, schematic figure otherwise). No second copy of any cue.
- C. New `src/strength/library.ts`: `EXERCISES: Record<id, ExerciseDef>` (name, primary, secondary, pattern, equipment[], minLevel, unilateral?, hold?, cue, anim?), `EQUIPMENT` (Runna's nine), `PATTERNS`, `alternativesFor(id, equipment)`. Seed from `EX`; `session-templates.ts` imports it. Export via `web/entry.ts:44`. Delete `STRENGTH_LIB` (`web/app.ts:19281`); `strengthView()` (`:19326`) groups `RC.EXERCISES` by pattern with equipment chips. Add `POSES` for new patterns (pull, carry, rotate).
- D. Ids unique and slug-shaped; every `pattern` in `POSES` (unknown patterns silently draw a squat); every `anim` exists or is listed pre-wired; every equipment tag ∈ `EQUIPMENT`; copy sweep forbids "prevent(s) injury"/"guarantee"; no literal cue in `app.ts` outside the engine dump. Re-break: pattern "typo"; duplicate id; a cue back in `app.ts`.
- E. Bundle size from inlined WebPs — stills only for new items; animation optional by design.

**A3 · Strength preferences, engine builder, placement (Runna parity)**
- A. Ask Runna's questions; the engine builds and places sessions from them.
- B. You pick 0–4 sessions a week, 30/45/60 min, level, Running Focus or All-Round, and your equipment. The plan builds sessions you can actually do, the right length, on sensible days.
- C. Profile `strengthPrefs`; Setup rhythm section (`:21974`, `SETUP_TOPICS.rhythm :22040`) — sessions/week 0–4 replaces Yes/No, `includeStrength` derived for old readers; `applyProfile` (`:6521`) passes `strength: prefs` unclamped. New `src/domain/strength-days.ts` `strengthSessionsFor(athlete, week)` — one definition: requested count in base/build (≤4), `min(req,2)` peak, `min(req,1)` deload, taper 1 then 0; legacy path keeps today's 2/1/1/0 and the beginner rule. `strengthSession(phase, maintenance, {competitive, prefs, slot})`: exercise count derived from minutes (`sets × (40 s work + rest)`), so duration is computed not typed; equipment filter via `alternativesFor`; level sets sets/reps/rest (`REST_BY_INTENT`: 3–6 → 150 s, 6–8 → 120 s, 8–12 → 90 s, holds 45 s, plyo 90 s); All-Round adds push/pull; plyo only build/peak non-maintenance on ≤2 sessions/week with `PLYO_DOSE` split so weekly contacts stay in band; supersets at 45/60 min intermediate+. Placement in `addStrength`: free days in `EASY_REL` order, then easy-run days; never the long-run day; heavy lower-body never the eve of the long run or the first quality day; `applyRaceDay` clearing extended to 4 sessions.
- D. `test/strength-prefs.test.ts` sweeps prefs × phases × 7 long-run days × 4 distances: count = `strengthSessionsFor`; minutes ±5; no unowned equipment; contacts in band (`handoff-ports.test.ts:196` stays green); heavy legs never eve of long run; ≤1/day; **prefs absent ⇒ byte-identical plan**; `profileImpact` "Strength & mobility sessions" row changes with sessions/week. Re-break: clamp in `applyProfile`; drop the eve rule; hardcode minutes.
- E. Existing runners' plans must not move: asserted. Rollback: remove the questions.

**A4 · Swap an exercise**
- A. Replace any exercise with a like-for-like alternative that persists.
- B. "Swap" offers alternatives with the same movement and muscle that fit your equipment. The swap sticks; the log follows the exercise you actually did.
- C. `SWAP_KEY = "interun_swap_v1"` `{ sessionId|fromId: toId }`; `withSwaps(sess)` applied in the sheet (`:11273`), history, player and watch payload; slot keeps sets/reps/load/rest. Rule: same pattern + primary (fallback same pattern), owned equipment, ranked by secondary overlap. Prune stale swaps in `seedDone` like `dayOverride`.
- D. Candidates share pattern+primary; prescription preserved; stale swap pruned; every consumer of `sess.exercises` calls `withSwaps` (derived by grep). Re-break: different-pattern candidate; skip `withSwaps` in one consumer.
- E. Rollback deletes the key.

**A5 · Session player — rest timers, supersets, tap-to-log, completion**
- A. Strength gets a Start button, a guided player, and a recorded finish.
- B. Tap Start on a strength day: exercises run in order (supersets alternate), each set logged with one tap using last time's numbers prefilled, a rest countdown buzzes at ten seconds and zero, holds count down. Finishing ticks the day and shows under Activities → Strength.
- C. `startBtn` (`:11290`) strength branch → `openStrengthPlayer(sess, iso)`; **never** `startSession` (GPS). Player state modelled on `STRETCH`: rest uses an absolute end timestamp (iOS throttles intervals); `haptic("tick"/"lift"/"success")`; `strengthStop()` in `closeSheet` (`:11345`). Finish writes one completion row, sets `state.done`, and `seedDone` re-derives today's completion from the store. Strength tab lists sessions above exercise cards.
- D. Superset ordering; timer reads `Date.now()` end; `closeSheet` calls `strengthStop`; strength Start never reaches `RC.LiveSession`; finish idempotent; done-state derived at boot; the no-duplicate-function sweep stays green. Browser: log 3 sets, background 20 s, countdown still right; kill the sheet mid-rest, no second timer.
- E. Rollback: hide the Start branch.

**A6 · Progress — e1RM, suggested load, records**
- A. Turn the log into coaching.
- B. Each exercise shows best weight, estimated 1RM (labelled "estimated"), weight lifted per week and a trend. The kg box suggests the next load and says why. A new best gets a toast.
- C. `src/strength/progression.ts`: `epley1RM(w, r) = w × (1 + r/30)` for 1–10 reps (none for holds/bodyweight); `suggestLoad()` double progression — all sets at top of range → `+LOAD_STEP` (2.5 kg; 5 kg for barbell squat/hinge ≥ 40 kg), any set below range → −5%, else hold; last RPE ≥ 9 → hold; no history → `loadPercent1RM × best e1RM` or blank. `src/strength/records.ts` `detectStrengthRecords()` — heaviest set, best e1RM, most volume; strictly greater. Suggestion is a **placeholder**, never a value. Export via `entry.ts`; feed achievements.
- D. Epley values; each rule direction; a suggestion never appears in a written row (guard reads `value`, not `placeholder`); records strictly greater; "estimated" copy sweep. Re-break: flip a rule; write placeholder into the row.
- E. Beginners: no history ⇒ blank guidance.

**A7 · Standalone programmes + plan integration**
- A. Multi-week strength programmes that coexist with the running plan under explicit rules.
- B. Create a 4–12-week programme from the same questions. Its sessions appear on Today and the calendar on days that don't fight the running (never the day before your long run), and the plan's own strength steps aside so you're never asked to lift twice.
- C. `src/strength/programme.ts`: blocks — weeks 1–2 technique (2–3 × 8–12, 70%), 3–5 loading (3 × 6–8, 75–80%), 6+ heavy (3–4 × 3–6, 80%+), deload every 4th week (−1 set, −10%); A/B(/C) rotation. Sessions materialised as `EXTRA` entries (`:11474`) with ids `p<pid>-w<k>-s<j>`; `extraSession` (`:11661`) builds them so Today, calendar, reminders and `watchPayloadForToday` work unchanged. `placeProgramme()` in `adoptPlan` for future unmoved sessions: never long-run day, race day or eve; heavy lower never eve of long run or first quality day; ≤1 strength/day. `Athlete.strengthProgramme?: { active: true }` → `strengthSessionsFor` returns 0 with a plan note.
- D. Placement legality across 7 long-run days × 4 distances × 7 race weekdays; block progression monotonic with deload dips; plan strength 0 + note when active; `extraSession` output carries ids. Re-break: remove the eve rule; drop the note.
- E. Re-placement of unmoved future sessions only. Note `loadExtra` prunes past extras — history comes from the completion store.

**A8 · Strava — strength as "Weight Training"**
- A. Finished strength sessions reach Strava with the right activity type.
- B. Appears on Strava as Weight Training with duration and a sets/volume line, using the same connection and auto-send switch as runs.
- C. Worker `strava.ts:272,292`: `SPORT_TYPES = ["Run","WeightTraining"]`, read `sportType`, default Run, reject unknown; `/strava/status` reports `sportTypes`. Client `strengthStravaPayload()` (manual kind, `trainer:1`, distance 0) sent **only** when status lists WeightTraining — an old Worker would post a Run.
- D. Worker tests; payload shape; handshake gate re-broken (strength send refused against a status without WeightTraining).
- E. Deploy skew mitigated by the handshake. Wrangler deploy is your manual step.

**A9 · Apple Watch strength (native, Xcode-beta)**
- A. Log sets and run rest haptics from the wrist.
- B. A strength day on the watch shows the list; tap a set to log it (reps/weight prefilled), the wrist buzzes when rest ends, sets land in the phone's log.
- C. `watchSessionPayload` (`:8395`) adds `exercises`; WatchBridge key list (`WatchBridge.swift:652`) includes it. Swift `PlannedSession.exercises?`, `isStrength` → `StrengthView` replacing the refusal text (`SessionDetailView.swift:64-72`, `TodayView.swift:425`); `HKWorkoutSession` `.traditionalStrengthTraining/.indoor`; haptics via `WKInterfaceDevice`; sets return as `strengthLog` → `window.__interunStrengthLog`, idempotent like `__interunWatchRun`.
- D. Swift source guards (`watch-start-refusal.test.ts` style): payload key in the bridge list; strength never opens a `.running` config; ingest idempotent; **add the missing guard that `isRunnable` mirrors `PRIMARY_TYPES`**. Hardware: log a set, see the row on the phone.
- E. Needs an unlocked phone; ships independently of A1–A8.

### Track D — Launch hygiene (after A8)

**D3a · Safety before the plan** (`pc-safety`) — ✅ **DONE 2026-09-21.** See CLAUDE.md's dated chapter for what was measured; the two things it deliberately does NOT do are gate the old profile setup form and gate STARTING a run. Original spec: new wizard step `safety` first in both branches of `wizStepIds()` (`:22720`): `checks(FLAGS_PHYS)` + "None of these", `checkinConsent()` (the consent guard demands it), `EMERGENCY_BANNER()`. On Next: `RC.screenRedFlags`; emergency → "Get help first", plan not built; urgent/professional → guidance + explicit "I understand, continue"; else proceed. Tests: `safety` precedes `goal`; `wizardFinish` unreachable while blocked; onboarding tests green in three timezones.
**D3b · Under-18 gate** (`pc-youth`) — **your call; recommendation: adults only, said plainly.** `applyProfile` returns a `blocked: "under18"` result for age 12–17 (never a throw — `recompute()` runs at boot) and `adoptPlan` renders a kind notice pointing to a coach or junior parkrun; "Prefer not to say" stays allowed; nothing deleted. Tests: age 15 → blocked, 18 → plan; both forms show the notice.
**D3c · Wellbeing tick-boxes** (`pc-wellbeing`) — ✅ **DONE 2026-09-28**; what was built and measured is in `notes/clinical-guides.md` (the D3c chapter). Original spec: new `HUB_CHECKINS` card `wellbeing` with `checks(FLAGS_WELL)` + consent + banner, `runWb()` → `screenRedFlags` → `renderResult`; fix the two stale "proper symptom checker" sentences and point `alfieSafetyAnswer` (`:9720`) at it. Not inside `redflagsView` (guard forbids inputs there).

**D1 · Privacy policy + terms** — ✅ **DONE 2026-09-28.** What was built and measured is in `notes/privacy-and-app-store.md` (the D1 chapter). Original spec:
- A. Two static pages, truthful to the data map, linked from Support and the App Store, with a guard that stops in-app copy drifting.
- B. Write down exactly where each piece of data goes, once, and make the app check it never tells a different story.
- C. `docs/privacy/index.html`, `docs/terms/index.html` (hand-written; add to the rsync excludes in `ios/make-project.py:46`). URL `https://padder1980.github.io/Inte-Run/privacy/`. Sections and the facts each states: controller (you, UK); no accounts/analytics/crash SDK; on-phone data list; Ask Alfie (question, plan summary, last eight messages, opaque per-install id → your Cloudflare Worker → **Cloudflare Workers AI**, nothing stored, red flags handled on the phone); Strava (device key, tokens on the Worker hashed, add-only, disconnect revokes); weather + place names (Open-Meteo, Nominatim), map tiles (Mapbox, your token); Apple Health writes; calendar export; OTA page fetch from GitHub Pages; backup file contents (incl. Alfie chat and journals, never the Strava key or Mapbox token); retention/rights (export = access, erasure = disconnect Strava + delete app); children (adults only from D3b); dated Garmin placeholder. Terms: not medical advice (reuse `NOT_A_DIAGNOSIS`), stop-and-seek-help, no warranty, UK law. **Rewrite the false sentences** at `dataView :20716`, `connectView :20017`, voice packs `:19603`, and the stale `PrivacyInfo.xcprivacy` / entitlements comments; fix `alfie-proxy/README.md`'s model name. Support card `legal` in `HUB_TOOLS`, opens Safari.
- D. `test/privacy-copy.test.ts`: every `https://` host in the built page + the Worker's outbound hosts appears in the policy and vice versa; processor named matches `BRAIN`; every "no server / nothing uploaded" sentence registered as function + exact text so a rewrite is deliberate. Re-break both directions.
- E. **You must have the text legally reviewed** before external TestFlight. Rollback: pages are additive.

**D2 · TestFlight testers** — ✅ **DONE 2026-09-30 for the first tester (you)**: group "Internal Testers" made, build 562 installed over the Xcode copy after a backup. Inviting 5–10 more testers is yours whenever you are ready (`p2-test` stays unticked until they have). Build 562 was uploaded 2026-09-29 (xcodebuild, the release Xcode; the watchOS 26.5 platform had to be downloaded first; personal voice packs are now left out of every archive). The tester brief is live at `/testflight/testers/`. **Left, all yours:** the "Internal Testers" group with automatic distribution, yourself in it, install and check "This version" says 562; optionally the key below. Details in `notes/ios-native.md` (the D2 chapter). Original spec: you: API key (App Manager) to `~/.appstoreconnect/private_keys/AuthKey_<KEYID>.p8` + `issuer_id.txt`; internal group "Internal Testers" with emails. Opus: TESTFLIGHT.md step 2 (regenerate, archive, export, upload — `docs/voices/` clean), then `node tools/testflight-distribute.mjs <build> "Internal Testers"`. Tester brief under `docs/testflight/`: what works, Garmin pending, how to report (screenshot + the Support › Your data lines). Internal ≤100 needs no review; external needs Beta App Review + the D1 URL. Verify: script exits 0 naming the build; a tester's Your data quotes the build stamp.

**D4 · Submit checklist** — ✅ **KIT READY 2026-10-06; THE SUBMISSION IS THE OWNER'S** (`docs/submit/`, `APPSTORE.md` section 9, `tools/store-shots.mjs`, `test/submit-checklist.test.ts`; the D4 chapter of `notes/privacy-and-app-store.md`). Original spec: one page: done (`ITSAppUsesNonExemptEncryption=false`, usage strings, `PrivacyInfo.xcprivacy` for the phone AND the watch, background modes, `ExportOptions.plist`; and from Y6 the age-rating answers, the App Privacy label, the review notes and the category — all in `APPSTORE.md`); not done (privacy URL from D1; screenshots iPhone 6.9"/6.5" + Watch via the `tools/story-shots.mjs` pattern; a support URL that leads to real contact details, which Apple requires). ⚠️ The old "age rating adults-only" here was superseded by the 12-17 programme. Verify: a dry-run "Submit for Review" reaches the confirmation with no red fields. Expect one rejection.

### Track S — Strava club (zero code + one row)
You create the club and give me the URL. App: `CLUB_URL` constant; a row in `viewCommunity()`'s empty feed state and a `HUB_LEARN` card, both `window.open(_blank)`. Copy pinned by test: "Join the Inte-Run club on Strava — the club lives on Strava, not in this app." Guard rejects "feed", "followers", "members" in that row.

### Track B — Running-layer parity + AI coach

Standing rules: every plan mutation uses the existing commit pattern (snapshot → mutate → `recompute()` → `computeToday(); seedDone(); restoreTicks(); saveProfileStore()` → `toastUndo`), never assign `PLAN` by hand; new Manage-plan rows are found by the reachability walk in `test/manage-plan.test.ts`; every stage ends in a choice.

**B1 · Manually add a run, link a run to a planned session, automatic Personal Records** — ✅ **DONE 2026-10-02.** What was built and measured is in `notes/manual-runs-and-records.md`. Changed from this spec, deliberately: the record's pband is null even when linked (a typed time has no kilometres to judge; the effort band IS stamped); `anchor`/`pmodel` are always set (as the wrist does, or the flags walk stops); the run is inserted in date order, not unshifted; the records are called "Best" (his vocabulary — a PB is a typed race time); links are never pruned in seedDone (no undo snapshot includes them). Original spec:
- A. One manual-entry path through `saveRuns()`, a link to the session it fulfilled, and PRs derived from history.
- B. Ran on a gym treadmill or another watch? Add it (distance, time, date, type, notes) and say "this was my planned session". Nothing is invented — no route, no splits, no heart rate. PRs at 5K/10K/half/marathon/5 mi/10 mi appear in Performance.
- C. Sheet from the Logbook "+" and the session sheet ("I did this elsewhere"); reuse `fmtDigitsToTime`/`bindTimeInput` and native selects. Record = `liveRunRecord` subset with `manual:true`, `id:"man-"+ms`, `route/splits/steps: null`; `pband/rband/anchor` only when linked (as `ingestWatchRun` does, `:8764-8804`); `state.logged.unshift` → `saveRuns()` → the three hooks (`shoeCreditRun`, `stravaMaybeAutoSend`, `clubMaybeAutoPost`). `syncHist` row gains `x: "manual"|"indoor"|"sim"` (absent = outdoor measured). Link store `interun_link_v1 { runId: { sid, wk, iso } }`; `seedDone` marks linked sessions done and prunes. PRs: derive from `interun_hist_v1` rows without `x`, plus manual PB entries; render in Performance; feed achievements; **`x` rows are excluded** from PRs.
- D. Driven: manual run → hist row with `x:"manual"`; link → `pband` present, `state.done` true after rebuild; `runVerdict` never judges pace on it; flags engine ignores it unless linked; PR excludes manual/indoor. Re-break: bypass `saveRuns` with a direct `setItem`.
- E. A fourth save path forgetting a hook — guard asserts the three hooks. Rollback: remove the sheet.

**B2 · Skip a single session** — ✅ **DONE 2026-10-02** (the B2 chapter in `notes/manage-plan.md`). Changed from this spec, deliberately: skips are found by `weekSkips` and never by `adjustFor`; they are kept 42 days rather than pruned at their day, and capped apart from the windows. Original spec: row `{ kind:"skip", from, to, mode:"skip", sid }` in `interun_adjust_v1`; `adjDrops` gains `if (a.mode==="skip") return s.id===a.sid` **after** the race guard (`:6760-6766`); listed under Planned breaks with Cancel; a skipped session leaves RAW so it does not count as a miss (toast says so). Re-break: move the branch above the race guard.
**B3 · Time of day** — ✅ **DONE 2026-10-02** (the B3 chapter in `notes/manage-plan.md`). Changed from this spec, deliberately: entries are `{ t, iso }` matched on (week, id), and seedDone prunes them by date rather than by plan membership. Original spec: `interun_time_v1 { sid: "HH:MM" }`, pruned in `seedDone`; `buildSessionsIcs` (`:9500-9515`) emits timed `DTSTART/DTEND` + `TRIGGER:-PT30M` for timed sessions, all-day otherwise; `buildReminderSchedule` (`:8246-8298`) replaces slot "a" for that day with time − 30 min; native `<input type="time">` in the session sheet. Verify by parsing the `.ics` and the schedule item.
**B4 · Move a session ±1 week** — ✅ **DONE 2026-10-04** (the B4 chapter in `notes/manage-plan.md`). Changed from this spec, deliberately: `applyCrossWeekMoves` runs BEFORE `applyAdjustments`, not after (after, a holiday over the week a session left took it, and a skip of a moved session let it reappear); it reads the store, not state (boot order); it is order-free (lift every move, then place); runs only; an easier week the runner chose takes nothing in or out; and session ids had to become calendar-week ids first. Original spec: override gains `wk: ±1`; `applyCrossWeekMoves()` in `adoptPlan` after `applyAdjustments` moves the RAW session, sets `dayOfWeek`, re-derives both weeks with `RC.weekVolumeMeters` and re-projects with `RC.weekView`; refuse a target day holding a PRIMARY run, refuse `HARD_BEFORE_RACE` types on race eve (export the set — one definition), refuse into/out of race week; `seedDone` prunes stale. **Highest-risk B stage** (collision belt). Re-break: skip the re-projection and watch PLAN/RAW disagree.
**B5 · Return-speed choice** — ✅ **DONE 2026-10-04** (the B5 chapter in `notes/plan-adaptation.md`). Changed from this spec, deliberately: holidays that took running out ask too, not only ease windows; the break is captured at the top of `saveAdjust` (before its prune) and at launch; and Slowly is ALWAYS two easier weeks — never the pause's rebuild, because `returningFromBreak` is a permanent brake under the rebuild-from-today (measured). Original spec: when an `ease` window ends, write `interun_reentry_v1`; Today shows one card (weekly review suppressed) with Slowly / Balanced / Quickly mapped to existing mechanisms via `pauseTierFor(days)` (Balanced = one `recovery` row via `applyEaseWeek`; Slowly = two eased weeks or the pause rebuild tier), each quoting the km it produces. Re-break: remove the review suppression → two questions render.
**B6 · Missed-sessions realignment prompt** — ✅ **DONE 2026-10-04** (the B6 chapter in `notes/plan-adaptation.md`). Changed from this spec, deliberately: "rearrange" became "ease back in" (the engine's missed-session rule is not to cram missed work forward); "extend" moves the block's start with the race date, because the block is now anchored; the gap counts from the later of the last run, the plan's start and the end of a booked break; and its own evidence function rather than easeWeekEvidence (which never looks at the current week). Original spec: from `easeWeekEvidence`: ≥3 trailing misses, or ≥7 / ≥28 days since the last `state.hist` row (the repo's own `PAUSE_TIERS` / `returnToRunningPlan` lines). Options by tier — ≥3: carry on / rearrange (uses B4); ≥7 days: extend (shift `raceDate`) / rebuild to original date; ≥28: start fresh (`startWizard`). Each quotes date/km like `pausePlanHtml`. Store `interun_realign_v1`, re-asks only when the tier rises; replaces the review card while showing. Re-break: fire from `state.done` → the "never from state.done" guard fails. Ship without "rearrange" if B4 slips.
**B7 · B-race** — ✅ **DONE 2026-10-04** (the last chapter of `notes/plan-engine-models.md`). Changed from this spec, deliberately: applied after the volume fit, not in `buildFull` (inside, an eased peak week moves the fit and every week with it, breaking D's byte-identical A-race week); the taper cut is tested against the designed peak (a B-race in the last build week replaces the biggest week); the app offers only the distances it knows (no mile); and the week before keeps its long run the longest (`keepLongRunLongest`).
- A. A secondary race inside the plan reshapes its fortnight through the engine.
- B. Add a 10K six weeks before your half: the week before gets lighter, race week keeps one sharpener and puts the race on the day, the week after starts with rest and an easy jog. The A-race and its taper are untouched.
- C. `profile.bRace = { distance, dateIso }` (→ `PLAN_PROF_FIELDS`, `DEFAULT_PROFILE`, journals); passed as `GenerateOptions.secondaryRace`. Engine: export `secondaryRaceWindow()` (shorter than A; week ≥ 2; ≤ last non-taper week — yields Runna's 7–10-day exclusion); `applySecondaryRace()` in `buildFull` after `applyRaceDay`: week before → `easeWeek(week, "race")` (new `EaseReason`) unless `isDeload`; race week → one `taperSession`, easy/long scaled by the B-distance race-week multiplier, `raceDay()` on the day, eve rule with `shakeoutSession`; week after → rest then a 25-min recovery jog; mark `PlannedWeek.secondaryRace`. `adjDrops` never removes `race`. Manage-plan row "Add a race" with window-bounded pickers and a `profileImpact` preview; listed under Planned breaks with Cancel.
- D. Window rules; A-race week byte-identical; taper cut ≥ 0.30; no adjacent hard days. Extend `tools/audit-progression.mjs` with a B-race axis that skips transitions into/out of `secondaryRace` weeks; sweep before/after. Re-break: place the B-race in the taper.
- E. Option absent → generator unchanged.
**B8 · Training preference dials** — ✅ **DONE 2026-10-05** (the last chapter of `notes/plan-profile.md`). Changed from this spec, deliberately: the growth dial's effect is stated as the peak's height above the stated mileage (the fit takes week one down too, so growth from week one is not reliably smaller), and it steps back — Steady to Gradual to the usual — wherever the taper or week one would not hold, with a note; `longRunRangeFor` returns the engine-tested `choices` (holding is not monotonic in the cap), and a long-run cap is held on easy running, week one and the long run as the week's longest, searching down before up; the hard-days question also hides under 18 (it changes nothing there).
- A. Three dials that each move one named constant, offered only where the plan can honour them.
- B. "How fast should mileage grow, how many hard days, how long may the long run get." Each shows its effect before you save; hidden where it would change nothing.
- C. Volume: `PEAK_VOLUME_MULTIPLIER` per plan — Progressive 1.25 (default, byte-identical), Gradual ~1.15, Steady ~1.05, `EASY_START_FRAC` following by derivation (`generate-plan.ts:438`); offered only when `volKm` is stated (else hidden and said why). Difficulty: Comfortable = `qualitySessionsThisWeek` → `min(byPhase,1)` outside peak; Balanced = today; Challenging = base gets 2 after the foundation block for ≥5 days and `vScale ≥ 0.9`, protected by the existing `intensityProfile/noWorse` post-condition and a note when it falls back. Longest run: `Athlete.longRunMaxMinutes` clamps `peakLong` in `buildAll` (never below `longFloorMin`); export `longRunRangeFor()` so the picker offers reachable values. Fields → `PLAN_PROF_FIELDS`, `SETUP_TOPICS.rhythm`, wizard; hidden for beginner tracks.
- D. Audit extended with the three axes before/after; `test/session-library.test.ts` intensity sweep gains them; defaults byte-identical across the grid; each non-default value changes ≥1 week; taper ≥ 0.30 and week-one ≤ 1.10 hold. Re-break: set Steady to 0.9.
- E. Values are proposals; the sweep picks them. Fields absent → defaults.
**B9 · Plan queue, drafts, post-race handover** — ✅ **DONE 2026-10-05** (the last chapter of `notes/manage-plan.md`). Changed from this spec, deliberately: the stored plan's goal and choices are adopted but the runner's own state (fitness, mileage, status, age) is whichever is newer (`RUNNER_STATE_FIELDS`, stamped by `saveProfileStore`); the recovery week is a later start with plain guidance, not a block of sessions (non-race modes keep their own round); an Up next plan never starts by itself — race day asks; and the journal now keeps one row per plan across pauses and date edits (`adoptPlan(out, { newPlan })`). Spec: `interun_queue_v1 [{ id, name, status:"draft"|"upcoming", prof, createdIso }]` (intent, separate from the journal's record of blocks that ran); wizard "Save for later"; adoption factors `reusePlan` into `adoptProf(prof, newDate)`; handover card on Today when `raceDate < today` and no later plan: start the next plan / recovery week / keep this one, with dates; re-anchor `recentTimeS` from the logged race **as an offer**. "Your plans" screen: current / upcoming / drafts / completed / incomplete. Re-break: adopt by assigning `PLAN`.
**B10 · Briefing + insight fact packs with rule-based text (free, offline)** — ✅ **DONE 2026-10-05** (`notes/briefings-and-insights.md`). Changed from this spec, deliberately: the briefing takes the chips' own numbers from the sheet (`briefingFacts(sess, iso, week, shown)`), and the insight takes the page's own analysis and verdict (`insightFacts(run, a, v)`) — handed in, so neither can disagree with the screen; heat and readiness are today's only; the cache entry holds paragraphs keyed on the pack, with a wording version. Spec: `briefingFacts(sess, iso)` from existing sources only (`sessionStages`, description, `warmupCardFor`, `heatOffer`, `RC.fuellingFor`, phase/week, last run of the same type via `runVerdict` + RPE, readiness); `briefingText(facts)` templates like `debriefParagraphs`; card in the session sheet for sessions ≤ tomorrow. `insightFacts(run)` from `runAnalysis`, `runVerdict`, `debriefParagraphs`, `runEvidenceConfidence`, RPE, `alfieNextSession`, `logTotals`; thumbs `run.react` saved via `saveRuns()`; insight renders after the reaction. Cache `interun_brief_v1`, pruned in `seedDone`. Guards: every number in the text is in the fact pack; no second derivation; no plan-changing call reachable from the card; medical-claim sweep.
**B11 · AI expansion through the Worker, gated** — ✅ **DONE 2026-10-05** (`notes/briefings-and-insights.md`). Changed from this spec, deliberately: the reply is also capped at 110 words in the app; the pack sent leaves out the morning check-in and whether anything hurt (and a run where something hurt is not offered); the offer appears only once the server's `GET /` lists the mode (deploy skew fails closed); a full day's allowance keeps the offer. Spec: reuse `POST /` with `mode:"briefing"|"insight"` + `context` = facts (branch before the "no question" 400); `MODE_EXTRA[mode]`: only the numbers given, ≤80 words, no diagnosis, no plan changes. New KV buckets `rl:brief:` with `GLOBAL_BRIEF_DAILY` (~40) and `PER_DEVICE_BRIEF_DAILY` (~3) checked before the model; `GET /` reports them. App: "Expand with Alfie" tap, once per session id; reply passes a **no-new-numbers filter** (every number must occur in the serialised facts) and a medical-term sweep, else the rule text stays; cached `src:"ai"`. When `BRAIN` moves to Claude, briefings use Haiku. Re-break: remove the number filter.
**B12 · Yoga / Pilates / Stretch & Stability (later)** — `src/science/mobility-sessions.ts`: `Pose {id, name, seconds, bothSides, breaths?, area, cue, pattern}`, `composeSession(type, minutes, level)` from a pool, unlock `level = min(max, weeksOnPlan+1)` derived from `CURRENT_WEEK` (never stored); `profile.mobility {type, days, minutes}` → `GenerateOptions.mobility` → `buildWeek` emits `mobility` sessions on those days (non-PRIMARY; no watch); player generalised from `STRETCH`; `exerciseBlock` hold mode; new `POSES` silhouettes. ~30 poses minimum for three types × 10/20/30 min — **authoring is the bulk**; ship one type first. Extend `test/stretches.test.ts` copy bans; holds sum equals the advertised total; placement never lands two runs on a day.
**B13 · The coach says each runner's own name** (the owner, 2026-09-29, during D2) — *"The voice coach should say the name of the person who has the account during the sessions."* Today the phone plays recorded clips: a name-free shared catalogue, plus personal packs made for one name in dev (`voice-dev/generate-elevenlabs.py --personal`), gitignored, baked into the owner's own builds only, and left out of every archive for Apple since D2 (`ACTION=install` in `ios/make-project.py`). The watch already says any name, because it speaks live. **Three designs to put to the owner before anything is built:** (a) the phone's own speech for the name alone — free and private, but a second voice mid-sentence, which is why the watch speaks everything live; (b) a clip per runner made by a voice service at setup — their first name leaves the phone, so a new `PRIVACY_FLOWS` row, consent, the under-13 lock and the policy all follow; (c) the most common first names recorded ahead, with the name-free lines for everyone else. ✅ **BUILT 2026-12-16 — design (a), his choice that day.** The phone's own voice says the first name alone, just before the line, at the start, halfway, the final effort and the finish (`RC.NAME_TRIGGERS`); an on-device voice only; Swift says it from a pocket behind `__interunCoachNativeName` (needs a rebuild); "Say my name" in Profile › Voice coaching. `notes/voice-coach.md`, last chapter.

**B14 · Stages: a road to a long-term goal** (the owner, 2026-11-18, approved the same day) — his own half-marathon plan (Building the habit + after an injury, target 1:35) had no harder session in any week and nothing ever moved him up. A goal becomes a road of stages (Rebuild → Base → race block, laid back from race day as today) with a checkpoint at the end of each: the app shows what it saw, the runner chooses — move up, stay a little longer, or ease back. Full design, the measurements and his five decisions: `STAGES.md`. Harder sessions return after the Rebuild checkpoint (overturning the 2026-09-01 returning-beginner rule for the rest of the plan); a checkpoint is ≥80% done over the last two weeks, no pain flagged, the stage's key run done; when time runs short every option is offered, none chosen by the app; race goals first, no-race goals later as their own planning round. **Built 2026-11-18** (engine, stored road, checkpoint card, road on the Plan screen and in the wizard, honest target); 12–17 runners are not placed on a road yet (run-walk since §10 piece 2, regular and competitive runners since piece 3, 2026-11-19). Clinical review for the injury wording. **Approved next (2026-11-18, "yes to all five, build it"): blocks for every long-term goal** — 4-week blocks (6 at most) at every level, two walk-run blocks for "Just getting started", roads for regular and competitive runners, a checkpoint every 4 weeks inside race blocks, rolling test-ended blocks when no race is set, and an end-of-block test chosen by level (`STAGES.md` §10). **Pieces 1–2 built 2026-11-18** (4-week blocks with the test by level; two walk-run blocks for "Just getting started"); **pieces 3–4 built 2026-11-19** (regular and competitive runners' roads with race-block checkpoints; goals without a race as rolling blocks, the owner: "Yes, all your picks") — all four done. **A beginner's road to a 5K built 2026-11-29** (his "Build the beginner 5K road fix", `STAGES.md` §11): "Just getting started" + a 5K goes walk-run → only the Base safe steps need → a 5-week 5K block, no Rebuild — 23 weeks instead of 30 on his example; a beginner coming back from injury or time off keeps the old road (his decision, Road Map `pc-5k-comeback-road`).

**B15 · Plan setup that explains itself** (the owner, 2026-11-29, after the first TestFlight friends said a new runner "might find it difficult to know what they're doing") — ✅ **BUILT 2026-11-29**, plan approved the same day. The wizard became six named chapters (Health check · About you · Your running · Your goals · Your week · Your plan). Every step says why it asks, every answer who it is for, and once answered what it means for the plan (engine numbers only). Plain questions (can you run 30 minutes, how often, for how long, how far) drive a SUGGESTED level (`RC.recommendLevel`, `src/athlete/level-recommendation.ts`) — the runner still picks; a comeback with a year or more of running is suggested Regular runner, Rebuild doing the gentle start. A long-term big goal (`profile.ambition`, never an engine input) picks the suggested next goal and the earliest full-road date, ends the road in the summary and comes back after race day. The target time shows the Plan screen's realism verdict live. The summary shows the first week's real sessions and what happens next. Design, the four worked runners and the traps: `notes/plan-setup-wizard.md`. Found on the way, his decisions: `pc-beginner-5k-road`, `pc-comeback-longrun`, `pc-youth-gap`; for the clinical reviewer: `pc-wizard-clinical`. **Later the same day, his two asks after trying it:** one spacing rhythm on every step (sections own the spacing), and strength on/off — its own wizard step in "Your week" and an always-visible switch on the Plan page (`strengthToggleHtml`, `setStrengthOn`); the beginner 5K road went to its own session.

### Track C — Garmin (the day approval lands)

**C1 · Server** — `alfie-proxy/src/garmin.ts` (routes) + `garmin-map.ts` (pure mapping, unit-tested) mirroring `strava.ts`: expected OAuth 2.0 + PKCE, single-use nonce, tokens at `gtok:<sha256("interun-garmin:"+deviceKey)>` via one `subjectHash()` commented for future re-keying to a user id, reverse index `guser:<garminUserId>` (webhooks arrive by Garmin user). Mapping: warmup→WARMUP, rep/steady→INTERVAL, recovery→RECOVERY, cooldown→COOLDOWN; duration→TIME, distance→DISTANCE; pace band → speed m/s; RPE-only steps open-target; rep+recovery with shared `repeatCount` fold into one repeat group (6 × 1 km = 2 steps × 6); names truncated to 15 chars; refuse >50 steps; strength never pushed. Phone POSTs a **plan snapshot** (next 28 days) to `/garmin/plan`; Worker pushes 14 days now and a cron `0 6 * * 1` (new `[triggers]` in `wrangler.toml`) re-pushes; `gpush:` maps session id → Garmin workout id so rebuilt sessions replace, not duplicate; stale snapshots (>21 days) skipped and reported. Webhook: 200 fast, verify, fetch detail in `waitUntil`, store `ginbox:` (30-day TTL); `/garmin/inbox` + `/garmin/ack`. Add the Garmin section to D1. **Confirm on approval:** OAuth version/scopes, workout JSON schema and real caps, schedule/delete endpoints, push vs ping and its auth, sample formats, rate limits, production review, key lifetime.
**C2 · Phone** — replace the "Planned" row (`:20007`) with a Garmin row (`stravaDevMode()` gate pattern), `garminSheetHtml()` copied from `stravaSheetHtml`, key `interun_garmin_v1` in `BACKUP_NEVER`, `garminResume()` beside `stravaResume()` (`:36987`); snapshot upload from inside `syncWatch()` (`:9431`, the existing "plan changed, tell the device" point); inbox ingest calls **`ingestWatchRun(run, "garmin")`** (add a source parameter — one commit point); dedupe by `garmin:<id>` and a cross-source match (same day, start within 10 min or duration+distance within 5%) attaching the id to an existing run; pushed workout id → session title ticks the plan; Strava auto-send off for Garmin-sourced runs. Copy: "Garmin cannot play your coach's voice; strength stays in the app."
**C3 · Hardware test** — you connect your Garmin; 14 days appear with readable names; run one interval session; sync; the run appears in Inte-Run **once** (also once with the Apple Watch recording too); splits, HR, plan tick correct; Strava shows one activity.

### Track R — plan setup, Manage plan and Profile to the Runna standard (approved 2026-12-03)

**Progress:** R0 ✅ done 2026-12-03 (this track written into `PLAN.md`, the plan page and the Road Map) · **R1 ✅ done 2026-12-03** (reproduced first: a pause moved the plan's date off the race's own day, and the next save of any Profile section dropped the race under "Saving is safe". Now a save changes the race only when the runner changes the goal, the preview names any change of race, and an abandoned "Change race" is forgotten with its sheet. **His ruling, not the recommendation:** race day never moves while a named race is chosen — Pause and "pick up where you left off" show the date-moving choices as not offered, with the reason and "Change my race"; "Keep my target date" is the recommended pause; back early never passes race day; a saved plan keeps its race only on the race's own day. **Found under it and fixed:** Profile › Goal hid a chosen race (it showed a target time only); the Profile page said "Half marathon plan" whatever the race; a saved plan with no race started under the replaced plan's race name. **Built on his standing rules, his to overrule:** a plan that had already moved off race day says so on the Plan card and in the goal, with "Move my plan to race day" / "Change race", and changes nothing by itself. 38 of 38 re-breaks caught. **Confirmed by him on his phone the same day, after the push: "My race stayed."** Detail: the last chapter of `notes/manage-plan.md`) · **R2 ✅ done 2026-12-03** (plan setup's goal page became three: **"What is this plan for?"** — a race, or getting fitter with no race, as two cards, asked of adults only as before — then **"Find your race"** on its own page, then the target. The race page opens on the **popular races** — a hand-picked `"popular": true` flag on 58 races in `tools/race-directory.json`, the UK's biggest and the North East's main ones, his to edit; a flag only, no figure anywhere — with the search and the distance chips above them; a tapped race opens a **confirm sheet** (date, place, distance, time to go, "Your plan will be called … Plan") and only **Train for this race** takes it; **"Don't see your race? Add it yourself"** asks for the distance and date on the next page. The goal page then carries the chosen race and the target, and never a second search. The goal editor (Profile › Goal) opens its search on three popular races, with the distance and date still below. `tools/screen-shots.mjs` now takes any screen at 375×812 in light and dark. **Found under it and fixed:** the goal page offered "Use ‹another date›" beneath a chosen race, which moved the plan off race day and dropped the race's name in one tap (against his R1 ruling) — a list race's date help now only says what the engine's road makes of race day; the "how realistic" line ignored the target already on the wheel until it was moved; a race being run today was offered; the search hint was cut off mid-word and the distance chips wrapped in the goal card. **Found, NOT fixed (Road Map):** for a race under about four weeks away the "runs a week" cards say "4 weeks" (the block's length, not the weeks left). **Confirmed by him on his phone the same day, after the push: "It looks good".** Detail: the last chapter of `notes/plan-setup-wizard.md`) · **R3 ✅ done 2026-12-03** (Manage plan › Add a race opens on the same race list as plan setup, limited to the races that fit your plan — shorter than your main race, before its taper — with the popular ones first; a search shows the races that do not fit greyed, each with its reason in plain words; a tapped race lands in the sheet with "What this does to your plan" under it; "Add it yourself" is the old distance and date. A race from the list keeps its name (`profile.bRace.event`), shown in Planned breaks, the plan week, the calendar, the session and Today — on screen only: the engine and the stored session titles never see it. `searchRaces` gained a `toIso` option. Detail: the last chapter of `notes/manage-plan.md`) · **R4 ✅ done 2026-12-03** ("A parkrun" heads the one race finder — plan setup's race page, Profile › Goal and Manage plan › Add a race: which parkrun, typed ("hartlepool" → "Hartlepool parkrun", lower case always, `RC.parkrunName`), then which Saturday (the next eight as chips, a date box that takes only Saturdays, a Sunday refused with the reason), a read-back, and **Train for this parkrun** / **Use this parkrun**; typing "hartlepool parkrun" in the race search offers it too. Saved as `{ kind: "parkrun", name, dist: "5k", date }`: **as the main race** through `racePick` — a 5K at any age from 12, race day held as any named race's (`raceDayFixed`), the plan "Hartlepool parkrun Plan"; **inside a longer plan** as R3's extra race with its name, display only. **A 5K plan has no room for a second 5K**: Add a race says so and points to the next checkpoint a parkrun can be the test run of (only where this runner's checkpoints take one). **The built-in UK list is built but EMPTY** (`tools/parkrun-directory.json` → `tools/build-parkrun-directory.mjs` → `src/plan/parkrun-directory.ts`, searched like the races): the builder refuses rows without the date taken and parkrun's permission, and the search switches itself on the day it has rows. One line beside the choice: "Inte-Run is not affiliated with parkrun"; no logo. **Your part: send the message in `PARKRUN-REQUEST.md`** (Road Map `pc-parkrun-permission`); nothing waits on the answer. Detail: the last chapter of `notes/plan-setup-wizard.md`) · **R5 ✅ done 2026-12-04** (built by Opus 5.5, not the Sonnet 5.5 the table names. Profile › **parkrun barcode**: type the ID once (A and digits; "a 123 4567" and the digits alone are taken) and it is drawn as a **Code 128** barcode, black on a white card in both themes, the ID in large text under it, with Change my ID and Remove (Undo). `src/barcode/code128.ts` (pure, exported through `web/entry.ts`), its own store `interun_parkrun_v1` (never a profile field). On a Saturday with a parkrun in the plan — the main race on its day, or the extra race placed by the engine, raced or easy — Today shows "Show my barcode", which opens the card in a sheet. **The barcode type was not confirmed against his printed barcode** (no picture of it here); it was confirmed instead by Apple's Vision reader decoding the app's own screenshots as Code 128 with the right ID (`tools/scan-barcode.swift`). Privacy: DPIA §2.1, the privacy policy and the simple version name the ID; `PRIVACY_FLOWS` unchanged; "Your barcode stays on this phone" registered in `CLAIMS`. The legal pages' shared "Updated" date moved to 4 December 2026. **His part:** scan the screen with the parkrun Virtual Volunteer app on a second phone (Road Map `pc-parkrun-barcode-scan`). Detail: the last chapter of `notes/plan-setup-wizard.md`) · **R6 ✅ done 2026-12-11** (Manage plan is a full page, `state.screen = "manage"`, from the Plan's tile and from the Profile, back to the Plan. Four groups — **Your goal** (race, date and target; Add a race) · **Your training** (Level and fitness; Days and long-run day; How it builds; Strength; Coming back) · **Life happens** (Pause, Going away, Not feeling 100%, Make a week easier) · **Plans** — every row showing what is set now. A training row opens ONE question in the scoped editor over the page and a save comes back to the page: the same `doSaveProfile` → preview → `adoptPlan`. `SETUP_TOPICS` lost `rhythm` and `context` and gained `days`, `builds`, `strength`, `back`; weekly distance joined `fitness`; age and sex joined `you`, which stays on the Profile as **About you** beside Motivation and a **Manage plan** row. **Found by the new sweep and fixed:** Profile › Voice coaching hid its on/off switch, volume and how-much-talking; the equipment list and the "nothing to choose" lines showed under questions they did not belong to. **Not done here, R7's:** the Profile's other groups are as they were. Detail: the last chapter of `notes/manage-plan.md`) · **R7 ✅ done 2026-12-11** (the Profile is an account page: photo, name and **Edit profile** (the "you" topic — About you is no longer a row); a strip of the runner's own figures — runs · km · time · week streak from `logTotals()` and `logStreakWeeks()`, the strip hidden with no runs and a figure hidden rather than 0 (`profStatsHtml`); one line "Your plan and training settings are in Manage plan"; **My stuff** (Apps and devices, Shoes, parkrun barcode, Best times → Performance, Motivation) · **My preferences** (Voice coaching, Notifications, Appearance, Units, Heart-rate zones, Privacy and safety, Your data) · **Inte-Run** (Find a race, Pace calculator, Replay the tours, Help → Support, Privacy policy and terms) · Delete everything (one flow, `confirmDeleteEverything`, shared with Your data). **Find a race** is a page (`state.screen = "races"`): the race finder in a browse shape (no parkrun panel, no "add it yourself"), a tapped race confirmed on its sheet, and "Train for this race" starts plan setup with the race in its draft (`raceTrainFor`); the current plan changes only when setup is finished. `test/profile-page.test.ts` (real browser): every row does something, the strip never reads 0, Find a race → plan setup with the race chosen; 6 of 6 re-breaks caught. Detail: the last chapter of `notes/manage-plan.md`) · **R8a ✅ done 2026-12-13** (plan setup is one tap per page: **Back** is a chevron at the top-left beside the progress bar and a **close** at the top-right — past the first page it asks "Leave plan setup?" before the answers are lost, and the plan running carries on; the foot holds ONE full-width **Continue** ("Start my plan" on the summary) under a reassurance line (`wizReassure`: "You can change this later in Manage plan.", true for every training answer since R6). "Why we ask" is one sentence — `wzWhy` splits at the first full stop and puts the rest behind a "?" (a details/summary), and `wzSub` and the safety line go through it, so every reason is one sentence by construction. A new page **"When do you want to start?"** (`start`, between the week and the summary; the start field left `schedule`): Today / Tomorrow / Next Monday (stands down on a Sunday, when it IS tomorrow) / Pick a date, each with the weeks to race day of the plan the engine builds from that start (`wizStartWeeks`: `wizPreviewPf` → `wizRoadFor` → `applyProfile`), and a mid-week start says week 1 is short (the engine's `applyPartialFirstWeek`). Still the one field `s_startdate`, so the save path is unchanged. `test/wizard-one-tap.test.ts` (real browser, every page derived from `wizStepIds`), 9 of 9 re-breaks caught. **Found, NOT fixed (Road Map `pc-wizard-summary-zero`):** a summary whose plan cannot be built shows 0 weeks and 0 km instead of saying so — unreachable through the pages in order. Detail: the last chapter of `notes/plan-setup-wizard.md`) · **R8b ✅ done 2026-12-13** (plan setup's **"Set for you"** page, between the start page and the summary: the three dials of How it builds — how your running grows, hard days, your longest run — as the app has set them, each with its reason in words and every figure the runner's or the engine's (`wizDials`); **Edit** opens the SAME controls Manage plan › How it builds opens (`buildsQsHtml`, one component drawn by both, so the wizard can now save a long-run limit). The summary is **"Your plan is nearly ready"**: the plan's name, race distance and day, weeks · km in total · biggest week, every answer read back as a sentence made from the profile the save stores (`wizReadBack`), the first week and the road. After **Start my plan**, the plan moment ends on **"Your plan is ready"** with the race-time estimate the stickers show (`planReadyHtml` → `stickerFacts`), and Go to Today; Today's pop-ups wait for it. **Fixed on the way:** `pc-wizard-summary-zero` (an unbuilt plan says "We can't build this plan yet" with the reason, no figures); reminders the schedule page showed On were saved off unless tapped (`wizRemindOn`). `test/wizard-ready.test.ts` (real browser), 10 of 10 re-breaks caught. **Confirmed by him on his phone on 2026-12-14: "It looks right".** Detail: the last chapter of `notes/plan-setup-wizard.md`) · **R9a ✅ done 2026-12-14** (the engine and its plumbing, no screen: `Athlete.availableDays` (Monday = 0), a new pure module `src/domain/available-days.ts` — `availableDaysOf` (null = any day: absent, empty or all seven), `dayLayoutFor` (the long run on its day or the nearest ticked one, the hard days as far apart as the ticks allow, chosen once so a week with one hard session uses the same day as every other), `availableDaysVerdict` (too few · long-run day not ticked · hard days back to back · no rest between) — and the old fixed steps (`QUALITY_REL`, `EASY_REL`, `BEG_EASY_REL`…) MOVED into it; `buildWeek`, `buildBeginnerWeek` and the strength placement ask the one layout. **No run but a race on an unticked weekday:** the race-eve shakeout, a B-race's eve shakeout and its jog two days after now stand down on an unticked day. A week runs on at most the ticked days (built as ticked, never a session dropped silently). `profile.availDays` reaches the engine through `applyProfile` (only when ticked), `draftFromForm` keeps it, `PLAN_PROF_FIELDS` carries it, `adoptProf` sets or clears it. **The one-off comparison:** 0 of 14,140 plans differ from the commit before (audit matrix × 7 long-run days × B-race × roads × youth × beginner), and 0 with all seven ticked; both engine audits print identical lines. `test/available-days.test.ts` (every one of the 126 tick sets, in calendar dates) and `test/available-days-app.test.ts`, 18 of 18 re-breaks caught. Detail: the last chapter of `notes/plan-engine-models.md`) · **R9b ✅ done 2026-12-14** (plan setup's page **"Which days can you run?"** (`days`, after `plan`): seven tick rows, "Pick at least N" — N the engine's reading of the runs a week (`dayAnswerOf`), never above a 12–17 runner's limit (3 at 14) — then the long-run day as chips of the ticked days only, moved out of `schedule` (still the one field `s_longday`; the chip writes the capture too). It cannot be left with too few days or an unticked long-run day; its error sits under the count, where the ticks are. "What this means" is `RC.availableDaysVerdict` in words (the days used, where the harder runs go, back-to-back harder days said plainly, built as ticked). The read-back names the days (`availDays`); `wizMemoKey` keys on them. A first plan starts with nothing ticked; a later one on the stored ticks. `test/wizard-days.test.ts` (real browser), 11 of 11 re-breaks caught; the walks in `race-page-browser`, `parkrun-browser` and `wizard-one-tap` restated. **Not built:** decision 9's one-tap suggestions (the note says what is awkward and builds as ticked). Detail: the last chapter of `notes/plan-setup-wizard.md`) · **R9c ✅ done 2026-12-14** (started on Opus 5.5, finished on Fable 5.2. **A change of days starts next Monday**: the engine lays each week on its own ticks (`Athlete.availableDaysBefore`, `athleteDaysAt`), the app stores what the ticks were before each change (`profile.availDaysWas`, written by `draftFromForm` → `availDaysChainAfter`), and a second change the same week or a change back leaves no trace. Manage plan › Days and long-run day has the tick list (no ticks = any day; some ticks must cover the runs a week and hold the long-run day, refused in words otherwise); the preview has a "Your running days" row and names the Monday; the weekly review's and the checkpoint's add-a-day offers and `applyAddDay` never pass the ticks; the move row marks unticked days for a run and still lets it move. **Measured:** with ticks covering the runs, 0 of 1,410 changes moved any week before the Monday; with FEWER ticks than runs an earlier week can move a few minutes, which is why the app never saves that. `test/available-days-change.test.ts`, `test/manage-days.test.ts` (real browser), 22 of 22 re-breaks caught. **Found, NOT fixed (Road Map):** a change of long-run day or runs a week still re-lays past weeks (`pc-days-relay-longday`); decision 9's one-tap suggestions are not built (`pc-days-suggestions`). Detail: `notes/manage-plan-page.md`) · **R10 ✅ done 2026-12-14** (built on Fable 5.2 in the session that built R9c, not the Sonnet 5.5 the table names — he asked for it there. **"Your race" on the Plan page** (`planRaceFacts`, `planRaceCardHtml`, `openPlanRaceSheet`): the race's name, its day, its place (a race from the list only — a typed race has none and none is drawn) and the days to go; the tap opens the race's sheet (R2's facts table plus the runner's target), Change opens the Manage plan page. No card with no race, on the example plan or after race day. **Close-out:** the Plan tour has a step for the card (seven is the cap, so Plan tools and Manage plan share one); the pace notice, the full form's heading and one open Road Map step no longer say "Profile" for a training answer; `notes/screen-tours.md` has the tours as they are now. **No new App Store scene:** the six pictures stay as they are (the Plan picture, `3-plan`, is the top of the Plan page; the card sits below it). `test/plan-race-card.test.ts` (real browser), 19 re-breaks. Detail: the last chapter of `notes/manage-plan-page.md`) · **TRACK R IS COMPLETE.** To start a stage: new session → pick the model in the table → "Do stage R‹n› from PLAN.md". One stage per session; every stage edits `web/app.ts`, so never two at once.

#### Context

On 3 Dec 2026 the owner recorded Runna's whole "create a new plan" journey (3 min 46 s, 22 screens, watched
frame by frame for this plan). He likes how easy it is and wants Inte-Run as good or better. He raised four
specific things, and answered three questions during planning:

1. **A bug.** With a race chosen, changing a training preference on the Profile drops the race and the plan's
   name falls back to "Half marathon plan". Training preferences should leave the Profile and live in Manage
   plan; the Profile should look like Runna's (an account page).
2. **Manage plan › Add a race** does not offer the race search.
3. **parkrun**: add a parkrun as a race, and keep a parkrun barcode on the Profile.
4. **The wizard's race question** should be its own page: popular races first, then a search bar.

His answers: a parkrun is **one Saturday he picks** · he wants **a built-in UK parkrun list** · **"which days
can you run" joins this plan** (a plan-engine change).

**What the bug really is (traced in the running app).** A Profile save on its own keeps the race. The race
lives in a hidden form field and is kept only while the plan's distance and date equal the race's
(`raceEventFor` and `goalCardWithFinder`, `web/app.ts` ~31952–31967). Four flows move the plan's race date
and leave the race's own date behind: "pick up where you left off" (`realignPickup` ~9071), a pause that
shifts or picks up (`pauseChanges` ~18857), coming back early (`resumeFromPause` ~19810) and starting a saved
plan whose race day has passed (`adoptProf` ~19439). The Plan header keeps showing the race name beside the
moved date, so nothing looks wrong — until the next save of anything, which silently clears the race.

#### The standard to beat — what the recording shows

| # | Runna screen | What makes it easy |
|---|---|---|
| 1 | **What is your goal?** — 13 big cards | One question, one tap, no typing. |
| 2 | **Find your race** — search, filter chips, "Popular races in United Kingdom", "Don't see your race? Add it manually" | Its own page. Useful before you type. A way out when the race is missing. |
| 3 | **Race page** — name, distance, date, place, **Continue** | You confirm what you picked before it is used. |
| 4 | **Running ability** — 4 cards with a plain test each, a "?" for more | Tests, not labels. Help one tap away. |
| 5 | **Current race time** — distance chips, time wheel, "I can currently run a 5k in 25:00" | The answer is read back in words. |
| 6 | **Days per week → which days (tick list) → long-run day (only ticked days)** | Each page depends on the last; an impossible week can't be made. |
| 7 | **When do you want to start?** — Today / Tomorrow / Monday, each with the plan length it gives | Start date and plan length are one choice, consequence shown. |
| 8 | **Set your training preferences** — two dials, already set, "Adjusted for your injury history and age", Edit | The app decides first; the runner changes it only if they want. "Revisit in Manage plan." |
| 9 | **Your plan is nearly ready** — every answer read back, **Generate my plan** → building → **Your plan is ready** → 3 short guide pages | A read-back, a moment of reward, then teaching in three taps. |
| 10 | **Plan tab** — plan card with the race on it; four shortcuts incl. **Manage plan** | Manage plan is one tap from the plan. |
| 11 | **Profile** (person icon, top-left) — photo, name, Edit profile; My stuff (Connected apps, **parkrun barcode**…); My preferences (Units, Heart-rate zones, Notifications, Theme, Privacy, Download your data); Find a race, Pace calculator; Delete account | An ACCOUNT page. No training preferences on it at all. |

**Five habits behind it — Inte-Run's rules for every screen in this track:**
1. One question per page, answered by tapping a card.
2. One primary button, pinned in the same place at the bottom.
3. The app proposes, the runner confirms (already the "Always with the runner" rule).
4. Every answer is read back in plain words; "you can change this later in Manage plan" is said where true.
5. Help is one tap away, never a wall of text.

**Where Inte-Run will be better, not just equal:** it keeps "What this means for your plan" (real engine
numbers after each answer) and the honest target-time verdict, shows no invented popularity figures, needs no
account, and never changes a plan without asking.

#### Where Inte-Run is today (read from the code)

| Area | Today | Gap |
|---|---|---|
| **Wizard** (`wizStepIds` ~32253, `wizBody` ~32649, `viewWizard` ~33204) | 12 steps, 6 chapters: safety · you · today · lately · level · fitness · dream · goal · plan · strength · schedule · summary. Back + Next side by side. | Race chosen INSIDE the goal step; start date and the dials folded into `schedule`; no read-back; no "ready" moment. |
| **Race search** (`src/plan/races.ts`, `tools/race-directory.json` → `src/plan/race-directory.ts`, `raceFinderHtml` / `raceResultsHtml` ~31840) | 261 races (180 UK). **Shows nothing until you type.** No "popular" flag. | No own page, no popular list, no confirm, no parkrun. |
| **Manage plan** (`managePlanHtml` ~18739, a bottom sheet) | Pause · Going away · Not feeling 100% · Easier week · Add a race · Training preferences · New plan · Your plans. | "Add a race" (`renderRaceSheet` ~19924) is distance chips + a date box: no search, no name. Main race, level and fitness can't be changed here. |
| **Profile** (`viewProfile` ~27086, opened from the top-left avatar — already where Runna puts it) | Training profile (Goal, Current fitness, Training rhythm, Current context, Motivation) · Connections · Preferences · Account. | A training form, not an account page. |
| **parkrun** | Only an end-of-block 5 km test (`src/plan/checkpoint.ts`). No barcode code anywhere. | Not a race you can pick. |
| **Plan page** (`planActionsHtml` ~18622) | Tiles: overview · move · apps · manage · stickers. | Already matches Runna's shortcuts. Polish only. |
| **Engine** | Takes HOW MANY days and the long-run day; places the rest itself. | "Which days" is new engine work (R9). |

#### The stages

Every stage follows `PLAN.md`'s shape (objective · in plain words · work · checks · risk), is **one fresh
session**, ends with `npm run verify` green, a note at the end of the matching `notes/` file, and a new dated
Road Map batch. All of it is web + engine, so it reaches the phone over the air — no Xcode build needed.

| Stage | What you get | Model | Size |
|---|---|---|---|
| **R0** Write this plan into the repo | Track R in `PLAN.md`, `docs/plan/`, the Road Map | Fable 5.2 (this session) | small |
| **R1** Stop the race being lost | Your race and plan name survive every edit | **Fable 5.2** | small–medium |
| **R2** Find your race — its own page | Popular races first, search, confirm, add your own | Opus 5.5 | medium |
| **R3** Add a race gets the search | Manage plan › Add a race searches the same list | Opus 5.5 | medium |
| **R4** parkrun as a race | Pick a parkrun and a Saturday; UK list when lawful | Opus 5.5 | medium |
| **R5** parkrun barcode | Your barcode on your Profile, ready to scan | Sonnet 5.5 | small–medium |
| **R6** Manage plan holds training preferences | Goal, level, days, dials — all in Manage plan | **Fable 5.2** | large |
| **R7** Profile becomes an account page | Runna-style Profile | Opus 5.5 | medium |
| **R8a** Wizard: one tap per page | Back at the top, one Continue button, start-date page | **Fable 5.2** | medium |
| **R8b** Wizard: set-for-you, read-back, ready | "Nearly ready" read-back and "plan is ready" moment | Opus 5.5 | medium |
| **R9a** Which days — the engine | Plans that can keep to the days you tick (no screen yet) | **Fable 5.2** | large |
| **R9b** Which days — setup | Tick your days when you build a plan | Opus 5.5 | medium |
| **R9c** Which days — mid-plan | Change your days in Manage plan, from next Monday | **Fable 5.2** | large |
| **R10** Plan page polish and close-out | Race card on the Plan page; tours, notes, screenshots | Sonnet 5.5 | small |

**Order:** R0 → R1 → R2 → R3 → R4 → R5 → R6 → R7 → R8a → R8b → R9a → R9b → R9c → R10. Every stage edits
`web/app.ts`, so they run one at a time, never side by side. Your four asks are done by the end of R7.

##### Which model, and why

| Model | Use it for | Why |
|---|---|---|
| **Fable 5.2** | R1, R6, R8a, R9a, R9c | Stages where a slip is SILENT (a lost race, a plan rebuilt wrongly, past weeks re-laid) or that set the look every later screen copies. It is the most capable, and uses your allowance roughly twice as fast as Opus. |
| **Opus 5.5** | R2, R3, R4, R7, R8b, R9b | Real builds from a pattern that is already settled, with some logic and tests to restate. |
| **Sonnet 5.5** | R5, R10 | Concrete, well-specified work: a barcode routine checked against known answers, rows from an existing pattern, docs. About half Opus's usage. |
| **Haiku 5.5** | Never as a stage's main model | Fine only for helpers that search the 41,000-line file and report back. |

This is the same rule `PLAN.md` already uses ("Opus where a mistake would be silent, Sonnet where the spec is
concrete"), moved up one tier now that Fable sits above Opus. It is a judgement, not a measurement. If a stage
on Opus or Sonnet stalls on the same failure twice, restart that stage on the next model up.
To start a stage: new session → pick the model → "Do stage R‹n› from PLAN.md".

---

##### R0 · Write this plan into the repo — Fable 5.2, this session, on approval
- **Work:** add Track R (the table above, each stage's work and checks, the model table) to `PLAN.md`; add it
  to `docs/plan/index.html`; in `docs/roadmap/index.html` add a NEW dated batch with plain-English steps for
  the two newly found problems (race lost after a date move; Add a race has no search) and update the
  "state of play" line. No app code.
- **Checks:** `node --test test/claude-md-size.test.ts test/release-gate-figures.test.ts`, then
  `npm run verify:quick`. Commit and push `main` over SSH (the standing Ship rule).
- Then stop: R1 is a fresh session.

##### R1 · Stop the race being lost — Fable 5.2
- **Objective:** a chosen race survives every edit that does not change the goal itself, and is never removed
  silently.
- **Work:**
  1. Reproduce first on a throwaway port and browser profile: pick a race, let a pause shift the date, save
     any Profile section, watch the race vanish.
  2. `raceEventFor` and `goalCardWithFinder` (`web/app.ts` ~31952–31967): keep the stored `profile.raceEvent`
     whenever the form's distance and date are unchanged from the STORED `profile.goalDist` /
     `profile.raceDate`; clear it only when the runner edits the distance or date themselves (the existing
     `test/race-finder-app.test.ts` rule stays).
  3. The four date-moving flows (`realignPickup`, `pauseChanges`, `resumeFromPause`, `adoptProf`) must never
     leave a named race on a date that is not its date. `adoptProf` must also clear `raceEvent` when the saved
     plan has none (today it inherits the current plan's race name).
  4. **Owner's decision — DECIDED 2026-12-03, asked with the pause sheet on screen, and NOT the recommendation.**
     He chose, in the words of the option he picked: *"Don't let the date move — While a named race is chosen,
     the app never offers to move race day. Pausing still works, but the plan has to fit the time left before
     23 May."* So a pause's "pick up where you left off" and "start again from week 1", and picking up after a
     lapse, are shown as **not offered** (said, not hidden: the reason, and "Change my race"); "Keep my target
     date" is the recommended pause. To move race day the runner changes or removes the race themselves.
     Typed by him into the build session later that day: *"A race day should never change."*
     **And only for a race from the list — settled by him the same day.** Asked whether a race date typed by
     hand should be held too (recommended: yes where the form says "Race date"), he answered: *"No, list races
     only."* `raceDayFixed()` stays as built; a typed date can still be moved by a pause or by picking up.
     (What was recommended and turned down: say "this moves your plan off Hartlepool Half Marathon on 23 May"
     in the preview and take the race's name off if chosen.)
     **Two cases he was not asked about, built on his standing rules and put to him in the hand-over:**
     a plan that had ALREADY moved off its race's day changes nothing by itself — the Plan card and the goal
     say so in dates, with "Move my plan to race day" and "Change race"; and a SAVED plan whose named race has
     passed starts without that race's name (item 3), which its start sheet says before the tap.
- **Checks (each watched failing first, by re-breaking):** a derived round trip — every `SETUP_TOPICS` topic
  saved with a race chosen keeps `raceEvent`, including with a drifted date; each date-moving flow ends in the
  state the decision says; `adoptProf` from a saved plan without a race ends with none. `npm run verify`.
- **Risk:** `draftFromForm` (~31161) is a commit point; a wrong carry-forward would keep a race after the
  runner changed distance. The existing unit test covers exactly that.
- **Your part:** after it lands, repeat the edit that lost your race. If it still happens, Support › Your data
  › Back up, and send the file — that would mean a second cause.

##### R2 · Find your race — its own page — Opus 5.5
- **Work:**
  1. First, a small tool every later stage uses: `tools/screen-shots.mjs` — any screen at 375×812 in light AND
     dark, built on `openBrowser()` (`test/share-export-harness.ts`) and the fixtures in
     `tools/store-shots.mjs`. Nothing does this today.
  2. Data: a hand-picked `popular: true` flag in `tools/race-directory.json` (the UK's biggest races plus the
     North East's main ones; a list the owner can edit) → `tools/build-race-directory.mjs` → `RaceEntry.popular`
     (`src/plan/races.ts`) → an empty search returns popular races first. A flag only — no invented numbers.
  3. Wizard steps (`wizStepIds`, `WIZ_STEP_CHAPTER`, `wizMeta`, `wizBody`, `wizStepError`): `dream` → **`aim`**
     ("What is this plan for?" — a race / getting fitter with no race; today's `goalkind`) → **`race`** (only
     for a race) → `goal` (target time; distance and date only when no race was picked) → `plan`.
  4. The `race` page: search field (`.sup-search`), distance chips (`.seg.rf-seg`), "Popular races" list from
     `raceRowInner` (a distance badge, not a photo — the app allows no outside images), "Don't see your race?
     Add it yourself". Tapping a race opens a bottom sheet: name, date, place, weeks from today, "Your plan will
     be called … Plan", **Train for this race**.
  5. The same empty-state change reaches the goal editor in `viewSetup` (`goalCardWithFinder` is shared).
- **Checks:** restate `test/plan-wizard-redesign.test.ts:64` (the step pairs), `test/youth-limits.test.ts:210`
  (age before level, dream, goal), `test/race-finder-app.test.ts` (the three `goalCardWithFinder` callers);
  new: popular list never empty for any allowed-distance set (12–14 year-olds see 5k only); a pick beats
  `wizApplyDreamSuggestion`'s distance; every step still built from `wzSec` and fits 375 wide. Screenshots,
  light and dark: popular list, typed "hart", no match, race sheet, a 13-year-old's list.

##### R3 · Add a race gets the search — Opus 5.5
- **Work:** `renderRaceSheet` (~19924) leads with the R2 finder, limited to what fits the plan
  (`bRaceWindow()` ~19870: shorter than the main race, inside the allowed dates — `searchRaces` gains a `toIso`
  option). Races that don't fit are shown greyed with the reason. "Add it yourself" keeps today's distance and
  date form. `profile.bRace` grows to `{ distance, dateIso, event? }` and the race's name shows in Planned
  breaks, the plan week and the calendar. The "What this does to your plan" panel (`profileImpact`) stays.
- **Checks:** extend `test/b-race-app.test.ts` (named race survives a profile edit; pickers equal the engine's
  window) and the `test/manage-plan.test.ts` dispatcher sweep. `npm run verify`, screenshots both themes.

##### R4 · parkrun as a race — Opus 5.5
- **Work:**
  1. The finder (wizard and Add a race) gains "A parkrun": which parkrun, then which Saturday (the next eight
     as chips, plus a date box limited to Saturdays). It saves `{ kind: "parkrun", name: "Hartlepool parkrun",
     dist: "5k", date }` and the plan is called "Hartlepool parkrun Plan" (`racePlanName`).
  2. As the main race it is a 5 km goal (allowed at every age from 12). Inside a longer plan it is an extra
     race (R3). Inside a 5 km plan the engine has no room for a second 5 km: say so plainly and point to the
     parkrun test the plan already offers at checkpoints.
  3. **The built-in UK list (the owner's choice) needs a lawful source.** parkrun's site blocks automated
     collection, and it now gives data access by application; planning could not confirm their terms. So:
     typing the parkrun's name works from day one, and the list (`tools/parkrun-directory.json` → a builder →
     `src/plan/parkrun-directory.ts`, searched like races, with an "as of" date) switches on when permission
     or an official feed is in hand.
  4. Wording: "parkrun" in lower case, no logo, and one line that Inte-Run is not affiliated with parkrun.
- **Checks:** engine tests for a 5k main race on a Saturday and a parkrun B-race in a half plan; the
  no-room message in a 5k plan; `npm run verify`.
- **Your part (5 minutes, message drafted for you in the stage):** ask parkrun for permission to list event
  names. Nothing else waits on the answer.

##### R5 · parkrun barcode — Sonnet 5.5
- **Work:** `src/barcode/code128.ts` (pure, no dependencies, unit-tested against published patterns, exported
  through `web/entry.ts`), drawn as inline SVG. A new store `interun_parkrun_v1` (`interun_` prefix, so backup,
  restore and Delete everything pick it up by themselves; deliberately NOT a profile field, because profile
  saves rebuild the profile). Profile row "parkrun barcode" → a page: type your ID (A + digits), see the
  barcode on a white card in both themes with the ID in large text. On a Saturday with a parkrun in the plan,
  Today offers "Show my barcode".
- **First step — confirm the barcode type** against the owner's printed barcode. It is believed to be
  Code 128, but planning could not confirm it.
- **Privacy (held to the code by tests):** add the athlete ID to `DPIA.md` §2.1 and the published "what's
  kept" wording; nothing leaves the phone, so `PRIVACY_FLOWS` is unchanged; any "stays on this phone" sentence
  goes in `CLAIMS` (`test/privacy-copy.test.ts`).
- **Your part:** scan the on-screen barcode with the free parkrun Virtual Volunteer app on another phone.

##### R6 · Manage plan holds training preferences — Fable 5.2
- **Work:**
  1. Manage plan becomes a full page (`state.screen = "manage"`, back to Plan), grouped:
     **Your goal** (the race card → change race, date or target; Add a race) · **Your training** (Level and
     fitness; Days and long-run day; How it builds — the three dials `volGrowth`, `hardDays`, `longMax`;
     Strength; Coming back) · **Life happens** (Pause, Going away, Not feeling 100%, Easier week) ·
     **Plans** (Start a new plan, Your plans). Each row shows its current value (the `profRow` pattern).
  2. Each row opens ONE question, using the scoped editor that already exists (`openProfileEdit(topic)` ~27066
     over `SETUP_TOPICS` ~30917), shows "What this does to your plan" (`openProfilePreview` ~7824) and returns
     to Manage plan. No new save path: still `doSaveProfile` → `adoptPlan`.
  3. The Profile's Training rows go. Age and sex stay with the Profile's "Edit profile" (they are personal),
     through the same save and preview.
- **Checks:** restate `test/manage-plan.test.ts` ("every control reaches something that exists"; the tile set),
  `test/silent-defects.test.ts:716/816/847/1003` (Profile sections), `test/support-tools.test.ts:28`, the
  Profile tour anchors in `tourDefs` (~48353) and `test/screen-tours.test.ts`. New: every training answer the
  old Profile could change is reachable from Manage plan (derived from `SETUP_TOPICS`, not hand-listed).
- **Risk — the highest in the track:** navigation state (`setupFocus`, `SHEET_CTX`, back targets) and the
  commit point. A full page sits under sheets (z-index 70), so a question never opens behind it.

##### R7 · Profile becomes an account page — Opus 5.5
- **Work:** rebuild `viewProfile`: photo, name, **Edit profile**; a strip of real figures (runs · km · time ·
  week streak from `logTotals()` ~21030 and `logStreakWeeks()` ~21077 — hidden when there are none, never 0);
  one line "Your plan and training settings are in Manage plan →"; **My stuff** (Apps and devices, Shoes,
  parkrun barcode, Best times, Motivation) · **My preferences** (Voice coaching, Notifications, Appearance,
  Units, Heart-rate zones, Privacy and safety, Your data) · **Inte-Run** (Find a race → "Train for this race"
  opens the wizard with it chosen; Pace calculator; Replay the tours; Help; Privacy policy and terms) ·
  Delete everything (the existing flow). Only rows for things that exist — no subscription, referral or merch.
- **Checks:** the same Profile tests as R6, restated for the new groups; every row wired; screenshots both
  themes with and without run history.

##### R8a · Wizard: one tap per page — Fable 5.2
- **Work:** in `viewWizard`: Back becomes a chevron at the top-left beside the progress bar, with a close;
  ONE full-width **Continue** pinned at the bottom with the reassurance line above it. "Why we ask" stays as
  one quiet line (B15, kept on purpose); anything longer goes behind a "?". A new **start page** — "When do
  you want to start?": Today / Tomorrow / Next Monday / Pick a date, each showing the weeks to race day from
  the real preview (`wizPreviewPf`) — moved out of `schedule`.
- **Checks:** `test/onboarding-wizard.test.ts` (every step fits 375 wide), `wizard-strength-and-rhythm`
  (one spacing rhythm), `wizard-safety` (safety still first). Screenshots of all steps, both themes — look at
  the gaps.

##### R8b · Wizard: set-for-you, read-back, ready — Opus 5.5
- **Work:** a **"Set for you"** page: the three dials as the app has chosen them, with the reason in words
  ("eased because you are coming back from injury"), and Edit opening the SAME controls Manage plan uses (one
  component, two doors). `summary` becomes **"Your plan is nearly ready"**: plan name, weeks · distance · race
  date, every answer read back as a sentence, first week, the road. After **Start my plan**: the existing plan
  moment, with the finish-time estimate the Plan page and stickers already show (`stickerFacts` ~18317), then
  Today. The existing screen tours do the teaching — no duplicate guide pages.
- **Checks:** every sentence in the read-back comes from a stored answer (no number the engine did not give);
  `test/plan-wizard-redesign.test.ts`; screenshots both themes.

##### R9 · Which days can you run — three sessions
**How the engine works today:** it never checks spacing. It places every run by fixed steps from the long-run
day (`QUALITY_REL = [2,4]`, `EASY_REL = [3,5,1,6]`, beginners `[2,4,6]` — `src/plan/generate-plan.ts` ~711;
`buildWeek` ~2426, `buildBeginnerWeek` ~3295). Two traps: the set of weekdays is not even stable today (a
4-day Sunday runner runs Sun/Tue/Wed/Fri most weeks but Sun/Tue/Wed/Thu at peak), and a session's id carries
its weekday (`sessionIdFor` ~3049), so any new layout renames sessions.

**The design:** an optional `availDays` on the profile (`Athlete.availableDays`, sorted 0–6; absent or all
seven = "any day", exactly today's behaviour). A new pure module `src/domain/available-days.ts`, modelled on
`running-days.ts`: `availableDaysOf`, `dayLayoutFor` (long run on the chosen ticked day; hard sessions on the
ticked days furthest from it and from each other, chosen once per plan so the key day never jumps; easy runs
on the rest), and `availableDaysVerdict` (too few · long-run day not ticked · hard days back to back · no rest
between). Race day and a B-race day always win. If the ticked days can't be spaced well, the plan is built as
ticked WITH a plain note and one-tap proposals — nothing dropped silently.

**R9a · the engine and its plumbing — Fable 5.2 (large)**
- Every `dayRel(longDay, …)` read asks one layout object; with no `availDays` the existing lines are MOVED,
  not rewritten. Thread the field through `applyProfile` (~7593), `draftFromForm` (~31279 — it replaces the
  profile whole, so it must carry the stored value when the control is off screen), `PLAN_PROF_FIELDS`
  (~7166) and `adoptProf` (~19442 — set or delete explicitly, as `noRace` does). No screen yet.
- **Checks:** a one-off comparison of full plan output, the commit before against this one, across the audit
  matrix × 7 long-run days × B-race × roads × youth × beginner — recorded as "0 of N differ" (the repo rejects
  re-blessable hashes, so this is a comparison, not a stored golden). Permanent guards: all-seven equals
  absent; **no run except the race ever lands on an unticked weekday**, checked in calendar dates across the
  matrix × every valid tick set; a verdict table; with exactly N ticks every full week uses the same weekdays;
  equal pass counts in all three timezones; both engine audits print identical lines.

**R9b · the setup screens — Opus 5.5 (medium)**
- A wizard step `days` after `plan`: "Which days can you run?" — a tick list, "Pick at least N", then the
  long-run day as chips of the ticked days only (moved out of `schedule`). The read-back names the days.
  `wizMemoKey` (~32328) gains the key so the preview never shows a stale week.
- **Checks:** the wizard tests restated; the step can't be left with too few days or an unticked long-run
  day; youth caps (3 runs a week to age 14) set N.

**R9c · changing your days mid-plan — Fable 5.2 (large)**
- Manage plan › Days and long-run day gains the tick list. A change takes effect **from next Monday** (the
  `daysAdded` precedent, `generate-plan.ts` ~1367–1440) so weeks already run are never re-laid — otherwise
  session ids change, run links stop resolving and a checkpoint could read the runner as having missed runs.
  The preview (`profileImpact` ~7729) gains a "Your running days" row with weekday names, the verdict, and how
  many of the runner's own moves fall away. The writers that add a day without the form (`applyAddDay` ~47920,
  the checkpoint offer ~11212) may never raise days above ticks. The move sheet labels unticked days; moving
  there is still allowed.
- **Checks:** no week before the Monday changes (re-broken); days never exceed ticks; `npm run verify`.

##### R10 · Plan page polish and close-out — Sonnet 5.5
- **Work:** a race card on the Plan page (name, date, place, days to go; tap for the race sheet; Change opens
  Manage plan). Add the new screens to `tools/store-shots.mjs` if the App Store pictures should show them.
  Sweep `notes/`, `PLAN.md`, the Road Map and the screen tours for anything still describing the old Profile.
- **Checks:** `npm run verify`; screenshots both themes.

#### Decisions made for you in this plan — say if any is wrong
1. **No race photos.** Distance badges instead: the app allows no outside images, and photos need licences.
2. **"Popular" is a hand-picked list**, with no popularity numbers shown.
3. **"Why we ask" stays visible** as one line (your B15 decision); only longer help moves behind a "?".
4. **Manage plan becomes a full page**, not a sheet — it will hold about a dozen rows.
5. **Age and sex stay on the Profile**; every other training answer moves to Manage plan.
6. **No made-up Profile rows** (subscription, referral, merch, language).
7. **Which days — a mid-plan change starts next Monday**, so weeks you have already run are never rearranged.
8. **Which days — the ticks are RUNNING days.** Strength and stretching may still sit on other days.
9. **Which days — awkward days are built as you ticked them, with a plain note** and one-tap suggestions; the
   app never quietly removes a hard session.

#### For another day — ignore for now
- parkrun as a regular Saturday fixture (an engine change; its own planning round).
- Race descriptions, course profiles and website links (261 outside links would each need a privacy entry).
- Turning screen brightness up automatically on the barcode page (needs a native change).

#### Checks for the whole track
- **Every stage:** `npm run verify` and quote its one summary line; every new guard watched failing first
  (copy the file aside, never `git checkout`); `git status --short docs/voices/` clean after each build.
- **Every screen:** `tools/screen-shots.mjs` at 375×812, light and dark, and the gaps looked at before it is
  called done (one spacing rhythm; nothing touching the card above).
- **In a browser:** serve `docs/` on a free, proven port with a throwaway browser profile — never over a stored
  practice profile (a planning helper overwrote the `localhost:8777` one on 3 Dec; nothing real was lost).
- **End to end, after R8b:** a new runner goes safety → Hartlepool Half Marathon from the popular list → target
  → days → start → set-for-you → read-back → Start; the plan is named "Hartlepool Half Marathon Plan"; change
  days in Manage plan, pause and resume — the race is still there; add a parkrun inside the plan by search;
  the Profile shows the barcode and no training rows.
- **Your part, on the phone:** each stage arrives over the air; open it, try the one thing the stage changed,
  reply "good" or say what is off.

### Separate planning rounds (COMPLEX by your rules — not costed here)
1. ✅ **Goals without a race — built 2026-11-19 as STAGES.md §10 piece 4** (rolling blocks on the road, not a separate
   maintenance generator: `generateNoRaceRoadPlan`, `profile.noRace`; every reader of the race copes with none — the
   inventory and the build are in `notes/plan-profile.md`). The recovery block and the other Runna modes below are not.
   **Non-race modes + recovery block** (as first sketched) — `generateMaintenancePlan(athlete, {weeks, targetKm, mode})` reusing `buildWeek` with an all-base schedule, no taper, no `applyRaceDay`, synthetic 10K for pace derivation; recovery mode 1–2 weeks at ~50% peak. The complexity is the **app**: every reader of `PLAN.goal.race`, `profile.raceDate`, feasibility, `alfieRaceFacts`, chart race flag, `.ics`, journal `goal`, wizard goal step must tolerate no race. Inventory first. Start after B7–B9.
2. **Accounts, sign-in (Sign in with Apple), cloud sync, real Inte-Club network, moderation, Android, payments.**

---

## Tweak-round rules during implementation
- **Quick tweak** (small, low risk, no architecture/dependency change) → do it inside the current stage.
- **Large tweak** (real work, behaviour understood, architecture unchanged) → its own tweak round, no new planning.
- **Complex tweak** (architecture, data model, permissions, watch/server relationships, major dependency, several approaches, regression risk) → a planning round, then an implementation round.

## Opus per-stage prompt (use verbatim, fill the <…>)
```
You are implementing ONE stage of the Inte-Run plan: <STAGE ID + TITLE>.
Repo: /Users/adampalmer/Developer/InteRun. Read CLAUDE.md sections 1–4 and DESIGN.md first; git pull.
Objective: <A>. In one sentence for a non-programmer: <B>.
Do exactly: <C bullets>. Do not do anything from other stages; do not restate the plan.
Non-negotiables:
- No backticks anywhere in runtime JS, including comments. Escape regex backslashes as \\d.
- After every build read the exit code; then `git status --short docs/voices/` must be clean.
- Never `git checkout` to undo a re-break; copy the file aside and copy it back.
- Slice functions by brace-matching (fnOf), never by character windows.
- Guards are derived from the source and driven by re-breaking; watch each new test fail first.
- Run `npm run verify` (or the documented recipe if T1 is not in yet) and quote its summary line.
- Update CLAUDE.md ("Write down …" entry) and docs/roadmap/index.html (new dated BATCHES key,
  never edit an old one) in the owner's plain English, only if this stage ticks a step.
- Ask before anything irreversible: deploys, secrets, hooks, deletions, pushes, App Store actions.
Style: concise, plain English, ELI5 where a term is unavoidable, no essays, no unexplained jargon.
Verification to perform: <D bullets>.
Finish with exactly three short sections: (1) What changed — files and behaviour;
(2) What was tested — commands, counts from the run, re-breaks caught/escaped;
(3) What remains unresolved — including anything you assumed and could not confirm.
```

## Verification (end-to-end, for the whole programme)
- Every stage: `npm run verify` green (build 0, voices clean, 3 blocks `node --check`, tsc = 1 pinned error, tests 0 fail × 3 timezones, audits unchanged or better), re-breaks all caught, and the served page driven in a real browser for UI stages.
- Strength track acceptance: log sets → rebuild the plan with a different long-run day → history intact; a 4-session/60-min/Advanced/barbell profile builds sessions using only owned equipment, never on the eve of the long run; player rest timer correct after 20 s backgrounded; e1RM and suggestion match hand arithmetic; a programme's sessions appear on Today and never on race eve; a finished session shows under Activities → Strength and on Strava as Weight Training.
- Parity acceptance: manual run excluded from PRs; skip/time/±1-week each verified through the `.ics`, the reminder schedule and PLAN/RAW agreement; B-race week before eased, A-race untouched, audit clean; dials change the plan where offered and are hidden where they can't; briefing text contains no number absent from its fact pack.
- Launch acceptance: policy hosts == page hosts (both directions); the three false sentences gone; safety step blocks an emergency answer; under-18 sees the notice; testers see the build.
- Hardware (your part): locked-phone run, watch-start run, Garmin interval run — each read back from Support › Your data.

## Sources
- https://www.runna.com/ · https://www.runna.com/press/runna-announces-new-updates
- https://support.runna.com/en/collections/3431949-app-features-subscriptions-faqs · /3518513-strength-mobility · /3431932-training-hub · /3431943-injury-management · /3431925-nutrition · /3954841-triathlon-training · /11011949-races-events · /16740555-app-features
- https://support.runna.com/en/articles/15624879-adding-strength-training-to-your-runna-plan · /15623522-adding-yoga-pilates-and-stretch-stability-to-your-runna-plan · /16595772-in-app-community · /7895279-what-is-my-runna-score · /12730010-everything-you-need-to-know-about-runna-levels · /14656203-what-are-pace-insights-and-how-do-they-work · /10494265-what-are-workout-insights · /13169751-what-are-workout-briefings · /11794078-what-are-mileage-insights · /10026375-how-to-use-the-plan-realignment-feature · /10393191-how-to-use-training-preferences · /10116460-how-to-use-instant-workouts · /13531498-how-to-use-not-feeling-100 · /15012850-how-and-when-to-skip-a-run-managing-missed-sessions-in-your-training-plan · /11027305-how-to-follow-a-route-on-runna-apple-watch · /6306200-using-your-apple-watch-with-runna-and-getting-the-most-out-of-it · /14302433-using-your-smart-watch-with-runna · /6169639-using-your-garmin-watch-with-runna · /15231838-how-does-runna-build-your-training-plan-around-your-current-fitness · /15443877-how-to-create-a-training-plan-in-runna · /15586762-managing-your-current-upcoming-and-draft-plans · /10137793-how-to-use-your-training-calendar · /7895208-how-do-personal-records-work-in-the-runna-app · /14666681-how-to-log-link-or-manually-add-an-activity · /15899152-how-can-i-incorporate-cross-training-in-runna · /8159780-setting-up-and-managing-your-audio-cues · /10856802-how-to-add-and-manage-your-b-race · /15690947-understand-your-runna-workouts · /15647483-how-does-runna-adapt-my-workouts-for-heat-and-humidity · /6206280-how-can-i-adjust-my-plan-to-add-extra-runs-parkrun-and-club-runs · /11626438-strava-runna-subscription-guide · /11093973-strava-runna-acquisition-faqs
- https://press.strava.com/articles/strava-to-acquire-runna-a-leading-running-training-app · https://therunninggenie.com/blog/is-runna-still-worth-it-after-strava-acquisition · https://www.runningwestwardho.co.uk/post/runna-app-updates-2026-smarter-training-plans-adaptive-coaching-new-features-explained · https://www.wareable.com/running/runna-adapt-for-heat-post-race-recovery-update · https://9to5mac.com/2026/07/29/runna-now-automatically-adapts-training-paces-based-on-heat-and-humidity/ · https://runwithrachel.co.uk/runna-app-review/ · https://therunnerbeans.com/runna-coaching-app-review/
