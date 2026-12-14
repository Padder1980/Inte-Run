import assert from "node:assert/strict";
import { test } from "node:test";
import type { Athlete, Goal, PlannedWeek } from "../src/domain/types.ts";
import { generatePlan } from "../src/plan/generate-plan.ts";
import { roadFor } from "../src/plan/road.ts";
import { runningDaysFor } from "../src/domain/running-days.ts";
import {
  availableDaysOf, availableDaysVerdict, dayLayoutFor, dayRel, longDayWithin,
  QUALITY_REL, EASY_REL, BEG_EASY_REL,
} from "../src/domain/available-days.ts";

/**
 * R9a (PLAN.md Track R, 2026-12-14) — PLANS THAT KEEP TO THE DAYS THE RUNNER TICKS (`Athlete.availableDays`), with no
 * screen yet. The one-off comparison of the whole matrix against the commit before ("0 of 14,140 differ") is recorded in
 * notes/plan-engine-models.md; these are the permanent guards:
 *  - no ticks, and all seven ticked, are the plan the engine always built;
 *  - NO RUN EXCEPT A RACE EVER LANDS ON AN UNTICKED WEEKDAY — checked in calendar dates, over every tick set;
 *  - with exactly N ticks (N = the plan's running days) every full week runs on exactly those weekdays;
 *  - the verdict table says what the ticks mean, and the layout spreads the hard days as far as they allow.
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

test("availableDaysOf: a sorted list of whole days 0–6, or null for any day", () => {
  const rows: Array<[unknown, number[] | null]> = [
    [undefined, null], [[], null], [DAYS7, null], [[6, 5, 4, 3, 2, 1, 0], null], ["0,1", null],
    [[3, 1, 1, 5], [1, 3, 5]], [[0, 7, -1, 2.5, "3", 6], [0, 6]], [[1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6]],
  ];
  for (const [raw, want] of rows) assert.deepEqual(availableDaysOf({ availableDays: raw as number[] }), want, JSON.stringify(raw));
});

test("BLOCKER: with no ticks the layout IS the engine's fixed steps from the long-run day (moved, not rewritten)", () => {
  for (const longRunDay of DAYS7) for (const n of [2, 3, 4, 5, 6, 7]) {
    for (const availableDays of [undefined, [], DAYS7]) {
      const l = dayLayoutFor({ longRunDay, availableDays }, n);
      assert.equal(l.any, true);
      assert.equal(l.runs, n);
      assert.equal(l.long, longRunDay);
      assert.deepEqual(l.quality, QUALITY_REL.map((r) => dayRel(longRunDay, r)));
      assert.deepEqual(l.easy, EASY_REL.map((r) => dayRel(longRunDay, r)));
      assert.deepEqual(l.begEasy, BEG_EASY_REL.map((r) => dayRel(longRunDay, r)));
    }
  }
});

test("BLOCKER: all seven ticked (or none) builds exactly the plan with no ticks — every track, B-race, road and youth", () => {
  let n = 0;
  for (const distance of ["5k", "10k", "half", "marathon"])
  for (const days of [3, 4, 5, 6, 7])
  for (const experience of ["recreational", "competitive", "beginner"] as const) {
    const longRunDay = (n++) % 7;
    const base = athlete({ daysPerWeek: days, experience, longRunDay, ...(n % 4 === 0 ? { age: 15 } : {}) });
    const goal = goalOf(distance);
    const opts: Record<string, unknown> = { startDateIso: START };
    if (distance === "half" || distance === "marathon") opts.secondaryRace = { distance: "10k", dateIso: "2026-12-19" };
    if (experience === "beginner" && n % 2 === 0) {
      const prop = roadFor({ ...base, returningFromInjury: true }, goal, START);
      if (prop) { base.returningFromInjury = true; opts.road = { stages: prop.stages, rampWeeks: prop.rampWeeks }; }
    }
    const want = plain(generatePlan(base, goal, opts));
    for (const availableDays of [DAYS7, [], [6, 5, 4, 3, 2, 1, 0, 3]]) {
      assert.deepEqual(plain(generatePlan({ ...base, availableDays }, goal, opts)), want,
        `${distance} ${days}d ${experience}: ticks ${JSON.stringify(availableDays)} changed the plan`);
    }
  }
});

test("BLOCKER: no run except a race ever lands on an unticked weekday — in calendar dates, over every tick set", () => {
  let plans = 0, runs = 0;
  for (const c of cases()) {
    const p = generatePlan(c.ath, c.goal, c.opts);
    plans++;
    for (const { s, iso } of runsOf(p.weeks)) {
      runs++;
      if (s.type === "race" || s.easyRace) continue;   // a race keeps its own date (the goal race, a B-race)
      assert.ok(c.ticks.includes(dowOf(iso)), `${c.tag}: ${s.type} "${s.title}" on ${iso}, an unticked day`);
    }
    // And the week's strength never doubles up on one day (three ticks leave no easy day for the second session).
    for (const w of p.weeks) {
      const lifts = w.sessions.filter((s) => s.type === "strength").map((s) => s.dayOfWeek);
      assert.equal(new Set(lifts).size, lifts.length, `${c.tag}: week ${w.index} has two strength sessions on one day`);
    }
  }
  assert.ok(plans >= 4000 && runs > plans * 40, `the sweep ran ${plans} plans and ${runs} runs — too few to mean anything`);
});

test("BLOCKER: with exactly N ticks every full week runs on exactly those weekdays", () => {
  let weeks = 0;
  for (const c of cases()) {
    // N as the week's builder counts it: the race block of a road runs on the main track.
    const n = runningDaysFor(c.ath);
    if (c.ticks.length !== n || c.opts.road) continue;
    const p = generatePlan(c.ath, c.goal, c.opts);
    for (const w of p.weeks) {
      const full = w.startDateIso === mondayOf(w.startDateIso) && !w.secondaryRace && !w.sessions.some((s) => s.type === "race");
      if (!full) continue;
      weeks++;
      const used = [...new Set(w.sessions.filter((s) => RUN.has(s.type)).map((s) => s.dayOfWeek))].sort((a, b) => a - b);
      assert.deepEqual(used, c.ticks, `${c.tag}: week ${w.index} (${w.phase}) runs on ${used} — the ticks are ${c.ticks}`);
    }
  }
  assert.ok(weeks > 1000, `only ${weeks} full weeks were checked`);
});

test("the key session never jumps: a week with one hard session uses the layout's first hard day, every week", () => {
  // Four ticks for a four-day runner: one hard session outside the peak, two in it.
  const ath = athlete({ daysPerWeek: 4, longRunDay: 6, availableDays: [0, 2, 4, 6] });
  const p = generatePlan(ath, goalOf("half"), { startDateIso: "2026-11-02" });
  const l = dayLayoutFor(ath, 4);
  const hardDays = new Set<number>();
  for (const w of p.weeks) {
    const hard = w.sessions.filter((s) => s.type === "threshold" || s.type === "vo2" || s.type === "race-specific");
    if (hard.length === 1 && !w.sessions.some((s) => s.type === "race")) hardDays.add(hard[0]!.dayOfWeek);
  }
  assert.deepEqual([...hardDays], [l.quality[0]], "the week's one hard session moved between days");
  // Mon, Wed, Fri, Sun with a Sunday long run: the hard day furthest from it is Wednesday or Friday, never Monday.
  assert.ok(l.quality[0] === 2 || l.quality[0] === 4, `the hard day is ${l.quality[0]}, next to the long run`);
});

test("the long run goes on the chosen day when it is ticked, else the nearest ticked day (the day before wins a tie)", () => {
  assert.equal(longDayWithin(6, [1, 3, 6]), 6);
  assert.equal(longDayWithin(6, [0, 5]), 5);       // Sunday unticked: Saturday and Monday are as near — the day before
  assert.equal(longDayWithin(6, [0, 2]), 0);       // only Monday is one day away
  assert.equal(longDayWithin(2, [6]), 6);
  assert.equal(longDayWithin(4, null), 4);
});

test("the verdict table: what the ticks mean, and nothing for any day", () => {
  const v = (availableDays: number[] | undefined, n: number, longRunDay = 6, beginner = false) =>
    availableDaysVerdict({ availableDays, longRunDay }, n, beginner).issues.map((i) => i.code + ("days" in i ? ":" + i.days.join("") : ""));
  // Any day: no issues.
  assert.deepEqual(v(undefined, 5), []);
  assert.deepEqual(v(DAYS7, 5), []);
  // Well spaced: Tue, Thu, Sun for three days — nothing to say.
  assert.deepEqual(v([1, 3, 6], 3), []);
  // Too few: three ticks for five days.
  assert.deepEqual(v([1, 3, 6], 5), ["too-few"]);
  // The long-run day not ticked.
  assert.deepEqual(v([1, 3, 5], 3), ["long-day-unticked"]);
  // Wed, Sat, Sun for a beginner: the week's hard run goes on Wednesday, so only Saturday–Sunday has no rest between.
  assert.deepEqual(v([2, 5, 6], 3, 6, true), ["no-rest-between:56"]);
  // Sat, Sun, Mon: every other day touches the long run, so the hard run sits next to it — said, not hidden.
  assert.deepEqual(v([0, 5, 6], 3, 6, true), ["hard-back-to-back:56", "no-rest-between:06"]);
  // No rest between easy runs: four days in a row, long on Sunday.
  const four = v([3, 4, 5, 6], 4);
  assert.ok(four.includes("hard-back-to-back:56") || four.some((x) => x.startsWith("no-rest-between")), four.join());
  assert.ok(!availableDaysVerdict({ availableDays: [3, 4, 5, 6], longRunDay: 6 }, 4).ok);
  // The verdict reads the layout the engine builds, not a second copy of it.
  const ath = { availableDays: [0, 2, 4, 6], longRunDay: 6 };
  assert.deepEqual(availableDaysVerdict(ath, 4).layout, dayLayoutFor(ath, 4));
});

test("the hard days are as far apart as the ticks allow, on every tick set and long-run day", () => {
  const gap = (a: number, b: number) => { const d = Math.abs(a - b) % 7; return Math.min(d, 7 - d); };
  for (const ticks of TICK_SETS) for (const longRunDay of DAYS7) for (const n of [3, 4, 5, 6]) {
    const l = dayLayoutFor({ availableDays: ticks, longRunDay }, n);
    const used = [l.long, ...l.quality, ...l.easy];
    assert.equal(new Set(used).size, used.length, "a day used twice");
    assert.equal(used.length, Math.min(n, ticks.length), "not one run per day for each run");
    assert.ok(used.every((d) => ticks.includes(d)), "an unticked day in the layout");
    const hard = [l.long, ...l.quality];
    const got = Math.min(7, ...hard.flatMap((a, i) => hard.slice(i + 1).map((b) => gap(a, b))));
    // Brute force: the best smallest gap any choice of hard days from these ticks could have.
    const others = ticks.filter((d) => d !== l.long);
    let best = 0;
    const pick = (from: number[], k: number, acc: number[]) => {
      if (acc.length === k) { const h = [l.long, ...acc]; best = Math.max(best, Math.min(7, ...h.flatMap((a, i) => h.slice(i + 1).map((b) => gap(a, b))))); return; }
      from.forEach((d, i) => pick(from.slice(i + 1), k, [...acc, d]));
    };
    pick(others, l.quality.length, []);
    assert.equal(got, best, `ticks ${ticks}, long ${longRunDay}, ${n} runs: hard days ${hard} are closer than they need be`);
    const b = l.begEasy;
    assert.equal(new Set([l.long, ...b]).size, b.length + 1);
    assert.ok(b.every((d) => ticks.includes(d)));
  }
});
