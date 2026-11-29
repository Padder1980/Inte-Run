// pc-road-hold-room (the owner, 2026-11-29: "Fix it first") — A CHECKPOINT LEFT UNANSWERED NEVER CHANGES A WEEK ALREADY RUN.
//
// Before: an unanswered foundation checkpoint "held" the runner in their stage by taking each week from what followed. Once
// nothing could give (the race block at its shortest, four weeks), the road grew past race day and the engine fitted it by
// dropping the road's FIRST week — so week 1, already run, showed another session. Measured in the built app on the new
// 23-week 5K road after 2 unanswered weeks (on the old 30-week road, after 9). Now a hold goes only as far as the room, the
// road carries on as laid from there, and the card stays up until the runner answers. A hold also takes its weeks in the
// order "One more week" does, never from a walk-run block (it used to eat Walk-run 2 and its 30-minute run).
//
// Lifted from the BUILT page (effectiveRoad, roadCheckpoint, the card, roadAnswered) over the REAL engine (RC.generatePlan).
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as RC from "../web/entry.ts";

const html = readFileSync(fileURLToPath(new URL("../web/app.html", import.meta.url)), "utf8");
const at0 = html.indexOf("function roadTakeOrder(");
assert.ok(at0 >= 0, "roadTakeOrder is not in the build — run node web/app.ts");
const SRC = html.slice(html.lastIndexOf("<script>", at0) + 8, html.indexOf("</script>", at0));
function fnBody(name: string): string {
  const at = SRC.indexOf("\nfunction " + name + "(");
  assert.ok(at >= 0, "no function " + name + " in the build");
  let d = 0;
  for (let i = SRC.indexOf("{", at); i < SRC.length; i++) {
    if (SRC[i] === "{") d++;
    else if (SRC[i] === "}") { d--; if (!d) return SRC.slice(at + 1, i + 1); }
  }
  throw new Error("unbalanced braces in " + name);
}
function constDecl(name: string): string {
  const at = SRC.indexOf("const " + name + " = ");
  assert.ok(at >= 0, "no const " + name + " in the build");
  return SRC.slice(at, SRC.indexOf(";\n", at) + 1);
}
const isoAdd = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d; };
const addDays = (iso: string, n: number) => isoAdd(iso, n).toISOString().slice(0, 10);

const FROM = "2026-11-23";
const up = (dueIso: string, kind: string) => ({ dueIso, kind, answer: "up", answeredIso: dueIso });
const W = (kind: string, weeks: number) => ({ kind, weeks });
// The two roads a runner just getting started can be on, each from Mon 23 Nov 2026. Their last Base checkpoint is Mon 29 Mar.
const ROADS = {
  // Made before 2026-11-29: Rebuild, Base, the book's 12-week block (three blocks of four), no stored destination.
  old: { race: "2027-06-19", cp: "2027-03-29", road: (cps: readonly unknown[]) => ({ v: 1, fromIso: FROM, rampWeeks: 9, checkpoints: cps,
    stages: [W("walkrun1", 5), W("walkrun2", 4), W("rebuild", 4), W("base", 5), W("race", 4), W("race", 4), W("race", 4)] }),
    ups: [up("2026-12-28", "walkrun1"), up("2027-01-25", "walkrun2"), up("2027-02-22", "rebuild")] },
  // The 5K road (pc-beginner-5k-road): Base 4 + 5, the 5-week 5K block, its destination stored.
  new: { race: "2027-05-01", cp: "2027-03-29", road: (cps: readonly unknown[]) => ({ v: 1, fromIso: FROM, rampWeeks: 9, destWeeks: 5, checkpoints: cps,
    stages: [W("walkrun1", 5), W("walkrun2", 4), W("base", 4), W("base", 5), W("race", 5)] }),
    ups: [up("2026-12-28", "walkrun1"), up("2027-01-25", "walkrun2"), up("2027-02-22", "base")] },
} as const;
const ATH = { daysPerWeek: 3, recent: { distanceMeters: 5000, timeSeconds: 2700 }, experience: "beginner", runWalk: true,
  includeStrength: true, returningFromInjury: false, returningFromBreak: false, longRunDay: 6, age: 41 } as any;

function harness(today: string, road: unknown, raceDate: string) {
  const profile: any = { personalized: true, status: "new", returning: false, raceDate, goalDist: "5k", road };
  const env: Record<string, unknown> = {
    RC, profile, state: { logged: [], hist: [] }, isoAdd, todayIso: () => today,
    PLAN: { weeks: [], feasibility: null }, RAW: { weeks: [] },
    PRIMARY_TYPES: { easy: 1, long: 1 }, effDay: (s: any) => s.dayOfWeek,
    linkedRunFor: () => null, loadHist: () => [], loadTwoKm: () => [], runDateLabelIso: (iso: string) => "D" + iso, esc: (x: unknown) => String(x),
    experienceFor: (p: any) => (p.status === "building" || p.status === "new" ? "beginner" : "recreational"),
    currentRoadCheckpoint: () => holder.api.roadCheckpoint(),
    roadDayOffer: () => null,
  };
  const holder: { api: any } = { api: null };
  const fns = ["roadOf", "roadWeeksBetween", "roadMondayAfter", "roadAnswerAt", "effectiveRoad", "roadTakeOrder", "roadRoomIn", "roadAthleteOf",
    "roadLegsNow", "roadCheckpoint", "roadAnswered", "roadRaceWeeks", "weekMondayOf", "roadWalkRun", "roadTargetRun", "roadFacts", "roadClock",
    "roadLongestKm", "roadTestOffer", "roadTestIn", "resolvedStatus", "returnKind", "fmtTimeFull", "roadLegName", "roadWeeksLabel",
    "roadBookRaceWeeks", "roadCheckpointHtml", "roadParkrunCandidates", "roadMergeRace", "roadSplitRace", "roadStageJob", "experienceFor", "roadDayLabel"];
  const src = [constDecl("ROAD_STAGE_LABEL"), constDecl("ROAD_STAGE_JOB"), constDecl("ROAD_STAGE_JOB_MAIN"), constDecl("ROAD_MIN_RACE_WEEKS"),
    ...fns.map(fnBody)].join("\n");
  const names = Object.keys(env);
  const api = new Function(...names, src + "\nreturn { " + fns.join(", ") + " };")(...names.map((n) => env[n]));
  holder.api = api;
  return { api, profile };
}
const kinds = (r: any) => r.stages.map((s: any) => s.kind.replace("walkrun", "w") + s.weeks).join(" ");
const weeksTo = (raceDate: string) => {
  const mon = addDays(raceDate, -((isoAdd(raceDate, 0).getUTCDay() + 6) % 7));
  return Math.round((isoAdd(mon, 0).getTime() - isoAdd(FROM, 0).getTime()) / (7 * 86400000)) + 1;
};
/** The plan the engine builds on `today` from the road as the app holds it then — the plan the runner sees that day. */
function planOn(which: keyof typeof ROADS, today: string, cps: readonly unknown[]) {
  const R = ROADS[which];
  const h = harness(today, R.road(cps), R.race);
  const eff = h.api.effectiveRoad(h.profile, ATH, { raceDateIso: R.race });
  const goal = { distance: "5k", targetTimeSeconds: RC.deriveGoalTimeSeconds({ distanceMeters: 5000, timeSeconds: 2700 }, "5k", {}),
    raceDateIso: R.race, startDateIso: FROM } as any;
  return { h, eff, plan: RC.generatePlan(ATH, goal, { startDateIso: FROM, road: eff }) };
}
const mondayOf = (iso: string) => addDays(iso, -((isoAdd(iso, 0).getUTCDay() + 6) % 7));

test("BLOCKER: the last Base checkpoint left unanswered for 1, 2, 3 and 9 weeks — no week already run changes, on the old road or the new", () => {
  // ⚠️ "ALREADY RUN" MEANS AS THE RUNNER SAW IT IN ITS OWN WEEK. A hold decides a week on its Monday (the runner stays in
  // Base that week — the owner's decision 2), so a week is compared with what it was while it was the current week, and
  // every week before the checkpoint with the road as laid. Every week from 1 to 9 is walked, so none is skipped over.
  for (const which of ["old", "new"] as const) {
    const R = ROADS[which];
    const laid = planOn(which, addDays(R.cp, -5), R.ups).plan;
    const seen = new Map<string, unknown>();
    for (const w of laid.weeks) if (w.startDateIso < R.cp) seen.set(w.startDateIso, w);
    const checked: number[] = [];
    for (let k = 1; k <= 9; k++) {
      const today = addDays(R.cp, 7 * (k - 1) + 2);
      const thisMonday = mondayOf(today);
      const { eff, plan } = planOn(which, today, R.ups);
      const who = `${which} road, ${k} week${k === 1 ? "" : "s"} unanswered (${kinds(eff)})`;
      // The road never outgrows the weeks to race day — the overflow is what used to drop week 1.
      assert.equal(eff.stages.reduce((n: number, s: any) => n + s.weeks, 0), weeksTo(R.race), `${who}: the road is longer than the weeks to race day`);
      assert.equal(plan.weeks[0]!.startDateIso, FROM, `${who}: the plan no longer starts on its first Monday`);
      const run = plan.weeks.filter((w: any) => w.startDateIso < thisMonday);
      // (On the 23-week road, from seven weeks on race day has passed: every week is one already run.)
      assert.equal(run.length, Math.min(18 + k - 1, plan.weeks.length), who);
      for (const w of run) {
        const i = plan.weeks.indexOf(w);
        assert.deepEqual(w, seen.get(w.startDateIso), `${who}: week ${i + 1} (${w.startDateIso}), already run, changed`);
      }
      const cur = plan.weeks.find((w: any) => w.startDateIso === thisMonday);
      if (cur) seen.set(thisMonday, cur);
      if ([1, 2, 3, 9].includes(k)) checked.push(k);
    }
    assert.deepEqual(checked, [1, 2, 3, 9]);
  }
});

test("BLOCKER: a hold goes only as far as the room — then the road carries on as laid, and the card stays up, unanswered", () => {
  const R = ROADS.new;
  // One week unanswered: held in Base, the week taken from the 5K block's spare week (5 → 4). The card is up as usual.
  const one = harness(addDays(R.cp, 2), R.road(R.ups), R.race);
  assert.equal(kinds(one.api.effectiveRoad(one.profile, ATH, { raceDateIso: R.race })), "w15 w24 base4 base6 race4");
  assert.equal(one.api.roadCheckpoint().noRoom, false);
  // Two and three weeks: nothing left to take, so no second week is held — the race block starts on its own Monday.
  for (const k of [2, 3]) {
    const h = harness(addDays(R.cp, 7 * (k - 1) + 2), R.road(R.ups), R.race);
    assert.equal(kinds(h.api.effectiveRoad(h.profile, ATH, { raceDateIso: R.race })), "w15 w24 base4 base6 race4", `${k} weeks`);
    // ⚠️ The checkpoint is NOT passed by: its card stays up, nothing assumed, and it says honestly that the plan carried on.
    const cp = h.api.roadCheckpoint();
    assert.ok(cp && cp.kind === "base" && cp.noRoom === true, `${k} weeks: the card went away without an answer`);
    assert.equal(cp.endIso, "2027-04-05");
    const sheet = h.api.roadCheckpointHtml();
    assert.match(sheet, /Carry on with your race block/);
    assert.match(sheet, /It began on 5 Apr\./);
    assert.match(sheet, /There was no week left before your race to stay in Base, so your plan carried on as planned on 5 Apr\./);
    assert.doesNotMatch(sheet, /Until you choose, you stay in/);
    // One more week and easing back are offered as impossible, never applied.
    assert.match(sheet, /data-road="more" disabled/);
    assert.match(sheet, /data-road="ease" disabled/);
    // Answering keeps the weeks exactly as they stand, and the card goes.
    const after = h.api.roadAnswered(cp, "up");
    assert.equal(kinds(after), "w15 w24 base4 base6 race4");
    const h2 = harness(addDays(R.cp, 7 * (k - 1) + 3), after, R.race);
    assert.equal(h2.api.roadCheckpoint(), null, `${k} weeks: the card is still up after the answer`);
  }
  // After race week there is no card at all.
  assert.equal(harness(addDays(R.race, 9), R.road(R.ups), R.race).api.roadCheckpoint(), null);
  // Where there IS room, a hold is what it was: the old road's twelve-week block gives a week a week (12 → 4).
  const old = ROADS.old;
  const h8 = harness(addDays(old.cp, 7 * 7 + 2), old.road(old.ups), old.race);
  assert.equal(kinds(h8.api.effectiveRoad(h8.profile, ATH, { raceDateIso: old.race })), "w15 w24 rebuild4 base13 race4");
  assert.equal(h8.api.roadCheckpoint().noRoom, false);
});

test("BLOCKER: an unanswered walk-run checkpoint never takes a week from the next walk-run block — the order 'One more week' takes", () => {
  for (const which of ["old", "new"] as const) {
    const R = ROADS[which];
    for (const k of [1, 2, 3]) {
      const today = addDays("2026-12-28", 7 * (k - 1) + 2);
      const { eff, plan } = planOn(which, today, []);
      const who = `${which} road, Walk-run 1's checkpoint ${k} week${k === 1 ? "" : "s"} unanswered (${kinds(eff)})`;
      // Walk-run 1 held k weeks; Walk-run 2 whole — its 30-minute key run still in its last week.
      assert.deepEqual(eff.stages.slice(0, 2).map((s: any) => s.kind + s.weeks), ["walkrun1" + (5 + k), "walkrun24"], who);
      const keys = plan.weeks.filter((w: any) => w.stage === "walkrun2").map((w: any) => w.sessions.find((s: any) => s.keyRun)?.keyRun?.minutes ?? 0);
      assert.deepEqual(keys, [0, 0, 0, 30], who);
      // The weeks came from Base, as the answer takes them — never from Rebuild while Base has weeks.
      const base = eff.stages.filter((s: any) => s.kind === "base").reduce((n: number, s: any) => n + s.weeks, 0);
      assert.equal(base, (which === "old" ? 5 : 9) - k, who);
      assert.equal(eff.stages.reduce((n: number, s: any) => n + s.weeks, 0), weeksTo(R.race), who);
    }
  }
});
