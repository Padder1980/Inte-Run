import assert from "node:assert/strict";
import { test } from "node:test";
import type { Athlete, Goal, PlannedWeek } from "../src/domain/types.ts";
import { generatePlan } from "../src/plan/generate-plan.ts";
import { roadFor } from "../src/plan/road.ts";
import { athleteDaysAt, runDayAllowed } from "../src/domain/available-days.ts";
import { runningDaysFor } from "../src/domain/running-days.ts";

/**
 * R9c (PLAN.md Track R, 2026-12-14) — A CHANGE OF DAYS STARTS FROM A MONDAY (`Athlete.availableDaysBefore`).
 * The permanent guards:
 *  - NO WEEK BEFORE THE MONDAY CHANGES: it is, session for session and id for id, the week of the plan on the old ticks;
 *  - from the Monday, no run but a race lands on a day the NEW ticks leave out (calendar dates), and the weeks are the
 *    plan on the new ticks;
 *  - ⚠️ FOR TICKS THAT COVER THE PLAN'S RUNS (the app never saves fewer: "Pick at least N" in setup and in Manage plan, and
 *    no writer raises the days above the ticks). With FEWER ticks than runs the week holds fewer runs, the plan's easy
 *    volume is shared out differently across the whole block, and an earlier week's easy run can move a few minutes
 *    (measured 2026-12-14: 144 of 2,268 such pairs). That case is built as ticked (R9a) but is not a change the app makes.
 *  - two changes chain; a malformed entry is ignored; no entry is the plan it always was.
 */

const RUN = new Set(["easy", "long", "recovery", "threshold", "vo2", "strides", "race-specific", "race"]);
const TT: Record<string, number> = { "5k": 1500, "10k": 3000, half: 6600, marathon: 14400 };
const START = "2026-08-05"; // a Wednesday, so the partial first week is in every plan
const RACE = "2027-03-07";
const DAYS7 = [0, 1, 2, 3, 4, 5, 6];
/** Monday-zero weekday of a calendar date — read from the DATE, not from the session's own dayOfWeek. */
const dowOf = (iso: string) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;
const add = (iso: string, d: number) => { const t = new Date(iso + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + d); return t.toISOString().slice(0, 10); };
const mondayOf = (iso: string) => add(iso, -dowOf(iso));
/** Every run in the plan with its calendar date. */
const runsOf = (weeks: PlannedWeek[]) => weeks.flatMap((w) => w.sessions.filter((s) => RUN.has(s.type))
  .map((s) => ({ s, w, iso: add(mondayOf(w.startDateIso), s.dayOfWeek) })));

function athlete(o: Partial<Athlete> = {}): Athlete {
  return { daysPerWeek: 5, recent: { distanceMeters: 10000, timeSeconds: 3000 }, experience: "recreational", includeStrength: true,
    returningFromInjury: false, longRunDay: 6, ...o } as Athlete;
}
const goalOf = (distance: string): Goal => ({ distance, targetTimeSeconds: TT[distance]!, raceDateIso: RACE, startDateIso: START } as Goal);
/** A plan with the athlete's echo taken off, so two plans compare on what the runner is given. */
const plain = (p: ReturnType<typeof generatePlan>) => { const c = structuredClone(p); delete (c.athlete as Athlete).availableDays; return c; };

/** Every tick set that is not "any day": 1 to 6 of the seven days (126 sets). */
const TICK_SETS: number[][] = [];
for (let m = 1; m < 127; m++) TICK_SETS.push(DAYS7.filter((d) => m & (1 << d)));

/** The profiles each tick set is asked of — main and beginner tracks, every event, three to six days. */
type Case = { ticks: number[]; ath: Athlete; goal: Goal; opts: Record<string, unknown>; tag: string };
function* cases(): Generator<Case> {
  let i = 0;
  for (const ticks of TICK_SETS)
  for (const distance of ["5k", "10k", "half", "marathon"])
  for (const days of [3, 4, 5, 6])
  for (const experience of ["recreational", "beginner"] as const) {
    const longRunDay = (i++) % 7;   // every long-run day, rotated through the matrix
    // A Monday goal race in a quarter of the plans: its eve is the Sunday of the week before (applyRaceDay's other branch).
    const goal = i % 4 === 1 ? { ...goalOf(distance), raceDateIso: "2027-03-08" } : goalOf(distance);
    const opts: Record<string, unknown> = { startDateIso: START };
    let ath = athlete({ daysPerWeek: days, experience, longRunDay, availableDays: ticks });
    // A B-race in a third of the plans that can hold one (every other one on a Monday, for the same reason); a road (back
    // from injury) in a fifth of the beginners'.
    if (i % 3 === 0 && distance !== "5k") opts.secondaryRace = { distance: distance === "10k" ? "5k" : "10k", dateIso: i % 2 ? "2026-12-21" : "2026-12-19" };
    if (i % 5 === 0 && experience === "beginner") {
      const a = { ...ath, returningFromInjury: true };
      const prop = roadFor(a, goal, START);
      if (prop) { ath = a; opts.road = { stages: prop.stages, rampWeeks: prop.rampWeeks }; }
    }
    if (i % 7 === 0 && distance === "5k") ath = { ...ath, age: 14 };
    yield { ticks, ath, goal, opts, tag: `${ticks.join("")}|${distance}|${days}d|${experience}|long ${longRunDay}|${i}` };
  }
}


const M1 = "2026-11-02", M2 = "2026-12-14"; // Mondays inside every plan
const strip = (p: ReturnType<typeof generatePlan>) => p.weeks;
const build = (c: Case, ath: Partial<Athlete>) => generatePlan({ ...c.ath, ...ath } as Athlete, c.goal, c.opts as never);
const noDays = (a: Athlete): Athlete => { const { availableDays: _a, ...rest } = a; return rest as Athlete; };

test("athleteDaysAt and runDayAllowed: the ticks of the week asked about", () => {
  const a = { availableDays: [1, 3], availableDaysBefore: [{ beforeIso: M2, days: [0, 2] }, { beforeIso: M1, days: null }] };
  assert.equal(athleteDaysAt(a, "2026-11-01").availableDays, undefined, "before the first change: any day");
  assert.deepEqual(athleteDaysAt(a, M1).availableDays, [0, 2], "the Monday itself is the new week");
  assert.deepEqual(athleteDaysAt(a, "2026-12-13").availableDays, [0, 2]);
  assert.deepEqual(athleteDaysAt(a, M2).availableDays, [1, 3]);
  assert.equal(athleteDaysAt(a, undefined), a, "no date: today's ticks");
  const ok = runDayAllowed(a);
  assert.deepEqual([ok(5, "2026-10-31"), ok(5, "2026-11-07"), ok(0, "2026-11-07"), ok(0, "2026-12-20"), ok(1, "2026-12-20"), ok(0), ok(3)],
    [true, false, true, false, true, false, true]);
  // Malformed entries are ignored, never guessed at.
  const bad = { availableDays: [1, 3], availableDaysBefore: [{ beforeIso: "soon", days: [0] }, null, { days: [2] }] as never };
  assert.deepEqual(athleteDaysAt(bad, "2026-01-01").availableDays, [1, 3]);
});

test("BLOCKER: a change of days leaves every week before its Monday exactly as it was, and keeps to the new days after", () => {
  let n = 0, k = 0, before = 0, after = 0;
  for (const c of cases()) {
    const need = Math.max(runningDaysFor(c.ath), c.ath.daysPerWeek); // the day answer itself: a habit-builder's race block runs on more days than their foundation
    const A = c.ticks, B = TICK_SETS[(k * 37 + 11) % TICK_SETS.length]!;
    if (A.length < need || B.length < need) { k++; continue; }
    if (k++ % 3) continue;
    // Three kinds of change: ticks to ticks, any day to ticks, ticks to any day.
    const kind = n % 3;
    const oldAth = kind === 1 ? noDays(c.ath) : { ...c.ath, availableDays: A };
    const newDays = kind === 2 ? undefined : B;
    const was = generatePlan(oldAth, c.goal, c.opts as never);
    const nowAth = { ...(newDays ? { ...c.ath, availableDays: newDays } : noDays(c.ath)),
      availableDaysBefore: [{ beforeIso: M1, days: kind === 1 ? null : A }] } as Athlete;
    const now = generatePlan(nowAth, c.goal, c.opts as never);
    const whole = generatePlan(newDays ? { ...c.ath, availableDays: newDays } : noDays(c.ath), c.goal, c.opts as never);
    assert.equal(now.weeks.length, was.weeks.length, c.tag);
    now.weeks.forEach((w, i) => {
      if (mondayOf(w.startDateIso) < M1) { before++; assert.deepEqual(w, was.weeks[i], `${c.tag}: week of ${w.startDateIso}, before the Monday, changed ${kind} ${B} ${JSON.stringify(c.opts).slice(0,150)} age ${c.ath.age} ret ${c.ath.returningFromInjury}`); }
      else { after++; assert.deepEqual(w, whole.weeks[i], `${c.tag}: week of ${w.startDateIso} is not the plan on the new days`); }
    });
    if (newDays) for (const r of runsOf(now.weeks)) {
      if (r.iso < M1 || r.s.type === "race") continue;
      assert.ok(newDays.includes(dowOf(r.iso)), `${c.tag}: ${r.s.type} on ${r.iso}, a day the new ticks leave out`);
    }
    n++;
  }
  assert.ok(n > 250 && before > 1500 && after > 3000, `too few plans to mean anything (${n}, ${before}, ${after})`);
});

test("BLOCKER: two changes chain — each stretch of weeks is the plan on the ticks it had", () => {
  let n = 0, k = 0;
  for (const c of cases()) {
    const need = Math.max(runningDaysFor(c.ath), c.ath.daysPerWeek); // the day answer itself: a habit-builder's race block runs on more days than their foundation
    const A = c.ticks, B = TICK_SETS[(k * 37 + 11) % TICK_SETS.length]!, C = TICK_SETS[(k * 53 + 5) % TICK_SETS.length]!;
    if (A.length < need || B.length < need || C.length < need) { k++; continue; }
    if (k++ % 5) continue;
    const pa = build(c, { availableDays: A }), pb = build(c, { availableDays: B }), pc = build(c, { availableDays: C });
    const now = build(c, { availableDays: C, availableDaysBefore: [{ beforeIso: M2, days: B }, { beforeIso: M1, days: A }] });
    strip(now).forEach((w, i) => {
      const m = mondayOf(w.startDateIso);
      const want = m < M1 ? pa : m < M2 ? pb : pc;
      assert.deepEqual(w, want.weeks[i], `${c.tag}: week of ${w.startDateIso}`);
    });
    n++;
  }
  assert.ok(n > 60, "too few plans");
});

test("no entry, an empty list, and entries wholly in the past of the plan are the plan it always was", () => {
  let k = 0;
  for (const c of cases()) {
    if (k++ % 97) continue;
    const base = plain(build(c, {}));
    for (const list of [[], [{ beforeIso: "2020-01-06", days: [0] }]]) {
      const p = plain(build(c, { availableDaysBefore: list }));
      delete (p.athlete as Athlete).availableDaysBefore;
      assert.deepEqual(p, base, c.tag);
    }
  }
});
