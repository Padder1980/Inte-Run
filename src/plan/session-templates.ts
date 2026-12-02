// Evidence-based session library. Each builder returns SessionContent (the "what" of a session);
// scheduling (day of week, id) is added later by the plan generator so content and scheduling stay
// separate. Session formats are taken directly from the research brief:
//   threshold (RPE 6–7): 3×8–10′/2′, 4×6–8′/90–120″, 20–30′ continuous, cruise 5–6×1mi
//   VO2 (RPE 8–9):       5×3′/2′, 4×4′/3′, 5–6×800m, 10×1′/1′  (~12–20′ hard total)
//   long runs develop durability: easy → extend → steady finish → race-specific while tired
//   strength: heavy (~80%+ 1RM), 3–6 reps, 2–4 sets, 2×/week main → 1×/week maintenance
//   warmups are dynamic (jog + drills + strides), not static stretching

import type {
  PaceRange,
  Phase,
  RaceDistanceKey,
  RpeBand,
  Session,
  SessionType,
  StrengthExercise,
  StrengthPrefs,
  TrainingPaces,
  WorkoutStep,
} from "../domain/types.ts";
import { distanceForTime, RACE_DISTANCES_M, timeForDistance } from "../domain/units.ts";
// ⚠️ One definition of what counts as training, shared with the intensity model — see steps.ts.
import { isPreparationStep } from "../domain/steps.ts";

export type SessionContent = Omit<Session, "id" | "dayOfWeek" | "source">;

const RPE = {
  easy: { min: 2, max: 3 },
  aerobic: { min: 3, max: 4 },
  steady: { min: 4, max: 5 },
  tempo: { min: 5, max: 6 },
  threshold: { min: 6, max: 7 },
  cv: { min: 7, max: 8 },
  vo2: { min: 8, max: 9 },
  rep: { min: 8, max: 9 },
  // Time trials, races and maximal hill sprints. Without this band an honest 10/10 on a parkrun
  // reads as "much harder than intended" and becomes evidence for easing the whole plan off.
  maximal: { min: 9, max: 10 },
} satisfies Record<string, RpeBand>;

function mid(range: PaceRange): number {
  return (range.minSecPerKm + range.maxSecPerKm) / 2;
}

function stepDistance(step: WorkoutStep): number {
  if (step.distanceMeters) return step.distanceMeters;
  if (step.durationSeconds && step.targetPaceSecPerKm) {
    return distanceForTime(mid(step.targetPaceSecPerKm), step.durationSeconds);
  }
  return 0;
}

function trainingStepDistance(step: WorkoutStep): number {
  return isPreparationStep(step) ? 0 : stepDistance(step);
}

/**
 * A RUNNING STEP PRESCRIBED BY DISTANCE INSTEAD OF BY THE CLOCK.
 *
 * The owner asked for "a mixture of runs set by distance and runs set by time" and then sent four
 * screenshots of it done well. Read off them, the rule is: **anything you RUN is a distance; anything
 * you REST is a time** — `7km at a conversational pace`, `2km at a conversational pace`,
 * `1km at 5:20/km`, `400m at 4:40/km`, and then `90s walking rest`.
 *
 * ⚠️ THE ROUND TRIP IS WHY THIS IS SAFE. `assemble` derives every session figure from the steps via
 * `stepDuration` and `stepDistance`, and BOTH already handle a distance-gated step — `stepDuration`
 * converts distance back to time at the same mid-band pace this used to produce it. So converting a
 * step changes the session's duration only by the ROUNDING, and nothing else in the engine has to
 * learn anything.
 * ⚠️ ROUNDED TO 100 m, WHICH IS WHAT HIS SCREENSHOTS SHOW (400m, 500m, 1.8km, 7.5km). At 5:35/km that
 * is 33.5 s per unit, so the worst drift is half of it — about 17 s on a 37-minute run.
 * ⚠️ A STEP WITH NO PACE IS LEFT ALONE. A hill sprint carries no pace on purpose (pace up a hill is a
 * function of the gradient), so there is nothing to convert it at, and `stepDuration` would fall back
 * to the nominal 4 m/s and quietly change the session's length.
 * ⚠️ AND A REST IS LEFT ALONE, BY THE CALLER RATHER THAN BY A GUESS HERE. This converts whatever it is
 * given; only continuous running bodies are given to it.
 */
const DIST_UNIT_M = 100;
/**
 * Only a continuous running body converts. A rep, a jog recovery and a walk-back keep their clock.
 *
 * ⚠️ THE PACE REQUIREMENT IS DEFENSIVE AND ITS RE-BREAK IS A MEASURED NO-OP — recorded so nobody
 * "verifies" it by deleting it. Dropping `!!st.targetPaceSecPerKm` changes nothing today, because every
 * `steady` step reaching this in the four converted builders carries one; the paceless `steady` steps in
 * the app (mobility, effort-only blocks) are assembled elsewhere and never arrive here. What it prevents
 * is a FUTURE paceless block being converted at a guessed speed — `mid(undefined)` would throw, and the
 * 4 m/s fallback that exists for hill sprints elsewhere in this engine would silently change a session's
 * length. Kept for the same reason `stepDuration` refuses to guess.
 */
function convertible(st: WorkoutStep): boolean {
  return st.kind === "steady" && !!st.durationSeconds && !!st.targetPaceSecPerKm;
}
/**
 * ⚠️⚠️ THE WHOLE BODY IS ROUNDED ONCE AND THEN APPORTIONED, AND ROUNDING EACH SEGMENT SEPARATELY WAS A
 * MEASURED DEFECT. A long run has two or three segments, so independent rounding gives +/-150 m of
 * noise — enough to swamp a genuine small week-on-week rise. Measured with per-segment rounding:
 * **428 of 23,520 long runs came out SHORTER than the week before**, against a ladder this engine goes
 * to real trouble to keep monotone (LONG_LIFT_STEP_MAX, enforceLongRunIsLongest). A runner watching
 * their long run go 12.4 km then 12.3 km would rightly ask what happened.
 *
 * ⚠️ AND THE TOTAL IS ROUNDED **UP**, WHICH FIXES A SECOND MEASURED DEFECT AND IS A RULE WORTH STATING:
 * rounding always goes in the direction of giving the runner the work, never taking it away. Rounding
 * to nearest pushed a floor-hugging session just under its own floor — measured, "easy run 20 min is
 * below the floor" on the engine's 20-minute minimum, because 20.0 minutes of exact distance rounded
 * down to 19.9. Ceiling also preserves monotonicity for free: the ceiling of a rising sequence rises.
 * The cost is bounded at one unit — 100 m, about 34 s at easy pace — per SESSION rather than per step.
 */
function byDistanceSet(steps: WorkoutStep[]): WorkoutStep[] {
  const idx: number[] = [];
  steps.forEach((st, i) => { if (convertible(st)) idx.push(i); });
  if (!idx.length) return steps;
  const exact = idx.map((i) => distanceForTime(mid(steps[i]!.targetPaceSecPerKm!), steps[i]!.durationSeconds!));
  // ⚠️ THE SESSION'S TOTAL CEILS TO THE FRIENDLY UNIT (500 m); the SEGMENTS inside it still apportion at
  // 100 m. A progression run reading "3.5 km then 1.5 km" is friendly; forcing every segment to a half
  // kilometre would drag the gear change around by up to 250 m each, which is a coaching change rather
  // than a rounder number.
  const total = Math.ceil(exact.reduce((a, b) => a + b, 0) / KM_UNIT_M) * KM_UNIT_M;
  const out = exact.map((e) => Math.max(DIST_UNIT_M, Math.round(e / DIST_UNIT_M) * DIST_UNIT_M));
  // Hand the remainder to the longest segments first, a unit at a time, so the parts sum to the whole.
  const order = out.map((_, i) => i).sort((a, b) => exact[b]! - exact[a]!);
  let diff = total - out.reduce((a, b) => a + b, 0);
  for (let k = 0; diff !== 0 && k < order.length * 8; k++) {
    const i = order[k % order.length]!;
    if (diff > 0) { out[i] = out[i]! + DIST_UNIT_M; diff -= DIST_UNIT_M; }
    else if (out[i]! > DIST_UNIT_M) { out[i] = out[i]! - DIST_UNIT_M; diff += DIST_UNIT_M; }
  }
  const res = steps.slice();
  idx.forEach((si, n) => {
    const o: WorkoutStep = { ...steps[si]!, distanceMeters: out[n]! };
    delete o.durationSeconds;
    res[si] = o;
  });
  return res;
}
/**
 * ⚠️ A TIMED EASY OR LONG RUN IS A MULTIPLE OF FIVE MINUTES (owner, 2026-08-26): "I think that the
 * should always be in multiples of 5's when we are talking about long or easy runs (when its a timed
 * run)". His screenshot had a "27′ long run" and a "31′ long run" beside a "25′ explore run" — the odd
 * numbers read as arithmetic showing through rather than a coach's prescription.
 * ⚠️⚠️ UPWARD, NOT TO THE NEAREST — THE SAME RULE THE DISTANCE ROUNDING FOLLOWS: rounding gives the
 * runner the work, never takes it away. Nearest was tried first and it TRIMMED A BEGINNER'S WEEK, which
 * is a thing this engine has a guard against: measured, a beginner's 23-minute midweek run came out at
 * 20, and "a beginner's midweek runs keep their own ramp — the beginner fix lifts the long run, it does
 * not trim the week" failed on exactly that. Choosing nearest for minutes while ceiling the distances
 * would also have been two rules for one idea.
 * ⚠️ THE COST IS UP TO FOUR MINUTES A SESSION and the volume fit absorbs it, because the fit re-runs
 * against the built weeks. Measured in the audit: the beginner runs' rounding accounts for +6 of 8,352
 * transitions over the 1.10 guardrail.
 */
const MIN_STEP = 5;
function roundMinutes(minutes: number, floor = 0): number {
  const r = Math.ceil(minutes / MIN_STEP) * MIN_STEP;
  return Math.max(floor, r < MIN_STEP ? MIN_STEP : r);
}
/**
 * ⚠️ A DISTANCE-SET RUN ROUNDS UP TO A FRIENDLY FIGURE (owner, same message): "When its a Distance based
 * run, i want you to round up to make it easier for the runner e.g. a 4.6km easy run would just become a
 * 5km".
 * ⚠️ TO THE NEXT HALF-KILOMETRE, WHICH DELIVERS HIS EXAMPLE EXACTLY AND IS MEASURED CHEAPER THAN THE
 * STRICTER READING. 4.6 km ceils to 5.0 km either way; the two part company underneath, and that is
 * where whole kilometres bite. His own week 3 carried a 3.4 km easy run — to the next whole kilometre
 * that is 4.0 km, **+17.6% of the session**, which is a training change rather than a tidier number. To
 * the next half it is 3.5 km, +2.9%, and every figure the runner sees is still a round one (3.5, 4, 4.5,
 * 5). The whole-kilometre version is one constant away if he wants it; the cost is recorded in CLAUDE.md.
 */
/**
 * ⚠️⚠️ 100 m FOR NOW, AND THE 500 m HE ASKED FOR IS READY BUT BLOCKED BY HIS OWN EARLIER RULE. Set to
 * 500 the friendly rounding works and reads exactly as he wants — 4.6 km becomes 5 km — but **12 of
 * 54,720 weeks then put a longer EASY run than the long run**, which is the invariant he asked for two
 * messages earlier ("the long run is meant to be the longest run of the week"). The mechanism is not
 * subtle: an easy run's distance ceils up by as much as 500 m while the long run is still measured in
 * MINUTES and cannot follow, and in those twelve weeks enforceLongRunIsLongest is already pinned by
 * LONG_LIFT_STEP_MAX (the 1.10x week-on-week clamp) or by the event's own ceiling, so it has no room to
 * lift the long run over it.
 * ⚠️ SO THE FRIENDLY UNIT LANDS WITH THE LONG-RUN CONVERSION, as one piece of work rather than three
 * fights. Converted, the long run rounds up on the same unit and cannot be overtaken. Changing this one
 * constant to 500 is the whole of it, once that is done.
 */
const KM_UNIT_M = 100;
/** How a distance reads in a title: 7.5 km, 800 m — the granularity his screenshots use. */
function kmLabel(metres: number): string {
  return metres >= 1000 ? `${Number((metres / 1000).toFixed(1))} km` : `${metres} m`;
}
/** The distance a set of steps adds up to, for a title built from them rather than from minutes. */
function stepsDistance(steps: WorkoutStep[]): number {
  return Math.round(steps.reduce((a, st) => a + stepDistance(st), 0));
}
function stepDuration(step: WorkoutStep): number {
  if (step.durationSeconds) return step.durationSeconds;
  if (step.distanceMeters && step.targetPaceSecPerKm) {
    return timeForDistance(mid(step.targetPaceSecPerKm), step.distanceMeters);
  }
  return 0;
}

function assemble(
  type: SessionType,
  title: string,
  description: string,
  intensity: Session["intensity"],
  steps: WorkoutStep[],
  targetRpe?: RpeBand,
): SessionContent {
  // ⚠️⚠️ THE SESSION'S BAND ALWAYS SPANS ITS HARDEST STEP, AND IT IS DONE HERE SO NO BUILDER CAN
  // FORGET IT. A session that declares "meant to feel about 2-3" while carrying maximal strides or
  // hill sprints is not merely mislabelled: `assessTrainingFlags` compares the runner's honest rating
  // against exactly this band, so telling the truth about a hard bit becomes evidence for easing the
  // whole plan off. Measured through the real engine - two honestly-rated sprint days at RPE 6 against
  // a {2,3} band produced an rpe-high flag with mean deviation 3 and a suggestion to RE-ANCHOR A 25:00
  // 5 km RUNNER TO 27:00, i.e. slow every pace in their block because they answered honestly.
  //
  // Measured across 27,462 generated sessions, EIGHT title families declared a band narrower than
  // their own hardest step, the worst by six points: "easy + strides" said 2-3 and contained RPE 9
  // (x818), "moderate + strides" said 3-4 and contained 9 (x830), "easy -> steady finish" 2-3 against
  // 5 (x783), "easy + gentle pickups" 2-3 against 5 (x765), "easy -> moderate finish" 2-3 against 4
  // (x552), the goal-pace-then-threshold long run 4-5 against 7 (x70), "threshold, then hills" 6-7
  // against 10 (x45) and "N x N km, then hill sprints" 8-9 against 10 (x4). About 14% of all sessions.
  //
  // ⚠️ ONLY THE TOP MOVES. The bottom stays where the builder put it, because a session containing
  // ten seconds of maximal work is still an easy run and its floor is what says so - widening both
  // ends would make every band meaningless. And the alternative of declaring the whole session
  // maximal is the same dishonesty pointing the other way.
  //
  // ⚠️ THE TRADE IS DELIBERATE AND WORTH STATING: a wider band makes the RPE flag less sensitive for
  // sessions containing brief hard work. That is the right way to be wrong. A false "your sessions
  // feel harder than intended, shall we slow the plan down" is acted on by the runner; a missed one
  // costs a week's evidence and the pace flag still watches the same runs.
  //
  // ⚠️ `longRun` used to compute this itself and no longer does - one place, not two.
  const hardestStepRpe = steps.reduce((m, st) => Math.max(m, st.targetRpe?.max ?? 0), 0);
  const band = targetRpe && hardestStepRpe > targetRpe.max
    ? { min: targetRpe.min, max: hardestStepRpe }
    : targetRpe;
  return {
    type,
    title,
    description,
    intensity,
    ...figuresOf(steps),
    steps,
    targetRpe: band,
  };
}

/**
 * A session's minutes and kilometres, DERIVED FROM ITS STEPS — the one derivation `assemble` and `shortenSession` share,
 * so a shortened run's figures are worked out exactly as a built run's are. Measured 2026-11-18 over 30,068 sessions an
 * easier week touches: every one built by the engine carries exactly these figures (to the second and the metre) — except
 * the B-race race week's, which were scaled on paper (see `shortenSession`).
 */
export function figuresOf(steps: WorkoutStep[]): Pick<SessionContent, "estimatedDurationSeconds" | "estimatedDistanceMeters" | "trainingDistanceMeters"> {
  const estimatedDurationSeconds = Math.round(steps.reduce((s, st) => s + stepDuration(st), 0));
  const estimatedDistanceMeters = Math.round(steps.reduce((s, st) => s + stepDistance(st), 0));
  const trainingDistanceMeters = Math.round(steps.reduce((s, st) => s + trainingStepDistance(st), 0));
  return {
    estimatedDurationSeconds,
    estimatedDistanceMeters: estimatedDistanceMeters > 0 ? estimatedDistanceMeters : undefined,
    trainingDistanceMeters: trainingDistanceMeters > 0 ? trainingDistanceMeters : undefined,
  };
}

// ---- Shortening a built run, for real --------------------------------------------------------------------------

/** How a shortened run is rounded: to the nearest unit (an easier week), or down (a run that must end under a cap). */
export type ShortenRounding = "nearest" | "down";
/** The shortest a shortened run on the clock may be, and a run–walk block. */
const SHORTEN_MIN_RUN_SEC = 10 * 60;
const SHORTEN_MIN_BLOCK_SEC = 30;
/** The shortest a shortened distance-set run may be. */
const SHORTEN_MIN_DIST_M = 1000;

/**
 * ⚠️⚠️ SHORTEN A RUN FOR REAL: ITS STEPS, AND THE MINUTES, KILOMETRES AND TITLE DERIVED FROM THEM.
 *
 * Until 2026-11-18 an easier week (easeWeek), its long-run hold and the B-race race week "trimmed" runs with
 * `scaleSessionDistance` plus a scaled estimate — the FIGURES only. The steps, which the live run, the voice coach and the
 * watch follow, were untouched, and so was the title: an eased "58′ long run" still said 58′ and still ran 58 minutes
 * while the week's summary said 46. A walk-run or Rebuild week has no hard session to swap, so its easier week changed
 * nothing at all that the runner would run. This rewrites the prescription and derives everything else from it.
 *
 * WHAT COMES OFF, AND FROM WHERE. `factor` is what is left of the session's RUNNING (its steady and rep steps); the cut
 * comes out of its EASY RUNNING only:
 *   - a continuous run (any `steady` step): from the steady running. Strides, pickups, hill sprints, race-effort reps and
 *     their walk-backs stay as they are — they are short and they are the point of the session. Its total lands on a whole
 *     minute, on five where the builder put it on five (the owner, 2026-08-26: timed easy runs "always be in multiples of
 *     5's"), or on 100 m for a distance-set run (KM_UNIT_M).
 *   - a run–walk session (no steady step): every RUNNING block is shortened and every walk is left alone — the owner's
 *     choice on 2026-11-18, "Shorter runs, same walks": 2 × (8′ run / 2′ walk) → 2 × (7′ run / 2′ walk). A block rounds
 *     to 10 s under three minutes, 30 s under ten, then whole minutes; a run without stopping to whole minutes.
 *   - warm-ups and cool-downs never: preparation is not training (isPreparationStep).
 *
 * ⚠️ NEAREST, NOT UP, AND THAT IS A DELIBERATE EXCEPTION TO THE BUILDER'S "ROUNDING GIVES THE RUNNER THE WORK". That rule
 * stops rounding noise trimming a week the plan meant; here the trim IS the point, and rounding up to five minutes would
 * erase a 15% cut from every timed run under 35 minutes (25′ × 0.85 = 21.25 → 25′). A shortened run is at least one unit
 * shorter, never under ten minutes on the clock, a kilometre by distance or 30 s for a block; where those floors leave
 * nothing to take off, the session comes back unchanged (the caller's `triggered` stays honest).
 *
 * The title's own number follows the steps (the builders' rule since 2026-08-26: "rebuilt from the steps"): a run's
 * leading minutes or kilometres, a run–walk title's block ("Run–walk · 8 × (50″ run / 1′30″ walk)"), "19′ without
 * stopping" with its description, and each block's label ("Run 50″ — easy, conversational").
 */
export function shortenSession<T extends SessionContent>(s: T, factor: number, rounding: ShortenRounding = "nearest"): T {
  const steps = s.steps ?? [];
  if (!(factor > 0 && factor < 1) || !steps.length) return s;
  const next = steps.some((st) => st.kind === "steady")
    ? shortenContinuous(steps, factor, rounding)
    : shortenBlocks(steps, factor, rounding);
  if (!next) return s;
  const fig = figuresOf(next);
  if (fig.estimatedDurationSeconds >= s.estimatedDurationSeconds) return s;
  return { ...s, ...fig, steps: next, ...retitled(s, next, fig) };
}

function roundTo(x: number, unit: number, rounding: ShortenRounding): number {
  return (rounding === "down" ? Math.floor(x / unit + 1e-9) : Math.round(x / unit)) * unit;
}

/**
 * Share `total` over `parts` in proportion, each on `unit`, summing exactly — one rounding per session, the remainder
 * handed to the largest shares first (byDistanceSet's rule: rounding each segment on its own drags the gear changes about).
 */
function apportion(parts: number[], total: number, unit: number): number[] {
  const sum = parts.reduce((a, b) => a + b, 0);
  const exact = parts.map((p) => (p * total) / sum);
  const out = exact.map((e) => Math.max(unit, Math.round(e / unit) * unit));
  const order = out.map((_, i) => i).sort((a, b) => exact[b]! - exact[a]!);
  let diff = total - out.reduce((a, b) => a + b, 0);
  for (let k = 0; diff !== 0 && k < order.length * 64; k++) {
    const i = order[k % order.length]!;
    if (diff > 0) { out[i] = out[i]! + unit; diff -= unit; }
    else if (out[i]! > unit) { out[i] = out[i]! - unit; diff += unit; }
  }
  return out;
}

/** A continuous run: the cut comes out of its steady running; see shortenSession. Null when nothing can come off. */
function shortenContinuous(steps: WorkoutStep[], factor: number, rounding: ShortenRounding): WorkoutStep[] | null {
  const timed = steps.map((st, i) => (st.kind === "steady" && st.durationSeconds ? i : -1)).filter((i) => i >= 0);
  const byDist = steps.map((st, i) => (st.kind === "steady" && !st.durationSeconds && st.distanceMeters && st.targetPaceSecPerKm ? i : -1))
    .filter((i) => i >= 0);
  const body = timed.length ? timed : byDist;
  if (!body.length) return null;
  const total = steps.reduce((a, st) => a + stepDuration(st), 0);
  const running = steps.reduce((a, st) => a + (st.kind === "steady" || st.kind === "rep" ? stepDuration(st) : 0), 0);
  const bodySec = body.reduce((a, i) => a + stepDuration(steps[i]!), 0);
  const cut = (1 - factor) * running;
  if (!(bodySec > cut)) return null;
  const out = steps.slice();
  if (!timed.length) {
    // Set by distance: the steady running loses the cut at its own pace, on the builder's 100 m.
    const dist = body.reduce((a, i) => a + steps[i]!.distanceMeters!, 0);
    let want = roundTo((dist * (bodySec - cut)) / bodySec, KM_UNIT_M, rounding);
    if (want >= dist) want = dist - KM_UNIT_M;
    want = Math.max(want, SHORTEN_MIN_DIST_M);
    if (want >= dist) return null;
    const parts = apportion(body.map((i) => steps[i]!.distanceMeters!), want, DIST_UNIT_M);
    body.forEach((i, n) => { out[i] = { ...steps[i]!, distanceMeters: parts[n]! }; });
    return out;
  }
  // On the clock: the session's total — what its title names — lands on a whole minute, or on five where it was on five.
  const was = Math.round(total);
  const unit = was % 300 === 0 ? 300 : 60;
  const titled = Math.round(was / unit) * unit;
  let want = roundTo(total - cut, unit, rounding);
  if (want >= titled) want = titled - unit;
  want = Math.max(want, SHORTEN_MIN_RUN_SEC);
  if (want >= titled) return null;
  const keep = bodySec - (was - want);
  if (keep < body.length * 60) return null;
  const whole = keep % 60 === 0 && body.every((i) => steps[i]!.durationSeconds! % 60 === 0);
  const parts = apportion(body.map((i) => steps[i]!.durationSeconds!), keep, whole ? 60 : 1);
  body.forEach((i, n) => { out[i] = { ...steps[i]!, durationSeconds: parts[n]! }; });
  return out;
}

/** A run–walk session: every running block shorter, every walk as it was (the owner, 2026-11-18). Null: nothing came off. */
function shortenBlocks(steps: WorkoutStep[], factor: number, rounding: ShortenRounding): WorkoutStep[] | null {
  const single = steps.filter((st) => st.kind === "rep").length === 1;
  let moved = false;
  const out = steps.map((st) => {
    if (st.kind !== "rep" || !st.durationSeconds) return st;
    const exact = st.durationSeconds * factor;
    const unit = single || exact >= 600 ? 60 : exact >= 180 ? 30 : 10;
    const sec = Math.max(SHORTEN_MIN_BLOCK_SEC, roundTo(exact, unit, rounding));
    if (sec >= st.durationSeconds) return st;
    moved = true;
    return { ...st, durationSeconds: sec, label: st.label.replace(/^Run \S+ —/, `Run ${clock(sec)} —`) };
  });
  return moved ? out : null;
}

/** The title (and, for a run without stopping, the description) a shortened session's own numbers now give it. */
function retitled(s: SessionContent, next: WorkoutStep[], fig: ReturnType<typeof figuresOf>): { title: string; description: string } {
  let title = s.title;
  let description = s.description;
  const reps = next.filter((st) => st.kind === "rep" && st.durationSeconds);
  if (/^\d+′ without stopping/.test(title) && reps.length === 1) {
    const min = Math.round(reps[0]!.durationSeconds! / 60);
    title = title.replace(/^\d+′/, `${min}′`);
    description = description.replace(/^\d+ minutes/, `${min} minutes`);
  } else if (/^(Long run|Run)–walk · \d+ × \(\S+ run \//.test(title) && reps.length) {
    title = title.replace(/× \(\S+ run \//, `× (${clock(reps[0]!.durationSeconds!)} run /`);
  } else if (/^\d+′/.test(title)) {
    title = title.replace(/^\d+′/, `${Math.round(fig.estimatedDurationSeconds / 60)}′`);
  } else if (/^\d+(\.\d+)? km |^\d+ m /.test(title) && fig.estimatedDistanceMeters) {
    title = title.replace(/^\d+(\.\d+)? km|^\d+ m/, kmLabel(fig.estimatedDistanceMeters));
  }
  return { title, description };
}

function warmup(paces: TrainingPaces, minutes: number, withStrides: boolean): WorkoutStep {
  return {
    kind: "warmup",
    label: withStrides
      ? "Easy jog, dynamic leg swings/drills, then 4–6 progressive strides"
      : "Easy jog and dynamic mobility (leg swings, ankle/calf activation)",
    durationSeconds: minutes * 60,
    targetPaceSecPerKm: paces.easy,
    targetRpe: RPE.easy,
  };
}

function cooldown(paces: TrainingPaces, minutes: number): WorkoutStep {
  return {
    kind: "cooldown",
    label: "Easy jog to finish",
    durationSeconds: minutes * 60,
    targetPaceSecPerKm: paces.easy,
    targetRpe: RPE.easy,
  };
}

// A softer opening for easy & long runs — same easy pace as the run itself, just a labelled "ease in"
// so every session shares a consistent start for the live session and the voice coaching.
//
// ⚠️ THERE IS NO LONGER AN `easeDown` COUNTERPART (owner's decision, 2026-08-03). The prescribed
// cool-down jog on the LOW-INTENSITY runs is gone, replaced by the optional stretch session offered on
// the post-run debrief. At the end of an easy run an "ease down" was prescribed at easy pace inside a
// run that was already easy — the same effort under a different label, which is a name for the last
// four minutes rather than a change of anything.
//
// ⚠️ THE HARD SESSIONS KEEP THEIRS, and that is deliberate rather than an oversight. `cooldown()`
// below is still appended by every threshold / VO2 / race-specific pool. Ten minutes of jogging after
// maximal intervals is a genuine change of effort doing genuine work; stepping straight from 5 km pace
// to standing still is not the same proposition as easing off an easy run. The stretch session is
// offered after EVERY run either way, so nothing is taken away from anybody.
function easeIn(paces: TrainingPaces, minutes: number): WorkoutStep {
  return {
    kind: "warmup",
    label: "Ease in — start gently and let the pace come to you",
    durationSeconds: minutes * 60,
    targetPaceSecPerKm: paces.easy,
    targetRpe: RPE.easy,
  };
}
/** Split a continuous run's minutes into ease-in / main / ease-down blocks. Runs under 10′ are left
 *  as a single block (too short to frame meaningfully). `buildMiddle` fills the main portion. */
/**
 * ⚠️ THE MINUTES NAMED ARE THE WORK, NOT THE WHOLE SESSION (owner's decision, 2026-08-03).
 *
 * He watched a simulation of "38′ moderate run" and saw it spends 29 minutes at moderate: the frame
 * was being taken OUT of the named time. Asked whether to grow the sessions or rename them, he chose
 * to grow them — so `moderateRun(paces, 38)` now delivers 38 minutes at moderate with the warm-up and
 * cool-down on top, and the title finally describes the work the runner is there to do.
 *
 * ⚠️ EVERY SESSION THROUGH HERE THEREFORE GETS LONGER, AND `estimatedDurationSeconds` IS WHAT THE
 * VOLUME MODEL FITS. `targetPeakWeeklyKm` runs `buildAll(vScale)` to a fixed point against the plan it
 * actually produces, so it re-converges on the runner's stated mileage by itself — but that is a claim
 * to MEASURE, not to assume, and `test/volume-anchoring.test.ts` measures it.
 *
 * ⚠️ The warm-up is a flat 5 minutes, not a percentage. Also the owner's call: a standard short
 * warm-up for the low-intensity sessions, with the stretches coming from the warm-up card's mobilise
 * phase rather than from a step here. A proportional warm-up gave a 90-minute long run 6 minutes and a
 * 20-minute recovery jog 3, which is backwards — the long run is the one already warm by minute five.
 */
const FRAME_WARM_MIN = 5;

// ⚠️ NO FRAME AT ALL ANY MORE — NEITHER END (owner, 2026-08-07): "I dont think any of the following
// runs should include a warm up or cool down: 1. Long run 2. Easy 3. Recovery". The closing frame went
// on 2026-08-03 for a reason that applies just as well to the opening one: an "ease in" prescribed at
// easy pace, at the front of a run that is easy from start to finish, is the same effort under a
// different label — a name for the first five minutes rather than a change of anything. The runs that
// genuinely start on work keep their warm-up, and keep it in full.
//
// ⚠️ THE NAMED MINUTES ARE THE WORK, so removing the ease-in SHORTENS THE OUTING by five minutes and
// leaves the named time untouched: a "40′ easy run" is now forty minutes of easy running, door to door.
// ⚠️ Counted training volume does not move by a metre — measured across 13,024 plan weeks and 3,024
// individually built sessions, 0.000% and 0 m — because `isPreparationStep` never counted a warm-up as
// load. The runner covers less ground; their training load is identical. That is the whole argument for
// the change and it is worth keeping straight: preparation was never mileage.
// ⚠️ The INTENSITY model is a different denominator and it DOES move (src/domain/steps.ts says why):
// warm-up jogging is easy running there, so five minutes leave the denominator of every framed session.
// Measured: weeks under the pyramidal easy floor 18 → 28 of 9,696, worst week exactly ON the floor.
// Reported to the owner rather than hidden; do not "fix" it by putting the frame back.
//
// ⚠️ `FRAME_WARM_MIN` and `easeIn` are KEPT, and deliberately: `assembleRunWalk` still opens with a
// brisk walk, which is the one low-intensity warm-up the owner asked FOR (2026-08-05) and the model's
// own §8 note argues for. Deleting them as dead code would take that with it.
function framedRun(
  _paces: TrainingPaces,
  workMin: number,
  buildMiddle: (midMin: number) => WorkoutStep[],
): WorkoutStep[] {
  return buildMiddle(workMin);
}

export function easyRun(
  paces: TrainingPaces,
  minutes: number,
  withStrides = false,
  // How many strides: six on an ordinary easy day, four on the pre-race shakeout (2026-12-01).
  strideReps = 6,
): SessionContent {
  // ⚠️ STRIDES ARE SIX REPETITIONS WITH A RECOVERY BETWEEN THEM, NOT ONE BLOCK. They shipped as a
  // single 120-second step labelled "full recovery", which put the recovery in prose and nowhere
  // else. Two consequences, both real: the brief could not state how long the recovery is (the owner
  // asked for it and there was no number to show), and the live session counted through it as two
  // unbroken minutes at repetition pace — 3:49/km for 120 seconds straight, which is not the
  // prescription. Emitted the same way as hillReps and the session builder: one step per repetition,
  // with a recovery between.
  //
  // ⚠️ THE LAST STRIDE NOW GETS A WALK-BACK TOO, and it must. There deliberately was no trailing
  // recovery here "because the ease-down follows" — and then the ease-down was removed (owner, 2026-08-03),
  // which left the session ENDING on a 20-second effort at repetition pace with nothing after it at all.
  // Caught by the delivery sweep, not by eye: an easy run is supposed to finish easy, and a run whose
  // final step is a sprint is both bad coaching and the one case that would have needed a cool-down jog
  // adding back. It is still carved OUT of the easy portion below, so the session's total does not move.
  const STRIDE_SEC = 20, STRIDE_REPS = Math.max(1, Math.round(strideReps)), STRIDE_REC_SEC = 60;
  const strideSteps: WorkoutStep[] = [];
  if (withStrides) {
    for (let i = 1; i <= STRIDE_REPS; i++) {
      strideSteps.push({
        kind: "rep",
        label: `${STRIDE_SEC}s relaxed stride — quick feet, tall, no strain`,
        durationSeconds: STRIDE_SEC,
        targetPaceSecPerKm: paces.rep,
        targetRpe: RPE.rep,
        repeatIndex: i,
        repeatCount: STRIDE_REPS,
      });
      strideSteps.push({
        kind: "recovery",
        label: i < STRIDE_REPS
          ? "Walk back or jog easy — full recovery, until your breathing is back"
          : "Walk or jog easy to finish — let your breathing settle",
        durationSeconds: STRIDE_REC_SEC,
        // A walk-back is easier than easy running, and the band is what the debrief judges it by.
        targetRpe: { min: 1, max: 2 },
        repeatIndex: i,
        repeatCount: STRIDE_REPS,
      });
    }
  }
  // ⚠️ The recovery is TAKEN OUT OF THE EASY PORTION, not added on top. The session already ran two
  // minutes over its title for the strides themselves; letting the walk-backs extend it too would add
  // five minutes to every easy+strides session in every plan, and estimatedDurationSeconds feeds the
  // volume and intensity models. The session's total is unchanged — the walk-back is now counted as
  // the recovery it is rather than as easy running.
  const recTotal = strideSteps.filter((s) => s.kind === "recovery")
    .reduce((a, s) => a + (s.durationSeconds || 0), 0);
  // ⚠️ THE BODY IS A DISTANCE; the strides and their walk-backs stay on the clock, because a stride is
  // 20 seconds of relaxed speed and a walk-back is a rest. "Anything you run is a distance; anything
  // you rest is a time" — and byDistanceSet enforces that by converting only `steady` steps.
  const steps = byDistanceSet(framedRun(paces, minutes, (mid) => [
    {
      kind: "steady",
      label: "Conversational easy running (below the first threshold)",
      durationSeconds: Math.max(300, mid * 60 - recTotal),
      targetPaceSecPerKm: paces.easy,
      targetRpe: RPE.easy,
    },
    // Relaxed strides come after the easy portion, and the last walk-back is what finishes the run.
    ...strideSteps,
  ]));
  // ⚠️ THE TITLE IS REBUILT FROM THE STEPS, or it states a prescription the session no longer carries.
  // His screenshots name the distance ("7km Easy Run"), which is the honest thing to do once the run
  // ends at a distance — a title reading "37′ easy run" over a step reading 6.6 km is two answers.
  const km = kmLabel(stepsDistance(steps));
  return assemble(
    withStrides ? "strides" : "easy",
    withStrides ? `${km} easy + strides` : `${km} easy run`,
    "Foundation aerobic running. Start gently and settle into a conversational rhythm to the finish.",
    "easy",
    steps,
    RPE.easy,
  );
}

/**
 * A moderate run — the coach's "MOD".
 *
 * An entire gear the plan could not previously reach: quicker than easy, slower than steady, and
 * the pace most of a club runner's non-quality mileage actually sits at.
 *
 * ⚠️ Assembled as intensity "easy", not "moderate". The intensity bucket drives the
 * training-intensity distribution, and one 45′ run re-bucketed as moderate drops a build week's
 * easy fraction below the pyramidal floor — the plan then looks mis-periodised when it is not.
 * `contProgression` already sets this precedent for the same reason.
 */
export function moderateRun(paces: TrainingPaces, minutes: number, withStrides = false): SessionContent {
  const steps = byDistanceSet(framedRun(paces, minutes, (mid) => [
    block({ label: "Moderate — quicker than easy, still comfortable", minutes: mid, pace: paces.aerobic, rpe: RPE.aerobic }),
    // ⚠️ `trailing` — the strides are the last thing here, and with the ease-down gone the session would
    // otherwise end on an 80 m stride at repetition pace with nothing after it.
    ...(withStrides ? strides(5, { distanceMeters: 80, pace: paces.rep }, { durationSeconds: 60, pace: paces.easy }, undefined, true) : []),
  ]));
  const km = kmLabel(stepsDistance(steps));
  return assemble(
    "easy",
    withStrides ? `${km} moderate + strides` : `${km} moderate run`,
    "A gear up from easy but well short of a workout — steady breathing, controlled, and you should finish feeling you could have kept going.",
    "easy",
    steps,
    RPE.aerobic,
  );
}

/** An easy run that lifts to moderate for its last third. The non-beginner progression run. */
export function easyProgression(paces: TrainingPaces, minutes: number): SessionContent {
  let steps = framedRun(paces, minutes, (mid) => {
    const first = Math.max(1, Math.round(mid * 0.6));
    // ⚠️ EACH GEAR IS ITS OWN DISTANCE, which is exactly the shape his screenshots show for a
    // progressive run — "1km at 5:25/km, 1km at 5:15/km, 2km at 5:35/km". Converting the segments
    // rather than the whole is what lets the runner see where each gear change lands.
    return gears([
      { label: "Easy, conversational", minutes: first, pace: paces.easy, rpe: RPE.easy },
      { label: "Lift to moderate for the last third", minutes: Math.max(1, mid - first), pace: paces.aerobic, rpe: RPE.aerobic },
    ]);
  });
  steps = byDistanceSet(steps);
  return assemble(
    "easy",
    `${kmLabel(stepsDistance(steps))} easy → moderate finish`,
    "Start genuinely easy and lift a gear for the final third. Finishing a run slightly quicker than you started is a habit worth building.",
    "easy",
    steps,
    RPE.easy,
  );
}

// ---- Beginner run–walk ----------------------------------------------------

function clock(sec: number): string {
  if (sec % 60 === 0) return `${sec / 60}′`;
  if (sec < 60) return `${sec}″`;
  return `${Math.floor(sec / 60)}′${sec % 60 ? String(sec % 60).padStart(2, "0") + "″" : ""}`;
}

export type BeginnerSpec = { runSec: number; walkSec: number; targetRunMin: number };

const r15 = (s: number) => Math.max(30, Math.round(s / 15) * 15);
const clampN = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

// Build a run–walk session from a list of run-block durations (walks between). Runs are easy by feel.
function assembleRunWalk(
  paces: TrainingPaces,
  runBlocks: number[],
  walkSec: number,
  title: string,
  desc: string,
  extra: WorkoutStep[] = [],
): SessionContent {
  const steps: WorkoutStep[] = [
    { kind: "warmup", label: "Brisk walk to warm up", durationSeconds: 5 * 60, targetRpe: { min: 1, max: 2 } },
  ];
  runBlocks.forEach((rs, i) => {
    steps.push({
      kind: "rep",
      label: `Run ${clock(rs)} — easy, conversational`,
      durationSeconds: rs,
      targetPaceSecPerKm: paces.easy,
      targetRpe: { min: 3, max: 4 },
      repeatIndex: i + 1,
      repeatCount: runBlocks.length,
    });
    if (i < runBlocks.length - 1) {
      steps.push({ kind: "recovery", label: `Walk ${clock(walkSec)} — recover`, durationSeconds: walkSec, targetRpe: { min: 1, max: 2 } });
    }
  });
  steps.push(...extra);
  steps.push({ kind: "cooldown", label: "Easy walk to finish", durationSeconds: 3 * 60, targetRpe: { min: 1, max: 2 } });
  return assemble("easy", title, desc, "easy", steps, { min: 2, max: 4 });
}

/**
 * STAGES.md §10 (decision 2) — A WALK-RUN BLOCK'S SESSION AT ONE LEVEL: the run blocks with a walk between, or — one
 * block — a run without stopping. `keyMin`: the block's KEY RUN, that many minutes non-stop at a chatting pace, marked
 * `keyRun` so the checkpoint can find it. ⚠️ ITS WORDS GO TO THE CLINICAL REVIEWER WITH THE REST OF §10.
 */
export function walkRunSession(p: TrainingPaces, runBlocks: number[], walkSec: number, keyMin?: number): SessionContent {
  if (runBlocks.length === 1) {
    const min = Math.round(runBlocks[0]! / 60);
    const s = assembleRunWalk(
      p,
      runBlocks,
      0,
      keyMin ? `${min}′ without stopping — your key run` : `${min}′ without stopping`,
      keyMin
        ? `This block's key run: ${min} minutes of running without stopping, at a pace you could chat at. Go as slowly as you need — the only aim is not to stop. If anything hurts, walk, and say so after the run.`
        : `${min} minutes of easy running without stopping. Go as slowly as you need to keep going — a chatting pace the whole way.`,
    );
    return keyMin ? { ...s, keyRun: { minutes: keyMin } } : s;
  }
  return assembleRunWalk(
    p,
    runBlocks,
    walkSec,
    `Run–walk · ${runBlocks.length} × (${clock(runBlocks[0]!)} run / ${clock(walkSec)} walk)`,
    "Alternate easy running and walking. Run at a comfortable, chatty effort — walk breaks are part of the plan, not a failure.",
  );
}

// ---- Beginner run–walk flavours (rotate for variety) ----------------------

export function rwSteady(p: TrainingPaces, s: BeginnerSpec): SessionContent {
  const cycles = clampN(Math.round((s.targetRunMin * 60) / s.runSec), 4, 10);
  return assembleRunWalk(
    p,
    Array(cycles).fill(s.runSec),
    s.walkSec,
    `Run–walk · ${cycles} × (${clock(s.runSec)} run / ${clock(s.walkSec)} walk)`,
    "Alternate easy running and walking. Run at a comfortable, chatty effort — walk breaks are part of the plan, not a failure.",
  );
}

export function rwLadder(p: TrainingPaces, s: BeginnerSpec): SessionContent {
  let shape = [0.5, 0.75, 1, 1.3, 1, 0.75, 0.5].map((m) => r15(s.runSec * m));
  const k = (s.targetRunMin * 60) / shape.reduce((a, c) => a + c, 0);
  shape = shape.map((x) => r15(x * k));
  return assembleRunWalk(
    p,
    shape,
    s.walkSec,
    "Run–walk ladder — build up, then back down",
    "A ladder: the run blocks grow to a peak in the middle, then ease back down. It keeps your mind busy and gently stretches your limit. Walk whenever you need.",
  );
}

export function rwExplore(p: TrainingPaces, s: BeginnerSpec): SessionContent {
  const block = r15(s.runSec * 1.6);
  const cycles = clampN(Math.round((s.targetRunMin * 60) / block), 3, 6);
  return assembleRunWalk(
    p,
    Array(cycles).fill(block),
    s.walkSec + 15,
    "Explore run–walk — by feel",
    "Forget the stopwatch: run easy to a landmark — a tree, a bench, a lamppost — then walk to the next and repeat. Pick a route you enjoy; keep the effort easy and chatty.",
  );
}

export function rwBuildup(p: TrainingPaces, s: BeginnerSpec): SessionContent {
  const n = clampN(Math.round((s.targetRunMin * 60) / s.runSec), 4, 8);
  const blocks: number[] = [];
  for (let i = 0; i < n; i++) blocks.push(r15(s.runSec * (0.6 + 0.8 * (n <= 1 ? 1 : i / (n - 1)))));
  return assembleRunWalk(
    p,
    blocks,
    s.walkSec,
    "Build-up run–walk — finish stronger",
    "Start with the shortest runs and let them grow through the session. You'll finish feeling like you had more to give — the best way to end a run.",
  );
}

export function rwLong(p: TrainingPaces, s: BeginnerSpec): SessionContent {
  const block = r15(s.runSec * 1.4);
  // ⚠️ The upper bound is 12, not 8. It was 8, which capped the longest run-walk session at about
  // 56 minutes of running whatever was asked of it — so a "just getting started" runner heading for a
  // 10 km never got past a 2.5 km longest session. Twelve cycles of a 7-minute block is 84 minutes of
  // running, which is what a beginner half needs and is still a session a person can hold in mind.
  const cycles = clampN(Math.round((s.targetRunMin * 60) / block), 4, 12);
  return assembleRunWalk(
    p,
    Array(cycles).fill(block),
    s.walkSec,
    `Long run–walk · ${cycles} × (${clock(block)} run / ${clock(s.walkSec)} walk)`,
    "Your longest, easiest session of the week. Keep the runs relaxed — finishing comfortably is the whole goal.",
  );
}

// ---- Beginner continuous flavours (for those who can already jog) ----------

/**
 * A beginner's hill sprints: a few very short, very steep efforts inside an ordinary easy run.
 *
 * ⚠️ THE BEGINNER TRACK HAD NO NEUROMUSCULAR WORK AT ALL. Measured on a real 26-week beginner block:
 * 0 sessions containing an unpaced repetition, at either beginner status. It has progressions, explore
 * runs and gentle pickups - so it is not a bare track - but nothing that asks the legs to produce
 * force. That is the one thing a new runner's stride most needs and the cheapest thing to give them.
 *
 * ⚠️ EIGHT SECONDS, AND THE DOSE STARTS AT ONE. Short enough that no meaningful fatigue accumulates,
 * and the gradient caps the speed so the forces stay low however hard it is tried - which is exactly
 * why this is safe for somebody in their first weeks of running when fast running on the flat is not.
 * A FULL walk back down, longer than an experienced runner's, because the recovery is the safety.
 *
 * ⚠️ EVERY ADDED SECOND IS CARVED OUT OF THE EASY PORTION - the sprints AND the walk-backs. Its
 * sibling `contPickups` shipped with the pickups added on top and delivered exactly one minute more
 * than its title at every duration; a beginner reading "30 minutes" and running 34 is the same defect
 * with more of it. So the outing is the length the title claims.
 */
export function contHillSprints(p: TrainingPaces, rawMin: number, reps: number): SessionContent {
  const min = roundMinutes(rawMin);
  const n = Math.max(1, Math.round(reps));
  const SPRINT_SEC = 8, WALK_SEC = 60;
  const hills: WorkoutStep[] = [];
  for (let i = 1; i <= n; i++) {
    hills.push({ kind: "rep",
      label: SPRINT_SEC + "\u2033 hill sprint \u2014 short, powerful, tall and driving",
      durationSeconds: SPRINT_SEC, targetRpe: { min: 7, max: 8 }, repeatIndex: i, repeatCount: n });
    hills.push({ kind: "recovery",
      label: i < n ? "Walk all the way back down \u2014 full recovery before the next one"
        : "Walk back down and let your breathing settle",
      durationSeconds: WALK_SEC, targetRpe: { min: 1, max: 2 }, repeatIndex: i, repeatCount: n });
  }
  const added = n * (SPRINT_SEC + WALK_SEC);
  const steps = framedRun(p, min, (mid) => [
    { kind: "steady", label: "Easy, conversational running",
      durationSeconds: Math.max(300, mid * 60 - added), targetPaceSecPerKm: p.easy, targetRpe: RPE.easy },
    ...hills,
  ]);
  // The band's top comes from `assemble`, which spans every session's hardest step - a session
  // declaring RPE.easy while carrying maximal sprints made an honest rating evidence for easing the
  // whole plan off. See the note in `assemble`.
  return assemble("easy", min + "\u2032 easy + " + n + " hill sprint" + (n === 1 ? "" : "s"),
    "Easy running, then " + n + " very short sprint" + (n === 1 ? "" : "s") + " up a hill \u2014 about "
    + SPRINT_SEC + " seconds each, steep enough that you cannot go fast. Walk all the way back down "
    + "between them; that walk is the point. They are too short to tire you out and they teach your "
    + "legs to push.",
    "easy", steps, RPE.easy);
}

/**
 * ⚠️⚠️ THE BEGINNER TRACK'S QUALITY SESSIONS (owner, 2026-09-01: "i want to follow the books
 * recommendation"). Until now a beginner plan contained NO threshold, VO2 or race-pace work at all —
 * zero quality sessions across every week — and the owner met it in his own plan: a 5 km goal of 19:50
 * against a plan whose fastest prescribed pace was 4:43/km when he would have to race at 3:58.
 *
 * WHAT THE BOOK ACTUALLY PRESCRIBES, transcribed from the plates rather than the prose:
 *
 *   * "5K Level 1" (ch12, "low training volume plans for beginners", 12 weeks): weeks 1-3 carry NO
 *     quality at all, only 1-3 eight-second hill sprints on an easy run. Week 4 is the first quality
 *     session and it is a FARTLEK — 8 x 20 sec at 3K-1500m pace inside an easy 4-miler. It grows by
 *     DURATION and slows in pace (8 x 20s, 8 x 30s, then 8 x 40s at 5K-3K). Week 7 swaps to hill
 *     repetitions BY EFFORT (6 x 300m uphill at 3K effort). Week 8 is the first flat interval session
 *     (12 x 400m at 5K-3K). True 5K-pace work starts week 10 and the reps lengthen as they thin
 *     (6 x 800m, then 5 x 1K).
 *   * "10K Level 1" (14 weeks) is the same shape and states the rule most clearly: ONE quality session
 *     a week, every week, and the support work runs "from the fast end downward" — 1500m pace, then
 *     3K, then 5K — with GOAL pace arriving only in the final specific block, and race week run FASTER
 *     than race pace.
 *   * ⚠️ AND THE MOST BEGINNER-LIKE PLAN IN THE BOOK IS THE CALIBRATION POINT. The ch11 "Freshman
 *     Plan" — twelve weeks for a runner brand new to structured training, peaking at 26 miles — carries
 *     **hill sprints and fartlek and nothing else**. No threshold, no track intervals, no goal-pace
 *     work, no long run, no progression run. Its fartlek is at 5K pace throughout (4-6 x 30s growing
 *     to 6-8 x 45s), never at 1500m pace.
 *
 * SO OUR RUNNER SITS BETWEEN THE TWO, and the design follows: a long introductory period of nothing,
 * then a fartlek at 5 km effort for the bulk of the block (the Freshman diet), then a modest amount of
 * goal-pace work at the sharp end (Level 1's contribution). Level 1 opens at a FOUR-MILE long run,
 * which is at or above where our beginner track finishes for a 5 km, so copying its doses would be
 * prescribing a trained runner's session to somebody ramping from 2.6 km.
 *
 * ⚠️⚠️ THESE BUILD THE WORK AND NOT THE FRAME, AND THAT IS DELIBERATE. `buildWarmup` keys its
 * low-intensity exemption on the session's FIRST HARD EFFORT, so any session containing a real surge
 * takes the structured branch and gets a 15-19 minute warm-up ADDED ON TOP whatever its type. A builder
 * that also carried its own easy opening would deliver 49 minutes under a title claiming 30 — the
 * title-lying-about-the-session defect this file records fixing three times. So the title names the
 * WORK (the engine's own named-time convention for a quality session) and the generated warm-up and
 * cool-down supply Hudson's "first and last miles easy", which is exactly how his own key describes a
 * fartlek. Measured delivered length: ~37 minutes against a beginner's 34-minute long run — the same
 * proportion as his Level 1, where the fartlek is 4 miles against a 6-mile long run.
 */
export function begFartlek(p: TrainingPaces, count: number, surgeSec: number): SessionContent {
  const n = Math.max(3, Math.round(count));
  const steps: WorkoutStep[] = [];
  for (let i = 1; i <= n; i++) {
    steps.push({
      kind: "rep",
      label: surgeSec + "\u2033 surge at about 5 km effort \u2014 smooth and strong, never a sprint",
      durationSeconds: surgeSec,
      targetPaceSecPerKm: p.vo2,
      // ⚠️ RPE.cv {7,8}, NOT RPE.vo2 {8,9}. Thirty seconds at 5 km pace is not what racing a 5 km
      // feels like, and a band set too high makes an honest "6" read as much easier than intended —
      // which `assessTrainingFlags` turns into a proposal to speed the whole plan up.
      targetRpe: RPE.cv,
      repeatIndex: i,
      repeatCount: n,
    });
    steps.push({
      kind: "recovery",
      // ⚠️ THREE TIMES THE SURGE, from his own numbers rather than picked: the 10K Level 1 fartleks are
      // "4 x 30 sec w/2.5-min active recoveries" (5x) at 1500m pace and "6 x 45 sec w/2:15 active"
      // (3x) at 3K pace. Ours are at the slower 5 km effort, so the shorter ratio is the right one.
      label: i < n
        ? "Easy running until your breathing is back \u2014 no need to space them evenly"
        : "Easy running to finish",
      durationSeconds: surgeSec * 3,
      targetPaceSecPerKm: p.easy,
      targetRpe: RPE.easy,
      repeatIndex: i,
      repeatCount: n,
    });
  }
  return assemble("vo2", n + " \u00d7 " + surgeSec + "\u2033 fartlek",
    "Easy running with " + n + " short, faster bursts inside it \u2014 about " + surgeSec + " seconds "
    + "each at roughly the effort you could hold for 5 km. Smooth and strong, never a sprint. Run easy "
    + "until your breathing is back before the next one; they do not need to be evenly spaced.",
    "hard", steps, RPE.cv);
}

/**
 * Hill repetitions, BY EFFORT — Hudson's Level 1 week 7 ("6 x 300m uphill @ 3K effort w/jog-back
 * recoveries") and week 9 (8 x 300m).
 *
 * ⚠️ NO PACE BAND, AND THAT IS THE POINT RATHER THAN AN OMISSION. Pace up a hill is a function of the
 * gradient, so this engine has always prescribed hill work by effort alone — and for a beginner it is
 * also the safest session in the set, because it is the one that cannot be wrong about their fitness.
 * ⚠️ TIMED, NOT 300 METRES. 300m uphill takes a beginner 90-120 seconds; timing it means the session is
 * the same size for a 20-minute 5 km runner and a 45-minute one, which a distance never is.
 */
export function begHillReps(p: TrainingPaces, count: number, workSec: number): SessionContent {
  const n = Math.max(4, Math.round(count));
  const steps = hillReps(n, { seconds: workSec }, {
    label: workSec + "\u2033 uphill \u2014 strong and tall, about 5 km effort",
    recoveryLabel: "Jog or walk back down \u2014 all the way, every time",
    recoverySec: workSec + 45,
    rpe: RPE.vo2,
  });
  void p;
  return assemble("vo2", n + " \u00d7 " + workSec + "\u2033 hills",
    "Find a hill you can run up for about " + workSec + " seconds at a strong effort \u2014 the sort "
    + "you could hold for 5 km on the flat. Jog or walk all the way back down between them. The hill "
    + "sets the pace for you, so run by feel rather than by the watch.",
    "hard", steps, RPE.vo2);
}

/**
 * Specific-endurance intervals at GOAL RACE pace — Hudson's Level 1 weeks 10-12 and 10K Level 1's
 * final specific block, where "goal pace arrives" after the support work has come down from the fast
 * end.
 *
 * ⚠️⚠️ TIME-BASED, NOT DISTANCE-BASED, AND THIS IS MEASURED RATHER THAN PREFERRED. A hand-authored
 * distance dose costs whatever the runner's pace makes it, and our beginners span a very wide range.
 * Measured against a 17-minute work budget: 6 x 400m at goal pace fits a 19:50 5 km runner (15.2') and
 * even 8 x 200m OVERFLOWS for a 62:00 10 km runner (17.1'). Hudson prescribes by distance because his
 * Level 1 runners are far more alike than ours — and he uses time himself where it matters
 * ("15 x 1 min. @ 5K pace", 10K Level 1 week 7), which is the precedent this follows. Every other
 * beginner session in this engine is timed for the same reason.
 */
export function begIntervals(p: TrainingPaces, count: number, workSec: number): SessionContent {
  // ⚠️ The parameter is `count`, not `reps` — `reps()` is the step-builder helper this calls, and a
  // parameter of that name shadows it. Same trap as the two `fmtClock` functions this project shipped.
  const n = Math.max(3, Math.round(count));
  const steps = reps(n,
    { durationSeconds: workSec, pace: p.goalRace },
    { durationSeconds: workSec, pace: p.easy });
  const mins = Math.round(workSec / 60 * 10) / 10;
  const what = workSec % 60 === 0 ? mins + "\u2032" : workSec + "\u2033";
  return assemble("race-specific", n + " \u00d7 " + what + " at race pace",
    "The session that rehearses your race. " + n + " efforts of about " + what + " at the pace you are "
    + "aiming to race, with the same again easy in between. The first one should feel comfortable "
    + "\u2014 if it does not, the pace is wrong rather than you.",
    "hard", steps, RPE.cv);
}

export function contPickups(p: TrainingPaces, rawMin: number): SessionContent {
  // Still a timed run, so its minutes are a multiple of five — see roundMinutes. Rounded here
  // rather than in the title, so the steps and the title cannot disagree.
  const min = roundMinutes(rawMin);
  const PICKUP_SEC = 4 * 15;
  const pickups: WorkoutStep = { kind: "rep", label: "4 × 15″ relaxed pickups (smooth, not a sprint), walk/jog to recover", durationSeconds: PICKUP_SEC, targetPaceSecPerKm: p.steady, targetRpe: { min: 4, max: 5 }, repeatCount: 4 };
  // ⚠️⚠️ THE PICKUPS ARE CARVED OUT OF THE EASY PORTION, NOT ADDED ON TOP — and they were added on top,
  // so this session delivered exactly ONE MINUTE MORE THAN ITS TITLE at every single duration. Visible
  // on his own screen: "25′ easy + gentle pickups" with a chip reading 26 min. Measured across 20 / 25 /
  // 27 / 32 minutes: 21 / 26 / 28 / 33. The title lying about the session is the one thing the
  // named-time work exists to prevent, and `easyRun`'s strides already had this exact fix — the walk-back
  // recovery is taken out of the easy running rather than extending the run — so this was the same
  // defect in the sibling builder, never caught because its own guard summed the same steps it built.
  const steps = framedRun(p, min, (mid) => [
    { kind: "steady", label: "Easy, conversational running", durationSeconds: Math.max(300, mid * 60 - PICKUP_SEC), targetPaceSecPerKm: p.easy, targetRpe: RPE.easy },
    pickups,
  ]);
  return assemble("easy", `${min}′ easy + gentle pickups`, "Easy running with a few short, relaxed pickups to wake the legs up — smooth and controlled, never a sprint. Walk or jog easy after each one until your breathing is back.", "easy", steps, RPE.easy);
}

export function contProgression(p: TrainingPaces, rawMin: number): SessionContent {
  // Still a timed run, so its minutes are a multiple of five — see roundMinutes. Rounded here
  // rather than in the title, so the steps and the title cannot disagree.
  const min = roundMinutes(rawMin);
  const steps = framedRun(p, min, (mid) => {
    const steady = Math.min(5, Math.max(1, mid - 1));
    const easy = Math.max(1, mid - steady);
    return [
      { kind: "steady", label: "Easy, conversational", durationSeconds: easy * 60, targetPaceSecPerKm: p.easy, targetRpe: RPE.easy },
      { kind: "steady", label: "Lift to a comfortable steady effort", durationSeconds: steady * 60, targetPaceSecPerKm: p.steady, targetRpe: RPE.steady },
    ];
  });
  return assemble("easy", `${min}′ easy → steady finish`, "Start gently, run easy, then lift to a comfortable steady effort. Still controlled — you should be able to talk in short sentences.", "easy", steps, RPE.easy);
}

export function contExplore(p: TrainingPaces, rawMin: number): SessionContent {
  // Still a timed run, so its minutes are a multiple of five — see roundMinutes. Rounded here
  // rather than in the title, so the steps and the title cannot disagree.
  const min = roundMinutes(rawMin);
  const steps = framedRun(p, min, (mid) => [
    { kind: "steady", label: "Easy running by feel", durationSeconds: mid * 60, targetPaceSecPerKm: p.easy, targetRpe: RPE.easy },
  ]);
  return assemble(
    "easy",
    `${min}′ explore run — by feel`,
    "Run a route you enjoy at an easy, chatty effort. Start gently and explore by feel — just time on feet and fresh scenery.",
    "easy",
    steps,
    RPE.easy,
  );
}

// Easy run finished with short, sharp uphill sprints — big neuromuscular benefit, minimal fatigue.
export function easyHillStrides(paces: TrainingPaces, minutes: number, reps = 6): SessionContent {
  // ⚠️ SIX SPRINTS WITH A WALK BACK, NOT ONE 60-SECOND BLOCK. Spotted by the owner in a simulation of
  // this session: it shipped as a single step labelled "full walk-back recovery" with the recovery in
  // prose and nowhere else, so the brief could not say how long it was and the live session counted
  // through it as one unbroken minute at RPE 7-8. Same fault as the strides, and the last of its kind
  // — `audit-reps.ts` swept 3,378 sessions and found no other block with a prose-only recovery.
  // 45 seconds is the owner's call (2026-08-03), and it suits the effort: a 10-second maximal hill
  // sprint is about power, so the recovery exists to make the NEXT one as good as the last.
  // ⚠️ THE LAST SPRINT GETS ITS WALK BACK DOWN TOO — same reason as the strides. There was no trailing
  // recovery because the ease-down used to follow; with that gone (owner, 2026-08-03) the session ended
  // on a maximal 10-second hill sprint at RPE 8 with nothing after it, which is the one shape that would
  // have needed the cool-down jog reinstating. You have to walk back down the hill regardless — it was
  // always going to happen, it simply was not written down.
  // ⚠️ THE REP COUNT IS A PARAMETER AND ITS DEFAULT IS THE MAINTENANCE DOSE. Hill sprints are
  // introduced at 1-2 and built to 6-10 over the first couple of months, then held - the point of the
  // progression is that connective tissue adapts more slowly than the cardiovascular system, so the
  // dose earns its way up. A caller that wants the settled dose passes nothing and gets 6, which is
  // what every existing caller did before this was a parameter, so their sessions are unchanged.
  const SPRINT_SEC = 10, SPRINT_REPS = Math.max(1, Math.round(reps)), SPRINT_REC_SEC = 45;
  const hills: WorkoutStep[] = [];
  for (let i = 1; i <= SPRINT_REPS; i++) {
    hills.push({ kind: "rep", label: `${SPRINT_SEC}″ hill sprint — short and powerful, tall and driving`,
      durationSeconds: SPRINT_SEC, targetRpe: { min: 7, max: 8 }, repeatIndex: i, repeatCount: SPRINT_REPS });
    hills.push({ kind: "recovery",
      label: i < SPRINT_REPS ? "Walk back down — full recovery before the next one"
        : "Walk back down and let your breathing settle",
      durationSeconds: SPRINT_REC_SEC, targetRpe: { min: 1, max: 2 }, repeatIndex: i, repeatCount: SPRINT_REPS });
  }
  // ⚠️ The walk-backs come OUT of the easy portion, not on top of it — the same rule as the strides.
  // estimatedDurationSeconds feeds the volume and intensity models, so adding three and a half minutes
  // to every hill-sprint session would quietly reshape plans.
  // ⚠️ THE SPRINTS COME OUT OF THE EASY PORTION TOO, NOT JUST THE WALK-BACKS, so the outing is the
  // length the title claims. Carving only the recoveries left this session 0.33 to 1.00 minutes longer
  // than its own title depending on the dose — measured 46.00 minutes for a "45′ easy + hill sprints".
  // That is the defect the owner reported on the sibling builder in as many words: "25′ easy + gentle
  // pickups" with a chip reading 26 min. `contPickups` and `contProgression` were both fixed for it and
  // deliver exactly their titled minutes; among the minute-titled builders this was the last one left,
  // so this makes it consistent rather than special.
  const recTotal = hills.reduce((a, s) => a + (s.durationSeconds || 0), 0);
  const steps = framedRun(paces, minutes, (mid) => [
    { kind: "steady", label: "Easy, conversational running", durationSeconds: Math.max(300, mid * 60 - recTotal),
      targetPaceSecPerKm: paces.easy, targetRpe: RPE.easy },
    ...hills,
  ]);
  // The band's top comes from `assemble`, which spans every session's hardest step - a session
  // declaring RPE.easy while carrying maximal sprints made an honest rating evidence for easing the
  // whole plan off. See the note in `assemble`.
  return assemble(
    "strides",
    `${minutes}′ easy + hill sprints`,
    "Easy running plus a handful of short, sharp uphill sprints — big power and economy benefit for very little fatigue. Full recovery between; quality, not burn.",
    "easy",
    steps,
    RPE.easy,
  );
}

export function recoveryRun(paces: TrainingPaces, minutes: number): SessionContent {
  const steps = byDistanceSet([
    {
      kind: "steady" as const,
      label: "Very easy jog",
      durationSeconds: minutes * 60,
      // ⚠️ paces.recovery, not paces.easy. This session exists to be slower than an easy run, and
      // prescribing it at easy pace made it one — up to 50 s/km too fast against the 2 km spec.
      targetPaceSecPerKm: paces.recovery,
      targetRpe: { min: 1, max: 2 },
    },
  ]);
  return assemble(
    "recovery",
    `${kmLabel(stepsDistance(steps))} recovery jog`,
    "Very easy shakeout to promote recovery. Optional — walk or rest if tired.",
    "easy",
    steps,
    { min: 1, max: 2 },
  );
}

export type LongRunOptions = {
  steadyFinishMin?: number;
  racePace?: PaceRange;
  raceBlockMin?: number;
  /** What the race-pace work is called on screen and on the wrist ("marathon effort", …). */
  raceLabel?: string;
  /** RPE band for the race-pace work — marathon effort is steady, half effort is tempo. */
  raceRpe?: { min: number; max: number };
  /**
   * Progressive long run: the easy main is split 40% easy → 35% aerobic → 25% at finalPace,
   * biggest gear last. The easy share stays the LONGEST single step on purpose — the debrief
   * judges a run by its longest continuous step, and a progressive long run is still an easy run.
   *
   * ⚠️ finalCapMin/midCapMin are REQUIRED BY REVIEW, not optional polish. Uncapped percentages made
   * the progressive the only ungoverned format: a 3-day/week 4-hour marathoner drew a 240′ run with
   * 79′ aerobic + 57′ at marathon pace — nearly double the cap the same plan applied to its
   * fast-finish sibling, landing on exactly the runner least able to absorb it. Whatever the caps
   * shave off goes back into the easy first gear, so the run's length never changes.
   */
  progressive?: {
    finalPace: PaceRange; finalLabel: string; finalRpe: { min: number; max: number };
    finalCapMin?: number; midCapMin?: number;
  };
  /**
   * Interleaved race-pace blocks late in the run: N × blockMin with easy floats between —
   * "run your race pace on tired legs, recover just enough to do it again". The classic
   * marathon-block session, and where race-day fuelling gets practised.
   */
  blocks?: { count: number; blockMin: number; floatMin: number; pace: PaceRange; label: string; rpe: { min: number; max: number } };
  /** Title suffix, e.g. "· fast finish" — the minutes stay first so the week list scans. */
  titleSuffix?: string;
  /**
   * The race block's own words, when it is not a fast finish: a marathon-pace long run carries an hour or more at
   * marathon pace, and "fast finish" would describe it wrongly. Absent, the block is a fast finish, as before.
   */
  raceBlockText?: { label: string; description: string };
};

export function longRun(
  paces: TrainingPaces,
  minutes: number,
  opts: LongRunOptions = {},
): SessionContent {
  // ⚠️⚠️ THE LONG RUN'S MINUTES ARE **NOT** ROUNDED TO FIVE, AND THAT IS A MEASURED INCOMPATIBILITY
  // RATHER THAN AN OVERSIGHT. The owner asked for it — "multiples of 5's when we are talking about long
  // or easy runs (when its a timed run)", pointing at a "27′ long run" — and it was built, measured and
  // backed out:
  //   * **A five-minute quantum is larger than the progression guardrail allows on a short long run.**
  //     Five minutes of a 45-minute long run is 11%, and the evidence report's week-on-week ceiling is
  //     1.10. So a long run cannot both step in fives AND respect the clamp: the two rules contradict
  //     each other arithmetically, not incidentally. LONG_LIFT_STEP_MAX exists precisely to hold that
  //     line, after per-segment growth once built a tail of 33 transitions over 1.25x.
  //   * Measured, it broke SIX ladder guards outright — "a lift never builds a week-on-week jump tail
  //     — measured on BOTH definitions", "a deload's and the taper's long run is never LIFTED", "the
  //     invariant is reached by GROWING the long run, not by shrinking the week", "a beginner's long run
  //     knows what race they entered", and two more. They encode the exact minute relationships the
  //     ladder, the deload multiplier and the taper multiplier compute, and quantising the answer after
  //     the fact makes the delivered run disagree with what those decided.
  //   * In the audit it cost +13 transitions of 8,352 over the guardrail on its own.
  // ⚠️ THE ROUTE TO WHAT HE ACTUALLY WANTS IS THE DISTANCE CONVERSION, not this. Converted, this session
  // reads "8 km long run" — a round number, reached without touching the ladder's arithmetic at all,
  // because byDistanceSet rounds the OUTPUT while every minute the models see stays exact. See the note
  // on the title line below for what that conversion is still waiting on.
  // ⚠️ NO FRAME ON A LONG RUN EITHER END (owner, 2026-08-07). Unlike `framedRun`, this one's frame was
  // CARVED OUT of the named minutes (`body = minutes - warm - cool`), so the minutes have to be GIVEN
  // BACK to the easy running or an "80′ long run" quietly delivers 69 — the title lying about the
  // session, which is the one thing the named-time work exists to prevent. `body = minutes`.
  //
  // ⚠️ THAT MEANS COUNTED VOLUME RISES, AND IT IS NOT AN ERROR. Those minutes move from `warmup`/
  // `cooldown` — which `isPreparationStep` excludes — into `steady`, which counts. Measured: +8.5% per
  // long run, +3.7% per week before the volume fit and +2.1% after it re-converges; week-one anchoring
  // 24/320 → 27/320 above the 1.10× guardrail, worst case 1.55× → 1.62×. The runner runs exactly the
  // same eighty minutes either way; what changed is that all eighty are now counted as the easy running
  // they always were. The alternative — shrinking the outing to keep the count still — was measured
  // and is worse on every axis that matters: weeks under the easy floor 18 → 43 of 9,696, and three
  // distance-floor tests fail because a half-marathon block stops building past the race distance.
  //
  // ⚠️ THE COOL-DOWN GOES FROM EVERY LONG-RUN FORMAT, INCLUDING THE ONES THAT FINISH ON WORK. That
  // overrides the RPE-5 rule set on 2026-08-04 ("a run that finishes on work keeps its jog"), which
  // still governs threshold / VO2 / race-specific — where the last effort is 5 km pace rather than
  // marathon effort inside a two-hour run. Flagged to the owner; one constant to reverse if he
  // disagrees. The stretch session is still offered after every run.
  const warm = 0;
  const cool = 0;
  // ⚠️ `body` KEEPS THE COOL-DOWN'S MINUTES OUT OF THE DOSE MATHS, and that is load-bearing. Every
  // branch below sizes its race-pace work as a fraction of `body` (0.25 and 0.35 in the progressive,
  // the leftover lead-in in the blocks), so folding the cool-down's minutes in here to "give them back
  // to the easy running" instead grew every DOSE proportionally — measured, that put a 3-day
  // competitive half's week 9 at 67.3% easy and broke the polarized floor. The minutes are given back
  // at the END instead, where they can only ever land on easy running. Doses are byte-identical to
  // before the cool-down was removed.
  const body = Math.max(1, minutes - warm - cool);
  const steps: WorkoutStep[] = warm > 0 ? [easeIn(paces, warm)] : [];
  let description =
    "Long run develops durability: holding economy and mechanics under accumulated fatigue. Start gently and hold an easy rhythm to the finish.";
  // ⚠️ EVERY SEGMENT OF A LONG RUN IS A DISTANCE. This is the session he pointed at by name — his
  // screenshots read "7.5km Progressive Repeat Long Run" over segments of 2km / 1km / 1km / 2km / 1km /
  // 500m — and it is also the one this file already argued for: "Minutes are the right currency for
  // FATIGUE, which is why LONG_CEILING_MIN stays in minutes; but a race is a distance, and durability
  // for it is a distance too."
  // ⚠️ THE MINUTES GOING IN ARE UNTOUCHED, which is what keeps every model whole. `body`, the dose
  // fractions (0.25 / 0.35), `finishMin`, the caps and `LONG_CEILING_MIN` are all still minutes and
  // still computed first; the conversion happens only as the step is emitted, and `assemble` derives
  // the session's duration back from it at the same mid-band pace. So the only drift is the 100 m
  // rounding.
  const easyStep = (min: number): WorkoutStep => ({
    kind: "steady",
    label: "Easy aerobic running — build durability",
    durationSeconds: min * 60,
    targetPaceSecPerKm: paces.easy,
    targetRpe: RPE.easy,
  });

  if (opts.progressive) {
    // 40 / 35 / 25 — biggest gear last, capped, remainder back into the easy opening. The EASY
    // share stays the longest single step, so the debrief still judges this run against the easy
    // band. Coach's question answered on screen: how long easy, how long steady, over the run.
    const c = Math.min(opts.progressive.finalCapMin ?? Infinity, Math.max(1, Math.round(body * 0.25)));
    const b = Math.min(opts.progressive.midCapMin ?? Infinity, Math.round(body * 0.35));
    const a = Math.max(1, body - b - c);
    steps.push(easyStep(a));
    steps.push({
      kind: "steady",
      label: "Lift to a moderate aerobic rhythm — breathing deepens, still conversational",
      durationSeconds: b * 60,
      targetPaceSecPerKm: paces.aerobic,
      targetRpe: RPE.aerobic,
    });
    steps.push({
      kind: "steady",
      label: opts.progressive.finalLabel,
      durationSeconds: c * 60,
      targetPaceSecPerKm: opts.progressive.finalPace,
      targetRpe: opts.progressive.finalRpe,
    });
    description =
      "Progressive long run: three gears, biggest last. Start genuinely easy, lift to moderate through the middle, and finish strong on tired legs — the discipline is holding back early.";
  } else if (opts.blocks) {
    // Race-pace repeats late in the run, with easy floats between. The easy lead-in takes whatever
    // the work leaves, and never shrinks below a real run — the blocks are meant to land on tired
    // legs, which requires the tiredness first.
    let { count } = opts.blocks;
    const { blockMin, floatMin, pace, label, rpe } = opts.blocks;
    // ⚠️ Shed blocks rather than stretch the run. lead = max(10, body - work) alone ADDS time when
    // the run is too short for the work — a 50′ title over 52′ of steps, with the race block
    // promoted to the longest step and the debrief judging the whole run at race pace. Unreachable
    // through generatePlan today (its budget guard filters first), but longRun is an exported
    // template and the next caller lands here silently.
    while (count > 1 && body - (count * blockMin + (count - 1) * floatMin) < 10) count--;
    const work = count * blockMin + (count - 1) * floatMin;
    const lead = Math.max(10, body - work);
    steps.push(easyStep(lead));
    for (let i = 0; i < count; i++) {
      if (i > 0) {
        steps.push({
          kind: "recovery",
          label: "Float — easy running, just enough to go again",
          durationSeconds: floatMin * 60,
          targetPaceSecPerKm: paces.easy,
          targetRpe: RPE.easy,
        });
      }
      steps.push({
        kind: "steady",
        label,
        durationSeconds: blockMin * 60,
        targetPaceSecPerKm: pace,
        targetRpe: rpe,
      });
    }
    description =
      "Long run with race-pace blocks: get properly tired first, then run your goal pace in pieces with short floats between. This is where race rhythm — and race fuelling — get practised.";
  } else {
    const finishMin = (opts.steadyFinishMin ?? 0) + (opts.raceBlockMin ?? 0);
    steps.push(easyStep(Math.max(1, body - finishMin)));
    if (opts.raceBlockMin && opts.racePace) {
      steps.push({
        kind: "steady",
        label: opts.raceBlockText?.label ?? (opts.raceLabel
          ? `Fast finish at ${opts.raceLabel} — run it on tired legs`
          : "Race-specific block at goal effort (run while already fatigued)"),
        durationSeconds: opts.raceBlockMin * 60,
        targetPaceSecPerKm: opts.racePace,
        targetRpe: opts.raceRpe ?? RPE.steady,
      });
      description += opts.raceBlockText?.description ?? " Finishes with a sustained block at race effort — the point is meeting your goal pace when your legs are already heavy.";
    }
    if (opts.steadyFinishMin) {
      steps.push({
        kind: "steady",
        label: "Steady progressive finish",
        durationSeconds: opts.steadyFinishMin * 60,
        targetPaceSecPerKm: paces.steady,
        targetRpe: RPE.steady,
      });
      description += " Finishes steady, not as a race.";
    }
  }
  // ⚠️ A RUN THAT FINISHES EASY LOSES ITS COOL-DOWN; A RUN THAT FINISHES WITH WORK KEEPS ITS JOG.
  // The owner's decision removes the prescribed cool-down from the low-intensity running, and a plain
  // long run is exactly that — its last few minutes were easy pace inside a run that was already easy,
  // so they simply become part of the easy running and the stretch session takes it from there. But a
  // progressive long run ends at goal pace and a blocks long run ends on a race-pace repeat: stopping
  // dead there is the same proposition as stopping dead after intervals, which is why the threshold and
  // VO2 pools keep `cooldown()` too. Read from the LAST STEP's own effort rather than from `opts`, so a
  // new long-run format cannot be added without this deciding correctly for it.
  // ⚠️ Either way the outing is `minutes` long, because the title is built from it — a "69′ long run"
  // delivering 63 minutes would be the title lying about the session.
  // ⚠️ THE LINE IS AT RPE 5, NOT 4. A long run finishing at the aerobic/moderate gear is still
  // conversational — you can stop and stretch after it. From steady upwards (a goal-pace finish, a
  // race-pace repeat) it is work, and work gets jogged down. Drawn at 4 instead, an "easy → moderate
  // finish" was handed a cool-down jog it does not need, which is the very padding this change removes.
  // ⚠️ GUARDED ON `cool > 0`, and that guard is the whole reason the branch below still exists.
  // With the cool-down removed this is dead today — but written unguarded it is not merely dead, it is
  // ACTIVELY WRONG: the gentle branch adds nothing (harmless) while the else branch pushes
  // `cooldown(paces, 0)`, a zero-second step that nothing filters. It would reach the live session as
  // a step the runner cannot complete, the watch as a step with no duration, and `structureRows` as a
  // row reading "0′". Keeping the reasoning and gating it means restoring the cool-down is one
  // constant, and removing it cannot leave a phantom step behind.
  const last = steps[steps.length - 1];
  const finishesGently = (last?.targetRpe?.max ?? 0) <= RPE.aerobic.max;
  if (cool > 0) {
    if (finishesGently) {
      // Give the minutes to the easy running that is already there rather than appending a second easy
      // step saying almost the same thing.
      if (last) last.durationSeconds = (last.durationSeconds ?? 0) + cool * 60;
      else steps.push(easyStep(cool));
    } else {
      steps.push(cooldown(paces, cool));
      description += " Jog easy at the end — that finish is real work, and it needs winding down.";
    }
  }
  // ⚠️ REBUILT FROM THE STEPS, NOT FROM `minutes`. A title reading "107′ long run" over segments that
  // add up to 16.4 km is two answers to one question, and his screenshots name the distance.
  // ⚠️⚠️ THE LONG RUN IS DELIBERATELY STILL ON THE CLOCK, AND THIS WAS TRIED AND MEASURED BEFORE IT WAS
  // DECIDED. It is the session the owner pointed at by name — his screenshots read "7.5km Progressive
  // Repeat Long Run" — and converting it is two lines. What it costs is the reason it is not here yet:
  //   * Every branch above sizes its work as a FRACTION OF `body` in minutes, and `finalCapMin` /
  //     `midCapMin` are review requirements measured in minutes. Those still work — the caps are
  //     applied before any conversion — but SIX guards read the delivered dose back off the steps in
  //     minutes and go blind the moment a work segment carries a distance instead: "the long run reads
  //     like a session — real doses, in the right phases only", "the lift is clamped to the plan's own
  //     peak long run", "a lift never builds a week-on-week jump tail — measured on BOTH definitions",
  //     and the easy-floor belt among them.
  //   * And rounding is not free here. With each segment rounded independently, **428 of 23,520 long
  //     runs came out SHORTER than the week before** — against a ladder this engine goes to real
  //     trouble to keep monotone. byDistanceSet's apportioning fixes that (one rounding per session,
  //     handed to the longest segments), which is why it exists and why the low-intensity family uses
  //     it; but proving it holds across the dose machinery needs those six guards restated first.
  // The honest order is: make those guards gate-agnostic, THEN convert this. Two lines, and they are
  // `steps = byDistanceSet(steps)` here plus the title below.
  const title = `${minutes}′ long run` + (opts.titleSuffix ? ` ${opts.titleSuffix}` : "");
  // ⚠️ The session's intended-effort band must SPAN the work, or the debrief calls a perfect
  // execution overcooked: plannedRpeBandOf short-circuits on the session band, so a runner who ran
  // a race-pace block exactly as prescribed and honestly reported five-out-of-ten was told it was
  // "meant to feel about 2–3" after every structured long run — and two of those in a row raised
  // an ease-off flag from correctly executed sessions.
  // The band's top comes from `assemble`, which spans every session's hardest step - see the note
  // there. This used to compute it here; one place, not two.
  return assemble("long", title, description, "easy", steps, RPE.easy);
}

// ---- Threshold (incl. tempo, cruise, fartlek) -----------------------------

/**
 * A quality-session format.
 *
 * `id` is the stable handle: positional indexes into these arrays are a trap (the taper used to be
 * `vo2Session(p, 3)`, so inserting any format above it silently changed every plan's race-week
 * session). Insert freely — nothing may depend on order.
 *
 * `phases` is what makes a big library reachable. Selection is `variant % pool.length`, so a flat
 * pool longer than the plan's week count leaves formats permanently unused. Filtering by phase
 * first shrinks each pool to something a 12-week plan can genuinely cycle through, and keeps
 * peak-only work out of week two.
 */
type QualityFormat = {
  id: string;
  title: string;
  desc?: string;
  build: (p: TrainingPaces) => WorkoutStep[];
  /** Phases this format belongs in. */
  phases: Phase[];
  /** Session-wide effort band, when it differs from the family default (e.g. a maximal time trial). */
  rpe?: RpeBand;
  /** Intensity bucket, when it differs from the family default. */
  intensity?: Session["intensity"];
  /** "big" formats are held back on deload weeks; "small" are the gentlest in the pool. */
  load?: "small" | "normal" | "big";
  /** Only offer to an athlete who has said they train competitively. */
  competitiveOnly?: boolean;
  /** High connective-tissue load — withheld from anyone returning from injury. */
  skipWhenReturning?: boolean;
  /**
   * Shortest event this format suits, in km. Race-pace volume has to be read against the race:
   * "2 × 5 km at goal pace" is a fine half-marathon session and an absurd one for a 5 km runner,
   * who would be covering twice their race distance at race effort.
   */
  minEventKm?: number;
  /**
   * Longest event this format suits, in km — the mirror of `minEventKm`. "5 × 1 km at goal race pace" is a 5 km
   * session; for a marathoner it would be five kilometres of marathon pace under a 5 km runner's title.
   */
  maxEventKm?: number;
  /**
   * Only for a lighter week — a recovery week, or the taper (which asks with `isDeload`). "4 × 1 km at goal race pace"
   * is the right touch of race pace in the week before a 5 km and too little for a 5 km runner's peak week, where
   * coaches give 5–6 km of it; without this the rotation drew it into ordinary peak weeks.
   */
  lighterWeekOnly?: boolean;
};

export type FormatCtx = {
  phase?: Phase;
  /** The goal race distance in km, so race-pace volume can be read against it. */
  eventKm?: number;
  isDeload?: boolean;
  competitive?: boolean;
  returning?: boolean;
  /** Set when the week already carries another quality session — keeps the biggest formats out. */
  avoidBig?: boolean;
  /**
   * A tighter work budget than QUALITY_WORK_CAP_SEC, in seconds, for a runner whose WHOLE session is
   * capped — today only a 12-17 year old (see src/domain/youth.ts and YOUTH.md).
   *
   * ⚠️ IT NARROWS THE SAME FILTER RATHER THAN ADDING A SECOND ONE, so it inherits that filter's
   * "cheapest wins" fallback: a pool with nothing inside the budget still yields the smallest format
   * rather than nothing at all. A youth runner must never end up with no quality session because the
   * library has no short enough one — they get the shortest there is, and the post-condition sweep in
   * test/youth-plan-limits.test.ts is what reports it if even that is over.
   */
  maxWorkSec?: number;
};

/**
 * Pick a format for this week, honouring the context and never returning nothing.
 *
 * Filters narrow the pool; if a filter would empty it, that filter is dropped rather than throwing
 * — a plan must always be generatable, even for a returning beginner in a deload taper week.
 */
/**
 * The longest a single quality session's work-and-recovery portion may be, and why a cap exists.
 *
 * ⚠️ A HAND-AUTHORED FORMAT HAS A FIXED STRUCTURE, SO ITS COST IN MINUTES IS WHATEVER THE RUNNER'S
 * OWN PACE MAKES IT — and for a slow runner a distance-gated format with equal-distance jog
 * recoveries becomes something nobody would prescribe. Measured on a real 20-week half-marathon
 * plan for a 40:00 5 km runner training three days a week, the week-14 quality slot drew
 * "Ladder: 1-2-3-4-3-2-1 km / equal jog" and delivered **176 minutes** — 16 km of work plus 16 km
 * of jog at about 10:30/km. Two hours and fifty-six minutes, as one of that week's three runs, and
 * LONGER THAN THEIR OWN LONG RUN. That single session put the week 1.55x over its trailing
 * four-week mean and dropped it to 66% easy, so it breached both the progression guardrail and the
 * intensity floor at once.
 *
 * ⚠️ AND IT IS WHY THE EASY FLOOR CANNOT BE ENFORCED ABSOLUTELY TODAY. `volumeScale`'s intensity
 * check is deliberately COMPARATIVE — "did scaling down make this worse?" — and its comment
 * explains that an absolute check would "correct" a plan that breached at its natural size back to
 * that same breaching plan. A plan breaches at its natural size precisely because one library
 * session is an enormous share of a small week. Cap the session and that whole chain unlocks.
 *
 * ⚠️ 90 MINUTES IS MEASURED, NOT PICKED. Sweeping every reachable format at four abilities and
 * counting how many survive each cap:
 *
 *     cap      15:00 5k   25:00 5k   35:00 5k   40:00 5k     under-75%-easy weeks   worst week
 *     none        62/62      62/62      62/62      62/62          635 (3.45%)          61.4%
 *     90 min      62/62      61/62      61/62      59/62          618 (3.36%)          65.0%
 *     75 min      62/62      61/62      57/62      50/62          554 (3.01%)          66.4%
 *     70 min      62/62      61/62      53/62      46/62          468 (2.55%)          67.6%
 *     65 min      62/62      61/62      50/62      42/62          415 (2.26%)          66.4%
 *     60 min      61/62      60/62      44/62      38/62          380 (2.07%)          67.2%
 *
 * 70 is the point where the WORST week stops improving — below it the figure oscillates around 66-67%
 * rather than falling further, because what remains is structural (a three-run week in the peak phase
 * carries one quality session however short it is) and no session cap can reach it. At 60 the slowest
 * runner loses a third of the library, which trades an absurd session for a monotonous block, and
 * `test/session-library.test.ts` guards variety explicitly. At 70 they keep 46 of 62 formats and
 * nobody faster loses any.
 *
 * ⚠️ AND 70 IS THE SPEC'S OWN ARITHMETIC RATHER THAN A NUMBER FITTED TO THIS TABLE. The commissioned
 * handoff caps a cruise-threshold session at 60 minutes of WORK and a continuous one at 40; 60
 * minutes of work with short jog recoveries lands near 70 in total. The table is what confirms the
 * principled number is also the sensible one, which is the only reason to trust either.
 *
 * ⚠️ IT REFUSES A FORMAT; IT NEVER TRUNCATES ONE. Shedding repetitions from a ladder would deliver
 * 1-2-3-4 under a title promising 1-2-3-4-3-2-1, and a title that lies is a defect this file guards
 * against elsewhere. The pool is filtered instead, which is the mechanism `selectFormat` already
 * uses for every other constraint.
 */
export const QUALITY_WORK_CAP_SEC = 70 * 60;

/** A step's cost in seconds, in the same currency the intensity model uses. */
function stepCostSec(st: WorkoutStep): number {
  if (st.durationSeconds) return st.durationSeconds;
  if (st.distanceMeters && st.targetPaceSecPerKm) {
    const mid = (st.targetPaceSecPerKm.minSecPerKm + st.targetPaceSecPerKm.maxSecPerKm) / 2;
    return (st.distanceMeters / 1000) * mid;
  }
  // Effort-only work in metres — a hill sprint, which carries no pace on purpose. The engine's own
  // intensity model uses 4 m/s for exactly this case rather than counting it as nothing.
  if (st.distanceMeters) return st.distanceMeters / 4;
  return 0;
}

/**
 * What a format costs THIS runner between the warm-up and the cool-down. The frame is excluded
 * because it is the same for every format and is not what makes one of them absurd.
 */
export function formatWorkSec(fmt: QualityFormat, paces: TrainingPaces): number {
  let total = 0;
  for (const st of fmt.build(paces)) total += stepCostSec(st);
  return total;
}

function selectFormat(
  pool: QualityFormat[],
  variant: number,
  ctx: FormatCtx,
  paces?: TrainingPaces,
): QualityFormat {
  const narrow = (list: QualityFormat[], keep: (f: QualityFormat) => boolean) => {
    const next = list.filter(keep);
    return next.length ? next : list;
  };
  let list = pool;
  if (ctx.phase) list = narrow(list, (f) => f.phases.includes(ctx.phase!));
  // ⚠️ BOTH BOUNDS IN ONE FILTER, so `narrow` keeps or drops them together — dropped separately, a pool could keep
  // the floor and lose the ceiling, and hand a marathoner the 5 km sessions.
  if (ctx.eventKm !== undefined) {
    list = narrow(list, (f) => (f.minEventKm ?? 0) <= ctx.eventKm! && ctx.eventKm! <= (f.maxEventKm ?? Infinity));
  }
  if (!ctx.competitive) list = narrow(list, (f) => !f.competitiveOnly);
  if (!ctx.isDeload) list = narrow(list, (f) => !f.lighterWeekOnly);
  if (ctx.returning) list = narrow(list, (f) => !f.skipWhenReturning);
  if (ctx.isDeload || ctx.avoidBig) list = narrow(list, (f) => f.load !== "big");
  // ⚠️ A DELOAD PREFERS THE SHORTEST SESSION IN THE POOL, and that is how the week gets lighter WITHOUT
  // getting soft (owner's constraint, 2026-08-06: "I don't want users thinking the plan isn't
  // challenging enough"). Dropping the "big" formats was the only thing a deload did here, so it still
  // drew a full-length session and the week's measured cut came out at 13% on a 5 km block — barely an
  // absorb week. The runner still gets a genuine hard session, at the same intensity; it is simply
  // short. That is exactly what `taperSession` does with `vo2-10x1`, for the same reason.
  // `narrow` falls back to the wider list when nothing qualifies, so a pool with no "small" format is
  // unaffected rather than broken.
  if (ctx.isDeload) list = narrow(list, (f) => f.load === "small");
  /**
   * ⚠️ A 12-17 RUNNER PREFERS THE SMALL FORMATS TOO, for the same reason a deload does: they get a
   * genuine hard session at the same intensity, it is simply short. Measured before this, a
   * 13-year-old on the main track was handed a race-specific session covering 8.6 km against a 6 km
   * whole-session ceiling -- the pool's cheapest was still too big, and `maxWorkSec` alone could not
   * help because the cost filter's own fallback takes the cheapest rather than nothing.
   * ⚠️ `narrow` drops the filter when nothing qualifies, so a pool with no small format still yields
   * a session rather than none. Where even the smallest is over the ceiling the post-condition sweep
   * reports it; that is a gap in the library, not something to paper over here.
   */
  if (ctx.maxWorkSec != null) list = narrow(list, (f) => f.load === "small");
  // ⚠️ THE COST FILTER IS LAST, AND IT DOES NOT USE `narrow`. Every filter above expresses "this
  // format is not appropriate here" and falling back to the wider list is right for all of them. A
  // format that would take this runner two and a half hours is not merely inappropriate — so where
  // nothing qualifies, the CHEAPEST format is taken rather than the whole pool. In practice that
  // branch is unreachable (`vo2-10x1` costs about 19 minutes at any ability), but relying on a
  // constant in another table to keep a guardrail true is how a guardrail stops being one.
  if (paces) {
    const capSec = Math.min(QUALITY_WORK_CAP_SEC, ctx.maxWorkSec ?? Infinity);
    const affordable = list.filter((f) => formatWorkSec(f, paces) <= capSec);
    if (affordable.length) list = affordable;
    else {
      let cheapest = list[0]!;
      let best = formatWorkSec(cheapest, paces);
      for (const f of list) {
        const c = formatWorkSec(f, paces);
        if (c < best) { best = c; cheapest = f; }
      }
      list = [cheapest];
    }
  }
  // Modulo over a stable, sorted-by-id list so the rotation does not shift when formats are added
  // in the middle of the array.
  const ordered = [...list].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const i = ((variant % ordered.length) + ordered.length) % ordered.length;
  return ordered[i]!;
}

/** Look a format up by id — for the places that need one specific session, not a rotation. */
function formatById(pool: QualityFormat[], id: string): QualityFormat {
  const f = pool.find((x) => x.id === id);
  if (!f) throw new Error(`unknown session format: ${id}`);
  return f;
}

const THRESHOLD_DESC =
  "Controlled but demanding (RPE 6–7). You should finish knowing you could do one more rep.";

const THRESHOLD_FORMATS: QualityFormat[] = [
  // — classic interrupted threshold —
  { id: "thr-3x8", title: "3 × 8′ threshold / 2′ jog", phases: ["base", "build", "peak"],
    build: (p) => reps(3, { durationSeconds: 8 * 60, pace: p.threshold }, { durationSeconds: 2 * 60, pace: p.easy }) },
  { id: "thr-4x6", title: "4 × 6′ threshold / 90″ jog", phases: ["base", "build", "peak"],
    build: (p) => reps(4, { durationSeconds: 6 * 60, pace: p.threshold }, { durationSeconds: 90, pace: p.easy }) },
  { id: "thr-5x5", title: "5 × 5′ threshold / 90″ jog", phases: ["base", "build", "peak"],
    build: (p) => reps(5, { durationSeconds: 5 * 60, pace: p.threshold }, { durationSeconds: 90, pace: p.easy }) },
  { id: "thr-6x8", title: "6 × 8′ threshold / 2′ jog", phases: ["build", "peak"], minEventKm: 10, load: "big", competitiveOnly: true,
    desc: "Forty-eight minutes of threshold. A big, honest session — hold the same effort on the last rep as the first.",
    build: (p) => reps(6, { durationSeconds: 8 * 60, pace: p.threshold }, { durationSeconds: 2 * 60, pace: p.easy }) },

  // — continuous tempo —
  { id: "thr-cont-25", title: "25′ continuous tempo", phases: ["base", "build"], load: "small",
    desc: "One controlled, continuous tempo effort (RPE 6–7) — comfortably hard, steady rhythm start to finish.",
    build: (p) => [block({ label: "Continuous controlled tempo", minutes: 25, pace: p.threshold, rpe: RPE.threshold })] },
  { id: "thr-cont-40", title: "40′ continuous tempo", phases: ["build", "peak"], minEventKm: 10, load: "big", competitiveOnly: true,
    desc: "A long, unbroken tempo. Slightly easier per kilometre than a short one — the challenge is holding rhythm, not speed.",
    build: (p) => [block({ label: "Long continuous tempo — settle and hold", minutes: 40, pace: p.tempo, rpe: RPE.tempo })] },
  { id: "thr-tempo-8k", title: "8 km continuous tempo", phases: ["build", "peak"], load: "big",
    desc: "A true tempo by distance — a shade easier than threshold, held for eight kilometres. Rhythm work for the second half of a race.",
    build: (p) => [{ kind: "steady", label: "8 km at true tempo — smooth and repeatable", distanceMeters: 8000, targetPaceSecPerKm: p.tempo, targetRpe: RPE.tempo }] },
  { id: "thr-tempo-10k", title: "10 km continuous tempo", phases: ["build", "peak"], minEventKm: 10, load: "big", competitiveOnly: true,
    desc: "Ten kilometres of true tempo. The session that makes half-marathon pace feel ordinary.",
    build: (p) => [{ kind: "steady", label: "10 km at true tempo — patient, even, controlled", distanceMeters: 10000, targetPaceSecPerKm: p.tempo, targetRpe: RPE.tempo }] },

  // — cruise intervals —
  { id: "thr-5xmile", title: "5 × 1 mile cruise / 90″ jog", phases: ["build", "peak"], minEventKm: 10, load: "big",
    build: (p) => reps(5, { distanceMeters: 1609.344, pace: p.threshold }, { durationSeconds: 90, pace: p.easy }) },
  { id: "thr-6x1k", title: "6 × 1 km cruise / 60″ jog", phases: ["base", "build", "peak"],
    build: (p) => reps(6, { distanceMeters: 1000, pace: p.threshold }, { durationSeconds: 60, pace: p.easy }) },
  { id: "thr-4x2k", title: "4 × 2 km / 400 m jog", phases: ["build", "peak"], minEventKm: 10, load: "big",
    desc: "Long cruise reps with a jogged 400 m between. Eight kilometres of quality without the grind of one continuous block.",
    build: (p) => reps(4, { distanceMeters: 2000, pace: p.threshold }, { distanceMeters: 400, pace: p.easy }) },
  { id: "thr-3x3k", title: "3 × 3 km / 2′ jog", phases: ["build", "peak"], minEventKm: 10, load: "big", competitiveOnly: true,
    desc: "Three long reps at threshold. Concentration as much as fitness — the middle kilometre of each is where it is won.",
    build: (p) => reps(3, { distanceMeters: 3000, pace: p.threshold }, { durationSeconds: 2 * 60, pace: p.easy }) },
  { id: "thr-2x15", title: "2 × 15′ threshold / 3′ float", phases: ["build", "peak"], load: "big",
    desc: "Two long threshold blocks (RPE 6–7) with an easy float between — builds the ability to hold effort.",
    build: (p) => reps(2, { durationSeconds: 15 * 60, pace: p.threshold }, { durationSeconds: 3 * 60, pace: p.steady }) },
  { id: "thr-4x10", title: "4 × 10′ tempo / 2′ walk", phases: ["build", "peak"],
    desc: "Four ten-minute tempo blocks with a full walking break. The walk is deliberate — it keeps every block honest rather than letting them blur into one.",
    build: (p) => reps(4, { durationSeconds: 10 * 60, pace: p.tempo }, { durationSeconds: 2 * 60, walk: true }) },

  // — fartlek and progression —
  { id: "thr-fartlek-6x3", title: "Threshold fartlek: 6 × 3′ brisk / 2′ easy", phases: ["base", "build"],
    desc: "Fartlek — run the brisk blocks by feel at a controlled-hard effort (RPE 6–7), easy in between. Keep it playful and rolling; the clock is a guide, not a cage.",
    build: (p) => reps(6, { durationSeconds: 3 * 60, pace: p.threshold }, { durationSeconds: 2 * 60, pace: p.easy }) },
  { id: "thr-prog-2gear", title: "Progression tempo: 10′ steady → 10′ threshold", phases: ["base", "build"], load: "small",
    desc: "Start steady and lift into threshold for the second half — a controlled progression, finishing strong but never sprinting.",
    build: (p) => gears([
      { label: "Steady build", minutes: 10, pace: p.steady, rpe: RPE.steady },
      { label: "Lift to threshold", minutes: 10, pace: p.threshold, rpe: RPE.threshold },
    ]) },
  { id: "thr-prog-70", title: "Progression run: 60′, a gear up every 10′", phases: ["build", "peak"], load: "big", competitiveOnly: true,
    desc: "Start genuinely easy and lift a gear every ten minutes, finishing at threshold. The discipline is in the first twenty minutes — go too hard early and the last block is impossible.",
    build: (p) => gears([
      { label: "Easy — resist the urge to push", minutes: 10, pace: p.easy, rpe: RPE.easy },
      { label: "Moderate", minutes: 10, pace: p.aerobic, rpe: RPE.aerobic },
      { label: "Steady", minutes: 10, pace: p.steady, rpe: RPE.steady },
      { label: "True tempo", minutes: 10, pace: p.tempo, rpe: RPE.tempo },
      { label: "Threshold", minutes: 10, pace: p.threshold, rpe: RPE.threshold },
      { label: "Hold threshold to the line", minutes: 10, pace: p.threshold, rpe: RPE.threshold },
    ]) },
  { id: "thr-gears-4", title: "Geared run: easy → steady → tempo → easy", phases: ["build", "peak"],
    desc: "Four gears in one continuous run. Changing pace deliberately mid-run — and settling again afterwards — is a skill a race asks for and a steady run never trains.",
    build: (p) => gears([
      { label: "Easy to open up", minutes: 12, pace: p.easy, rpe: RPE.easy },
      { label: "Lift to steady", minutes: 12, pace: p.steady, rpe: RPE.steady },
      { label: "Lift to tempo — the hard part", minutes: 14, pace: p.tempo, rpe: RPE.tempo },
      { label: "Ease back down and finish relaxed", minutes: 10, pace: p.easy, rpe: RPE.easy },
    ]) },

  // — compound: two different stimuli in one session —
  { id: "thr-plus-hills", title: "5 × 5′ threshold, then 8 × 30″ hills", phases: ["base", "build"], load: "big",
    competitiveOnly: true, skipWhenReturning: true,
    desc: "Threshold first, hills second — the hills land on tired legs, which is the point. Run the hills by effort; pace on a climb means nothing.",
    build: (p) => [
      ...reps(5, { durationSeconds: 5 * 60, pace: p.threshold }, { durationSeconds: 90, pace: p.easy }),
      setBreak(p, 180, "Easy jog across to your hill"),
      ...hillReps(8, { seconds: 30 }, { recoverySec: 90, recoveryLabel: "Walk back down", rpe: RPE.maximal }),
    ] },
  { id: "thr-plus-cv", title: "2 × 2 km threshold, then 3 × 1 km at CV", phases: ["build", "peak"], load: "big",
    competitiveOnly: true,
    desc: "Two gears in one session: controlled threshold first, then a genuine lift to critical velocity. The second block should feel distinctly quicker, not just harder.",
    build: (p) => [
      ...reps(2, { distanceMeters: 2000, pace: p.threshold }, { durationSeconds: 2 * 60, pace: p.easy }),
      setBreak(p, 180),
      ...reps(3, { distanceMeters: 1000, pace: p.cv }, { durationSeconds: 2 * 60, pace: p.easy }),
    ] },
  { id: "thr-sandwich", title: "Tempo sandwich: 3 km tempo, 5 × 3′ CV, 3 km tempo", phases: ["build", "peak"], minEventKm: 10, load: "big",
    competitiveOnly: true,
    desc: "Tempo, faster work, then tempo again on tired legs. The closing block is the session — holding rhythm when it has already been taken off you.",
    build: (p) => [
      { kind: "steady", label: "3 km at true tempo", distanceMeters: 3000, targetPaceSecPerKm: p.tempo, targetRpe: RPE.tempo },
      setBreak(p, 120),
      ...reps(5, { durationSeconds: 3 * 60, pace: p.cv }, { distanceMeters: 200, pace: p.easy }),
      setBreak(p, 120),
      { kind: "steady", label: "3 km at true tempo — tired, and that is the point", distanceMeters: 3000, targetPaceSecPerKm: p.tempo, targetRpe: RPE.tempo },
    ] },
  { id: "thr-tempo-plus-reps", title: "4 km threshold, then 4 × 1 km at CV", phases: ["build", "peak"], minEventKm: 10, load: "big",
    competitiveOnly: true,
    desc: "A solid threshold block to take the edge off, then kilometre reps quicker than it. Classic race-preparation shape.",
    build: (p) => [
      { kind: "steady", label: "4 km at threshold", distanceMeters: 4000, targetPaceSecPerKm: p.threshold, targetRpe: RPE.threshold },
      setBreak(p, 300, "5′ easy jog"),
      ...reps(4, { distanceMeters: 1000, pace: p.cv }, { durationSeconds: 2 * 60, pace: p.easy }),
    ] },
  { id: "thr-2xtempo10", title: "2 × 10′ true tempo / 4′ jog", phases: ["base", "build"], load: "small",
    desc: "Two honest tempo blocks with a generous jog between. A gentle way into tempo work, or a steadying session in a heavy week.",
    build: (p) => reps(2, { durationSeconds: 10 * 60, pace: p.tempo }, { durationSeconds: 4 * 60, pace: p.easy }) },

  // — hills as the session —
  { id: "thr-kenyan-20", title: "20′ Kenyan hills", phases: ["base", "build"],
    desc: "Twenty minutes of continuous rolling hills — strong and even up, relaxed and controlled down, never stopping. Pace is meaningless here; the hill sets the effort.",
    build: () => [kenyanHills(20)] },
  { id: "thr-kenyan-30", title: "30′ Kenyan hills", phases: ["base", "build"], load: "big", competitiveOnly: true,
    desc: "Half an hour of unbroken undulating running. Enormously effective and much kinder on the legs than the equivalent on the flat.",
    build: () => [kenyanHills(30)] },
  { id: "thr-kenyan-tempo", title: "20′ Kenyan hills straight into 5 km tempo", phases: ["build", "peak"], minEventKm: 10, load: "big",
    competitiveOnly: true, skipWhenReturning: true,
    desc: "Hills, then straight onto the flat at tempo with no recovery. Brutal and specific — it teaches your legs to find rhythm again after a climb has taken it away.",
    build: (p) => [
      kenyanHills(20),
      { kind: "steady", label: "Straight into 5 km at true tempo — no rest", distanceMeters: 5000, targetPaceSecPerKm: p.tempo, targetRpe: RPE.tempo },
    ] },
];

/**
 * The whole quality library, built at THIS runner's paces, for the "build your own run" browser.
 *
 * ⚠️ THIS IS THE PLAN'S OWN LIBRARY, NOT A PARALLEL ONE. Every workout offered here is a format the
 * generator itself schedules, at the runner's own derived paces — so a session picked by hand is
 * the same evidence-based session, judged by the same debrief, as one the plan prescribed. A second
 * hand-written catalogue would drift from this one within a release and quietly teach different
 * paces.
 *
 * Filters mirror the generator's: `competitiveOnly` and `skipWhenReturning` are honoured, and
 * `minEventKm` keeps "2 × 5 km at goal pace" away from a 5 km runner, who would otherwise be
 * offered twice their race distance at race effort.
 */
export type WorkoutOption = {
  id: string;
  type: SessionType;
  title: string;
  description: string;
  load: "small" | "normal" | "big";
  minutes: number;
  km: number | null;
  session: SessionContent;
};

export function listWorkouts(paces: TrainingPaces, ctx: FormatCtx = {}): WorkoutOption[] {
  const pools: Array<[SessionType, QualityFormat[], (f: QualityFormat) => SessionContent]> = [
    ["threshold", THRESHOLD_FORMATS, (f) =>
      assemble("threshold", f.title, f.desc ?? THRESHOLD_DESC, f.intensity ?? "moderate",
        [warmup(paces, 15, true), ...f.build(paces), cooldown(paces, 10)], f.rpe ?? RPE.threshold)],
    ["vo2", VO2_FORMATS, (f) =>
      assemble("vo2", f.title, f.desc ?? VO2_DESC, f.intensity ?? "hard",
        [warmup(paces, 15, true), ...f.build(paces), cooldown(paces, 10)], f.rpe ?? RPE.vo2)],
    ["race-specific", RACE_FORMATS, (f) =>
      assemble("race-specific", f.title, f.desc ?? RACE_DESC, f.intensity ?? raceEffortFor(ctx.eventKm).intensity,
        [warmup(paces, 15, true), ...f.build(paces), cooldown(paces, 10)], f.rpe ?? raceEffortFor(ctx.eventKm).rpe)],
  ];
  const out: WorkoutOption[] = [];
  for (const [type, pool, make] of pools) {
    for (const f of pool) {
      if (f.competitiveOnly && !ctx.competitive) continue;
      if (f.skipWhenReturning && ctx.returning) continue;
      if (f.minEventKm && ctx.eventKm !== undefined && ctx.eventKm < f.minEventKm) continue;
      if (f.maxEventKm && ctx.eventKm !== undefined && ctx.eventKm > f.maxEventKm) continue;
      const session = make(f);
      out.push({
        id: f.id,
        type,
        title: f.title,
        description: session.description,
        load: f.load ?? "normal",
        minutes: Math.round(session.estimatedDurationSeconds / 60),
        km: session.estimatedDistanceMeters ? Math.round(session.estimatedDistanceMeters / 100) / 10 : null,
        session,
      });
    }
  }
  return out;
}

/** One workout by id, at this runner's paces. Null when the id is unknown or filtered out. */
export function buildWorkout(id: string, paces: TrainingPaces, ctx: FormatCtx = {}): SessionContent | null {
  return listWorkouts(paces, ctx).find((w) => w.id === id)?.session ?? null;
}

export function thresholdSession(paces: TrainingPaces, variant: number, ctx: FormatCtx = {}): SessionContent {
  const fmt = selectFormat(THRESHOLD_FORMATS, variant, ctx, paces);
  const steps = [warmup(paces, 15, true), ...fmt.build(paces), cooldown(paces, 10)];
  return assemble("threshold", fmt.title, fmt.desc ?? THRESHOLD_DESC, fmt.intensity ?? "moderate", steps, fmt.rpe ?? RPE.threshold);
}

/** Whether the format this variant/context would select is one of the biggest in its pool. */
export function thresholdIsBig(variant: number, ctx: FormatCtx = {}): boolean {
  return selectFormat(THRESHOLD_FORMATS, variant, ctx).load === "big";
}
export function vo2IsBig(variant: number, ctx: FormatCtx = {}): boolean {
  return selectFormat(VO2_FORMATS, variant, ctx).load === "big";
}
export function raceIsBig(variant: number, ctx: FormatCtx = {}): boolean {
  return selectFormat(RACE_FORMATS, variant, ctx).load === "big";
}


// ---- VO2 / high-intensity (incl. hills, pyramids, fartlek) -----------------

const VO2_DESC =
  "Accumulate ~12–20′ of quality hard running (RPE 8–9). Purpose is quality work, not winning rep one.";

// A pyramid: rep length ramps up then back down, with equal easy recoveries.
function pyramid(p: TrainingPaces): WorkoutStep[] {
  const durs = [60, 120, 180, 120, 60];
  const steps: WorkoutStep[] = [];
  durs.forEach((d, i) => {
    steps.push({
      kind: "rep",
      label: `${Math.round((d / 60) * 10) / 10}′ hard`,
      durationSeconds: d,
      targetPaceSecPerKm: p.vo2,
      targetRpe: RPE.vo2,
      repeatIndex: i + 1,
      repeatCount: durs.length,
    });
    if (i < durs.length - 1) {
      steps.push({ kind: "recovery", label: "Equal easy jog", durationSeconds: d, targetPaceSecPerKm: p.easy });
    }
  });
  return steps;
}

// Hill reps — effort-based (no flat pace target); pace on a hill is meaningless, RPE is the guide.
// Short maximal sprints and longer aerobic hill reps are different sessions, so work can be given
// in seconds or metres and the effort band is explicit.
function hillReps(
  count: number,
  work: { seconds?: number; metres?: number },
  opts: { recoverySec?: number; recoveryLabel?: string; rpe?: RpeBand; label?: string } = {},
): WorkoutStep[] {
  const steps: WorkoutStep[] = [];
  const what = work.metres ? `${work.metres} m` : `${work.seconds}″`;
  for (let i = 1; i <= count; i++) {
    steps.push({
      kind: "rep",
      label: opts.label ?? `${what} uphill — strong, tall, driving`,
      durationSeconds: work.seconds,
      distanceMeters: work.metres,
      targetRpe: opts.rpe ?? RPE.vo2,
      repeatIndex: i,
      repeatCount: count,
    });
    if (i < count) {
      steps.push({
        kind: "recovery",
        label: opts.recoveryLabel ?? "Jog/walk down to recover",
        durationSeconds: opts.recoverySec ?? (work.seconds ?? 30) + 30,
      });
    }
  }
  return steps;
}

// Mona fartlek: descending hard surges (90/60/30/15s) with equal floats, run twice through.
function monaFartlek(p: TrainingPaces): WorkoutStep[] {
  const set = [90, 60, 30, 15];
  const steps: WorkoutStep[] = [];
  for (let r = 0; r < 2; r++) {
    for (const d of set) {
      steps.push({ kind: "rep", label: `${d}″ hard`, durationSeconds: d, targetPaceSecPerKm: p.vo2, targetRpe: RPE.vo2 });
      steps.push({ kind: "recovery", label: `${d}″ float (not a full rest)`, durationSeconds: d, targetPaceSecPerKm: p.steady });
    }
  }
  return steps;
}

const VO2_FORMATS: QualityFormat[] = [
  // — classic time-based VO2 —
  { id: "vo2-5x3", title: "5 × 3′ hard / 2′ easy", phases: ["base", "build", "peak"],
    build: (p) => reps(5, { durationSeconds: 3 * 60, pace: p.vo2 }, { durationSeconds: 2 * 60, pace: p.easy }) },
  { id: "vo2-4x4", title: "4 × 4′ hard / 3′ easy", phases: ["base", "build", "peak"],
    build: (p) => reps(4, { durationSeconds: 4 * 60, pace: p.vo2 }, { durationSeconds: 3 * 60, pace: p.easy }) },
  { id: "vo2-10x1", title: "10 × 1′ hard / 1′ easy", phases: ["base", "build", "peak", "taper"], load: "small",
    build: (p) => reps(10, { durationSeconds: 60, pace: p.vo2 }, { durationSeconds: 60, pace: p.easy }) },
  { id: "vo2-6x2", title: "6 × 2′ hard / 90″ jog", phases: ["base", "build", "peak"],
    build: (p) => reps(6, { durationSeconds: 2 * 60, pace: p.vo2 }, { durationSeconds: 90, pace: p.easy }) },

  // — track-shaped reps —
  { id: "vo2-6x800", title: "6 × 800 m / 2′ easy", phases: ["build", "peak"],
    build: (p) => reps(6, { distanceMeters: 800, pace: p.vo2 }, { durationSeconds: 2 * 60, pace: p.easy }) },
  { id: "vo2-12x400", title: "12 × 400 m / 60″ jog", phases: ["build", "peak"],
    build: (p) => reps(12, { distanceMeters: 400, pace: p.vo2 }, { durationSeconds: 60, pace: p.easy }) },
  { id: "vo2-16x400", title: "16 × 400 m / 60″ jog", phases: ["build", "peak"], load: "big", competitiveOnly: true,
    desc: "Sixteen laps of quality. The trap is running the first six too fast — start at a pace you could hold for all sixteen.",
    build: (p) => reps(16, { distanceMeters: 400, pace: p.vo2 }, { durationSeconds: 60, pace: p.easy }) },
  { id: "vo2-10x600", title: "10 × 600 m / 90″ jog", phases: ["build", "peak"], load: "big",
    desc: "Six kilometres of quality in bite-sized reps — long enough to hurt, short enough to hold form.",
    build: (p) => reps(10, { distanceMeters: 600, pace: p.vo2 }, { durationSeconds: 90, pace: p.easy }) },
  { id: "vo2-10x500", title: "10 × 500 m / 100 m jog", phases: ["build", "peak"], competitiveOnly: true,
    desc: "Short jogged recoveries — barely enough. The incomplete recovery is the stimulus.",
    build: (p) => reps(10, { distanceMeters: 500, pace: p.vo2 }, { distanceMeters: 100, pace: p.easy }) },
  { id: "vo2-5x1k", title: "5 × 1000 m / 90″ jog", phases: ["build", "peak"], load: "big",
    build: (p) => reps(5, { distanceMeters: 1000, pace: p.vo2 }, { durationSeconds: 90, pace: p.easy }) },
  { id: "vo2-6x1k", title: "6 × 1 km / 200 m jog", phases: ["build", "peak"], load: "big", competitiveOnly: true,
    desc: "Six kilometre reps off a jogged two hundred. A staple session — repeatable, measurable, and honest about your fitness.",
    build: (p) => reps(6, { distanceMeters: 1000, pace: p.cv }, { distanceMeters: 200, pace: p.easy }) },
  { id: "vo2-3xmile", title: "3 × 1 mile / 4′ jog, then 6 × 200 m", phases: ["build", "peak"], minEventKm: 10, load: "big",
    competitiveOnly: true,
    desc: "Long reps with generous recovery, then a short sharp finish to remind your legs what quick feels like.",
    build: (p) => [
      ...reps(3, { distanceMeters: 1609.344, pace: p.cv }, { durationSeconds: 4 * 60, pace: p.easy }),
      setBreak(p, 180),
      ...strides(6, { distanceMeters: 200, pace: p.rep }, { distanceMeters: 200, pace: p.easy }),
    ] },

  // — ladders, cut-downs and pyramids —
  // ⚠️ load "small" because it MEASURES small — 42 minutes against the 44 of vo2-10x1, which already
  // carried the label. The field describes size relative to the pool, and these two were simply never
  // labelled. It matters now that a deload PREFERS the small formats: with only vo2-10x1 marked, every
  // VO2 deload in a 35-week plan drew the identical session and "a long plan delivers real variety"
  // failed at 6 appearances against a limit of 5.
  { id: "vo2-pyramid", title: "VO₂ pyramid: 1–2–3–2–1′ / equal easy", phases: ["base", "build"], load: "small",
    desc: "A pyramid — ramp rep length up then back down, equal easy recovery. Same hard effort (RPE 8–9) throughout; it plays with rhythm and keeps the mind engaged.",
    build: (p) => pyramid(p) },
  { id: "vo2-ladder-km", title: "Ladder: 1–2–3–4–3–2–1 km / equal jog", phases: ["build", "peak"], minEventKm: 21, load: "big",
    competitiveOnly: true,
    desc: "Up to four kilometres and back down, with the recovery matching the rep you have just run. The four is the summit — everything after it is run tired, on purpose.",
    build: (p) => ladder([1, 2, 3, 4, 3, 2, 1].map((km) => ({
      work: { distanceMeters: km * 1000, pace: km >= 3 ? p.threshold : p.cv },
      rec: { durationSeconds: km * 60, pace: p.easy },
    })), (w) => `${(w.distanceMeters ?? 0) / 1000} km`) },
  { id: "vo2-cutdown", title: "Cut-down: 2 km – 1.6 – 1.2 – 800 – 400 / 2′30 jog", phases: ["build", "peak"], minEventKm: 10, load: "big",
    competitiveOnly: true,
    desc: "Each rep shorter and quicker than the last. Start conservatively — the whole session is designed so the 400 is your fastest, not your slowest.",
    build: (p) => ladder([
      { work: { distanceMeters: 2000, pace: p.threshold }, rec: { durationSeconds: 150, pace: p.easy } },
      { work: { distanceMeters: 1600, pace: p.cv }, rec: { durationSeconds: 150, pace: p.easy } },
      { work: { distanceMeters: 1200, pace: p.cv }, rec: { durationSeconds: 150, pace: p.easy } },
      { work: { distanceMeters: 800, pace: p.vo2 }, rec: { durationSeconds: 150, pace: p.easy } },
      { work: { distanceMeters: 400, pace: p.rep } },
    ]) },
  { id: "vo2-descend-fartlek", title: "Descending fartlek: 5–4–3–2–1′ / 2′ float", phases: ["base", "build"],
    desc: "Work descends, the float stays the same — so each rep is a little quicker and a little easier to face than the one before.",
    build: (p) => ladder([5, 4, 3, 2, 1].map((m) => ({
      work: { durationSeconds: m * 60, pace: p.vo2 },
      rec: { durationSeconds: 120, pace: p.aerobic },
    })), (w) => `${Math.round((w.durationSeconds ?? 0) / 60)}′ hard`) },
  { id: "vo2-mona", title: "Mona fartlek: 2 × (90/60/30/15″ hard, equal float)", phases: ["base", "build", "peak"], load: "small",
    desc: "The classic Mona fartlek — descending hard surges with equal-length floats (not full rest). Continuous and rhythmic, hard by feel. A fun, varied way to hit VO₂.",
    build: (p) => monaFartlek(p) },

  // — sets and broken reps —
  { id: "vo2-3x2k1k", title: "3 × (2 km + 1 km)", phases: ["build", "peak"], load: "big", competitiveOnly: true,
    desc: "Three sets, each a long rep then a shorter, quicker one. The 1 km inside each set is a genuine gear up from the 2 km that preceded it — not just the same pace held longer.",
    build: (p) => sets(3, () => [
      ...reps(1, { distanceMeters: 2000, pace: p.tempo }, { durationSeconds: 150, pace: p.easy }),
      { kind: "recovery", label: "2′30 jog", durationSeconds: 150, targetPaceSecPerKm: p.easy },
      ...reps(1, { distanceMeters: 1000, pace: p.cv }, { durationSeconds: 0, pace: p.easy }),
    ], setBreak(p, 240, "4′ easy jog between sets")) },
  { id: "vo2-broken-km", title: "Broken kilometres: 1 km / 4 × 400 m, twice, then 1 km", phases: ["build", "peak"], load: "big",
    competitiveOnly: true,
    desc: "Long and short alternating. The kilometres set the rhythm and the four-hundreds break it — then you have to find it again.",
    build: (p) => [
      ...reps(1, { distanceMeters: 1000, pace: p.cv }, { durationSeconds: 120, pace: p.easy }),
      setBreak(p, 120),
      ...reps(4, { distanceMeters: 400, pace: p.rep }, { durationSeconds: 60, pace: p.easy }),
      setBreak(p, 120),
      ...reps(1, { distanceMeters: 1000, pace: p.cv }, { durationSeconds: 120, pace: p.easy }),
      setBreak(p, 120),
      ...reps(4, { distanceMeters: 400, pace: p.rep }, { durationSeconds: 60, pace: p.easy }),
      setBreak(p, 120),
      ...reps(1, { distanceMeters: 1000, pace: p.cv }, { durationSeconds: 0, pace: p.easy }),
    ] },
  { id: "vo2-mixed-descend", title: "3 × 2 km, 2 × 1 km, 4 × 200 m", phases: ["build", "peak"], minEventKm: 10, load: "big", competitiveOnly: true,
    desc: "Volume first, speed last. Each block is shorter and quicker than the one before it — a whole race's worth of gears in one session.",
    build: (p) => [
      ...reps(3, { distanceMeters: 2000, pace: p.threshold }, { durationSeconds: 120, pace: p.easy }),
      setBreak(p, 120),
      ...reps(2, { distanceMeters: 1000, pace: p.cv }, { durationSeconds: 90, pace: p.easy }),
      setBreak(p, 120),
      ...strides(4, { distanceMeters: 200, pace: p.rep }, { distanceMeters: 200, pace: p.easy }),
    ] },
  { id: "vo2-1k-then-200", title: "5 × 1 km / 90″, then 5 × 200 m", phases: ["build", "peak"], load: "big",
    desc: "The bulk of the work first, then five fast, relaxed two-hundreds. Finishing quick teaches good form when tired.",
    build: (p) => [
      ...reps(5, { distanceMeters: 1000, pace: p.cv }, { durationSeconds: 90, pace: p.easy }),
      setBreak(p, 180),
      ...strides(5, { distanceMeters: 200, pace: p.rep }, { durationSeconds: 60, pace: p.easy }),
    ] },
  { id: "vo2-1k-then-400", title: "4 × 1 km / 4′, then 16 × 200 m / 30″", phases: ["build", "peak"], minEventKm: 10, load: "big",
    competitiveOnly: true,
    desc: "A big session in two halves: full-recovery kilometre reps, then a long grind of short, fast two-hundreds off almost no rest.",
    build: (p) => [
      ...reps(4, { distanceMeters: 1000, pace: p.cv }, { durationSeconds: 4 * 60, pace: p.easy }),
      setBreak(p, 180),
      ...reps(16, { distanceMeters: 200, pace: p.rep }, { durationSeconds: 30, pace: p.easy }),
    ] },

  // — continuous alternation, no standing rest —
  { id: "vo2-20x200", title: "20 × 200 m on / 200 m off — continuous", phases: ["build", "peak"], load: "big",
    competitiveOnly: true,
    desc: "Eight kilometres with no standing rest at all — the 'off' is a jog, not a stop. Relentless, and superb preparation for a fast finish.",
    build: (p) => onOff(20, { distanceMeters: 200, pace: p.rep }, { distanceMeters: 200, pace: p.easy },
      { on: "200 m on", off: "200 m off — keep running" }) },
  { id: "vo2-20x60", title: "20 × 60″ on / 60″ off", phases: ["base", "build"],
    desc: "Twenty minutes of alternating, continuous throughout. Simple, no measuring, and it works anywhere.",
    build: (p) => onOff(20, { durationSeconds: 60, pace: p.vo2 }, { durationSeconds: 60, pace: p.easy },
      { on: "60″ on", off: "60″ easy — keep moving" }) },
  { id: "vo2-alt-400", title: "6 × (400 m fast / 400 m threshold)", phases: ["build", "peak"], load: "big", competitiveOnly: true,
    desc: "There is no easy running in this one — the 'recovery' four-hundred is at threshold. Lactate clearance at speed.",
    build: (p) => onOff(6, { distanceMeters: 400, pace: p.vo2 }, { distanceMeters: 400, pace: p.threshold },
      { on: "400 m fast", off: "400 m at threshold — the 'recovery'" }) },

  // — hills —
  { id: "vo2-hills-8x60", title: "Hill reps: 8 × 60″ uphill / jog down", phases: ["base", "build"],
    desc: "Find a moderate hill. Drive up strong and tall for 60″ at a hard effort (RPE 8–9), jog down to recover. Hills build power and economy with less impact — go by effort, not pace.",
    build: () => hillReps(8, { seconds: 60 }) },
  { id: "vo2-hills-10x30", title: "10 × 30″ hill sprints, full walk back", phases: ["base", "build"],
    skipWhenReturning: true,
    rpe: RPE.maximal,
    desc: "Not an aerobic session — this is pure power. Thirty seconds up as hard as you can hold good form, then walk all the way back down. Take the full recovery; rushing it turns a strength session into a mediocre interval session.",
    build: () => hillReps(10, { seconds: 30 }, { recoverySec: 120, recoveryLabel: "Walk back down — full recovery", rpe: RPE.maximal }) },
  { id: "vo2-hills-10x50m", title: "10 × 50 m hill sprints, walk back", phases: ["base", "build"],
    skipWhenReturning: true,
    rpe: RPE.maximal,
    desc: "Very short, very hard, fully recovered. Fifty metres is over before fatigue arrives — which is exactly why it builds speed rather than endurance.",
    build: () => hillReps(10, { metres: 50 }, { recoverySec: 90, recoveryLabel: "Walk back down", rpe: RPE.maximal }) },
  { id: "vo2-1k-plus-hills", title: "5 × 1 km, then 10 × 50 m hill sprints", phases: ["build"], load: "big",
    competitiveOnly: true, skipWhenReturning: true,
    desc: "Kilometre reps first, then short maximal hills on legs that already know they have worked. Strength at the end of a session, which is where a race asks for it.",
    build: (p) => [
      ...reps(5, { distanceMeters: 1000, pace: p.cv }, { distanceMeters: 200, pace: p.easy }),
      setBreak(p, 180, "Easy jog across to your hill"),
      ...hillReps(10, { metres: 50 }, { recoverySec: 90, recoveryLabel: "Walk back down", rpe: RPE.maximal }),
    ] },
];

export function vo2Session(paces: TrainingPaces, variant: number, ctx: FormatCtx = {}): SessionContent {
  const fmt = selectFormat(VO2_FORMATS, variant, ctx, paces);
  const steps = [warmup(paces, 15, true), ...fmt.build(paces), cooldown(paces, 10)];
  return assemble("vo2", fmt.title, fmt.desc ?? VO2_DESC, fmt.intensity ?? "hard", steps, fmt.rpe ?? RPE.vo2);
}

/** The taper's sharpener, by id — never by array position. */
export function taperSession(paces: TrainingPaces): SessionContent {
  const fmt = formatById(VO2_FORMATS, "vo2-10x1");
  const steps = [warmup(paces, 15, true), ...fmt.build(paces), cooldown(paces, 10)];
  return assemble("vo2", fmt.title, fmt.desc ?? VO2_DESC, "hard", steps, RPE.vo2);
}

// ---- Race-specific --------------------------------------------------------

const RACE_DESC = "Rehearse goal race pace and rhythm. Controlled, repeatable, race-like.";

// ⚠️ THE TWO MILDEST FORMATS REACH INTO THE BUILD PHASE (2026-08-06 audit). Every race-specific format
// was `phases: ["peak"]`, which made goal-pace rehearsal STRUCTURALLY IMPOSSIBLE before the peak — measured
// across 768 plans at 0.0% of running time in base AND build, for every distance, then 5–12% in peak. A
// runner met the pace they had been training months for only in the last few weeks, and on a short block
// 24 plans in the sweep met it never.
//
// ⚠️ ONLY THE NON-"big" ONES, AND DELIBERATELY SO. `race-8x1k`, `race-4x2k`, `race-2x5k`, `race-sandwich`
// and the 5 km time trial are all `load: "big"` — a build week is not the place for a time trial or eight
// kilometres at goal pace, and the deload gating already treats "big" as the thing to hold back. What the
// build gets is the two ordinary ones: a 3 × 10′ and the cut-down. The peak keeps the whole pool, so the
// progression from build to peak is still a real step up rather than a relabelling.
//
// ⚠️⚠️ THE 5 KM AND 10 KM HAVE THEIR OWN SESSIONS NOW, AND THE THREE TIMED ONES ARE HALF AND MARATHON ONLY (owner,
// 2026-12-01, from the speed-work audit). Before this, 156 of 192 5 km plans were handed "3 × 10′ at goal race pace":
// THIRTY MINUTES at 5 km pace, 7.5 km for a 20:00 runner, longer than the race itself, where coaches give 4.4–6.4 km
// at 5 km pace in reps of 3–5 minutes (Daniels; Gaudette 2014). And the cut-down and the sandwich FINISH AT THRESHOLD,
// which for a 5 km or 10 km runner is SLOWER than the goal pace the session calls "quicker". So `race-3x10`,
// `race-cutdown` and `race-sandwich` carry `minEventKm: 21`, and the short races get what coaches give them:
//   5 km   5–6 × 1 km at goal pace off 2–2½′ jog, or 3 × 1 km then 3 × 400 m at 3 km pace
//   10 km  3 × 3 km, 4–5 × 2 km off 2′ jog, or a 3–2–1 km cut-down finishing at 5 km pace
//   both   4 × 1 km — the small one, for a lighter week and the first week of the taper
// ⚠️ `maxEventKm` KEEPS THEM THERE, the mirror of `minEventKm`: 5 × 2 km at goal pace is a 10 km session and a
// marathoner's 10 km of goal pace would be a different session with the same title.
// ⚠️ HOW HARD IT FEELS IS THE RACE'S, NOT THE FORMAT'S — see `raceEffortFor`.
const RACE_FORMATS: QualityFormat[] = [
  { id: "race-3x10", title: "3 × 10′ at goal race pace / 2′ jog", phases: ["build", "peak"], minEventKm: 21,
    build: (p) => reps(3, { durationSeconds: 10 * 60, pace: p.goalRace }, { durationSeconds: 2 * 60, pace: p.easy }) },
  { id: "race-8x1k", title: "8 × 1 km at goal race pace / 60″ jog", phases: ["peak"], minEventKm: 10, load: "big",
    desc: "Eight kilometres at goal pace off a minute's jog — short enough recovery that it starts to feel continuous.",
    build: (p) => reps(8, { distanceMeters: 1000, pace: p.goalRace }, { durationSeconds: 60, pace: p.easy }) },
  { id: "race-4x2k", title: "4 × 2 km at goal race pace / 90″ jog", phases: ["peak"], minEventKm: 10, load: "big",
    desc: "Middle-length blocks at goal pace. Long enough to settle into rhythm, short enough to repeat well.",
    build: (p) => reps(4, { distanceMeters: 2000, pace: p.goalRace }, { durationSeconds: 90, pace: p.easy }) },
  { id: "race-2x5k", title: "2 × 5 km at goal race pace / 5′ jog", phases: ["peak"], minEventKm: 21, load: "big", competitiveOnly: true,
    desc: "Two long goal-pace blocks. As close to the real thing as training gets without racing.",
    build: (p) => reps(2, { distanceMeters: 5000, pace: p.goalRace }, { durationSeconds: 5 * 60, pace: p.easy }) },
  { id: "race-cutdown", title: "Goal-pace cut-down: 3 km – 2 km – 1 km / 3′ jog", phases: ["build", "peak"], minEventKm: 21,
    desc: "Goal pace, then a final kilometre quicker than it. Rehearses the finish, not just the rhythm.",
    build: (p) => ladder([
      { work: { distanceMeters: 3000, pace: p.goalRace }, rec: { durationSeconds: 180, pace: p.easy } },
      { work: { distanceMeters: 2000, pace: p.goalRace }, rec: { durationSeconds: 180, pace: p.easy } },
      { work: { distanceMeters: 1000, pace: p.threshold } },
    ]) },
  { id: "race-sandwich", title: "15′ easy → 20′ at goal pace → 10′ threshold", phases: ["peak"], load: "big", minEventKm: 21,
    desc: "Goal pace, then faster still. Teaches you to lift when you are already at race effort — the last three kilometres of any race.",
    build: (p) => gears([
      { label: "Easy to open", minutes: 15, pace: p.easy, rpe: RPE.easy },
      { label: "Lock into goal race pace", minutes: 20, pace: p.goalRace, rpe: RPE.steady },
      { label: "Lift to threshold to finish", minutes: 10, pace: p.threshold, rpe: RPE.threshold },
    ]) },
  { id: "race-timetrial-5k", title: "5 km time trial — or race a parkrun", phases: ["peak"], load: "big",
    rpe: RPE.maximal, intensity: "hard", competitiveOnly: true,
    desc: "Race it properly. A hard, measured 5 km tells you more about your fitness than any session — and InteRun will use the result to re-tune your paces. Warm up well, go out honestly, and finish empty.",
    build: (p) => [{ kind: "rep", label: "5 km — race it, honest effort start to finish", distanceMeters: 5000, targetPaceSecPerKm: p.vo2, targetRpe: RPE.maximal }] },
  // ---- 5 km: reps of 3–5 minutes, 5–6 km at goal pace in all ----
  { id: "race-5k-5x1k", title: "5 × 1 km at goal race pace / 2′30″ jog", phases: ["build", "peak"], minEventKm: 5, maxEventKm: 5,
    desc: "Race pace in kilometre pieces. Run each one at the pace you mean to race; the jog is to let you do the next one just as well.",
    build: (p) => reps(5, { distanceMeters: 1000, pace: p.goalRace }, { durationSeconds: 150, pace: p.easy }) },
  { id: "race-5k-6x1k", title: "6 × 1 km at goal race pace / 2′ jog", phases: ["peak"], minEventKm: 5, maxEventKm: 5, load: "big",
    desc: "Six kilometres at race pace with a shorter jog. More than the race itself, in pieces you can hold.",
    build: (p) => reps(6, { distanceMeters: 1000, pace: p.goalRace }, { durationSeconds: 120, pace: p.easy }) },
  { id: "race-5k-finish", title: "3 × 1 km at goal race pace, then 3 × 400 m quicker / 2′ jog", phases: ["build", "peak"], minEventKm: 5, maxEventKm: 5,
    desc: "Race pace, then a gear up to 3 km pace for the 400s. Rehearses the last kilometre of a 5 km, when you have to find more.",
    build: (p) => [
      ...reps(3, { distanceMeters: 1000, pace: p.goalRace }, { durationSeconds: 120, pace: p.easy }),
      ...reps(3, { distanceMeters: 400, pace: quickerFinish(threeKmPace(p), p.goalRace) }, { durationSeconds: 120, pace: p.easy }),
    ] },
  // ---- 10 km: longer pieces, 8–10 km at goal pace in the peak, 6 km in the build ----
  // ⚠️ 9 AND 10 KM OF RACE PACE ARE "big", like the 8 km formats above them, so a build week, a lighter week and a
  // three-run week never draw them (measured: "3 × 3 km" drawn into a three-day build week took it to 67.7% easy,
  // under the floor). The build introduces race pace with the 6 km ones: 2 × 3 km and the cut-down.
  { id: "race-10k-2x3k", title: "2 × 3 km at goal race pace / 2′ jog", phases: ["build", "peak"], minEventKm: 10, maxEventKm: 10,
    desc: "Two long pieces at race pace — an introduction to the rhythm you will hold for the whole race.",
    build: (p) => reps(2, { distanceMeters: 3000, pace: p.goalRace }, { durationSeconds: 120, pace: p.easy }) },
  { id: "race-10k-3x3k", title: "3 × 3 km at goal race pace / 2′ jog", phases: ["peak"], minEventKm: 10, maxEventKm: 10, load: "big",
    desc: "Three long pieces at race pace. Long enough to find the rhythm you will hold for the whole race.",
    build: (p) => reps(3, { distanceMeters: 3000, pace: p.goalRace }, { durationSeconds: 120, pace: p.easy }) },
  { id: "race-10k-5x2k", title: "5 × 2 km at goal race pace / 2′ jog", phases: ["peak"], minEventKm: 10, maxEventKm: 10, load: "big",
    desc: "Ten kilometres at race pace in five pieces — the whole race distance, with a jog to keep every piece honest.",
    build: (p) => reps(5, { distanceMeters: 2000, pace: p.goalRace }, { durationSeconds: 120, pace: p.easy }) },
  { id: "race-10k-cutdown", title: "10K cut-down: 3 km – 2 km at goal pace, then 1 km quicker / 2′ jog", phases: ["build", "peak"], minEventKm: 10, maxEventKm: 10,
    desc: "Race pace, then a last kilometre at 5 km pace. Rehearses lifting the pace when you are already at race effort.",
    build: (p) => ladder([
      { work: { distanceMeters: 3000, pace: p.goalRace }, rec: { durationSeconds: 120, pace: p.easy } },
      { work: { distanceMeters: 2000, pace: p.goalRace }, rec: { durationSeconds: 120, pace: p.easy } },
      { work: { distanceMeters: 1000, pace: quickerFinish(fiveKmPace(p), p.goalRace) } },
    ]) },
  // ---- both: the small one, which a lighter week and the first week of the taper prefer ----
  { id: "race-short-4x1k", title: "4 × 1 km at goal race pace / 2′ jog", phases: ["peak"], minEventKm: 5, maxEventKm: 10, load: "small", lighterWeekOnly: true,
    desc: "A short touch of race pace — enough to keep the rhythm, little enough to stay fresh.",
    build: (p) => reps(4, { distanceMeters: 1000, pace: p.goalRace }, { durationSeconds: 120, pace: p.easy }) },
];

/** About 3 km race pace: the quick end of the VO2 band (`vo2.minSecPerKm` is the 3 km pace less 3 s/km). */
function threeKmPace(p: TrainingPaces): PaceRange {
  return { minSecPerKm: p.vo2.minSecPerKm, maxSecPerKm: p.vo2.minSecPerKm + 6 };
}
/** About 5 km race pace: the slow end of the VO2 band (`vo2.maxSecPerKm` is the 5 km pace plus 2 s/km). */
function fiveKmPace(p: TrainingPaces): PaceRange {
  return { minSecPerKm: p.vo2.maxSecPerKm - 6, maxSecPerKm: p.vo2.maxSecPerKm };
}
/**
 * THE "QUICKER" FINISH IS QUICKER THAN THIS WEEK'S RACE PACE, WHATEVER THE GEAR SAYS.
 *
 * ⚠️ The gears come from the runner's fitness TODAY; the race pace can be an ambitious goal. Measured in the speed-work
 * audit, a 5 km goal 7% faster than current fitness is quicker than the runner's own current mile pace — so a finish
 * named "3 km pace" can come out SLOWER than the race pace before it, which is the very defect that took the
 * threshold finish off the 5 km and 10 km cut-downs. So the finish is the gear, or 2% inside race pace, whichever is
 * the quicker.
 */
function quickerFinish(gear: PaceRange, race: PaceRange): PaceRange {
  const want = mid(race) * 0.98;
  return mid(gear) <= want ? gear : { minSecPerKm: Math.round(want - 3), maxSecPerKm: Math.round(want + 3) };
}

/**
 * HOW RACE PACE FEELS IS A PROPERTY OF THE RACE, NOT OF THE FORMAT (owner, 2026-12-01).
 *
 * ⚠️ Every race-specific session used to declare RPE 4–5 and count as "moderate". That is honest for marathon pace and
 * dishonest everywhere else: 5 km pace is an 8–9, 10 km pace a 7–8, half-marathon pace a 5–6 (the half's own long runs
 * already said 5–6 while its race sessions said 4–5). And the band is not decoration — `assessTrainingFlags` compares
 * the runner's honest rating with it, so an honest 8 after 5 × 1 km at 5 km pace read as "harder than intended" and
 * was evidence for easing the whole plan off.
 * ⚠️ 5 km and 10 km pace are both faster than threshold, so their work counts as hard. A format's own `rpe` and
 * `intensity` still win (the time trial is maximal whatever the race).
 */
export function raceEffortFor(eventKm?: number): { rpe: RpeBand; intensity: Session["intensity"] } {
  if (eventKm === undefined) return { rpe: RPE.steady, intensity: "moderate" };
  if (eventKm <= 5) return { rpe: RPE.vo2, intensity: "hard" };
  if (eventKm <= 10) return { rpe: RPE.cv, intensity: "hard" };
  if (eventKm < 30) return { rpe: RPE.tempo, intensity: "moderate" };
  return { rpe: RPE.steady, intensity: "moderate" };
}

/** Every format id, by family — so tests can assert the library's shape without exporting builders. */
export const QUALITY_FORMAT_IDS = {
  threshold: THRESHOLD_FORMATS.map((f) => f.id),
  vo2: VO2_FORMATS.map((f) => f.id),
  race: RACE_FORMATS.map((f) => f.id),
};

export function raceSpecificSession(paces: TrainingPaces, variant = 0, ctx: FormatCtx = {}): SessionContent {
  const fmt = selectFormat(RACE_FORMATS, variant, ctx, paces);
  const steps = [warmup(paces, 15, true), ...fmt.build(paces), cooldown(paces, 10)];
  const effort = raceEffortFor(ctx.eventKm);
  return assemble("race-specific", fmt.title, fmt.desc ?? RACE_DESC, fmt.intensity ?? effort.intensity, steps, fmt.rpe ?? effort.rpe);
}


// ---- Strength / mobility / cross-training / rest --------------------------

/**
 * ⚠️ THE CATALOGUE LIVES IN strength/library.ts NOW, NOT HERE. It used to be a 17-entry `EX` local to
 * this file, and web/app.ts kept a SECOND, independent list (`STRENGTH_LIB`) for the Learn hub — so a
 * cue fixed in one never reached the other, and neither could answer "what needs no equipment". One
 * definition, grown to 60+ entries with equipment and level tags a builder or a browsable page can
 * both read. `mkEx` below is unchanged in shape; it just resolves against the shared library.
 */
import { EXERCISES, exerciseById, exerciseIds } from "../strength/library.ts";
import { buildStrength } from "../strength/builder.ts";
import { buildProgrammeSession, type ProgrammePrefs } from "../strength/programme.ts";
import { youthLimitsFor, youthPlyoDose, YOUTH_STRENGTH_NOTE, YOUTH_STRENGTH_TITLE, YOUTH_STRENGTH_LEAD } from "../domain/youth.ts";
export { exerciseById, exerciseIds };

function mkEx(
  key: string,
  sets: number,
  reps: string,
  extra: { loadPercent1RM?: string; contacts?: number; restSeconds?: number; equipment?: string[]; superset?: number } = {},
): StrengthExercise {
  const d = EXERCISES[key]!;
  // ⚠️ THE CATALOGUE KEY *IS* THE ID. One source, so an exercise cannot be given a second name by a
  // builder, and `exerciseById` can resolve a logged row without the plan it was logged against.
  return { id: key, name: d.name, primary: d.primary, secondary: d.secondary, pattern: d.pattern,
    anim: d.anim, cue: d.cue, sets, reps, ...extra };
}

/**
 * The plyometric dose, and why it is a table rather than the two lines it replaced.
 *
 * ⚠️ THE OLD DOSE WAS A THIRD OF THE EVIDENCED ONE, AND ONLY A MEASUREMENT SHOWED IT. Two sets of
 * 8-10 pogo hops plus two of 3-5 box jumps is 22-30 ground contacts. The commissioned engine
 * handoff asks for 60-100 contacts for a developing runner and 100-150 for a trained one, from the
 * same body of evidence this session's own description cites: 31 studies and 652 runners, where
 * heavy lifting alone moved performance by ES -0.47 and heavy lifting COMBINED with plyometrics
 * moved it by ES -1.04. The combined arm is the best-evidenced intervention in the whole strength
 * literature for runners, and this app was delivering a third of its dose.
 *
 * ⚠️ THE COUNT IS EXPRESSED AS DATA ON THE EXERCISE, not implied by sets x reps, so the weekly dose
 * can be audited. `test/strength.test.ts` asserts the delivered total lands inside the band — which
 * a prose description could never support.
 *
 * ⚠️ IT SCALES WITH EXPERIENCE AND NOT WITH PHASE, and the two must not be confused. Plyometrics
 * stay out of the base phase entirely for the reason already recorded below — they are introduced
 * once faster running is tolerated without a delayed reaction — and out of maintenance weeks near
 * the race. What experience changes is how much a runner gets when they do get it.
 */
const PLYO_DOSE = {
  /** A runner still building the habit gets the lower band; their tissue tolerance is the binding constraint. */
  developing: { pogoSets: 3, pogoReps: "10", pogoEach: 10, jumpSets: 3, jumpReps: "5", jumpEach: 5 },
  /** A trained runner gets the band the combined-methods evidence actually used. */
  trained: { pogoSets: 4, pogoReps: "12", pogoEach: 12, jumpSets: 4, jumpReps: "6", jumpEach: 6 },
} as const;

/** Ground contacts a dose delivers, so the number in the plan is the number in the table. */
function plyoContacts(d: typeof PLYO_DOSE.developing | typeof PLYO_DOSE.trained): number {
  return d.pogoSets * d.pogoEach + d.jumpSets * d.jumpEach;
}

const STRENGTH_THEMES: { title: string; keys: string[] }[] = [
  { title: "Strength & mobility · legs", keys: ["squat", "lunge", "gluteBridge", "calf"] },
  { title: "Strength & mobility · core & balance", keys: ["plank", "deadbug", "balance", "birddog"] },
  { title: "Strength & mobility · activation", keys: ["gluteBridge", "clamshell", "calf", "balance"] },
  { title: "Strength & mobility · full body", keys: ["squat", "stepUp", "pushup", "gluteBridge", "plank"] },
];
// Beginner rep prescriptions (default 8–12 reps at 2 easy sets).
const BEGINNER_REPS: Record<string, string> = { plank: "20–40s hold", balance: "30s each leg", deadbug: "8 each side", birddog: "8 each side", clamshell: "12 each side", calf: "12–15", gluteBridge: "10–12" };

export function generalStrengthSession(theme = 0): SessionContent {
  const t = STRENGTH_THEMES[theme % STRENGTH_THEMES.length]!;
  const exercises = t.keys.map((k) => mkEx(k, 2, BEGINNER_REPS[k] ?? "8–12"));
  const content = assemble(
    "strength",
    `${t.title} (20′)`,
    "A gentle, no-equipment routine to build the strength that protects you from injury. 1–2 easy sets each, stopping well before failure — this is support work, not a workout to survive. Tap an exercise below for how to do it.",
    "none",
    [{ kind: "steady", label: "Bodyweight strength & mobility", durationSeconds: 20 * 60, targetRpe: { min: 2, max: 4 } }],
  );
  return { ...content, exercises };
}

export function strengthSession(
  phase: Phase,
  maintenance: boolean,
  opts: { competitive?: boolean; prefs?: StrengthPrefs; plyo?: boolean; age?: number } = {},
): SessionContent {
  // ⚠️⚠️ TWO PATHS, AND THE SPLIT IS THE SAFETY PROPERTY RATHER THAN A DUPLICATE BUILDER. Everything
  // below this branch is the session as it shipped, untouched, and it is what an athlete with no
  // strength preferences still receives — which is every runner who has not answered the new
  // questions. A shared builder "generalised" to reproduce the old output through a default would be
  // one edit away from moving every existing block silently, which is the `weeklyVolumeKm: 30`
  // failure. `test/strength-prefs.test.ts` hashes a whole plan built both ways to hold this.
  if (opts.prefs) return builtStrengthSession(phase, maintenance, opts.prefs, opts);
  /**
   * ⚠️⚠️ AGE OVERRIDES THE PHASE, AND THE PHASE FACT IS STILL COMPUTED BECAUSE IT DECIDES SOMETHING
   * ELSE. `heavy` answers two questions here — what the lifts are prescribed IN, and whether the
   * session carries jumps at all — and only the first is age-sensitive. Folding a youth session by
   * setting `heavy = false` would have taken the plyometrics away with the heavy reps, which is
   * backwards: both youth position stands support jumping for this group, in SHORTER sets. See
   * `youthPlyoDose`.
   */
  const youth = youthLimitsFor(opts.age);
  const heavy = !maintenance && (phase === "build" || phase === "peak");
  // Two sets is inside the NSCA's 1–3 for every training level and is what the adult path already
  // gives outside its heavy phases, so a youth session is the app's own gentlest shape rather than a
  // new one.
  const sets = youth ? 2 : maintenance ? 2 : heavy ? 3 : 2;
  const reps = youth ? youth.strengthReps : maintenance ? "4–6" : heavy ? "3–6 (heavy)" : "6–8";
  // ⚠️ THE LOAD IS ONLY CLAIMED WHERE IT IS MEANT. A technique-phase session is deliberately
  // moderate, so labelling it 80%+ would be a prescription nobody wrote; a maintenance session near
  // the race keeps the load and drops the volume, which is what the taper evidence asks for.
  // ⚠️ AND A YOUTH SESSION CLAIMS NONE AT ALL — see YouthLimits' note. `mkEx` is given an object with
  // no `loadPercent1RM` key rather than one holding undefined, so the field is absent on the exercise
  // and A6 has nothing to parse a percentage out of.
  const load = youth ? null : heavy || maintenance ? "80%+" : "70–75%";
  const mainOpts = load ? { loadPercent1RM: load } : {};
  const exercises = [
    mkEx("squat", sets, reps, mainOpts),
    mkEx("splitSquat", sets, reps, mainOpts),
    mkEx("rdl", sets, reps, mainOpts),
    mkEx("calf", sets, "8–12"),
    mkEx("soleus", sets, "8–12"),
    mkEx("stepUp", sets, reps),
    mkEx("plank", Math.max(1, sets - 1), "30–45s hold"),
  ];
  // Plyometrics only in build/peak — added once faster running is tolerated without a delayed reaction.
  // ⚠️ THE DOSE COMES FROM `PLYO_DOSE`, NOT FROM TWO LITERALS. See that table: the literals it
  // replaced delivered 22-30 ground contacts against an evidenced 60-150, and nothing on the screen
  // or in the tests could see the shortfall because the count was implied by sets x reps rather than
  // stated. The contacts ride on the exercise so the weekly total is auditable.
  if (heavy) {
    const d = youthPlyoDose(opts.competitive ? PLYO_DOSE.trained : PLYO_DOSE.developing, youth);
    exercises.push(
      mkEx("pogo", d.pogoSets, d.pogoReps, { contacts: d.pogoSets * d.pogoEach }),
      mkEx("boxjump", d.jumpSets, d.jumpReps, { contacts: d.jumpSets * d.jumpEach }),
    );
  }
  const minutes = maintenance ? 30 : 45;
  /**
   * ⚠️ THE YOUTH COPY NAMES NO PERCENTAGE AND SAYS WHAT TO AIM FOR INSTEAD, because the adult
   * wordings all do ("~80%+ 1RM", "Moderate load") and leaving one in place would reinstate by
   * sentence exactly what removing `loadPercent1RM` took out of the data.
   */
  const desc = youth
    ? YOUTH_STRENGTH_LEAD + " " + YOUTH_STRENGTH_NOTE + " Tap an exercise for how to do it and to log your weights."
    : maintenance
      ? "Maintenance strength near your race — keep the movements, drop the volume. Tap an exercise for how to do it and to log your weights."
      : heavy
        ? "Heavy but controlled (~80%+ 1RM), low reps — the best-evidenced way to build economy and durability. Keep total volume low; running already supplies fatigue. Tap an exercise for how to do it and to log your weights."
        : "Technique-focused strength to build a base. Moderate load, clean form. Tap an exercise for how to do it and to log your weights.";
  const content = assemble(
    "strength",
    youth ? YOUTH_STRENGTH_TITLE : maintenance ? "Strength (maintenance)" : heavy ? "Strength (heavy)" : "Strength (technique)",
    desc,
    "none",
    [{ kind: "steady", label: "Runner-focused resistance session", durationSeconds: minutes * 60, targetRpe: RPE.threshold }],
  );
  return { ...content, exercises };
}

/**
 * The preference-driven session: the runner's own length, level, equipment and focus.
 *
 * ⚠️ THE STEP'S DURATION IS THE DERIVED TOTAL, NOT THE NUMBER THEY PICKED. `assemble` sums the steps,
 * so this is what the duration chip, the reminder and the weekly accounting all read — and it is the
 * only version of the figure that is true at the rests the session prescribes. It lands within a few
 * minutes of what was asked because `buildStrength` fills to a closest fit; where it cannot (a level
 * and an equipment list that between them leave almost nothing to prescribe) the honest answer is a
 * short session rather than a padded one.
 */
function builtStrengthSession(
  phase: Phase,
  maintenance: boolean,
  prefs: StrengthPrefs,
  opts: { competitive?: boolean; plyo?: boolean; age?: number },
): SessionContent {
  const heavy = !maintenance && (phase === "build" || phase === "peak");
  const youth = youthLimitsFor(opts.age);
  const built = buildStrength({
    phase, maintenance, prefs,
    competitive: opts.competitive === true,
    // Jumps belong to the hard end of the block and to a session that is not itself a taper-week
    // trim. The caller decides WHICH of the week's sessions carries them; this decides whether any can.
    plyo: heavy && opts.plyo === true,
    youth,
  });
  const exercises = built.exercises.map((e) => mkEx(e.id, e.sets, e.reps, {
    loadPercent1RM: e.loadPercent1RM,
    contacts: e.contacts,
    restSeconds: e.restSeconds,
    equipment: EXERCISES[e.id]!.equipment.slice(),
    superset: e.superset,
  }));
  const mins = Math.max(1, Math.round(built.seconds / 60));
  const supersets = exercises.some((e) => e.superset != null);
  const desc = (youth
    ? YOUTH_STRENGTH_LEAD
    : maintenance
      ? "Maintenance strength near your race — keep the movements, drop the volume."
      : heavy
        ? "Heavy but controlled (~80%+ 1RM), low reps — the best-evidenced way to build economy and durability. Keep total volume low; running already supplies fatigue."
        : "Technique-focused strength to build a base. Moderate load, clean form.")
    + " Built to the " + prefs.minutes + " minutes you asked for, with the rests it needs."
    + (supersets ? " Exercises marked with the same pairing are alternated, which is what keeps it inside the time." : "")
    + (youth ? " " + YOUTH_STRENGTH_NOTE : "")
    + " Tap an exercise for how to do it and to log your weights.";
  const content = assemble(
    "strength",
    youth ? YOUTH_STRENGTH_TITLE : maintenance ? "Strength (maintenance)" : heavy ? "Strength (heavy)" : "Strength (technique)",
    desc,
    "none",
    [{ kind: "steady", label: "Runner-focused resistance session", durationSeconds: mins * 60, targetRpe: RPE.threshold }],
  );
  return { ...content, exercises };
}

/**
 * ONE SESSION OF A STANDALONE STRENGTH PROGRAMME (A7), as a full SessionContent.
 *
 * ⚠️ IT LIVES HERE RATHER THAN IN programme.ts BECAUSE ITS TWO DEPENDENCIES DO. `mkEx` is what stamps
 * the catalogue id and copies the equipment onto each exercise (so a logged set files correctly and
 * the swap picker works), and `assemble` is what derives the duration and — load-bearing — widens the
 * session's RPE band to span its hardest step. Rebuilding either here would be a second copy of the
 * one thing this file's own comment says no builder may be allowed to forget. programme.ts stays pure
 * arithmetic over blocks and rotations; turning that into a session is session-building, and this is
 * where session-building lives.
 */
export function programmeSession(week: number, slot: number, prefs: ProgrammePrefs): SessionContent {
  const built = buildProgrammeSession({ week, slot, prefs });
  const youth = youthLimitsFor(prefs.age);
  const exercises = built.exercises.map((e) => mkEx(e.id, e.sets, e.reps, {
    loadPercent1RM: e.loadPercent1RM,
    restSeconds: e.restSeconds,
    equipment: EXERCISES[e.id]!.equipment.slice(),
    superset: e.superset,
  }));
  const mins = Math.max(1, Math.round(built.seconds / 60));
  const pw = built.plan;
  const label = String.fromCharCode(65 + built.rotation);
  const supersets = exercises.some((e) => e.superset != null);
  const desc = pw.focus
    + " Week " + week + ", session " + label + " — " + pw.sets + " sets of " + pw.reps
    + (pw.load ? " at " + pw.load : "") + ", " + Math.round(pw.restSeconds / 30) / 2 + " minutes between sets."
    + (supersets ? " Exercises marked with the same pairing are alternated, which is what keeps it inside the time." : "")
    // ⚠️ THE SUPERVISION LINE RIDES ON EVERY YOUTH STRENGTH SESSION, INCLUDING A PROGRAMME'S. A
    // programme is the path a 12-17 runner does the MOST lifting through, so it is the last one that
    // should be the one without it.
    + (youth ? " " + YOUTH_STRENGTH_NOTE : "")
    + " Tap an exercise for how to do it and to log your weights.";
  const content = assemble(
    "strength",
    "Strength " + label + " · week " + week + (pw.isDeload ? " (ease off)" : ""),
    desc,
    "none",
    [{ kind: "steady", label: "Strength programme session", durationSeconds: mins * 60, targetRpe: RPE.threshold }],
  );
  return { ...content, exercises };
}

const MOBILITY_THEMES: { title: string; d: string }[] = [
  { title: "Mobility flow (15′)", d: "A flowing dynamic mobility routine — hips, ankles and upper back. Move slowly and breathe." },
  { title: "Hips & ankles (15′)", d: "Targeted mobility for the two areas runners need most — hip openers and ankle/calf range." },
  { title: "Foam roll & reset (15′)", d: "Gentle foam rolling and easy stretches for any tight spot. A nice reset between runs." },
];

export function mobilitySession(theme = 0): SessionContent {
  const t = MOBILITY_THEMES[theme % MOBILITY_THEMES.length]!;
  return assemble(
    "mobility",
    t.title,
    `${t.d} Static stretching only for a specific restriction — it does not improve economy.`,
    "none",
    [{ kind: "steady", label: "Dynamic mobility", durationSeconds: 15 * 60 }],
  );
}

export function crossTraining(minutes: number): SessionContent {
  return assemble(
    "cross-training",
    `${minutes}′ cross-training`,
    "Low-impact aerobic work (bike/pool/elliptical) to maintain fitness while sparing the injury.",
    "easy",
    [
      {
        kind: "steady",
        label: "Low-impact aerobic",
        durationSeconds: minutes * 60,
        targetRpe: RPE.easy,
      },
    ],
  );
}

/**
 * Race day. The thing the whole plan was for.
 *
 * Built as a real session so it occupies its date and everything downstream — the calendar, the
 * chart, reminders, the watch — can see it. Its steps are a warm-up and the race itself at goal
 * pace, so the wrist has something to run against; the distance is the race distance, so weekly
 * volume counts it honestly rather than pretending the week was short.
 */
export function raceDay(
  paces: TrainingPaces,
  distanceKey: RaceDistanceKey,
  label: string,
): SessionContent {
  const metres = RACE_DISTANCES_M[distanceKey];
  // A 5k warm-up matters; a marathon one is a jog to the start. Long races warm up ON the way.
  const warmMin = metres <= 10000 ? 15 : metres <= 21098 ? 10 : 5;
  const steps: WorkoutStep[] = [
    {
      kind: "warmup",
      label: "Warm up — easy jog, drills, a few strides, then get to the line",
      durationSeconds: warmMin * 60,
      targetPaceSecPerKm: paces.easy,
      targetRpe: RPE.easy,
    },
    {
      kind: "rep",
      label: label + " — race",
      distanceMeters: metres,
      targetPaceSecPerKm: paces.goalRace,
      targetRpe: { min: 9, max: 10 },
    },
  ];
  return assemble(
    "race",
    label + " — RACE DAY",
    "This is the one. Everything in the plan has been building to it. Warm up properly, start at the pace you have practised, and trust the work.",
    "hard",
    steps,
    { min: 9, max: 10 },
  );
}

export function restDay(): SessionContent {
  return assemble(
    "rest",
    "Rest",
    "Rest or gentle recovery activity. Recovery is part of the programme.",
    "none",
    [],
  );
}

// ---- helpers --------------------------------------------------------------

/** `walk`: the recovery is a WALKING break, by the clock (no pace, RPE 1–2), said as one — see reps(). */
type RepSpec = { durationSeconds?: number; distanceMeters?: number; pace?: PaceRange; walk?: boolean };

// ---- structural helpers ----------------------------------------------------
//
// Real coached sessions are not all "N x the same thing". They ladder, they alternate, they chain
// two different stimuli, and they change gear mid-run. Each helper below exists because a session
// in a real coaching block could not otherwise be written down.

function repLabel(work: RepSpec): string {
  if (work.distanceMeters) {
    return work.distanceMeters >= 1000
      ? `${Math.round(work.distanceMeters / 100) / 10} km`
      : `${Math.round(work.distanceMeters)} m`;
  }
  const m = (work.durationSeconds ?? 0) / 60;
  return m >= 1 ? `${Math.round(m * 10) / 10}′` : `${work.durationSeconds}″`;
}

/**
 * A block separator.
 *
 * Two purposes, both load-bearing. Physically it is the jog between two different blocks of a
 * compound session. Structurally it breaks the run of contiguous rep/recovery steps that the
 * session-detail sheet collapses into one row — without it, a session with a threshold block and a
 * CV block renders as a single row showing only the threshold pace, which is a lie.
 */
function setBreak(p: TrainingPaces, seconds: number, label = "Easy jog between blocks"): WorkoutStep {
  return { kind: "steady", label, durationSeconds: seconds, targetPaceSecPerKm: p.easy, targetRpe: RPE.easy };
}

/** Reps whose length varies: ladders, cut-downs and pyramids. Work and recovery vary independently. */
function ladder(
  rungs: Array<{ work: RepSpec; rec?: RepSpec }>,
  label?: (work: RepSpec, i: number) => string,
): WorkoutStep[] {
  const steps: WorkoutStep[] = [];
  rungs.forEach((rung, i) => {
    steps.push({
      kind: "rep",
      label: label ? label(rung.work, i) : repLabel(rung.work),
      durationSeconds: rung.work.durationSeconds,
      distanceMeters: rung.work.distanceMeters,
      targetPaceSecPerKm: rung.work.pace,
      repeatIndex: i + 1,
      repeatCount: rungs.length,
    });
    if (rung.rec) {
      steps.push({
        kind: "recovery",
        label: rung.rec.distanceMeters ? `${Math.round(rung.rec.distanceMeters)} m jog` : "Jog recovery",
        durationSeconds: rung.rec.durationSeconds,
        distanceMeters: rung.rec.distanceMeters,
        targetPaceSecPerKm: rung.rec.pace,
      });
    }
  });
  return steps;
}

/** A set of mixed reps, repeated N times, with a longer break between sets. */
function sets(
  count: number,
  build: (setIndex: number) => WorkoutStep[],
  between: WorkoutStep,
): WorkoutStep[] {
  const steps: WorkoutStep[] = [];
  for (let i = 1; i <= count; i++) {
    // Sets are numbered in the step labels because the flat step list has no nesting: without it,
    // "rep 2 of 3" appears three times in one session with nothing to tell them apart.
    steps.push(...build(i).map((st) => (st.kind === "rep" ? { ...st, label: `Set ${i}/${count} — ${st.label}` } : st)));
    if (i < count) steps.push(between);
  }
  return steps;
}

/** Continuous alternation with no standing rest — the "off" keeps moving. */
function onOff(count: number, on: RepSpec, off: RepSpec, labels?: { on?: string; off?: string }): WorkoutStep[] {
  const steps: WorkoutStep[] = [];
  for (let i = 1; i <= count; i++) {
    steps.push({
      kind: "rep",
      label: labels?.on ?? `${repLabel(on)} on`,
      durationSeconds: on.durationSeconds,
      distanceMeters: on.distanceMeters,
      targetPaceSecPerKm: on.pace,
      repeatIndex: i,
      repeatCount: count,
    });
    steps.push({
      kind: "recovery",
      label: labels?.off ?? `${repLabel(off)} off — keep running`,
      durationSeconds: off.durationSeconds,
      distanceMeters: off.distanceMeters,
      targetPaceSecPerKm: off.pace,
    });
  }
  return steps;
}

/** One continuous effort, given in minutes. */
/**
 * ⚠️⚠️ block AND gears DELIBERATELY DO **NOT** CONVERT, AND THIS WAS MEASURED BEFORE IT WAS DECIDED.
 * They are the only two constructors for a continuous stretch of running, so converting here applies
 * the whole "anything you RUN is a distance" rule in one place — which is why it was tried first. It
 * reaches the QUALITY library, and there the title is established coaching vocabulary that states the
 * prescription in minutes: measured across 576 plans, **24 distinct titles went stale**, among them
 * "25′ continuous tempo", "Progression tempo: 10′ steady → 10′ threshold" and "Progression run: 60′, a
 * gear up every 10′". A session whose title says 25′ and whose step says 5.8 km is two answers.
 * ⚠️ SO THE CONVERSION IS OPT-IN AT THE LOW-INTENSITY BUILDERS, which is also where his own screenshots
 * put it ("7km Easy Run", "7.5km Progressive Repeat Long Run"). The quality library keeps its clock —
 * and it already prescribes its REPS by distance where the format says so (2 km reps, 400 m jog
 * recoveries), so a plan reads as a genuine mixture either way.
 */
function block(o: { label: string; minutes: number; pace?: PaceRange; rpe: RpeBand }): WorkoutStep {
  return {
    kind: "steady",
    label: o.label,
    durationSeconds: Math.round(o.minutes * 60),
    targetPaceSecPerKm: o.pace,
    targetRpe: o.rpe,
  };
}

/** A continuous run that changes gear — progressions and easy→steady→tempo→easy runs. */
function gears(blocks: Array<{ label: string; minutes: number; pace: PaceRange; rpe: RpeBand }>): WorkoutStep[] {
  return blocks.map((b) => ({
    kind: "steady" as const,
    label: b.label,
    durationSeconds: Math.round(b.minutes * 60),
    targetPaceSecPerKm: b.pace,
    targetRpe: b.rpe,
  }));
}

/**
 * Relaxed fast strides, usually tacked on the end of a session.
 *
 * ⚠️ `trailing` adds a recovery AFTER the last stride, and it is off by default on purpose. In the
 * quality formats a ten-minute cool-down jog follows the strides, so a trailing walk-back would be
 * redundant AND would add distance to a session whose length feeds the volume model. It is needed only
 * where the strides are the last thing in the session — which, since the ease-down was removed
 * (owner, 2026-08-03), is any low-intensity run that carries them. `test/warmup-delivery.test.ts`
 * catches the case, so a new caller cannot get this wrong silently.
 */
function strides(count: number, work: RepSpec, rec: RepSpec, label?: string, trailing = false): WorkoutStep[] {
  const steps: WorkoutStep[] = [];
  for (let i = 1; i <= count; i++) {
    steps.push({
      kind: "rep",
      label: label ?? `${repLabel(work)} stride — fast and relaxed`,
      durationSeconds: work.durationSeconds,
      distanceMeters: work.distanceMeters,
      targetPaceSecPerKm: work.pace,
      targetRpe: RPE.rep,
      repeatIndex: i,
      repeatCount: count,
    });
    if (i < count || trailing) {
      steps.push({
        kind: "recovery",
        label: i < count ? "Walk back / easy jog, full recovery" : "Easy jog to finish — let your breathing settle",
        durationSeconds: rec.durationSeconds,
        distanceMeters: rec.distanceMeters,
        targetPaceSecPerKm: rec.pace,
      });
    }
  }
  return steps;
}

/**
 * Continuous undulating running — "Kenyan hills".
 *
 * Deliberately has no pace target: on rolling ground pace is a function of the gradient, not the
 * effort, so a band here would have the coach telling you to speed up on every climb. Effort is the
 * whole instruction.
 */
function kenyanHills(minutes: number): WorkoutStep {
  return {
    kind: "rep",
    label: "Rolling hills — strong and even up, relaxed and controlled down, no stopping",
    durationSeconds: minutes * 60,
    targetRpe: RPE.threshold,
  };
}

function reps(count: number, work: RepSpec, recovery: RepSpec): WorkoutStep[] {
  const steps: WorkoutStep[] = [];
  const workLabel = work.distanceMeters
    ? `${Math.round(work.distanceMeters)}m rep`
    : `${Math.round(((work.durationSeconds ?? 0) / 60) * 10) / 10}′ rep`;
  for (let i = 1; i <= count; i++) {
    steps.push({
      kind: "rep",
      label: workLabel,
      durationSeconds: work.durationSeconds,
      distanceMeters: work.distanceMeters,
      targetPaceSecPerKm: work.pace,
      repeatIndex: i,
      repeatCount: count,
    });
    if (i < count) {
      // ⚠️ A WALKING BREAK IS SAID AS ONE (pc-tempowalk, 2026-11-19). "4 × 10′ tempo / 2′ walk" promised a deliberate walk
      // and built an easy-paced "Easy jog recovery", so the steps, the watch and the voice coach all ran a jog. A walk is
      // the run-walk sessions' shape: no pace to hold, RPE 1–2, a label that says walk.
      steps.push(recovery.walk
        ? { kind: "recovery", label: `Walk ${clock(recovery.durationSeconds ?? 0)} — recover`, durationSeconds: recovery.durationSeconds, targetRpe: { min: 1, max: 2 } }
        : {
          kind: "recovery",
          label: "Easy jog recovery",
          durationSeconds: recovery.durationSeconds,
          distanceMeters: recovery.distanceMeters,
          targetPaceSecPerKm: recovery.pace,
        });
    }
  }
  return steps;
}
