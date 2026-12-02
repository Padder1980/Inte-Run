import assert from "node:assert/strict";
import { test } from "node:test";
import type { Athlete, Goal, PlannedWeek, Session, WorkoutStep } from "../src/domain/types.ts";
import { generatePlan } from "../src/plan/generate-plan.ts";
import { listWorkouts } from "../src/plan/session-templates.ts";
import { deriveGoalTimeSeconds, deriveTrainingPaces, goalRaceForWeek, GOAL_PACE_FULL_WEEKS } from "../src/science/paces.ts";
import { computeDistribution, honoursModel } from "../src/science/intensity-distribution.ts";
import { taperFor } from "../src/science/taper.ts";

/**
 * THE SPEED-WORK CHANGES (owner, 2026-12-01). The audit (notes/plan-audits.md, "ENOUGH SPEED WORK FOR THE TARGET
 * TIME?") found the AMOUNT of hard running right and the RACE-SPECIFIC work short; he approved all seven changes:
 *   1. marathon-pace long runs          2. goal pace that builds          3. proper 5 km / 10 km race sessions
 *   4a. 5 km / 10 km race pace in the late build and the first taper week
 *   4b. the half's longer goal-pace finish   4c. a four-day week keeps its second peak session   4d. taper strides
 * and the floor post-condition that keeps every one of them inside the 68% easy floor.
 * Every bound here is set from a measurement recorded beside it, and each guard was re-broken and watched failing.
 */

const START = "2026-11-02"; // a Monday, so there is no partial first week to trim
const sunday = (weeks: number) => {
  const d = new Date(START + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + (weeks - 1) * 7 + 6);
  return d.toISOString().slice(0, 10);
};
const RACE_M = { "5k": 5000, "10k": 10000, half: 21097.5, marathon: 42195 } as const;
type Dist = keyof typeof RACE_M;

const athlete = (days: number, fiveK = 1500, extra: Partial<Athlete> = {}): Athlete => ({
  daysPerWeek: days,
  recent: { distanceMeters: 5000, timeSeconds: fiveK },
  experience: "recreational",
  includeStrength: false,
  returningFromInjury: false,
  ...extra,
});
/** A goal `faster` (0.07 = 7%) quicker than the app's own prediction for this runner. */
const goalFor = (distance: Dist, a: Athlete, faster: number, weeks: number): Goal => ({
  distance,
  targetTimeSeconds: Math.round(deriveGoalTimeSeconds(a.recent, distance, { weeklyKm: a.weeklyVolumeKmCurrent }) * (1 - faster)),
  raceDateIso: sunday(weeks),
  startDateIso: START,
});
const mid = (b: { minSecPerKm: number; maxSecPerKm: number }) => (b.minSecPerKm + b.maxSecPerKm) / 2;
const stepKm = (st: WorkoutStep) =>
  st.distanceMeters ? st.distanceMeters / 1000
    : st.durationSeconds && st.targetPaceSecPerKm ? st.durationSeconds / mid(st.targetPaceSecPerKm) : 0;
const PREP = new Set(["warmup", "cooldown", "recovery"]);
const raceSteps = (s: Session) => (s.steps ?? []).filter((st) => !PREP.has(st.kind));
const training = (p: { weeks: PlannedWeek[] }) => p.weeks.filter((w) => !w.sessions.some((s) => s.type === "race"));
const mpLong = (s: Session) => s.type === "long"
  ? (s.steps ?? []).find((st) => /^Marathon pace/.test(st.label ?? "")) : undefined;

// ---- 1. marathon-pace long runs -----------------------------------------------------------------------------------

test("a marathon plan on four days or more carries three or four marathon-pace long runs in its last twelve weeks", () => {
  // Measured before the change: 0 in 144 plans of the audit's grid (four days and up). After: 4 on a 20-week block.
  for (const days of [4, 5, 6]) for (const fiveK of [1200, 1500, 1800]) for (const vol of [undefined, 50]) {
    const a = athlete(days, fiveK, vol ? { weeklyVolumeKmCurrent: vol } : {});
    const p = generatePlan(a, goalFor("marathon", a, 0.02, 20));
    const race = p.weeks.length;
    const mp = p.weeks.filter((w) => w.sessions.some((s) => mpLong(s)));
    assert.ok(mp.length >= 3 && mp.length <= 4, `${days}d ${fiveK}s vol=${vol}: ${mp.length} marathon-pace long runs`);
    for (const w of mp) {
      const n = w.index;
      assert.ok(n >= race - 11 && n <= race - 3, `week ${n} of ${race} is outside the last twelve, or in the taper`);
      assert.ok(!w.isDeload && (w.phase === "build" || w.phase === "peak"), `week ${n} is a ${w.phase}${w.isDeload ? " recovery" : ""} week`);
    }
    for (let i = 1; i < mp.length; i++) assert.ok(mp[i]!.index - mp[i - 1]!.index >= 2, "two marathon-pace long runs back to back");
  }
});

test("Daniels' ceiling binds for a slow runner on big mileage: never more than 110 minutes at marathon pace", () => {
  // Re-broken with the ceiling lifted, the guard below on the usual runners still passed — the week's share and the
  // run's length bind first for them. It binds for a 30:00 5 km runner stating 80 km a week: 25% of that week is over
  // two hours at their marathon pace.
  const a = athlete(6, 1800, { weeklyVolumeKmCurrent: 80 });
  const p = generatePlan(a, goalFor("marathon", a, 0.02, 20));
  const blocks = p.weeks.flatMap((w) => w.sessions).map(mpLong).filter((st): st is WorkoutStep => !!st);
  assert.ok(blocks.length >= 3);
  const longest = Math.max(...blocks.map((st) => (st.durationSeconds ?? 0) / 60));
  assert.equal(longest, 110, `the longest marathon-pace block is ${longest}′`);
});

test("its marathon-pace block grows from about 15% of the week to about 25%, inside Daniels' 110′ / 29 km", () => {
  for (const days of [4, 5, 6]) for (const fiveK of [1200, 1500, 1800]) {
    const a = athlete(days, fiveK, { weeklyVolumeKmCurrent: 50 });
    const p = generatePlan(a, goalFor("marathon", a, 0.02, 20));
    const shares: number[] = [];
    for (const w of p.weeks) {
      const long = w.sessions.find((s) => mpLong(s));
      if (!long) continue;
      const st = mpLong(long)!;
      const km = stepKm(st);
      assert.ok((st.durationSeconds ?? 0) <= 110 * 60 + 1e-9, `${days}d ${fiveK}s week ${w.index}: ${st.durationSeconds! / 60}′ at marathon pace`);
      assert.ok(km <= 29 + 1e-6, `${days}d ${fiveK}s week ${w.index}: ${km.toFixed(1)} km at marathon pace`);
      const easyFirst = (long.steps ?? [])[0]!;
      assert.ok((easyFirst.durationSeconds ?? 0) >= 0.25 * long.estimatedDurationSeconds - 60,
        `${days}d ${fiveK}s week ${w.index}: less than a quarter of the run easy before the block`);
      shares.push(km / (w.plannedDistanceMeters / 1000));
    }
    assert.ok(shares.length >= 3);
    // Measured: the first lands at 0.14–0.16 and the last at 0.22–0.25 (the floor post-condition trims a few).
    assert.ok(shares[0]! >= 0.12 && shares[0]! <= 0.17, `${days}d ${fiveK}s: first block ${(shares[0]! * 100).toFixed(1)}% of its week`);
    assert.ok(shares.at(-1)! >= 0.2 && shares.at(-1)! <= 0.26, `${days}d ${fiveK}s: last block ${(shares.at(-1)! * 100).toFixed(1)}% of its week`);
    for (let i = 1; i < shares.length; i++) assert.ok(shares[i]! > shares[i - 1]! - 0.01, `${days}d ${fiveK}s: the block shrank`);
  }
});

test("that week's midweek session is ONE short threshold session — the long run is the race-specific work", () => {
  for (const days of [4, 5, 6]) {
    const a = athlete(days, 1500, { weeklyVolumeKmCurrent: 50 });
    const p = generatePlan(a, goalFor("marathon", a, 0.02, 20));
    for (const w of p.weeks.filter((x) => x.sessions.some((s) => mpLong(s)))) {
      const q = w.sessions.filter((s) => s.type === "threshold" || s.type === "vo2" || s.type === "race-specific");
      assert.equal(q.length, 1, `${days}d week ${w.index}: ${q.map((s) => s.title).join(", ")}`);
      // ⚠️ AND THE WEEK KEEPS EVERY RUNNING DAY: the one-session rule is held in two places (the count in buildWeek and the
      // session in qualityContentsFor), and with only the second the slot the second session left was never refilled —
      // re-broken, a five-day runner's marathon-pace week had four runs and this guard alone saw it.
      const runs = w.sessions.filter((s) => ["easy", "long", "recovery", "threshold", "vo2", "strides", "race-specific"].includes(s.type));
      assert.equal(runs.length, days, `${days}d week ${w.index}: ${runs.length} runs`);
      assert.equal(q[0]!.type, "threshold");
      // The build's small formats: 25′ continuous, 2 × 10′ true tempo, 10′ steady → 10′ threshold.
      const work = raceSteps(q[0]!).reduce((t, st) => t + (st.durationSeconds ?? 0), 0) / 60;
      assert.ok(work <= 30, `${days}d week ${w.index}: "${q[0]!.title}" is ${work.toFixed(0)}′ of work`);
    }
  }
});

test("a three-day marathoner gets none — their week is already one long run and two short ones", () => {
  // Scope boundary, the owner's: "for runners on 4+ days a week". Asserted so it cannot change silently.
  const a = athlete(3);
  const p = generatePlan(a, goalFor("marathon", a, 0.02, 20));
  assert.equal(p.weeks.filter((w) => w.sessions.some((s) => mpLong(s))).length, 0);
});

// ---- 2. goal pace that builds -------------------------------------------------------------------------------------

/** The race-pace band of each week's work, in week order (race-specific sessions only). */
function raceBands(p: { weeks: PlannedWeek[] }): { week: number; band: { minSecPerKm: number; maxSecPerKm: number } }[] {
  const out: { week: number; band: { minSecPerKm: number; maxSecPerKm: number } }[] = [];
  for (const w of training(p)) {
    for (const s of w.sessions.filter((x) => x.type === "race-specific" && !/time trial/i.test(x.title))) {
      const st = raceSteps(s).find((x) => x.kind === "rep" && x.targetPaceSecPerKm);
      if (st) { out.push({ week: w.index, band: st.targetPaceSecPerKm! }); break; }
    }
  }
  return out;
}

test("an ambitious goal's race pace starts near today's fitness and reaches the goal only in the last four weeks", () => {
  // Measured before: the first race-pace session sat at the goal (share of the way 0.99–1.01) in every 10 km, half and
  // marathon plan with a goal 7% quicker than the runner's prediction. After: it starts part of the way, never there.
  for (const distance of ["5k", "10k", "half", "marathon"] as const) for (const days of [4, 5]) {
    const a = athlete(days, 1500);
    const goal = goalFor(distance, a, 0.07, 18);
    const p = generatePlan(a, goal);
    const goalBand = p.paces.goalRace;
    const now = deriveGoalTimeSeconds(a.recent, distance, { weeklyKm: undefined }) / (RACE_M[distance] / 1000);
    const bands = raceBands(p);
    assert.ok(bands.length >= 2, `${distance}/${days}d: ${bands.length} race-pace sessions`);
    const reachWeek = p.weeks.length - (GOAL_PACE_FULL_WEEKS - 1);
    for (const b of bands) {
      // Where it sits is where the ramp puts it: linear from today's predicted pace in week one to the goal four
      // weeks out. Measured: the first race-pace session lands 70–82% of the way (it comes late in the block).
      const share = (now - mid(b.band)) / (now - mid(goalBand));
      const want = b.week >= reachWeek ? 1 : (b.week - 1) / (reachWeek - 1);
      assert.ok(Math.abs(share - want) < 0.06, `${distance}/${days}d week ${b.week}: ${(share * 100).toFixed(0)}% of the way, the ramp says ${(want * 100).toFixed(0)}%`);
    }
    for (let i = 1; i < bands.length; i++) {
      assert.ok(mid(bands[i]!.band) <= mid(bands[i - 1]!.band) + 1e-9, `${distance}/${days}d: race pace got slower in week ${bands[i]!.week}`);
    }
    const reach = p.weeks.length - (GOAL_PACE_FULL_WEEKS - 1);
    for (const b of bands) {
      const atGoal = b.band.minSecPerKm === goalBand.minSecPerKm && b.band.maxSecPerKm === goalBand.maxSecPerKm;
      assert.equal(atGoal, b.week >= reach, `${distance}/${days}d week ${b.week} (goal from ${reach}): at goal = ${atGoal}`);
    }
    // The race itself is the goal, and so is the plan's own goal band.
    const race = p.weeks.at(-1)!.sessions.find((s) => s.type === "race")!;
    assert.deepEqual(race.steps!.find((st) => st.kind !== "warmup" && st.targetPaceSecPerKm)!.targetPaceSecPerKm, goalBand);
    assert.deepEqual(goalBand, deriveTrainingPaces(a.recent, goal).goalRace);
  }
});

test("a goal no quicker than today's fitness is race pace from the first week — exactly the band it always was", () => {
  for (const distance of ["5k", "10k", "half", "marathon"] as const) {
    const a = athlete(5, 1500);
    for (const faster of [0, -0.03]) {
      const p = generatePlan(a, goalFor(distance, a, faster, 18));
      for (const b of raceBands(p)) assert.deepEqual(b.band, p.paces.goalRace, `${distance} ${faster}: week ${b.week}`);
    }
  }
});

test("a fitness check part-way through restarts the build from that week, rather than counting the gain twice", () => {
  const raceWeek = 18, goal = 11000;
  const g = { distance: "half" as const, targetTimeSeconds: goal, raceDateIso: "", startDateIso: START };
  const recent = { distanceMeters: 5000, timeSeconds: 1500 };
  const at = (week: number, fromWeek: number) => mid(goalRaceForWeek({ recent, goal: { ...g, targetTimeSeconds: 6000 }, week, fromWeek, raceWeek }));
  const now = deriveGoalTimeSeconds(recent, "half", { weeklyKm: undefined }) / 21.0975;
  // At the fitness check's own week the runner is AT their predicted pace, and every earlier week too.
  assert.ok(Math.abs(at(8, 8) - now) < 0.51);
  assert.ok(Math.abs(at(3, 8) - now) < 0.51);
  // From week one, the same week is already part of the way: the two differ, which is the double count avoided.
  assert.ok(at(8, 1) < at(8, 8) - 1);
  // Both reach the goal four weeks out.
  assert.equal(at(raceWeek - 3, 8), at(raceWeek - 3, 1));
  void goal;
  // And through the engine: a later fitness date makes that week's race pace slower, never quicker.
  const a = athlete(5, 1500);
  const gl = goalFor("marathon", a, 0.07, 20);
  const early = raceBands(generatePlan(a, gl));
  const late = raceBands(generatePlan(a, gl, { fitnessAsOfIso: "2027-01-11" }));
  const byWeek = new Map(early.map((b) => [b.week, mid(b.band)]));
  let compared = 0;
  for (const b of late) {
    const e = byWeek.get(b.week);
    if (e == null) continue;
    compared++;
    assert.ok(mid(b.band) >= e - 1e-9, `week ${b.week}: a later fitness check made race pace quicker`);
  }
  assert.ok(compared >= 3);
});

// ---- 3 and 4a. 5 km and 10 km race sessions ------------------------------------------------------------------------

const SHORT_LIMIT = { "5k": { rep: 1.0, session: 6.0 }, "10k": { rep: 3.0, session: 10.0 } } as const;

test("a 5 km or 10 km plan's race sessions are reps a coach would give — never 30 minutes at 5 km pace", () => {
  // Measured before: 156 of 192 5 km plans drew "3 × 10′ at goal race pace" — 7.5 km at 5 km pace for a 20:00 runner,
  // in reps of 10 minutes. Coaches give 4.4–6.4 km in reps of 3–5 minutes (5 km) and 6–10 km (10 km).
  for (const distance of ["5k", "10k"] as const) for (const days of [3, 4, 5, 6]) for (const fiveK of [1200, 1500, 1800]) {
    for (const faster of [0.02, 0.07]) for (const weeks of [12, 18, 30]) {
      const a = athlete(days, fiveK);
      const p = generatePlan(a, goalFor(distance, a, faster, weeks));
      for (const w of training(p)) for (const s of w.sessions.filter((x) => x.type === "race-specific" && !/time trial/i.test(x.title))) {
        const reps = raceSteps(s).filter((st) => st.kind === "rep");
        const longest = Math.max(...reps.map(stepKm));
        const total = reps.reduce((t, st) => t + stepKm(st), 0);
        assert.ok(longest <= SHORT_LIMIT[distance].rep + 1e-6, `${distance} ${days}d: "${s.title}" has a ${longest.toFixed(1)} km rep`);
        assert.ok(total <= SHORT_LIMIT[distance].session + 1e-6, `${distance} ${days}d: "${s.title}" is ${total.toFixed(1)} km of work`);
        assert.ok(!reps.some((st) => (st.durationSeconds ?? 0) >= 10 * 60), `${distance}: "${s.title}" is timed reps of ten minutes`);
      }
    }
  }
});

test("race pace feels like the race: 8–9 for a 5 km, 7–8 for a 10 km, 5–6 for a half, 4–5 for a marathon", () => {
  // Measured before: every race-specific session declared 4–5, so an honest 8 after 5 × 1 km at 5 km pace read as
  // "harder than intended" — evidence for easing the plan off.
  const WANT = { "5k": { min: 8, max: 9 }, "10k": { min: 7, max: 8 }, half: { min: 5, max: 6 }, marathon: { min: 4, max: 5 } };
  for (const distance of ["5k", "10k", "half", "marathon"] as const) {
    const a = athlete(5, 1500);
    const p = generatePlan(a, goalFor(distance, a, 0.02, 18));
    const rs = training(p).flatMap((w) => w.sessions.filter((s) => s.type === "race-specific" && !/time trial/i.test(s.title)));
    assert.ok(rs.length > 0);
    for (const s of rs) assert.equal(s.targetRpe!.min, WANT[distance].min, `${distance}: "${s.title}" declares ${s.targetRpe!.min}–${s.targetRpe!.max}`);
  }
});

test("5 km and 10 km race pace now starts in the late build and stays into the first taper week", () => {
  // Measured before: 0.0% race pace in the build for both, race pace in 2–3 of the last 8 weeks (the peak weeks only),
  // and the taper drew a VO2 session. After, on this grid: race pace in 4–6 of the last 8 weeks, mean 5.3 — coaches
  // practise it weekly for the last 4–6 — and in the build of all 72 plans (48 before the last two build weeks were
  // made to carry it). Restated from the old guard that held them out of the build, which existed only because their
  // sole race session was "3 × 10′".
  let plans = 0, inBuild = 0, weeksTotal = 0;
  for (const distance of ["5k", "10k"] as const) for (const days of [3, 4, 5, 6]) for (const fiveK of [1200, 1500, 1800]) for (const weeks of [12, 18, 30]) {
    const a = athlete(days, fiveK);
    const p = generatePlan(a, goalFor(distance, a, 0.02, weeks));
    const last8 = training(p).slice(-8);
    const withRp = last8.filter((w) => w.sessions.some((s) => s.type === "race-specific")).length;
    assert.ok(withRp >= 4, `${distance}/${days}d/${fiveK}s/${weeks}wk: race pace in ${withRp} of the last 8 weeks`);
    plans++; weeksTotal += withRp;
    if (p.weeks.some((w) => w.phase === "build" && w.sessions.some((s) => s.type === "race-specific"))) inBuild++;
  }
  assert.ok(weeksTotal / plans >= 5, `race pace in ${(weeksTotal / plans).toFixed(1)} of the last 8 weeks on average`);
  assert.equal(inBuild, plans, `only ${inBuild} of ${plans} plans meet race pace in the build`);
  for (const distance of ["5k", "10k"] as const) for (const days of [3, 4, 5]) {
    const a = athlete(days, 1500);
    const p = generatePlan(a, goalFor(distance, a, 0.02, 18));
    const build = p.weeks.filter((w) => w.phase === "build");
    for (const w of build.filter((x) => x.isDeload)) {
      assert.ok(!w.sessions.some((s) => s.type === "race-specific"), `${distance}/${days}d: build recovery week ${w.index} carries race pace`);
    }
    const taper = p.weeks.filter((w) => w.phase === "taper");
    const firstTaper = taper[0]!, raceWeek = taper.at(-1)!;
    assert.ok(firstTaper !== raceWeek);
    const rs = firstTaper.sessions.filter((s) => s.type === "race-specific");
    assert.equal(rs.length, 1, `${distance}/${days}d: first taper week ${firstTaper.sessions.map((s) => s.title).join(" | ")}`);
    assert.match(rs[0]!.title, /^4 × 1 km at goal race pace/);
    // Race week keeps the by-id sharpener.
    assert.ok(raceWeek.sessions.some((s) => s.title === "10 × 1′ hard / 1′ easy"));
  }
});

test("the small 4 × 1 km is for a lighter week only — never an ordinary peak week", () => {
  for (const distance of ["5k", "10k"] as const) for (const days of [3, 4, 5, 6]) for (const weeks of [12, 18, 30]) {
    const a = athlete(days, 1500);
    const p = generatePlan(a, goalFor(distance, a, 0.02, weeks));
    for (const w of p.weeks.filter((x) => x.phase !== "taper" && !x.isDeload)) {
      assert.ok(!w.sessions.some((s) => /^4 × 1 km at goal race pace/.test(s.title)), `${distance}/${days}d/${weeks}wk: week ${w.index}`);
    }
  }
});

test("a 'quicker' finish is quicker than the race pace before it, however ambitious the goal", () => {
  // The defect the cut-down and the sandwich had for short races: a threshold finish SLOWER than 5 km / 10 km pace.
  for (const distance of ["5k", "10k"] as const) for (const faster of [0, 0.07, 0.15]) {
    const a = athlete(5, 1500);
    const goal = goalFor(distance, a, faster, 18);
    const paces = { ...deriveTrainingPaces(a.recent, goal) };
    for (const w of listWorkouts(paces, { eventKm: distance === "5k" ? 5 : 10 })) {
      if (w.type !== "race-specific" || !/quicker/.test(w.title)) continue;
      const reps = raceSteps(w.session as Session).filter((st) => st.kind === "rep" && st.targetPaceSecPerKm);
      const race = mid(reps[0]!.targetPaceSecPerKm!);
      const finish = mid(reps.at(-1)!.targetPaceSecPerKm!);
      assert.ok(finish <= race * 0.985, `${distance} ${faster}: "${w.title}" finishes at ${finish.toFixed(0)} against ${race.toFixed(0)} s/km`);
    }
  }
});

test("each race's sessions stay with that race: no 5 km reps for a marathoner, no 3 × 10′ for a 5 km runner", () => {
  const ids = (km: number) => listWorkouts(deriveTrainingPaces({ distanceMeters: 5000, timeSeconds: 1500 }), { eventKm: km })
    .filter((w) => w.type === "race-specific").map((w) => w.id);
  const fiveK = ids(5), tenK = ids(10), half = ids(21.0975), mara = ids(42.195);
  for (const id of ["race-3x10", "race-cutdown", "race-sandwich"]) {
    assert.ok(!fiveK.includes(id) && !tenK.includes(id), `${id} offered to a short race`);
    assert.ok(half.includes(id) && mara.includes(id), `${id} lost from the long races`);
  }
  for (const id of [...fiveK, ...tenK].filter((x) => /^race-(5k|10k|short)-/.test(x))) {
    assert.ok(!half.includes(id) && !mara.includes(id), `${id} offered to a long race`);
  }
  assert.ok(fiveK.some((x) => x.startsWith("race-5k-")) && tenK.some((x) => x.startsWith("race-10k-")));
});

// ---- 4b, 4c, 4d -------------------------------------------------------------------------------------------------------

test("a half runner's goal-pace finish grows towards Hansons' six miles", () => {
  // Measured over 768 plans: the longest unbroken goal-pace stretch 5.6 km on average before (the finish capped at 35′,
  // 30% of the run), 7.1 km after (45′, 35%), up to 10.4 km. On this grid: 5.5–7.6 km before, mean 6.1; 4.8–9.6 after,
  // mean 6.9 — the 80/20 floor still trims it where a week already carries two sessions.
  const all: number[] = [];
  let sixDay = 0;
  for (const days of [4, 5, 6]) for (const fiveK of [1200, 1500, 1800]) {
    const a = athlete(days, fiveK);
    const p = generatePlan(a, goalFor("half", a, 0.02, 18));
    let longest = 0;
    for (const w of training(p)) for (const s of w.sessions.filter((x) => x.type === "long")) {
      for (const st of raceSteps(s)) if (/goal race effort/.test(st.label ?? "")) longest = Math.max(longest, stepKm(st));
    }
    all.push(longest);
    if (days === 6) sixDay = Math.max(sixDay, longest);
  }
  const mean = all.reduce((t, x) => t + x, 0) / all.length;
  assert.ok(mean >= 6.5, `the half's longest goal-pace stretch averages ${mean.toFixed(2)} km`);
  assert.ok(sixDay >= 8, `a six-day half runner's longest goal-pace stretch is ${sixDay.toFixed(1)} km`);
});

test("a four-day 5 km or 10 km peak week keeps its second hard session; the long run's steady finish gives way", () => {
  // Measured before: 44% (5 km) and 63% (10 km) of four-day peak weeks had both sessions. After: every one.
  for (const distance of ["5k", "10k"] as const) for (const fiveK of [1200, 1500, 1800]) for (const weeks of [12, 18, 30]) {
    const a = athlete(4, fiveK);
    const p = generatePlan(a, goalFor(distance, a, 0.02, weeks));
    for (const w of p.weeks.filter((x) => x.phase === "peak" && !x.isDeload)) {
      assert.equal(w.qualitySessionCount, 2, `${distance} ${fiveK}s ${weeks}wk week ${w.index}`);
      const long = w.sessions.find((s) => s.type === "long");
      if (long) assert.ok(!raceSteps(long).some((st) => (st.targetRpe?.min ?? 0) >= 4), `week ${w.index}: long run still carries work`);
    }
  }
});

test("the taper keeps its strides: an easy day with strides every taper week, and four on the shakeout", () => {
  for (const distance of ["5k", "10k", "half", "marathon"] as const) for (const days of [3, 5]) {
    const a = athlete(days, 1500);
    const p = generatePlan(a, goalFor(distance, a, 0.02, 18));
    for (const w of p.weeks.filter((x) => x.phase === "taper" && !x.sessions.some((s) => s.type === "race"))) {
      assert.ok(w.sessions.some((s) => s.type === "strides"), `${distance}/${days}d taper week ${w.index}: no strides`);
    }
  }
  // A runner coming back gets none, as in the base and build (`canStride`).
  const r = athlete(5, 1500, { returningFromInjury: true });
  const pr = generatePlan(r, goalFor("half", r, 0.02, 18));
  for (const w of pr.weeks.filter((x) => x.phase === "taper")) assert.ok(!w.sessions.some((s) => s.type === "strides"));
  // A Monday race clears a long run from the eve: its stand-in shakeout carries four strides.
  const m = athlete(5, 1500);
  const g = { ...goalFor("half", m, 0.02, 18) };
  const monday = new Date(g.raceDateIso + "T00:00:00Z"); monday.setUTCDate(monday.getUTCDate() + 1);
  const pm = generatePlan(m, { ...g, raceDateIso: monday.toISOString().slice(0, 10) });
  const shake = pm.weeks.flatMap((w) => w.sessions).find((s) => /shakeout/i.test(s.title));
  assert.ok(shake, "no shakeout on a Monday race's eve");
  assert.equal(raceSteps(shake!).filter((st) => st.kind === "rep").length, 4);
});

test("taper.ts's notes state the cut each taper week delivers — and the 10 km and marathon were deepened to keep 33%", () => {
  // ⚠️ The speed-work changes moved two tapers: the 10 km's first week holds race pace now (31.7% against the peak at
  // 0.67) and a marathon-pace week has one midweek session, so the marathon's peak week fell and its taper measured 31.5%.
  // Both multipliers were deepened by taper.ts's own rule (the shallowest value clearing 33%), and the notes re-derived.
  // Re-broken with the 10 km back at 0.67, test/generate-plan.test.ts's 30% floor still passed: this is the guard that
  // sees it, on that test's own fixture.
  const a: Athlete = { daysPerWeek: 5, recent: { distanceMeters: 5000, timeSeconds: 1260 }, experience: "recreational",
    includeStrength: true, returningFromInjury: false };
  const TT = { "5k": 1500, "10k": 3000, half: 6600, marathon: 14400 } as const;
  for (const distance of ["5k", "10k", "half", "marathon"] as const) {
    const p = generatePlan(a, { distance, raceDateIso: "2027-03-07", targetTimeSeconds: TT[distance], startDateIso: "2026-08-03" });
    const peak = Math.max(...training(p).map((w) => w.plannedDistanceMeters));
    const cuts = p.weeks.filter((w) => w.phase === "taper").slice(0, -1).map((w) => 100 * (1 - w.plannedDistanceMeters / peak));
    const said = [...taperFor(distance).notes.join(" ").matchAll(/~(\d+)%/g)].map((m) => Number(m[1]));
    assert.equal(said.length, cuts.length, `${distance}: the note quotes ${said.length} figures for ${cuts.length} weeks`);
    // The note's figure is the delivered cut, rounded (measured: every one within 0.7 of it).
    said.forEach((n, i) => assert.ok(Math.abs(cuts[i]! - n) <= 1,
      `${distance}: the note says ~${n}%, the week falls ${cuts[i]!.toFixed(1)}%`));
    assert.ok(cuts.at(-1)! >= 33, `${distance}: the week before race week falls only ${cuts.at(-1)!.toFixed(1)}%`);
  }
});

// ---- the floor post-condition ------------------------------------------------------------------------------------------

test("every change stays inside the 68% easy floor — the long run's work gives way first", () => {
  // Measured over the progression audit's 1,152 plans: 24 weeks under the floor before; 46 with the changes and no
  // post-condition; 0 with it. The midweek sessions are never what moves.
  let weeks = 0, under = 0;
  for (const distance of ["5k", "10k", "half", "marathon"] as const) for (const days of [3, 4, 5, 6])
  for (const fiveK of [1200, 1500, 1800]) for (const vol of [undefined, 30]) for (const experience of ["recreational", "competitive"] as const) {
    const a = athlete(days, fiveK, { experience, ...(vol ? { weeklyVolumeKmCurrent: vol } : {}) });
    const p = generatePlan(a, goalFor(distance, a, 0.07, 20));
    for (const w of training(p).slice(1)) {
      weeks++;
      const d = computeDistribution(w.sessions);
      if (d.totalSeconds > 0 && !honoursModel(d, p.intensityModel)) {
        under++;
        // Allowed only where the long run had nothing left to give: a half/marathon keeps 10′ of its block.
        const long = w.sessions.find((s) => s.type === "long");
        const work = long ? raceSteps(long).filter((st) => (st.targetRpe?.min ?? 0) >= 4).reduce((t, st) => t + (st.durationSeconds ?? 0), 0) : 0;
        assert.ok(work <= 10 * 60, `${distance}/${days}d/${fiveK}s week ${w.index}: ${(d.easy * 100).toFixed(1)}% easy with ${work / 60}′ of long-run work`);
      }
    }
  }
  assert.ok(weeks >= 3000, `only ${weeks} weeks swept`); // measured 3,168
  assert.ok(under <= 2, `${under} weeks under the floor`);
});
