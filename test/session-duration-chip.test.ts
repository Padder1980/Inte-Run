/**
 * THE SESSION SHEET'S DURATION CHIP COUNTS EVERY STEP (owner, 2026-11-30: "Fix the 8′ chip on easy + strides").
 *
 * "3.5 km easy + strides" said 8′ on its chip while its own Main set card said 30 min. The chip summed
 * durationSeconds, and a step set by DISTANCE has none (the runtime ends it on the kilometres), so 3.1 km of easy
 * running counted as nothing and the chip showed the strides alone. The card measured every step with stepSecs,
 * which times a distance step at the middle of its own pace band. Now the chip does too, through sessionStepSecs.
 *
 * The real functions are lifted out of the built page and run over every session of real plans from the real engine.
 * Run `node web/app.ts` first.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { generatePlan } from "../src/plan/generate-plan.ts";
import { buildWarmup } from "../src/science/warmup.ts";
import type { Athlete, Goal } from "../src/domain/types.ts";

const HTML = readFileSync(fileURLToPath(new URL("../web/app.html", import.meta.url)), "utf8");
const SRC = (() => {
  const at = HTML.indexOf("function sessionStepSecs(");
  assert.ok(at >= 0, "sessionStepSecs is not in the build — run node web/app.ts");
  return HTML.slice(HTML.lastIndexOf("<script>", at) + 8, HTML.indexOf("</script>", at));
})();
function fnBody(name: string): string {
  const at = SRC.indexOf("function " + name + "(");
  assert.ok(at >= 0, "no function " + name + " in the build");
  let d = 0;
  for (let i = SRC.indexOf("{", at); i < SRC.length; i++) {
    if (SRC[i] === "{") d++;
    else if (SRC[i] === "}") { d--; if (!d) return SRC.slice(at, i + 1); }
  }
  throw new Error("unbalanced braces in " + name);
}
const decomment = (s: string) =>
  s.replace(/^\s*\/\*[\s\S]*?\*\//gm, " ").replace(/(^|[^:'"\\])\/\/[^\n]*/g, "$1 ");
const api = new Function(fnBody("stepSecs") + "\n" + fnBody("sessionStepSecs") + "\nreturn { stepSecs, sessionStepSecs };")() as any;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const now = new Date();
/** Several runners, so the sweep reaches the distance-set sessions wherever the engine puts them. */
const RUNNERS: Array<[string, any, any]> = [
  ["half, 4 days", { experience: "recreational", daysPerWeek: 4, ageYears: 34, sex: "f", strengthTraining: false, recent: { distanceMeters: 5000, timeSeconds: 1530 } },
    { distance: "half", targetTimeSeconds: 6900 }],
  ["half, 5 days", { experience: "recreational", daysPerWeek: 5, ageYears: 45, sex: "m", strengthTraining: false, recent: { distanceMeters: 5000, timeSeconds: 1500 } },
    { distance: "half", targetTimeSeconds: 6300 }],
  ["10K, 3 days", { experience: "beginner", daysPerWeek: 3, ageYears: 29, sex: "f", strengthTraining: false, recent: { distanceMeters: 5000, timeSeconds: 1800 } },
    { distance: "10k", targetTimeSeconds: 3600 }],
  ["marathon, 5 days", { experience: "experienced", daysPerWeek: 5, ageYears: 38, sex: "m", strengthTraining: false, recent: { distanceMeters: 10000, timeSeconds: 2700 } },
    { distance: "marathon", targetTimeSeconds: 12600 }],
];
const SESSIONS: Array<[string, any]> = [];
for (const [who, athlete, goal] of RUNNERS) {
  const plan = generatePlan(athlete as Athlete, Object.assign({}, goal, {
    raceDateIso: iso(new Date(now.getTime() + 91 * 864e5)), startDateIso: iso(now),
  }) as Goal, {});
  for (const w of plan.weeks as any[]) for (const s of w.sessions || []) if (s.steps && s.steps.length) SESSIONS.push([who, s]);
}
const distanceSet = (st: any) => st.distanceMeters != null && !st.durationSeconds;

test("a session's chip counts its distance-set steps, so it agrees with the engine and with its own Main set card", () => {
  let reached = 0, checked = 0;
  for (const [who, s] of SESSIONS) {
    // A session the engine gives no generated warm-up is shown exactly as planned: the chip is sessionStepSecs(sess).
    const wu = buildWarmup(s, "intermediate", {});
    if (wu && wu.phases && wu.phases.length) continue;
    const chip = api.sessionStepSecs(s);
    checked++;
    assert.ok(Math.abs(chip - s.estimatedDurationSeconds) < 60,
      `${who}: "${s.title}" — the chip says ${Math.round(chip / 60)}′ but the engine plans ${Math.round(s.estimatedDurationSeconds / 60)}′`);
    if (s.steps.some(distanceSet)) {
      reached++;
      const timedOnly = s.steps.reduce((a: number, st: any) => a + (st.durationSeconds || 0), 0);
      const dist = s.steps.filter(distanceSet).reduce((a: number, st: any) => a + api.stepSecs(st), 0);
      assert.ok(dist > 0, `${who}: "${s.title}" has a distance step with no pace to time it by`);
      assert.equal(chip, timedOnly + dist, `${who}: "${s.title}" — a distance step is not in the chip`);
    }
  }
  assert.ok(checked > 50, "the sweep reached only " + checked + " sessions");
  assert.ok(reached > 0, "no session in the sweep has a distance-set step — the case this guards was never reached");
  // His example, by name: "3.5 km easy + strides" is 3.1 km of easy running and 6 strides, not 8 minutes.
  const easy = SESSIONS.map((x) => x[1]).find((s) => /km easy \+ strides/.test(s.title));
  assert.ok(easy, "no km-set easy + strides session in the sweep");
  assert.ok(api.sessionStepSecs(easy) / 60 > 20, '"' + easy.title + '" still reads ' + Math.round(api.sessionStepSecs(easy) / 60) + "′");
});

test("the sheet's chip is that one measure, read off the steps Start will run", () => {
  const sheet = decomment(fnBody("sessionSheetHtml"));
  assert.match(sheet, /const live = wu \? withGeneratedWarmup\(sess\) : sess;\s*const liveSec = sessionStepSecs\(live\);/,
    "the chip is no longer measured on the session Start runs, through sessionStepSecs");
  assert.match(decomment(fnBody("sessionStepSecs")), /reduce\(\(a, st\) => a \+ stepSecs\(st\), 0\)/,
    "sessionStepSecs times steps some other way than stepSecs — the Main set card's own measure");
});
