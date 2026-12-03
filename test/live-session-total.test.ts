/**
 * THE LIVE SESSION'S TOTAL COUNTS ITS KILOMETRE STEPS (pc-live-clock-km, 2026-11-30).
 *
 * withGeneratedWarmup builds the session Start actually runs, and set its total by summing durationSeconds. A step
 * set by DISTANCE has none (the runtime ends it on the kilometres), so every kilometre rep counted as nothing:
 * "4 × 2 km at goal race pace" ran on a 33-minute total against the 77 it takes, and race day on the warm-up alone
 * (a marathon on 33′). The sheet's duration chip had the same sum and was fixed the same day (session-duration-chip);
 * the live total now uses its measure, sessionStepSecs.
 *
 * That total is read by three coach lines and nothing else: halfway (for a session measured in minutes), the
 * runner's own reason (66–70% through) and keep-going (from 80%). All three came far too early. A distance step
 * still ENDS on its distance — the runtime's gates never read the total — and the second test holds that.
 *
 * The real functions are lifted out of the built page (warmupCardFor included, so race day gets its race-distance
 * warm-up) and run over every session of four runners' real plans. Run `node web/app.ts` first.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { generatePlan, sessionIdFor } from "../src/plan/generate-plan.ts";
import { buildWarmup } from "../src/science/warmup.ts";
import { LiveSession } from "../src/live/session-runtime.ts";
import type { Athlete, Goal } from "../src/domain/types.ts";

const HTML = readFileSync(fileURLToPath(new URL("../web/app.html", import.meta.url)), "utf8");
function lift(name: string): string {
  const at = HTML.indexOf("function " + name + "(");
  assert.ok(at >= 0, "no function " + name + " in the build — run node web/app.ts");
  let d = 0;
  for (let i = HTML.indexOf("{", at); i < HTML.length; i++) {
    if (HTML[i] === "{") d++;
    else if (HTML[i] === "}") { d--; if (!d) return HTML.slice(at, i + 1); }
  }
  throw new Error("unbalanced braces in " + name);
}
// ⚠️ warmupCardFor swallows errors and returns null, so a helper missing from this list is not an error here: every
// session silently loses its warm-up and the sweep measures nothing. The reach checks below are what catch that
// (they did, when warmupUnwell arrived on 2026-11-30).
const NAMES = ["stepSecs", "sessionStepSecs", "isStrideStep", "withGeneratedWarmup", "warmupCardFor", "warmupAbility",
  "warmupUnwell", "resolvedStatus", "raceKeyOf", "isBRaceSession", "readinessScore", "sessionDistanceDriven", "sessionHalfwayReached",
  "coachWhyTick"];
/**
 * The app's own state, at its plain resting values: no forecast, no check-in answered, no B-race. Everything that
 * decides a warm-up or a total is the page's own code; only what the runner has said is supplied.
 */
const M: any = new Function("RC",
  "let LIVE = null, COACH = { whyDone: false }, profile = {}; const state = { wx: null, subj: null };\n" +
  "const SAID = []; const WHY = { reason: 'my reason' };\n" +
  "const pickWhy = () => ({ k: 'reason', trigger: 'why-reason' });\n" +
  "const coachTrigger = (t, type, at) => SAID.push({ t, at });\n" +
  "const renderLiveNow = () => {};\n" +
  NAMES.map(lift).join("\n") +
  "\nreturn { " + NAMES.join(", ") + ", SAID,\n" +
  "  setLive: (x) => { LIVE = x; COACH = { whyDone: false }; SAID.length = 0; },\n" +
  "  setProfile: (p) => { profile = p; } };")({ buildWarmup, sessionIdFor });

/** Four runners, so the sweep reaches km reps, cruise miles, the km-set easy runs and race day at three distances. */
const RUNNERS: Array<[string, any, any, string]> = [
  ["half, 4 days", { experience: "recreational", daysPerWeek: 4, ageYears: 34, sex: "f", strengthTraining: false, recent: { distanceMeters: 5000, timeSeconds: 1530 } },
    { distance: "half", targetTimeSeconds: 6900 }, "regular"],
  ["half, 5 days", { experience: "recreational", daysPerWeek: 5, ageYears: 45, sex: "m", strengthTraining: false, recent: { distanceMeters: 5000, timeSeconds: 1500 } },
    { distance: "half", targetTimeSeconds: 6300 }, "regular"],
  ["10K, 3 days", { experience: "beginner", daysPerWeek: 3, ageYears: 29, sex: "f", strengthTraining: false, recent: { distanceMeters: 5000, timeSeconds: 1800 } },
    { distance: "10k", targetTimeSeconds: 3600 }, "building"],
  ["marathon, 5 days", { experience: "experienced", daysPerWeek: 5, ageYears: 38, sex: "m", strengthTraining: false, recent: { distanceMeters: 10000, timeSeconds: 2700 } },
    { distance: "marathon", targetTimeSeconds: 12600 }, "competitive"],
];
type Row = { who: string; sess: any; live: any; embedded: boolean };
const ROWS: Row[] = [];
for (const [who, athlete, goal, status] of RUNNERS) {
  const plan = generatePlan(athlete as Athlete, Object.assign({}, goal, {
    startDateIso: "2026-11-30", raceDateIso: "2027-03-21",
  }) as Goal, {});
  M.setProfile({ status, goalDist: goal.distance, age: athlete.ageYears });
  for (const w of plan.weeks as any[]) for (const s of w.sessions || []) {
    if (!s.steps || !s.steps.length) continue;
    const live = M.withGeneratedWarmup(s);
    if (live === s) continue;                         // no generated warm-up: the engine's own total is used as is
    const card = M.warmupCardFor(s);
    ROWS.push({ who, sess: s, live, embedded: !!(card && card.embedded) });
  }
}
const distanceSet = (st: any) => st.distanceMeters != null && !st.durationSeconds;
/** What the old code set: durationSeconds alone, so a kilometre step counted as nothing. */
const timedOnly = (s: any) => s.steps.reduce((a: number, st: any) => a + (st.durationSeconds || 0), 0);
const min = (sec: number) => Math.round(sec / 60) + "′";

test("a session with a generated warm-up runs on its whole length, kilometre steps included", () => {
  let km = 0, races = 0;
  for (const { who, sess, live, embedded } of ROWS) {
    const where = `${who}: "${sess.title}"`;
    // The sheet's chip is sessionStepSecs of this same live session: the clock and the chip say one thing.
    assert.ok(Math.abs(live.estimatedDurationSeconds - M.sessionStepSecs(live)) < 60,
      `${where} — the live session plans ${min(live.estimatedDurationSeconds)} but its chip says ${min(M.sessionStepSecs(live))}`);
    // And, independently, the ENGINE's own total for the session, with its warm-up swapped for the generated one.
    // (An embedded warm-up is carved out of the run's opening instead; none of these plans has one.)
    if (!embedded) {
      const own = sess.steps.filter((st: any) => st.kind === "warmup").reduce((a: number, st: any) => a + M.stepSecs(st), 0);
      const gen = live.steps.filter((st: any) => st.kind === "warmup").reduce((a: number, st: any) => a + M.stepSecs(st), 0);
      const want = sess.estimatedDurationSeconds - own + gen;
      assert.ok(Math.abs(live.estimatedDurationSeconds - want) < 60,
        `${where} — the live session plans ${min(live.estimatedDurationSeconds)}; the engine plans ${min(sess.estimatedDurationSeconds)}` +
        ` with a ${min(own)} warm-up, so with the generated ${min(gen)} it is ${min(want)}`);
    }
    if (live.steps.some(distanceSet)) {
      km++;
      if (sess.type === "race") races++;
      const dist = live.steps.filter(distanceSet).reduce((a: number, st: any) => a + M.stepSecs(st), 0);
      if (dist > 0) assert.ok(live.estimatedDurationSeconds - timedOnly(live) >= dist - 1,
        `${where} — its ${min(dist)} of kilometre steps are not in the live total (${min(live.estimatedDurationSeconds)})`);
    }
  }
  assert.ok(ROWS.length > 50, "the sweep reached only " + ROWS.length + " sessions with a generated warm-up");
  assert.ok(km >= 10, "only " + km + " swept sessions have a kilometre step and a generated warm-up — the case this guards");
  assert.ok(races >= 3, "race day was reached on only " + races + " plans");
  // The two measured on 2026-11-30, by shape: km reps at goal race pace, and race day.
  const reps = ROWS.find((r) => /^\d+ × \d+ km at goal race pace/.test(r.sess.title));
  assert.ok(reps, "no km reps at goal race pace in the sweep");
  assert.ok(reps!.live.estimatedDurationSeconds / 60 > 60,
    `"${reps!.sess.title}" plans ${min(reps!.live.estimatedDurationSeconds)} live (it was 33′ against 77′)`);
  const half = ROWS.find((r) => r.sess.type === "race" && r.who.startsWith("half"));
  assert.ok(half && half.live.estimatedDurationSeconds / 60 > 100,
    `the half marathon plans ${half && min(half.live.estimatedDurationSeconds)} on race day (it was the warm-up alone, 33′)`);
});

test("a kilometre step still ends on its distance — the longer total ends nothing", () => {
  const r = ROWS.find((x) => x.live.steps.some((st: any) => distanceSet(st) && st.kind === "rep"));
  assert.ok(r, "no session of kilometre reps with a generated warm-up in the sweep");
  const steps = r!.live.steps;
  const first = steps.findIndex(distanceSet);
  const rt = new LiveSession(r!.live);
  rt.start(0);
  // Standing still for the whole new total and ten minutes more: every timed step before the first kilometre step
  // passes, and the kilometre step does not, however long the clock runs.
  const end = r!.live.estimatedDurationSeconds + 600;
  for (let s = 1; s <= end; s++) rt.update({ atMs: s * 1000, distanceMeters: 0 });
  const snap: any = rt.snapshot(end * 1000);
  assert.notEqual(rt.getStatus(), "completed", `"${r!.sess.title}" ended on the clock at 0 m`);
  assert.equal(snap.step.index, first, `"${r!.sess.title}" is not held at its first kilometre step`);
  assert.equal(snap.step.gate, "distance");
});

test("halfway and the runner's own reason are timed on the whole session, not the warm-up and recoveries", () => {
  // A session measured in MINUTES (its longest step is timed), with kilometre reps in it: the case where halfway is
  // on the clock and the old total put it a long way short.
  const r = ROWS.find((x) => x.sess.type !== "race" && x.live.steps.some(distanceSet)
    && !M.sessionDistanceDriven(x.live) && M.sessionStepSecs(x.live) - timedOnly(x.live) > 600);
  assert.ok(r, "no minutes-measured session with kilometre reps in the sweep");
  // The whole session, measured step by step (the chip's measure) — not read off the total under test.
  const live = r!.live, total = M.sessionStepSecs(live), old = timedOnly(live);
  M.setLive({ session: live });
  assert.equal(M.sessionHalfwayReached({ elapsedSeconds: old / 2 + 60, distanceMeters: 0 }), false,
    `"${r!.sess.title}" — halfway at ${min(old / 2)}, half of the old ${min(old)}, not of ${min(total)}`);
  assert.equal(M.sessionHalfwayReached({ elapsedSeconds: total / 2 + 1, distanceMeters: 0 }), true);
  // The reason: 66% through a hard session, 70% otherwise — of the whole session.
  const hard = ["threshold", "vo2", "race-specific"].includes(live.type);
  const share = hard ? 0.66 : 0.7, at = total * share, oldAt = old * share;
  M.coachWhyTick({ elapsedSeconds: oldAt + 60 }, live.type, oldAt + 60);
  assert.equal(M.SAID.length, 0, `"${r!.sess.title}" — the reason said at ${min(oldAt)}, not near ${min(at)}`);
  M.coachWhyTick({ elapsedSeconds: at + 1 }, live.type, at + 1);
  assert.deepEqual(M.SAID.map((x: any) => x.t), ["why-reason"]);
});
