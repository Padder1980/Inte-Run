// pc-beginner-5k-road IN THE APP — a run-walk runner's road to a 5K (walk-run → Base → the 5K's own five-week block), lifted
// from the BUILT page over the real engine: at the last Base checkpoint "One more week" and "Ease back" still have a week to
// take (the block's spare week), and their words measure the block against the 5K road's own, not the book's twelve weeks.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as RC from "../web/entry.ts";

const html = readFileSync(fileURLToPath(new URL("../web/app.html", import.meta.url)), "utf8");
const at0 = html.indexOf("function roadBookRaceWeeks(");
assert.ok(at0 >= 0, "roadBookRaceWeeks is not in the build — run node web/app.ts");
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

// The owner's road, a week earlier: from Mon 23 Nov 2026 — Walk-run 1 (5), Walk-run 2 (4), Base (4 + 5), the 5K block (5),
// race week from Mon 26 Apr 2027. The last Base checkpoint is Mon 29 Mar; the three before it answered "up".
const FROM = "2026-11-23", LAST_BASE_END = "2027-03-29", RACE = "2027-05-01";
const UPS = ["2026-12-28", "2027-01-25", "2027-02-22"].map((d, i) => ({ dueIso: d, kind: ["walkrun1", "walkrun2", "base"][i], answer: "up", answeredIso: d }));
const NEW_ROAD = { v: 1, fromIso: FROM, rampWeeks: 9, destWeeks: 5, checkpoints: UPS, stages: [{ kind: "walkrun1", weeks: 5 },
  { kind: "walkrun2", weeks: 4 }, { kind: "base", weeks: 4 }, { kind: "base", weeks: 5 }, { kind: "race", weeks: 5 }] };
function harness(today: string, road: unknown, raceDate = RACE) {
  const profile: any = { personalized: true, status: "new", returning: false, raceDate, goalDist: "5k", road };
  const state: any = { logged: [], hist: [] };
  const env: Record<string, unknown> = {
    RC, profile, state, isoAdd, todayIso: () => today,
    PLAN: { weeks: [], feasibility: null }, RAW: { weeks: [] },
    PRIMARY_TYPES: { easy: 1, long: 1 }, effDay: (s: any) => s.dayOfWeek,
    linkedRunFor: () => null, loadHist: () => [], loadTwoKm: () => [], runDateLabelIso: (iso: string) => "D" + iso, esc: (x: unknown) => String(x),
    experienceFor: (p: any) => (p.status === "building" || p.status === "new" ? "beginner" : "recreational"),
    currentRoadCheckpoint: () => holder.api.roadCheckpoint(),
    roadDayOffer: () => null,
  };
  const holder: { api: any } = { api: null };
  const fns = ["roadOf", "roadWeeksBetween", "roadMondayAfter", "roadAnswerAt", "effectiveRoad", "roadTakeOrder", "roadRoomIn", "roadAthleteOf", "roadLegsNow",
    "roadCheckpoint", "roadAnswered", "roadRaceWeeks", "weekMondayOf", "roadWalkRun", "roadTargetRun", "roadFacts", "roadClock",
    "roadLongestKm", "roadTestOffer", "roadTestIn", "resolvedStatus", "returnKind", "fmtTimeFull", "roadLegName", "roadWeeksLabel",
    "roadBookRaceWeeks", "roadCheckpointHtml", "roadParkrunCandidates", "roadMergeRace", "roadSplitRace", "roadStageJob", "experienceFor"];
  const src = [constDecl("ROAD_STAGE_LABEL"), constDecl("ROAD_STAGE_JOB"), constDecl("ROAD_STAGE_JOB_MAIN"), constDecl("ROAD_MIN_RACE_WEEKS"),
    ...fns.map(fnBody)].join("\n");
  const names = Object.keys(env);
  const api = new Function(...names, src + "\nreturn { " + fns.join(", ") + " };")(...names.map((n) => env[n]));
  holder.api = api;
  return { api, profile };
}
const kinds = (r: any) => r.stages.map((s: any) => s.kind.replace("walkrun", "w") + ":" + s.weeks).join(" ");

test("the road the wizard saves for the owner's case is this road, with the block it is aimed at stored", () => {
  // The app stores destWeeks from the proposal (roadFromProposal) — the same field a regular runner's road carries.
  const prop = RC.roadFor({ daysPerWeek: 3, recent: { distanceMeters: 5000, timeSeconds: 2700 }, experience: "beginner", runWalk: true,
    includeStrength: true, returningFromInjury: false, returningFromBreak: false, longRunDay: 6, age: 41 } as any,
  { distance: "5k", targetTimeSeconds: 2700, raceDateIso: RACE, startDateIso: FROM } as any, FROM)!;
  assert.equal(prop.stages.map((s) => s.kind + s.weeks).join(" "), NEW_ROAD.stages.map((s) => s.kind + s.weeks).join(" "));
  assert.equal(prop.destWeeks, NEW_ROAD.destWeeks);
  assert.equal(prop.rampWeeks, NEW_ROAD.rampWeeks);
  assert.ok(fnBody("roadFromProposal").includes("road.destWeeks = prop.destWeeks"), "the wizard no longer stores the destination");
});

test("BLOCKER: at the last Base checkpoint, one more week and easing back each take the 5K block's spare week — never a week already run", () => {
  const h = harness("2027-03-24", NEW_ROAD);
  const cp = h.api.roadCheckpoint();
  assert.equal(cp.kind, "base");
  assert.equal(cp.endIso, LAST_BASE_END);
  assert.equal(kinds(h.api.roadAnswered(cp, "more")), "w1:5 w2:4 base:4 base:6 race:4");
  assert.equal(kinds(h.api.roadAnswered(cp, "ease")), "w1:5 w2:4 base:4 base:5 rebuild:1 race:4");
  const sheet = h.api.roadCheckpointHtml();
  assert.match(sheet, /One more week of Base/);
  assert.doesNotMatch(sheet, /no room left/, "the 5K block has no week to give");
  // Its words measure the block against the 5K road's own five weeks, not the book's twelve.
  assert.match(sheet, /Your race block would then be 4 weeks \(it usually takes 5\)/);
  assert.doesNotMatch(sheet, /usually takes 12/);
});

test("a road made before the 5K road (Rebuild, a 12-week block, no stored destination) keeps the book's words", () => {
  const OLD = { v: 1, fromIso: FROM, rampWeeks: 9, checkpoints: [...UPS.slice(0, 2), { dueIso: "2027-02-22", kind: "rebuild", answer: "up", answeredIso: "2027-02-22" }],
    stages: [{ kind: "walkrun1", weeks: 5 }, { kind: "walkrun2", weeks: 4 }, { kind: "rebuild", weeks: 4 }, { kind: "base", weeks: 5 },
      { kind: "race", weeks: 4 }, { kind: "race", weeks: 4 }, { kind: "race", weeks: 4 }] };
  const h = harness("2027-03-24", OLD, "2027-06-27");
  assert.equal(h.api.roadBookRaceWeeks(), 12);
  assert.equal(harness("2027-03-24", NEW_ROAD).api.roadBookRaceWeeks(), RC.WALKRUN_5K_RACE_WEEKS);
});
