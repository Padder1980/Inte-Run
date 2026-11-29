// pc-beginner-5k-road (the owner, 2026-11-29: "Build the beginner 5K road fix") — A RUN-WALK RUNNER'S ROAD TO A 5K.
// Before: Walk-run 1 → Walk-run 2 → Rebuild 4 → Base 5 → a 12-week race block — 30 weeks for somebody just getting started,
// whose 5K block grew the long run to 90 minutes. Now: walk-run → only the Base the step rule needs → the 5K's own five-week
// block, which grows the run to about 5 km and ends with the race. These guard the engine half, over the real engine, with
// the runner the app makes ("Just getting started": the seeded 45:00 5 km, a finish goal with the derived target).
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import type { Athlete, Goal, PlannedWeek, Session } from "../src/domain/types.ts";
import { generatePlan, roadFoundationNeed, type RoadStage } from "../src/plan/generate-plan.ts";
import { FOUNDATION_MAX_WEEKS, roadFor, WALKRUN_5K_RACE_WEEKS, WALKRUN_WEEKS } from "../src/plan/road.ts";
import { RACE_BLOCK_WEEKS } from "../src/plan/periodization.ts";
import { deriveGoalTimeSeconds } from "../src/science/paces.ts";

// The engine's own long-run step limit — not exported, so read from its source rather than restated here.
const ENGINE = readFileSync(new URL("../src/plan/generate-plan.ts", import.meta.url), "utf8");
const LIMIT = Number(/\nconst LONG_LIFT_STEP_MAX = ([\d.]+);/.exec(ENGINE)?.[1]);
assert.ok(LIMIT > 1 && LIMIT < 1.2, "LONG_LIFT_STEP_MAX not found in src/plan/generate-plan.ts");

const WR = WALKRUN_WEEKS.walkrun1 + WALKRUN_WEEKS.walkrun2;
const add = (iso: string, d: number) => {
  const t = new Date(iso + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + d);
  return t.toISOString().slice(0, 10);
};
/** The athlete applyProfile makes for "Just getting started": the seeded 45:00 5 km (draftFromForm), run-walk. */
function newbie(o: Partial<Athlete> = {}): Athlete {
  return { daysPerWeek: 3, recent: { distanceMeters: 5000, timeSeconds: 2700 }, experience: "beginner", runWalk: true,
    includeStrength: true, returningFromInjury: false, returningFromBreak: false, longRunDay: 6, age: 41, ...o } as Athlete;
}
/** A finish goal, as the wizard saves one: no time typed, the engine's own target (derivedGoalS). */
function goalOn(a: Athlete, dist: Goal["distance"], raceIso: string, start: string): Goal {
  const targetTimeSeconds = deriveGoalTimeSeconds({ distanceMeters: 5000, timeSeconds: a.recent!.timeSeconds }, dist, { weeklyKm: undefined });
  return { distance: dist, targetTimeSeconds, raceDateIso: raceIso, startDateIso: start } as Goal;
}
/** The race on the Saturday of the earliest week the whole road fits — the date plan setup suggests. */
function earliest(a: Athlete, start: string, extraWeeks = 0): Goal {
  const far = roadFor(a, goalOn(a, "5k", add(start, 60 * 7), start), start)!;
  return goalOn(a, "5k", add(far.fullFitsRaceMondayIso, 7 * extraWeeks + 5), start);
}
/** The road as the app stores it (roadFromProposal: stages, rampWeeks, destWeeks) and the plan the engine builds from it. */
function laid(a: Athlete, g: Goal, start: string) {
  const prop = roadFor(a, g, start)!;
  const plan = generatePlan(a, g, { startDateIso: start, road: { stages: prop.stages, rampWeeks: prop.rampWeeks,
    ...(prop.destWeeks ? { destWeeks: prop.destWeeks } : {}) } });
  return { prop, plan };
}
const kinds = (stages: RoadStage[]) => stages.map((s) => s.kind + s.weeks).join(" ");
const runMin = (s: Session) => (s.steps ?? []).filter((st) => st.kind === "rep").reduce((m, st) => m + (st.durationSeconds ?? 0) / 60, 0);
const isWalkRun = (w: PlannedWeek) => w.stage === "walkrun1" || w.stage === "walkrun2";
const isRaceWeek = (w: PlannedWeek) => w.sessions.some((s) => s.type === "race");
/** A week's long run in delivered minutes: on a walk-run week, the most running without the walks in one session. */
function longMin(w: PlannedWeek): number {
  if (isWalkRun(w)) return Math.round(Math.max(0, ...w.sessions.map(runMin)));
  const l = w.sessions.find((s) => s.type === "long");
  return l ? Math.round(l.estimatedDurationSeconds / 60) : 0;
}
/**
 * Every step of the long run from Walk-run 2's last week (its 30 minutes) to the week before race week, each FULL week
 * against the last FULL week before it. ⚠️ A LIGHTER WEEK IS NEVER WHAT A STEP IS MEASURED FROM: the week after one is a
 * step from the week before it (the engine's own rule — enforceLongRunIsLongest), not a climb out of the lighter week.
 */
function longSteps(weeks: PlannedWeek[]) {
  const from = weeks.findIndex((w) => !isWalkRun(w)) - 1;
  const out: Array<{ week: number; from: number; to: number }> = [];
  let last = 0;
  weeks.forEach((w, i) => {
    if (i < from || isRaceWeek(w)) return;
    const L = longMin(w);
    if (!w.isDeload && last > 0 && L > 0) out.push({ week: i + 1, from: last, to: L });
    if (!w.isDeload && L > 0) last = L;
  });
  return out;
}
const within = (s: { from: number; to: number }) => s.to <= Math.floor(s.from * LIMIT);

test("BLOCKER: the owner's case — walk-run, nine weeks of Base, a five-week 5K block: 23 weeks, the race from Mon 3 May 2027", () => {
  // "Just getting started", a 5K to finish, 3 runs a week, 41, starting Mon 30 Nov 2026 (measured before: 30 weeks, from 21 Jun).
  const a = newbie();
  const g = earliest(a, "2026-11-30");
  const { prop, plan } = laid(a, g, "2026-11-30");
  assert.equal(prop.fullFitsRaceMondayIso, "2027-05-03");
  assert.equal(kinds(prop.stages), "walkrun15 walkrun24 base4 base5 race5");
  assert.equal(prop.shortWeeks, 0);
  assert.equal(prop.destWeeks, WALKRUN_5K_RACE_WEEKS, "the foundation is aimed at the block it joins, and that is stored");
  assert.equal(prop.rampWeeks, 9);
  assert.equal(prop.fullRaceWeeks, WALKRUN_5K_RACE_WEEKS);
  assert.equal(plan.weeks.length, 23);
  assert.equal(plan.notes[0], "Your road to race day: 5 weeks Walk-run 1 → 4 weeks Walk-run 2 → 9 weeks Base → 5 weeks race block.");
  assert.ok(isRaceWeek(plan.weeks[22]!), "the road ends with the 5K");
  assert.ok(plan.weeks.every((w) => w.stage !== "rebuild"), "no Rebuild: they arrive running 30 minutes without stopping");
});

test("BLOCKER: every long-run step from Walk-run 2's 30 minutes to race week is inside the engine's limit — from the last FULL week", () => {
  let n = 0;
  for (const days of [2, 3, 4]) for (const secs of [2700, 2400]) for (const start of ["2026-11-30", "2026-12-02", "2027-03-15", "2027-06-06"])
  for (const extra of [0, 1, 2, 5, 11, 20]) {
    const a = newbie({ daysPerWeek: days, recent: { distanceMeters: 5000, timeSeconds: secs } });
    const { prop, plan } = laid(a, earliest(a, start, extra), start);
    const who = `${days}d ${secs}s ${start} +${extra}w (${kinds(prop.stages)})`;
    assert.equal(prop.shortWeeks, 0, who);
    // Out of walk-run: its 30 minutes without stopping, then Base's first long run no more than one step above it.
    const i = plan.weeks.findIndex((w) => !isWalkRun(w));
    assert.equal(longMin(plan.weeks[i - 1]!), 30, who);
    assert.equal(plan.weeks[i]!.stage, "base", who);
    for (const s of longSteps(plan.weeks)) {
      assert.ok(within(s), `${who}: week ${s.week}'s long run ${s.from} → ${s.to} minutes (${(s.to / s.from).toFixed(3)}x, limit ${LIMIT})`);
      n++;
    }
  }
  assert.ok(n > 1500, `only ${n} steps measured`);
  // ⚠️ THE MEASURE IS THE POINT: measured from the lighter week instead, the week after it would be a jump — so a guard that
  // compared each week with the one before would fail on a road that is fine, and one that skipped those weeks would miss
  // a real jump. The owner's road has lighter weeks in Base, and each is followed by a step from the full week before it.
  const { plan } = laid(newbie(), earliest(newbie(), "2026-11-30"), "2026-11-30");
  const lighter = plan.weeks.map((w, i) => (w.isDeload && w.stage === "base" ? i : -1)).filter((i) => i >= 0);
  assert.ok(lighter.length >= 2, "the owner's Base has its lighter weeks");
  for (const d of lighter) {
    const before = longMin(plan.weeks[d - 1]!), light = longMin(plan.weeks[d]!), after = longMin(plan.weeks[d + 1]!);
    assert.ok(light < before, `week ${d + 1} is lighter`);
    assert.ok(after > Math.floor(light * LIMIT), `week ${d + 2}: ${light} → ${after} is a jump only from the lighter week`);
    assert.ok(after <= Math.floor(before * LIMIT), `week ${d + 2}: ${before} → ${after} from the last full week`);
  }
});

test("the 5K block grows the run to about the race's own length, eases off, and ends with the race — never the 90-minute long run", () => {
  for (const days of [2, 3, 4]) for (const secs of [2700, 2400]) {
    const a = newbie({ daysPerWeek: days, recent: { distanceMeters: 5000, timeSeconds: secs } });
    const g = earliest(a, "2026-11-30");
    const { plan } = laid(a, g, "2026-11-30");
    const who = `${days}d ${secs}s`;
    const race = plan.weeks.filter((w) => w.stage === "race");
    assert.equal(race.length, WALKRUN_5K_RACE_WEEKS, who);
    const peak = Math.max(...race.map(longMin));
    // Before race day they have run without stopping for longer than the 5K will take them.
    assert.ok(peak >= g.targetTimeSeconds / 60, `${who}: the longest run, ${peak} minutes, is shorter than the race (${Math.round(g.targetTimeSeconds / 60)})`);
    assert.ok(Math.max(...race.map((w) => (w.sessions.find((s) => s.type === "long")?.estimatedDistanceMeters ?? 0) / 1000)) >= 4.8, who);
    // The week before race week is lighter than the peak; race week holds the race, on race day.
    assert.ok(longMin(race[race.length - 2]!) < peak, `${who}: no lighter week before race week`);
    const rs = race[race.length - 1]!.sessions.find((s) => s.type === "race");
    assert.ok(rs, `${who}: the road does not end with the 5K`);
    // The whole road's longest long run is an hour (it was 90 minutes on the book-length block).
    assert.ok(Math.max(...plan.weeks.map(longMin)) <= 60, `${who}: a long run over an hour`);
  }
});

test("BLOCKER: only the Base the step rule needs, measured against the block it joins — spare weeks join Base, then the block grows", () => {
  const a = newbie();
  const start = "2026-11-30";
  const need = roadFoundationNeed(a, earliest(a, start), {}, WALKRUN_5K_RACE_WEEKS).weeks;
  const full = WR + need + WALKRUN_5K_RACE_WEEKS;
  for (let runway = full; runway <= WR + FOUNDATION_MAX_WEEKS + RACE_BLOCK_WEEKS["5k"]; runway++) {
    const g = goalOn(a, "5k", add(start, (runway - 1) * 7 + 5), start);
    const prop = roadFor(a, g, start)!;
    const base = prop.stages.filter((s) => s.kind === "base").reduce((n, s) => n + s.weeks, 0);
    const race = prop.stages.filter((s) => s.kind === "race").reduce((n, s) => n + s.weeks, 0);
    const who = `${runway} weeks: ${kinds(prop.stages)}`;
    assert.equal(prop.needFoundationWeeks, WR + need, who);
    assert.equal(prop.stages.reduce((n, s) => n + s.weeks, 0), runway, `${who} — weeks before the road left empty`);
    assert.deepEqual(prop.stages.slice(0, 2).map((s) => s.kind + s.weeks), ["walkrun15", "walkrun24"], who);
    assert.ok(prop.stages.slice(2).every((s) => s.kind === "base" || s.kind === "race"), `${who}: only Base between walk-run and the race`);
    assert.ok(prop.stages.every((s) => s.kind !== "base" || s.weeks <= 6), `${who}: a Base block over six weeks`);
    // At the earliest date exactly the need, no more; then spare weeks join Base up to the most a road lays; then the block.
    assert.equal(base, Math.min(FOUNDATION_MAX_WEEKS, runway - WR - WALKRUN_5K_RACE_WEEKS), who);
    assert.equal(race, runway - WR - base, who);
    assert.ok(race >= WALKRUN_5K_RACE_WEEKS && race <= RACE_BLOCK_WEEKS["5k"], who);
    assert.equal(prop.destWeeks, race, `${who}: the foundation is aimed at the block as laid`);
    assert.equal(prop.rampWeeks, base, who);
    assert.equal(prop.shortWeeks, 0, who);
  }
  assert.equal(need, 9, "measured 2026-11-29: from 30 minutes to the 5K block's 50-minute opening, two lighter weeks on the way");
});

test("a race closer than the whole road: the block gives up its spare week, then Base, and the proposal says by how much", () => {
  const a = newbie();
  const start = "2026-11-30";
  const full = roadFor(a, earliest(a, start), start)!;
  const total = full.stages.reduce((n, s) => n + s.weeks, 0);
  for (let runway = WR + 4; runway < total; runway++) {
    const prop = roadFor(a, goalOn(a, "5k", add(start, (runway - 1) * 7 + 5), start), start)!;
    const race = prop.stages.filter((s) => s.kind === "race").reduce((n, s) => n + s.weeks, 0);
    assert.equal(prop.shortWeeks, total - runway, `${runway} weeks`);
    assert.equal(race, 4, `${runway} weeks: the race block is the shortest the engine lays`);
    assert.equal(prop.stages.reduce((n, s) => n + s.weeks, 0), runway);
    assert.equal(prop.fullFitsRaceMondayIso, full.fullFitsRaceMondayIso, "a later race: the same date");
  }
  assert.equal(roadFor(a, goalOn(a, "5k", add(start, (WR + 3 - 1) * 7 + 5), start), start), null, "no room for walk-run and a race block");
});

test("BLOCKER: nothing already run changes when a checkpoint on the 5K road is answered — and the last Base checkpoint has a week to give", () => {
  const a = newbie();
  const start = "2026-11-30";
  const g = earliest(a, start);
  const { prop, plan } = laid(a, g, start);
  const build = (stages: RoadStage[]) => generatePlan(a, g, { startDateIso: start, road: { stages, rampWeeks: prop.rampWeeks, destWeeks: prop.destWeeks } });
  const W = (w1: number, w2: number): RoadStage[] => [{ kind: "walkrun1", weeks: w1 }, { kind: "walkrun2", weeks: w2 }];
  // As the app answers (roadAnswered): the week comes from Base first, then the race block (never under four weeks).
  const variants: Array<{ why: string; stages: RoadStage[]; same: number }> = [
    { why: "one more week of Walk-run 2", same: 9, stages: [...W(5, 5), { kind: "base", weeks: 3 }, { kind: "base", weeks: 5 }, { kind: "race", weeks: 5 }] },
    { why: "one more week of the last Base block", same: 18, stages: [...W(5, 4), { kind: "base", weeks: 4 }, { kind: "base", weeks: 6 }, { kind: "race", weeks: 4 }] },
    { why: "easing back at the last Base checkpoint", same: 18,
      stages: [...W(5, 4), { kind: "base", weeks: 4 }, { kind: "base", weeks: 5 }, { kind: "rebuild", weeks: 1 }, { kind: "race", weeks: 4 }] },
  ];
  // One more week of the FIRST Base block moves only where its checkpoint falls: consecutive Base blocks are one stretch to the
  // engine (the week is taken from the next block), so every week is the week it was.
  assert.deepEqual(build([...W(5, 4), { kind: "base", weeks: 5 }, { kind: "base", weeks: 4 }, { kind: "race", weeks: 5 }]).weeks, plan.weeks);
  for (const v of variants) {
    const p = build(v.stages);
    assert.equal(p.weeks.length, plan.weeks.length, v.why);
    for (let i = 0; i < v.same; i++) assert.deepEqual(p.weeks[i], plan.weeks[i], `${v.why}: week ${i + 1}, already run, changed`);
    assert.notDeepEqual(p.weeks[v.same], plan.weeks[v.same], `${v.why}: the week after the checkpoint did not change`);
    for (const s of longSteps(p.weeks)) assert.ok(within(s), `${v.why}: week ${s.week}'s long run ${s.from} → ${s.to} minutes`);
  }
});

test("a runner coming back, a young runner, and every other race keep the road they had (the comeback case is the owner's to decide)", () => {
  const start = "2026-11-30";
  for (const ret of [{ returningFromInjury: true }, { returningFromBreak: true }]) {
    const a = newbie(ret);
    const prop = roadFor(a, goalOn(a, "5k", add(start, 30 * 7 - 2), start), start)!;
    assert.equal(kinds(prop.stages.slice(0, 3)), "walkrun15 walkrun24 rebuild4", JSON.stringify(ret));
    assert.equal(prop.fullRaceWeeks, RACE_BLOCK_WEEKS["5k"]);
    assert.equal(prop.destWeeks, undefined);
  }
  assert.equal(roadFor(newbie({ age: 15 }), goalOn(newbie(), "5k", add(start, 30 * 7 - 2), start), start), null, "a 12-17 runner has no road");
  // ⚠️ WHO TAKES THE 5K ROAD — derived over every runner and race the wizard can make, not hand-listed: exactly a run-walk adult
  // whose race is a 5K and who is not coming back. Everyone else's proposal is the book's race block, as before (and was
  // proved byte-for-byte identical to the engine before this change, 2026-11-29: 49,680 roads, of which only the 252 run-walk
  // adult 5Ks changed, plus 10,740 of the unchanged roads' plans and 7,097 plain plans and no-race roads — STAGES.md §11).
  let mine = 0, theirs = 0;
  for (const st of [{ experience: "beginner", runWalk: true }, { experience: "beginner", runWalk: false },
    { experience: "recreational", runWalk: false }, { experience: "competitive", runWalk: false }] as const)
  for (const ret of ["0", "injury", "break"]) for (const days of [2, 3, 4]) for (const dist of ["1mile", "5k", "10k", "half", "marathon"] as const)
  for (const weeks of [13, 23, 30, 41]) {
    const a = newbie({ ...st, daysPerWeek: days, returningFromInjury: ret === "injury", returningFromBreak: ret === "break",
      recent: { distanceMeters: 5000, timeSeconds: st.runWalk ? 2700 : st.experience === "beginner" ? 2250 : 1500 } });
    const prop = roadFor(a, goalOn(a, dist, add(start, weeks * 7 - 2), start), start);
    if (!prop) continue;
    const takes = st.runWalk && dist === "5k" && ret === "0";
    if (takes) mine++; else theirs++;
    assert.equal(prop.fullRaceWeeks, takes ? WALKRUN_5K_RACE_WEEKS : RACE_BLOCK_WEEKS[dist], `${JSON.stringify(st)} ${ret} ${days}d ${dist} ${weeks}w`);
    // A beginner's road other than this one still aims at the book's block (stores no destination) and, after walk-run, Rebuild.
    if (!takes && st.experience === "beginner") {
      assert.equal(prop.destWeeks, undefined);
      const after = prop.stages.find((s) => s.kind !== "walkrun1" && s.kind !== "walkrun2")!;
      assert.ok(after.kind === "rebuild" || after.kind === "race", `${dist} ${ret}: ${kinds(prop.stages)}`);
    }
  }
  assert.ok(mine >= 12 && theirs > 300, `${mine} on the 5K road, ${theirs} not`);
});
