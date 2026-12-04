// 2026-12-03 — A SMALLER RACE ON A ROAD GOES WHERE THE APP SAID IT WOULD (the owner: "the park run doesn't show up in the
// plan after I've added it … the Saturday just said rest").
//
// What broke: a road (B14 — Rebuild / Base stages, then the race block) handed its B-race to the RACE BLOCK only, and the
// race block's window is its own (from ITS week 2). The app reads the window off the whole road (bRaceWindow →
// secondaryRaceWindow over RAW.weeks), so it offered every Base Saturday, saved the race and said "is in your plan" — and
// the engine dropped it without a word. Measured before the fix: 520 of 1,176 Saturdays offered across such roads.
//
// Guarded here, on the real engine:
//   * every day the window offers on a road IS placed: one race on that day, the B7 fortnight around it;
//   * nothing else on the road moves;
//   * the window never opens in a walk-run or Rebuild week (getting started and coming back: easy running only, and no
//     parkrun test either — blockTestsFor), so those days are not offered rather than offered and dropped;
//   * the owner's own case, by name.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Athlete, Goal, PlannedWeek, Session } from "../src/domain/types.ts";
import { easyRaceDays, generatePlan, secondaryRaceWindow } from "../src/plan/generate-plan.ts";
import { PARKRUN_MIN_LONGEST_KM } from "../src/plan/checkpoint.ts";
import { sessionVolumeMeters } from "../src/domain/steps.ts";
import { RACE_DISTANCES_M } from "../src/domain/units.ts";
import { roadFor } from "../src/plan/road.ts";
import { buildPlanSummary } from "../src/view/plan-summary.ts";
import { easeWeek } from "../src/adapt/missed-sessions.ts";

const START = "2026-11-23"; // a Monday
const add = (iso: string, d: number) => {
  const t = new Date(iso + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + d);
  return t.toISOString().slice(0, 10);
};
const dow = (iso: string) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;
const mondayOf = (iso: string) => add(iso, -dow(iso));
const TT: Record<string, number> = { "10k": 2900, half: 6300, marathon: 13800 };
const byDate = (weeks: PlannedWeek[]) => weeks.flatMap((w) =>
  w.sessions.map((s) => ({ iso: add(mondayOf(w.startDateIso), s.dayOfWeek), s, w })));
const isHard = (s: Session) => s.intensity === "hard" || s.type === "threshold" || s.type === "race-specific";
const adjacentHard = (weeks: PlannedWeek[]) => {
  const hard = new Set(byDate(weeks).filter((x) => isHard(x.s)).map((x) => x.iso));
  return [...hard].filter((iso) => hard.has(add(iso, 1))).map((iso) => iso + "+" + add(iso, 1));
};

type Who = { who: string; a: Athlete; g: Goal; opts: Parameters<typeof generatePlan>[2] };
/** Every kind of road roadFor lays: regular runners (no mileage, some, plenty), a break, an injury, the habit-builder,
 *  walk-run — over three distances, two day counts and two runways. */
function* roads(): Generator<Who> {
  const kinds: Array<{ k: string; a: Partial<Athlete> }> = [
    { k: "regular", a: {} }, { k: "regular/20km", a: { weeklyVolumeKmCurrent: 20 } }, { k: "regular/40km", a: { weeklyVolumeKmCurrent: 40 } },
    { k: "break", a: { returningFromBreak: true } }, { k: "injury", a: { returningFromInjury: true } },
    { k: "beginner", a: { experience: "beginner" } }, { k: "walkrun", a: { experience: "beginner", runWalk: true } },
  ];
  for (const { k, a: over } of kinds) for (const dist of ["10k", "half", "marathon"]) for (const days of [3, 5]) for (const wk of [16, 30]) {
    const a = { daysPerWeek: days, recent: { distanceMeters: 5000, timeSeconds: 1650 }, experience: "recreational", includeStrength: true,
      returningFromInjury: false, returningFromBreak: false, runWalk: false, longRunDay: 6, ...over } as Athlete;
    const g = { distance: dist, targetTimeSeconds: TT[dist]!, raceDateIso: add(START, wk * 7 - 1) } as Goal;
    const prop = roadFor(a, g, START);
    if (!prop) continue;
    yield { who: `${k}/${dist}/${days}d/${wk}w`, a, g,
      opts: { startDateIso: START, road: { stages: prop.stages, rampWeeks: prop.rampWeeks, destWeeks: prop.destWeeks } } };
  }
}
/** The Saturdays a window offers, and its first and last day. */
const offered = (win: { fromIso: string; toIso: string }) => {
  const days = new Set([win.fromIso, win.toIso]);
  for (let d = add(mondayOf(win.fromIso), 5); d <= win.toIso; d = add(d, 7)) if (d >= win.fromIso) days.add(d);
  return [...days].sort();
};

test("BLOCKER: every day the window offers on a road is placed — one race on that day, the fortnight around it, and nothing else moves", () => {
  let roadsSeen = 0, placed = 0, inBase = 0;
  for (const { who, a, g, opts } of roads()) {
    const base = generatePlan(a, g, opts);
    const win = secondaryRaceWindow(base.weeks, g);
    if (!win) continue;
    roadsSeen++;
    const had = new Set(adjacentHard(base.weeks));
    // A 5K — a parkrun — on every Saturday (the engine also knows a mile, which the app never offers); the B7 tests hold
    // every distance to the shape.
    assert.ok(win.distances.includes("5k"), who + ": a road to a " + g.distance + " has no room for a 5K");
    for (const day of offered(win)) for (const distance of ["5k" as const]) {
      const p = generatePlan(a, g, { ...opts, secondaryRace: { distance, dateIso: day } });
      const at = `${who} B ${distance} ${day}`;
      const days = byDate(p.weeks);
      const on = (iso: string) => days.filter((x) => x.iso === iso).map((x) => x.s);
      const race = on(day).filter((s) => s.type === "race");
      assert.equal(race.length, 1, at + ": the day the app offered holds no race (" + on(day).map((s) => s.type).join(",") + ")");
      const rw = p.weeks.find((w) => mondayOf(w.startDateIso) === mondayOf(day))!;
      assert.equal(rw.secondaryRace?.role, "race", at + ": race week is not marked");
      if (rw.stage === "base") inBase++;
      assert.ok(on(add(day, 1)).every((s) => s.type === "rest"), at + ": the day after the race is not rest");
      const jog = on(add(day, 2));
      assert.ok(jog.length === 1 && jog[0]!.type === "recovery", at + ": two days after the race is not a recovery jog");
      assert.ok(!on(add(day, -1)).some((s) => ["threshold", "vo2", "race-specific", "long", "strength"].includes(s.type)),
        at + ": something hard the day before the race");
      assert.deepEqual(adjacentHard(p.weeks).filter((x) => !had.has(x)), [], at + ": hard days placed side by side");
      // Nothing else on the road moves: every week that is not the week before, race week, or the week holding the two
      // days after, is byte for byte the road without the race.
      const keep = new Set([mondayOf(add(day, 1)), mondayOf(add(day, 2))]);
      assert.equal(p.weeks.length, base.weeks.length, at + ": the road changed length");
      p.weeks.forEach((w, i) => {
        if (w.secondaryRace || keep.has(mondayOf(w.startDateIso))) return;
        assert.equal(JSON.stringify(w), JSON.stringify(base.weeks[i]), at + ": week " + w.index + " changed, far from the race");
      });
      placed++;
    }
  }
  // The sweep reaches what it is for: many roads, and races placed in Base weeks (the owner's case), not only in race blocks.
  assert.ok(roadsSeen >= 70, "only " + roadsSeen + " roads with a window");
  assert.ok(inBase >= 450, "only " + inBase + " races placed in a Base week — the case that broke is not being reached");
  assert.ok(placed >= 1200, "only " + placed + " races placed");
});

test("BLOCKER: the window never opens in a walk-run or Rebuild week — those days are not offered, rather than offered and dropped", () => {
  let afterRebuild = 0;
  for (const { who, a, g, opts } of roads()) {
    const base = generatePlan(a, g, opts);
    const win = secondaryRaceWindow(base.weeks, g);
    if (!win) continue;
    for (const w of base.weeks) {
      const mon = mondayOf(w.startDateIso);
      if (!(win.fromIso <= add(mon, 6) && mon <= win.toIso)) continue;
      assert.ok(!["walkrun1", "walkrun2", "rebuild"].includes(w.stage ?? ""), who + ": the window reaches into a " + w.stage + " week (" + mon + ")");
    }
    // ...and it opens on the first week after them, not later.
    const first = base.weeks.findIndex((w, i) => i >= 1 && !["walkrun1", "walkrun2", "rebuild"].includes(w.stage ?? ""));
    assert.equal(win.fromIso, mondayOf(base.weeks[first]!.startDateIso), who + ": the window opens late");
    if (first > 1) afterRebuild++;
  }
  assert.ok(afterRebuild >= 40, "only " + afterRebuild + " roads begin with Rebuild or walk-run — the rule is not being reached");
});

test("BLOCKER: the owner's case — a parkrun on a Base Saturday, 12 December, is a race on the Saturday, not a rest day", () => {
  // A regular runner's half, four months out, whose road opens with Base: what his plan looked like on 3 December 2026.
  const a = { daysPerWeek: 4, recent: { distanceMeters: 5000, timeSeconds: 1650 }, experience: "recreational", includeStrength: true,
    returningFromInjury: false, returningFromBreak: false, runWalk: false, longRunDay: 6 } as Athlete;
  const g = { distance: "half", targetTimeSeconds: 6300, raceDateIso: "2027-04-11" } as Goal;
  const prop = roadFor(a, g, START)!;
  assert.equal(prop.stages[0]!.kind, "base", "this road no longer opens with Base — pick another case");
  const opts = { startDateIso: START, road: { stages: prop.stages, rampWeeks: prop.rampWeeks, destWeeks: prop.destWeeks } };
  const win = secondaryRaceWindow(generatePlan(a, g, opts).weeks, g)!;
  assert.ok(win.fromIso <= "2026-12-12" && "2026-12-12" <= win.toIso && win.distances.includes("5k"), "12 December is not offered");
  const p = generatePlan(a, g, { ...opts, secondaryRace: { distance: "5k", dateIso: "2026-12-12" } });
  const sat = byDate(p.weeks).filter((x) => x.iso === "2026-12-12");
  assert.equal(sat[0]?.w.stage, "base");
  assert.deepEqual(sat.map((x) => x.s.type), ["race"], "Saturday 12 December is not the parkrun");
  assert.equal(sat[0]!.s.title, "5K race");
});

/* ── 2026-12-04 — AN EASY PARKRUN IN REBUILD (his ruling: "allow an easy parkrun in Rebuild weeks") ──────────────────── */

const RUNS = (w: PlannedWeek) => w.sessions.filter((s) => sessionVolumeMeters(s) > 0);
const easyCases = () => [...roads()].map((r) => ({ ...r, base: generatePlan(r.a, r.g, r.opts) }));

test("BLOCKER: every day easyRaceDays offers is an easy 5K on that day — never raced, the week no bigger in runs, the long run still longest, nothing else moves", () => {
  let offered = 0, viaLong = 0, viaReplace = 0, viaSwap = 0, roadsWithDays = 0;
  for (const { who, a, g, opts, base } of easyCases()) {
    const days = easyRaceDays(base.weeks, g);
    if (days.length) roadsWithDays++;
    for (const day of days) {
      const at = `${who} easy 5K ${day}`;
      const bw = base.weeks.find((w) => mondayOf(w.startDateIso) === mondayOf(day))!;
      // Only in Rebuild, never in the plan's first week.
      assert.equal(bw.stage, "rebuild", at + ": offered outside Rebuild");
      assert.ok(bw.index > 1, at + ": offered in the plan's first week");
      // The longest run in the 30 days before it is at least about 4.5 km (PARKRUN_MIN_LONGEST_KM).
      const before = byDate(base.weeks).filter((x) => x.iso >= add(day, -30) && x.iso < day).map((x) => sessionVolumeMeters(x.s));
      assert.ok(Math.max(0, ...before) >= PARKRUN_MIN_LONGEST_KM * 1000, at + ": the runs before it are shorter than " + PARKRUN_MIN_LONGEST_KM + " km");
      const p = generatePlan(a, g, { ...opts, secondaryRace: { distance: "5k", dateIso: day } });
      const w = p.weeks.find((x) => mondayOf(x.startDateIso) === mondayOf(day))!;
      const on = byDate(p.weeks).filter((x) => x.iso === day).map((x) => x.s);
      const mine = on.filter((s) => s.easyRace);
      assert.equal(mine.length, 1, at + ": not one easy 5K on the day");
      const s = mine[0]!;
      assert.equal(w.secondaryRace?.role, "easy", at + ": the week is not marked easy");
      assert.ok(!p.weeks.some((x) => x.sessions.some((y) => y.type === "race") !== base.weeks[p.weeks.indexOf(x)]!.sessions.some((y) => y.type === "race")),
        at + ": a race session appeared or went");
      assert.ok(!on.some((x) => x.type === "rest"), at + ": the day is still a rest day too");
      if (s.type === "long") {
        viaLong++;
        const was = bw.sessions.find((x) => x.id === s.id)!;
        assert.equal(JSON.stringify(s.steps), JSON.stringify(was.steps), at + ": the long run it is run inside changed");
        assert.match(s.title, /^Long run with a 5K inside it$/);
      } else {
        assert.equal(s.type, "easy", at + ": not an easy run");
        assert.equal(sessionVolumeMeters(s), 5000, at + ": not 5 km");
        assert.equal(s.estimatedDistanceMeters, 5000, at + ": the card does not say 5 km");
        assert.deepEqual(s.steps.map((st) => [st.kind, st.distanceMeters]), [["steady", 5000]], at + ": its step is not 5 km");
        assert.equal(s.intensity, "easy");
        assert.equal(s.title, "5K at an easy pace");
        if (bw.sessions.some((x) => x.dayOfWeek === dow(day) && sessionVolumeMeters(x) > 0)) viaReplace++; else viaSwap++;
      }
      assert.match(s.description, /not raced/);
      // The week keeps its number of runs, and its long run is still its longest run.
      assert.equal(RUNS(w).length, RUNS(bw).length, at + ": the week has a different number of runs");
      const long = w.sessions.find((x) => x.type === "long");
      if (long) assert.ok(RUNS(w).every((x) => sessionVolumeMeters(x) <= sessionVolumeMeters(long)), at + ": the long run is no longer the longest");
      assert.ok(!w.sessions.some(isHard) || bw.sessions.some(isHard), at + ": something hard appeared in Rebuild");
      // Seven days, each with something on it.
      for (let d = 0; d < 7; d++) assert.ok(w.sessions.some((x) => x.dayOfWeek === d), at + ": day " + d + " is empty");
      // Nothing else moves.
      assert.equal(p.weeks.length, base.weeks.length);
      p.weeks.forEach((x, i) => {
        if (x === w) return;
        assert.equal(JSON.stringify(x), JSON.stringify(base.weeks[i]), at + ": week " + x.index + " changed");
      });
      offered++;
    }
  }
  // The sweep reaches all three ways in, on many roads.
  // Measured 2026-12-04: 24 roads (every break and injury road; a beginner's Rebuild long run is under 5 km, so the 5K
  // would be its longest run and none is offered), 448 days — 64 inside the long run, 192 in an easy run's place, 192 swapped.
  assert.ok(roadsWithDays >= 20, "only " + roadsWithDays + " roads offer an easy 5K");
  assert.ok(offered >= 400, "only " + offered + " days");
  assert.ok(viaLong >= 50 && viaReplace >= 50 && viaSwap >= 50, `long ${viaLong}, replace ${viaReplace}, swap ${viaSwap}: a way in is not reached`);
});

test("BLOCKER: a 5K on a day easyRaceDays does not offer — walk-run, the first week, runs too short, any other distance — changes nothing", () => {
  let tried = 0, walkrun = 0, short = 0;
  for (const { who, a, g, opts, base } of easyCases()) {
    const days = new Set(easyRaceDays(base.weeks, g));
    const win = secondaryRaceWindow(base.weeks, g);
    const before = JSON.stringify(base.weeks);
    for (const w of base.weeks) {
      if (!w.stage || w.stage === "race" || w.stage === "base") continue;
      for (let d = 0; d < 7; d += 2) {
        const day = add(mondayOf(w.startDateIso), d);
        if (days.has(day) || (win && day >= win.fromIso && day <= win.toIso)) continue;
        const p = generatePlan(a, g, { ...opts, secondaryRace: { distance: "5k", dateIso: day } });
        assert.equal(JSON.stringify(p.weeks), before, `${who}: a 5K on ${day} (${w.stage}) changed the plan`);
        tried++;
        if (w.stage !== "rebuild") walkrun++;
        else if (w.index > 1) short++;
      }
    }
    // Any other distance on an offered day: nothing (a 10K in Rebuild is still a race, and Rebuild has none).
    for (const day of [...days].slice(0, 2)) {
      if (!(RACE_DISTANCES_M["10k"] < RACE_DISTANCES_M[g.distance])) continue;
      const p = generatePlan(a, g, { ...opts, secondaryRace: { distance: "10k", dateIso: day } });
      assert.equal(JSON.stringify(p.weeks), before, `${who}: a 10K on ${day} changed the plan`);
    }
  }
  assert.ok(walkrun >= 20, "only " + walkrun + " walk-run days tried");
  assert.ok(short >= 20, "only " + short + " Rebuild days refused for runs too short — the gate is not being reached");
  assert.ok(tried >= 200, "only " + tried + " days tried");
});

test("BLOCKER: his case — coming back from a break, a parkrun on Saturday 12 December, in Rebuild, goes in as an easy 5K", () => {
  const a = { daysPerWeek: 4, recent: { distanceMeters: 5000, timeSeconds: 1650 }, experience: "recreational", includeStrength: true,
    returningFromInjury: false, returningFromBreak: true, runWalk: false, longRunDay: 6, weeklyVolumeKmCurrent: 20 } as Athlete;
  const g = { distance: "half", targetTimeSeconds: 6300, raceDateIso: "2027-04-11" } as Goal;
  const prop = roadFor(a, g, START)!;
  assert.equal(prop.stages[0]!.kind, "rebuild", "this road no longer opens with Rebuild — pick another case");
  const opts = { startDateIso: START, road: { stages: prop.stages, rampWeeks: prop.rampWeeks, destWeeks: prop.destWeeks } };
  const base = generatePlan(a, g, opts);
  assert.ok(secondaryRaceWindow(base.weeks, g)!.fromIso > "2026-12-12", "12 December is a race day here, not Rebuild");
  assert.ok(easyRaceDays(base.weeks, g).includes("2026-12-12"), "12 December is not offered as an easy 5K");
  const p = generatePlan(a, g, { ...opts, secondaryRace: { distance: "5k", dateIso: "2026-12-12" } });
  const sat = byDate(p.weeks).filter((x) => x.iso === "2026-12-12");
  assert.equal(sat[0]?.w.stage, "rebuild");
  assert.deepEqual(sat.map((x) => [x.s.type, x.s.title, !!x.s.easyRace]), [["easy", "5K at an easy pace", true]]);
  // Exactly 5 km at any pace (built from minutes it landed on 4.9 km at some): three runners, quick to slow.
  for (const t of [1200, 1650, 2400]) {
    const at = { ...a, recent: { distanceMeters: 5000, timeSeconds: t } } as Athlete;
    const q = generatePlan(at, g, { ...opts, secondaryRace: { distance: "5k", dateIso: "2026-12-12" } });
    const s = byDate(q.weeks).find((x) => x.iso === "2026-12-12" && x.s.easyRace)?.s;
    assert.ok(s, "no easy 5K for a " + t + " s 5K runner");
    if (s!.type === "easy") assert.deepEqual([s!.estimatedDistanceMeters, s!.trainingDistanceMeters, s!.steps.map((x) => x.distanceMeters)], [5000, 5000, [5000]], t + " s: not 5 km");
  }
  // The summary the plan screens draw from carries the mark too (the app finds the parkrun by it, to show its name).
  const sum = buildPlanSummary(a, g, { ...opts, secondaryRace: { distance: "5k", dateIso: "2026-12-12" } });
  const sw = sum.weeks.find((w) => mondayOf(w.startIso) === "2026-12-07")!;
  assert.deepEqual(sw.sessions.filter((s) => s.easyRace).map((s) => s.dayIndex), [5], "the summary does not mark the parkrun");
  assert.equal(sw.secondaryRace?.role, "easy");
});

test("BLOCKER: the two rules no sample road reaches on its own — the 30-day rule and Rebuild only — each refuses a day by itself", () => {
  // On every road above, a week whose long run reaches 5 km also follows runs of 4.5 km or more, and walk-run weeks never
  // have a 5 km long run: so neither rule is what refuses a day there. Here each is made the only thing standing.
  let checked = 0;
  for (const { who, g, base } of easyCases()) {
    const days = easyRaceDays(base.weeks, g);
    if (!days.length) continue;
    const day = days.find((d) => {
      const w = base.weeks.find((x) => mondayOf(x.startDateIso) === mondayOf(d))!;
      const long = w.sessions.find((s) => s.type === "long");
      return long && add(mondayOf(d), long.dayOfWeek) >= d;
    });
    if (!day) continue;
    // 1. Every run in the 30 days before the day cut to 4 km (the week's long run, on or after the day, untouched).
    const short = JSON.parse(JSON.stringify(base.weeks)) as PlannedWeek[];
    for (const x of byDate(short)) {
      if (x.iso >= add(day, -30) && x.iso < day && sessionVolumeMeters(x.s) > 4000) { x.s.trainingDistanceMeters = 4000; x.s.estimatedDistanceMeters = 4000; }
    }
    // byDate copies nothing: it points into `short`, so the cut is in those weeks.
    assert.ok(!easyRaceDays(short, g).includes(day), who + ": " + day + " offered after runs of only 4 km");
    // 2. The same weeks called walk-run instead of Rebuild.
    const walk = JSON.parse(JSON.stringify(base.weeks)) as PlannedWeek[];
    for (const w of walk) if (w.stage === "rebuild") w.stage = "walkrun2";
    assert.deepEqual(easyRaceDays(walk, g), [], who + ": a walk-run week offers an easy 5K");
    checked++;
  }
  assert.ok(checked >= 20, "only " + checked + " roads checked");
});

test("BLOCKER: an easier week keeps the easy 5K whole — a parkrun is 5 km however easy the week — and the long run still longest", () => {
  let eased = 0;
  for (const { who, a, g, opts, base } of easyCases()) {
    for (const day of easyRaceDays(base.weeks, g).filter((d) => dow(d) === 5)) {
      const p = generatePlan(a, g, { ...opts, secondaryRace: { distance: "5k", dateIso: day } });
      const w = p.weeks.find((x) => x.secondaryRace?.role === "easy")!;
      const r = easeWeek(w, "chosen");
      const mine = w.sessions.find((s) => s.easyRace)!;
      const after = r.week.sessions.find((s) => s.id === mine.id);
      assert.equal(JSON.stringify(after), JSON.stringify(mine), who + " " + day + ": an easier week changed the parkrun");
      const long = r.week.sessions.find((s) => s.type === "long");
      if (long) assert.ok(r.week.sessions.every((s) => sessionVolumeMeters(s) <= sessionVolumeMeters(long)), who + " " + day + ": the long run is not the longest");
      if (r.triggered) { assert.ok(r.changes.includes("Kept your 5K as it is, at an easy pace."), who + ": not said"); eased++; }
    }
  }
  assert.ok(eased >= 30, "only " + eased + " easier weeks");
});
