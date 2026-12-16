// Browser bundle entry point. esbuild bundles this (and everything it imports from the pure-TS
// engine) into a single IIFE exposed as `window.RC`, so the interactive pages can run the real
// engine client-side. Keep this surface minimal — just what the pages call.

export { buildPlanSummary, weekView } from "../src/view/plan-summary.ts";
// countTrailingMisses: B6's "you have missed your last N runs" asks the engine's own count — one definition,
// the same function the weekly review's ease offer and applyMissedSessionAdjustment read.
export { easeWeek, countTrailingMisses } from "../src/adapt/missed-sessions.ts";
export type { PlanSummary } from "../src/view/plan-summary.ts";
export { parseDuration } from "../src/domain/units.ts";
// FIND YOUR RACE (2026-12-01): the race directory (every race with a date its organiser published) and its search.
export { searchRaces, raceFlag, raceCountryName, racePlanName, raceId, RACE_DIST_LABEL } from "../src/plan/races.ts";
export { RACE_DIRECTORY, RACE_DIRECTORY_AS_OF } from "../src/plan/race-directory.ts";
// R4 (PLAN.md Track R): a parkrun as a race — its name from what is typed, the Saturdays, and the built-in UK list
// (EMPTY until parkrun gives permission; the search switches itself on the day it has rows).
export { parkrunName, parkrunEvent, isParkrunEvent, isSaturday, saturdaysFrom, saturdayOnOrBefore, mentionsParkrun, parkrunPlaceTyped,
  searchParkruns } from "../src/plan/parkruns.ts";
export { PARKRUN_DIRECTORY, PARKRUN_DIRECTORY_AS_OF } from "../src/plan/parkrun-directory.ts";
// R5 (PLAN.md Track R): your parkrun barcode — Code 128, drawn by the page as inline SVG; the ID from what was typed.
export { code128Bars, code128Values, code128Decode, parkrunIdFrom } from "../src/barcode/code128.ts";
// ⚠️ HARD_BEFORE_RACE and sessionIdFor: the race-eve set and the one definition of a session's id, so the
// app refuses a week-move onto race eve with the engine's own list (stage B4) and can carry an id written
// in the old week-number form across to the calendar-week form without a second copy of the format.
export { generatePlan, HARD_BEFORE_RACE, sessionIdFor, secondaryRaceWindow, easyRaceDays, longRunRangeFor, STAGE_LABEL,
  ADDED_DAY_OPEN_MIN, ADDED_DAY_STEP_MIN } from "../src/plan/generate-plan.ts";
// B14 — the road to a race: where a runner starts and how the weeks are budgeted (STAGES.md). The app asks it when a
// plan is made and stores what the runner accepted; the engine builds exactly that road.
// §10 piece 3: raceBlockSplit — where the race block's checkpoints fall (every four weeks, never in the taper).
// §10 piece 4: a goal without a race — rolling blocks (roadNoRaceFor, and the block after a block).
// pc-beginner-5k-road: WALKRUN_5K_RACE_WEEKS — the race block a run-walk runner's road to a 5K lays (the checkpoint's words).
export { roadFor, roadStartFor, blockSplit, raceBlockSplit, BLOCK_WEEKS, BLOCK_MAX_WEEKS, WALKRUN_WEEKS, WALKRUN_KEY_MIN,
  roadNoRaceFor, noRaceNextKind, noRaceBlockWeeks, WALKRUN_5K_RACE_WEEKS } from "../src/plan/road.ts";
// B14 — the checkpoint's judgement (Ready / Nearly / Not yet), pure over the facts the app gathers.
// §10 (decision 5): the end-of-block test chosen by level — one definition the checkpoint and the app both read.
export { evaluateCheckpoint, REBUILD_KEY_RUN_MIN, EASY_RPE_MAX, blockTestsFor, maximalTestAllowed, PARKRUN_MIN_LONGEST_KM,
  LONGEST_RUN_WINDOW_DAYS } from "../src/plan/checkpoint.ts";
export { LiveSession } from "../src/live/session-runtime.ts";
export type { Telemetry, Cue, LiveSnapshot, StepView } from "../src/live/session-runtime.ts";
// Spoken-coaching catalogue + selection (drives the app's audio controller).
export {
  COACHES, COACH_IDS, DEFAULT_COACH, PROMPTS, ALL_PROMPTS,
  selectPrompt, newPromptHistory, markPlayed, shouldInterrupt, promptsFor, canPlay, promptTextFor,
  PERSONAL_PROMPT_TEMPLATES,
  personalPrompts,
  personalPackSlug,
} from "../src/live/coach-prompts.ts";
export type { CoachId, Coach, PromptTrigger, PromptDef, PromptHistory } from "../src/live/coach-prompts.ts";
// B13: the runner's own first name, said by the phone's own voice before a few lines.
export { NAME_TRIGGERS, spokenFirstName, nameBeforePrompt, onDeviceNameVoice } from "../src/live/coach-name.ts";
export { PROFESSIONAL_LABEL } from "../src/safety/common.ts";
export { screenRedFlags } from "../src/safety/escalation.ts";
export { screenRedS, estimateEnergyAvailability } from "../src/safety/red-s.ts";
export { assessFemaleHealth } from "../src/safety/female-health.ts";
export { buildFitnessProfile } from "../src/science/fitness-profile.ts";
// ⚠️ computeMas is NO LONGER EXPORTED to the page (2026-08-02). The engine still uses it internally
// for reconcileVo2 on plans built from the old 1 km trial, but nothing in the app may show a runner
// a "maximal aerobic speed": the 2 km specification is explicit that an effort over ten minutes is
// not one, and 2 km at 5:00/km is exactly ten minutes. Keeping the export alive is how the term
// finds its way back onto a screen.
export { riegelPredict, PACE_RATIOS, paceRatioMid, reconcileVo2,
  // ⚠️ THE ONE PLACE A BLANK GOAL BECOMES A NUMBER. Exported so `web/app.ts` calls the engine
  // rather than open-coding a Riegel projection — an uncorrected one sets every marathon-effort
  // pace band in the block, so the arithmetic belongs where it is typechecked and tested.
  deriveGoalTimeSeconds } from "../src/science/paces.ts";
export { rangeText } from "../src/science/estimate.ts";
export { assessReadiness } from "../src/readiness/readiness.ts";
export { assessLongRunSpike, returnToRunningPlan } from "../src/adapt/load-guardrails.ts";
export { assessTrainingFlags } from "../src/adapt/training-flags.ts";
// B1 — best times. ONE definition, read by the Inte-Club chips and the Performance card alike.
export { BEST_DISTANCES, runBests, newBest, bestEligible } from "../src/progress/records.ts";
export type { RunObservation, TrainingFlag, TrainingFlagsResult } from "../src/adapt/training-flags.ts";
export { assessConditions, heatPaceFactor, dewPointFrom } from "../src/environment/weather.ts";
export { adaptSessionForHeat } from "../src/adapt/heat.ts";
export { fuellingFor } from "../src/science/fuelling.ts";
export { listWorkouts, buildWorkout, programmeSession } from "../src/plan/session-templates.ts";
export { EXERCISES, EQUIPMENT, EQUIPMENT_LABEL, PATTERNS, PATTERN_LABEL, PATTERN_WHY,
  exerciseById, exerciseIds, alternativesFor, exercisesFor, canDo, swapCandidatesFor } from "../src/strength/library.ts";
export { STRENGTH_MINUTES, STRENGTH_LEVELS, STRENGTH_GOALS, REST_BY_INTENT,
  // ⚠️ The session player asks the ENGINE whether a prescription is a hold, rather than regexing the
  // engine's own rep wording in the app layer. Three wordings are live across two builder paths and a
  // second copy of that knowledge would go stale in silence — a plank would just start asking for
  // kilograms. See the function's own comment.
  holdSecondsFor } from "../src/strength/builder.ts";
export { strengthSessionsFor, STRENGTH_MAX_PER_WEEK } from "../src/domain/strength-days.ts";
// A6 — turning the set log into coaching: estimated 1RM, a suggested next load with a reason, and
// new-best detection. Pure over the log the app already holds; nothing new to store or migrate.
export { epley1RM, bestE1RMKg, suggestLoad, sumVolumeKg,
  LOAD_STEP_KG, LOAD_STEP_KG_BARBELL, LOAD_STEP_THRESHOLD_KG, RPE_HOLD_FLOOR } from "../src/strength/progression.ts";
export type { LoggedSet, LoadSuggestion } from "../src/strength/progression.ts";
export { detectStrengthRecords } from "../src/strength/records.ts";
export type { StrengthRecordHit, StrengthRecordKind } from "../src/strength/records.ts";
// A7 — standalone strength programmes: blocks that progress, a deload every fourth week, and an
// A/B(/C) rotation so two sessions in one week are not the same lifts.
export { buildProgrammeSession, programmeWeek, programmeWeeks, programmeWeekFor, programmeWeeksFor, isDeloadWeek,
  rotationIndex, rotationLabel, rotationSize,
  PROGRAMME_WEEKS_MIN, PROGRAMME_WEEKS_MAX, PROGRAMME_SESSIONS_MAX, DELOAD_EVERY } from "../src/strength/programme.ts";
export type { ProgrammeWeek, ProgrammeBlockName, ProgrammePrefs } from "../src/strength/programme.ts";
export type { WorkoutOption } from "../src/plan/session-templates.ts";
export type { FuellingPlan } from "../src/science/fuelling.ts";
export { classifyRunner, TOP_TIER_NOTE } from "../src/athlete/classification.ts";
export { assessMasters } from "../src/athlete/masters.ts";
// The plan-setup wizard's "where we suggest you start" (a suggestion only: the runner taps the level they want).
export { recommendLevel, suggestedRunDays, suggestNextGoal, RUNS_BANDS, YEARS_BANDS, DIST_ORDER } from "../src/athlete/level-recommendation.ts";
export type { LevelAnswers, LevelRecommendation, AmbitionKind } from "../src/athlete/level-recommendation.ts";
export { applicability } from "../src/athlete/evidence-tag.ts";

// The 2 km time trial — validation, confidence and the derived velocity. ⚠️ Exported so the page can
// grade a trial with the SAME rules the engine's tests cover; the page must never re-implement them.
export {
  TWO_KM_MODEL_VERSION, TWO_KM_RULES, TWO_KM_DISTANCE_M,
  validateTwoKmTest, splitDifferencePercent, velocityChangePercent,
  twoKmVelocityMps, twoKmPaceSecPerKm, paceFromVelocityFraction,
  isBeyondMaximalAerobic, projectableFrom2k,
} from "../src/science/two-km-trial.ts";
export type { TwoKmTimeTrial, TwoKmValidation, TwoKmConfidence, TwoKmTestEnvironment } from "../src/science/two-km-trial.ts";

// The weekly review. ⚠️ It returns observations and at most one SUGGESTION — it can change nothing.
export {
  buildWeeklyReview, retestDue, RETEST_DUE_DAYS,
  // Frequency — the one FITT axis the plan never progressed. It OFFERS a day; it never adds one.
  addDayOffer, ADD_DAY_MAX, ADD_DAY_COOLDOWN_DAYS, ADD_DAY_MIN_RUNWAY_WEEKS,
  ADD_DAY_MIN_WEEKS_ON_PLAN, ADD_DAY_MIN_COMPLETION,
  // pc-days-raceblock: the same offer at the checkpoint into a habit-builder's race block. It OFFERS; it never adds.
  raceBlockDayOffer,
  // Hudson ch7's on-demand easier week: it OFFERS one; it never eases a week on its own. Exported so a
  // guard reads the thresholds out of the engine rather than retyping them — a test carrying its own
  // copy of a constant measures the test's value, which this repo has watched escape a re-break twice.
  easeOffer, EASE_WEEKS_OF_EVIDENCE, EASE_COOLDOWN_DAYS, EASE_MIN_MISSES, EASE_MAX_COMPLETION,
} from "../src/adapt/weekly-review.ts";
export type { WeeklyReview, WeeklySuggestion, ReviewRun, AddDayInput } from "../src/adapt/weekly-review.ts";

// Warm-ups, generated from the session's first hard effort. ⚠️ Never claims to prevent injury —
// that is the specification's one grade-A rule and test/warmup.test.ts enforces it on every string.
export { buildWarmup, firstHardEffort, WARMUP_MOVEMENTS, WARMUP_MODEL_VERSION } from "../src/science/warmup.ts";
export type { Warmup, WarmupPhase, AbilityBand, FirstHardEffort } from "../src/science/warmup.ts";

// The optional post-run stretch session, offered on the debrief in place of the cool-down jog the
// low-intensity runs used to prescribe. ⚠️ Same rule as the warm-up copy: it may never claim to prevent
// injury or to make anyone faster, and test/stretches.test.ts enforces that on every string it exports.
export { STRETCHES, STRETCH_INTRO, stretchTotalSeconds, stretchHolds } from "../src/science/stretches.ts";
export type { Stretch } from "../src/science/stretches.ts";

// ⚠️ ONE DEFINITION OF A WEEK'S VOLUME, AND THE APP NEEDS IT NOW THAT IT CAN REMOVE SESSIONS. The
// holiday and "not feeling 100%" adjustments drop running sessions from a window, which changes the
// week's counted mileage — and re-deriving that in the app would be a SECOND definition of volume.
// `src/domain/steps.ts` records what that costs: when `trainingDistanceMeters` arrived, six call sites
// were updated and two were not, and an adjusted week came back measured on a different scale from
// every other week in the same plan (40.9 → 44.1 km while every session in it got shorter).
export { sessionVolumeMeters, weekVolumeMeters } from "../src/domain/steps.ts";

// ⚠️ ONE ANSWER TO "HOW MANY DAYS WILL THIS PLAN ACTUALLY USE", AND THE PICKER NEEDS IT. The form
// offered 3-7 to everybody while both beginner tracks cap at 4, so a runner who moved from 4 days to
// 6 was told "Nothing about your plan changes" — which was true, and read as a bug (owner,
// 2026-09-09). A sixth copy of the cap in the app layer is what this prevents; the reachable set is
// derived from the engine's own tables and driven through the real generator by
// test/running-days.test.ts.
export { runningDaysFor, runningDayChoices, clampDayAnswer, RUN_DAY_MIN, RACE_BLOCK_BEGINNER_MAX } from "../src/domain/running-days.ts";
// R9a: which weekdays the runner can run on, and where the week's runs go (test/available-days.test.ts).
export { availableDaysOf, availableDaysVerdict, dayLayoutFor } from "../src/domain/available-days.ts";

// ⚠️ THE 12-17 LIMITS, AND THE APP MUST NOT KEEP A SECOND COPY OF ANY OF THEM. These are UK
// Athletics' own competition rule (TR3 S4) plus the owner's frequency column, not preferences — the
// research, the sources and the table that was discarded as folklore are in YOUTH.md. The module owns
// the CEILING only; youthGoalsFrom takes the caller's own goal list and intersects, so adding a goal
// to the app needs no edit there and cannot slip past the ceiling either.
export { isYouthAge, youthLimitsFor, youthGoalsFrom, clampYouthDays, YOUTH_MIN_AGE, YOUTH_MAX_AGE,
  ageAnswer, stravaAllowedAt, stravaHeartRateAllowedAt, STRAVA_MIN_AGE, STRAVA_HEART_RATE_MIN_AGE,
  highPrivacyByDefault, ownConsentAllowedAt, OWN_CONSENT_MIN_AGE } from "../src/domain/youth.ts";
export type { YouthLimits } from "../src/domain/youth.ts";
