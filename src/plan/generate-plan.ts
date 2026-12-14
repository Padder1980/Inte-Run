// Top-level plan generator: goal + athlete → a periodized plan of weeks and sessions.
//
// It composes the science layer (paces, intensity model, taper) with periodization and the session
// library. Design rules encoded here, all traceable to the research brief:
//  - pyramidal by default (lots of easy, some threshold, little VO2); polarized optional
//  - one quality session/week in base and when returning from injury; two once building
//  - a long run every week, progressing in duration (durability), backing off on deload/taper
//  - hard days never back-to-back
//  - strength 2×/week through base/build, easing to 1× near the race (when enabled)
//  - the plan spans the whole runway: surplus time extends a progressive base (opening with a
//    pure-aerobic foundation block), while build/peak/taper stay concentrated near the race

import type {
  Athlete,
  Goal,
  IntensityModel,
  Phase,
  PlannedWeek,
  RaceDistanceKey,
  Session,
  SessionType,
  StageKind,
  TrainingPaces,
} from "../domain/types.ts";
import {
  TID_TARGETS,
  TID_TOLERANCE,
  chooseModel,
  computeDistribution,
  honoursModel,
} from "../science/intensity-distribution.ts";
import { computeMas, masVo2Range } from "../science/mas.ts";
import { deriveTrainingPaces, goalRaceForWeek, reconcileVo2, withHrZones } from "../science/paces.ts";
import { sessionVolumeMeters } from "../domain/steps.ts";
import { PARKRUN_MIN_LONGEST_KM } from "./checkpoint.ts";
import { RACE_DISTANCES_M } from "../domain/units.ts";
import { easeWeek } from "../adapt/missed-sessions.ts";
import { runningDaysFor, runningDayChoices } from "../domain/running-days.ts";
import { BEG_STRENGTH_REL, EASY_REL, MOB_PREF_REL, QUALITY_REL, athleteDaysAt, dayLayoutFor, dayRel, longRunDayOf, runDayAllowed } from "../domain/available-days.ts";
import { youthLimitsFor } from "../domain/youth.ts";
import { strengthSessionsFor } from "../domain/strength-days.ts";
import { taperFor } from "../science/taper.ts";
import { addDays, dayOfWeekMondayZero, daysBetween, isoToday, weeksBetween } from "./dates.ts";
import { RACE_BLOCK_WEEKS, type WeekPlan, phaseSchedule, structuredWeekCount } from "./periodization.ts";
import {
  contExplore,
  contPickups,
  contProgression,
  easyHillStrides,
  begFartlek,
  begHillReps,
  begIntervals,
  contHillSprints,
  easyRun,
  generalStrengthSession,
  longRun,
  mobilitySession,
  raceDay,
  raceSpecificSession,
  restDay,
  rwBuildup,
  rwExplore,
  rwLadder,
  rwLong,
  rwSteady,
  walkRunSession,
  shortenSession,
  type SessionContent,
  strengthSession,
  taperSession,
  moderateRun,
  easyProgression,
  recoveryRun,
  raceIsBig,
  thresholdIsBig,
  thresholdSession,
  vo2IsBig,
  vo2Session,
} from "./session-templates.ts";
import type { FormatCtx } from "./session-templates.ts";

/** Stage B7: a smaller race inside the plan, on the way to the goal race — a "B-race". */
export type SecondaryRace = { distance: RaceDistanceKey; dateIso: string };

export type GenerateOptions = {
  intensityModel?: IntensityModel;
  startDateIso?: string;
  /** A B-race (applySecondaryRace). Absent, or outside secondaryRaceWindow, the plan is exactly what it was. */
  secondaryRace?: SecondaryRace;
  /**
   * Stage B14: the runner's road to the race (STAGES.md) — foundation stages, then the race block. Absent, the plan
   * is exactly what it was. See `generateRoadPlan`.
   */
  road?: Road;
  /**
   * The day the runner's fitness (`athlete.recent`) was last measured — a retest, a race, a re-anchored pace. Race-pace
   * work builds from the pace that fitness predicts toward the goal, starting from THAT week (`goalRaceForWeek`), so a
   * fitness check part-way through a block restarts the build from where the runner now is. Absent, or before the
   * block began, the build starts at week one.
   */
  fitnessAsOfIso?: string;
};

/** Stage B14: one stage of a road, and how many calendar weeks it lasts. */
export type RoadStage = { kind: StageKind; weeks: number };
/**
 * Stage B14: a road — foundation stages ("rebuild", "base", in any order the runner's checkpoints made), then exactly
 * one "race" stage, the race block, last. `rampWeeks` is how many weeks the foundation's ramp was laid over when the
 * road was made (absent: the foundation as it stands). It is stored rather than re-derived so that a checkpoint
 * answer — a week more here, or easing back — can never re-pace the weeks already run (see `generateRoadPlan`).
 */
export type Road = {
  stages: RoadStage[];
  rampWeeks?: number;
  /**
   * §10 piece 3 — the race block's length when the road was made: the block a main-track foundation is aimed at (absent:
   * the book's length, RACE_BLOCK_WEEKS, as every beginner road). Stored, never re-derived, for the reason rampWeeks is:
   * a later answer that takes a week from the race block must not move the destination of weeks already run.
   */
  destWeeks?: number;
  /**
   * §10 piece 4 — A ROAD WITH NO RACE (owner, 2026-11-19: "yes, all your picks"): foundation stages only, laid FORWARD from
   * `fromIso` (the road's first Monday) rather than back from a race day — the runner's next blocks, extended a block at
   * a time by the app. `goal.raceDateIso` is then only the end of the weeks laid out; no race block is built or shown.
   * See `generateNoRaceRoadPlan`.
   */
  noRace?: boolean;
  /** §10 piece 4: a no-race road's first Monday (absent: the plan's own first week). */
  fromIso?: string;
  /**
   * pc-days-raceblock (owner, 2026-11-20) — RUNNING DAYS THE RUNNER ADDED IN THE RACE BLOCK, oldest first: from the Monday
   * `fromIso` they run `to` days a week where they ran `from` (always one more). The last `to` is the athlete's own answer.
   * Absent, the plan is exactly what it was. See `phaseInAddedDays`.
   */
  daysAdded?: DayAdded[];
};
/** pc-days-raceblock: one running day added, from a Monday — see `Road.daysAdded`. */
export type DayAdded = { fromIso: string; from: number; to: number };

const PEAK_LONG_MIN: Record<Goal["distance"], number> = {
  "1mile": 55,
  "5k": 70,
  "10k": 85,
  half: 110,
  marathon: 150,
};

/**
 * Absolute ceiling on a long run, whatever the runner's mileage. Time on feet is the injury
 * currency: a marathoner running 140 km/week still should not be doing four-hour long runs, and
 * the standard advice caps the marathon long run around three hours.
 */
const LONG_CEILING_MIN: Record<Goal["distance"], number> = {
  "1mile": 75,
  "5k": 90,
  "10k": 110,
  half: 145,
  marathon: 180,
};

/**
 * The absolute cap: no long run in any plan exceeds this, whatever drives it.
 *
 * ⚠️ THIS IS A SECOND, HIGHER CEILING AND THE TWO ARE NOT INTERCHANGEABLE. `LONG_CEILING_MIN` caps
 * long runs grown by the VOLUME model, and must stay where it is — a marathoner running 140 km/week
 * should not be doing four-hour long runs just because their mileage is high. This one caps long runs
 * driven by the DISTANCE floor, where the runner is slow rather than high-mileage, and the extra time
 * buys distance they genuinely need rather than volume they already have.
 *
 * Raising `LONG_CEILING_MIN` itself to 240 instead would be a serious bug: `peakLong` is
 * `PEAK_LONG_MIN x vScale`, so a 2:30 marathoner stating a big mileage would scale straight past
 * three hours into a **60 km** long run. The volume cap is what stops that, and it has to keep doing
 * so.
 *
 * The marathon is the only event that needs the headroom. Reaching 25 km — the figure the evidence
 * report ties to a faster marathon ("<25 km slower") — takes a 5:00 runner 3h36 and a 5:30 runner
 * 3h58, both past the three-hour cap, which is why those runners were topping out at 21.3 km and
 * 19.3 km. Owner's decision (2026-08-01), taking the research threshold over the time-on-feet
 * convention with the trade-off stated: a 5:30 marathoner now does a four-hour training run.
 */
const LONG_ABS_CEILING_MIN: Record<Goal["distance"], number> = {
  "1mile": 75,
  "5k": 90,
  "10k": 110,
  half: 145,
  marathon: 240,
};

/**
 * How far the peak long run should reach in DISTANCE, per event and ability.
 *
 * ⚠️ THE PLAN IS BUILT IN MINUTES, WHICH SILENTLY SHORT-CHANGES SLOWER RUNNERS. Everyone got the same
 * `PEAK_LONG_MIN`, so the same 110-minute half-marathon long run covered 22.4 km for a 1:25 runner and
 * **12.8 km for a 2:30 runner** — 61% of the race distance they were about to attempt, and below even
 * the evidence report's Beginner band. Minutes are the right currency for FATIGUE, which is why the
 * ceiling below stays in minutes; but the race is a distance, and durability for it is a distance too.
 *
 * Numbers are the lower edge of the "Event-specific long-run endpoint references" table in
 * `Evidence_Based_Running_Training_Prescription_Engine.html`, mapping InteRun's `recreational` to its
 * Intermediate row and `competitive` to Advanced (5 km 10/14, 10 km 12/16, half 16/20, marathon 24/28).
 *
 * ⚠️ THE HALF IS DELIBERATELY ABOVE ITS BAND FLOOR, at 21.5 km rather than 16. Its Intermediate band
 * is 16–24 km and the report's own evidence note for that row is "Moderate; >21 km associated with
 * faster performance" — Fokkema et al. 2020, n=997, where a longest run beyond 21 km predicted a
 * faster half. So exceeding the race distance is the supported target for a half specifically, and it
 * is what an experienced coach will tell you. It is NOT a universal rule: the same table tops the
 * marathon out at 28–35 km, well under 42.2 km, and puts a half BEGINNER at 12–18 km — under the race
 * distance on purpose. Beginners never reach this code anyway (`buildBeginnerWeek` ignores peakLong).
 *
 * `LONG_CEILING_MIN` still wins, and that is the safety valve: reaching 21.1 km takes a 2:30 runner
 * 182 minutes and a 2:45 runner 201, so they are capped rather than sent out for three hours before a
 * half marathon. They land as close as 145 minutes carries them, which is the honest answer.
 */
/**
 * The UPPER edge of the same endpoint table — no long run should exceed it.
 *
 * ⚠️ A minutes-based cap under-serves slow runners AND over-serves fast ones; `LONG_FLOOR_KM` fixes
 * the first half and this fixes the second. Measured: a 2:30 marathoner stating 120 km/week rode the
 * 180-minute volume cap all the way to a **44.4 km** long run — longer than the race itself, past the
 * Elite band's 40 km, and well past the report's ">35 km benefit uncertain in recreational cohort".
 * Three hours is a sane amount of time; at 4:00/km it is an insane distance.
 *
 * Upper edges, recreational → Intermediate and competitive → Advanced, as for the floor.
 */
const LONG_CAP_KM: Record<Goal["distance"], { recreational: number; competitive: number }> = {
  "1mile": { recreational: 12, competitive: 18 },   // not in the report; scaled from the 5 km row
  "5k": { recreational: 16, competitive: 22 },
  "10k": { recreational: 18, competitive: 26 },
  half: { recreational: 24, competitive: 30 },
  marathon: { recreational: 32, competitive: 35 },
};

/**
 * Where a BEGINNER's long run has to arrive, per event.
 *
 * ⚠️ THE BEGINNER TRACK USED TO IGNORE THE RACE ENTIRELY. `buildBeginnerWeek` was handed `longMin: 0`
 * and never read `goal.distance`, so its long run came from one hardcoded ramp — `lerp(22, 38, f) + 8`
 * — and topped out at **46 minutes for every goal there is**. Measured: a "building the habit" runner
 * on a 28-week HALF MARATHON plan progressed 2.9 km → **4.4 km** and was then sent to run 21.1 km, a
 * 5.0x jump against the report's 1.10 single-session guardrail; the long-run ladder was byte-identical
 * whether the goal was a 5 km or a marathon. A gentle plan is right for a beginner. A plan that never
 * arrives anywhere is not — it is the runner least able to judge the gap who is left to find it on
 * race day.
 *
 * Numbers are the lower edge of the report's **Beginner** row (5 km 6–10, 10 km 8–14, half 12–18,
 * marathon 16–25). Note the beginner half target is deliberately UNDER the race distance, where the
 * recreational one is over it: the report's own row says 12–18 km, and a first-timer's job is to
 * arrive able to finish, not to have rehearsed the whole thing.
 */
const BEGINNER_LONG_KM: Record<Goal["distance"], number> = {
  "1mile": 4,
  "5k": 6,
  "10k": 8,
  half: 12,
  marathon: 16,
};

/**
 * Time-on-feet ceiling for a beginner's long run — lower than the main track's, because the limit for
 * someone new is how long their legs tolerate being on the ground, not what their aerobic system can
 * take. A beginner aiming at a marathon reaches this rather than the 16 km, and that is the honest
 * answer: `assessFeasibility` is what should be arguing with that goal, not the long run.
 */
const BEGINNER_LONG_CEILING_MIN = 135;

const LONG_FLOOR_KM: Record<Goal["distance"], { recreational: number; competitive: number }> = {
  "1mile": { recreational: 8, competitive: 12 },   // not in the report; scaled from the 5 km row
  "5k": { recreational: 10, competitive: 14 },
  "10k": { recreational: 12, competitive: 16 },
  half: { recreational: 21.5, competitive: 22 },
  marathon: { recreational: 25, competitive: 28 },   // 25, not the band floor of 24: "<25 km slower"
};

/**
 * How far below its natural size a plan may be built. Reached only by someone stating a mileage far
 * under what their goal implies. Below it the per-session floors bind anyway — a 20-minute easy run
 * cannot shrink, and the long run does not shrink at all — so lowering this constant buys nothing
 * (measured at 0.45 / 0.35 / 0.25: identical anchoring, identical worst case).
 */
const MIN_VOLUME_SCALE = 0.45;
/**
 * How much of a 12-17 runner's whole-session ceiling a quality session's WORK may take up.
 * The rest is the warm-up, the recoveries and the cool-down. Tuned by measurement -- see
 * youthQualityWorkCapSec and the sweep in test/youth-plan-limits.test.ts.
 */
const YOUTH_QUALITY_WORK_FRACTION = 0.5;
/** Aim this far under a 12-17 runner's weekly ceiling, so the fixed point lands inside it. */
const YOUTH_CAP_AIM = 0.97;

/**
 * How many weeks of this plan fall under the intensity model's easy floor?
 *
 * ⚠️ The RACE week is exempt, and only the race week — it contains a maximal effort over the race
 * distance, so judging it against a training distribution judges the race as if it were a workout.
 * Same exemption, same reason, as the sweep in test/session-library.test.ts.
 *
 * ⚠️ This returns a COUNT, not a yes/no, because the question that matters is comparative. A handful
 * of configurations (measured: 28 of 1792 weeks, worst 54.5% easy, a 3-day 5 km block for a slow
 * runner) sit under the floor with NO stated volume at all — so an absolute test would condemn the
 * scaled plan for a fault it inherited, and hand the runner back an unscaled plan that breaches just
 * as often. Compare like with like: down-scaling has to be no worse than the plan they would
 * otherwise have received.
 */
function intensityProfile(
  weeks: PlannedWeek[],
  model: IntensityModel,
): { breaches: number; minEasy: number } {
  let breaches = 0;
  let minEasy = 1;
  for (const w of weeks) {
    if (w.sessions.some((s) => s.type === "race")) continue;
    const d = computeDistribution(w.sessions);
    if (d.totalSeconds === 0) continue;
    if (d.easy < minEasy) minEasy = d.easy;
    if (!honoursModel(d, model)) breaches++;
  }
  return { breaches, minEasy };
}

/**
 * The easy fraction no week of a down-scaled plan may fall below.
 *
 * Normally the intensity model's own floor. But a handful of configurations already sit under it
 * before any scaling (measured: 28 of 1792 weeks, worst 54.5% easy — a 3-day 5 km block for a slow
 * runner, where one library-length quality session is simply a large share of a small week). Holding
 * a scaled plan to a standard its own unscaled version fails would condemn it for an inherited
 * fault and hand the runner back a plan that breaches just as often, with their mileage discarded.
 * So the bar is "no deeper than it already was", and in every healthy plan that IS the model floor.
 *
 * ⚠️ It is a FLOOR, not a comparison of minima. Requiring `cand.minEasy >= base.minEasy` sounds
 * equivalent and is not: every down-scale nudges some comfortable week down a little, so a plan
 * going from 80% to 75% easy — both far above the floor — would be rejected. Measured, that turned
 * the fix off for most runners (week-one anchoring fell from 90% back to 78%, and the headline
 * 25 km/week runner was handed the unchanged 35.5 km week again).
 */
function easyFloorFor(model: IntensityModel, base: { minEasy: number }): number {
  return Math.min(TID_TARGETS[model].easy - TID_TOLERANCE, base.minEasy) - 0.005;
}

/**
 * Accept a down-scaled plan only if it is worse than the unscaled one in NEITHER way: no extra weeks
 * under the model's floor, and no week deeper than the unscaled plan's own worst. Either test alone
 * has a measured hole — the count alone lets a shallow breach be swapped for a deep one (54.5% easy
 * became 47.1%), and the depth alone lets the number of breaching weeks drift up (28 became 33).
 */
function noWorse(
  cand: { breaches: number; minEasy: number },
  base: { breaches: number; minEasy: number },
  floor: number,
): boolean {
  return cand.breaches <= base.breaches && cand.minEasy >= floor;
}

/**
 * How much to scale the plan's volume for the runner actually in front of it.
 *
 * ⚠️ Until 2026-08-01 there was NO volume model. Session lengths came from the tables above, keyed
 * on race distance alone, so a 40 km/week runner and a 140 km/week runner training for the same
 * marathon got byte-identical plans — measured: stated volumes of 50, 90 and 140 produced exactly
 * the same peak, mean and long run. `Athlete.weeklyVolumeKmCurrent` existed but was read nowhere.
 * An elite coach's verdict on the result was "total mileage for a competitive runner looks a
 * little on the low side", and he was right for anyone above the reference.
 *
 * A block should build ABOVE where the runner is now, not merely reproduce it, but not by much —
 * PROGRESSION is the ceiling on adaptation. 25% over a block is already brisk beside the usual
 * "add 10% a week, then back off" guidance.
 *
 * Returns 1 (no change at all) when the runner has not told us their mileage, which keeps every
 * existing plan and every existing test exactly as it was.
 */
// A block should build ABOVE where the runner is now, but not by much — progression is the ceiling on
// adaptation, and 25% across a whole block is already brisk beside the usual "add 10% a week, then
// back off" guidance.
const PEAK_VOLUME_MULTIPLIER = 1.25;
/**
 * B8 — HOW FAST MILEAGE GROWS, the runner's dial (PLAN.md B8): the block's peak as a multiple of the mileage they
 * stated. "progressive" is the 1.25 this engine has always used, so the default is byte-identical; the other two
 * build toward a smaller peak, and week one follows by derivation (`easyStartFracFor`), so it stays anchored to what
 * they already run whichever they choose.
 */
export const VOLUME_GROWTH = { progressive: PEAK_VOLUME_MULTIPLIER, gradual: 1.15, steady: 1.05 } as const;
/** The peak multiplier for this runner: their dial, or the default when they have stated no mileage to grow from. */
function peakMultiplierFor(athlete: Athlete): number {
  const stated = athlete.weeklyVolumeKmCurrent;
  if (!stated || !Number.isFinite(stated) || stated <= 0) return PEAK_VOLUME_MULTIPLIER;
  return VOLUME_GROWTH[athlete.volumeGrowth ?? "progressive"] ?? PEAK_VOLUME_MULTIPLIER;
}

function targetPeakWeeklyKm(athlete: Athlete): number | null {
  const stated = athlete.weeklyVolumeKmCurrent;
  if (!stated || !Number.isFinite(stated) || stated <= 0) return null;
  return stated * peakMultiplierFor(athlete);
}

/**
 * The weekly ceiling for a 12-17 runner, or null for an adult. See `src/domain/youth.ts`.
 *
 * WARNING: THIS IS A CEILING AND `targetPeakWeeklyKm` IS A TARGET, AND CONFLATING THEM MAKES THINGS
 * WORSE RATHER THAN BETTER. The volume fit aims AT its target in both directions -- it scales a plan
 * UP to reach a stated mileage. Returning the youth cap from that function was measured: a
 * 17-year-old who had stated no mileage went from a natural 48.5 km peak to 54.8 km, because the fit
 * dutifully grew the plan toward a 50 km "target" and overshot it. Weeks over the limit went 18 to 42.
 * A ceiling may only ever shrink a plan, so it gets its own pass below rather than a shared one.
 */
/**
 * The work-seconds budget for a 12-17 runner's quality session, or null for an adult.
 *
 * WARNING: DERIVED FROM THE SESSION CEILING AT THE RUNNER'S OWN EASY PACE, not a constant. A 12-year-
 * old and a 17-year-old differ by a factor of four in what they may cover, and a fast 17-year-old
 * covers a given distance in far less time than a slow one -- a fixed number of minutes would be a
 * different distance for each of them, which is the mistake `PACE_RATIOS` exists to record.
 *
 * WARNING: YOUTH_QUALITY_WORK_FRACTION IS A PROXY AND IS MEASURED, NOT ARGUED. See the call site.
 */
function youthQualityWorkCapSec(ctx: WeekContext): number | null {
  const youth = youthLimitsFor(ctx.athlete.age);
  if (!youth) return null;
  const easySecPerKm = (ctx.paces.easy.minSecPerKm + ctx.paces.easy.maxSecPerKm) / 2;
  return youth.maxSessionKm * easySecPerKm * YOUTH_QUALITY_WORK_FRACTION;
}

function youthPeakCapKm(athlete: Athlete): number | null {
  const youth = youthLimitsFor(athlete.age);
  return youth ? youth.maxWeeklyKm : null;
}

/**
 * Hudson ch7's THIRD recovery-week tier: does this runner get scheduled recovery weeks at all?
 *
 * Verbatim: "Competitive runners who typically maintain a workload that's close to the limit of what
 * their bodies can handle require a recovery week every third week throughout the training cycle.
 * Runners who maintain a more easily managed workload relative to their personal limits may only need a
 * recovery week every fourth week. Low-key, low-volume competitive runners typically don't need to
 * schedule recovery weeks at all. Instead, they can just take a day off or replace a hard run with an
 * easy run as necessary."
 *
 * We deliver tier 2 (every fourth week) to everybody. This is tier 3, and the owner asked for it
 * (2026-09-01: "Recovery weeks for low-mileage runners. The book says skip them entirely and i'm happy
 * with that"). It returns TRUE — keep the recovery weeks — for everyone it is not sure about.
 *
 * ⚠️ EVERY FIELD READ HERE IS A PURE INPUT, AND THAT IS THE ARCHITECTURE, NOT TIDINESS. The book keys
 * its rule on "the planned average training workload of your training plan", which is a BUILT quantity
 * — and `buildAll(vScale)` is rebuilt to a fixed point whose input is this very schedule. A gate reading
 * the built plan would be circular and could make that fixed point oscillate. So the gate reads what the
 * runner told us, and the arms below are DERIVED from measuring what the plan then delivers for them.
 *
 * ⚠️ `!stated` IS THE SAME EXPRESSION AS `targetPeakWeeklyKm` ABOVE, AND IT IS LOAD-BEARING. `volKm` is
 * 0 in `DEFAULT_PROFILE` and the web layer only sets the engine field `if (pf.volKm > 0)`, so 0 and
 * undefined MUST mean the same thing — `test/generate-plan.test.ts` asserts it. Written `stated < 32`
 * this would read 0 as "very low mileage" and strip the recovery weeks from every runner who never
 * answered the question, which is the phantom-default disaster CLAUDE.md records for `weeklyVolumeKm`.
 * ABSENCE KEEPS THE RECOVERY WEEKS.
 */
// ⚠️⚠️ MEASURED, NOT CHOSEN, AND MEASURED ON THE WORST CELL RATHER THAN THE MEAN. The book's own test
// is whether the plan's AVERAGE sits comfortably below the runner's limit: "If you consider the planned
// average training workload of your training plan to be very near your limit, then schedule a 20-to
// 30-percent mileage reduction every third week." Below these floors the per-session floors bind — a
// 20-minute easy run cannot shrink, and MIN_VOLUME_SCALE bottoms out at 0.45 — so the plan delivers MORE
// than the runner said they run, and by the book's own criterion they are tier 1 or 2.
//
// Worst mean-week/stated across 3-4 running days, five abilities and three runways per cell:
//        stated   8      10     12     15     18     20     22     25     28     30     35
//   5k          2.71x  2.17x  1.81x  1.45x  1.21x  1.09x  1.02x  1.01x  0.99x  0.97x  0.97x
//   10k         2.90x  2.32x  1.93x  1.55x  1.29x  1.16x  1.05x  0.99x  0.99x  0.96x  0.97x
//   half        3.49x  2.79x  2.33x  1.86x  1.55x  1.40x  1.27x  1.12x  1.02x  0.99x  0.97x
//   marathon    3.87x  3.09x  2.58x  2.06x  1.72x  1.55x  1.41x  1.24x  1.11x  1.04x  1.00x
//
// ⚠️ A FIRST VERSION OF THIS TABLE SWEPT ONLY THE MEAN AND STARTED AT 20 km, AND ITS OWN GUARD CAUGHT
// IT: a 10 km runner stating 15 km/week was being gated while their plan averaged 1.63x what they said.
// The fixture-too-kind trap, in the one measurement the whole gate rests on.
//
// ⚠️⚠️ THE HALF AND THE MARATHON ARE EXCLUDED ENTIRELY, AND THE SECOND MEASUREMENT IS WHY — it is a
// better reason than any ratio. The peak long run as a share of ITS OWN WEEK, worst cell across 3-4
// days, five abilities and three runways:
//        stated      25      28      30      35      45
//   5k             51%     48%     46%     46%     46%
//   10k            57%     54%     51%     49%     48%
//   half           71%     66%     63%     58%     53%
//   marathon       77%     76%     74%     71%     65%
// A marathon runner who states 25 km/week is prescribed a 19 km long run inside a 25 km week: their week
// IS one long run plus a couple of short ones, because LONG_FLOOR_KM forces a 24-28 km endpoint whatever
// they said. There is no "easily managed workload relative to their personal limits" there to exempt, and
// removing their one eased week would take it from the runner who needs it most. The half is milder but
// still 63-66% across its whole candidate band, which is marginal on two independent measures at once —
// and where a population is marginal this engine keeps the behaviour it has.
// ⚠️ NEITHER SHARE IS CAUSED BY THIS CHANGE. They are identical with and without the recovery weeks (the
// long run and the week scale together); this is the documented volume-blindness of `assessFeasibility`
// showing through, and it is being READ as a tier signal rather than fixed here.
const NO_DELOAD_MIN_STATED_KM: Record<RaceDistanceKey, number | null> = {
  "1mile": 22,
  "5k": 22,
  "10k": 25,
  half: null, // never — long run is 63-66% of the week across the whole band
  marathon: null, // never — long run is 74-77% of the week
};
const NO_DELOAD_MAX_STATED_KM = 35;
// ⚠️ THIS ARM IS THE MECHANISM, NOT A PROXY FOR VOLUME, and the book supplies it: the reason a low-key
// runner needs no scheduled recovery week is that "they can just take a day off" — which presumes a week
// that already contains days off. A 4-day week has three; a 7-day week has none. It is also where the
// measured risk lives: the easy-fraction cost of removing recovery weeks is concentrated in 5- and
// 6-day runners. Days per week is a POOR key for volume (measured, only 7.8% of the spread, and a 4-day
// runner can be at 403 min/wk) and that is not what it is doing here.
const NO_DELOAD_MAX_DAYS = 4;

export function schedulesRecoveryWeeks(athlete: Athlete, goal: Goal): boolean {
  // ⚠️ A BEGINNER ALWAYS KEEPS THEM, and the book's own taxonomy is why rather than caution. Table 3.1
  // lists FIVE volume categories and "Beginners" is a separate, LOWER one than "Low-Key Competitive" —
  // which is the category the recovery-week exemption names. The book says nothing about a beginner's
  // recovery weeks, so this is not it saying yes. Two further reasons: our deload does a second job for
  // a beginner, absorbing the geometric long-run ramp whose block length was DERIVED assuming one
  // deload in four (see MAX_STRUCTURED_WEEKS_BEGINNER); and the engine ignores a stated volume for
  // beginners entirely, so the gate's own key carries no information about them.
  if (athlete.experience === "beginner") return true;
  // ⚠️ AND A RUNNER COMING BACK ALWAYS KEEPS THEM. Both comeback flags mean DETRAINED — the line above
  // says so in as many words, and `returnToRunningPlan` draws this repo's long-layoff line at four
  // weeks. Someone rebuilding is not "a low-key competitive runner" on any reading of the book.
  if ((athlete.returningFromInjury ?? false) || (athlete.returningFromBreak ?? false)) return true;
  const stated = athlete.weeklyVolumeKmCurrent;
  if (!stated || !Number.isFinite(stated) || stated <= 0) return true;
  if (athlete.daysPerWeek > NO_DELOAD_MAX_DAYS) return true;
  if (stated > NO_DELOAD_MAX_STATED_KM) return true;
  const floor = NO_DELOAD_MIN_STATED_KM[goal.distance];
  // ⚠️ `null` MEANS NEVER, AND `?? 0` WOULD HAVE MEANT ALWAYS. The marathon is excluded because the
  // measurement leaves it no band at all; read with a numeric fallback it would be the most
  // permissive distance instead of the only excluded one.
  if (floor === null || stated < floor) return true;
  return false;
}

/**
 * How long the easy runs are in WEEK ONE, as a fraction of their peak-week length.
 *
 * ⚠️ EASY RUNNING HAD NO PROGRESSION AT ALL, and that is what broke week-one anchoring. `baseMin` in
 * `buildWeek` is a flat 45 minutes scaled only by `vScale` — a whole-plan constant — so a midweek easy
 * run was the SAME LENGTH in week one as in peak week, while the long run ramped 55% → 100% around it.
 * Measured on the profile the guardrail test fails (55 km/week, 5 days, 40:00 10k): week one held four
 * easy runs of 71, 71, 71 and 63 minutes against a 69-minute "long run" — so the long run was the
 * SHORTEST run of the week, and week one opened at 63.6 km, 1.16× stated and 93% of peak. A block that
 * starts at 93% of its own peak is not a progression, it is a plateau with a taper on the end.
 *
 * ⚠️ IT IS DERIVED FROM `PEAK_VOLUME_MULTIPLIER`, NOT PICKED. Peak week is stated × 1.25 by design, so
 * easy running starting at 1/1.25 of its peak length puts week one back at roughly the mileage the
 * runner actually told us — which is exactly what the evidence spec asks for in three separate places
 * ("Set week one near the athlete's recent baseline"). Tying the two constants together means a future
 * change to the peak multiplier cannot silently un-anchor week one.
 *
 * ⚠️ IT IS DELIBERATELY GENTLER THAN THE LONG RUN'S 0.55. The long run ramps steeply because building
 * it IS the plan; easy running is where the runner already lives, and a runner doing 55 km/week does
 * not start their midweek runs at 55% of anything. Steeper also risks the pyramidal easy floor: easy
 * minutes are the DENOMINATOR of the intensity model and quality never scales, so every minute taken
 * out of an early week raises that week's hard fraction. `test/session-library.test.ts` is the guard.
 */
const EASY_START_FRAC = 1 / PEAK_VOLUME_MULTIPLIER;
/** B8: and per plan, from the runner's own growth dial — the same derivation, so week one moves with the peak. */
function easyStartFracFor(athlete: Athlete): number {
  return 1 / peakMultiplierFor(athlete);
}

/**
 * This week's easy-run length as a fraction of peak, ramped up across base and build so the whole week
 * grows together instead of the long run climbing alone.
 *
 * ⚠️ THE RAMP ARRIVES AT THE START OF THE PEAK PHASE AND THEN HOLDS — it does NOT keep climbing to the
 * last non-taper week, which is what I wrote first. Peak phase is where the block is biggest and its
 * volume is meant to be held while the work sharpens; ramping through it left every peak week still
 * climbing, so the plan's measured peak fell ~4% and the taper looked shallower against it. That broke
 * `the taper genuinely cuts the week` (5k: 27% cut against the 30% floor) — a real regression, not a
 * stale test, and it was caught only because the assertion measures the cut against the delivered
 * peak rather than against a constant.
 *
 * ⚠️ The taper returns 1: `taperMult` already cuts those weeks, and multiplying both would cut twice.
 */
/**
 * ⚠️⚠️ A RAMP MUST NOT CLIMB THROUGH A DELOAD, AND EVERY RAMP IN THIS ENGINE USED TO (2026-09-01).
 *
 * All three progressions — the easy-run ramp, the long-run ramp and the beginner track's own ramp —
 * divided by the CALENDAR week index: `(weekIndex - 1) / (rampEndWeek - 1)`. So a deload week still
 * advanced the ramp while its own volume was cut, and **the rebound out of one therefore cost two
 * steps instead of one**. In a 30-to-44-week block each step is small enough that two of them stay
 * inside the evidence report's 1.10 single-session guardrail, which is why this was invisible for
 * months. Cap the block to Hudson's lengths and the same code breaches at EVERY post-deload week:
 * measured, the beginner geometric ramp went 3.0 -> 3.4 km (13%), 3.8 -> 4.4 (16%), 5.0 -> 5.6 (12%),
 * and the long-run ladder exceeded its own `LONG_LIFT_STEP_MAX` clamp.
 *
 * So the fraction is counted over PROGRESSING weeks only — a deload or taper week holds the count
 * rather than advancing it — and every ramp reads the same array. One definition, because three
 * copies of "which weeks count" is how they came to disagree in the first place.
 *
 * ⚠️ IT ONLY PAYS FOR ITSELF ALONGSIDE THE CAP. Measured at the OLD block lengths this change is
 * slightly worse on its own (rises >1.10 on minutes 4.1% -> 4.6%, on km 11.2% -> 12.5%), because
 * holding the ramp flat through a deload leaves fewer steps to cover the same range so each step
 * grows. Do not ship it without the cap, and do not ship the cap without it.
 *
 * Returns a 1-based array: `f[weekIndex]` is 0 at the first week and 1 at `rampEndWeek`.
 */
function rampFractions(schedule: WeekPlan[], rampEndWeek: number): number[] {
  // How many progressing weeks have elapsed before each week. A deload holds its predecessor's value.
  const prog: number[] = new Array(schedule.length + 1).fill(0);
  let n = -1;
  for (let i = 1; i <= schedule.length; i++) {
    const w = schedule[i - 1]!;
    if (!w.isDeload && w.phase !== "taper") n++;
    prog[i] = Math.max(0, n);
  }
  const end = Math.max(1, Math.min(rampEndWeek, schedule.length));
  // ⚠️ The denominator is the progress AT the ramp's endpoint, not the count of progressing weeks in
  // the plan — the easy ramp ends at the first peak week and the long-run ramp at the last non-taper
  // week, so the two share this helper and disagree only about where "full length" is.
  const denom = Math.max(1, prog[end]!);
  return prog.map((v) => Math.min(1, v / denom));
}

/**
 * ⚠️⚠️ THE BEGINNER LONG-RUN LADDER IS QUANTISED ONCE, ACROSS THE WHOLE PLAN, BECAUSE WHOLE-MINUTE
 * ROUNDING BREACHES THE 1.10 GUARDRAIL ON ITS OWN (2026-09-01, with the block-length cap).
 *
 * A beginner's runs are SHORT, so one minute of rounding is a large fraction of one: 1 minute on a
 * 29-minute run is 3.4%. Capping the block to Hudson's lengths leaves ~10 progressing weeks to cover
 * 27 -> 61 minutes, which needs 8.5% per step — and 8.5% plus 3.4% of rounding is over the evidence
 * report's 1.10 single-session guardrail. Measured on a 5 km beginner block, TWO of the ten steps
 * breached (29->32 = 10.3%, 37->41 = 10.8%) while the underlying geometric rate was compliant.
 *
 * ⚠️ THE ROUNDING WAS ALWAYS THERE; THE LONG BLOCK HID IT. At the old 32-week length the same ramp had
 * ~23 steps and needed only 3.6% each, so a minute of rounding could not reach 10%. This is the same
 * shape as `rampFractions`: a defect that only a short block exposes.
 *
 * ⚠️ IT ONLY EVER PULLS A WEEK DOWN, never up, so it cannot invent work a beginner did not earn — and
 * because it walks forward from the delivered value, the week after a pulled-down one is measured
 * against what was actually given rather than against the ideal it missed.
 *
 * ⚠️ AND THE ENDPOINT IS PROTECTED: the last entry is re-asserted at the destination, because arriving
 * short is what `BEGINNER_LONG_KM` exists to prevent (a beginner sent to a 5 km race off a 4.4 km
 * longest run is the defect that table was added for). Measured, the clamp binds twice mid-ramp and
 * not at all on the final step, so the destination is reached either way.
 */
/**
 * Where a beginner's long-run ramp opens: 45% of its own destination, capped at 30 minutes.
 * ⚠️ ONE DEFINITION, read by `quantisedLadder`'s beginner caller and by `beginnerRun`'s fallback. Two copies is how
 * the plan-wide ladder and the per-week derivation would come to disagree about week one.
 * ⚠️ 45% and the 30-minute cap are both load-bearing: the cap keeps week one where it has always been
 * for a short goal, and the fraction is what keeps the growth inside the guardrail for a long one.
 * Raising the fraction to narrow the range was measured and rejected — it puts a 34-minute long run in
 * a beginner's first week, above what the "building the habit" card itself promises ("I can jog 20-30
 * minutes non-stop").
 */
function beginnerOpenMin(longPeakMin: number): number {
  return Math.min(30, Math.round(longPeakMin * 0.45));
}

function quantisedLadder(
  openMin: number,
  peakMin: number,
  fracs: number[],
  schedule: WeekPlan[],
  stepMax: number,
): number[] {
  const out: number[] = new Array(fracs.length).fill(0);
  let prev = 0;
  let lastIdx = 0;
  for (let i = 1; i < fracs.length && i <= schedule.length; i++) {
    const w = schedule[i - 1]!;
    // ⚠️⚠️ AN EASED WEEK TAKES NO RUNG, AND GETTING THIS WRONG IS WORSE THAN NOT CLAMPING AT ALL.
    // A deload builds its long run from the ramp's own value times its ease multiplier, so it never
    // uses a rung — and the first version let the clamp keep climbing through one anyway (the held
    // `ideal` was still above the pulled-down `prev`, so the deload absorbed a step). The runner then
    // met the NEXT non-eased week two rungs up: measured on a beginner half, every step across a
    // deload delivered 17.5% while every consecutive pair of ladder entries was inside 9%. The
    // sequence that must satisfy the guardrail is the one the runner actually runs.
    if (w.isDeload || w.phase === "taper") { out[i] = prev; continue; }
    const ideal = Math.round(geomLerp(openMin, peakMin, Math.min(1, Math.max(0, fracs[i]!))));
    // Monotone, and never a bigger step than the guardrail allows against what was actually given.
    const capped = prev > 0 ? Math.min(ideal, Math.floor(prev * stepMax)) : ideal;
    out[i] = Math.max(prev, capped);
    if (out[i]! > prev) { prev = out[i]!; lastIdx = i; }
  }
  // ⚠️⚠️ THE DESTINATION IS NOT FORCED, AND FORCING IT WAS A REAL DEFECT. Rounding each rung DOWN to
  // stay inside the bound accumulates a deficit the ladder never makes up, so the destination then
  // needs one oversized final step to reach: measured on a capped 3-day 5 km block the ladder ran
  // 34 37 40 44 48 52 57 62 68 74 and forcing 82 made the last step **1.108** — a guardrail breach
  // created by the very line meant to protect the endpoint. It arrives one minute short instead (81),
  // which is nothing against a `peakLong` that is already the output of three caps and a floor.
  // ⚠️ THE BEGINNER LADDER DOES NOT NEED THE FORCING EITHER, which is what makes dropping it safe
  // rather than a trade: measured, the beginner 5k/10k/half ladders reach 61/82/123 minutes — their
  // exact endpoints — on their own, because their rate has enough headroom under 1.09 that the clamp
  // binds only twice in a block. If a future change makes an endpoint genuinely unreachable, the right
  // answer is a longer block (see MAX_STRUCTURED_WEEKS_BEGINNER), not a bigger step.
  void lastIdx;
  return out;
}

function easyRampFor(wp: WeekPlan, fraction: number, startFrac = EASY_START_FRAC): number {
  if (wp.phase === "taper") return 1;
  return startFrac + Math.min(1, Math.max(0, fraction)) * (1 - startFrac);
}

// Day-of-week scheduling (0 = Mon … 6 = Sun) is expressed RELATIVE to the long run, then rotated to
// whatever long-run day the athlete prefers. The offsets below reproduce the proven Sunday-long
// layout (quality Tue/Thu, easy Wed/Fri/Mon/Sat); because every spacing rule — hard days separated,
// hard days never adjacent to the long run — is rotation-invariant, the same rotation honours any
// chosen long-run day while preserving those rules.
/**
 * The evidence report's single-session week-on-week guardrail, applied to the beginner long-run ladder.
 * ⚠️ 1.09, NOT 1.10, AND THE MARGIN IS THE POINT: the guard measures KILOMETRES while the ladder is
 * built in MINUTES, and the two differ by the pace rounding in between — a ladder clamped at exactly
 * 1.10 delivered a 10.0% step in minutes that read as 10.4% in km. One point of headroom costs the
 * ramp nothing measurable (the clamp binds twice in a 16-week block) and removes a boundary failure.
 */
const BEG_LONG_STEP_MAX = 1.09;

/**
 * The RPE at which an unpaced (effort-only) hill repetition counts as MAXIMAL, and therefore as the
 * kind of connective-tissue load that makes the weekly sprint day stand aside.
 * ⚠️ 9 IS MEASURED, NOT PICKED. The four quality formats carrying unpaced reps sit at RPE 10
 * ("10 × 50 m hill sprints"), 10 ("10 × 30″ hill sprints"), 9 ("8 × 60″ uphill") and 7
 * ("20′ Kenyan hills"). Nine is the only threshold that keeps the three genuine hill-rep sessions
 * standing the sprint day aside while letting a twenty-minute aerobic run over rolling ground carry it.
 */
const MAXIMAL_HILL_RPE = 9;

// ⚠️ R9a: THE WEEK'S FIXED STEPS FROM THE LONG-RUN DAY (QUALITY_REL, EASY_REL, BEG_EASY_REL…) LIVE IN
// src/domain/available-days.ts NOW, beside the layout that reads them — moved, not rewritten. Every run's weekday is asked of
// one layout object (dayLayoutFor); with no ticks it is exactly these steps.

/**
 * B8 — "CHALLENGING" IS HELD TO THE PLAN IT WOULD REPLACE (PLAN.md: "protected by the existing intensityProfile /
 * noWorse post-condition, and a note when it falls back"). A second hard day in the base takes easy minutes out of
 * those weeks; if that leaves more weeks under the intensity model's floor, or any deeper than the balanced plan's
 * own worst, the runner gets the balanced plan and is told why. Every other plan is built once, as before.
 */
export function generatePlan(athlete: Athlete, goal: Goal, options: GenerateOptions = {}): ReturnType<typeof generatePlanCore> {
  // ⚠️ B14 — A ROAD IS DISPATCHED FIRST, AND ONLY WHEN ONE IS GIVEN: every plan built without `road` takes the path
  // below, untouched, so no existing plan can change by this stage existing.
  if (options.road) return generateRoadPlan(athlete, goal, options);
  const v = athlete.volumeGrowth;
  const stated = athlete.weeklyVolumeKmCurrent;
  if (!v || v === "progressive" || !stated || !Number.isFinite(stated) || stated <= 0) return withLongCap(athlete, goal, options);
  // ⚠️⚠️ B8 — LESS GROWTH IS HELD TO THE TAPER AND TO WEEK ONE (PLAN.md B8 D: "taper ≥ 0.30 and week-one ≤ 1.10
  // hold"), and that needed holding: a smaller plan keeps its taper's quality sessions at full length, so the
  // taper is a smaller share of it — measured over 310 plans whose default taper clears 30%, Gradual took 8 under
  // and Steady 19 (worst 30.2% -> 27.9%, a fast runner's 5K at 30 km on 6 days). So the plan steps back — Steady
  // to Gradual, Gradual to the usual growth — until both hold, and says so.
  const def = withLongCap({ ...athlete, volumeGrowth: "progressive" }, goal, options);
  const floor = Math.min(TAPER_CUT_FLOOR, taperCutOf(def.weeks));
  const weekOneCap = Math.max(stated * 1.10, weekOneKmOf(def.weeks));
  for (const t of v === "steady" ? ["steady", "gradual"] as const : ["gradual"] as const) {
    const p = withLongCap({ ...athlete, volumeGrowth: t }, goal, options);
    if (taperCutOf(p.weeks) >= floor - 1e-9 && weekOneKmOf(p.weeks) <= weekOneCap + 1e-9)
      return t === v ? p : { ...p, athlete, notes: [...p.notes, GROWTH_FELL_BACK.gradual] };
  }
  return { ...def, athlete, notes: [...def.notes, GROWTH_FELL_BACK.progressive] };
}
/** The taper's depth this engine holds a plan to: test/generate-plan.test.ts's own 30% (src/science/taper.ts). */
const TAPER_CUT_FLOOR = 0.30;
/** The last full taper week's cut against the plan's own peak — the measure test/generate-plan.test.ts uses. */
function taperCutOf(weeks: PlannedWeek[]): number {
  const full = weeks.filter((w, i) => i > 0 && !w.sessions.some((s) => s.type === "race"));
  const peak = Math.max(0, ...full.map((w) => w.plannedDistanceMeters));
  const tw = weeks.filter((w) => w.phase === "taper");
  const lastFull = tw.length > 1 ? tw[tw.length - 2] : tw[0];
  return peak > 0 && lastFull ? 1 - lastFull.plannedDistanceMeters / peak : 1;
}
/** The first full training week's distance, km — the week the 1.10x guardrail is read on (buildNotes). */
function weekOneKmOf(weeks: PlannedWeek[]): number {
  return (weeks.find((w) => !w.isDeload && !w.sessions.some((s) => s.type === "race"))?.plannedDistanceMeters ?? 0) / 1000;
}
/** What a runner reads when less growth could not be honoured (the app shows it on the Plan screen). */
export const GROWTH_FELL_BACK = {
  gradual: "You asked for steady mileage. Your plan grows gradually instead: any flatter, and its taper could not " +
    "cut enough before your race.",
  progressive: "You asked for less mileage growth. Your plan grows as usual: with less, its taper could not cut " +
    "enough before your race.",
} as const;

/**
 * B8 — A LONG-RUN CAP IS HELD TO THE PLAN WITHOUT IT, as the other dials are. A shorter long run takes easy minutes
 * out of its week, and measured, the shortest cap a 5K on three days allows (50 minutes) left a build week at 67.1%
 * easy, under the pyramidal floor. longRunRangeFor offers only caps that hold exactly as asked (it asks this
 * function), so the search below is for a cap saved earlier that no longer holds — after a profile edit, say.
 * ⚠️ IT LOOKS DOWN FIRST. The cap is the runner's limit, so a shorter long run that holds keeps their word; only when
 * nothing down to the race's floor holds is the cap lifted. And the order matters because holding is NOT monotonic
 * in the cap: measured on a 5K at 50 km on 6 days, caps 65-69 held, 70-81 did not (the volume fit lands on a bigger
 * first week there) and 82+ held again — an upward-only search turned a 75-minute limit into an 85-minute long run
 * while 69 would have kept it. Either way the runner is told, with the reason measured at the cap they asked for.
 */
function withLongCap(athlete: Athlete, goal: Goal, options: GenerateOptions): ReturnType<typeof generatePlanCore> {
  const cap = athlete.longRunMaxMinutes;
  if (!cap || !Number.isFinite(cap) || cap <= 0) return withHardDays(athlete, goal, options);
  // ⚠️ NOT OFFERED, NOT READ: a beginner's own ladder, run-walk and a young runner's ceilings never see the dial, so a
  // cap saved before the runner moved onto one of them must change nothing — not even a note about a hidden setting.
  if (!longCapOffered(athlete)) return { ...withHardDays({ ...athlete, longRunMaxMinutes: undefined }, goal, options), athlete };
  const free = withHardDays({ ...athlete, longRunMaxMinutes: undefined }, goal, options);
  const natural = longestLongOf(free.weeks);
  if (cap >= natural) return free;
  const base = intensityProfile(free.weeks, free.intensityModel);
  const floor = easyFloorFor(free.intensityModel, base);
  // ⚠️ AND THE OTHER TWO THINGS A SHORTER LONG RUN CAN BREAK, both found by the audit's dial axis: with a stated
  // mileage the volume fit makes the midweek runs LONGER to keep the week's distance, so week one rose past 1.10x
  // what they run (6 of 13 plans) and easy runs passed the capped long run (8 weeks) — the owner's rule that the
  // long run is the week's longest. A cap holds only if neither gets worse than the plan without it.
  const stated = athlete.weeklyVolumeKmCurrent && athlete.weeklyVolumeKmCurrent > 0 ? athlete.weeklyVolumeKmCurrent : 0;
  const weekOneCap = stated ? Math.max(stated * 1.10, weekOneKmOf(free.weeks)) : Infinity;
  const invertedFree = invertedWeeks(free.weeks);
  const fault = (p: ReturnType<typeof generatePlanCore>): keyof typeof LONG_CAP_REASONS | null =>
    !noWorse(intensityProfile(p.weeks, p.intensityModel), base, floor) ? "easy" :
    weekOneKmOf(p.weeks) > weekOneCap + 1e-9 ? "weekOne" :
    invertedWeeks(p.weeks) > invertedFree ? "longest" : null;
  const asked = withHardDays(athlete, goal, options);
  const why = fault(asked);
  const told = (p: ReturnType<typeof generatePlanCore>, reason: keyof typeof LONG_CAP_REASONS) =>
    ({ ...p, athlete, notes: [...p.notes, longCapNote(Math.round(cap), longestLongOf(p.weeks), reason)] });
  // A cap under the race's floor delivers the floor — kept, and said: the runner's limit was not.
  if (!why) return longestLongOf(asked.weeks) > cap + 1 ? told(asked, "race") : asked;
  // Down from the cap, while the long run still gets shorter (it stops at the race's floor).
  let last = longestLongOf(asked.weeks);
  if (last <= cap) for (let c = Math.round(cap) - 5; c > 0; c -= 5) {
    const p = withHardDays({ ...athlete, longRunMaxMinutes: c }, goal, options);
    const got = longestLongOf(p.weeks);
    if (got >= last) break;
    if (!fault(p)) return told(p, why);
    last = got;
  }
  // Then up, from what the asked-for cap actually delivered (never under the race's floor).
  for (let c = Math.max(Math.round(cap), longestLongOf(asked.weeks)) + 5; c < natural; c += 5) {
    const p = withHardDays({ ...athlete, longRunMaxMinutes: c }, goal, options);
    if (!fault(p)) return told(p, why);
  }
  return told(free, why);
}
/** Weeks whose long run is NOT their longest run, on either ruler this repo measures a run by. */
function invertedWeeks(weeks: PlannedWeek[]): number {
  return weeks.filter((w) => {
    const long = w.sessions.find((s) => s.type === "long");
    if (!long) return false;
    return w.sessions.some((s) => s !== long && AEROBIC_RUN_TYPES.has(s.type) &&
      ((s.estimatedDistanceMeters ?? 0) > (long.estimatedDistanceMeters ?? 0) ||
       (s.trainingDistanceMeters ?? 0) > (long.trainingDistanceMeters ?? 0)));
  }).length;
}
/** The longest long run in a plan, in whole minutes. */
function longestLongOf(weeks: PlannedWeek[]): number {
  return Math.max(0, ...weeks.flatMap((w) => w.sessions).filter((s) => s.type === "long")
    .map((s) => Math.round(s.estimatedDurationSeconds / 60)));
}
/** Why a long-run cap could not be kept as asked — measured at the cap the runner asked for, in their words. */
export const LONG_CAP_REASONS = {
  race: "your long runs would be too short for your race",
  easy: "your easy running would fall under what this plan is built on",
  weekOne: "your first week would be too big a step up from what you run now",
  longest: "an easy run would be longer than your long run",
} as const;
/** Where the longest-run dial is read at all: not a beginner's own ladder, run-walk, or a young runner's ceilings. */
function longCapOffered(a: Athlete): boolean {
  return !(a.experience === "beginner" || a.runWalk || youthLimitsFor(a.age));
}
/** What a runner reads when their long-run cap could not be kept (the app shows it on the Plan screen). */
export function longCapNote(asked: number, given: number, reason: keyof typeof LONG_CAP_REASONS): string {
  return `You asked for long runs of up to ${asked} minutes. Your longest is ${given} minutes, because at ${asked} ` +
    `${LONG_CAP_REASONS[reason]}.`;
}

/** "Challenging" hard days, held to the balanced plan (see CHALLENGING_FELL_BACK). */
function withHardDays(athlete: Athlete, goal: Goal, options: GenerateOptions): ReturnType<typeof generatePlanCore> {
  if (athlete.hardDays !== "challenging") return generatePlanCore(athlete, goal, options);
  const balanced = generatePlanCore({ ...athlete, hardDays: "balanced" }, goal, options);
  const harder = generatePlanCore(athlete, goal, options);
  const base = intensityProfile(balanced.weeks, balanced.intensityModel);
  // ⚠️ AND IT MUST ACTUALLY ADD A HARD DAY. The volume fit can settle a "challenging" plan below the 0.9 scale where
  // the second session is allowed, so it comes out with the same hard days on SMALLER easy runs (measured: a half
  // at 40 km a week, week one 32.4 -> 29.7 km, not one session more). A dial that only shrinks the plan is not the
  // dial the runner chose: that is a fall-back too.
  const hard = (ws: PlannedWeek[]) => ws.reduce((n, w) => n + w.qualitySessionCount, 0);
  if (hard(harder.weeks) > hard(balanced.weeks) &&
      noWorse(intensityProfile(harder.weeks, harder.intensityModel), base, easyFloorFor(balanced.intensityModel, base))) return harder;
  return { ...balanced, athlete, notes: [...balanced.notes, CHALLENGING_FELL_BACK] };
}
/** The note a runner reads when "Challenging" could not be honoured (the app shows it on the Plan screen). */
export const CHALLENGING_FELL_BACK = "You asked for more hard days. Your base weeks cannot take a second one without " +
  "dropping under the easy running this plan is built on, so they keep one.";

/**
 * B8 — THE LONGEST-RUN DIAL'S CHOICES, so the app offers only what the engine delivers exactly as asked (PLAN.md B8 A:
 * "offered only where the plan can honour them"). From the shortest the plan allows (the race's floor, or above it
 * where the floor does not hold — asked of the engine with a cap no plan can reach) up to this plan's own longest
 * long run, on quarter hours; where a quarter hour does not hold, the next five or ten minutes are tried instead —
 * holding is not monotonic in the cap (see withLongCap). Each choice is asked of generatePlan itself.
 * Null for a beginner (their own ladder), run-walk or a young runner (their own ceilings), where the cap is not read.
 * ⚠️ EMPTY CHOICES ARE NOT NULL: where no cap shorter than the plan's own long run holds, the app hides the question —
 * unless a cap is already saved, because the Plan screen then explains a setting the runner must be able to reach.
 */
export function longRunRangeFor(
  athlete: Athlete,
  goal: Goal,
  options: GenerateOptions = {},
): { minMinutes: number; maxMinutes: number; choices: number[] } | null {
  if (!longCapOffered(athlete)) return null;
  const maxMinutes = longestLongOf(generatePlan({ ...athlete, longRunMaxMinutes: undefined }, goal, options).weeks);
  const shortest = longestLongOf(generatePlan({ ...athlete, longRunMaxMinutes: 1 }, goal, options).weeks);
  if (!(maxMinutes > 0 && shortest > 0)) return null;
  const top = maxMinutes - 5;
  const keeps = (c: number) => {
    const p = generatePlan({ ...athlete, longRunMaxMinutes: c }, goal, options);
    return !p.notes.some((n) => n.startsWith("You asked for long runs")) && longestLongOf(p.weeks) <= c;
  };
  const choices: number[] = [];
  const targets = [shortest];
  for (let q = Math.ceil((shortest + 5) / 15) * 15; q <= top; q += 15) targets.push(q);
  targets.forEach((t, i) => {
    const next = targets[i + 1] ?? top + 1;
    for (let c = t; c < next && c <= top && c <= t + 10; c += 5) if (keeps(c)) { choices.push(c); break; }
  });
  return { minMinutes: choices[0] ?? maxMinutes, maxMinutes, choices };
}

// ---- B14: a road of stages (STAGES.md) ---------------------------------------------------------------------------

/** A Base stage's quality dose ramps over this many of its weeks — the fartlek from 4 × 30″ toward 8 × 45″, the
 *  beginner track's own progression. STAGES.md §3 puts a Base at 4–8 weeks, so a long one arrives at the full dose
 *  and a short one stays gentle. Counted from Base's first week, so a later week added to it never changes an
 *  earlier week's dose. */
const BASE_DOSE_WEEKS = 8;
/**
 * §10 PIECE 3 — THE VOLUME FIT A MAIN-TRACK PLAN'S WEEKS WERE BUILT AT, keyed on the weeks array itself (which every
 * wrapper hands back untouched — `{ ...p, athlete, notes }` copies the plan, never its weeks). A regular runner's Base is
 * built by the main track's own week builder and aimed at the race block's first week, so it must build its easy runs
 * at the scale that week was built at — the fit's own answer, never a guess at it. `qRefMin` is lazy: only a road asks.
 * ⚠️ IT CHANGES NO PLAN: nothing is read from it except by `mainFoundation`, and a WeakMap entry is not part of any
 * plan object (the byte-for-byte guards compare the plans, and they cannot see it).
 */
type PlanFit = { vScale: number; qRefMin: () => number | undefined; easyStartFrac: number };
const FIT_OF = new WeakMap<PlannedWeek[], PlanFit>();
/**
 * §10 piece 3 — a main-track Base's weeks are annotated as a base phase of this many weeks, a constant so that nothing a
 * Base week reads depends on how long Base turns out to be (a later race, a week more): the quality rotation and the
 * second half's VO2 weeks follow the main track's own base, and under eight there is no quality-free opening (the
 * foundation the main track gives a LONG base) — decision 1: harder sessions are back from Base's first week.
 */
const MAIN_BASE_PHASE_WEEKS = 6;
/** A main-track foundation's long run never opens under this (a regular runner's card says they can finish a 10 km). */
const MAIN_FOUNDATION_OPEN_MIN = 30;
/** The shortest race block a road builds: the engine's own shortest block (periodization.ts MIN_STRUCTURED_WEEKS). */
const MIN_RACE_BLOCK_WEEKS = 4;
/** What each stage's ordinary week is for, in the runner's words (a lighter week keeps its own wording). */
const STAGE_FOCUS = {
  walkrun1: "Walk-run 1 — run–walk sessions building to 20 minutes without stopping",
  walkrun2: "Walk-run 2 — from 20 to 30 minutes of running without stopping",
  rebuild: "Rebuild — easy running only, so running feels normal again",
  base: "Base — more running and a first taste of speed",
} as const;
/** §10 piece 3 — the same, for a regular or competitive runner's foundation (the main track's own weeks). */
const MAIN_STAGE_FOCUS = {
  rebuild: "Rebuild — easy running only, building back from the running you do now",
  base: "Base — your running built up from where it is now, with one quality session a week",
} as const;
/** How a stage is named in the plan's own note. */
export const STAGE_LABEL: Record<StageKind, string> = {
  walkrun1: "Walk-run 1", walkrun2: "Walk-run 2", rebuild: "Rebuild", base: "Base", race: "race block",
};
const ROAD_KINDS = new Set<StageKind>(["walkrun1", "walkrun2", "rebuild", "base", "race"]);
const isWalkRun = (k: StageKind): k is "walkrun1" | "walkrun2" => k === "walkrun1" || k === "walkrun2";

/**
 * ⚠️⚠️ §10 DECISION 2 — "JUST GETTING STARTED" GETS TWO WALK-RUN BLOCKS BEFORE REBUILD (owner, 2026-11-18: "yes to all
 * five, build it"). Walk-run 1 builds to 20 minutes of running without stopping, Walk-run 2 from there to 30 — the
 * research pass's timing: NHS Couch to 5K has the first 20-minute non-stop run in week 5 and three 30-minute runs in
 * week 9, and the Dutch Start to Run programme takes 6 weeks. Each block's LAST level carries its KEY RUN (the target,
 * non-stop, at a chatting pace) on the long-run day — the checkpoint's evidence — and a week beyond the last level
 * (one more week, or a week held at an unanswered checkpoint) repeats it: "repeating a week is totally okay".
 *
 * Each level: the ordinary sessions' run blocks (seconds) and walk, then the long-run day's. ⚠️ THE LEVELS ARE THIS
 * APP'S OWN, paced to those programmes' running minutes per session (8 → 9 → 10/12 → 15/18 → 16 + the 20 non-stop;
 * then 20/22, 22/25, 25/28, 25 + the 30) and NOT copied from either; they go to the clinical reviewer with §10.
 */
export type WalkRunLevel = { run: number[]; walk: number; long: number[]; longWalk: number; keyMin?: number };
const minS = (n: number) => n * 60;
export const WALKRUN_LEVELS: Record<"walkrun1" | "walkrun2", WalkRunLevel[]> = {
  walkrun1: [
    { run: Array(8).fill(minS(1)), walk: 90, long: Array(8).fill(minS(1)), longWalk: 90 },
    { run: Array(6).fill(90), walk: 90, long: Array(6).fill(90), longWalk: 90 },
    { run: Array(4).fill(150), walk: 90, long: Array(3).fill(minS(4)), longWalk: 120 },
    { run: Array(3).fill(minS(5)), walk: 120, long: Array(2).fill(minS(9)), longWalk: 120 },
    { run: Array(2).fill(minS(8)), walk: 120, long: [minS(20)], longWalk: 0, keyMin: 20 },
  ],
  walkrun2: [
    { run: Array(2).fill(minS(10)), walk: 120, long: [minS(22)], longWalk: 0 },
    { run: [minS(22)], walk: 0, long: [minS(25)], longWalk: 0 },
    { run: [minS(25)], walk: 0, long: [minS(28)], longWalk: 0 },
    { run: [minS(25)], walk: 0, long: [minS(30)], longWalk: 0, keyMin: 30 },
  ],
};

/**
 * The runner a road's race block is built for. A BEGINNER who has come through the foundation is on the main track
 * there (STAGES.md §3: the race block is for a runner who has "passed Base, or a regular runner"); a regular or
 * competitive runner keeps their own. ⚠️ THE COMEBACK FLAGS STAY, so a returner's race block is thinned at first
 * exactly as today's main track thins it (§3: "main track; thinned at first for a returner").
 */
function raceTrackAthlete(a: Athlete): Athlete {
  return a.experience === "beginner" || a.runWalk ? { ...a, experience: "recreational", runWalk: false } : a;
}

/**
 * ⚠️⚠️ B14 — A ROAD: FOUNDATION STAGES, THEN THE RACE BLOCK, IN ONE PLAN (STAGES.md, approved 2026-11-18).
 *
 * THE RACE BLOCK IS TODAY'S PLAN, NOT A COPY OF IT. It is `generatePlan` itself, laid back from race day on the track
 * the runner reaches (`raceTrackAthlete`) for the race stage's weeks — dials, volume fit, B-race and all — so it is
 * exactly the block today's engine builds for those weeks, and every guard on that engine still holds over it.
 *
 * THE FOUNDATION FILLS THE WEEKS BEFORE IT, which until now were left un-planned (the "lead-in" note). For a beginner
 * (and a run-walk runner after their walk-run blocks) it is built by the beginner track's own week builder, one stage per
 * week, as below; for a regular or competitive runner by the main track's own week builder, from the mileage they state
 * (§10 piece 3 — `mainFoundation`):
 *   * a REBUILD week carries no fast running for anyone — `returning` set, so no quality and no hill sprints;
 *   * a BASE week carries the beginner track's gentle quality (fartlek, hill reps every fourth week) and its hill
 *     sprints — decision 1: harder sessions return once the runner has passed the Rebuild checkpoint.
 *
 * ⚠️ VOLUME CARRIES ACROSS THE BOUNDARY BECAUSE THE FOUNDATION IS AIMED AT THE RACE BLOCK'S OWN FIRST WEEK. Its
 * long-run ladder climbs from the beginner track's opening to the long run the race block opens with, on the
 * beginner ladder's own step limit (BEG_LONG_STEP_MAX), and holds there once arrived — so the race block's first
 * week is the next step of the foundation rather than a jump to a different plan.
 *
 * ⚠️⚠️ AND NOTHING ALREADY RUN CAN CHANGE WHEN A LATER CHECKPOINT IS ANSWERED. Every input a foundation week reads is
 * counted from the road's FIRST week: its deload (every fourth week of the road), its ramp position (`rampWeeks`,
 * fixed when the road was made), its Base dose (Base weeks so far), and the destination — the first week of a
 * race block of the book's own length (RACE_BLOCK_WEEKS), not of whatever the race block has become. So a week
 * more in Rebuild, a week of easing back, or a shorter race block changes the weeks from there on and none before.
 */
/** The foundation's two ends: where its long run opens (the beginner track's own opening, ≤ 30 minutes) and where it
 *  is going (the long run the race block opens with). Never past a young runner's ceiling. */
function foundationEnds(athlete: Athlete, goal: Goal, paces: TrainingPaces, ref: { weeks: PlannedWeek[] }): { open: number; dest: number; destEasy: number } {
  const easySecPerKm = (paces.easy.minSecPerKm + paces.easy.maxSecPerKm) / 2;
  const youth = youthLimitsFor(athlete.age);
  const youthCapMin = youth ? Math.round((youth.maxSessionKm * easySecPerKm) / 60) : Infinity;
  const begPeak = Math.min(BEGINNER_LONG_CEILING_MIN, Math.round((BEGINNER_LONG_KM[goal.distance] * easySecPerKm) / 60), youthCapMin);
  // ⚠️ NEVER SHORTER THAN THE WEEK'S OWN EASY RUNS. The beginner ladder opens at 45% of its race endpoint, which for a
  // 5 km is 14 minutes — beside 22-minute easy runs, so the delivered plan lifts it to 22 anyway (the long run is the
  // week's longest). Opening the road's ladder there says what the runner is actually given, and it is inside what the
  // "Building the habit" card says they can do ("20–30 minutes non-stop"). The half, the owner's race, opens at 30.
  const open = Math.min(youthCapMin, Math.max(BEG_EASY_OPEN_MIN, beginnerOpenMin(begPeak)));
  const dest = Math.min(youthCapMin, Math.max(open, longRunMinutesOf(ref.weeks[0]!)));
  // The race block's first-week easy runs, on average — where the foundation's easy running is going. Never above
  // the long run it is heading for (the long run is the week's longest), never below the beginner track's opening.
  const easy = ref.weeks[0]!.sessions.filter((s) => AEROBIC_RUN_TYPES.has(s.type)).map((s) => sessionMinutes(s));
  const destEasy = Math.max(BEG_EASY_OPEN_MIN, Math.min(dest, easy.length ? easy.reduce((a, b) => a + b, 0) / easy.length : BEG_EASY_OPEN_MIN));
  return { open, dest, destEasy };
}
/** Where a beginner's ordinary run opens (`beginnerEasyMin` at the start of its ramp). */
const BEG_EASY_OPEN_MIN = 22;
/** The foundation's weeks: a deload every fourth week of the ROAD (from its first week, so a later week never moves
 *  one), where this runner keeps recovery weeks at all — a beginner and a returner always do. */
function foundationSchedule(athlete: Athlete, goal: Goal, weeks: number, offset = 0): WeekPlan[] {
  const recovery = schedulesRecoveryWeeks(athlete, goal);
  return Array.from({ length: weeks }, (_, i) => ({ phase: "base" as Phase, isDeload: recovery && (offset + i + 1) % 4 === 0 }));
}

/**
 * B14 — HOW MANY FOUNDATION WEEKS THIS RUNNER NEEDS before the race block, measured on the engine's own ladder: the
 * fewest weeks whose long run arrives within one step (LONG_LIFT_STEP_MAX) of the long run the race block opens
 * with, so the step into it is no bigger than any step inside it. Null when the race block opens no longer than
 * the foundation does. The road builder (src/plan/road.ts) budgets the time with it, and says so when it is short.
 *
 * `raceWeeks` (pc-beginner-5k-road, 2026-11-29): the race block the foundation will join, when the road lays it at
 * another length than the book's (Road.destWeeks) — as mainFoundationNeed takes it, so the need is always measured
 * against the block the road actually lays. (Measured for a run-walk 5K, 2026-11-29: the 5K block opens with the same
 * 50-minute long run at every length from 4 to 12 weeks and every seeded pace tried, so there the need is 9 weeks
 * whatever the length; the roads that jumped 1.3–1.5x into a 4- to 8-week block had less Base than that.) Absent: the
 * book's length, as before.
 */
export function roadFoundationNeed(athlete: Athlete, goal: Goal, options: GenerateOptions = {}, raceWeeks?: number): { weeks: number; openMin: number; destMin: number } {
  const { road: _road, ...rest } = options;
  const raceMonday = addDays(goal.raceDateIso, -dayOfWeekMondayZero(goal.raceDateIso));
  const refWeeks = raceWeeks === undefined ? RACE_BLOCK_WEEKS[goal.distance] : Math.max(MIN_RACE_BLOCK_WEEKS, Math.round(raceWeeks));
  const ref = generatePlan(raceTrackAthlete(athlete), goal, { ...rest, secondaryRace: undefined, startDateIso: addDays(raceMonday, -(refWeeks - 1) * 7) });
  const { open, dest } = foundationEnds(athlete, goal, ref.paces, ref);
  for (let F = 1; F <= 52; F++) {
    const schedule = foundationSchedule(athlete, goal, F);
    const ladder = quantisedLadder(open, dest, rampFractions(schedule, F), schedule, LONG_LIFT_STEP_MAX);
    const last = Math.max(0, ...ladder);
    // ⚠️ ONE MINUTE UNDER THE LIMIT, BECAUSE A RUNG IS NOT QUITE WHAT IS DELIVERED: the long run is built from it and
    // its length comes back off a rounded distance. Measured on a 5K road, a 36-minute rung was delivered as 35, and a
    // need computed on the rung alone let the step into the race block reach 1.114.
    if (dest <= Math.floor(last * LONG_LIFT_STEP_MAX) - 1) return { weeks: F, openMin: open, destMin: dest };
  }
  return { weeks: 52, openMin: open, destMin: dest };
}

/**
 * ⚠️⚠️ §10 PIECE 3 — A REGULAR OR COMPETITIVE RUNNER'S FOUNDATION (owner, 2026-11-18, decision 3: "yes to all five, build
 * it"): Base blocks built FROM THE MILEAGE THEY STATE, and — coming back — a Rebuild before them. NOT the beginner
 * builder, which cannot read a stated mileage: the main track's own week builder (`buildWeek`), in its base phase.
 *
 * ⚠️ AIMED AT THE RACE BLOCK'S OWN FIRST WEEK, exactly as the beginner foundation is: the long run climbs from where the
 * runner is now to the long run the race block opens with (on LONG_LIFT_STEP_MAX), and the easy runs climb on the same
 * ramp to that week's own length — built at the race block's own volume fit (FIT_OF), so the last weeks of Base ARE the
 * race block's first week and the step into it is the next step of one ladder. "Where the runner is now" is the stated
 * mileage as a share of that week (never above it: Base aims UP to the race block, never down to it); blank, or already
 * there, and Base holds the race block's opening week — "blank = the plan's own defaults" (notes/plan-profile.md).
 *
 * ⚠️ NOTHING ALREADY RUN CAN CHANGE WHEN A LATER CHECKPOINT IS ANSWERED. Everything a week reads is counted from the
 * road's first foundation week: its lighter week (every fourth week of the road), its ramp position (`rampWeeks`,
 * stored), its place in Base (Base weeks so far; the phase length a constant, MAIN_BASE_PHASE_WEEKS), and the
 * destination (a race block of the book's length).
 *
 * Rebuild here is the main track's own easy week with NO quality session and easy runs only (`noQuality`, `easyOnly`) —
 * "no fast running" (STAGES.md §3). Base is the main track's base week: one quality session, and the runner's own
 * comeback rules (a returner gets no strides or hill sprints — as their race block, which keeps the comeback flags).
 * ⚠️ THE EASY FLOOR IS HELD BY CONSTRUCTION: a week too small to carry its quality session inside the intensity model
 * carries none (the main track's own small-week rule, one step on).
 */
/**
 * §10 piece 3 — THE TWO ENDS OF A MAIN-TRACK FOUNDATION, one definition (mainFoundation builds on it, mainFoundationNeed
 * measures with it): where it is going (the race block's first full week, its long run `dest`) and where the runner is
 * now — `f0`, their stated mileage as a share of the foundation's own first week at full size (1 when blank or already
 * there: never above it), and `open`, the long run scaled to it (never under MAIN_FOUNDATION_OPEN_MIN).
 * ⚠️ AGAINST THE FIRST WEEK'S OWN SHAPE: a road that opens with Rebuild opens without the hard session, and an easy run in
 * its place counts more ground than the session did (its warm-up and cool-down are not counted volume) — measured
 * against the race block's week instead, a returner already at their race block's volume opened at 1.13x what they
 * said they run (a 5 km runner on three days at 40 km a week), where today's plan opens at 0.97x.
 */
function mainFoundationEnds(athlete: Athlete, goal: Goal, ref: { weeks: PlannedWeek[]; paces: TrainingPaces }, rebuildFirst: boolean):
  { open: number; dest: number; f0: number; destQuiet: boolean } {
  const w1 = ref.weeks.find((w) => !w.isDeload && !w.sessions.some((s) => s.type === "race")) ?? ref.weeks[0]!;
  const dest = Math.max(MAIN_FOUNDATION_OPEN_MIN, Math.round(longRunMinutesOf(w1)));
  // The race block opens without a hard session (a long block's own quality-free weeks): Rebuild mirrors that week.
  const destQuiet = w1.qualitySessionCount === 0;
  const stated = athlete.weeklyVolumeKmCurrent;
  if (!(stated && Number.isFinite(stated) && stated > 0)) return { open: dest, dest, f0: 1, destQuiet };
  let shapeKm = w1.plannedDistanceMeters / 1000;
  if (rebuildFirst) {
    const fit = FIT_OF.get(ref.weeks);
    const wp: AnnotatedWeek = { phase: "base", isDeload: false, ordinalInPhase: 1, phaseTotal: MAIN_BASE_PHASE_WEEKS };
    shapeKm = buildWeek(1, w1.startDateIso, wp, {
      athlete: { ...athlete, hardDays: undefined }, goal, paces: ref.paces,
      returning: !!(athlete.returningFromInjury || athlete.returningFromBreak), longMin: dest,
      vScale: fit?.vScale ?? 1, taperMult: 1, easyRamp: fit?.easyStartFrac ?? easyStartFracFor(athlete),
      qRefMin: fit?.qRefMin(), noQuality: true, easyOnly: true, standInFull: destQuiet,
    }).plannedDistanceMeters / 1000;
  }
  const f0 = shapeKm > 0 ? Math.min(1, stated / shapeKm) : 1;
  return { open: Math.min(dest, Math.max(MAIN_FOUNDATION_OPEN_MIN, Math.round(dest * f0))), dest, f0, destQuiet };
}

/**
 * ⚠️⚠️ §10 PIECE 3 — HOW MANY FOUNDATION WEEKS A REGULAR OR COMPETITIVE RUNNER NEEDS to climb from the mileage they state
 * to the race block's first week inside the step limit (LONG_LIFT_STEP_MAX), measured on the engine's own ladder as
 * roadFoundationNeed is for a beginner — 0 when they are already within one step of it. ⚠️ A RUNNER STATING LITTLE FOR A
 * LONG RACE NEEDS WEEKS: the race block opens its long run near 70 minutes for a half whatever they state (its floor is
 * the race's own), and measured before this, a 15 km-a-week half-marathoner's road joined it at up to 1.61x on the long
 * run. Both halves of the week are asked: the long run's ladder must arrive within a step, and the easy runs' ramp
 * (geometric, from f0 to 1) must take no step over the limit either.
 */
export function mainFoundationNeed(athlete: Athlete, goal: Goal, options: GenerateOptions = {}, raceWeeks?: number): number {
  const { road: _road, ...rest } = options;
  const raceMonday = addDays(goal.raceDateIso, -dayOfWeekMondayZero(goal.raceDateIso));
  // The race block the foundation will join: the book's length, or the length the road lays it at (Road.destWeeks).
  const refWeeks = Math.max(MIN_RACE_BLOCK_WEEKS, Math.round(raceWeeks ?? RACE_BLOCK_WEEKS[goal.distance]));
  const ref = generatePlan(athlete, goal, { ...rest, secondaryRace: undefined, startDateIso: addDays(raceMonday, -(refWeeks - 1) * 7) });
  // A runner coming back opens with Rebuild (roadStartFor) — the first week's own shape is that one.
  const { open, dest, f0 } = mainFoundationEnds(athlete, goal, ref, !!(athlete.returningFromInjury || athlete.returningFromBreak));
  // ⚠️ WITHIN ONE STEP OF THE RACE BLOCK'S OPENING, IT CAN BE ENTERED STRAIGHT AWAY — the main track's own week-one rule
  // (1.10x what they run). Measured without this, a 5 km runner at 15 km a week against a 17 km opening (0.88) was handed
  // four weeks of Base and, fourteen weeks out, a shortened race block to tick — where today's plan opens at 15.2 km.
  if (f0 >= 1 / LONG_LIFT_STEP_MAX - 1e-9) return 0;
  const easySteps = Math.ceil(Math.log(1 / f0) / Math.log(LONG_LIFT_STEP_MAX) - 1e-9);
  for (let F = 1; F <= 52; F++) {
    const schedule = foundationSchedule(athlete, goal, F);
    const ladder = quantisedLadder(open, dest, rampFractions(schedule, F), schedule, LONG_LIFT_STEP_MAX);
    const last = Math.max(0, ...ladder);
    // Progressing weeks after the first — the steps the easy ramp is spread over.
    const steps = schedule.filter((w) => !w.isDeload).length - 1;
    // ⚠️ One minute under the limit, as roadFoundationNeed: a rung is not quite what is delivered.
    if (dest <= Math.floor(last * LONG_LIFT_STEP_MAX) - 1 && steps >= easySteps) return F;
  }
  return 52;
}

function mainFoundation(
  athlete: Athlete, goal: Goal, paces: TrainingPaces, ref: { weeks: PlannedWeek[] }, model: IntensityModel,
  kinds: StageKind[], offset: number, rampWeeksAll: number, raceStartMonday: string,
): PlannedWeek[] {
  const fKinds = kinds.slice(offset);
  const F = fKinds.length;
  const fit = FIT_OF.get(ref.weeks);
  // ⚠️ The ROAD's first foundation week, not this plan's (the weeks before the plan began count): stored, so it holds.
  const { open, dest, f0, destQuiet } = mainFoundationEnds(athlete, goal, { weeks: ref.weeks, paces }, kinds[0] === "rebuild");
  const schedule = foundationSchedule(athlete, goal, F, offset);
  const frac = rampFractions(schedule, Math.max(1, Math.round(rampWeeksAll) - offset));
  const ladder = quantisedLadder(open, dest, frac, schedule, LONG_LIFT_STEP_MAX);
  const e1 = fit?.easyStartFrac ?? easyStartFracFor(athlete);
  const vScale = fit?.vScale ?? 1;
  const qRefMin = fit?.qRefMin();
  const returning = !!(athlete.returningFromInjury || athlete.returningFromBreak);
  // ⚠️ ONE QUALITY SESSION A WEEK IN BASE, whatever the hard-days dial says: the dial reaches the race block (where it is
  // held to the balanced plan), and a foundation that reaches for two would be the first place the easy floor broke.
  const a: Athlete = { ...athlete, hardDays: undefined };
  // Counted from the road's FIRST foundation week, the weeks before the plan began included.
  let baseOrd = kinds.slice(0, offset).filter((k) => k === "base").length;
  let rebOrd = kinds.slice(0, offset).filter((k) => k === "rebuild").length;
  const specs = fKinds.map((kind, i) => {
    const sp = schedule[i]!;
    const base = kind === "base";
    const wp: AnnotatedWeek = { phase: "base", isDeload: sp.isDeload, ordinalInPhase: base ? ++baseOrd : ++rebOrd,
      phaseTotal: MAIN_BASE_PHASE_WEEKS };
    const f = frac[i + 1] ?? 1;
    // A lighter week that opens the plan (only where the road was trimmed) has no rung yet; it eases the opening.
    const rung = ladder[i + 1] || open;
    const ctx: WeekContext = {
      athlete: a, goal, paces, returning,
      longMin: longRunMinutes(wp, rung, dest, 1),
      vScale, taperMult: 1,
      // GEOMETRIC, as the long run's ladder: a straight ramp front-loads its growth (geomLerp's own warning).
      easyRamp: e1 * geomLerp(f0, 1, f),
      qRefMin,
      ...(base ? {} : { noQuality: true, easyOnly: true, standInFull: destQuiet }),
    };
    return { weekIndex: offset + i + 1, startDateIso: addDays(raceStartMonday, -(F - i) * 7), wp, ceilMin: dest, ctx, kind };
  });
  const buildOne = (i: number, over?: Partial<WeekContext>): PlannedWeek => {
    const s = specs[i]!;
    return buildWeek(s.weekIndex, s.startDateIso, s.wp, over ? { ...s.ctx, ...over } : s.ctx);
  };
  let weeks = enforceLongRunIsLongest(specs.map((_, i) => buildOne(i)), specs, buildOne);
  let again = false;
  weeks.forEach((w, i) => {
    const d = computeDistribution(w.sessions);
    if (d.totalSeconds > 0 && !honoursModel(d, model) && !specs[i]!.ctx.noQuality) {
      specs[i]!.ctx = { ...specs[i]!.ctx, noQuality: true };
      again = true;
    }
  });
  if (again) weeks = enforceLongRunIsLongest(specs.map((_, i) => buildOne(i)), specs, buildOne);
  return weeks;
}

/**
 * A road's foundation weeks (Rebuild, Base), on the runner's own track — §10 piece 4: lifted out of generateRoadPlan so a
 * road with no race builds exactly the weeks a race road's foundation does. `partialStartIso` (the plan's own start day)
 * cuts a first week that begins mid-week, where the foundation opens the plan.
 */
function roadFoundationWeeks(
  athlete: Athlete, goal: Goal, paces: TrainingPaces, ref: { weeks: PlannedWeek[] }, model: IntensityModel,
  kinds: StageKind[], offset: number, rampWeeksAll: number, raceStartMonday: string, partialStartIso: string | null,
): PlannedWeek[] {
  const fKinds = kinds.slice(offset);
  // §10 piece 3: a regular or competitive runner's foundation is the main track's own weeks, from their stated mileage.
  const mainTrack = athlete.experience !== "beginner" && !athlete.runWalk;
  const foundation = mainTrack
    ? mainFoundation(athlete, goal, paces, ref, model, kinds, offset, rampWeeksAll, raceStartMonday)
    : beginnerFoundation(athlete, goal, paces, ref, kinds, offset, rampWeeksAll, raceStartMonday);
  foundation.forEach((w, i) => {
    const kind = fKinds[i] as "rebuild" | "base";
    w.stage = kind;
    if (!w.isDeload) w.focus = (mainTrack ? MAIN_STAGE_FOCUS : STAGE_FOCUS)[kind];
  });
  if (partialStartIso) applyPartialFirstWeek(foundation, partialStartIso);
  return foundation;
}
/** The beginner track's foundation (B14, pieces 1–2): the habit-builder's Rebuild and Base, from the beginner builder.
 *  §10 piece 4: lifted out of generateRoadPlan unchanged, so a road with no race builds the very same weeks. */
function beginnerFoundation(
  athlete: Athlete, goal: Goal, paces: TrainingPaces, ref: { weeks: PlannedWeek[] },
  kinds: StageKind[], offset: number, rampWeeksAll: number, raceStartMonday: string,
): PlannedWeek[] {
  const fKinds = kinds.slice(offset);
  const F = fKinds.length;
  const { open, dest, destEasy } = foundationEnds(athlete, goal, paces, ref);
  // Deloads every fourth week OF THE ROAD, counted from its first week (the beginner track's own cadence, and a
  // beginner or a returner always keeps them — schedulesRecoveryWeeks).
  const schedule = foundationSchedule(athlete, goal, F, offset);
  const annotated = annotate(schedule);
  const rampEnd = Math.max(1, Math.round(rampWeeksAll) - offset);
  const frac = rampFractions(schedule, rampEnd);
  // ⚠️ ON THE MAIN TRACK'S STEP LIMIT (LONG_LIFT_STEP_MAX, 1.10), NOT THE BEGINNER LADDER'S 1.09. The foundation is
  // the road's way ONTO the main track, and the step that matters most is the one into the race block, which the
  // main track's own ladder takes at 1.10. Measured on the owner's own road (4 Rebuild + 5 Base, two deloads): at
  // 1.09 the foundation stopped at 46 minutes and the race block opened at 51, a 1.109 step across the boundary;
  // at 1.10 it arrives at 50 and the step is 1.02. (1.09 is the beginner track's margin for a guard that measures
  // its minutes in KILOMETRES — the road's guards measure the long run in the minutes it is built in.)
  const ladder = quantisedLadder(open, dest, frac, schedule, LONG_LIFT_STEP_MAX);
  let baseOrd = 0;
  const specs = fKinds.map((kind, i) => {
    const wp = annotated[i]!;
    const weekIndex = i + 1;
    if (kind === "base" && !wp.isDeload) baseOrd++;
    const begQualFrac = kind === "base"
      ? BEG_INTRO_FRAC + (1 - BEG_INTRO_FRAC) * Math.min(1, Math.max(0, Math.max(1, baseOrd) - 1) / (BASE_DOSE_WEEKS - 1))
      : undefined;
    const ctx: WeekContext = {
      athlete: { ...athlete, experience: "beginner", runWalk: false },
      goal, paces,
      // Rebuild: no fast running, whoever the runner is. Base: the gentle beginner quality and the hill sprints.
      returning: kind === "rebuild",
      longMin: dest,
      begFrac: frac[weekIndex] ?? 1,
      // A deload that opens the road (only where it was trimmed) has no rung yet; it derives its own.
      begLongMin: ladder[weekIndex] || undefined,
      easeFromRung: true,
      begQualFrac,
      // The easy runs climb on the same ramp as the long run, from the beginner track's opening to the race
      // block's own first-week length, so the whole week arrives together rather than the long run alone.
      begEasyMin: Math.round(lerp(BEG_EASY_OPEN_MIN, destEasy, frac[weekIndex] ?? 1)),
    };
    return { weekIndex, startDateIso: addDays(raceStartMonday, -(F - i) * 7), wp, ceilMin: dest, ctx, kind };
  });
  const buildOne = (i: number, over?: Partial<WeekContext>): PlannedWeek => {
    const sp = specs[i]!;
    return buildBeginnerWeek(sp.weekIndex, sp.startDateIso, sp.wp, over ? { ...sp.ctx, ...over } : sp.ctx, F + 1, false);
  };
  return enforceLongRunIsLongest(specs.map((_, i) => buildOne(i)), specs, buildOne);
}
/** The walk-run weeks that lead a road (§10 decision 2) — lifted out of generateRoadPlan unchanged (§10 piece 4). */
function roadWalkRunWeeks(
  athlete: Athlete, goal: Goal, paces: TrainingPaces, walkKinds: StageKind[], wDrop: number, F: number,
  raceStartMonday: string, startIso: string,
): PlannedWeek[] {
  const W = walkKinds.length;
  // ⚠️ THE LEVEL IS COUNTED FROM THE ROAD'S FIRST WEEK OF EACH KIND, weeks before the plan began included, and a week
  // past the last level repeats it: so a week more at a checkpoint, or easing back, never changes a week already run.
  const seen = { walkrun1: 0, walkrun2: 0 };
  const wp = annotate([{ phase: "base", isDeload: false }])[0]!;
  const walk: PlannedWeek[] = [];
  walkKinds.forEach((k, j) => {
    const kind = k as "walkrun1" | "walkrun2";
    const levels = WALKRUN_LEVELS[kind];
    const level = levels[Math.min(levels.length - 1, seen[kind]++)]!;
    if (j < wDrop) return;
    const ctx: WeekContext = { athlete: { ...athlete, experience: "beginner", runWalk: true }, goal, paces,
      returning: true, longMin: Math.round(level.long.reduce((a, b) => a + b, 0) / 60), walkRun: level };
    const w = buildBeginnerWeek(j + 1, addDays(raceStartMonday, -(F + W - j) * 7), wp, ctx, 1, true);
    w.stage = kind;
    w.focus = STAGE_FOCUS[kind];
    walk.push(w);
  });
  applyPartialFirstWeek(walk, startIso);
  return walk;
}

/**
 * ⚠️⚠️ pc-days-raceblock — A RUNNING DAY ADDED IN THE RACE BLOCK STARTS SHORT (the owner's yes to the recommendation in
 * notes/plan-profile.md, "Days a week for a habit-builder once the road reaches the race block", 2026-11-20).
 *
 * WHY NOT SIMPLY BUILD THE BLOCK FOR THE NEW DAYS. The main track's block for one day more is a different, bigger week from
 * the first: measured over 672 habit-builders' roads (4 distances × 6 abilities × 3/4 days × comeback × 4 runways × 2 long-run
 * days), the race block's week for a day more was up to 1.55× the week the runner had — and weekly jumps of 20–60% raised
 * early injury in half-marathon trainees (Damsted et al., JOSPT 2019).
 *
 * SO THE NEW DAY IS A SHORT EASY RUN ADDED TO THE WEEK THE RUNNER ALREADY HAD — every other session exactly as it was:
 *   * it JOINS in the first week from the Monday chosen in which a 20-minute run keeps the week within 1.2× the week before
 *     (or a lighter week) — measured, never more than a week's wait — so the day never lands on top of a big step the
 *     plan is already making; and never in the race block's first week, whose step from the foundation is its own;
 *   * it starts at ADDED_DAY_OPEN_MIN (20: the shortest run any plan prescribes) and grows ADDED_DAY_STEP_MIN a week, never
 *     longer than that week's own shortest easy run;
 *   * it sits on the day the plan for the new days runs on (so nothing moves when it is fully in), and sits out a B-race
 *     fortnight;
 *   * from the first week the full plan for the new days is no bigger than the week with the short run — or the week after
 *     the run has reached its full length — the block IS the full plan for the new days (race week always is).
 * Measured over the same roads, the day joining the week after the race block began: the day alone adds at most 17% to a
 * week; no step through the phase-in is bigger than the plan's own biggest step (1.30 both), and there are fewer steps over
 * 1.2 than the plan makes by itself (94 against 186 of 6,452); fully in within four weeks.
 *
 * ⚠️ A WEEK ALREADY RUN NEVER CHANGES: weeks before the Monday chosen are the block as it was (generateRoadPlan builds
 * everything before it for the days the runner had), and every week's choice reads only the two blocks and the weeks
 * before it.
 */
export const ADDED_DAY_OPEN_MIN = 20;
export const ADDED_DAY_STEP_MIN = 5;
/** The most the week the new day joins may be over the week before it (Damsted et al., JOSPT 2019: 20–60% raised injury). */
export const ADDED_DAY_RISE_MAX = 1.2;
const RUN_SESSION_TYPES = new Set<SessionType>(["easy", "long", "recovery", "threshold", "vo2", "strides", "race-specific", "race"]);
const weekRunMin = (w: PlannedWeek) =>
  w.sessions.filter((s) => RUN_SESSION_TYPES.has(s.type) && s.type !== "race").reduce((m, s) => m + s.estimatedDurationSeconds / 60, 0);
/** Only a chain the runner could have made counts: one day at a time, in date order, ending at their answer. */
function daysAddedChain(athlete: Athlete, road: Road | undefined): DayAdded[] {
  const raw = road?.daysAdded;
  if (!Array.isArray(raw) || !raw.length || youthLimitsFor(athlete.age)) return [];
  const list = raw.filter((a) => a && typeof a.fromIso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.fromIso) &&
    Number.isInteger(a.from) && a.to === a.from + 1 && a.from >= 1)
    .map((a) => ({ fromIso: addDays(a.fromIso, -dayOfWeekMondayZero(a.fromIso)), from: a.from, to: a.to }))
    .sort((a, b) => (a.fromIso < b.fromIso ? -1 : a.fromIso > b.fromIso ? 1 : 0));
  if (list.length !== raw.length) return [];
  for (let i = 1; i < list.length; i++) if (list[i]!.from !== list[i - 1]!.to || list[i]!.fromIso === list[i - 1]!.fromIso) return [];
  return list[list.length - 1]!.to === athlete.daysPerWeek ? list : [];
}
/** The old week with the new day's short easy run added, on the day the plan for the new days runs — or null, no such day. */
function withNewDayRun(o: PlannedWeek, n: PlannedWeek, minutes: number, paces: TrainingPaces): PlannedWeek | null {
  const ran = new Set(o.sessions.filter((s) => RUN_SESSION_TYPES.has(s.type)).map((s) => s.dayOfWeek));
  const day = n.sessions.filter((s) => RUN_SESSION_TYPES.has(s.type)).map((s) => s.dayOfWeek).sort((a, b) => a - b).find((d) => !ran.has(d));
  if (day == null) return null;
  const c = easyRun(paces, minutes, false);
  const run: Session = {
    ...c,
    description: "Your new running day. It starts as a short easy run and grows a little each week until it is a full run. " +
      "Keep it conversational the whole way.",
    newDay: true,
    id: sessionIdFor(o.startDateIso, day, c.type),
    dayOfWeek: day,
    source: "generated",
  };
  const sessions = o.sessions.filter((s) => !(s.dayOfWeek === day && s.type === "rest")).concat([run])
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  return {
    ...o,
    sessions,
    plannedDistanceMeters: Math.round(sessions.reduce((m, s) => m + sessionVolumeMeters(s), 0)),
    qualitySessionCount: countQuality(sessions),
  };
}
/** The race block with each day added phased in from its Monday (see the note above). `weeksAt(d)`: the block for d days. */
function phaseInAddedDays(first: PlannedWeek[], added: DayAdded[], weeksAt: (days: number) => PlannedWeek[], paces: TrainingPaces): PlannedWeek[] {
  let cur = first;
  for (const a of added) {
    const next = weeksAt(a.to);
    const out: PlannedWeek[] = [];
    let started = false, full = false, capped = false, k = 0;
    cur.forEach((o, i) => {
      const n = next[i] ?? o;
      if (addDays(o.startDateIso, -dayOfWeekMondayZero(o.startDateIso)) < a.fromIso) { out.push(o); return; }
      // Race week, and every week once the day is fully in: the full plan for the new days.
      if (full || i === cur.length - 1) { full = true; out.push(n); return; }
      // A B-race fortnight keeps the week it was shaped as; the new day waits.
      if (o.secondaryRace || o.sessions.some((s) => s.type === "race")) { out.push(o); return; }
      // ⚠️ NEVER IN THE RACE BLOCK'S FIRST WEEK: its step from the foundation (Base's fartlek becoming a threshold session) is
      // the race block's own, and one change a week is the rule — so the day joins in the second week at the earliest.
      if (!started && i === 0) { out.push(o); return; }
      const om = weekRunMin(o);
      const prev = weekRunMin(out[out.length - 1]!);
      if (!started) {
        if (!o.isDeload && prev > 0 && om + ADDED_DAY_OPEN_MIN > prev * ADDED_DAY_RISE_MAX) { out.push(o); return; }
        started = true;
      }
      const easy = o.sessions.filter((s) => AEROBIC_RUN_TYPES.has(s.type)).map((s) => s.estimatedDurationSeconds / 60);
      const cap = easy.length ? Math.max(ADDED_DAY_OPEN_MIN, Math.min(...easy)) : ADDED_DAY_OPEN_MIN;
      const want = Math.min(ADDED_DAY_OPEN_MIN + ADDED_DAY_STEP_MIN * k, cap);
      if (capped || weekRunMin(n) <= om + want) { full = true; out.push(n); return; }
      let h = withNewDayRun(o, n, Math.round(want), paces);
      // ⚠️ THE JOINING WEEK HOLDS ITS 1.2× IN THE MINUTES IT DELIVERS (2026-12-01). The start check above adds exactly
      // ADDED_DAY_OPEN_MIN, but the run is set by distance, rounded to 100 m, so "20 minutes" can come out at 20.8 — and on
      // 16 of 672 habit-builders' roads a week sitting on the line tipped over: 127 -> 153 minutes against 152.4, once the
      // speed-work changes moved those weeks by a minute (test/road-days-added.test.ts). There, and only there, the first
      // run steps down a minute at a time until the week holds: a limit holds in the units the plan is delivered in
      // (the long-run lift clamp's lesson). Everywhere else the new day still opens at twenty minutes.
      for (let m = Math.round(want) - 1; h && k === 0 && !o.isDeload && prev > 0 && m >= ADDED_DAY_OPEN_MIN - 3
        && weekRunMin(h) > prev * ADDED_DAY_RISE_MAX + 1e-9; m--) h = withNewDayRun(o, n, m, paces);
      if (!h) { full = true; out.push(n); return; }
      out.push(h);
      // ⚠️ COMPARED BEFORE ROUNDING: rounded, a 27.4-minute cap gave a 27-minute run that never "reached" it, and the
      // owner's phase-in ran seven weeks instead of handing over after its lighter week.
      if (want >= cap) capped = true;
      k++;
    });
    cur = out;
  }
  return cur;
}
function generateRoadPlan(athlete: Athlete, goal: Goal, options: GenerateOptions): ReturnType<typeof generatePlanCore> {
  const { road, ...rest } = options;
  const stages = (road?.stages ?? [])
    .map((st) => ({ kind: st.kind, weeks: Math.max(0, Math.floor(Number(st.weeks) || 0)) }))
    .filter((st) => st.weeks > 0 && ROAD_KINDS.has(st.kind));
  // §10 piece 4: a road with no race is laid FORWARD from its first Monday (generateNoRaceRoadPlan).
  if (road?.noRace) return generateNoRaceRoadPlan(athlete, goal, rest, road, stages);
  const raceAt = stages.findIndex((st) => st.kind === "race");
  // A road without a race block is not one this engine builds: the plan it would otherwise have been.
  if (raceAt < 0) return generatePlan(athlete, goal, rest);
  const startIso = rest.startDateIso ?? goal.startDateIso ?? isoToday();
  const raceMonday = addDays(goal.raceDateIso, -dayOfWeekMondayZero(goal.raceDateIso));
  const startWeekMonday = addDays(startIso, -dayOfWeekMondayZero(startIso));
  const totalWeeks = Math.max(0, weeksBetween(startWeekMonday, raceMonday) + 1);
  // ⚠️⚠️ pc-days-raceblock — A DAY ADDED IN THE RACE BLOCK CHANGES NOTHING BEFORE ITS MONDAY. Everything before the first day
  // added — the foundation, its destination and the race block's earlier weeks — is built for the days the runner had then
  // (`was`), so no week already run changes when they add one. From that Monday the day is phased in (`phaseInAddedDays`).
  // Measured before this: the owner's road built for 5 days instead of 4 moved a Base week's easy run 5.5 → 5.7 km, because
  // the foundation is aimed at the race block's first week, which a day more reshapes.
  const added = daysAddedChain(athlete, road);
  const was: Athlete = added.length ? { ...athlete, daysPerWeek: added[0]!.from } : athlete;
  const raceTrack = raceTrackAthlete(was);
  // ⚠️⚠️ §10 PIECE 3 — CONSECUTIVE RACE ENTRIES ARE ONE RACE BLOCK. The app cuts the race block into blocks of four weeks,
  // each ending in a checkpoint (raceBlockSplit, src/plan/road.ts), exactly as Base is cut; to this engine they are one
  // block laid back from race day, so the plan is byte for byte the block it was uncut.
  const raceStored = stages.slice(raceAt).filter((st) => st.kind === "race").reduce((n, st) => n + st.weeks, 0);
  // The race block: never longer than the runway, never shorter than the engine's own shortest block.
  const raceWeeks = Math.max(1, Math.min(totalWeeks, Math.max(MIN_RACE_BLOCK_WEEKS, raceStored)));
  // The foundation, one stage kind per calendar week in road order. Where the road reaches back before the plan's
  // first week, what does not fit is its EARLIEST weeks (they would be before the runner began).
  // ⚠️ §10: WALK-RUN WEEKS LEAD THE ROAD (W of them) and are built from their own levels below; the Rebuild/Base weeks
  // after them are built exactly as on a road that starts at Rebuild — their ramp, lighter weeks and dose counted from
  // the first Rebuild/Base week — so a runner who came through walk-run gets the habit-builder's own Rebuild. A walk-run
  // week after a week of running is not a road this engine builds, and is left out.
  const all = stages.slice(0, raceAt).flatMap((st) => Array.from({ length: st.weeks }, () => st.kind));
  let W = 0;
  while (W < all.length && isWalkRun(all[W]!)) W++;
  const kinds = all.slice(W).filter((k) => !isWalkRun(k));
  const room = Math.max(0, totalWeeks - raceWeeks);
  const offsetAll = Math.max(0, W + kinds.length - room);
  const wDrop = Math.min(W, offsetAll);
  const offset = offsetAll - wDrop;
  const fKinds = kinds.slice(offset);
  const F = fKinds.length;
  const Wk = W - wDrop;
  const raceStartMonday = addDays(raceMonday, -(raceWeeks - 1) * 7);
  // A race block that is the whole runway starts on the runner's own start day, partial first week and all.
  const raceStartIso = F + Wk === 0 && raceWeeks >= totalWeeks ? startIso : raceStartMonday;
  const raceBlock = generatePlan(raceTrack, goal, { ...rest, startDateIso: raceStartIso });
  const weeksOut: PlannedWeek[] = [];

  if (F > 0) {
    const paces = raceBlock.paces;
    // ⚠️ THE DESTINATION IS A RACE BLOCK OF THE BOOK'S LENGTH, NOT THIS ONE. A race block shortened later (a week more
    // in Base, carried into it) opens on the same week as the full one for a runner with no stated mileage, but its
    // quality reference can move a minute — and the destination must not, or the weeks already run would.
    // §10 piece 3: or of the length a main-track road laid its race block at (Road.destWeeks, stored) — for a runner who
    // states a mileage, the volume fit opens a race block of another length on another week (measured: a returning
    // half-marathoner's 18-week block opened its long run 61 → 86 minutes against the book's 16-week one).
    const refWeeks = Math.max(MIN_RACE_BLOCK_WEEKS, Math.round(road?.destWeeks ?? RACE_BLOCK_WEEKS[goal.distance]));
    const ref = raceWeeks === refWeeks && raceStartIso === raceStartMonday && !rest.secondaryRace
      ? raceBlock
      : generatePlan(raceTrack, goal, { ...rest, secondaryRace: undefined, startDateIso: addDays(raceMonday, -(refWeeks - 1) * 7) });
    weeksOut.push(...roadFoundationWeeks(was, goal, paces, ref, raceBlock.intensityModel, kinds, offset,
      road?.rampWeeks ?? kinds.length, raceStartMonday, Wk === 0 ? startIso : null));
  }
  if (Wk > 0) weeksOut.unshift(...roadWalkRunWeeks(was, goal, raceBlock.paces, all.slice(0, W), wDrop, F, raceStartMonday, startIso));
  // pc-days-raceblock: the race block as the runner's days now make it — each day added phased in from its Monday. The
  // block for each day count is generatePlan itself (the same call as above), so once a day is fully in, the weeks ARE
  // today's main-track block for that many days.
  let last = raceBlock;
  let blockWeeks = raceBlock.weeks;
  if (added.length) {
    const blocks = new Map<number, ReturnType<typeof generatePlanCore>>([[was.daysPerWeek, raceBlock]]);
    const at = (days: number) => {
      if (!blocks.has(days)) blocks.set(days, generatePlan(raceTrackAthlete({ ...athlete, daysPerWeek: days }), goal, { ...rest, startDateIso: raceStartIso }));
      return blocks.get(days)!;
    };
    blockWeeks = phaseInAddedDays(raceBlock.weeks, added, (d) => at(d).weeks, raceBlock.paces);
    last = at(athlete.daysPerWeek);
  }
  blockWeeks.forEach((w) => { w.stage = "race"; });
  weeksOut.push(...blockWeeks);
  // Every week numbered in road order (as before when the road starts at Rebuild: the foundation 1…F, the race block on).
  weeksOut.forEach((w, i) => { w.index = i + 1; });
  // ⚠️⚠️ 2026-12-03 — A B-RACE ANYWHERE ON THE ROAD, NOT ONLY IN ITS RACE BLOCK. The race block above is asked to place it,
  // but its window is its own (from ITS week 2), so a race in Base — or in the race block's first week — was dropped
  // without a word while the app, reading the whole road's window, offered that day and said "is in your plan": the
  // owner's parkrun on a Base Saturday showed as a rest day. Asked again here of the whole road, by the same builder
  // and the same window the app reads (secondaryRaceWindow over these weeks). A race the block already placed is left
  // exactly as it was.
  const sr = rest.secondaryRace;
  // 2026-12-04: or, in a Rebuild week, as an easy run (applyEasyRace, inside applySecondaryRace).
  if (sr && !weeksOut.some((w) => w.secondaryRace?.role === "race" || w.secondaryRace?.role === "easy")) {
    applySecondaryRace(weeksOut, goal, raceBlock.paces, sr, runDayAllowed(athlete));
  }

  // The road, as delivered: consecutive weeks of one stage are one leg of it.
  const legs: Array<{ kind: StageKind; weeks: number }> = [];
  for (const w of weeksOut) {
    const last = legs[legs.length - 1];
    if (last && last.kind === w.stage) last.weeks++;
    else legs.push({ kind: w.stage!, weeks: 1 });
  }
  const notes = [
    `Your road to race day: ${legs.map((l) => `${l.weeks} week${l.weeks === 1 ? "" : "s"} ${STAGE_LABEL[l.kind]}`).join(" → ")}.`,
    ...last.notes,
  ];
  const gap = totalWeeks - weeksOut.length;
  if (gap > 1) {
    notes.splice(1, 0, `You have ~${gap} weeks before your road begins (${weeksOut[0]?.startDateIso ?? ""}). Use them to ` +
      "build easy-running consistency and a weekly long run — consistency is the biggest driver of improvement.");
  }
  return {
    goal,
    athlete,
    createdAtIso: raceBlock.createdAtIso,
    intensityModel: last.intensityModel,
    paces: raceBlock.paces,
    totalWeeks,
    weeks: weeksOut,
    notes,
  };
}

/**
 * ⚠️⚠️ §10 PIECE 4 — A GOAL WITHOUT A RACE: ROLLING BLOCKS (STAGES.md §10 decision 4; the owner, 2026-11-19: "yes, all your
 * picks" — no target; the block you are in plus the next; hold once race-ready).
 *
 * THE SAME WEEKS AS A RACE ROAD'S FOUNDATION, LAID FORWARD. The stages are laid from the road's own first Monday
 * (`road.fromIso`), one kind per calendar week, by the very builders a race road's foundation uses (roadWalkRunWeeks,
 * roadFoundationWeeks) — so a habit-builder with no race gets the habit-builder's own Rebuild and Base, and a regular
 * runner the main track's own Base from their stated mileage. NO RACE BLOCK IS BUILT: the plan ends where the stages do,
 * and the app lays out the next block as each checkpoint comes (effectiveRoad), the block in hand plus the next.
 *
 * ⚠️ CLIMB, THEN HOLD (decision 4, the owner's A). The foundation is aimed, as on a race road, at the first week of a race
 * block of the book's length for the runner's distance — "race-ready" for it — on the ramp stored when the road was made
 * (`rampWeeks`). Past the ramp every week holds there: the sessions still rotate, and the paces follow each test.
 *
 * ⚠️⚠️ NOTHING ALREADY LAID OUT CHANGES WHEN A BLOCK IS ADDED. Every input a week reads is counted from the road's first
 * week (its lighter week, its ramp position, its Base dose — the builders' own rule), and the destination is a race
 * block anchored on the road's FIRST MONDAY — never on the end of the weeks laid out, which moves on every block. So the
 * weeks are the same whether the road reaches four weeks ahead or forty (test/road-norace.test.ts).
 *
 * `goal.raceDateIso` is only the end of the weeks laid out (the app's horizon). Weeks of the road before the plan's first
 * week are counted and left out, as on a race road.
 */
function generateNoRaceRoadPlan(
  athlete: Athlete, goal: Goal, rest: Omit<GenerateOptions, "road">, road: Road, stagesIn: RoadStage[],
): ReturnType<typeof generatePlanCore> {
  // ⚠️ 12–17: NEVER. A young runner's limits are applied by the race plan's own builder (generatePlanCore), which the
  // foundation builders do not repeat — and the app offers a plan without a race to adults only (roadStartFor).
  if (youthLimitsFor(athlete.age)) throw new Error("A plan without a race is for adults: a 12-17 runner's plan is built for a race.");
  const stages = stagesIn.filter((st) => st.kind !== "race");
  if (!stages.length) throw new Error("A road with no race needs at least one stage.");
  const startIso = rest.startDateIso ?? goal.startDateIso ?? isoToday();
  const startWeekMonday = addDays(startIso, -dayOfWeekMondayZero(startIso));
  const roadMonday = road.fromIso ? addDays(road.fromIso, -dayOfWeekMondayZero(road.fromIso)) : startWeekMonday;
  const raceTrack = raceTrackAthlete(athlete);
  const all = stages.flatMap((st) => Array.from({ length: st.weeks }, () => st.kind));
  let W = 0;
  while (W < all.length && isWalkRun(all[W]!)) W++;
  // As on a race road: a walk-run week after a week of running is not a road this engine builds, and is left out.
  const kinds = all.slice(W).filter((k) => !isWalkRun(k));
  // ⚠️⚠️ THE FOUNDATION IS BUILT AT LEAST AS FAR AS ITS RAMP, AND ONLY THE WEEKS LAID OUT ARE KEPT. rampFractions ends a
  // ramp at the last week it is given when that comes first — a race road always gives it every foundation week, but a
  // road laid out a block at a time does not, and measured without this the climb was squeezed into the weeks laid out:
  // a habit-builder's week 11 changed when the road reached its next block. Base weeks past the end (never kept) give
  // the ramp its full length; nothing is read from them (every builder walks forward), so they change nothing laid out.
  const ramp = Math.max(0, Math.round(road.rampWeeks ?? kinds.length));
  const built: StageKind[] = kinds.length < ramp ? [...kinds, ...Array<StageKind>(ramp - kinds.length).fill("base")] : kinds;
  // Weeks of the road before the plan's first week are counted (the lighter weeks, the dose, the walk-run levels) and not
  // laid out. As on a race road, the ramp then opens again from the plan's first week: those weeks were not run.
  const before = Math.max(0, weeksBetween(roadMonday, startWeekMonday));
  const wDrop = Math.min(W, before);
  const offset = Math.min(kinds.length, before - wDrop);
  const F = kinds.length - offset;
  const FB = built.length - offset;
  const Wk = W - wDrop;
  // The Monday after the last week built: every week is dated back from it, exactly as a race road dates its foundation
  // back from the race block's first Monday.
  const raceStartMonday = addDays(roadMonday, (W + built.length) * 7);
  // THE DESTINATION — a race block of the book's length (or of road.destWeeks), anchored on the road's first Monday.
  const refWeeks = Math.max(MIN_RACE_BLOCK_WEEKS, Math.round(road.destWeeks ?? RACE_BLOCK_WEEKS[goal.distance]));
  const refGoal: Goal = { ...goal, raceDateIso: addDays(roadMonday, (refWeeks - 1) * 7 + 6), startDateIso: roadMonday };
  const ref = generatePlan(raceTrack, refGoal, { ...rest, secondaryRace: undefined, startDateIso: roadMonday });
  const weeksOut: PlannedWeek[] = [];
  if (F > 0) {
    weeksOut.push(...roadFoundationWeeks(athlete, refGoal, ref.paces, ref, ref.intensityModel, built, offset,
      ramp, raceStartMonday, Wk === 0 ? startIso : null).slice(0, F));
  }
  if (Wk > 0) weeksOut.unshift(...roadWalkRunWeeks(athlete, refGoal, ref.paces, all.slice(0, W), wDrop, FB, raceStartMonday, startIso));
  // ⚠️ NEVER A PLAN WITH NO WEEKS (the independent review, 2026-11-19): a road that ends before the plan starts used to come
  // back as an empty plan, which the app adopted and then could not draw (Today read week 0's sessions at every launch).
  // The app lays the road out past the plan's start (noRaceRoadNow); this refuses the case rather than return nothing.
  if (!weeksOut.length) throw new Error("A road with no race laid out no week from the plan's start: it must reach past it.");
  weeksOut.forEach((w, i) => { w.index = i + 1; });
  const legs: Array<{ kind: StageKind; weeks: number }> = [];
  for (const w of weeksOut) {
    const last = legs[legs.length - 1];
    if (last && last.kind === w.stage) last.weeks++;
    else legs.push({ kind: w.stage!, weeks: 1 });
  }
  const notes = [
    `Your road so far: ${legs.map((l) => `${l.weeks} week${l.weeks === 1 ? "" : "s"} ${STAGE_LABEL[l.kind]}`).join(" → ")}. ` +
      "With no race, the next block is laid out as each one ends.",
  ];
  return {
    goal,
    athlete,
    createdAtIso: ref.createdAtIso,
    intensityModel: ref.intensityModel,
    paces: ref.paces,
    totalWeeks: weeksOut.length,
    weeks: weeksOut,
    notes,
  };
}

function generatePlanCore(
  athlete: Athlete,
  goal: Goal,
  options: GenerateOptions = {},
): {
  goal: Goal;
  athlete: Athlete;
  createdAtIso: string;
  intensityModel: IntensityModel;
  paces: TrainingPaces;
  totalWeeks: number;
  weeks: PlannedWeek[];
  notes: string[];
} {
  const startIso = options.startDateIso ?? goal.startDateIso ?? isoToday();
  const raceMonday = addDays(goal.raceDateIso, -dayOfWeekMondayZero(goal.raceDateIso));
  // Count calendar weeks inclusive of the start week and the race week, so week 1 aligns to the
  // Monday of the athlete's start week (its earlier days are trimmed later for a mid-week start).
  const startWeekMonday = addDays(startIso, -dayOfWeekMondayZero(startIso));
  const totalWeeks = Math.max(0, weeksBetween(startWeekMonday, raceMonday) + 1);
  // ⚠️ The beginner flag reaches the block length because the beginner ramp — not the race — decides
  // how many weeks it needs. See MAX_STRUCTURED_WEEKS_BEGINNER.
  const structuredWeeks = structuredWeekCount(
    totalWeeks,
    goal.distance,
    athlete.experience === "beginner",
  );

  // ⚠️ BOTH kinds of comeback are DETRAINED, so both get the conservative build and the withheld hill
  // sprints. Only the feasibility CEILING distinguishes them: being injured limits what you can load,
  // being merely out of practice does not. Reading only the injury flag here would have quietly
  // stripped that conservatism from everyone who answered "after time off" once the question split.
  const returning = (athlete.returningFromInjury ?? false) || (athlete.returningFromBreak ?? false);
  const model = options.intensityModel ?? chooseModel(athlete);
  const paces = withHrZones(deriveTrainingPaces(athlete.recent, goal), athlete);
  // If the athlete has done a 1 km time trial, anchor VO₂/interval pace to their MAS — a direct,
  // test-based target rather than one projected from their race pace.
  if (athlete.oneKmTrialSeconds && athlete.oneKmTrialSeconds > 0) {
    // Reconciled, not replaced: a poor trial must not hand someone "intervals" slower than their
    // own threshold pace. See reconcileVo2.
    paces.vo2 = reconcileVo2(paces, masVo2Range(computeMas(athlete.oneKmTrialSeconds).masMps));
  }
  const schedule = annotate(
    phaseSchedule(structuredWeeks, goal.distance, returning, schedulesRecoveryWeeks(athlete, goal)),
  );
  // ⚠️⚠️ THE GOAL PACE BUILDS (owner, 2026-12-01): each week's race-pace work is at `goalRaceForWeek` — from the pace
  // today's fitness predicts toward the goal, which it reaches GOAL_PACE_FULL_WEEKS before the race. ONLY THE RACE-PACE
  // BAND MOVES: every other gear is the runner's fitness and stays one set for the block, and the race itself
  // (`applyRaceDay`) and the plan's own `paces.goalRace` stay the goal. A week whose band is the goal's gets the very
  // same `paces` object, so a goal no quicker than today's fitness builds exactly the plan it always did.
  const week1Monday = addDays(raceMonday, -(structuredWeeks - 1) * 7);
  const fromWeek = options.fitnessAsOfIso
    ? Math.min(structuredWeeks, Math.max(1, Math.floor(daysBetween(week1Monday, options.fitnessAsOfIso) / 7) + 1))
    : 1;
  const pacesForWeek = (weekIndex: number): TrainingPaces => {
    if (!(goal.targetTimeSeconds > 0)) return paces;
    const goalRace = goalRaceForWeek({ recent: athlete.recent, goal, weeklyKm: athlete.weeklyVolumeKmCurrent,
      week: weekIndex, fromWeek, raceWeek: structuredWeeks });
    return goalRace.minSecPerKm === paces.goalRace.minSecPerKm && goalRace.maxSecPerKm === paces.goalRace.maxSecPerKm
      ? paces : { ...paces, goalRace };
  };
  // The marathon-pace long runs (owner, 2026-12-01): which weeks, and each one's share of its week.
  const mpShares = marathonPaceWeeks(schedule, athlete, goal);

  const targetPeakKm = targetPeakWeeklyKm(athlete);
  const nonTaperCount = schedule.filter((s) => s.phase !== "taper").length;
  // Where the easy-run ramp arrives at full length: the first peak week, or the last non-taper week on
  // a runway too short to have a peak phase at all. See `easyRampFor`.
  const firstPeakIdx = schedule.findIndex((s) => s.phase === "peak");
  const easyRampEndWeek = firstPeakIdx >= 0 ? firstPeakIdx + 1 : nonTaperCount;
  // ⚠️ THREE RAMPS, THREE ENDPOINTS, ONE DEFINITION OF WHICH WEEKS COUNT. See `rampFractions`.
  const easyFrac = rampFractions(schedule, easyRampEndWeek);
  const longFrac = rampFractions(schedule, nonTaperCount);
  const taper = taperFor(goal.distance);

  // Complete beginners get a gentler, purpose-built progression (run–walk or short easy running,
  // general strength, no intervals) rather than the standard threshold/VO2 structure.
  const beginner = athlete.experience === "beginner";
  const runWalk = athlete.runWalk ?? false;

  // The distance floor in MINUTES for this runner: how long their own easy pace takes to cover the
  // endpoint distance their event and ability call for. Computed once — the paces never change.
  const easySecPerKm = (paces.easy.minSecPerKm + paces.easy.maxSecPerKm) / 2;
  const minutesFor = (km: number) => Math.round((km * easySecPerKm) / 60);
  const abilityKey = athlete.experience === "competitive" ? "competitive" : "recreational";
  /**
   * The 12-17 ceilings, or null for an adult. UK Athletics' competition rule (TR3 S4) -- see
   * `src/domain/youth.ts` and YOUTH.md. Resolved once, here, because every length decision below has
   * to respect it and a second resolution is a second answer.
   *
   * WARNING: NULL FOR EVERY ADULT AND FOR AN UNANSWERED AGE, so `youthLongCapMin` is Infinity and
   * every Math.min below is the identity. That is what makes this byte-identical for every plan this
   * engine has ever built, and the audits prove it rather than this comment asserting it.
   */
  const youth = youthLimitsFor(athlete.age);
  const youthLongCapMin = youth ? minutesFor(youth.maxSessionKm) : Infinity;
  /**
   * WARNING: THE ADULT DISTANCE FLOOR DOES NOT APPLY TO A 12-17 RUNNER AT ALL, and merely capping it
   * at the ceiling was measured to be not enough. LONG_FLOOR_KM is an EVENT endpoint -- 12-16 km for
   * a 10k, 16-20 for a half -- applied as a floor under peakLong so a slow adult still builds toward
   * their race. Capped at the youth ceiling it becomes a floor EQUAL to the ceiling: at 15 the 10k
   * floor is 12 km and the ceiling is 12 km, so the long run was pinned at exactly 12 and the volume
   * fit could not shrink it by a metre. Measured, that alone left a 15-year-old's week at 28.6 km
   * against a 24 km limit with no lever able to move it.
   *
   * WARNING: THE RAMP STILL CLIMBS -- this removes a FLOOR, not the progression. The long run still
   * grows week on week toward `peakLong`; what it no longer does is refuse to go below an adult
   * event's endpoint. A youth runner's long run answers their own ceiling, not the race's.
   */
  const longFloorMin = youth ? 0 : minutesFor(LONG_FLOOR_KM[goal.distance][abilityKey]);
  // The beginner track's own endpoint, on the same easy-pace conversion.
  const beginnerLongPeakMin = Math.min(
    BEGINNER_LONG_CEILING_MIN,
    minutesFor(BEGINNER_LONG_KM[goal.distance]),
    // WARNING: AND THE YOUTH CEILING -- WHICH IS DEFENSIVE TODAY, AND SAYING SO IS THE POINT. The
    // beginner track builds its own ladder from this endpoint rather than through longCapMin below,
    // so a cap applied only to the main track would leave it unguarded. But measured with this line
    // removed, a beginner's longest long run is 5.0 km at every age from 12 to 15 -- BEGINNER_LONG_KM
    // is already under every youth ceiling for every goal Y1 offers that age, so it never binds.
    // It is kept because the two tables are independent: the day BEGINNER_LONG_KM grows, or a goal is
    // offered younger, this is the only thing standing between a beginner and an over-ceiling long run.
    // Re-broken and watched NOT failing, which is why it is recorded rather than claimed as guarded.
    youthLongCapMin,
  );
  // The last week that actually trains hard — where the beginner ramp should arrive.
  const lastHardWeek = schedule.reduce(
    (acc, wp, i) => (wp.phase !== "taper" && !wp.isDeload ? i + 1 : acc),
    1,
  );
  // ⚠️ The beginner ramp's endpoint is `lastHardWeek` — the last week that is neither taper nor
  // deload — for the reason recorded in `buildBeginnerWeek`. It now shares `rampFractions` with the
  // other two so a deload cannot advance it either; measured, the calendar-week version breached the
  // 1.10 single-session guardrail at every post-deload week once the block was capped.
  const begFrac = rampFractions(schedule, lastHardWeek);
  // ⚠️ QUANTISED ONCE, ACROSS THE PLAN. Whole-minute rounding on a beginner's short runs breaches the
  // 1.10 single-session guardrail by itself once the block is capped — see `quantisedLadder`.
  const begLadder = quantisedLadder(
    beginnerOpenMin(beginnerLongPeakMin),
    beginnerLongPeakMin,
    begFrac,
    schedule,
    BEG_LONG_STEP_MAX,
  );
  // WARNING: FOLDED IN HERE RATHER THAN CHECKED AFTERWARDS, so the plan is BUILT correctly rather
  // than repaired. enforceLongRunIsLongest then trims every easy run down to the long run it finds,
  // so capping the long run caps the whole aerobic week without a second clamp.
  const longCapMin = Math.min(minutesFor(LONG_CAP_KM[goal.distance][abilityKey]), youthLongCapMin);

  const buildAll = (vScale: number, qRefMin?: number): PlannedWeek[] => {
    // ⚠️ THE LONG RUN GROWS WITH MILEAGE BUT IS NEVER CUT BY IT — note the `Math.max(1, vScale)`,
    // which makes the scaling deliberately one-way. The long run answers the RACE, not the week: a
    // runner doing 25 km/week still has to build toward a 17 km long run before a half marathon, and
    // that progression IS the plan. What a smaller week should give up is easy filler and hard days.
    //
    // Letting vScale cut it was measured as destructive, because vScale reaches only the long run and
    // the easy runs — the easy runs stop at 20 minutes and quality never moves at all, so past a
    // modest shrink EVERY further unit came out of the long run alone. A marathon runner stating
    // 30 km/week got a longest run of 10.3 km (22.6 km unstated); a half-marathoner 8.8 km for a
    // 21.1 km race; and in 48 of 144 realistic profiles the "long run" ended up SHORTER than a
    // midweek workout in the same week — precisely the incoherence that made an earlier attempt
    // abandon down-scaling altogether. The intensity guard below cannot catch any of it: a shorter
    // long run removes easy minutes proportionally, so the RATIO stays healthy while the structure
    // falls apart. Measured with this rule, long-run size is identical to not scaling down at all
    // (mean longest-long/race-distance 1.20 either way; inversions 14.3% vs 14.4%), and week-one
    // anchoring still rises from 66% to 79% of profiles.
    // ⚠️ ORDER MATTERS. Cap the VOLUME-driven length first, then let the distance floor lift it, then
    // apply the absolute cap. Taking the floor before the volume cap would let a high-mileage runner
    // ride the higher ceiling and collect a four-hour long run they have not earned.
    const volumeDriven = Math.min(
      LONG_CEILING_MIN[goal.distance],
      Math.round(PEAK_LONG_MIN[goal.distance] * Math.max(1, vScale)),
    );
    // The distance cap is applied last but must never fight the floor — if a runner is slow enough
    // that the floor alone exceeds the cap in minutes, the floor wins and the absolute time ceiling
    // is what holds them. (Cap > floor by construction: every band's upper edge exceeds its lower.)
    const naturalPeakLong = Math.min(
      LONG_ABS_CEILING_MIN[goal.distance],
      Math.max(longFloorMin, Math.min(longCapMin, Math.max(longFloorMin, volumeDriven))),
    );
    // ⚠️ B8 — THE LONGEST-RUN DIAL caps where the long run is going, never below the distance the race needs (the
    // floor every long run is lifted to): a runner can choose a shorter peak, not an inadequate one. Not for a young
    // runner, whose long run already answers their own ceiling (and whose floor is zero).
    // ⚠️ AND NEVER ABOVE THE PLAN'S OWN PEAK: where the race's floor sits over the absolute ceiling, the natural peak
    // is the ceiling, and lifting a cap to the floor first would make the long run LONGER (146 against 145, measured).
    const peakLong = athlete.longRunMaxMinutes && athlete.longRunMaxMinutes > 0 && !youth
      ? Math.min(naturalPeakLong, Math.max(longFloorMin, Math.round(athlete.longRunMaxMinutes)))
      : naturalPeakLong;
    const startLong = Math.round(peakLong * (returning ? 0.42 : 0.55));
    // ⚠️ THE MAIN TRACK'S LONG-RUN LADDER — quantised and GEOMETRIC, for the two reasons recorded on
    // `longRunMinutes`. It lives here rather than beside `begFrac` because `startLong` and `peakLong`
    // are solved by the volume fixed point and change on every pass of it.
    const longLadder = quantisedLadder(startLong, peakLong, longFrac, schedule, LONG_LIFT_STEP_MAX);
    // ⚠️ THE PEAK THE LADDER ACTUALLY REACHES, which the taper cuts from. See `longRunMinutes`.
    const builtPeakLong = Math.max(startLong, ...longLadder);
    // Every week's build inputs, resolved once. The post-condition below has to be able to REBUILD a
    // week with a longer long run, and it must do so through the same one definition of how a week is
    // assembled — a second assembly path is how this file's history records two builders drifting
    // apart (the strides fix that landed in one of them and not the other).
    const specs = schedule.map((wp, i) => {
      const weekIndex = i + 1;
      const startDateIso = addDays(raceMonday, -(structuredWeeks - weekIndex) * 7);
      if (beginner) {
        // The beginner track's ceiling is its OWN endpoint, `beginnerLongPeakMin`, not `peakLong` —
        // buildBeginnerWeek never reads peakLong and its ramp is deliberately gentler.
        return { weekIndex, startDateIso, wp, ceilMin: beginnerLongPeakMin,
          ctx: { athlete, goal, paces: pacesForWeek(weekIndex), returning, longMin: beginnerLongPeakMin,
            begFrac: begFrac[weekIndex] ?? 1,
            begLongMin: begLadder[weekIndex] } as WeekContext };
      }
      // ⚠️ END-ALIGNED: the LAST array entry belongs to race week, whatever got clamped. A short
      // runway clamps the taper (periodization.ts: structuredWeeks - 3), so a 4-week plan has ONE
      // taper week — and that week IS race week. Start-aligned indexing handed it mult[0], the
      // gentle first-week 0.72, instead of the race-week 0.55: measured, a runner entering a 10 km
      // 4 weeks out got a race-week long run 20% LONGER than before this taper existed. Aligning
      // from the end drops the gentle lead-in weeks and keeps the deepest cut on the race,
      // honouring the "last entry = race week" contract in taper.ts on every runway length.
      const mults = taper.volumeMultiplierByWeek;
      const taperMult = wp.phase === "taper"
        ? (mults[mults.length - wp.phaseTotal + wp.ordinalInPhase - 1] ?? mults[mults.length - 1] ?? 0.55)
        : 1;
      const longMin = longRunMinutes(
        wp,
        longLadder[weekIndex] ?? builtPeakLong,
        builtPeakLong,
        taperMult,
      );
      return { weekIndex, startDateIso, wp, ceilMin: peakLong,
        ctx: {
          athlete, goal, paces: pacesForWeek(weekIndex), returning, longMin, vScale, taperMult,
          easyRamp: easyRampFor(wp, easyFrac[weekIndex] ?? 1, easyStartFracFor(athlete)),
          qRefMin,
          ...(mpShares.has(weekIndex) ? { mpShare: mpShares.get(weekIndex) } : {}),
          easyFloor: TID_TARGETS[model].easy - TID_TOLERANCE,
        } as WeekContext };
    });
    const buildOne = (i: number, over?: Partial<WeekContext>): PlannedWeek => {
      const s = specs[i]!;
      const ctx = over ? { ...s.ctx, ...over } : s.ctx;
      return beginner
        ? buildBeginnerWeek(s.weekIndex, s.startDateIso, s.wp, ctx, lastHardWeek, runWalk)
        : buildWeek(s.weekIndex, s.startDateIso, s.wp, ctx);
    };
    return enforceLongRunIsLongest(specs.map((_, i) => buildOne(i)), specs, buildOne);
  };

  // ⚠️ SOLVED BY ITERATION, not by a formula. Build unscaled to learn what THIS plan's natural
  // peak week actually is, then close the gap to the runner's target and rebuild, a few times.
  //
  // Two earlier attempts were wrong. Scaling against fixed reference constants ignored that the
  // natural peak depends on days-per-week as well as race distance. And a single corrective pass
  // does not land, because the week is not linear in the scale: quality sessions are prescribed by
  // the library and do not move at all, and the per-session floors and ceilings bind at the ends —
  // measured, one pass left a 50 km/week runner peaking at 81 km, a 62% jump rather than the 25%
  // intended. Iterating to a fixed point converges where the target is reachable and settles
  // honestly where it is not.
  //
  // ⚠️ Where it settles short is not a bug. Beyond roughly 130 km/week the caps bind because you
  // cannot run that mileage in six single runs — it needs DOUBLES, which the generator cannot
  // schedule yet. Better to hand a high-mileage runner an honest 130 than a fictional 175.
  //
  // Beginners are exempt: their progression is deliberately gentle and volume-independent.
  //
  // ⚠️ IT SCALES DOWN AS WELL AS UP, AND THAT IS THE POINT — a plan is only "built on what you
  // already do" if it starts near what you already do. The evidence spec says so three times over:
  // "Never jump an athlete to the bottom of a band", "If current tolerated volume is below the band,
  // start from current load", "Set week one near the athlete's recent baseline. Do not jump to band
  // minimum." Building UP only, which is what shipped first, meant a half-marathon runner who
  // answered 10, 25 or 40 km/week got a byte-identical plan opening at 35.5 km — 60% of non-beginner
  // answers changed nothing at all, while the question on screen promised otherwise.
  //
  // Scaling down is what BREAKS the easy-fraction floor if done naively (quality keeps its full
  // library length while the easy running shrinks around it), so the floor is enforced here by
  // CONSTRUCTION rather than by a blanket refusal: build the candidate, then check every week
  // against the intensity model, and walk the scale back toward 1 until it passes. A plan that
  // cannot be shrunk safely is simply not shrunk. That makes the invariant impossible to lose to a
  // future change in the session library, which a fixed floor of 1 never guaranteed — it only
  // avoided the question.
  // ⚠️ BUILD THE PLAN THE RUNNER ACTUALLY GETS, transforms and all, and judge THAT. The partial
  // first week and race day are not cosmetic: applyPartialFirstWeek deletes week 1's sessions before
  // the start day, and applyRaceDay clears race eve — both strip EASY running out of a week while
  // leaving its quality session in place. Validating the pre-transform weeks (which is what the
  // first version of this did) measured a plan nobody is ever given: 969 of 52,920 profiles were
  // delivered a first week under the easy floor that the check had passed, and the web layer
  // defaults the start date to today, so a partial first week is the normal case, not an edge one.
  /**
   * The plan's own mean quality-session length, from a first pass with no compensation.
   *
   * ⚠️ Measured per plan rather than hardcoded. Quality sessions scale with the runner's paces and with
   * `vScale`, so a single constant would be right for an average runner and wrong for everyone else —
   * and being wrong here does not fail loudly, it just biases every easy run in the block.
   */
  const qualityRefFor = (vScale: number): number | undefined => {
    let total = 0, n = 0;
    for (const w of buildAll(vScale)) {
      for (const s of w.sessions) {
        if (s.type === "threshold" || s.type === "vo2" || s.type === "race-specific") {
          // ⚠️ SKIP A SESSION WITH NO USABLE DURATION RATHER THAN AVERAGING IT IN. This is a MEAN, so
          // one non-finite duration makes the mean non-finite — and the consumer's guard was
          // `qRefMin != null`, which NaN passes. Every compensating easy run in the whole plan then
          // came out NaN and was titled "NaN′ easy run". Found by feeding generatePlan a Goal with
          // no targetTimeSeconds: paces.goalRace comes back with null bounds, the distance-gated
          // race-pace reps cannot be timed, and ONE session's duration is NaN. That input is invalid
          // — the field is required, and the app always computes one — so no runner has seen it. The
          // amplification is the real defect: a single bad session should degrade one session, never
          // silently rewrite every easy run in a 36-week block.
          const min = (s.estimatedDurationSeconds ?? 0) / 60;
          if (!Number.isFinite(min)) continue;
          total += min;
          n++;
        }
      }
    }
    const mean = n ? total / n : undefined;
    return mean != null && Number.isFinite(mean) ? mean : undefined;
  };

  const buildFull = (vScale: number): PlannedWeek[] => {
    const w = buildAll(vScale, qualityRefFor(vScale));
    applyPartialFirstWeek(w, startIso);
    applyRaceDay(w, goal, paces, runDayAllowed(athlete));
    return w;
  };
  // The fixed point is fitted on the FULL weeks only. Race week is a race, and the partial first
  // week is a fragment; neither describes how big this plan is, and letting either into the peak
  // measurement makes the fit chase a number the runner never trains at.
  const fittedPeakKm = (ws: PlannedWeek[]): number => {
    const full = ws.filter((w, i) => i > 0 && !w.sessions.some((s) => s.type === "race"));
    return full.length ? Math.max(...full.map((w) => w.plannedDistanceMeters)) / 1000 : 0;
  };
  /**
   * The biggest week a 12-17 runner is asked to COVER, in km. Deliberately a different ruler from
   * `fittedPeakKm` above, and the difference is the whole point.
   *
   * WARNING: TOTAL OUTING DISTANCE, NOT `plannedDistanceMeters`. That field is TRAINING volume, which
   * this engine excludes warm-ups and cool-downs from on purpose -- the owner's own reframing, that
   * preparation is not load. That is the right ruler for a coaching model and the wrong one for a
   * safety ceiling: a 15-year-old jogging a warm-up is still running, and UK Athletics' limit is on
   * ground covered. Measured with the training ruler, weeks that were 38.7 km of actual running
   * reported as inside a 32 km cap.
   *
   * WARNING: AND EVERY WEEK COUNTS, INCLUDING THE FIRST AND RACE WEEK. `fittedPeakKm` skips both --
   * correct for fitting a volume curve, where a partial first week and a week containing the race
   * are not representative. A ceiling is not a curve: the week a 17-year-old runs a half marathon is
   * exactly the week most worth checking.
   */
  const youthPeakWeekKm = (ws: PlannedWeek[]): number => {
    let peak = 0;
    for (const w of ws) {
      let km = 0;
      for (const ss of w.sessions) km += (ss.estimatedDistanceMeters ?? 0) / 1000;
      if (km > peak) peak = km;
    }
    return peak;
  };

  const natural = buildFull(1);
  let weeks = natural;
  let volScale = 1;
  // §10 piece 3 — the scale `weeks` was actually built at, kept beside every assignment to it (the bisection below
  // assigns weeks without moving `scale`, which is why `volScale` cannot be read for this). See FIT_OF.
  let weeksScale = 1;
  if (targetPeakKm && !beginner) {
    let scale = 1;
    for (let pass = 0; pass < 5; pass++) {
      const peakKm = fittedPeakKm(weeks);
      if (peakKm <= 0) break;
      const ratio = targetPeakKm / peakKm;
      if (Math.abs(ratio - 1) < 0.03) break;   // within 3% — closer than the input is accurate
      // Clamped so a mistyped mileage cannot produce an absurd plan. The lower bound is generous
      // because the per-session floors (a 20-minute easy run, the long-run floor above) bind long
      // before it does; the upper one matters more, since LONG_CEILING_MIN and the 95-minute easy
      // cap are what actually stop a fictional 250 km/week plan.
      const next = Math.max(MIN_VOLUME_SCALE, Math.min(3, scale * ratio));
      if (Math.abs(next - scale) < 0.01) break;   // the caps are binding; further passes are futile
      scale = next;
      weeks = buildFull(scale);
      weeksScale = scale;
    }
    // ⚠️ THE INTENSITY FLOOR IS A POST-CONDITION, NOT AN ASSUMPTION — but only for scaling DOWN.
    // Scaling UP adds easy running and nothing else, so it cannot reduce an easy fraction and needs
    // no check; running one anyway is actively harmful, because a plan that already breached at its
    // natural size would be "corrected" back to that same breaching plan with the runner's mileage
    // thrown away (measured: 8 breaching configurations became 15 that way).
    //
    // ⚠️ BISECT — do not take one step toward 1. `scale + (1 - scale) / 2` overshoots the entire safe
    // interval: for one measured runner the smallest safe scale was 0.481, the failing fit was 0.459,
    // and a single step landed on 0.730 — skipping 84% of the usable range. Because which side of
    // that jump you land on is not monotone in the stated mileage, answering 30 km/week produced a
    // 32% SMALLER plan than answering 29, and on the form's own 5 km spinner one click up shrank the
    // first week by more than 10% in 20 of 96 configurations. A runner who says they run more must
    // never be handed less; a proper search on [scale, 1] restores that.
    /**
     * WARNING: THE WALK-BACK IS DISABLED FOR A 12-17 RUNNER, AND THIS IS THE ONE PLACE Y2 COULD HAVE
     * SILENTLY UNDONE ITSELF. Below, a down-scaled plan that breaches the pyramidal easy floor is
     * bisected back toward scale 1 -- correct for an adult, whose stated mileage is a preference we
     * may trade against intensity quality. A youth ceiling is UK Athletics' competition rule, not a
     * preference, so trading it away for a better easy fraction is the wrong trade in the wrong
     * direction: it would hand a 15-year-old the 41 km week the cap exists to prevent, in exchange
     * for a number no runner ever sees.
     *
     * WARNING: SO THE INTENSITY COST IS REAL AND IS ACCEPTED RATHER THAN HIDDEN. A youth plan held
     * down to its ceiling can sit below the easy floor, because shrinking a week removes easy running
     * while the quality sessions keep their library length -- the mechanism this file documents at
     * length for `vScale`. It is measured in test/youth-plan-limits.test.ts rather than left to be
     * discovered.
     *
     * WARNING: AND WHAT IT ACTUALLY PREVENTS IS AN INCONSISTENCY, NOT A BIGGER PLAN -- re-broken and
     * watched NOT failing, so the reason is recorded rather than claimed. The youth ceiling pass below
     * runs AFTER this and would simply re-shrink anything the bisection lifted, which is why no
     * measured plan moves. What does not survive the bisection is the pairing of `scale` and `weeks`:
     * the loop assigns to `weeks` and never updates `scale`, so afterwards `volScale` describes a plan
     * that is no longer the one in hand, and the pass below would start its own search from a scale
     * that does not match what it is measuring. Keeping youth out of the bisection is what keeps those
     * two in step.
     */
    if (scale < 1 && !youth) {
      const base = intensityProfile(natural, model);
      const floor = easyFloorFor(model, base);
      const ok = (ws: PlannedWeek[]) => noWorse(intensityProfile(ws, model), base, floor);
      if (!ok(weeks)) {
        let lo = scale;            // known bad (or at least unproven)
        let hi = 1;                // known good: the plan they would otherwise have received
        let best: PlannedWeek[] | null = null;
        let bestScale = 1;
        for (let i = 0; i < 6 && hi - lo > 0.01; i++) {
          const mid = (lo + hi) / 2;
          const cand = buildFull(mid);
          if (ok(cand)) { hi = mid; best = cand; bestScale = mid; } else { lo = mid; }
        }
        weeks = best ?? natural;
        weeksScale = best ? bestScale : 1;
      }
    }
    volScale = scale;
  }

  /**
   * THE 12-17 WEEKLY CEILING. A POST-CONDITION, AND IT MAY ONLY EVER SHRINK.
   *
   * WARNING: ITS OWN PASS RATHER THAN THE FIT ABOVE, for the reason youthPeakCapKm records -- that
   * fit aims AT its target and will grow a plan to reach one. This starts from whatever scale the
   * adult fit settled on and walks DOWN only; `Math.min(1, ...)` is what makes that true, and without
   * it a 17-year-old whose natural peak is under the ceiling is scaled UP into it.
   *
   * WARNING: AND IT RUNS FOR BEGINNERS TOO, unlike the fit above. The 12-14 band is exactly where the
   * beginner track lives, so a pass gated on `!beginner` would skip the runners the ceiling matters
   * most for. vScale reaches less of a beginner week, so the loop may converge without reaching the
   * cap -- which is why this is measured rather than assumed, and why the residual is reported.
   */
  const youthCapKm = youthPeakCapKm(athlete);
  if (youthCapKm) {
    /**
     * WARNING: IT AIMS A LITTLE UNDER THE CEILING, AND WITHOUT THAT MARGIN IT SETTLES JUST OVER IT.
     * The adult fit breaks once the scale stops moving by 1%, because it is chasing a runner's stated
     * mileage and being 3% out is closer than the input is accurate. A ceiling is not an estimate:
     * aiming exactly at it leaves the fixed point a percent or two above, which measured as
     * 32.9 km against a 32 km limit. Aiming at 97% of it puts the same fixed point underneath.
     */
    let scale = volScale;
    for (let pass = 0; pass < 8; pass++) {
      const peakKm = youthPeakWeekKm(weeks);
      if (peakKm <= 0 || peakKm <= youthCapKm) break;
      // WARNING: THE Math.min(1, ...) CANNOT FIRE AND IS KEPT ANYWAY. The break above guarantees
      // peakKm > youthCapKm by the time this runs, so the ratio is already below 1 and YOUTH_CAP_AIM
      // makes it smaller still -- re-broken by removing it, and no plan in a 162-plan sweep moved.
      // It states the rule this pass exists for ("a ceiling may only ever shrink") at the line that
      // would otherwise be the one place a future edit could turn it back into a target, which is the
      // mistake this file already records making once: aiming AT the ceiling grew a 17-year-old's week
      // from 48.5 km to 54.8 km.
      const next = Math.max(MIN_VOLUME_SCALE, scale * Math.min(1, (youthCapKm * YOUTH_CAP_AIM) / peakKm));
      if (Math.abs(next - scale) < 0.004) break;   // the per-session floors are binding
      scale = next;
      weeks = buildFull(scale);
      weeksScale = scale;
    }
  }
  // §10 piece 3: what these weeks were built at, for a road's Base to aim at (FIT_OF). Changes no plan.
  const fitScale = weeksScale;
  let qMemo: { v: number | undefined } | null = null;
  FIT_OF.set(weeks, { vScale: fitScale, qRefMin: () => (qMemo ??= { v: qualityRefFor(fitScale) }).v, easyStartFrac: easyStartFracFor(athlete) });

  // ⚠️ B7: A B-RACE IS SHAPED ONTO THE FINISHED PLAN, AFTER THE VOLUME FIT AND THE YOUTH CEILING — NOT INSIDE
  // buildFull, WHERE PLAN.md SKETCHED IT. Inside, every fitting pass would see the easier week before the race,
  // and if that week was the plan's biggest the fitted peak would move, the scale with it, and every week of the
  // block — the goal race's own week included — would come out different. Out here the fit is the plan's own, so
  // only the weeks around the B-race can change (test/b-race.test.ts holds the goal race's week byte-identical).
  if (options.secondaryRace) applySecondaryRace(weeks, goal, paces, options.secondaryRace, runDayAllowed(athlete));

  return {
    goal,
    athlete,
    createdAtIso: isoToday(),
    intensityModel: model,
    paces,
    totalWeeks,
    weeks,
    notes: buildNotes(athlete, goal, totalWeeks, structuredWeeks, model, weeks, targetPeakKm),
  };
}

// ---- per-week assembly ----------------------------------------------------

type AnnotatedWeek = WeekPlan & {
  ordinalInPhase: number;
  phaseTotal: number;
  /**
   * The ordinals of this week's PHASE that are recovery weeks (`annotate`). Read by the build's race-pace introduction to
   * count which of its race weeks this is, so consecutive ones take turns (2026-12-02). Absent on a hand-made week (the
   * road's foundation weeks), where it reads as none.
   */
  phaseDeloads?: number[];
};

type WeekContext = {
  athlete: Athlete;
  goal: Goal;
  paces: TrainingPaces;
  returning: boolean;
  longMin: number;
  /** Volume scale for this runner (see volumeScale). Absent means 1 — beginner weeks ignore it. */
  vScale?: number;
  /**
   * This week's taper multiplier (1 outside the taper). ⚠️ It must reach the EASY runs, not only the
   * long run. volumeMultiplierByWeek used to be applied in longRunMinutes alone, so a "taper" week
   * kept its full-length easy runs — and because the taper drops the second quality session, the
   * backfilled easy day meant easy volume actually ROSE into the taper. Measured: the delivered cut
   * was 18–39% against the evidence's 41–60%, and a 10K's last full week ran within 1% of peak.
   */
  taperMult?: number;
  /**
   * This week's easy-run length as a fraction of peak (1 = peak-week length). See `EASY_START_FRAC`:
   * without this the easy runs were flat across the whole block and week one opened at 93% of peak.
   */
  easyRamp?: number;
  /**
   * The BEGINNER track's ramp fraction for this week (0 at week one, 1 at the last non-eased week).
   * ⚠️ Passed in rather than derived from the week index, because a deload must not advance it — see
   * `rampFractions`. Absent means 1, which is the safe read for any caller that forgets: a beginner
   * week built without it lands at the ramp's destination rather than at an invented point on the way.
   */
  begFrac?: number;
  /**
   * This week's rung of the beginner long-run ladder, in minutes — quantised once across the plan so
   * whole-minute rounding cannot breach the 1.10 week-on-week guardrail. See `quantisedLadder`.
   * ⚠️ Absent on an EASED week deliberately: a deload and the taper apply their own multiplier to the
   * ramp's own value, and a rung is the un-eased length.
   */
  begLongMin?: number;
  /**
   * B14 — a FOUNDATION week's eased long run comes off `begLongMin` too (the rung the ladder holds through a deload),
   * eased as any deload is. Absent on the beginner track, whose eased weeks derive their own length, as before.
   */
  easeFromRung?: boolean;
  /**
   * B14 — where a BASE week sits in its quality progression (BEG_INTRO_FRAC at Base's first week, 1 at the end of its
   * dose ramp). Read by `beginnerQualityFor` in place of `begFrac`, so the quality dose follows the weeks of Base the
   * runner has actually reached rather than the long run's ramp. Absent on the beginner track.
   */
  begQualFrac?: number;
  /**
   * B14 — a FOUNDATION week's easy-run length in minutes (before a lighter week's easing), on the road's own ramp
   * toward the race block's first week. Absent on the beginner track, whose easy runs keep their own ramp.
   */
  begEasyMin?: number;
  /**
   * The mean duration, in minutes, of ONE quality session in this plan — measured from a first pass over
   * the plan itself, never a constant. The easy running compensates toward it so a week whose quality
   * session happens to be a short one is not a hole in the volume line. See `buildWeek`.
   */
  qRefMin?: number;
  /**
   * The long run must be at least this many minutes, whatever the ramp asked for. Written only by
   * `enforceLongRunIsLongest`; a FLOOR, never a replacement, so it can lengthen a long run and can
   * never shorten one.
   */
  longMinFloor?: number;
  /**
   * ...and every OTHER easy run in the week at most this long / this far. The belt for the weeks the
   * floor above cannot reach: a deload, the taper, and any week already at the plan's own peak long
   * run. Both rulers, because a slower recovery jog can be longer on the clock while covering less
   * ground, and a moderate-gear run the reverse.
   */
  easyCapMin?: number;
  easyCapKm?: number;
  /** §10: a walk-run block's week — its level's sessions (WALKRUN_LEVELS). Absent everywhere else. */
  walkRun?: WalkRunLevel;
  /**
   * §10 piece 3 — a regular runner's REBUILD week on the main track: no quality session at all (STAGES.md §3, "no fast
   * running"), and only plain easy, explore and recovery runs — not the moderate gear, which is "a gear up from easy".
   * Absent everywhere else, so no other week this engine builds can change.
   */
  noQuality?: boolean;
  easyOnly?: boolean;
  /**
   * §10 piece 3 — a Rebuild week whose race block OPENS without a hard session (a long block's own quality-free weeks): its
   * hard-session day is a full easy run, as that week's is, rather than the ground a hard session would have covered.
   */
  standInFull?: boolean;
  /**
   * A MARATHON-PACE LONG RUN WEEK (owner, 2026-12-01; `marathonPaceWeeks`): the share of this week's distance its long
   * run spends at marathon pace, 0.15 rising to 0.25 across the block's three or four of them. Absent on every other week.
   */
  mpShare?: number;
  /** The week's easy-fraction floor (the intensity model's), read by the post-condition at the end of `buildWeek`. */
  easyFloor?: number;
  /**
   * The most minutes of work (race pace, or a steady finish) the long run may carry this week. Written ONLY by
   * `buildWeek`'s floor post-condition, on the one rebuild it makes; absent everywhere else.
   */
  longWorkCapMin?: number;
};

/**
 * POST-CONDITION: THE LONG RUN IS THE LONGEST EASY RUN OF ITS WEEK — on the clock AND on the ground.
 *
 * ⚠️ It has to be stated as a post-condition, because it was never anybody's job. The long run's
 * length comes off one ramp (`startLong` → `peakLong`, `longRunMinutes`) and the easy runs' off
 * another (`EASY_START_FRAC` → 1, `easyRampFor`), the long run is built first, and `buildWeek` never
 * compares the two numbers. Measured over 112,640 delivered weeks, the long run was not the longest
 * easy run of its week in 18.09% of them on distance and 16.88% on the clock, rising to 42.20% of
 * 5 km weeks; and the long run averages 0.704 of its own
 * plan's peak long run while the easy runs average 0.834 of theirs, and at the 10th percentile
 * 0.468 against 0.637 — so in the early weeks of a block the long run is STRUCTURALLY allowed to be
 * the shortest run of the week. `returningFromBreak` starts it at 0.42 instead of 0.55, which makes
 * it worse for exactly the runner least sure of the plan. Reported from a real 13-week 5 km block:
 * weeks 1–4 all inverted, weeks 5–14 clean — the first month, where a runner decides whether to
 * trust the thing at all.
 *
 * ⚠️ THE INVARIANT IS ABOUT THE EASY RUNS, NOT EVERY RUN, and that is a coaching statement rather
 * than a convenience. A threshold session is prescribed by the library at a fixed length with a
 * warm-up and cool-down on top, and CANNOT move — measured AFTER this fix, a quality session is still
 * the biggest thing in its week on the whole-outing ruler in 15.56% of weeks and on counted training
 * distance in 1.19%, and in every one of those cases the offender is a quality session and never an
 * easy run. No coach calls a 50-minute tempo outing the week's long run.
 * Satisfying the flat reading would mean either inflating every long run past every tempo session or
 * shortening the library, and the second is forbidden everywhere else in this file.
 *
 * ⚠️ LIFT, NEVER SCALE. `Math.max(1, vScale)` on `peakLong` is one-way on purpose (see `buildAll`),
 * and this respects it: the lift is clamped to the plan's OWN peak long run, so a week can be raised
 * toward the destination the plan already chose and never past it.
 *
 * ⚠️ A DELOAD AND THE TAPER ARE NEVER LIFTED. Both are deliberately smaller; raising their long run
 * would undo the cut they exist to make — this file records the taper guard failing at 29% against
 * its 30% floor when a compensator did exactly that. They get the cap instead.
 *
 * ⚠️ THE LADDER IS A RUNNING MAXIMUM, and dropping it is the one change that breaks this silently.
 * Lifting each week on its own merits makes the long run step BACKWARDS whenever the following week
 * happens to need less: measured, 3,900 of 50,240 week-to-week transitions went down.
 *
 * ⚠️ AND EVERY LIFT IS CLAMPED TO `LONG_LIFT_STEP_MAX` OF THE PREVIOUS NON-EASED LONG RUN, BECAUSE
 * THE FIRST VERSION OF THIS FUNCTION BUILT A JUMP TAIL THAT HAD NEVER EXISTED. See that constant.
 */
/**
 * THE MOST A LIFT MAY ADD, AS A MULTIPLE OF THE PREVIOUS NON-EASED LONG RUN.
 *
 * ⚠️ WITHOUT IT THE FIX BUILT A WEEK-ON-WEEK JUMP TAIL THAT HAD NEVER EXISTED, AND THE EVIDENCE
 * REPORT'S SINGLE-SESSION GUARDRAIL IS 1.10. Measured on 3,600 plans / 54,600 non-eased non-edge
 * long-run transitions, unclamped: the >1.25 bucket went 0 -> 33 and the worst transition 1.2250 ->
 * 1.3220 (`5k / 4 days / 19:00 5 km / recreational / vol=40`, week 3's 59 minutes to week 5's 78 with
 * a deload between them). The aggregate improved at the same time — over 1.10 went 6.22% -> 4.78% —
 * which is exactly how a new tail hides: the average gets better while the worst case gets worse.
 *
 * ⚠️ IT IS A CLAMP ON THE LIFT, NOT ON THE LONG RUN. `Math.max(natural, prev * step)` — so a week
 * whose own ramp already wants more than 1.10x keeps it, and nothing here can ever SHORTEN a long run
 * the plan asked for. That is why the achievable worst case is bounded below by the unfixed engine's
 * own 1.2250 rather than by 1.10: 477 of those transitions come off the ramp itself and off spanning
 * a deload, and they are pre-existing. Fixing those means shrinking long runs, which is a different
 * change with its own costs, and this file forbids reaching for the long run's length lightly.
 *
 * ⚠️ THE COST IS PAID BY THE BELT, NOT BY THE INVARIANT. When the clamp binds, the week still needs
 * its long run to be the longest easy run in it, so `easyCapMin`/`easyCapKm` trim the easy runs
 * instead — which is why the invariant stays at 0.00% on all three rulers at every clamp value
 * swept, and why the number below was chosen on the easy-running cost rather than on the jump.
 *
 * ⚠️ MEASURED FRONTIER, same 3,600-plan grid. clamp -> (worst jump / transitions over 1.25 / share of
 * transitions over 1.10 / easy minutes against the unclamped fix). The easy floor is 34 weeks of
 * 18,624 at EVERY value, by the repo's own unmodified tools/audit-progression.mjs, and the invariant
 * this whole function exists for is 0.00% on all three rulers at every value too — which is the point:
 * the belt absorbs the clamp, so choosing a value is not a trade against the invariant.
 *     none   1.3220 / 33 / 4.78% /  ---
 *     1.30   1.3000 / 33 / 4.78% / -0.000%
 *     1.25   1.2500 / 20 / 4.78% / -0.000%
 *     1.20   1.2250 /  0 / 4.79% / -0.002%
 *     1.15   1.2250 /  0 / 4.82% / -0.005%
 *     1.10   1.2250 /  0 / 4.12% / -0.011%
 *     1.05   1.2250 /  0 / 4.16% / -0.056%
 * Every clamp from 1.20 down removes the whole new tail. 1.10 is chosen because it is the number the
 * evidence report states and this file asserts everywhere else, it is the BEST point on the aggregate
 * as well as the tail (4.12% over the guardrail against the unfixed engine's 6.22% and the unclamped
 * fix's 4.78%), and it costs a hundredth of a percent of the block's easy running. Guarded by
 * `test/long-run-longest.test.ts`, which pins the bucket AND the worst case so neither can drift.
 *
 * ⚠️ THE ONE COST, STATED: week one lands within 1.10x of the stated mileage in 99.33% of the 2,400
 * plans that state one, against 99.50% unclamped and 99.96% unfixed, with the WORST case identical to
 * the unclamped fix at 1.190x. Four plans of 2,400, and the mechanism is the volume fit rather than
 * this clamp — `buildAll(vScale)` is bisected to a fixed point within 3%, so moving the block's
 * counted volume by 0.04% can land a few profiles on the neighbouring fixed point.
 */
const LONG_LIFT_STEP_MAX = 1.10;

function enforceLongRunIsLongest(
  weeks: PlannedWeek[],
  specs: { wp: AnnotatedWeek; ceilMin: number; ctx: WeekContext }[],
  buildOne: (i: number, over?: Partial<WeekContext>) => PlannedWeek,
): PlannedWeek[] {
  let ladder = 0;
  /** The previous NON-EASED week's delivered long run — what a jump is measured against. */
  let prevLong = 0;
  return weeks.map((week, i) => {
    const spec = specs[i];
    if (!spec) return week;
    const eased = spec.wp.isDeload || spec.wp.phase === "taper";
    let out = week;
    let floor = 0;
    // ⚠️ MEASURED AGAINST THE PREVIOUS NON-EASED WEEK, WHICH MAY NOT BE THE PREVIOUS WEEK. The worst
    // jump the unclamped fix produced spanned a deload (week 3 to week 5), so a clamp that only
    // looked one week back would have measured against the eased week and let the whole tail through.
    // Never below the length this week's own ramp already asked for — see LONG_LIFT_STEP_MAX.
    // ⚠️ THE `Math.max` IS DEFENSIVE AND UNFALSIFIABLE, AND SAYING SO IS THE POINT. Replaced with a
    // bare `prevLong * LONG_LIFT_STEP_MAX`, the plan is identical across 3,600 plans / 88,800 weeks on
    // both instruments — because `longMinFloor` is a FLOOR, so a `want` below the week's own natural
    // length simply never binds and the clamp cannot shorten a long run whatever it is set to. It is
    // kept because it states the rule the paragraph above promises ("nothing here can ever SHORTEN a
    // long run the plan asked for") at the place the rule lives, rather than leaving it as a property
    // of a mechanism two functions away that a future change could quietly remove.
    // ⚠️ FLOORED, NOT LEFT AS A FLOAT. `want` becomes `longMinFloor`, which the session builder passes
    // through `Math.round` — so a cap of `36 * 1.10 = 39.6` was delivered as **40**, a 1.111 step from
    // 36 through a clamp set at 1.10. The clamp has to be expressed in the units the plan is delivered
    // in. Measured: this alone was one of the two breaches in a capped 3-day 5 km block.
    const stepCap = prevLong > 0
      ? Math.max(longRunMinutesOf(week), Math.floor(prevLong * LONG_LIFT_STEP_MAX))
      : Infinity;
    if (!eased) {
      // ⚠️ UP TO THREE PASSES, because raising the long run changes its own SHAPE: a build or peak
      // long run's race-pace dose is a fraction of its length, so the ground it covers per minute is
      // not a constant and one pass of arithmetic can land just short.
      let want = Math.min(spec.ceilMin, ladder, stepCap);
      for (let pass = 0; pass < 3; pass++) {
        // ⚠️ "Does this floor bind?" is asked of the long run ACTUALLY DELIVERED, never of
        // `ctx.longMin`. The two coincide on the main track and do not on the beginner one, where
        // `longMin` carries the block's ENDPOINT rather than this week's length — written the obvious
        // way, `want > ctx.longMin` is unsatisfiable for every beginner week and the lift silently
        // never fires. It measured as a fix that left the beginner track at 7.46%.
        if (want > floor && want > longRunMinutesOf(out) + 1e-9) {
          floor = want;
          out = buildOne(i, { longMinFloor: floor });
        }
        const need = longRunNeedsMinutes(out);
        if (need == null) break;
        const next = Math.min(spec.ceilMin, stepCap, Math.max(want, need));
        if (next <= want) break;   // the plan's own peak binds — the cap below finishes the job
        want = next;
      }
      // ⚠️ THE `Math.max` HERE IS DEFENSIVE AND HAS NO OBSERVABLE FAILURE MODE — RECORDED SO NOBODY
      // "VERIFIES" IT BY DELETING IT. Replaced with a plain assignment, every metric is identical
      // across 3,600 plans / 88,800 weeks (inversion 0/0/0 on all three rulers, ladder backwards 0,
      // worst jump identical, easy minutes identical to the minute), because the ramp is monotone on
      // non-eased weeks anyway. The version that DOES matter — no ladder at all, each week lifted on
      // its own merits — is caught by "the long-run ladder never steps backwards" and sends 3,900 of
      // 50,240 transitions downwards. Keep it: it is the correct statement of the invariant, and the
      // day a future change makes the ramp non-monotone it becomes load-bearing without a code edit.
      ladder = Math.max(ladder, longRunMinutesOf(out));
    }
    // ⚠️ THE BELT RUNS AFTER THIS, AND IT CANNOT CHANGE THE LONG RUN — it only trims the easy runs —
    // so recording the reference here is safe. It is recorded for non-eased weeks only, which is the
    // same set the jump is measured over.
    if (!eased) prevLong = longRunMinutesOf(out);
    // The belt. An eased week, or a week the ceiling would not let us lift far enough.
    if (longRunNeedsMinutes(out) != null) {
      const long = out.sessions.find((s) => s.type === "long")!;
      out = buildOne(i, {
        ...(floor ? { longMinFloor: floor } : {}),
        easyCapMin: sessionMinutes(long),
        easyCapKm: sessionKm(long),
      });
    }
    return out;
  });
}

/** Every easy-effort run a long run is compared against — the whole `easyVariant` pool plus the
 *  seventh-day recovery jog. `easyRun(p, m, true)` is typed `strides` and `easyHillStrides` likewise,
 *  so a set naming only `easy` and `recovery` would silently miss two of the four flavours. */
const AEROBIC_RUN_TYPES = new Set<SessionType>(["easy", "recovery", "strides"]);
const sessionMinutes = (s: { estimatedDurationSeconds?: number }) => (s.estimatedDurationSeconds ?? 0) / 60;
/** The WHOLE outing, which is what the runner reads on the session card. For these types it equals
 *  `trainingDistanceMeters` anyway — measured over 105,984 long runs and 225,614 easy runs, not one
 *  carries a warm-up or cool-down step since the low-intensity frames were removed. */
const sessionKm = (s: { estimatedDistanceMeters?: number }) => (s.estimatedDistanceMeters ?? 0) / 1000;
const longRunMinutesOf = (w: PlannedWeek) => {
  const long = w.sessions.find((s) => s.type === "long");
  return long ? sessionMinutes(long) : 0;
};

/**
 * How many minutes this week's long run would need in order to be the longest easy run in it on both
 * rulers — or null when it already is (which includes a week with no long run at all: for a Monday
 * race `applyRaceDay` turns the previous week's long run into a 20-minute shakeout, and
 * `applyPartialFirstWeek` can drop it, so "no long run" is a real state and not a miss).
 *
 * The distance requirement is expressed as the minutes it implies at THIS long run's own
 * kilometres-per-minute, because minutes are the only knob the builder takes.
 */
function longRunNeedsMinutes(week: PlannedWeek): number | null {
  const long = week.sessions.find((s) => s.type === "long");
  if (!long) return null;
  const others = week.sessions.filter((s) => AEROBIC_RUN_TYPES.has(s.type));
  if (!others.length) return null;
  const mins = sessionMinutes(long);
  const km = sessionKm(long);
  if (mins <= 0 || km <= 0) return null;
  const kmPerMin = km / mins;
  const need = Math.max(
    ...others.map((s) => Math.max(sessionMinutes(s), sessionKm(s) / kmPerMin)),
  );
  return need > mins + 1e-9 ? Math.ceil(need) : null;
}

function buildWeek(
  index: number,
  startDateIso: string,
  wp: AnnotatedWeek,
  ctx: WeekContext,
): PlannedWeek {
  // ⚠️ SEVEN DAYS IS BUILT, NOT SILENTLY CLAMPED TO SIX. The form offers 3–7 and this said
  // Math.min(6, …), so a runner who chose seven got six and was never told — while
  // assessFeasibility's daysFactor DID count the seventh (0.8 + 0.06 × (days − 3): 0.98 at six,
  // 1.04 at seven), making the goal projection ~6% more optimistic on the strength of a day the
  // plan never gave them. The slots already existed: long at rel 0, quality at 2 and 4, easy at
  // 3, 5, 1, 6 — seven distinct days, which is exactly 1 + 2 + 4.
  // ⚠️ R9a: EVERY RUN'S WEEKDAY IS ASKED OF ONE LAYOUT (dayLayoutFor). With no ticked days it is the fixed steps above and
  // `runs` is runningDaysFor, so this week is the one it always was; with ticks, the week runs on at most the ticked days.
  // R9c: and the ticks are THIS WEEK'S (athleteDaysAt) — a change of days starts from a Monday, so earlier weeks keep theirs.
  if (ctx.athlete.availableDaysBefore) ctx = { ...ctx, athlete: athleteDaysAt(ctx.athlete, startDateIso) };
  const layout = dayLayoutFor(ctx.athlete, runningDaysFor(ctx.athlete));
  const runningDays = layout.runs;
  const longDay = layout.long;
  // ⚠️ THE LONG RUN IS BUILT FIRST, because the quality count needs to see what it carries. A
  // structured long run with a real race-pace dose is a key day in everything but name, and at
  // four running days a week the old accounting stacked THREE race-pace days into a peak week —
  // two interval sessions plus the long run's block — which the honest intensity bucketing now
  // measures at 67.0% easy, under the floor. The gate is derived from the long run's CONTENT
  // (a work step of 10+ minutes at RPE 4+), never from the rotation index — deriving gates from
  // the rotation is the documented trap that made formats unreachable.
  let long = longRunFor(wp, ctx);
  let longCarriesWork = long.steps.some(
    (st) => (st.targetRpe?.min ?? 0) >= 4 && (st.durationSeconds ?? 0) >= 10 * 60,
  );
  const baseQuality = qualitySessionsThisWeek(wp, runningDays, ctx.returning, ctx.vScale ?? 1, youthLimitsFor(ctx.athlete.age) != null,
    ctx.athlete.hardDays);
  // ⚠️ 2026-12-01 (owner, the speed-work audit): A 5 KM OR 10 KM LONG RUN'S STEADY FINISH GIVES WAY TO THE SECOND HARD
  // SESSION, NOT THE OTHER WAY ROUND. A four-day week gets its second quality session in the peak block and nowhere
  // else — and a short-event long run's 10–20′ steady finish counted as a key day here, so it removed that session in
  // 56% of 5 km and 38% of 10 km four-day peak weeks: the race-pace rehearsal those weeks exist for, swapped for steady
  // running that is aerobic support. So in those weeks the long run runs plain and both sessions stay — still two hard
  // days in four, which is the shape the four-day peak was designed with. The half and the marathon are untouched:
  // their long-run blocks ARE race pace, and there the long run rightly counts as one of the week's key days.
  const shortEvent = ctx.goal.distance === "5k" || ctx.goal.distance === "10k";
  if (shortEvent && runningDays <= 4 && longCarriesWork && baseQuality >= 2 && !ctx.noQuality) {
    long = longRun(ctx.paces, Math.max(ctx.longMin, ctx.longMinFloor ?? 0));
    longCarriesWork = false;
  }
  // §10 piece 3: a regular runner's Rebuild week (and a Base week too small to carry one safely) has none.
  // ⚠️ A MARATHON-PACE LONG RUN WEEK HAS ONE MIDWEEK SESSION, AND A SHORT THRESHOLD (qualityContentsFor): the long run is
  // the week's race-specific session, and its block is up to a quarter of the week.
  // R9a: never more hard sessions than the layout has hard days (two with no ticks, so this clamps nothing there).
  const usualQuality = Math.min(layout.quality.length,
    ctx.mpShare != null || (runningDays <= 4 && longCarriesWork) ? Math.min(baseQuality, 1) : baseQuality);
  const qualityCount = ctx.noQuality ? 0 : usualQuality;
  // ⚠️ AND THE HARD SESSION'S DAY BECOMES AN EASY RUN OF THE GROUND THAT SESSION WOULD HAVE COVERED — not a full-length easy
  // run, and not a fixed shorter one. An easy run counts every minute as ground covered where a hard session's warm-up
  // and cool-down are not counted, so a full-length run in its place made a Rebuild week BIGGER than the race block's first
  // week (measured: a returner at 40 km a week opened Rebuild at 41.1 km where today's plan opens at 34.6); and a fixed
  // shorter slot is no answer once the easy runs reach their 95-minute ceiling (a fast runner on three days at 40 km a
  // week: 47.4 km of Rebuild before a 39.9 km race week). Never reached by any week that has its hard session.
  const replacedByEasy = ctx.noQuality ? usualQuality : 0;
  const standInMin = replacedByEasy > 0 && ctx.standInFull ? Infinity : replacedByEasy > 0 ? (() => {
    const would = qualityContentsFor(wp, index, usualQuality, ctx);
    // Counted volume, as sessionVolumeMeters reads it (that takes a placed Session; these are not placed yet).
    const km = would.reduce((m, s) => m + (s.trainingDistanceMeters ?? s.estimatedDistanceMeters ?? 0), 0) / 1000 / Math.max(1, would.length);
    return (km * (ctx.paces.easy.minSecPerKm + ctx.paces.easy.maxSecPerKm) / 2) / 60;
  })() : 0;
  // §10 piece 3: a Rebuild week's usual easy runs are the week's own; its stand-ins go on the hard sessions' days (below).
  const easyCount = Math.max(0, runningDays - qualityCount - replacedByEasy - 1); // minus the long run

  const sessions: SessionContent[] = [];
  const dayOf: number[] = [];

  // Long run (on the athlete's chosen day).
  sessions.push(long);
  dayOf.push(longDay);

  // Quality sessions — placed relative to the long run so spacing rules hold on any long-run day.
  const qualityContents = qualityContentsFor(wp, index, qualityCount, ctx);
  const qualityDays = layout.quality;
  qualityContents.forEach((c, qi) => {
    sessions.push(c);
    dayOf.push(qualityDays[qi]!);
  });

  // ⚠️ THE EASY RUNNING ABSORBS HOW BIG THIS WEEK'S QUALITY SESSION HAPPENS TO BE (2026-08-06 audit).
  //
  // The quality slot's size swings enormously with which format the rotation lands on, and nothing was
  // compensating. Measured on a 3-day 5 km block: 22.4 → 16.6 → 24.2 km over three weeks with the middle
  // one NOT a deload. Week 6's session was `10 × 50 m hill sprints` — 39 minutes, but only 0.50 km of
  // counted distance because effort-only hill work carries no pace and its walk-backs no distance —
  // against week 7's `2 × 15′ threshold` at 7.94 km. The same slot swung 7.4 km, 37% of that week's
  // entire volume, decided by a rotation that knows nothing about volume.
  //
  // ⚠️ COMPENSATE IN MINUTES, NEVER BY INVENTING DISTANCE. Giving hill sprints a synthetic distance
  // would put a fabricated number in the runner's logbook and in the mileage their plan judges them
  // against. A week whose quality session is light genuinely SHOULD carry a little more easy running —
  // that is ordinary coaching, and it is honest because the runner really does run those minutes.
  //
  // ⚠️ Two thirds of the visible sawtooth was never a training problem at all: measured across 8,352
  // transitions, rises above the 1.10 guardrail were 15.7% on counted distance but only 6.1% on training
  // TIME. The plan is built in minutes and displayed in kilometres. This targets the real 6.1%, and the
  // distance series follows because the easy minutes it adds are ordinary paced running that does count.
  const qualityMin = qualityContents.reduce((m, s) => m + (s.estimatedDurationSeconds ?? 0), 0) / 60;
  // The reference is the plan's OWN mean quality session, measured in a first pass (see buildAll) — not
  // a constant. A constant here would be wrong for every runner whose sessions are not average length.
  // ⚠️ IT FILLS HOLES AND NEVER SHAVES PEAKS, and never touches a deload. The first cut compensated
  // symmetrically — adding easy running to a light week and REMOVING it from a heavy one — and measured
  // as a clear regression on everything except the thing it was aimed at: weeks under the pyramidal floor
  // went 18 → 83, deloads went shallower (5k 13.2% → 11.7%), and the biggest week left the peak phase in
  // 5.5% more plans. Removing easy running from a big-quality week raises that week's hard fraction,
  // which is precisely how the easy floor breaks; and topping a deload back up fights the deload. A week
  // whose quality session is genuinely long IS a bigger week, and should be left alone.
  // ⚠️ AND IT MUST LEAVE THE TAPER ALONE FOR THE SAME REASON AS THE DELOAD. `taperSession` is a short,
  // sharp VO2 session — shorter than the plan's mean quality session — so a compensating week read it as
  // a hole and topped the easy running back up, undoing the very cut the taper exists to make. Caught by
  // `the taper genuinely cuts the week`, which measured the 5 km taper at 29% against its 30% floor. A
  // week that is deliberately smaller is not a week with a hole in it.
  // ⚠️ `Number.isFinite`, NOT `!= null`. NaN is not null, so a non-finite reference sailed through
  // this gate and every easy run downstream inherited it. The producer is guarded too — belt and
  // braces, because the failure is silent in both directions and the cost of the guard is nothing.
  const compensates = Number.isFinite(ctx.qRefMin) && qualityCount > 0 && !wp.isDeload && wp.phase !== "taper";
  const qualityDeficitMin = compensates
    ? Math.max(0, ctx.qRefMin! * qualityCount - qualityMin)
    : 0;

  // Easy runs — rotate flavours (plain, strides, hill sprints, explore) so easy days stay fresh.
  // ⚠️ TWO LOTS OF HILL WORK IN ONE WEEK IS A LOAD STACK, AND THE ROTATION CAN DRAW ONE BY ITSELF.
  // Five quality formats are hill sessions (up to 10 x 50 m maximal reps, the heaviest connective-
  // tissue load in the library), and a week that draws one and ALSO gets the weekly sprint day is
  // asking a lot of the same tissue twice. The sprint day gives way - it is the smaller dose, and it
  // returns next week, where the quality session almost certainly will not be a hill session again.
  // ⚠️ DETECTED STRUCTURALLY, NEVER BY THE TITLE. A hill rep carries NO pace by design (pace up a
  // hill is a function of the gradient), so "a repetition with no pace target" IS hill work - the
  // same shape of test buildWeek already uses to decide whether a session carries race-pace work.
  // Matching /hill/i on the title would break the first time a format was renamed, and this file's
  // history has that exact defect in it twice over.
  // ⚠️⚠️ AND THE GATE IS MAXIMAL HILL WORK, NOT ALL HILL WORK — NARROWED 2026-09-01 WITH THE
  // BLOCK-LENGTH CAP. Written as "any unpaced rep", the biggest single trigger was **"20′ Kenyan
  // hills" (14 of 36 firings)**: ONE unpaced rep of twenty continuous minutes at RPE 7, which is an
  // aerobic run over rolling ground and not sprinting at all. A week containing that can certainly
  // carry six eight-second sprints — they are different systems, and this file's own note on the
  // handoff says so in as many words ("a 60-second submaximal hill rep and a 10-second maximal sprint
  // are different sessions. Do not reconcile them").
  // ⚠️ IT ONLY SHOWED UP WHEN THE BLOCK WAS CAPPED, because a short block is proportionally more
  // build — where quality sessions are two a week rather than one — so the over-broad gate fired on a
  // far larger share of weeks. Measured, the staple fell from 61% of eligible weeks to **46%**, which
  // would have made the Road Map's own claim ("short hill sprints every week, not one run in eight")
  // false. Narrowed to RPE 9+: the three genuine sprint/rep formats still stand the day aside
  // (RPE 10, 9, 10) and the Kenyan-hills aerobic run no longer does.
  const weekAlreadyClimbs = qualityContents.some((c) =>
    (c.steps ?? []).some(
      (st) =>
        st.kind === "rep" &&
        st.targetPaceSecPerKm == null &&
        (st.targetRpe?.max ?? 0) >= MAXIMAL_HILL_RPE,
    ),
  );
  // R9a: with ticks, a hard day this week does not use is an easy day — so a week with one hard session runs on the same
  // weekdays as a week with two (the 4-day runner's Sun/Tue/Wed/Fri vs Sun/Tue/Wed/Thu trap, PLAN.md R9).
  const easyDays = (layout.any ? layout.easy : [...layout.easy, ...layout.quality.slice(qualityCount + replacedByEasy)])
    .slice(0, easyCount);
  // Strides and hill sprints are neuromuscular work with near-zero aerobic cost, but hill sprints
  // in particular are the highest connective-tissue load in the library — tissue adapts more slowly
  // than the cardiovascular system, so they are withheld from anyone coming back from injury.
  const canStride = (wp.phase === "base" || wp.phase === "build") && !wp.isDeload && !ctx.returning;
  // The sprint day is chosen by distance from the week's hard work, not by position — see
  // pickSprintSlot. The long run counts as hard work for "the day after", not for "the day before":
  // brief sprints do not carry fatigue into it.
  const sprintSlot = pickSprintSlot(
    easyDays,
    [...qualityDays.slice(0, qualityContents.length), longDay],
    runningDays >= 7 ? easyDays.length - 1 : -1,
    // ⚠️ Asked of the ROTATION, exactly as the stand-aside below asks it, so the two cannot disagree
    // about which day is the strides day.
    (ei) => easyVariantIsStrides(ctx.paces, index + ei, canStride, ctx.easyOnly),
  );
  easyDays.forEach((d, ei) => {
    // Easy running is where weekly volume actually lives, so it scales with the runner too —
    // bounded so a low-mileage runner still gets a real run and a high-mileage one is not handed
    // a two-hour midweek easy day.
    // ⚠️ THE SEVENTH DAY IS A RECOVERY JOG, not a fourth 45-minute easy run. Running seven days
    // means no rest day at all, and the evidence report's Advanced band (5–10 sessions) assumes the
    // extra sessions are recovery running — the point of a seventh day is circulation on tired
    // legs, not more aerobic volume. Handing out another full easy run instead is how a seven-day
    // week becomes a six-day week plus an injury.
    const seventh = runningDays >= 7 && ei === easyDays.length - 1;
    const baseMin = wp.isDeload ? 32 : seventh ? 30 : ei === easyDays.length - 1 ? 40 : 45;
    // ⚠️ ORDER: clamp the VOLUME-driven length to 95 first, THEN taper, with the 20-minute floor
    // outermost. Multiplying before the clamp let the cap swallow the taper whole for high-mileage
    // runners — at vScale 3, 45 x 3 x 0.8 = 108 still clamps to 95, byte-identical to peak week, so
    // a 120 km/week marathoner's first taper week cut 3% instead of ~25% and race week held three
    // 68-minute easy runs. And the floor must stay outside the taper multiply, or a down-scaled
    // runner's race week produces 11-minute non-runs.
    // ⚠️ THE RAMP GOES AFTER THE 95-MINUTE CLAMP, BEFORE THE TAPER. The clamp defines the PEAK-week
    // length (nobody gets a two-hour midweek easy run), and the ramp then climbs toward that peak —
    // exactly the order `longRunMinutes` uses, where `peakLong` is fully clamped before the ramp is
    // applied to it. Ramping first would instead ramp toward an unclamped number and then clip the
    // result, which for a high-mileage runner collapses the whole progression into the ceiling.
    const planned = Math.min(95, baseMin * (ctx.vScale ?? 1)) * (ctx.easyRamp ?? 1) * (ctx.taperMult ?? 1);
    // ⚠️ The compensation is applied LAST, inside the same floor and ceiling as everything else, and it
    // is BOUNDED to ±30% of the run it is adjusting. Unbounded, a week whose quality session is a pair
    // of hill sprints would have handed a three-day runner the whole 40-minute shortfall on one easy
    // day — turning a compensation into a bigger swing than the one it set out to remove.
    const share = easyDays.length ? qualityDeficitMin / easyDays.length : 0;
    const adjusted = planned + Math.max(-planned * 0.3, Math.min(planned * 0.3, share));
    let minutes = Math.max(20, Math.min(95, Math.round(adjusted)));
    // ⚠️ THE FIRST EASY DAY IS THE HILL-SPRINT DAY, and the seventh-day recovery jog still wins over
    // it — a seventh running day exists to circulate blood on tired legs, and putting maximal sprints
    // on it is the one thing that would defeat the point of having it.
    // ⚠️ A RUNNER WITH ONE EASY DAY KEEPS THE WEEK THE ROTATION WOULD HAVE GIVEN THEM STRIDES.
    // Dedicating their ONLY easy slot every week leaves the flavour rotation with nothing to rotate:
    // measured on a 3-day 5 km plan, the plan then contains no relaxed-strides session ANYWHERE, so
    // `sessionLibrary`'s representative for "Easy + Strides" in the build-your-own picker becomes the
    // maximal hill-sprint session and a runner asking for strides is handed sprints. That is the exact
    // defect `repScore`'s band term exists to prevent, reached from the other side - by removing the
    // candidate rather than by mis-scoring it.
    // ⚠️ AND ALTERNATING BY WEEK PARITY WAS TRIED AND IS WORSE. The rotation is indexed by the week,
    // so handing it only EVEN weeks hands it only even pool positions - and the relaxed-strides
    // flavour sits at an odd one, so it became unreachable rather than rare. Ask the rotation what it
    // would have produced and stand aside on exactly those weeks.
    // ⚠️ THE RULE IS NOT GATED ON HOW MANY EASY DAYS THERE ARE, and gating it that way shipped the
    // same defect on a 4-day plan. The rotation index is `index + ei` and the pool is EIGHT long while
    // deloads fall every FOUR weeks - so for an odd `ei` the strides position aliases exactly onto the
    // deload weeks, where `canStride` is false and the pool is the four-item one. Measured on a 4-day
    // 5 km block: 24 strides-typed sessions and not one of them relaxed strides. Standing aside
    // wherever the rotation would have chosen strides removes the aliasing as a class rather than
    // patching the arithmetic of one case.
    const rotWouldStride = easyVariantIsStrides(ctx.paces, index + ei, canStride, ctx.easyOnly);
    const hillReps = ei === sprintSlot && !seventh && !weekAlreadyClimbs && !rotWouldStride
      ? hillSprintDose(wp, index, ctx.returning)
      : 0;
    // ⚠️ 2026-12-01 (owner, the speed-work audit): THE TAPER KEEPS ITS STRIDES. `canStride` is base and build only, so
    // from the first taper week to the race a runner did no fast relaxed running at all outside one hard session — and a
    // taper's job is freshness WITH sharpness. The first easy day of each taper week is "easy + strides" (6 × 20″),
    // never the seventh-day recovery jog, never for a runner coming back (the same rule as `canStride`), and the
    // race-eve shakeout carries four (`shakeoutSession`). The strides' jogs come out of the run's own easy minutes.
    const taperStrides = wp.phase === "taper" && ei === 0 && !seventh && !ctx.returning && !ctx.easyOnly;
    const make = (m: number) => (seventh
      ? recoveryRun(ctx.paces, m)
      : hillReps > 0
        ? easyHillStrides(ctx.paces, m, hillReps)
        : taperStrides
          ? easyRun(ctx.paces, m, true)
          : easyVariant(ctx.paces, m, index + ei, canStride, ctx.easyOnly));
    let built = make(minutes);
    // ⚠️ MEASURE THE SESSION THAT WAS BUILT, NOT THE MINUTES ASKED FOR. "37′ easy + strides" and
    // "37′ easy + hill sprints" are LONGER than 37 minutes — the strides and the walk-backs are added
    // on top (documented at length elsewhere in this file: STRIDES ADD TIME; THE RAISE DOES NOT), and
    // `moderateRun` covers 1.09x the ground per minute because it runs at threshold + 60 rather than
    // at easy pace. Measured with the cap applied to the request instead of the result: 5,824 weeks of
    // 112,640 stay inverted on distance and 887 on the clock, and the flavours are exactly those two.
    if (ctx.easyCapMin != null || ctx.easyCapKm != null) {
      const over = () => (ctx.easyCapMin != null && sessionMinutes(built) > ctx.easyCapMin + 1e-9)
        || (ctx.easyCapKm != null && sessionKm(built) > ctx.easyCapKm + 1e-9);
      // The 20-minute floor still wins: a capped easy day may become short, never a non-run.
      // ⚠️ AND THIS PARTICULAR COPY OF IT HAS NO OBSERVABLE FAILURE MODE — recorded so nobody
      // "verifies" it by deleting it. Lowered to 8, the plan is identical across 3,600 plans / 88,800
      // weeks on every instrument, because the cap never has to walk down that far: measured over
      // 241,903 easy / recovery / strides runs, NONE is under 20 minutes and the shortest is exactly
      // 20.0. The floor that produces that 20.0 is the outer `Math.max(20, …)` on `minutes` above,
      // which IS load-bearing (drop it and a down-scaled runner's race week produces 11-minute
      // non-runs). This one is the same rule restated where the loop could otherwise walk past it.
      while (over() && minutes > 20) built = make(--minutes);
    }
    sessions.push(built);
    dayOf.push(d);
  });

  // ⚠️ §10 PIECE 3 — A REBUILD WEEK'S STAND-INS, ON THE HARD SESSIONS' OWN DAYS: "the hard session's day becomes an easy run".
  // ⚠️ THEIR OWN DAYS, NOT THE EASY DAYS: the easy-day list has four slots (the week's hard days are a separate list), so a
  // stand-in drawn from it left a six-day runner's Rebuild week one run short — five runs, measured. Each is the ground the
  // session would have covered, at easy pace (standInMin), never longer than a usual easy run, and held to the long run like
  // any easy run (the belt). No other week has any: replacedByEasy is 0.
  for (let qi = 0; qi < replacedByEasy; qi++) {
    // A lighter week's stand-in is a lighter week's easy run at most (the deload's own 32, as its other easy runs).
    const usualMax = Math.min(95, (wp.isDeload ? 32 : 45) * (ctx.vScale ?? 1)) * (ctx.easyRamp ?? 1);
    let m = Math.max(20, Math.min(95, Math.round(Math.min(standInMin, usualMax))));
    let built = easyRun(ctx.paces, m, false);
    if (ctx.easyCapMin != null || ctx.easyCapKm != null) {
      const over = () => (ctx.easyCapMin != null && sessionMinutes(built) > ctx.easyCapMin + 1e-9)
        || (ctx.easyCapKm != null && sessionKm(built) > ctx.easyCapKm + 1e-9);
      while (over() && m > 20) built = easyRun(ctx.paces, --m, false);
    }
    sessions.push(built);
    dayOf.push(qualityDays[qi]!);
  }

  // ⚠️ THE MARATHON-PACE BLOCK IS SIZED NOW, AGAINST THE WEEK AS BUILT (withMarathonPaceBlock): every run in it is in
  // place, and strength and mobility, still to come, cover no ground. The long run is the first session pushed.
  if (ctx.mpShare != null && sessions[0]?.type === "long") {
    const weekKm = sessions.reduce((m, s) => m + (s.trainingDistanceMeters ?? s.estimatedDistanceMeters ?? 0), 0) / 1000;
    sessions[0] = withMarathonPaceBlock(sessions[0], weekKm, Math.max(ctx.longMin, ctx.longMinFloor ?? 0), ctx);
  }

  // Strength (shares days with runs, per the research brief's weekly structure).
  addStrength(wp, ctx, sessions, dayOf, layout);

  // Optional mobility: the first free day, or — when there is no free day — the lightest running
  // day.
  //
  // ⚠️ A SEVEN-DAY WEEK HAS NO FREE DAY, so `find` returned undefined and mobility silently
  // vanished for exactly the runners carrying the most load. Strength already shares days with runs
  // by design; mobility riding along with the recovery jog is the same trade and a better one than
  // dropping it. It goes on the LAST easy slot, which is the recovery day at seven days and the
  // shortest easy run otherwise — never on a quality or long day.
  const used = new Set(dayOf);
  const mobDay = MOB_PREF_REL.map((r) => dayRel(longDay, r)).find((d) => !used.has(d))
    ?? (easyDays.length ? easyDays[easyDays.length - 1] : undefined);
  if (mobDay !== undefined) {
    const mob = mobilitySession();
    sessions.push(mob);
    dayOf.push(mobDay);
    used.add(mobDay);
  }

  // Rest on remaining empty days.
  for (let d = 0; d < 7; d++) {
    if (!used.has(d)) {
      sessions.push(restDay());
      dayOf.push(d);
      used.add(d);
    }
  }

  const finalized = finalize(sessions, dayOf, startDateIso);
  const plannedDistanceMeters = finalized.reduce((m, s) => m + sessionVolumeMeters(s), 0);
  const qualitySessionCount = countQuality(finalized);

  // ⚠️⚠️ POST-CONDITION (2026-12-01, the speed-work changes): THE LONG RUN'S WORK GIVES WAY BEFORE THE WEEK GOES UNDER THE
  // EASY FLOOR. The owner's changes made the long runs carry more — a marathon-pace block up to a quarter of the week, a
  // half's goal-pace finish up to 45′ — and measured with nothing else changed, weeks under the 68% floor went 24 → 46
  // of 18,216, every new one a week whose long run carried that work (a fast four-day marathoner's marathon-pace week at
  // 65.8%, a five-day half runner's peak at 66.9%). So a week under the floor is rebuilt ONCE with its long run's work
  // trimmed by exactly what the floor needs (`longWorkCapMin`), and the midweek sessions — the plan's key sessions —
  // stay as they are. The rebuild is this same function: one definition of a week, not a second assembly path.
  // ⚠️ ONLY THE LONG RUN'S WORK MOVES, AND NEVER BELOW TEN MINUTES ON A HALF OR MARATHON (`longRunFor`'s cap10), so a
  // week whose deficit lies elsewhere is left exactly as it was — this is not a licence to reshape weeks. A short race's
  // steady finish, which is aerobic support, may go altogether.
  if (ctx.easyFloor != null && ctx.longWorkCapMin == null) {
    const d = computeDistribution(finalized);
    const longS = finalized.find((s) => s.type === "long");
    if (longS && d.totalSeconds > 0 && d.easy < ctx.easyFloor) {
      // Work as the distribution counts it in a long run: steps at RPE 4 and up.
      const workSec = longS.steps.reduce((t, st) => t + ((st.targetRpe?.min ?? 0) >= 4 ? (st.durationSeconds ?? 0) : 0), 0);
      if (workSec > 0) {
        // Half a point over the floor, so rounding the block to whole minutes cannot land it back under.
        const shortSec = (ctx.easyFloor + 0.005 - d.easy) * d.totalSeconds;
        const capMin = Math.max(0, Math.floor((workSec - shortSec) / 60));
        return buildWeek(index, startDateIso, wp, { ...ctx, longWorkCapMin: capMin });
      }
    }
  }

  return {
    index,
    startDateIso,
    phase: wp.phase,
    isDeload: wp.isDeload,
    focus: weekFocus(wp, ctx),
    sessions: finalized,
    plannedDistanceMeters: Math.round(plannedDistanceMeters),
    qualitySessionCount,
  };
}

/**
 * Put the goal race on its actual date in the final week, and make the days around it make sense.
 *
 * ⚠️ Before this existed the race was not in the plan AT ALL — `goal.raceDateIso` only aligned the
 * last week to a Monday and printed a date in the header. Whatever the rotation happened to place
 * on race day was prescribed instead. Measured on real plans: a Sunday race got a 51-minute LONG
 * RUN on race day; a Wednesday race got a recovery jog on the day and the long run four days AFTER
 * the race; and 6 of 49 race-day/long-run-day combinations put a 10 x 1' VO2 session the day
 * before. That last one is not untidy, it is a bad prescription.
 *
 * Three rules, in order:
 *   1. Race day IS the race. Whatever sat there is replaced.
 *   2. Nothing follows it. Sessions after race day in that week become rest — you have raced.
 *   3. The day before is a shakeout at most. Any quality session there is replaced by rest.
 * Strength and mobility are cleared from race day and the day before too: nobody lifts the day
 * before a goal race.
 */
function applyRaceDay(weeks: PlannedWeek[], goal: Goal, paces: TrainingPaces, runOk: (dow: number, iso?: string) => boolean = () => true): void {
  const last = weeks[weeks.length - 1];
  if (!last) return;
  const raceDow = dayOfWeekMondayZero(goal.raceDateIso);
  // The final week is aligned to the race's own Monday, so the race must fall inside it. If some
  // future change breaks that, do nothing rather than write the race onto the wrong day.
  if (daysBetween(last.startDateIso, goal.raceDateIso) !== raceDow) return;

  const label = RACE_LABELS[goal.distance] ?? goal.distance;

  // ⚠️ THE EVE IS NOT ALWAYS IN THE RACE WEEK. For a MONDAY race raceDow is 0, so `raceDow - 1` is
  // -1 and matches no dayOfWeek at all — while the real day before is the SUNDAY of the PREVIOUS
  // week, which this function never opened. Rule 3 therefore did nothing for one weekday in seven.
  // Measured across 4 events x 7 race weekdays x 7 long-run days: 10 of 196 plans put a
  // HARD_BEFORE_RACE session on race eve and every single one was a Monday race — worst case, a
  // 98-minute LONG RUN the day before a marathon. Resolve the eve as a (week, day) pair; an index
  // into the final week cannot express it.
  const eve: { week: PlannedWeek; dow: number } | null =
    raceDow > 0 ? { week: last, dow: raceDow - 1 }
    : weeks.length > 1 ? { week: weeks[weeks.length - 2]!, dow: 6 }
    : null;

  // ⚠️ Rule 3 has a POSITIVE half: the day before is "a shakeout at most", not a void. Clearing the
  // eve to nothing is what the code used to do, and for a Monday race the session being cleared is
  // the previous week's LONG RUN — so that whole week lost its aerobic backbone and its easy
  // fraction fell to 66.7%, under the intensity floor, in a week that still held a race-specific
  // session. A 20-minute jog the day before a goal race is ordinary practice, keeps the week honest,
  // and is what the rule always claimed to prescribe.
  let clearedEve = false;
  const kept = last.sessions.filter((s) => {
    if (s.dayOfWeek > raceDow) return false;               // rule 2: nothing after the race
    if (s.dayOfWeek === raceDow) return false;             // rule 1: race day is the race
    if (eve && eve.week === last && s.dayOfWeek === eve.dow && HARD_BEFORE_RACE.has(s.type)) {
      clearedEve = true;                                   // rule 3
      return false;
    }
    return true;
  });
  // ⚠️ R9a: THE SHAKEOUT IS A RUN, SO ONLY ON A DAY THE RUNNER CAN RUN. Strength is in HARD_BEFORE_RACE and may sit on any
  // day, so a lift cleared from an unticked eve would otherwise have become a run there. With no ticks, runOk is always yes.
  if (clearedEve && eve && runOk(eve.dow, last.startDateIso) && !kept.some((s) => s.dayOfWeek === eve.dow)) {
    kept.push(shakeoutSession(paces, last.startDateIso, eve.dow));
  }

  const race: Session = {
    ...raceDay(paces, goal.distance, label),
    id: sessionIdFor(last.startDateIso, raceDow, "race"),
    dayOfWeek: raceDow,
    source: "generated",
  };
  const filler: Session[] = [];
  for (let d = 0; d < 7; d++) {
    if (d === raceDow) continue;
    if (kept.some((s) => s.dayOfWeek === d)) continue;
    filler.push({
      ...restDay(),
      id: sessionIdFor(last.startDateIso, d, "rest"),
      dayOfWeek: d,
      source: "generated",
    });
  }
  last.sessions = [...kept, race, ...filler].sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  last.plannedDistanceMeters = Math.round(
    last.sessions.reduce((m, s) => m + sessionVolumeMeters(s), 0),
  );
  last.qualitySessionCount = last.sessions.filter(
    (s) => s.type === "threshold" || s.type === "vo2" || s.type === "race-specific",
  ).length;

  // Rule 3, applied across the week boundary for a Monday race. The eve session is replaced by rest
  // rather than dropped, so the week keeps all seven days like every other week in the plan.
  if (eve && eve.week !== last) {
    const w = eve.week;
    let replaced = false;
    w.sessions = w.sessions.flatMap((s) => {
      if (s.dayOfWeek !== eve.dow || !HARD_BEFORE_RACE.has(s.type)) return [s];
      // The first hard session on the eve becomes the shakeout; any others (strength beside a long
      // run) simply go, so the day holds one easy jog rather than a jog plus a lift.
      // R9a: on a day the runner cannot run, it simply goes (no run there).
      if (replaced || !runOk(eve.dow, w.startDateIso)) return [];
      replaced = true;
      return [shakeoutSession(paces, w.startDateIso, eve.dow)];
    });
    w.plannedDistanceMeters = Math.round(
      w.sessions.reduce((m, s) => m + sessionVolumeMeters(s), 0),
    );
    w.qualitySessionCount = w.sessions.filter(
      (s) => s.type === "threshold" || s.type === "vo2" || s.type === "race-specific",
    ).length;
  }
}

/**
 * The day before a goal race: legs turned over, nothing taken out of them.
 * ⚠️ WITH FOUR RELAXED STRIDES SINCE 2026-12-01 (owner, the speed-work audit): twenty seconds of quick, relaxed running,
 * four times, is the standard pre-race sharpener — it wakes the legs up without tiring them. A "strides" session is not
 * in `HARD_BEFORE_RACE`, by the same reasoning: strides are not hard work.
 */
function shakeoutSession(paces: TrainingPaces, weekStartIso: string, dow: number): Session {
  return {
    ...easyRun(paces, 20, true, 4),
    title: "Pre-race shakeout + strides",
    id: sessionIdFor(weekStartIso, dow, "shakeout"),
    dayOfWeek: dow,
    source: "generated",
  };
}

/**
 * Session types that must not sit the day before a goal race.
 * ⚠️ EXPORTED SO THE APP HAS NO SECOND COPY. Moving a session a week earlier or later (stage B4) can
 * land one on race eve, and the app refuses exactly this set there — a list typed out again in the app
 * is the one that goes stale when a type is added here.
 */
export const HARD_BEFORE_RACE: ReadonlySet<SessionType> = new Set<SessionType>([
  "threshold", "vo2", "race-specific", "long", "strength",
]);

const RACE_LABELS: Record<string, string> = {
  "1mile": "1 mile", "5k": "5K", "10k": "10K", half: "Half marathon", marathon: "Marathon",
};

const DAY_LABEL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** A goal race named inside a sentence ("on the way to your half marathon"). */
const RACE_IN_A_SENTENCE: Record<string, string> = {
  "1mile": "mile", "5k": "5K", "10k": "10K", half: "half marathon", marathon: "marathon",
};

/**
 * B7 — WHERE A SMALLER RACE MAY GO, AND HOW FAR (PLAN.md: "shorter than A; week ≥ 2; ≤ last non-taper week").
 * Read off the plan's own weeks, so the app's pickers and the generator ask one question.
 *  - SHORTER THAN THE GOAL RACE: a B-race is a step on the way, never the destination.
 *  - FROM WEEK 2: week 1 is the run-in, and often a part week.
 *  - ⚠️ 2026-12-03 — NEVER IN A ROAD'S WALK-RUN OR REBUILD WEEKS (NO_B_RACE_STAGE): those weeks are getting started and
 *    coming back, easy running only, and a runner there is offered no parkrun test either (blockTestsFor). On a road the
 *    window opens on the first week after them — and it covers the WHOLE road, Base included (generateRoadPlan places it
 *    there: the owner's parkrun on a Base Saturday came out as a rest day, because only the race block was ever asked).
 *  - TO THE LAST WEEK BEFORE THE TAPER, which belongs to the goal race — and never within three days of race
 *    week, so the two days of recovery after it stay out of race week too (a one-week taper's last non-taper
 *    week ends the day before race week begins). With a two-week taper that is at least 14 days before a Sunday
 *    goal race: Runna's own "not within 7-10 days of the A race", read here from this plan's taper rather than
 *    a number typed again.
 * Null when no day, or no distance, fits.
 */
/** A road's stages that hold no B-race: getting started and coming back (secondaryRaceWindow). */
const NO_B_RACE_STAGE: ReadonlySet<StageKind> = new Set<StageKind>(["walkrun1", "walkrun2", "rebuild"]);
export function secondaryRaceWindow(
  weeks: PlannedWeek[],
  goal: Goal,
): { fromIso: string; toIso: string; distances: RaceDistanceKey[] } | null {
  const distances = (Object.keys(RACE_DISTANCES_M) as RaceDistanceKey[])
    .filter((k) => RACE_DISTANCES_M[k] < RACE_DISTANCES_M[goal.distance]);
  if (weeks.length < 3 || !distances.length) return null;
  const monday = (iso: string) => addDays(iso, -dayOfWeekMondayZero(iso));
  let lastBuild = -1;
  for (let i = weeks.length - 2; i >= 1; i--) if (weeks[i]!.phase !== "taper") { lastBuild = i; break; }
  let first = 1;
  while (first < weeks.length && NO_B_RACE_STAGE.has(weeks[first]!.stage as StageKind)) first++;
  if (lastBuild < first) return null;
  const fromIso = monday(weeks[first]!.startDateIso);
  let toIso = addDays(monday(weeks[lastBuild]!.startDateIso), 6);
  const cap = addDays(monday(goal.raceDateIso), -3);
  if (cap < toIso) toIso = cap;
  return toIso >= fromIso ? { fromIso, toIso, distances } : null;
}

/**
 * B7 — A SMALLER RACE INSIDE THE PLAN reshapes the weeks around it, from the engine's own parts (PLAN.md B7):
 *  - THE WEEK BEFORE is the engine's own easier week (easeWeek, reason "race"), unless it is already a recovery
 *    week, which is lighter than easing would make it;
 *  - RACE WEEK keeps ONE sharpener (the taper's own session, on the day of its first hard session at least two
 *    days out), cuts its easy and long running by the B distance's race-week multiplier (the taper's own last
 *    entry), puts the race on the day at the runner's predicted pace FOR THAT DISTANCE — a 10K before a half is
 *    not run at half-marathon pace — and keeps anything hard off the day before (the goal race's own rule 3,
 *    with its shakeout; for a Monday race the eve is the Sunday of the week before);
 *  - THE DAY AFTER is rest and THE DAY AFTER THAT a 25-minute recovery jog, in whichever week they fall; the rest
 *    of the next week is the plan's own.
 * Every week it touches is marked (secondaryRace), for the app and for the progression audit.
 * ⚠️ ONLY INSIDE secondaryRaceWindow. Outside it, or for a distance not shorter than the goal, NOTHING changes:
 * the goal race's week and its taper belong to the goal race.
 * ⚠️ NO HARD DAY IS EVER ADDED NEXT TO ANOTHER. The race takes its own day, the day before holds nothing hard and
 * the day after holds nothing; the sharpener stays on a day that already held a hard session, and every other
 * change only takes work away.
 */
function applySecondaryRace(weeks: PlannedWeek[], goal: Goal, paces: TrainingPaces, sr: SecondaryRace,
  runOk: (dow: number, iso?: string) => boolean = () => true): void {
  // 2026-12-04: a 5K on a day easyRaceDays allows (a road's Rebuild weeks) is run easy, never raced (applyEasyRace).
  if (applyEasyRace(weeks, goal, paces, sr)) return;
  const win = secondaryRaceWindow(weeks, goal);
  if (!win || !win.distances.includes(sr.distance) || sr.dateIso < win.fromIso || sr.dateIso > win.toIso) return;
  const monday = (iso: string) => addDays(iso, -dayOfWeekMondayZero(iso));
  const weekOf = (iso: string) => weeks.find((w) => monday(w.startDateIso) === monday(iso));
  const ri = weeks.findIndex((w) => monday(w.startDateIso) === monday(sr.dateIso));
  if (ri < 1) return;
  const label = RACE_LABELS[sr.distance] ?? sr.distance;
  const isQuality = (s: Session) => s.type === "threshold" || s.type === "vo2" || s.type === "race-specific";
  const gen = (c: SessionContent, w: PlannedWeek, dow: number, type: string): Session =>
    ({ ...c, id: sessionIdFor(w.startDateIso, dow, type), dayOfWeek: dow, source: "generated" });
  const touched = new Set<PlannedWeek>();
  const mark = (w: PlannedWeek, role: "before" | "race" | "after") => {
    w.secondaryRace = { role, distance: sr.distance, dateIso: sr.dateIso };
  };

  // The week before: the engine's own easier week.
  const before = weeks[ri - 1]!;
  if (!before.isDeload) {
    const eased = easeWeek(before, "race");
    if (eased.triggered) {
      // Its long run stays its longest run: easeWeek holds every eased week to that (the owner's ruling, 2026-10-05).
      before.sessions = eased.week.sessions;
      before.focus = `Easier week — so you arrive at your ${label} fresh`;
      touched.add(before);
    }
  }
  mark(before, "before");

  // Race week.
  const rw = weeks[ri]!;
  const raceDow = dayOfWeekMondayZero(sr.dateIso);
  const mults = taperFor(sr.distance).volumeMultiplierByWeek;
  const mult = mults[mults.length - 1] ?? 0.55;
  const sharpener = rw.sessions
    .filter((s) => isQuality(s) && s.dayOfWeek <= raceDow - 2)
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek)[0];
  const kept: Session[] = [];
  let clearedEve = false;
  for (const s of rw.sessions) {
    if (s.type === "rest" || s.dayOfWeek === raceDow) continue;   // race day is the race; rest days refill below
    if (isQuality(s)) {                                             // one sharpener, and no other hard work
      if (s === sharpener) kept.push(gen(taperSession(paces), rw, s.dayOfWeek, "vo2"));
      continue;
    }
    if (s.dayOfWeek === raceDow - 1 && HARD_BEFORE_RACE.has(s.type)) { clearedEve = true; continue; }
    // ⚠️ SHORTENED FOR REAL (2026-11-18): this scaled only the figures, so race week's runs were cut on the card and run
    // in full — the one paper-only trim the survey found among sessions the engine builds (see shortenSession).
    kept.push(s.type === "long" || AEROBIC_RUN_TYPES.has(s.type) ? shortenSession(s, mult) : s);
  }
  if (clearedEve && runOk(raceDow - 1, rw.startDateIso) && !kept.some((s) => s.dayOfWeek === raceDow - 1)) {
    kept.push(shakeoutSession(paces, rw.startDateIso, raceDow - 1));
  }
  const center = paces.predictedRaceTimes[sr.distance] / (RACE_DISTANCES_M[sr.distance] / 1000);
  kept.push({
    ...gen(raceDay({ ...paces, goalRace: { minSecPerKm: center - 3, maxSecPerKm: center + 3 } }, sr.distance, label),
      rw, raceDow, "race"),
    title: `${label} race`,
    description: `A race on the way to your ${RACE_IN_A_SENTENCE[goal.distance] ?? goal.distance}. Warm up, race it at ` +
      "the pace on this card, and let the next two days bring you back: your main race is still to come.",
  });
  rw.sessions = kept;
  rw.focus = `${label} race on ${DAY_LABEL[raceDow]} — sharpen, race, then recover`;
  touched.add(rw);
  mark(rw, "race");

  // The eve of a Monday race is the Sunday of the week before.
  if (raceDow === 0) {
    let replaced = false;
    before.sessions = before.sessions.flatMap((s) => {
      if (s.dayOfWeek !== 6 || !HARD_BEFORE_RACE.has(s.type)) return [s];
      if (replaced || !runOk(6, before.startDateIso)) return [];
      replaced = true;
      return [shakeoutSession(paces, before.startDateIso, 6)];
    });
    touched.add(before);
  }

  // The two days after it, in whichever week they fall: rest, then a 25-minute recovery jog.
  for (const n of [1, 2]) {
    const iso = addDays(sr.dateIso, n);
    const w = weekOf(iso);
    if (!w) continue;
    const dow = dayOfWeekMondayZero(iso);
    w.sessions = w.sessions.filter((s) => s.dayOfWeek !== dow);
    // R9a: the recovery jog is a run — only on a day the runner can run; otherwise the day stays empty (rest).
    if (n === 2 && runOk(dow, w.startDateIso)) w.sessions.push(gen(recoveryRun(paces, 25), w, dow, "recovery"));
    touched.add(w);
  }
  const after = weeks[ri + 1];
  if (after && ri + 1 < weeks.length - 1) mark(after, "after");

  // Seven days a week from the week's own first day, in order, and its figures re-derived (the one definition).
  for (const w of touched) {
    const first = monday(w.startDateIso) === w.startDateIso ? 0 : dayOfWeekMondayZero(w.startDateIso);
    for (let d = first; d < 7; d++) {
      if (!w.sessions.some((s) => s.dayOfWeek === d)) w.sessions.push(gen(restDay(), w, d, "rest"));
    }
    w.sessions.sort((a, b) => a.dayOfWeek - b.dayOfWeek);
    w.plannedDistanceMeters = Math.round(w.sessions.reduce((m, s) => m + sessionVolumeMeters(s), 0));
    w.qualitySessionCount = w.sessions.filter(isQuality).length;
  }
}

/**
 * 2026-12-04 — AN EASY PARKRUN IN REBUILD (the owner: "allow an easy parkrun in Rebuild weeks", the day after Rebuild
 * was closed to races — secondaryRaceWindow, test/b-race-road.test.ts). Rebuild is coming back, easy running only, so a
 * 5K there is never raced: it is run at an easy, chatting pace, and the week does not grow around it.
 *  - ONLY A 5K (a parkrun is the one the app offers there), only where a 5K is shorter than the goal (a B-race at all),
 *    only in REBUILD (walk-run weeks are getting started: still none) and never in the plan's first week (the window's
 *    own rule).
 *  - ⚠️ ONLY ONCE THE LONGEST RUN IN THE 30 DAYS BEFORE IT REACHES PARKRUN_MIN_LONGEST_KM (about 4.5 km) — the rule,
 *    and the evidence (Frandsen 2025: a run more than 10% longer than the longest of the last 30 days), that hold back
 *    a parkrun TEST (blockTestsFor). Read off the plan's own runs; nothing before the plan counts.
 *  - ⚠️ NEVER LONGER THAN THE WEEK'S LONG RUN, which stays the week's longest run (the owner's ruling, 2026-10-05).
 * Where it goes, on its day:
 *  - the LONG RUN: the 5K is run inside it — the same minutes and steps; the words say so;
 *  - an EASY or RECOVERY run: the 5K takes its place;
 *  - no run (rest, mobility, strength): the 5K is added, and the week's easy or recovery run NEAREST to it comes off
 *    (the earlier of two as near), so the week keeps its number of runs. With none to give up, the day is not offered.
 * Nothing else in the plan moves. The session carries `easyRace`; its week `secondaryRace.role === "easy"`.
 */
type EasyRacePlace = { week: number; dow: number; kind: "long" | "replace" | "swap"; target?: Session; drop?: Session };
const EASY_RACE_DISTANCE: RaceDistanceKey = "5k";
function easyRacePlace(weeks: PlannedWeek[], goal: Goal, iso: string): EasyRacePlace | null {
  const easyM = RACE_DISTANCES_M[EASY_RACE_DISTANCE];
  if (!(easyM < RACE_DISTANCES_M[goal.distance])) return null;
  const monday = (d: string) => addDays(d, -dayOfWeekMondayZero(d));
  const wi = weeks.findIndex((w) => monday(w.startDateIso) === monday(iso));
  const w = weeks[wi];
  if (wi < 1 || !w || w.stage !== "rebuild" || iso < w.startDateIso) return null;
  const dow = dayOfWeekMondayZero(iso);
  // The longest run in the 30 days before the day (checkpoint.ts's LONGEST_RUN_WINDOW_DAYS), from the plan's own weeks.
  const from = addDays(iso, -30);
  let longest = 0;
  for (const x of weeks) {
    const m = monday(x.startDateIso);
    if (addDays(m, 6) < from || m > iso) continue;
    for (const s of x.sessions) {
      const d = addDays(m, s.dayOfWeek);
      if (d >= from && d < iso) longest = Math.max(longest, sessionVolumeMeters(s));
    }
  }
  if (longest < PARKRUN_MIN_LONGEST_KM * 1000) return null;
  const long = w.sessions.find((s) => s.type === "long");
  if (long && sessionVolumeMeters(long) < easyM) return null;
  const onDay = w.sessions.filter((s) => s.dayOfWeek === dow);
  const longToday = onDay.find((s) => s.type === "long");
  if (longToday) return { week: wi, dow, kind: "long", target: longToday };
  const run = onDay.find((s) => AEROBIC_RUN_TYPES.has(s.type));
  if (run) return { week: wi, dow, kind: "replace", target: run };
  if (onDay.some((s) => sessionVolumeMeters(s) > 0)) return null;   // some other run on the day: not this rule's to reshape
  const drop = w.sessions
    .filter((s) => AEROBIC_RUN_TYPES.has(s.type) && !s.keyRun && !s.newDay)
    .sort((a, b) => Math.abs(a.dayOfWeek - dow) - Math.abs(b.dayOfWeek - dow) || a.dayOfWeek - b.dayOfWeek)[0];
  return drop ? { week: wi, dow, kind: "swap", drop } : null;
}
/** The days a 5K goes into this plan as an easy run (applyEasyRace) — for the app's parkrun picker. Empty without Rebuild. */
export function easyRaceDays(weeks: PlannedWeek[], goal: Goal): string[] {
  const out: string[] = [];
  // Every week asked: which stage may hold one is easyRacePlace's rule alone, written once.
  for (const w of weeks) {
    const m = addDays(w.startDateIso, -dayOfWeekMondayZero(w.startDateIso));
    for (let d = 0; d < 7; d++) if (easyRacePlace(weeks, goal, addDays(m, d))) out.push(addDays(m, d));
  }
  return out;
}
/** Places a B-race as an easy run where easyRacePlace allows it; false (and nothing changed) everywhere else. */
function applyEasyRace(weeks: PlannedWeek[], goal: Goal, paces: TrainingPaces, sr: SecondaryRace): boolean {
  if (sr.distance !== EASY_RACE_DISTANCE) return false;
  const at = easyRacePlace(weeks, goal, sr.dateIso);
  if (!at) return false;
  const w = weeks[at.week]!;
  const label = RACE_LABELS[sr.distance] ?? sr.distance;
  const why = "These are Rebuild weeks, easy running only, so it is run at an easy, chatting pace, not raced.";
  if (at.kind === "long") {
    const s: Session = { ...at.target!, title: `Long run with a ${label} inside it`, easyRace: true,
      description: `Run your ${label} (a parkrun, say) as part of this long run, at the same easy pace: jog there, or keep ` +
        `going after the finish, to make up the time. ${why}` };
    w.sessions = w.sessions.map((x) => (x === at.target ? s : x));
  } else {
    // EXACTLY 5 KM, on its one step and in both figures: an easy run built from minutes lands on the nearest 100 m (4.9 km
    // at some paces — the screenshot said so), and the gate above weighs the long run against 5 km itself.
    const easyM = RACE_DISTANCES_M[sr.distance];
    const mid = (paces.easy.minSecPerKm + paces.easy.maxSecPerKm) / 2;
    const c = easyRun(paces, Math.round((easyM / 1000) * mid / 60));
    const s: Session = {
      ...c,
      steps: c.steps.map((st) => (st.kind === "steady" ? { ...st, distanceMeters: easyM } : st)),
      estimatedDistanceMeters: easyM, trainingDistanceMeters: easyM, estimatedDurationSeconds: Math.round((easyM / 1000) * mid),
      title: `${label} at an easy pace`, easyRace: true,
      description: `Your ${label} this week (a parkrun, say). ${why} Start near the back and enjoy it.`,
      id: sessionIdFor(w.startDateIso, at.dow, "easy"), dayOfWeek: at.dow, source: "generated",
    };
    w.sessions = w.sessions
      .filter((x) => x !== at.target && x !== at.drop && !(x.type === "rest" && x.dayOfWeek === at.dow)).concat([s]);
  }
  w.focus = `${label} on ${DAY_LABEL[at.dow]}, run easy: Rebuild weeks have no races`;
  w.secondaryRace = { role: "easy", distance: sr.distance, dateIso: sr.dateIso };
  const first = addDays(w.startDateIso, -dayOfWeekMondayZero(w.startDateIso)) === w.startDateIso ? 0 : dayOfWeekMondayZero(w.startDateIso);
  for (let d = first; d < 7; d++) {
    if (!w.sessions.some((s) => s.dayOfWeek === d)) w.sessions.push({ ...restDay(), id: sessionIdFor(w.startDateIso, d, "rest"), dayOfWeek: d, source: "generated" });
  }
  w.sessions.sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  w.plannedDistanceMeters = Math.round(w.sessions.reduce((m, s) => m + sessionVolumeMeters(s), 0));
  w.qualitySessionCount = w.sessions.filter((s) => s.type === "threshold" || s.type === "vo2" || s.type === "race-specific").length;
  return true;
}

/** Trim week 1 to a pro-rata partial week when the plan starts mid-week (full weeks follow). */
function applyPartialFirstWeek(weeks: PlannedWeek[], startIso: string): void {
  const w0 = weeks[0];
  if (!w0) return;
  // Week starts are always Mondays; `off` is the start day's position within week 1 (0 = Monday).
  const off = daysBetween(w0.startDateIso, startIso);
  if (off <= 0 || off > 6) return; // starts on the Monday, or a lead-in gap precedes week 1
  const startDOW = dayOfWeekMondayZero(startIso);
  w0.sessions = w0.sessions.filter((s) => s.dayOfWeek >= startDOW);
  w0.startDateIso = startIso;
  w0.plannedDistanceMeters = Math.round(
    w0.sessions.reduce((m, s) => m + sessionVolumeMeters(s), 0),
  );
  w0.qualitySessionCount = w0.sessions.filter(
    (s) => s.type === "threshold" || s.type === "vo2" || s.type === "race-specific",
  ).length;
  w0.focus = `Partial first week — picking up from ${DAY_LABEL[startDOW]}. Full weeks begin Monday.`;
}

/**
 * A planned session's id: its calendar week's Monday, its day and its type — "2026-11-02-d1-threshold".
 *
 * ⚠️⚠️ THE CALENDAR WEEK, NEVER THE WEEK'S NUMBER IN THE BLOCK. The app rebuilds the plan from today on
 * every launch, so once a block has begun it is a week shorter every Monday and every later week's
 * number drops by one: the session that was "w3-d1-threshold" on Sunday was "w2-d1-threshold" on the
 * Monday, and "w3-d1-threshold" then named a session a week later. Everything the app files against an
 * id — a day the runner dragged a session to, a skip, a time of day, a linked run, a swapped exercise —
 * pointed at the wrong week or at nothing. Measured 2026-10-02 on a 12-week half: the strength session on
 * Tue 20 Oct was w4-d1-strength that day, w3-d1-strength from Monday 5 Oct and w2-d1-strength from Monday
 * 12 Oct. A week's Monday is
 * counted back from race week and does not move when the block shrinks, so an id now names one calendar
 * session for the life of the plan.
 * ⚠️ UNIQUE WITHIN A PLAN for the same reason the number was: a week holds at most one session of a type
 * on a day. Normalised to the Monday, because a one-week plan's only week starts on the start day.
 */
export function sessionIdFor(weekStartIso: string, dow: number, type: string): string {
  return `${addDays(weekStartIso, -dayOfWeekMondayZero(weekStartIso))}-d${dow}-${type}`;
}

function finalize(contents: SessionContent[], dayOf: number[], weekStartIso: string): Session[] {
  return contents
    .map((c, i) => ({
      ...c,
      id: sessionIdFor(weekStartIso, dayOf[i]!, c.type),
      dayOfWeek: dayOf[i]!,
      source: "generated" as const,
    }))
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek);
}

/**
 * What counts as a quality session, in ONE place.
 * ⚠️ It was written out three times — the main track's week, `enforceLongRunIsLongest`'s two repairs
 * and `applyPartialFirstWeek` — and the beginner week hardcoded `0`. The beginner track now carries
 * quality, so a fourth copy is a fourth chance to disagree about what a hard session is.
 */
function countQuality(sessions: { type: SessionType }[]): number {
  return sessions.filter(
    (s) => s.type === "threshold" || s.type === "vo2" || s.type === "race-specific",
  ).length;
}

// ---- beginner assembly ----------------------------------------------------

const lerp = (a: number, b: number, f: number) => a + (b - a) * Math.max(0, Math.min(1, f));

// Rotating pools of beginner session flavours — every run day of the week draws a different one so a
// plan never repeats the same session two days (or two weeks) running.
/**
 * ⚠️⚠️ THE BEGINNER TRACK'S ONE QUALITY SESSION A WEEK (owner, 2026-09-01: "i want to follow the books
 * recommendation"). Returns null for the weeks that carry none, which is most of the first quarter.
 *
 * THE SHAPE IS READ OFF HUDSON'S PLATES, and the three that matter disagree usefully:
 *   * "10K Level 1" states the rule outright — ONE quality session a week, every week, with the support
 *     work coming "from the fast end downward" and GOAL pace arriving only in the final specific block.
 *   * "5K Level 1" gives the sequence: three weeks of nothing, then fartlek growing by duration, then
 *     hill repetitions by effort, then flat intervals, then true goal-pace work.
 *   * ⚠️ AND THE ch11 "Freshman Plan" — the book's most beginner-like plan, twelve weeks for somebody
 *     brand new — carries **hill sprints and fartlek and NOTHING ELSE**: no intervals, no threshold, no
 *     goal-pace work at all, and its fartlek is at 5 km pace throughout rather than 1500m.
 *
 * Our runner sits between the Freshman and Level 1 — Level 1 opens at a four-mile long run, at or above
 * where this track FINISHES for a 5 km — so the diet is Freshman-weighted with Level 1's sharp end:
 * a long introductory period, then fartlek for the bulk of the block, then goal-pace intervals in the
 * peak, and a short sharpener in the taper (his race week is run FASTER than race pace).
 *
 * ⚠️ DRIVEN BY `ctx.begFrac`, THE SAME DELOAD-AWARE RAMP FRACTION THE LONG RUN USES. Keying the stages
 * on the calendar week would advance them through a deload, which is the defect `rampFractions` exists
 * to fix — and it would make the introduction point depend on block length rather than on how far
 * through their build the runner actually is.
 */
const BEG_INTRO_FRAC = 0.25;

function beginnerQualityFor(
  wp: AnnotatedWeek,
  index: number,
  ctx: WeekContext,
  runWalk: boolean,
): SessionContent | null {
  // ⚠️ RUN-WALK BEGINNERS GET NONE, the same scoping decision as the hill-sprint staple and for the
  // same reason: somebody who cannot yet run twenty minutes continuously is below the lowest tier the
  // book addresses, and their plan is already interval-shaped. Hudson's own Freshman Plan — for a
  // runner brand new to structured training — still assumes continuous easy runs of three miles.
  if (runWalk) return null;
  // ⚠️ AND A RUNNER RETURNING FROM A BREAK GETS NONE, matching `beginnerHillDose`. Coming back is not
  // the moment to meet fast running for the first time.
  // ⚠️⚠️ B14 (owner, 2026-11-18, STAGES.md decision 1): ON A ROAD THIS IS PER STAGE, NOT PER PLAN. A Rebuild week is
  // built with `returning` set whoever the runner is — Rebuild is "no fast running" — and a Base week without it, so
  // the harder sessions return once the runner has passed the Rebuild checkpoint. Off a road, `returning` is still the
  // comeback answer for the whole block, exactly as before. The wording goes to the clinical reviewer before release.
  if (ctx.returning) return null;
  const frac = Math.min(1, Math.max(0, ctx.begQualFrac ?? ctx.begFrac ?? 1));
  // The introductory period: easy running and hill sprints only. Hudson's Level 1 gives it three weeks
  // of twelve (25%) and the Freshman Plan six of twelve (50%); this is the more forward of the two,
  // because unlike the Freshman Plan our runner has a race to reach.
  if (frac < BEG_INTRO_FRAC) return null;

  const p = ctx.paces;
  // ⚠️ A DELOAD KEEPS ITS QUALITY SESSION AT A REDUCED DOSE, which is Hudson's own absorb week (10K
  // Level 1 week 9 keeps the intervals and eases the SUNDAY instead) and this engine's own deload
  // bargain — volume down, one hard session kept. The dose has to come down with it: leaving a
  // full-length session in a shrunken week raises the hard FRACTION, which is exactly how the easy
  // floor breaks. The fartlek is the gentlest of the three, so it is what an eased week draws.
  if (wp.isDeload) return begFartlek(p, 4, 30);
  // ⚠️ THE TAPER IS A SHORT SHARPENER, AND FASTER THAN RACE PACE ON PURPOSE. Both Level 1 plans invert
  // their specificity in race week — "1 mile @ 5K-3K pace, then 8 x 400m @ 5K pace" before a 10 km —
  // so the taper draws the 5 km-effort fartlek rather than the goal-pace session.
  if (wp.phase === "taper") return begFartlek(p, 4, 30);

  // The specific block: goal race pace, reps LENGTHENING as they thin, which is Hudson's own
  // progression (12 x 400m, then 6 x 800m, then 5 x 1K). Timed rather than measured — see
  // `begIntervals` for why a distance dose cannot work across our range of beginners.
  if (wp.phase === "peak") {
    const LADDER: Array<[number, number]> = [[6, 60], [5, 90], [5, 120], [4, 180]];
    const rung = LADDER[Math.min(LADDER.length - 1, Math.max(0, wp.ordinalInPhase - 1))]!;
    return begIntervals(p, rung[0], rung[1]);
  }

  // Base and build: the Freshman diet. Fartlek at 5 km effort, growing by DURATION (30" -> 45") and in
  // count (4 -> 8), which is that plan's own progression.
  // ⚠️ HILL REPETITIONS EVERY FOURTH QUALITY WEEK, so eleven fartleks in a row do not become the whole
  // block. Hudson alternates them into Level 1 at weeks 7 and 9, and they are the safest session of the
  // three: prescribed by EFFORT, so they cannot be wrong about a beginner's fitness.
  const g = (frac - BEG_INTRO_FRAC) / Math.max(0.01, 1 - BEG_INTRO_FRAC);
  if (index % 4 === 3) {
    return begHillReps(p, Math.round(lerp(6, 8, g)), Math.round(lerp(45, 60, g) / 5) * 5);
  }
  return begFartlek(p, Math.round(lerp(4, 8, g)), Math.round(lerp(30, 45, g) / 5) * 5);
}

const RW_FLAVOURS = [rwSteady, rwLadder, rwExplore, rwBuildup];
const CONT_FLAVOURS = [
  (p: TrainingPaces, m: number) => easyRun(p, m, false),
  contPickups,
  contProgression,
  contExplore,
];

/**
 * How long a continuous beginner's ordinary (non-long) run is this week.
 *
 * ⚠️ ONE DEFINITION, READ BY BOTH BUILDERS. `beginnerRun` sizes its own runs and the hill-sprint day
 * has to match them, so a second copy of `lerp(22, 38, f)` here would be two answers to one question -
 * and the day they drifted, a beginner's sprint day would silently be a different length from the easy
 * run beside it. The ease multiplier belongs inside it for the same reason.
 */
function beginnerEasyMin(f: number, ease: boolean, roadMin?: number): number {
  // B14: a road's foundation sets this week's length itself (WeekContext.begEasyMin), aimed at the race block's own
  // first week; the beginner track keeps its ramp. One definition either way, eased the same way.
  const minutes = roadMin != null ? Math.round(roadMin) : Math.round(lerp(22, 38, f));
  return ease ? Math.round(minutes * 0.75) : minutes;
}

/**
 * How many hill sprints a BEGINNER's week carries, or 0 for none.
 *
 * ⚠️ SMALLER AND SLOWER TO BUILD THAN THE MAIN TRACK: one sprint in week one, one more every three
 * weeks, settling at four. The main track starts at two and settles at six. The effort of a single
 * sprint is the same at every level - what a new runner cannot absorb is the NUMBER of them.
 *
 * ⚠️ CONTINUOUS BEGINNERS ONLY, AND THAT IS A DELIBERATE NARROWING OF THE METHOD. A run-walk beginner
 * is somebody who cannot yet run twenty minutes without stopping, which is below the lowest tier any
 * of this is written for - their whole plan is already interval-shaped and their first job is to
 * become a continuous runner. Their sessions are built by RW_FLAVOURS and there is no run-walk hill
 * format, so this is a scoping decision rather than an oversight, and it is the owner's to overturn.
 *
 * ⚠️ AND NOT ON AN EASED WEEK. `ease` is a deload or a taper week, where the whole point is to take
 * load off - adding contacts there is the one thing that would defeat it.
 */
function beginnerHillDose(weekIndex: number, runWalk: boolean, ease: boolean, returning: boolean): number {
  if (runWalk || ease || returning) return 0;
  return Math.min(4, 1 + Math.floor((weekIndex - 1) / 3));
}

// One beginner running session — a run–walk progression, or short continuous easy running for those
// who can already jog. `f` is 0→1 across the plan; runs lengthen and (for run–walk) walks shrink.
// `flavour` selects which format so sessions vary; the weekly long run uses its own long format.
/**
 * Interpolate GEOMETRICALLY, so each step is the same PERCENTAGE bigger than the last.
 *
 * ⚠️ A straight `lerp` front-loads its growth, which is exactly backwards for a beginner. Ramping the
 * long run 30 → 112 minutes linearly over 33 weeks made the early steps the steepest in percentage
 * terms: week 5 went 3.5 km → 4.1 km, a **17% jump**, against the report's 1.10 single-session
 * guardrail — and the runner least able to absorb it is the one four weeks into their first plan.
 * Same start, same destination, constant 4% a week instead.
 */
function geomLerp(from: number, to: number, f: number): number {
  if (from <= 0 || to <= 0) return lerp(from, to, f);
  return from * Math.pow(to / from, f);
}

function beginnerRun(
  paces: TrainingPaces,
  f: number,
  long: boolean,
  runWalk: boolean,
  ease: boolean,
  flavour: number,
  longPeakMin: number,
  longMinFloor?: number,
  capMin?: number,
  ladderMin?: number,
  roadEasyMin?: number,
  walkRun?: WalkRunLevel,
): SessionContent {
  // ⚠️ ONLY THE LONG RUN IS EVENT-AWARE. The midweek runs stay on their original gentle ramp: what a
  // new runner needs on a Tuesday is the habit, and it is the same habit whatever they have entered.
  // Stretching every session toward the race is how a beginner plan becomes an intermediate one.
  // §10: a walk-run block's week is its level's own sessions (WALKRUN_LEVELS), not this ramp.
  if (runWalk && walkRun) {
    return long ? walkRunSession(paces, walkRun.long, walkRun.longWalk, walkRun.keyMin) : walkRunSession(paces, walkRun.run, walkRun.walk);
  }
  if (runWalk) {
    const runSec = Math.round(lerp(60, 300, f) / 15) * 15; // 1′ → 5′ run
    const walkSec = Math.max(30, Math.round(lerp(90, 45, f) / 15) * 15); // 90″ → 45″ walk
    // ⚠️ `targetRunMin` is the RUNNING minutes, and it aims at the SAME endpoint as the continuous
    // track, not a discounted one. The first version scaled it to 0.75 on the reasoning that a
    // run-walker covers less ground per minute — which is true and points the other way: the walk
    // breaks add time without adding much distance, so covering 8 km takes MORE session, not less.
    // Measured, the discount left a "just getting started" runner at 4.8 km before a 5 km and 6.2 km
    // before a 10 km, both under the report's Beginner bands; at parity they reach 6.2 and 8.2.
    const rwPeak = Math.max(14, longPeakMin);
    let targetRunMin = long ? geomLerp(Math.min(14, rwPeak), rwPeak, f) : lerp(10, 26, f);
    if (ease) targetRunMin *= 0.7;
    const spec = { runSec, walkSec, targetRunMin };
    return long ? rwLong(paces, spec) : RW_FLAVOURS[flavour % RW_FLAVOURS.length]!(paces, spec);
  }
  // ⚠️ THE LADDER IS BUILT ONCE FOR THE WHOLE PLAN (see `quantisedLadder`) because whole-minute
  // rounding on a beginner's short runs breaches the 1.10 guardrail by itself. `ladderMin` is this
  // week's rung; the local derivation below is the fallback for any caller without a plan-wide view,
  // and it must stay in step with the ladder — both read `beginnerOpenMin`.
  let minutes = long
    ? (ladderMin ?? Math.round(geomLerp(beginnerOpenMin(longPeakMin), longPeakMin, f)))
    : beginnerEasyMin(f, false, roadEasyMin);
  if (ease) minutes = long ? Math.round(minutes * 0.75) : beginnerEasyMin(f, true, roadEasyMin);
  // ⚠️ AFTER the ease multiplier, not before: a deload or taper week is meant to be shorter than the
  // week beside it, and a floor applied first would be scaled straight back out of existence.
  // `enforceLongRunIsLongest` never asks for a floor on an eased week, so this only ever binds where
  // the two ramps genuinely crossed. Clamped to the endpoint by the caller, never here.
  if (long && longMinFloor != null) minutes = Math.max(minutes, Math.round(longMinFloor));
  // ⚠️ AND THE CAP IS ON MINUTES, NOT ON `f`. Winding the ramp position back bottoms out at
  // `lerp(22, 38, 0)` = 22 minutes, so on a beginner DELOAD — where the long run is eased to 15 or 16
  // — the midweek run could not be brought under it and the week stayed inverted whatever was asked.
  // Measured: every one of the 24 residual beginner weeks was a deload for that reason.
  // ⚠️ THE FLOOR IS 8, AND IT IS MEASURED RATHER THAN CHOSEN. At 10 the last six inverted beginner
  // weeks in the whole sweep were an 18:00-5k "beginner" on a 5 km goal, week 4, a DELOAD: an
  // 11-minute long run beside a "10′ easy + gentle pickups" that BUILDS to 11 minutes and covers
  // 34 metres more, because the pickups are added on top and run faster than easy. Nine is what closes
  // it and eight is the margin; measured, nothing in the sweep is ever prescribed below 10 minutes.
  if (!long && capMin != null) minutes = Math.max(8, Math.min(minutes, Math.floor(capMin)));
  return long ? longRun(paces, minutes) : CONT_FLAVOURS[flavour % CONT_FLAVOURS.length]!(paces, minutes);
}

function beginnerFocus(wp: AnnotatedWeek, runWalk: boolean): string {
  if (wp.isDeload) return "Lighter week on purpose — this is when your body turns the work into fitness";
  if (wp.phase === "taper") return "Ease down — stay fresh for your goal";
  return runWalk
    ? "Run–walk foundation — build the habit and let running feel easy"
    : "Easy aerobic base — steady, comfortable running you can chat through";
}

function buildBeginnerWeek(
  index: number,
  startDateIso: string,
  wp: AnnotatedWeek,
  ctx: WeekContext,
  rampWeeks: number,
  runWalk: boolean,
): PlannedWeek {
  // ⚠️ THE RAMP REACHES ITS ENDPOINT AT THE LAST HARD WEEK — not the last week, and not the last
  // non-taper week either. `structuredWeeks` was the denominator first, so f only hit 1 in race week,
  // which is a taper week and eased by 25%. Switching to the non-taper count was still wrong: the
  // final non-taper week is usually a DELOAD, also eased, so the endpoint landed on a week that then
  // had 25% taken off it. Measured, a beginner 5 km block aimed at 6.0 km and delivered 5.8. Ramp to
  // the last week that is neither taper nor deload, and everything after it eases down FROM the
  // destination rather than toward it.
  // ⚠️ THE FRACTION IS PASSED IN (see `rampFractions`), because a deload must not advance it. The
  // endpoint reasoning above is unchanged; what changed is which weeks count toward reaching it.
  const f = rampWeeks <= 1 ? 0.5 : Math.min(1, Math.max(0, ctx.begFrac ?? 1));
  const ease = wp.isDeload || wp.phase === "taper";
  // R9a: the one layout, as buildWeek asks it (with no ticks: the fixed steps, and runningDaysFor's own count).
  // R9c: on this week's own ticks, as buildWeek.
  if (ctx.athlete.availableDaysBefore) ctx = { ...ctx, athlete: athleteDaysAt(ctx.athlete, startDateIso) };
  const layout = dayLayoutFor(ctx.athlete, runningDaysFor(ctx.athlete));
  const runningDays = layout.runs;
  const longDay = layout.long;

  const sessions: SessionContent[] = [];
  const dayOf: number[] = [];

  // The weekly long, gentle session (on the athlete's chosen long-run day).
  // ⚠️ THE BEGINNER TRACK HAS THE SAME TWO-RAMPS DEFECT AS THE MAIN ONE, and nobody had measured it:
  // the long run opens at 45% of its own endpoint while the midweek runs open at a flat 22 minutes,
  // so a "just getting started" 5 km plan hands out a 21-minute long run beside a 25-minute easy run.
  // Measured over 4,128 beginner weeks: 7.95% inverted, mean shortfall 2.4 minutes, worst 1.28x.
  // `longMinFloor` is what `enforceLongRunIsLongest` uses to close it, clamped to this track's own
  // endpoint — see that function. Run–walk plans are untouched and cannot be affected: every session
  // in one is typed `easy`, so they contain no long run to be longest.
  sessions.push(beginnerRun(ctx.paces, f, true, runWalk, ease, 0, ctx.longMin, ctx.longMinFloor, undefined,
    ease && !ctx.easeFromRung ? undefined : ctx.begLongMin, undefined, ctx.walkRun));
  dayOf.push(longDay);

  // Other easy days — each draws a different flavour, and the set rotates every week.
  const easyDays = layout.begEasy.slice(0, runningDays - 1);
  // ⚠️⚠️ ONE QUALITY SESSION A WEEK, ON THE FIRST EASY SLOT — which with the default Sunday long run is
  // TUESDAY, and Tuesday is where Hudson's 5K Level 1 puts it in all twelve weeks (his 10K Level 1 uses
  // Wednesday and moves to Tuesday in race week). `BEG_EASY_REL` is [2, 4, 6], so the week reads
  // Sun long / Tue quality / Thu sprints / Sat easy — his own layout, with a rest day between every run.
  // ⚠️ IT NEEDS TWO EASY SLOTS TO EXIST, or a runner who asked for the minimum days gets a week of
  // nothing but a long run and an interval session. `runningDays` is `min(4, max(2, daysPerWeek))`, so
  // two days a week reaches here with a single easy slot.
  const quality = easyDays.length >= 2 ? beginnerQualityFor(wp, index, ctx, runWalk) : null;
  // ⚠️ AND THE SPRINT DAY MOVES RATHER THAN BEING LOST. Hudson never puts hill sprints on the quality
  // day — Level 1 hangs them off the Monday, Thursday or Saturday easy run — and dropping them on every
  // quality week would undo the weekly staple the previous change measured into place.
  const sprintSlot = quality ? 1 : 0;
  easyDays.forEach((d, ei) => {
    if (quality && ei === 0) {
      // ⚠️ NOT PUT THROUGH THE EASY-RUN CAP BELOW. That cap exists to keep the long run the longest run
      // of its week, and a quality session is deliberately outside that invariant on both tracks — the
      // main one measures it over easy running only, for the same reason.
      sessions.push(quality);
      dayOf.push(d);
      return;
    }
    // ⚠️ THE FIRST EASY DAY IS THE HILL-SPRINT DAY, the same slot and the same reasoning as the main
    // track: neuromuscular work is worth having every week or it is worth nothing, and a beginner's
    // stride is the one that has most to gain. `beginnerHillDose` returns 0 for a run-walk beginner,
    // an eased week and anyone returning, so those weeks fall through to the ordinary rotation.
    // ⚠️ AND THE CAP LOOP STILL HAS TO REACH IT. `make` is called repeatedly with a shrinking cap when
    // a stated mileage binds, so the hill session has to be built INSIDE it - hoisting the choice out
    // would leave the sprint day as the one session a low-mileage beginner's cap never trimmed.
    const begHills = ei === sprintSlot ? beginnerHillDose(index, runWalk, ease, ctx.returning ?? false) : 0;
    const make = (cap?: number) => (begHills > 0
      ? contHillSprints(ctx.paces, Math.min(cap ?? Infinity, beginnerEasyMin(f, ease, ctx.begEasyMin)), begHills)
      : beginnerRun(ctx.paces, f, false, runWalk, ease, index + ei, ctx.longMin, undefined, cap, undefined, ctx.begEasyMin, ctx.walkRun));
    let built = make();
    if (ctx.easyCapMin != null || ctx.easyCapKm != null) {
      // The belt, for the weeks the lift cannot reach: a deload (never lifted, by design), and the
      // late weeks where the long run already sits at this track's own endpoint — a fast beginner's
      // 5 km endpoint is ~36 minutes while the midweek ramp arrives at 38. The BUILT session is what
      // is measured, because `contProgression` and `contPickups` cover more ground per minute than
      // plain easy running, so the distance ruler can bind while the clock does not.
      const over = () => (ctx.easyCapMin != null && sessionMinutes(built) > ctx.easyCapMin + 1e-9)
        || (ctx.easyCapKm != null && sessionKm(built) > ctx.easyCapKm + 1e-9);
      let cap = Math.min(sessionMinutes(built), ctx.easyCapMin ?? Infinity);
      while (over() && cap > 8) built = make(--cap);
    }
    sessions.push(built);
    dayOf.push(d);
  });

  // General, gentle strength (no heavy lifting for a brand-new runner) — themed variants rotate.
  // ⚠️ THE COUNT COMES FROM THE ONE DEFINITION NOW, and the beginner branch inside it reproduces the
  // literal that used to live here. `BEG_STRENGTH_REL` supplies two slots, so a request for three or
  // four is honoured up to what the track can place — exactly how running days already behave.
  {
    const strengthCount = strengthSessionsFor(ctx.athlete, wp);
    BEG_STRENGTH_REL.map((r) => dayRel(longDay, r)).slice(0, strengthCount).forEach((d, si) => {
      if (!dayOf.includes(d)) {
        sessions.push(generalStrengthSession(index + si));
        dayOf.push(d);
      }
    });
  }

  // Optional mobility on a free day — theme rotates by week.
  const used = new Set(dayOf);
  const mobDay = MOB_PREF_REL.map((r) => dayRel(longDay, r)).find((d) => !used.has(d));
  if (mobDay !== undefined) {
    sessions.push(mobilitySession(index));
    dayOf.push(mobDay);
    used.add(mobDay);
  }

  for (let d = 0; d < 7; d++) {
    if (!used.has(d)) {
      sessions.push(restDay());
      dayOf.push(d);
      used.add(d);
    }
  }

  const finalized = finalize(sessions, dayOf, startDateIso);
  const plannedDistanceMeters = finalized.reduce((m, s) => m + sessionVolumeMeters(s), 0);
  return {
    index,
    startDateIso,
    phase: wp.phase,
    isDeload: wp.isDeload,
    focus: beginnerFocus(wp, runWalk),
    sessions: finalized,
    plannedDistanceMeters: Math.round(plannedDistanceMeters),
    // ⚠️ DERIVED, NOT HARDCODED 0. It was `0` because the beginner track carried no quality at all;
    // it now does (see `beginnerQualityFor`), and a hardcoded zero would have made every downstream
    // reader — the week summary, `addDayOffer`'s evidence, the adapt modules — believe otherwise.
    qualitySessionCount: countQuality(finalized),
  };
}

function qualitySessionsThisWeek(
  wp: AnnotatedWeek,
  runningDays: number,
  returning: boolean,
  vScale = 1,
  youth = false,
  hardDays: Athlete["hardDays"] = "balanced",
): number {
  /**
   * WARNING: ONE KEY DAY A WEEK FOR A 12-17 RUNNER, AND THIS IS A LOAD DECISION RATHER THAN AN
   * ARITHMETIC ONE. Measured on a 16-year-old's 10k block at five days: the week held a
   * race-specific session of 11.9 km and a VO2 session of 6.9 km beside a 13.1 km long run, with the
   * two remaining easy runs already squeezed to the 20-minute floor at 2.7 and 1.8 km. Two quality
   * sessions were 52% of the week's distance and three of the five days were hard -- an adult week
   * handed to a sixteen-year-old.
   *
   * WARNING: SHORTENING THEM INSTEAD WAS TRIED AND IT IS THE WRONG LEVER. A tighter work budget moved
   * the total by 0.6 km across 81 plans, because a quality session's WORK is already small -- what
   * makes it long is the warm-up, the recoveries and the cool-down around it. The count is what
   * carries the load, which is the same conclusion the volume lever above reached for a small week.
   *
   * WARNING: AND IT AGREES WITH THE EVIDENCE RATHER THAN ONLY WITH THE ARITHMETIC. Running-related
   * injury incidence in competitive adolescent distance runners is 68% and overwhelmingly overuse,
   * and injured runners run more than uninjured ones at the same age (YOUTH.md section 3). Hudson's
   * own most conservative plan carries one quality session a week.
   */
  if (youth) return 1;
  if (runningDays < 4) return 1; // low frequency → protect easy volume, one quality
  if (wp.isDeload) return 1;
  // ⚠️ A SMALL WEEK CANNOT CARRY TWO KEY DAYS — the same rule as the four-day cap below, measured in
  // volume rather than in days. Quality sessions come from the library at a fixed length whatever the
  // week around them weighs, so shrinking a plan shrinks only the easy running and the hard fraction
  // climbs by pure arithmetic. That is what made scaling down unsafe before: a runner who told us
  // they run 25 km/week got the same two threshold/VO2 sessions as one running 60, on half the base.
  // The evidence spec pairs a smaller week with FEWER key days for exactly this reason (Intermediate
  // 1–2, Advanced 2), and this is that lever. Peak weeks keep their second session: a short sharp
  // overload with the taper behind it is the intent, and volumeScale's own intensity check is what
  // actually guarantees the floor holds.
  if (vScale < 0.9 && wp.phase !== "peak") return Math.min(qualityByPhase(wp, returning), 1);
  // ⚠️ The four-day cap below is a CEILING applied to the phase's own answer, not a short-circuit
  // before it. Returning 1 up here overrode the base phase's pure-aerobic foundation block, which
  // deliberately returns 0 — so a beginner's first weeks gained a quality session they should not
  // have had.
  const byPhase = qualityByPhase(wp, returning);
  // Four runs a week cannot support two quality sessions: it leaves one easy run and the long run
  // to carry all the aerobic volume, and the week's easy fraction collapses towards half — far
  // under any pyramidal or polarized target. Such weeks get their second quality session only in
  // the peak block, where a short, sharp overload is the intent and the taper follows.
  if (runningDays === 4 && wp.phase !== "peak") return Math.min(byPhase, 1);
  // ⚠️ B8 — THE HARD-DAYS DIAL, AND ONLY WHERE THE WEEK CAN HONOUR IT (PLAN.md B8). By here the runner has five
  // days or more, is not in a recovery week, and the plan is not shrunk below 0.9: the young runner, the four-day
  // week and the small week have already been given their one hard day above, whatever the dial says.
  //   comfortable: one hard day a week outside the peak, which keeps its short, sharp two before the taper;
  //   challenging: the base gets a second after its foundation weeks — not for a runner coming back, whose
  //                second waits for the second half of the build. generatePlan holds the result to the
  //                balanced plan's intensity and falls back, with a note, when it would be worse.
  if (hardDays === "comfortable" && wp.phase !== "peak") return Math.min(byPhase, 1);
  if (hardDays === "challenging" && wp.phase === "base" && byPhase === 1 && runningDays >= 5 && vScale >= 0.9 && !returning) return 2;
  return byPhase;
}

function qualityByPhase(wp: AnnotatedWeek, returning: boolean): number {
  switch (wp.phase) {
    case "base": {
      // A long base opens with a pure-aerobic foundation block — consistency and volume before any
      // quality — then settles into one quality session. Short bases carry the single quality throughout.
      const foundationWeeks = wp.phaseTotal >= 8 ? Math.round(wp.phaseTotal * 0.3) : 0;
      return wp.ordinalInPhase <= foundationWeeks ? 0 : 1;
    }
    case "build":
      // Returning athletes add the second quality only in the second half of the build.
      if (returning && wp.ordinalInPhase <= Math.ceil(wp.phaseTotal / 2)) return 1;
      return 2;
    case "peak":
      return 2;
    case "taper":
      return 1;
  }
}

function qualityContentsFor(
  wp: AnnotatedWeek,
  weekIndex: number,
  count: number,
  ctx: WeekContext,
): SessionContent[] {
  const p = ctx.paces;
  const isShortEvent =
    ctx.goal.distance === "5k" || ctx.goal.distance === "10k" || ctx.goal.distance === "1mile";
  const out: SessionContent[] = [];
  // What this week can safely be given. Filtering the format pool by phase is what makes a large
  // session library actually reachable: selection is `variant % pool.length`, so one flat pool
  // longer than the plan leaves formats permanently unused.
  // Rotate by position WITHIN the phase, offset by a per-plan seed.
  //
  // Two problems this solves. Using the raw week index means the pool is walked in steps that skip
  // residues, so a pool longer than the phase leaves formats permanently unused; walking by
  // ordinal-in-phase steps through it one at a time instead. And seeding the start point from the
  // plan's own shape — phase length, training days, and the event being trained for — means two
  // different plans begin at different points in the pool. Across the range of plans people
  // actually build, every format gets used rather than the same prefix every time.
  const DISTANCE_SEED: Record<Goal["distance"], number> = { "1mile": 0, "5k": 2, "10k": 5, half: 8, marathon: 11 };
  const rot = wp.ordinalInPhase + wp.phaseTotal + ctx.athlete.daysPerWeek + DISTANCE_SEED[ctx.goal.distance];
  const EVENT_KM: Record<Goal["distance"], number> = { "1mile": 1.609, "5k": 5, "10k": 10, half: 21.0975, marathon: 42.195 };
  const fctx: FormatCtx = {
    phase: wp.phase,
    eventKm: EVENT_KM[ctx.goal.distance],
    isDeload: wp.isDeload,
    competitive: ctx.athlete.experience === "competitive",
    returning: ctx.returning,
    // ⚠️⚠️ THREE RUNS A WEEK CANNOT ABSORB THE LIBRARY'S BIGGEST FORMATS, and this is the same rule
    // `avoidBig` already states ("the week can't take one") reached from the other side: there it is
    // "another quality session is already here", here it is "there is nothing else here to carry the
    // week". A hand-authored format has a fixed structure, so its cost in minutes is whatever the
    // runner's pace makes it — and in a three-run week there are only two other runs to balance it.
    //
    // ⚠️ MEASURED, AND IT IS THE BLOCK-LENGTH CAP THAT EXPOSED IT. Capping the block changes the
    // format rotation's phase arithmetic, so different weeks draw different formats: a 3-day 5 km
    // competitive block drew an **85-minute threshold session** into week 9 beside a 38-minute easy
    // run and a 58-minute long run — 47% of the week in one session, and 65.7% easy against the
    // pyramidal floor's 68%. It is not a new class of defect (the audit records 38 such weeks across
    // 12,144), but it is a new instance and the sweep in `test/session-library.test.ts` asserts none.
    //
    // ⚠️ IT ONLY EVER REMOVES THE BIGGEST FORMATS, never adds anything, and `narrow` drops the filter
    // rather than emptying the pool — so a runner whose only eligible formats are big still gets one.
    avoidBig: dayLayoutFor(ctx.athlete, runningDaysFor(ctx.athlete)).runs <= 3,
    /**
     * WARNING: A 12-17 RUNNER'S QUALITY SESSION IS BUDGETED TOO, and without this the whole weekly
     * ceiling is unreachable rather than merely tight. Measured: with the long run capped and the easy
     * runs already at their 20-minute floor, a 16-year-old's week still came out 36.4 km against a
     * 32 km limit, because the quality sessions keep their full adult library length and vScale does
     * not reach them at all. The cap was not slightly missed; it was structurally unattainable.
     *
     * WARNING: HALF THE SESSION BUDGET, BECAUSE A QUALITY SESSION IS NOT ALL WORK. The ceiling is a
     * whole-outing distance; a quality session spends roughly half of it on the warm-up, the
     * recoveries and the cool-down. This is a PROXY -- work seconds standing in for total distance --
     * chosen because selectFormat already filters on work seconds and a second filter would be a
     * second answer. It is validated by measurement rather than by argument: the post-condition sweep
     * asserts the REAL constraint in kilometres, so a proxy that drifts fails there.
     */
    ...(youthQualityWorkCapSec(ctx) != null ? { maxWorkSec: youthQualityWorkCapSec(ctx)! } : {}),
  };

  // ⚠️ A MARATHON-PACE LONG RUN WEEK (marathonPaceWeeks): ONE midweek session, and a SHORT threshold — the build's small
  // formats (25′ continuous tempo, 2 × 10′ true tempo, 10′ steady → 10′ threshold), asked for by name of the phase that
  // has them, because no small threshold format lists "peak". The long run carries the week's race pace, up to a quarter
  // of its distance, so the midweek session keeps the threshold ticking over and nothing more (Pfitzinger's shape).
  if (ctx.mpShare != null) {
    out.push(thresholdSession(p, rot, { ...fctx, phase: "build", isDeload: true }));
    return out.slice(0, count);
  }

  if (wp.phase === "taper") {
    // ⚠️⚠️ A TAPER CUTS VOLUME AND HOLDS INTENSITY **AND SPECIFICITY**, AND THIS BRANCH USED TO DISCARD
    // THE SPECIFICITY ENTIRELY. It pushed `taperSession(p)` — one hardcoded `vo2-10x1`, identical for
    // every distance — so a marathon runner who had spent a whole block building goal-pace work was
    // handed one-minute VO2 reps for their final fortnight, and every trace of marathon pace vanished
    // exactly when it mattered most. Measured with the engine's own `computeDistribution` over a
    // 20-week block: **0 of 120 taper weeks contained any threshold or race-specific work, and 120 of
    // 120 contained VO2**, while `src/science/taper.ts`'s own notes promised "keep marathon-pace
    // touches" and "hold threshold intensity". Those notes were false as delivered.
    //
    // ⚠️ AND THE INTENSITY WAS NOT HELD EITHER, WHICH IS THE HALF THE COMMENT ABOVE CLAIMED. A
    // pre-race taper week carried **10 minutes** of moderate-or-hard running against a peak week's
    // 74–118 — 9% to 14% — where the taper meta-analysis (14 studies, Strong) has frequency and
    // intensity MAINTAINED while volume falls 41–60%. Ten minutes is not a maintained intensity; it
    // is a detraining week with one hard session bolted on.
    //
    // So the taper now draws what the PEAK phase would have drawn, at a reduced dose: `raceSpecificSession`,
    // the goal-pace work the block was built around.
    // ⚠️⚠️ FOR EVERY DISTANCE SINCE 2026-12-01 (owner, the speed-work audit). The 5 km and 10 km used to get a
    // small `vo2Session` here, because their race-specific pool then held only "3 × 10′ at goal race pace" —
    // thirty minutes at 5 km pace, longer than the race. They have their own sessions now (RACE_FORMATS), and
    // the smallest, "4 × 1 km at goal race pace", is exactly what coaches give in the week before a 5 km or a
    // 10 km: race pace practised weekly for the last four to six weeks, not only in the two or three peak weeks.
    //
    // ⚠️ RACE WEEK KEEPS `taperSession`, AND THAT IS DELIBERATE ON THREE COUNTS. It is the smallest
    // dose, which is the progressive shape the evidence asks for (bigger then smaller as the race
    // approaches, not a step); it is chosen BY ID rather than by a rotation index, so the one week
    // where a surprise is least welcome cannot get one — the reason that lookup exists is that
    // `vo2Session(p, 3)` was positional, and inserting any format above index 3 silently changed the
    // race-week session of every plan ever generated; and `test/session-library.test.ts` pins that
    // by-id guarantee, so the guard keeps a real caller rather than being orphaned.
    const raceWeek = wp.ordinalInPhase === wp.phaseTotal;
    if (raceWeek) {
      out.push(taperSession(p));
      return out.slice(0, count);
    }
    // ⚠️ THE POOL IS THE PEAK'S, NAMED EXPLICITLY RATHER THAN LEFT TO A FALLBACK. No quality format
    // lists "taper" in its `phases`, so a `phase: "taper"` filter empties the list and `narrow`
    // silently hands back the WHOLE pool — including the big formats. Asking for the peak's pool is
    // both what "hold the specificity" means and the only way the size preference below can bind.
    // ⚠️ `avoidBig`, NOT `isDeload`, AND THE DIFFERENCE IS MEASURED. `isDeload` prefers the SMALLEST
    // format in the pool; `avoidBig` merely drops the big ones. Measured on the spec's own quantity
    // (Z5-Z7, i.e. this engine's "hard" bucket) against a 5 km peak week's 25 hard minutes:
    // `isDeload` delivers 10 (41% of peak) and `avoidBig` delivers 15 (60%). The taper guard in the
    // handoff asks for 50-60% in the FIRST taper week falling to 35% later — and race week, which
    // keeps the smallest session of all, is the later one. So `avoidBig` here and `taperSession`
    // there is the progressive shape the evidence describes, rather than a step down to the floor
    // followed by nothing. The big formats stay out either way, which is the safety-relevant filter.
    const tctx: FormatCtx = { ...fctx, phase: "peak", isDeload: true };
    // ⚠️ UNDER 15 THE TAPER KEEPS ITS SMALL VO2 SESSION, the peak and build branches' rule (YouthLimits.allowRacePaceWork).
    // It could not fire here while a 5 km taper drew VO2 anyway; since the 5 km's first taper week is race pace, a
    // 12-year-old's would have been "4 × 1 km at goal race pace" — caught by test/youth-plan-limits.test.ts.
    const racePaceOk = youthLimitsFor(ctx.athlete.age)?.allowRacePaceWork ?? true;
    out.push(racePaceOk ? raceSpecificSession(p, rot, tctx) : vo2Session(p, rot, tctx));
    return out.slice(0, count);
  }
  if (wp.phase === "peak") {
    // The race-pace session is the week's centrepiece, so the supporting one steps back — but only
    // when the centrepiece is itself a big one. Capping it unconditionally made every peak-only big
    // format unreachable, because a peak week always carries two quality sessions.
    const sRot = rot + 5;
    const supportBig = isShortEvent ? vo2IsBig(sRot, fctx) : thresholdIsBig(sRot, fctx);
    const support = count >= 2 && raceIsBig(rot, fctx) && supportBig ? { ...fctx, avoidBig: true } : fctx;
    /**
     * WARNING: UNDER 15 THE SUPPORTING SESSION GOES FIRST, SO IT IS THE ONE THAT SURVIVES THE SLICE.
     * A youth week carries one quality session, and this branch pushes the race-pace one first -- so a
     * 12-year-old's single hard session was "8 x 1 km at goal race pace", 8.6 km against a 6 km
     * whole-session ceiling. See YouthLimits.allowRacePaceWork for why the research puts race-pace
     * rehearsal at 15 rather than 12: it is Hudson's own most conservative plan, which carries hill
     * sprints and fartlek and nothing else.
     * WARNING: ORDER, NOT OMISSION. Both are still pushed, so a 15-year-old or an adult with room for
     * two gets both exactly as before -- only which one the slice keeps changes.
     */
    const racePaceOk = youthLimitsFor(ctx.athlete.age)?.allowRacePaceWork ?? true;
    const racePace = () => raceSpecificSession(p, rot, fctx);
    const supporting = () => (isShortEvent ? vo2Session(p, sRot, support) : thresholdSession(p, sRot, support));
    if (racePaceOk) { out.push(racePace()); out.push(supporting()); }
    else { out.push(supporting()); out.push(racePace()); }
    return out.slice(0, count);
  }
  if (wp.phase === "build") {
    // ⚠️ LATE BUILD INTRODUCES GOAL PACE. Alternate weeks in the second half of the build, never on a deload:
    // an introduction, not a peak. For the half and marathon, goal pace is genuinely its own gear, slower than
    // threshold and quicker than easy, and nothing in base or build touched it — measured at 0.0% of running
    // time before this.
    // ⚠️⚠️ AND FOR THE 5 KM AND 10 KM TOO SINCE 2026-12-01 (owner, the speed-work audit). They were left out
    // because their only race-specific session was then "3 × 10′ at goal race pace" — thirty minutes at 5 km
    // pace, longer than the race — on the argument that their interval work already WAS the rehearsal. The
    // audit measured the cost: about 2.5 race-pace sessions in the last 8 weeks, all in the 2–3 peak weeks,
    // where coaches practise race pace weekly for 4–6 weeks. They have their own sessions now (RACE_FORMATS:
    // 5 × 1 km, 3 × 3 km, the cut-downs), so the build can introduce race pace as it does for the longer races.
    const lateBuild = wp.ordinalInPhase > Math.ceil(wp.phaseTotal / 2);
    // ⚠️ AND A 5 KM OR 10 KM RUNNER'S LAST TWO BUILD WEEKS ALWAYS — so race pace runs on from the build into the peak and
    // the taper, the 4–6 weeks coaches give it. Alternate weeks alone missed the whole build in 24 of 72 short-race plans
    // (measured on test/speed-work-race-specific.test.ts's grid): a short late build has one or two weeks, and the
    // rotation's parity can land on neither. The half and marathon keep alternate weeks — their long runs carry goal
    // pace through the build already.
    const buildEnd = isShortEvent && wp.ordinalInPhase >= wp.phaseTotal - 1;
    const introRace = lateBuild && !wp.isDeload && (rot % 2 === 0 || buildEnd);
    if (introRace) {
      const racePaceOk = youthLimitsFor(ctx.athlete.age)?.allowRacePaceWork ?? true;
      // ⚠️⚠️ WHICH RACE SESSION: THE BUILD'S RACE WEEKS TAKE TURNS — COUNTED, NEVER READ OFF `rot` (owner, 2026-12-02).
      // The gate above is `rot % 2 === 0` and a build's race pool is two formats, so `rot` as the format index was
      // ALWAYS 0 in exactly the weeks the gate let through: every half and marathon build race session was "3 × 10′ at
      // goal race pace" — 324 and 192 of them on a 3,072-plan grid, the cut-down never once — and 96 of 552
      // back-to-back build race sessions repeated the one before. The gate-and-position-correlated trap
      // `notes/plan-engine-models.md` records for the session library, in the one place it was not fixed.
      // ⚠️ NO FUNCTION OF `rot` ALONE CAN FIX IT: alternate weeks need f(r) ≠ f(r+2), and a short race's last two build
      // weeks need f(r) ≠ f(r+1) — with two formats those contradict. So this counts the race weeks before this one in
      // the build (the same rule, recovery weeks left out) and steps through the pool once per race week, from the
      // plan's own seed. WHICH weeks get race pace is untouched; only which session they draw.
      const seed = rot - wp.ordinalInPhase;
      const lateFrom = Math.ceil(wp.phaseTotal / 2);
      let introRank = 0;
      for (let o = lateFrom + 1; o < wp.ordinalInPhase; o++) {
        if (!(wp.phaseDeloads ?? []).includes(o) && ((o + seed) % 2 === 0 || (isShortEvent && o >= wp.phaseTotal - 1))) introRank++;
      }
      const raceVariant = seed + introRank;
      // ⚠️ A 10 KM RUNNER'S RACE PACE TAKES THE THRESHOLD SLOT AND THE VO2 SESSION STAYS. 10 km pace sits just
      // quicker than threshold, so it is the threshold work in race clothes; the VO2 session is the one thing
      // in the week it does not already cover. A 5 km runner's race pace IS VO2-pace work, so for them (and
      // for the half and marathon, below) it is the VO2 slot that gives way.
      if (ctx.goal.distance === "10k" && racePaceOk) {
        out.push(raceSpecificSession(p, raceVariant, fctx));
        if (count >= 2) out.push(vo2Session(p, rot + 5, fctx));
        return out.slice(0, count);
      }
      // ⚠️ On a two-quality week it replaces the VO2 slot, never the threshold one: threshold is the
      // backbone of a build phase for these events, and goal pace for a half or marathon is far closer
      // to what the VO2 work was buying than to what the tempo work is.
      // ⚠️ On a ONE-quality week it takes that slot outright. Written as "threshold, plus race-specific
      // if there is room", a three-day runner kept their threshold session and the race-pace one fell
      // off the end of `slice(0, count)` — so the runners with the fewest quality sessions, who most
      // need the one they get to be specific, were the only ones this never reached. Measured: half /
      // 3 days had goal pace on the long run and nowhere else.
      /**
       * WARNING: UNDER 15 THE THRESHOLD SESSION TAKES THE SLOT INSTEAD, and the comment above is
       * exactly why this branch needed its own fix rather than only the peak one: on a one-quality
       * week the race-pace session "takes that slot outright", and a 12-17 week is always a
       * one-quality week. See YouthLimits.allowRacePaceWork.
       */
      // WARNING: THE !racePaceOk ARM WAS UNREACHABLE UNTIL 2026-12-01 AND IS LIVE NOW. allowRacePaceWork is
      // false only under 15, where Y1 offers a 5k and nothing else — and this branch used to need a half or a
      // marathon. Since the 5 km gets race pace in the build, a 14-year-old's late-build week reaches it, and
      // the threshold session takes the slot exactly as the peak branch's identical rule always did. That is
      // why the line was kept when it could not fire: removing a safety line because it is currently
      // unreachable is how the next change quietly reopens the hole — and this change was that next change.
      if (count >= 2 || !racePaceOk) out.push(thresholdSession(p, rot, fctx));
      if (racePaceOk) out.push(raceSpecificSession(p, raceVariant, fctx));
      return out.slice(0, count);
    }
    if (count >= 2) {
      // Offset the two variants. With the same index, a given threshold format is locked to a given
      // VO2 format for the whole plan whenever the two pools happen to be the same length.
      // One big session a week is the load; two is how people get hurt.
      //
      // The cap applies only when BOTH slots would draw a big format. Capping the VO2 slot whenever
      // the threshold slot happened to be big made every big VO2 format unreachable: the two share
      // a rotation index, so "threshold is big" and "which VO2 format" are perfectly correlated.
      // The two indexes are also offset so a given threshold format is not welded to one VO2 format
      // for the life of the plan.
      const vRot = rot + 5;
      const bothBig = thresholdIsBig(rot, fctx) && vo2IsBig(vRot, fctx);
      out.push(thresholdSession(p, rot, fctx));
      out.push(vo2Session(p, vRot, bothBig ? { ...fctx, avoidBig: true } : fctx));
    } else {
      // Alternate the single quality session week to week.
      out.push(weekIndex % 2 === 0 ? vo2Session(p, rot, fctx) : thresholdSession(p, rot, fctx));
    }
    return out.slice(0, count);
  }
  // base: threshold-led (tempo/cruise/fartlek rotate); introduce VO2 flavour only in the latter part.
  const lateBase = wp.ordinalInPhase > Math.ceil(wp.phaseTotal / 2);
  // ⚠️ B8: A BASE WEEK ONLY EVER BUILT ONE, so "challenging" asked for two and got one — measured, 0 of 576 plans
  // gained a hard day. When it asks (qualitySessionsThisWeek), the base pairs them as the build does: threshold,
  // then VO2 offset in the rotation, and never two big sessions in one week. No other plan asks the base for two.
  if (count >= 2) {
    const vRot = rot + 5;
    const bothBig = thresholdIsBig(rot, fctx) && vo2IsBig(vRot, fctx);
    out.push(thresholdSession(p, rot, fctx));
    out.push(vo2Session(p, vRot, bothBig ? { ...fctx, avoidBig: true } : fctx));
    return out.slice(0, count);
  }
  out.push(lateBase && weekIndex % 2 === 0 ? vo2Session(p, rot, fctx) : thresholdSession(p, rot, fctx));
  return out.slice(0, count);
}

/**
 * WHICH easy day gets the hill sprints: the one furthest from the week's hard work.
 *
 * ⚠️⚠️ IT USED TO BE THE FIRST EASY DAY, WHICH IS THE WORST SLOT IN THE WEEK. Measured over 1,232
 * sprint days across 72 profiles: **74% fell the day AFTER a quality session** and **18% between two
 * of them**. The day after a hard session is a recovery day, and putting the week's only maximal
 * neuromuscular work on it is the one thing that undoes what the easy day is for. The layout makes it
 * inevitable rather than accidental: relative to the long run, quality sits at rel 2 and 4 and
 * `EASY_REL` opens at rel 3 - directly between them.
 *
 * ⚠️ NO SLOT IS CLEAR, so this is a least-bad choice and not a clean one. Three hard days in seven
 * means every easy day touches something. What the score encodes is that the two adjacencies are NOT
 * equally costly: the day AFTER hard work is compromised (that is the recovery the sprints would eat),
 * while the day BEFORE it is fine, because ten seconds of sprinting does not accumulate fatigue - the
 * whole reason this is the safe way to introduce intensity.
 *
 * ⚠️ THE DAYS THEMSELVES ARE NOT REORDERED, only the choice of which one carries the sprints.
 * `easyDays`' order drives the flavour rotation index (`index + ei`), so shuffling it would change
 * every other easy run in the plan for no reason - and the seventh-day recovery jog is identified by
 * being LAST in that list.
 */
function pickSprintSlot(
  easyDays: number[],
  hardDays: number[],
  seventhIdx: number,
  // ⚠️⚠️ WHETHER THIS SLOT IS THE ONE THE ROTATION WOULD HAVE GIVEN RELAXED STRIDES. Added 2026-09-01
  // with the block-length cap, and it recovers a real loss rather than tidying anything.
  //
  // The sprint day stands aside on a strides-rotation week so the plan still contains a relaxed-strides
  // session (without one, `sessionLibrary`'s "Easy + Strides" representative becomes the maximal
  // hill-sprint session and a runner asking for strides is handed sprints). But that rule was applied
  // to the CHOSEN slot only — so if the chosen slot happened to be the strides position, the sprints
  // were dropped from the week entirely, even with three other easy days sitting free. Capping the
  // block made that bite: measured, the staple fell to **53%** of eligible weeks at five or more days.
  //
  // Preferring a non-strides slot keeps BOTH: the strides flavour still lands on whichever day the
  // rotation put it, and the sprints move to another easy day. ⚠️ That is Hudson's own layout, not a
  // compromise — his Level 2 week 7 carries "5 miles + 7 × 8-sec. hill sprint" on the Monday AND
  // "6 miles + 10 × 100m strides" on the Friday. Both are neuromuscular work with near-zero aerobic
  // cost, on different days.
  //
  // ⚠️ IT IS A PREFERENCE, NOT A FILTER. With one easy day there is nowhere else to go, and the
  // caller's own stand-aside then keeps the strides week intact — which is the behaviour the measured
  // 3-day defect required. Returning -1 here instead would drop the sprints AND leave the caller no
  // way to tell "no slot" from "no good slot".
  wouldStride?: (ei: number) => boolean,
): number {
  const gap = (from: number, to: number) => (((to - from) % 7) + 7) % 7;
  let best = -1;
  let bestScore = -Infinity;
  easyDays.forEach((d, ei) => {
    if (ei === seventhIdx) return; // a seventh-day recovery jog is never the sprint day
    // Days since the most recent hard day, and days until the next one.
    let since = 7;
    let until = 7;
    for (const h of hardDays) {
      since = Math.min(since, gap(h, d));
      until = Math.min(until, gap(d, h));
    }
    // Recovery weighs more than freshness, so being clear of YESTERDAY's hard day counts double.
    // ⚠️ The strides term DOMINATES the adjacency score (max 21) rather than tie-breaking it, because
    // losing the sprint day altogether is a bigger cost than taking a slightly worse-placed one.
    const score = since * 2 + until + (wouldStride?.(ei) ? 0 : 100);
    if (score > bestScore) { bestScore = score; best = ei; }
  });
  return best;
}

/**
 * How many hill sprints this week carries, or 0 for none.
 *
 * ⚠️ THIS IS A WEEKLY STAPLE, NOT A ROTATION FLAVOUR, AND THAT IS THE WHOLE CHANGE. `easyHillStrides`
 * was one of EIGHT easy-run flavours, so a runner met it about one easy run in eight - measured on a
 * real 17-week block, six sessions in the whole plan, clustered in weeks 1-2 and 9-10. Short maximal
 * hill sprints are the cheapest neuromuscular work there is (10 seconds, no aerobic cost, gradient
 * caps the speed so the forces stay low) and their whole value is FREQUENCY: they are how running
 * economy and stride power improve week on week, and they do nothing at all as an occasional novelty.
 * So one easy day a week is dedicated to them and the rotation fills the rest.
 *
 * The dose earns its way up - 2 sprints in week one, one more every fortnight, settling at 6. That is
 * the same reasoning the phase gate below carries: connective tissue adapts more slowly than the
 * cardiovascular system, so the number of contacts is the thing to introduce gradually, never the
 * effort of each one.
 *
 * ⚠️ HELD THROUGH THE SHARPENING PHASE, not dropped at the end of build. A block that removes its
 * neuromuscular work exactly when the racing starts spends the last month losing what it built.
 *
 * ⚠️ AND EVERY REFUSAL IS THE ONE THE EASY-RUN FLAVOURS ALREADY HONOUR: nothing on a deload (an
 * absorption week is not the place to add contacts), nothing in the taper, and nothing at all for a
 * runner coming back from injury, whose tissue is the reason that rule exists.
 */
/**
 * ⚠️ ONE MORE SPRINT EVERY THREE WEEKS, NOT EVERY TWO, AND THE REASON IS THE DELIVERED SEQUENCE RATHER
 * THAN THE FORMULA. The dose is keyed on the CALENDAR week, so a week with no sprint day - a deload, a
 * week whose quality session is already hill work, a week the rotation would have given strides - still
 * advances it. Measured over 96 plans: at one more every two weeks, 72 transitions between consecutive
 * sprint days moved the dose by more than one, worst 3 -> 6 across a six-week gap. At one every three
 * weeks that falls to 18 with the same worst case; at four it is 9, but the dose then does not settle
 * until week 21, which is most of a whole block. Three also matches the beginner track's own cadence.
 * ⚠️ THE RESIDUAL IS DELIBERATE AND CONSISTENT WITH THE ENGINE. Every ramp here advances by the
 * calendar - `longRunMinutes` and `easyRampFor` both grow through weeks the runner may miss entirely -
 * and making this one uniquely absence-aware while the long run is not would be the inconsistency, on
 * the far smaller load: three extra sprints is about thirty seconds of running.
 */
const HILL_DOSE_EVERY = 3;

function hillSprintDose(wp: AnnotatedWeek, weekIndex: number, returning: boolean): number {
  if (returning || wp.isDeload || wp.phase === "taper") return 0;
  return Math.min(6, 2 + Math.floor((weekIndex - 1) / HILL_DOSE_EVERY));
}

/**
 * Would the easy-run rotation have produced RELAXED STRIDES for this slot?
 *
 * ⚠️ ASKED STRUCTURALLY, BY BUILDING THE SESSION AND LOOKING AT IT, never by indexing the pool. The
 * distinction that matters is paced repetitions (relaxed strides, run at repetition pace) against
 * unpaced ones (hill sprints, where the gradient sets the speed) - the same test `weekAlreadyClimbs`
 * uses. Comparing `idx % pool.length` against a hardcoded position would go stale the first time a
 * flavour was added to the pool, and it would go stale SILENTLY.
 *
 * The minute count is arbitrary: which flavour the rotation lands on does not depend on it.
 */
function easyVariantIsStrides(paces: TrainingPaces, idx: number, canStride: boolean, easyOnly?: boolean): boolean {
  const probe = easyVariant(paces, 40, idx, canStride, easyOnly);
  return (probe.steps ?? []).some((st) => st.kind === "rep" && st.targetPaceSecPerKm != null);
}

// Rotate easy-run flavours for non-beginners. All stay genuinely easy; strides only in base/build
// (neuromuscular work, near-zero aerobic cost), explore/plain anytime.
// ⚠️ HILL SPRINTS ARE NO LONGER IN THIS POOL, AND THAT IS DELIBERATE: THERE IS ONE PRODUCER OF THEM.
// `hillSprintDose` dedicates an easy day to them every week, so leaving them in the rotation as well
// meant two sources with different doses - the rotation always asked for the settled 6 while the
// staple was still building from 2, so a runner's third week could carry a 6-sprint session and their
// tenth a 4-sprint one. It also made the load-stacking guard unenforceable: `weekAlreadyClimbs` keeps
// the dedicated day off a week whose QUALITY session is already hill work, and the rotation would
// then put the sprints back on the next easy day regardless. Measured: 5k/4d week 10 carried a hill
// quality session and a 6-sprint easy day.
// ⚠️ The pool going from eight entries to seven changes which flavour each easy slot draws. That is a
// real difference to every plan and it is the point: the slot the sprints used to occupy is now spent
// on the other flavours, while the sprints themselves happen far more often than before.
function easyVariant(paces: TrainingPaces, minutes: number, idx: number, canStride: boolean, easyOnly?: boolean): SessionContent {
  // §10 piece 3 — a regular runner's Rebuild week: easy running only, so not the moderate gear or the progression.
  if (easyOnly) {
    const calm: ((p: TrainingPaces, m: number) => SessionContent)[] =
      [(p, m) => easyRun(p, m, false), (p, m) => contExplore(p, m), (p, m) => recoveryRun(p, m)];
    return calm[idx % calm.length]!(paces, minutes);
  }
  const pool: ((p: TrainingPaces, m: number) => SessionContent)[] = canStride
    ? [
        (p, m) => easyRun(p, m, false),
        (p, m) => easyRun(p, m, true),
        (p, m) => contExplore(p, m),
        (p, m) => moderateRun(p, m, false),
        (p, m) => moderateRun(p, m, true),
        (p, m) => easyProgression(p, m),
        (p, m) => recoveryRun(p, m),
      ]
    : [
        (p, m) => easyRun(p, m, false),
        (p, m) => contExplore(p, m),
        (p, m) => moderateRun(p, m, false),
        (p, m) => recoveryRun(p, m),
      ];
  return pool[idx % pool.length]!(paces, minutes);
}

/**
 * The long run reads like a SESSION, not one undifferentiated block (elite-coach feedback: "how
 * long do you run easy for, then how long do you steady for, over the course of 32km?").
 *
 * Rules, each of which is a coaching decision:
 * - ⚠️ Base, deloads and the taper stay PLAIN EASY. The base is building durability, a deload is
 *   absorbing, and structure on an eased week defeats the ease. Beginners never reach this code
 *   at all (buildBeginnerWeek), so their long runs are plain by construction.
 * - ⚠️ 5K and 10K long runs never carry goal-race pace. Before this, a PEAK 5k long run held up to
 *   25 minutes AT 5K PACE inside an easy run — unrunnable as prescribed, and the debrief then
 *   judged the runner against it. For short events the long run is aerobic support; race pace
 *   lives in the interval sessions. Steady is the ceiling here.
 * - Half and marathon long runs carry REAL doses of race-pace work in build/peak — a fast finish,
 *   interleaved blocks with floats, or a progressive — rotated per week so no two consecutive
 *   structured long runs look alike, seeded per plan like the quality rotation (but on its own
 *   stream: sharing the quality rot would lock the two rotations together).
 * - Doses respect the week around them: four running days or fewer get the milder caps.
 */
function longRunFor(wp: AnnotatedWeek, ctx: WeekContext): SessionContent {
  // ⚠️ A FLOOR, applied here rather than by overwriting `longMin`, so the ramp stays the only thing
  // that decides how long a long run WANTS to be and `enforceLongRunIsLongest` can only ever make one
  // longer. Every dose below is a fraction of `min`, so the floor scales the work with the run
  // instead of leaving a lifted long run with a peak-sized block on a base-sized outing.
  const min = Math.max(ctx.longMin, ctx.longMinFloor ?? 0);
  const phase = wp.phase;
  const dist = ctx.goal.distance;
  if (wp.isDeload || phase === "taper" || phase === "base") return longRun(ctx.paces, min);
  // ⚠️ A MARATHON-PACE LONG RUN STARTS PLAIN HERE AND GETS ITS BLOCK IN `buildWeek`, because the block is a share of
  // the WEEK's distance, and the week only exists once it is built (`withMarathonPaceBlock`).
  if (ctx.mpShare != null) return longRun(ctx.paces, min);

  const LR_SEED: Record<Goal["distance"], number> = { "1mile": 1, "5k": 3, "10k": 4, half: 7, marathon: 9 };
  const rot = wp.ordinalInPhase + ctx.athlete.daysPerWeek + LR_SEED[dist];
  // ⚠️ THE FLOOR POST-CONDITION'S CAP (`buildWeek`, 2026-12-01): absent, every dose below is exactly what it was. A half
  // or marathon block never goes under 10 minutes for it — that keeps the long run a key day in `buildWeek`'s count, so
  // trimming it can never hand a four-day week a second hard session in its place. Never raises a dose.
  const workCap = ctx.longWorkCapMin;
  const cap10 = (n: number) => (workCap == null ? n : Math.min(n, Math.max(10, workCap)));

  if (dist !== "half" && dist !== "marathon") {
    // Short events: at most a modest steady finish, and only every other week.
    // ⚠️ Under the floor's cap it shrinks, and below ten minutes it goes: it is aerobic support, not the week's work.
    const steadyMin = Math.min(20, Math.round(min * 0.2), workCap ?? Infinity);
    if (rot % 2 === 0 && (workCap == null || steadyMin >= 10)) {
      return longRun(ctx.paces, min, {
        steadyFinishMin: steadyMin,
        titleSuffix: "· steady finish",
      });
    }
    return longRun(ctx.paces, min);
  }

  const marathon = dist === "marathon";
  const raceLabel = marathon ? "marathon effort" : "goal race effort";
  // Half goal pace sits in the tempo zone; marathon pace is steady. The RPE has to say so, or the
  // debrief's effort check reads a correctly-run block as overcooked.
  const raceRpe = marathon ? { min: 4, max: 5 } : { min: 5, max: 6 };
  const fewDays = ctx.athlete.daysPerWeek <= 4;
  // ⚠️ Dose CAPS shrink with the plan (percentages already do — longMin arrives scaled). Absolute
  // caps on a down-scaled run let the work keep its full size while the easy running around it
  // shrank, so the honest intensity check rejected every scaled candidate and week-one anchoring
  // quietly died: a 25 km/week runner was back to a 31 km first week.
  const capScale = Math.min(1, ctx.vScale ?? 1);
  const capped = (n: number) => Math.max(10, Math.round(n * capScale));

  // ⚠️ THE BUILD PHASE NOW MEETS RACE PACE, at roughly HALF the peak's dose. The comment above this
  // function has always said half and marathon long runs "carry REAL doses of race-pace work in
  // build/peak" — the code did not: every build variant finished steady, one of them labelled
  // "controlled, not raced". The 2026-08-06 audit measured the consequence at 0.0% of running time at
  // race pace across the whole build phase, for every distance. Documented intent and behaviour had
  // silently diverged, which is the kind of gap only a measurement finds.
  //
  // ⚠️ ONE VARIANT IN THREE, not all of them. The other two stay a steady finish and a plain easy long
  // run, so the build keeps genuinely aerobic weeks — the point of a build phase is still volume, and a
  // race-pace dose every week would make it a peak phase that lasts for months.
  if (phase === "build") {
    // Half the peak's cap, so build→peak is a real step up rather than a relabelling.
    const buildCap = capped(marathon ? (fewDays ? 18 : 24) : (fewDays ? 15 : 21));
    switch (rot % 3) {
      case 0:
        return longRun(ctx.paces, min, {
          raceBlockMin: cap10(Math.min(buildCap, Math.round(min * (fewDays ? 0.12 : 0.18)))),
          racePace: ctx.paces.goalRace,
          raceLabel,
          raceRpe,
          titleSuffix: "· fast finish",
        });
      case 1:
        return longRun(ctx.paces, min, {
          steadyFinishMin: cap10(Math.min(capped(30), Math.round(min * 0.25))),
          titleSuffix: "· steady finish",
        });
      default:
        return longRun(ctx.paces, min);
    }
  }

  // Peak: race-specific work on tired legs, in honest doses.
  // ⚠️ THE HALF'S CAP IS 45′ (35′ ON FOUR DAYS OR FEWER) SINCE 2026-12-01, WAS 35′ (25′) — owner, the speed-work audit.
  // It bound for most recreational half runners (30% of a 120–145′ long run is past it), so their longest unbroken
  // stretch at goal pace was 4–6 km where Hansons builds to 9.7 km (six miles) at half pace. At 45′ a 1:55 runner holds
  // goal pace for about 8 km, still inside a long run that is mostly easy.
  const finishCap = capped(marathon ? (fewDays ? 30 : 40) : (fewDays ? 35 : 45));
  switch (rot % 3) {
    case 0:
      return longRun(ctx.paces, min, {
        // ⚠️ AND THE HALF'S SHARE OF THE RUN IS 35% (27% ON FOUR DAYS OR FEWER), WAS 30% (22%), for the same audit finding:
        // 30% of a 110–145′ long run bound before the 45′ cap did, so the cap alone moved the longest unbroken goal-pace
        // stretch only 5.6 -> 6.8 km on average. Measured over 768 plans: 0.35 -> 7.1 km (up to 10.4), 0.38 -> 7.2 —
        // diminishing — with weeks under the floor 0 and under 75% easy 591 at every value. The marathon keeps 30%: its
        // marathon-pace long runs (`withMarathonPaceBlock`) carry that event's long block.
        raceBlockMin: cap10(Math.min(finishCap, Math.round(min * (marathon ? (fewDays ? 0.22 : 0.3) : (fewDays ? 0.27 : 0.35))))),
        racePace: ctx.paces.goalRace,
        raceLabel,
        raceRpe,
        titleSuffix: "· fast finish",
      });
    case 1: {
      const blockMin = marathon ? 15 : 12;
      // As many blocks as the run and the cap allow, floors first: the lead-in must leave real
      // tiredness for the blocks to land on.
      let count = min >= 110 ? 3 : 2;
      const budget = cap10(Math.min(capped(marathon ? 45 : 36), Math.round(min * (fewDays ? 0.25 : 0.35))));
      while (count > 1 && count * blockMin > budget) count--;
      if (count < 2) {
        return longRun(ctx.paces, min, {
          raceBlockMin: cap10(Math.min(finishCap, Math.round(min * 0.22))),
          racePace: ctx.paces.goalRace,
          raceLabel,
          raceRpe,
          titleSuffix: "· fast finish",
        });
      }
      return longRun(ctx.paces, min, {
        blocks: {
          count,
          blockMin,
          floatMin: 5,
          pace: ctx.paces.goalRace,
          label: `Block at ${raceLabel} — settle into race rhythm`,
          rpe: raceRpe,
        },
        titleSuffix: `· ${count} × ${blockMin}′ at race effort`,
      });
    }
    default:
      return longRun(ctx.paces, min, {
        progressive: {
          finalPace: ctx.paces.goalRace,
          finalLabel: `Finish at ${raceLabel} — hold the rhythm on tired legs`,
          finalRpe: raceRpe,
          // The same governor as the fast-finish sibling: an ungoverned progressive drew 57
          // minutes at marathon pace for a three-day-a-week runner. The aerobic middle gets
          // half again the final's cap — a bigger gear deserves a bigger share, not a blank cheque.
          finalCapMin: cap10(finishCap),
          midCapMin: Math.round(finishCap * 1.5),
        },
        titleSuffix: "· progressive",
      });
  }
}

/**
 * MARATHON-PACE LONG RUNS (owner, 2026-12-01, from the speed-work audit) — the constants.
 *
 * ⚠️⚠️ NO MARATHON PLAN HAD ONE. The 2026-12-01 audit measured marathon pace at 11–13% of running time in the last eight
 * weeks, with the biggest single dose 15–17% of its week, against the 20–25% Pfitzinger and Daniels build to; the long run
 * capped it at 40′ (30′ on four days or fewer). The marathon-pace long run is the one session all three of Pfitzinger,
 * Daniels and Hansons agree a marathoner needs — race pace on legs already tired, and race-day fuelling practised at it.
 *   * three or four of them, every other week, in the last twelve weeks (never in the taper, never on a recovery week)
 *   * the block grows from 15% of that week's distance to 25%
 *   * Daniels' ceiling on a marathon-pace run: 110 minutes or 29 km, whichever comes first
 *   * at least a quarter of the run easy before the block — race pace on tired legs, not a race from the start line
 */
const MP_RUN_WINDOW_WEEKS = 12;
const MP_RUN_MAX = 4;
const MP_SHARE_FIRST = 0.15;
const MP_SHARE_LAST = 0.25;
const MP_BLOCK_MAX_MIN = 110;
const MP_BLOCK_MAX_KM = 29;
const MP_BLOCK_MAX_OF_RUN = 0.75;

/**
 * Which weeks carry a marathon-pace long run, and the share of each week's distance it runs at marathon pace.
 *
 * ⚠️ FOUR RUNNING DAYS OR MORE. A three-day marathoner's week is already one long run and two short runs, and their long
 * run keeps the milder doses it has (`longRunFor`): an hour at marathon pace in a three-run week is most of the week.
 * ⚠️ CHOSEN BACKWARDS FROM THE LAST WEEK BEFORE THE TAPER, every other eligible week — so the last one lands three weeks
 * out, where Pfitzinger puts his, and a short block gets the two or three that fit rather than four crammed together.
 * ⚠️ READ FROM THE SCHEDULE, NEVER FROM THE BUILT WEEKS: the volume fit rebuilds the plan to a fixed point, and a
 * selection that read what it was building would move under it.
 */
function marathonPaceWeeks(schedule: AnnotatedWeek[], athlete: Athlete, goal: Goal): Map<number, number> {
  const out = new Map<number, number>();
  if (goal.distance !== "marathon" || athlete.experience === "beginner" || runningDaysFor(athlete) < 4) return out;
  const raceWeek = schedule.length;
  const chosen: number[] = [];
  for (let w = raceWeek - 3; w >= Math.max(1, raceWeek - (MP_RUN_WINDOW_WEEKS - 1)) && chosen.length < MP_RUN_MAX; w--) {
    const wp = schedule[w - 1]!;
    if (wp.isDeload || (wp.phase !== "build" && wp.phase !== "peak")) continue;
    if (chosen.length && chosen[chosen.length - 1]! - w < 2) continue;
    chosen.push(w);
  }
  chosen.reverse().forEach((w, i) => {
    const f = chosen.length === 1 ? 0.5 : i / (chosen.length - 1);
    out.set(w, MP_SHARE_FIRST + f * (MP_SHARE_LAST - MP_SHARE_FIRST));
  });
  return out;
}

/**
 * THE MARATHON-PACE BLOCK, SIZED AGAINST THE WEEK IT SITS IN.
 *
 * The block replaces the END of the long run (the run keeps its minutes), and marathon pace covers more ground per
 * minute than easy running, so the week grows as the block does. Solved rather than iterated: with `t` minutes at
 * marathon pace (v_mp km/min) in place of easy running (v_e), the week is W + t × (v_mp − v_e) and the block is t × v_mp,
 * so a block that is `share` of its own week is t = share × W / (v_mp − share × (v_mp − v_e)).
 * ⚠️ `plain` IS THE SAME LONG RUN WITH NO BLOCK, and its own kilometres per minute are the easy running the block replaces.
 */
function withMarathonPaceBlock(plain: SessionContent, weekKm: number, min: number, ctx: WeekContext): SessionContent {
  const share = ctx.mpShare!;
  const vE = (plain.estimatedDistanceMeters ?? 0) / 1000 / Math.max(1, (plain.estimatedDurationSeconds ?? 0) / 60);
  const mpSecPerKm = (ctx.paces.goalRace.minSecPerKm + ctx.paces.goalRace.maxSecPerKm) / 2;
  const vM = 60 / mpSecPerKm;
  const ideal = (share * weekKm) / Math.max(1e-6, vM - share * (vM - vE));
  // ⚠️ AND NEVER PAST THE WEEK'S EASY FLOOR: `ctx.longWorkCapMin` is the floor post-condition's answer (buildWeek).
  const blockMin = Math.max(10, Math.round(Math.min(ideal, MP_BLOCK_MAX_MIN, MP_BLOCK_MAX_KM / vM, min * MP_BLOCK_MAX_OF_RUN,
    ctx.longWorkCapMin ?? Infinity)));
  return longRun(ctx.paces, min, {
    raceBlockMin: blockMin,
    racePace: ctx.paces.goalRace,
    raceLabel: "marathon effort",
    raceRpe: { min: 4, max: 5 },
    raceBlockText: {
      label: "Marathon pace — settle into race rhythm and hold it to the end",
      description: " Then a long block at marathon pace: settle in, hold it, and practise your race-day fuelling at it.",
    },
    titleSuffix: `· ${blockMin}′ at marathon pace`,
  });
}

function addStrength(
  wp: AnnotatedWeek,
  ctx: WeekContext,
  sessions: SessionContent[],
  dayOf: number[],
  layout: { long: number; quality: number[]; easy: number[] },
): void {
  const count = strengthSessionsFor(ctx.athlete, wp);
  if (count <= 0) return;

  const maintenance = wp.phase === "peak" || wp.phase === "taper";
  const heavy = !maintenance && (wp.phase === "build" || wp.phase === "peak");
  const longDay = layout.long;
  const competitive = ctx.athlete.experience === "competitive";
  const prefs = ctx.athlete.strength;

  // ⚠️ THE LEGACY PLACEMENT IS FROZEN, NOT GENERALISED. Two days, hardcoded, exactly as they have
  // always been — because the placement rules below move sessions, and moving them for a runner who
  // has answered no new question is a plan change they did not ask for. See strengthSession's own
  // two-path note; the same reasoning and the same test hold both.
  if (!prefs) {
    // Pair strength with a quality day and an easy day (so lifting doesn't fall on the long run day).
    // R9a: the layout's first hard day and first easy day — with no ticks, exactly rel 2 and rel 3 as always. With ticks a
    // week can have no easy day (three ticks: long + two hard days), so the second is the first other day of the week that
    // is neither the first nor the long run's — never two lifts on one day.
    const first = layout.quality[0] ?? dayRel(longDay, QUALITY_REL[0]!);
    const second = [layout.easy[0], layout.quality[1], ...EASY_REL.map((r) => dayRel(longDay, r))]
      .find((d) => d != null && d !== first && d !== longDay)!;
    const strengthDays = [first, second];
    for (let i = 0; i < count; i++) {
      // ⚠️ EXPERIENCE REACHES THE PLYOMETRIC DOSE, and it is the only thing it reaches here. A trained
      // runner gets the 100-150 ground contacts the combined-methods evidence used; a developing one
      // gets the lower 60-100 band, because tissue tolerance rather than the training effect is what
      // binds for them. See PLYO_DOSE.
      sessions.push(strengthSession(wp.phase, maintenance, { competitive, age: ctx.athlete.age }));
      dayOf.push(strengthDays[i] ?? strengthDays[0]!);
    }
    return;
  }

  const days = strengthDaysFor(longDay, count, heavy, new Set(dayOf), layout.quality[0] ?? dayRel(longDay, QUALITY_REL[0]!));
  days.forEach((d, i) => {
    // ⚠️ AT MOST TWO SESSIONS A WEEK CARRY THE JUMPS, WHATEVER THE RUNNER ASKED FOR, and that is what
    // keeps the weekly ground-contact total inside the evidenced band once four sessions a week are
    // possible. The shipped plan delivers the dose on both of its two sessions (90 contacts a week
    // developing, 144 trained, against bands of 60-100 and 100-150); four sessions each carrying it
    // would be 180. Capping the number of SESSIONS rather than scaling the dose down keeps each one a
    // real plyometric session instead of four token ones.
    sessions.push(strengthSession(wp.phase, maintenance, { competitive, prefs, plyo: i < PLYO_MAX_SESSIONS, age: ctx.athlete.age }));
    dayOf.push(d);
  });
}

/** The most sessions in a week that may carry the plyometric dose. See addStrength. */
const PLYO_MAX_SESSIONS = 2;

/**
 * Which days this week's strength sessions land on.
 *
 * ⚠️ FREE DAYS FIRST, AND ONLY THEN DOUBLED UP WITH A RUN. Four sessions a week cannot all share a
 * quality day, and a runner who told us they have four days for the gym has told us something about
 * their week that the plan should use.
 *
 * ⚠️⚠️ NEVER THE LONG-RUN DAY, AND HEAVY LEGS NEVER THE DAY BEFORE THE LONG RUN OR THE DAY BEFORE THE
 * WEEK'S FIRST QUALITY SESSION. This is the app's own published advice, which Ask Alfie has been
 * giving for a year: "Put it on a quality day or after an easy run, NOT THE DAY BEFORE A HARD
 * SESSION." Sharing a hard day is the point — hard days hard, easy days easy — and squatting to 80%
 * the evening before is what spends the same legs twice. `HARD_BEFORE_RACE` encodes the identical
 * idea for race eve.
 *
 * ⚠️ TWO EVES AND NOT EVERY EVE, AND THE REASON IS ARITHMETIC RATHER THAN TASTE. A week can hold
 * three hard days (long plus two quality). Banning the long-run day and all three eves leaves three
 * placeable days, and the runner may ask for four sessions — the strict rule is unsatisfiable at the
 * top of the range. Protecting the two biggest sessions of the week leaves at least four days free,
 * so the answer can always be honoured.
 */
function strengthDaysFor(longDay: number, count: number, heavy: boolean, taken: Set<number>, firstQuality: number): number[] {
  const banned = new Set<number>([longDay]);
  if (heavy) {
    banned.add(dayRel(longDay, 6));                 // the eve of the long run
    banned.add((firstQuality + 6) % 7);             // the eve of the first quality session (R9a: the layout's own day)
  }
  // Preference order: the easy/free slots as the rest of the week uses them, then the quality days.
  const order: number[] = [];
  for (const r of [...EASY_REL, ...QUALITY_REL, 6]) {
    const d = dayRel(longDay, r);
    if (!banned.has(d) && !order.includes(d)) order.push(d);
  }
  const out: number[] = [];
  // Two passes: days with nothing on them at all, then days already carrying a run.
  for (const pass of [0, 1]) {
    for (const d of order) {
      if (out.length >= count) break;
      if (out.includes(d)) continue;
      if (pass === 0 && taken.has(d)) continue;
      out.push(d);
    }
  }
  return out;
}

// ---- long-run progression -------------------------------------------------

function longRunMinutes(
  wp: WeekPlan,
  // ⚠️⚠️ THIS WEEK'S RUNG OF A QUANTISED, GEOMETRIC LADDER — not a fraction, and not a linear lerp.
  // Two defects were in the old `startLong + fraction * (peakLong - startLong)`, and only a short
  // block exposes either:
  //   1. IT WAS LINEAR, so the absolute step was constant and the RELATIVE step was largest at the
  //      start — backwards. Measured on a capped 3-day 5 km block, 36 -> 82 minutes over ten steps is
  //      4.6 minutes each, which is **12.8% on the opening 36-minute long run** and 5.6% by the end.
  //      The beginner track learned this in 2026-08-01 ("A straight lerp front-loads its growth, which
  //      is backwards... geomLerp gives the same start and destination at a constant ~4%/week") and
  //      the main track never did, because a 32-week block's steps were small enough to hide it.
  //   2. WHOLE-MINUTE ROUNDING TIPPED IT AGAIN, exactly as on the beginner ladder.
  // `quantisedLadder` fixes both: constant-percentage growth, and no delivered step above the
  // guardrail. ⚠️ `LONG_LIFT_STEP_MAX` clamped only the LIFT that `enforceLongRunIsLongest` applies —
  // it never saw the natural ramp, which is where these two breaches came from.
  rungMin: number,
  // The highest rung the ladder actually delivers — see the taper branch below. On a long block this
  // equals `peakLong`; on a short one the step clamp can leave it lower, and the taper must cut from
  // the real thing.
  builtPeakLong: number,
  // ⚠️ The RESOLVED multiplier for this week, not the array. Two call sites each indexing
  // volumeMultiplierByWeek is how race week got the wrong entry on clamped runways — buildAll
  // resolves it once, end-aligned, and everything downstream shares the answer.
  taperMult: number,
): number {
  if (wp.phase === "taper") {
    // ⚠️⚠️ CUT FROM WHAT THE RUNNER ACTUALLY BUILT TO, NOT FROM THE RAMP'S DESTINATION. The two are the
    // same on a long block and differ on a short one, because `quantisedLadder`'s step clamp can top out
    // below `peakLong` — and once the endpoint is no longer forced (it cannot be, without breaching the
    // guardrail on the final step) that gap is real. Measured on a 10.6-week 10 km block: `peakLong` was
    // 91 minutes, the ladder topped out at 63, and a taper computed as `91 * 0.67 = 61` was **0.97x the
    // week before it** — a taper that cut nothing, against a peak the runner never ran.
    return Math.round(builtPeakLong * taperMult);
  }
  let minutes = rungMin;
  // ⚠️ 0.68, deepened from 0.75 (2026-08-06 audit). A deload was cutting only 13% of a 5 km week against
  // the week before it, which is not an absorb week — it is a slightly quieter one. Swept alongside the
  // easy-run figure: this pair lands the mean cut at 25.7%, the middle of the usual 20–40% guidance,
  // without tipping into a week off. The easy floor is untouched at every point in that sweep (18 weeks
  // of 18,624 either way) because the deload's quality session is now SHORT as well as non-"big", so
  // the week's hard fraction does not climb as its volume falls.
  if (wp.isDeload) minutes *= 0.68;
  return Math.round(minutes);
}

// ---- annotations, focus text, notes --------------------------------------

function annotate(schedule: WeekPlan[]): AnnotatedWeek[] {
  const totals: Record<Phase, number> = { base: 0, build: 0, peak: 0, taper: 0 };
  for (const w of schedule) totals[w.phase]++;
  const seen: Record<Phase, number> = { base: 0, build: 0, peak: 0, taper: 0 };
  const deloads: Record<Phase, number[]> = { base: [], build: [], peak: [], taper: [] };
  const ord: Record<Phase, number> = { base: 0, build: 0, peak: 0, taper: 0 };
  for (const w of schedule) { ord[w.phase]++; if (w.isDeload) deloads[w.phase].push(ord[w.phase]); }
  return schedule.map((w) => {
    seen[w.phase]++;
    return { ...w, ordinalInPhase: seen[w.phase], phaseTotal: totals[w.phase], phaseDeloads: deloads[w.phase] };
  });
}

function weekFocus(wp: AnnotatedWeek, ctx: WeekContext): string {
  // ⚠️ THE WORDING CARRIES THE OWNER'S CONSTRAINT (2026-08-06): "I don't want users thinking the plan
  // isn't challenging enough." A deload that simply says "recover" reads as the plan going soft, and the
  // runner who does not trust it is the one who rides through it and arrives at the peak phase tired.
  // So it says what is TRUE and what is different: the hard session is still there, the volume is not,
  // and this is the week the training actually turns into fitness.
  if (wp.isDeload) return "Absorb week — volume down, one hard session kept. This is where the work lands";
  switch (wp.phase) {
    case "base": {
      const foundationWeeks = wp.phaseTotal >= 8 ? Math.round(wp.phaseTotal * 0.3) : 0;
      if (wp.ordinalInPhase <= foundationWeeks) {
        return "Foundation — easy consistency, weekly long run, general strength";
      }
      return ctx.returning
        ? "Aerobic base — rebuild consistency + one quality session"
        : "Aerobic base + one quality session";
    }
    case "build":
      return "Build threshold and VO2, extend the long run";
    case "peak":
      return "Race-specific sharpening";
    case "taper":
      return "Taper — cut volume, keep intensity";
  }
}

function buildNotes(
  athlete: Athlete,
  goal: Goal,
  totalWeeks: number,
  structuredWeeks: number,
  model: IntensityModel,
  weeks: PlannedWeek[],
  targetPeakKm: number | null,
): string[] {
  const notes: string[] = [];
  // ⚠️ SAY SO WHEN THE PLAN CANNOT REACH THE MILEAGE IT WAS ASKED FOR. Past roughly 105 km/week
  // stated, the per-session ceilings bind and the block saturates near 130 km however much more is
  // typed — measured: 110, 140 and 200 km/week all deliver the same 130.5 km peak. Silently
  // under-delivering is the worst of both worlds: the runner believes the plan reflects their
  // answer, and the one honest explanation (that mileage needs a second run in the day) never
  // reaches them. The evidence report is explicit that doubles are "reserved for verified
  // high-performance athletes with extensive history and professional oversight" and must never be
  // unlocked from self-selection, so the plan cannot schedule them — but it can say why.
  if (targetPeakKm) {
    const deliveredPeak = Math.max(
      0,
      ...weeks.filter((w) => !w.sessions.some((s) => s.type === "race"))
        .map((w) => w.plannedDistanceMeters),
    ) / 1000;
    if (deliveredPeak > 0 && deliveredPeak < targetPeakKm * 0.9) {
      const stated = Math.round(targetPeakKm / 1.25);
      const head = `You told us you run about ${stated} km a week. This block peaks at ` +
        `${Math.round(deliveredPeak)} km rather than the ~${Math.round(targetPeakKm)} km that would normally follow`;
      // ⚠️ TWO CAUSES, TWO DIFFERENT ANSWERS, AND ONLY ONE OF THEM IS DOUBLES. A plan also
      // under-delivers when the runner has asked for a big mileage on few days — measured, a naive
      // "you need doubles" note fired on 247 of 560 plans under 105 km/week, most of them three- and
      // four-day weeks where the honest advice is the opposite: run MORE DAYS before running twice
      // in one. Only a runner already at the six-day ceiling is looking at a doubles problem.
      const runDays = runningDaysFor(athlete);
      // ⚠️ A THIRD CAUSE, AND IT IS THE ONE THE OTHER TWO BOTH GET WRONG FOR A BEGINNER. Both
      // branches below advise a lever the runner has: run more days, or run twice a day. A beginner
      // is capped by their TRACK (4 running days, 3 on run-walk), so neither is available to them —
      // and until 2026-09-09 this read the main-track clamp with no beginner branch, computed 6 from
      // a stored answer of 6, and told somebody on a four-run build-up plan that they needed a
      // SECOND RUN IN THE DAY. Reachable only through a restored or legacy profile carrying a stated
      // volume, because draftFromForm forces volKm to 0 for beginners — but it is what a runner
      // would read, and "add a day" is barely less wrong than "run twice".
      // ⚠️ "CAPPED BY YOUR TRACK", NOT "AT YOUR MAXIMUM", and the first version got that wrong: a
      // RECREATIONAL runner on seven days is also at their maximum, and for them doubles genuinely is
      // the answer — which is what the branch below says and what CLAUDE.md records measuring. The
      // discriminator is whether the ceiling is one the runner could raise by choosing more days.
      // Derived by comparing this runner's own offered set against the main track's, so it carries no
      // sixth copy of the cap.
      const myMax = Math.max(...runningDayChoices(athlete));
      const mainMax = Math.max(...runningDayChoices({ experience: "recreational", runWalk: false }));
      if (myMax < mainMax && runDays >= myMax) {
        notes.push(
          `${head}, because a build-up plan schedules ${runDays} running days and no more. That cap is ` +
          "the point of this level rather than a limit we would lift — the way to more running is to " +
          "finish this block, then move up a level once you can run comfortably several times a week.",
        );
      } else if (runDays < 6) {
        notes.push(
          `${head}, because ${runDays} running days can only carry so much. Adding a day would carry more of it ` +
          "than stretching the days you have — frequency is the gentler lever, and the sessions stay a sane length.",
        );
      } else {
        notes.push(
          `${head}, because it only ever schedules one run a day. More than that will not fit into single daily runs — ` +
          "it needs a second run in the day, and doubles are a coached decision rather than something an app hands " +
          `out on its own. An honest ${Math.round(deliveredPeak)} beats a fictional ${Math.round(targetPeakKm)}.`,
        );
      }
    }
  }
  // ⚠️ AND SAY SO WHEN THE PLAN GIVES MORE THAN THE MILEAGE IT WAS ASKED FOR. The check above is
  // one-sided: it fires when the plan cannot REACH a stated figure and said nothing when it overshot
  // one. At the bottom of the range the per-session floors bind — a 20-minute easy run cannot shrink
  // — so a low answer stops moving the plan and then stops being reflected in it. Measured on a half
  // marathon, 5 days, 17 weeks: the opening week is the SAME 27.8 km whether the runner says 15, 20
  // or 25, so somebody who said 15 was handed 1.85x it with no note at all.
  //
  // ⚠️ KEYED ON THE OPENING WEEK, NOT THE PEAK. A peak above the stated figure is what a block IS —
  // `PEAK_VOLUME_MULTIPLIER` is 1.25 by design — so reading the peak here would fire on every plan
  // the volume model built correctly. The threshold is the 1.10x week-one guardrail the project
  // already states (`test/generate-plan.test.ts`), not a number picked to make a fixture pass.
  //
  // ⚠️ THE FIRST NON-DELOAD WEEK, because week one can be a deload on some runways and a deload is
  // deliberately smaller — reading it would let a real overshoot go unmentioned.
  if (targetPeakKm) {
    const firstFull = (weeks.find((w) => !w.isDeload && !w.sessions.some((s) => s.type === "race"))
      ?.plannedDistanceMeters ?? 0) / 1000;
    const stated = Math.round(targetPeakKm / peakMultiplierFor(athlete));
    if (firstFull > stated * 1.10) {
      notes.push(
        `You told us you run about ${stated} km a week, and this block opens at ${Math.round(firstFull)} km. ` +
        "Below roughly 25 km a week the per-session floors bind — a 20-minute easy run cannot get shorter — " +
        "so the plan cannot open as small as your answer. Treat the first fortnight as the ceiling rather than " +
        "the target, and walk or cut a run short if it is too much.",
      );
    }
  }
  const leadIn = totalWeeks - structuredWeeks;
  if (leadIn > 1) {
    const planStart = weeks[0]?.startDateIso ?? goal.startDateIso ?? "";
    notes.push(
      `You have ~${leadIn} weeks before the structured plan begins (${planStart}). Use them to build easy-running consistency and a weekly long run — consistency is the biggest driver of improvement.`,
    );
  }
  notes.push(
    model === "pyramidal"
      ? "Intensity distribution: pyramidal — mostly easy running, a moderate amount of threshold, a little VO2. Individual response matters more than an exact split."
      : "Intensity distribution: polarized — mostly easy plus a focused dose of hard work, minimal middle-ground moderate running.",
  );
  if (athlete.oneKmTrialSeconds && athlete.oneKmTrialSeconds > 0) {
    notes.push(
      "VO₂/interval paces are anchored to your 1 km time-trial (MAS) — a direct, test-based target you can re-test to track progress.",
    );
  }
  // ⚠️ SAY SO WHEN THE PLAN CARRIES NO SCHEDULED EASIER WEEKS. This app's standing rule is that it may
  // observe and propose and never impose, and that it never changes a plan silently; a block with no
  // recovery week in it is a permanent structural difference from every other block the app builds, and
  // the runner would have no way of knowing it was deliberate. The note also carries the other half of
  // Hudson's own sentence — "instead, they can just take a day off or replace a hard run with an easy
  // run as necessary" — because a rule that removes the automatic easing is only safe if the runner
  // knows where the manual easing is.
  // ⚠️ ITS FIRST CLAUSE IS THE HOOK viewPlan MATCHES ON. `PLAN.notes` is generated in full and the app
  // renders only the notes its regex names — the computed-and-discarded trap that has caught this file
  // five times. Changing this wording means changing web/app.ts's `volNote` regex in the same commit.
  if (!weeks.some((w) => w.isDeload)) {
    notes.push(
      "No scheduled easier weeks: this block runs straight through, because you told us you run " +
        "a modest weekly mileage across a few days — so your week already has rest days in it and does " +
        "not need a lighter week built in every fourth week. If you do want one, ease a week off " +
        "yourself from Plan › Manage plan › Not feeling 100%.",
    );
  }
  if (athlete.returningFromInjury) {
    notes.push(
      "Returning from injury: the early weeks stay deliberately conservative (single quality session, gentle long-run progression). Add the second quality session only once weekly running and the long run feel stable.",
    );
  }
  // ⚠️ THREE-WAY, NOT TWO PLUS AN EXTRA LINE. With a programme running the plan schedules no strength
  // at all, so the "2×/week through base and build" sentence is simply false — and a false note sitting
  // beside a true one is worse than either, because the runner cannot tell which describes their plan.
  notes.push(
    athlete.strengthProgramme && athlete.strengthProgramme.active
      ? "Your strength programme is running, so this plan schedules no strength sessions of its own — you would otherwise be asked to lift twice. The programme's sessions are placed around your running: never on your long-run day, and heavy leg work never the evening before your long run or your first hard session."
      : athlete.includeStrength
        ? "Strength: 2×/week through base and build (heavy, low volume), easing to 1× maintenance near the race. Plyometrics only once faster running is tolerated without a delayed reaction."
        : "Strength is off. The research supports heavy strength 2×/week for economy and durability — consider enabling it.",
  );
  notes.push(
    "Variety: quality sessions rotate across formats — tempo, cruise intervals, threshold and Mona fartlek, VO₂ intervals, pyramids and hill reps — so the stimulus stays fresh week to week while the training intent stays the same.",
  );
  notes.push(
    "Flexibility: warmups are dynamic (easy jog, drills, strides). Static stretching is optional and targeted — it does not improve running economy.",
  );
  return notes;
}
