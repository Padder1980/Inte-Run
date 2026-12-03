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
import { generatePlan, secondaryRaceWindow } from "../src/plan/generate-plan.ts";
import { roadFor } from "../src/plan/road.ts";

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
