import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { generatePlan } from "../src/plan/generate-plan.ts";
import { buildWarmup } from "../src/science/warmup.ts";
import { deriveTrainingPaces as derive } from "../src/science/paces.ts";
import { easyRun, thresholdSession, vo2Session } from "../src/plan/session-templates.ts";

/**
 * ⚠️ DOES THE POST-RUN CARD DESCRIBE THE SESSION THAT ACTUALLY TOOK PLACE?
 *
 * The owner's question, after a real run-walk session. It found a card that told a beginner their
 * precisely-prescribed session was *"a run by feel"* — and then, one paragraph later, praised them
 * for *"pace and feel agreeing"* when no pace had been judged at all.
 *
 * The cause is worth remembering: `plannedPaceBandOf` returns null for a run-walk, and that is
 * CORRECT — each kilometre contains both running and walking, so it cannot be held to either pace.
 * What was wrong is that "no band" was rendered as "no prescription". Two different facts, one
 * sentence, and the one it chose was false.
 */
const html = readFileSync(new URL("../web/app.html", import.meta.url), "utf8");
function lift(name: string) {
  const at = html.indexOf("function " + name + "(");
  assert.ok(at >= 0, "not in the build: " + name);
  let d = 0;
  for (let i = html.indexOf("{", at); i < html.length; i++) {
    if (html[i] === "{") d++;
    else if (html[i] === "}") { d--; if (!d) return html.slice(at, i + 1); }
  }
  throw new Error("unbalanced braces in " + name);
}
const NAMES = ["isRunWalkShape", "plannedStepMeters", "paceWindowOf", "paceStampFor", "runWorkPace",
  "isStrideStep", "stepSecs", "sessionStepSecs", "withGeneratedWarmup", "plannedPaceBandOf",
  "plannedRpeBandOf", "runAnalysis", "runEvidenceConfidence", "splitsVsTargetHtml", "debriefParagraphs", "esc", "fmtPace",
  "fmtSec", "spanText", "workLabel", "stepTargetText", "stepChips", "structureRows", "sessionStepText"];
const M: any = new Function("warmupCardFor", "PACE_MODEL_VERSION",
  NAMES.map(lift).join(";\n") + "; return {" + NAMES.join(",") + "};")(
    (s: any) => buildWarmup(s, "beginner"), "1.0.0");

/** The exact session the owner ran: a beginner run-walk long session. */
function runWalkSession() {
  const plan = generatePlan(
    { daysPerWeek: 3, experience: "beginner", includeStrength: false, runWalk: true,
      recent: { distanceMeters: 5000, timeSeconds: 2400 } } as never,
    { distance: "10k", targetTimeSeconds: 5400, raceDateIso: "2027-02-07", startDateIso: "2026-08-07" },
  );
  for (const w of plan.weeks) for (const s of w.sessions) if (/run–walk/i.test(s.title)) return s;
  throw new Error("no run-walk session in the beginner plan");
}
const recordFor = (sess: any, over: any = {}) => {
  const live = M.withGeneratedWarmup(sess);
  return {
    id: "r", t: sess.title, type: sess.type, d: "7 Aug", dateIso: "2026-08-07",
    dist: 2.6, time: 1560, pace: 600, rpe: 4,
    // ⚠️ The REAL stamping function, not a hand-built approximation of it. Building the fixture by
    // hand is how a test drifts from the app: this one carried `pmix: true` where the app stamps
    // "walk", so it silently started exercising the interval wording instead of the run-walk one.
    ...M.paceStampFor(live), rband: M.plannedRpeBandOf(live),
    splits: [{ km: 1, sec: 615 }, { km: 2, sec: 598 }, { km: 3, sec: 590 }],
    steps: M.sessionStepText(live), route: [], ...over,
  };
};
const strip = (x: any) => String(x).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

test("⚠️ a run-walk session really is prescribed — the plan gives its running a pace", () => {
  // The premise. If the run steps carried no pace, "no set pace" would be true and there would be
  // nothing to fix; the whole finding rests on this.
  const sess: any = runWalkSession();
  const runStep = (sess.steps || []).find((s: any) => s.kind === "rep");
  assert.ok(runStep?.targetPaceSecPerKm,
    "the run-walk's running carries no pace, so the card's 'no set pace' would be honest");
  const walkStep = (sess.steps || []).find((s: any) => s.kind === "recovery");
  assert.ok(walkStep && !walkStep.targetPaceSecPerKm, "the walk should not carry a pace");
});

test("⚠️ the card never tells a run-walk runner their session was 'by feel'", () => {
  const run = recordFor(runWalkSession());
  assert.equal(run.pband, null, "a run-walk should NOT be judged by kilometre — it mixes run and walk");
  assert.equal(run.pmix, "walk", "the run-walk shape was not recognised, so the copy cannot be right");
  const a = M.runAnalysis(run);
  const prose = M.debriefParagraphs(run, a).map(strip).join(" ");
  const splits = strip(M.splitsVsTargetHtml(a));
  for (const [where, text] of [["debrief", prose], ["splits table", splits]] as const) {
    assert.ok(!/by feel/i.test(text), `the ${where} still calls a prescribed session "by feel": ${text}`);
    assert.ok(!/no set pace/i.test(text), `the ${where} still says the session had no set pace: ${text}`);
    assert.ok(/walk/i.test(text), `the ${where} does not explain why a split cannot judge it: ${text}`);
  }
});

test("⚠️ it never claims 'pace and feel agreeing' when no pace was judged", () => {
  // Two sentences on one screen contradicting each other is worse than the weaker one alone.
  for (const [what, run] of [
    ["run-walk", recordFor(runWalkSession())],
    ["free run", { id: "f", t: "Free run", type: "easy", dist: 5, time: 1800, pace: 360, rpe: 3,
      rband: { min: 2, max: 4 }, splits: [{ km: 1, sec: 360 }, { km: 2, sec: 355 }], route: [] }],
  ] as const) {
    const a = M.runAnalysis(run);
    const prose = M.debriefParagraphs(run, a).map(strip).join(" ");
    assert.ok(!a.band, `${what}: fixture has a band, so it cannot test this`);
    assert.ok(/Effort came in at/.test(prose), `${what}: the effort line is missing`);
    assert.ok(!/[Pp]ace and feel agreeing/.test(prose),
      `${what}: claims pace agreement with no pace band — "${prose}"`);
  }
});

// The verdict at the top of the run's page (and quoted by the next briefing), lifted as built with the real "what went
// well" list under it (maxHrEstimate only matters for heart rate, which these runs do not carry), and the sentence under
// the pace chart.
const WELL: any = new Function("maxHrEstimate", lift("rdWell") + "; return rdWell;")(() => 0);
const V: any = new Function("rdWell", lift("runVerdict") + "; return runVerdict;")(WELL);
const INTERPRET: any = new Function(lift("rdInterpretation") + "; return rdInterpretation;")();

/** Every session the plans hand out whose paces a kilometre cannot judge, found by the app's own stamp, not listed. */
function unjudgeableSessions(): any[] {
  const found = new Map<string, any>();
  const runners = [
    { daysPerWeek: 3, experience: "beginner", runWalk: true, recent: { distanceMeters: 5000, timeSeconds: 2400 }, distance: "10k", target: 5400 },
    { daysPerWeek: 4, experience: "intermediate", runWalk: false, recent: { distanceMeters: 5000, timeSeconds: 1500 }, distance: "10k", target: 3000 },
    { daysPerWeek: 5, experience: "advanced", runWalk: false, recent: { distanceMeters: 5000, timeSeconds: 1200 }, distance: "half", target: 5400 },
  ];
  for (const r of runners) {
    const plan = generatePlan(
      { daysPerWeek: r.daysPerWeek, experience: r.experience, includeStrength: false, runWalk: r.runWalk, recent: r.recent } as never,
      { distance: r.distance, targetTimeSeconds: r.target, raceDateIso: "2027-03-14", startDateIso: "2026-11-16" } as never,
    );
    for (const w of plan.weeks) for (const s of w.sessions) {
      if (M.paceStampFor(M.withGeneratedWarmup(s)).pmix && !found.has(s.title)) found.set(s.title, s);
    }
  }
  return [...found.values()];
}

test("⚠️ the verdict never calls a session of repeats or run–walk 'by feel' (pc-repverdict)", () => {
  // The debrief's paragraphs said the true thing; the verdict above them still said "A run by feel — this one had no
  // prescribed pace", and the next briefing quoted it ("your debrief said: A run by feel.").
  const sessions = unjudgeableSessions();
  const kinds = new Set(sessions.map((s) => M.paceStampFor(M.withGeneratedWarmup(s)).pmix));
  assert.ok(kinds.has("reps") && kinds.has("walk"), "the plans no longer hand out both repeats and run–walk, so this covers less than it says: " + [...kinds].join(", "));
  for (const sess of sessions) {
    const run = recordFor(sess);
    const v = V(run, M.runAnalysis(run));
    const said = v.headline + " — " + v.body.join(" ");
    assert.ok(!/by feel|no prescribed pace|no set pace/i.test(said), `"${sess.title}": the verdict calls a prescribed session unpaced: ${said}`);
    assert.match(v.headline, run.pmix === "walk" ? /run–walk/i : /repeats/i, `"${sess.title}": the verdict does not say what kind of session it was: ${said}`);
    assert.equal(v.state, "insufficientData", `"${sess.title}": the verdict judged kilometres that cannot judge it`);
    assert.ok(!v.chips.some((c: any) => c.k === "In range"), `"${sess.title}": an in-range chip with no range to be in`);
    // And nothing under it praises the kilometres' pace it has just said it cannot judge (the fixture's splits are even,
    // and quicker at the end, so both would fire).
    assert.ok(!v.well.some((w: string) => /even|quicker than you started/i.test(w)), `"${sess.title}": praised for kilometre pace it cannot judge: ${v.well.join("; ")}`);
    const chart = INTERPRET(run, M.runAnalysis(run));
    assert.ok(!/controlled run|terrain and wind|drifted|quicker than the front/i.test(chart), `"${sess.title}": the chart reads its mixed kilometres as one pace: ${chart}`);
    assert.match(chart, /mixes/, `"${sess.title}": the chart does not say why its splits wander: ${chart}`);
  }
});

test("an evenly run continuous session is still praised for it", () => {
  const even: any = { id: "e", type: "easy", dist: 3, time: 930, pace: 310, pband: { minSecPerKm: 300, maxSecPerKm: 320 },
    pwin: null, pmix: null, rband: { min: 2, max: 4 }, splits: [{ km: 1, sec: 310 }, { km: 2, sec: 308 }, { km: 3, sec: 312 }], route: [] };
  const a = M.runAnalysis(even);
  assert.ok(WELL(even, a).includes("Pace was even throughout"), "an even run lost its praise");
  assert.match(INTERPRET(even, a), /controlled run/, "an even run lost its chart sentence");
});

test("a run with genuinely no prescribed pace is still 'A run by feel' in the verdict", () => {
  const free: any = { id: "f", t: "Free run", type: "easy", dist: 5, time: 1800, pace: 360, pband: null, pwin: null, pmix: null,
    splits: [{ km: 1, sec: 360 }, { km: 2, sec: 355 }], route: [] };
  assert.equal(V(free, M.runAnalysis(free)).headline, "A run by feel", "an unprescribed run lost its honest verdict");
});

test("a genuinely by-feel run still says so", () => {
  // ⚠️ The fix must not silence the honest case. A free run really has no prescription.
  const free: any = { id: "f", t: "Free run", type: "easy", dist: 5, time: 1800, pace: 360,
    splits: [{ km: 1, sec: 360 }, { km: 2, sec: 355 }], route: [] };
  const prose = M.debriefParagraphs(free, M.runAnalysis(free)).map(strip).join(" ");
  assert.match(prose, /by feel/i, "a free run no longer says it was by feel");
});

test("a paced session still gets judged, and praised only when earned", () => {
  // ⚠️ The other direction: nothing here may weaken the judging of an ordinary prescribed run, and
  // the project's no-unconditional-praise rule still applies.
  const band = { minSecPerKm: 300, maxSecPerKm: 320 };
  const onTarget: any = { id: "a", type: "easy", dist: 3, time: 930, pace: 310, rpe: 3, pband: band,
    rband: { min: 2, max: 4 }, splits: [{ km: 1, sec: 310 }, { km: 2, sec: 308 }, { km: 3, sec: 312 }], route: [] };
  const tooFast: any = { ...onTarget, id: "b",
    splits: [{ km: 1, sec: 250 }, { km: 2, sec: 248 }, { km: 3, sec: 252 }] };
  const good = M.debriefParagraphs(onTarget, M.runAnalysis(onTarget)).map(strip).join(" ");
  const bad = M.debriefParagraphs(tooFast, M.runAnalysis(tooFast)).map(strip).join(" ");
  assert.match(good, /inside the target band/i, "an on-target run is no longer recognised");
  assert.match(good, /[Pp]ace and feel agreeing/, "a genuinely paced run lost the pace-agreement line");
  assert.ok(!/inside the target band/i.test(bad), "a run 60s/km too fast is praised for being in band");
  assert.match(bad, /quicker than the plan asked/i, "a too-fast run is not told so");
});

test("⚠️ an interval session run PERFECTLY is not reported as failed", () => {
  // ⚠️ A kilometre of "10 × 1′ hard / 1′ jog" contains repetitions AND jog recoveries, so it can
  // never sit inside the repetition band. Judged that way, a runner who hit every single rep was
  // told "0 of 7 on target · 7 kilometres came in slower than the band". Measured across 196
  // sessions, 192 failed to report as on-target under flawless execution and 14 scored zero.
  // The engine already knew: src/adapt/training-flags.ts excludes these types because "interval
  // sessions average across recoveries, so their mean pace says nothing".
  const paces = derive({ distanceMeters: 5000, timeSeconds: 1410 });
  for (const sess of [vo2Session(paces, 1), vo2Session(paces, 3), thresholdSession(paces, 2)]) {
    const live = M.withGeneratedWarmup(sess);
    const stamp = M.paceStampFor(live);
    const reps = (live.steps || []).filter((s: any) => s.kind === "rep");
    const recs = (live.steps || []).filter((s: any) => s.kind === "recovery" && s.targetPaceSecPerKm);
    if (!reps.length || !recs.length) continue;             // not an interval shape
    assert.equal(stamp.pband, null,
      `"${(sess as any).title}": still judging whole kilometres against the repetition band`);
    assert.equal(stamp.pmix, "reps", `"${(sess as any).title}": not recognised as scattered work`);
    // And the card must then say something true rather than nothing.
    const run: any = { type: sess.type, ...stamp, rpe: 7, rband: { min: 6, max: 8 },
      splits: [{ km: 1, sec: 420 }, { km: 2, sec: 400 }, { km: 3, sec: 410 }] };
    const a = M.runAnalysis(run);
    assert.equal(a.rows.filter((r: any) => r.verdict !== "none").length, 0,
      "kilometres are still being scored against a band that does not apply to them");
    const prose = M.debriefParagraphs(run, a).map(strip).join(" ");
    assert.ok(!/by feel/i.test(prose), `an interval session is called "by feel": ${prose}`);
    assert.match(prose, /recover/i, `the card does not explain why a split cannot judge it: ${prose}`);
  }
});

test("⚠️ the warm-up is not judged as if it were the session", () => {
  // ⚠️ A session that carries a warm-up includes minutes of mobilising that cover no ground at all.
  // Those opening kilometres were compared to the work band — and worse, the whole outing's average
  // was fed to the adaptive engine, which measured two perfectly-executed easy runs as grounds for
  // re-anchoring the plan two minutes per kilometre slower.
  //
  // ⚠️ THE FIXTURE MOVED FROM AN EASY RUN TO A THRESHOLD ONE (2026-08-07), and it had to. Easy, long
  // and recovery runs no longer carry a warm-up at all (the owner's decision), so for those the judged
  // window correctly DOES start at metre zero — there is nothing in front of the work to exclude.
  // Leaving the easy fixture here would have turned a real guard into a demand that the app reinstate
  // the very thing that was removed. The defect it protects against is untouched: a threshold session
  // still opens with fifteen minutes that must not be scored as the tempo.
  const paces = derive({ distanceMeters: 5000, timeSeconds: 1410 });
  // Variant 9 is "25′ continuous tempo" — deliberately the CONTINUOUS threshold format, because
  // paceStampFor judges a run by its longest continuous step and a reps-based session has none to
  // find. Picked by sweeping the pool rather than assumed: variants 0–8, 10 and 12+ are all reps.
  const live = M.withGeneratedWarmup(thresholdSession(paces, 9));
  const stamp = M.paceStampFor(live);
  assert.ok(stamp.pband, "a threshold session should still be judged");
  assert.ok(stamp.pwin && stamp.pwin.s > 0,
    "the judged window starts at metre zero — the warm-up is being scored as the session");

  // ...and the other half of the same rule, which only became statable once the frame was removed:
  // a run with NO warm-up must be judged from its first metre, not from some inherited offset.
  const bare = M.withGeneratedWarmup(easyRun(paces, 32));
  assert.ok(!(bare.steps || []).some((st: any) => st.kind === "warmup"),
    "an easy run should carry no warm-up step at all now");
  const bareStamp = M.paceStampFor(bare);
  assert.ok(bareStamp.pband, "an ordinary easy run should still be judged");
  assert.equal(bareStamp.pwin && bareStamp.pwin.s, 0,
    "a run with no warm-up must be judged from its first metre");
  // A run held exactly on the band throughout its WORK, with a slower warm-up in front.
  // ⚠️ THE SPLITS ARE DERIVED FROM THE FIXTURE'S OWN WINDOW, not written out by hand. Hand-sized for
  // an easy run's two-minute opening, they silently stopped testing anything the moment the fixture
  // became a session with a fifteen-minute one: three of the four kilometres fell inside the warm-up
  // and the assertion measured the window rather than the judging. Generated from `pwin` it holds for
  // any fixture, which is the property a guard needs when the thing it guards keeps moving.
  const mid = (stamp.pband.minSecPerKm + stamp.pband.maxSecPerKm) / 2;
  const warmKm = Math.ceil(stamp.pwin.s / 1000);
  const workKm = 4;
  const splits = [];
  for (let k = 1; k <= warmKm; k++) splits.push({ km: k, sec: Math.round(mid + 90) });
  for (let k = 1; k <= workKm; k++) splits.push({ km: warmKm + k, sec: Math.round(mid) });
  const run: any = { type: "easy", ...stamp, rpe: 3, rband: { min: 2, max: 3 },
    avgPaceSec: Math.round((warmKm * (mid + 90) + workKm * mid) / (warmKm + workKm)),
    splits };
  const a = M.runAnalysis(run);
  assert.equal(a.rows[0].verdict, "none", "the warm-up kilometre is still being scored");
  assert.ok(a.inBand >= workKm - 1,
    `only ${a.inBand} of the ${workKm} work kilometres counted as on target`);
  // ⚠️ And the adaptive engine must see the WORK pace, not the whole outing.
  const work = M.runWorkPace(run);
  assert.ok(work && Math.abs(work - mid) < 5,
    `the adaptive engine is fed ${work}s/km for a run held at ${Math.round(mid)}s/km`);
  assert.ok(work < run.avgPaceSec, "the work pace is not distinguished from the whole outing");
});

test("⚠️ the adaptive engine is WIRED to the work pace, not just able to compute it", () => {
  // ⚠️ Written as a check on runWorkPace alone, this passed with the wiring deliberately reverted —
  // the helper was right and nothing called it. Both consumers of a run's average pace decide whether
  // to re-anchor the runner's whole plan, so both are named here explicitly.
  // ⚠️ B1 (2026-10-02) ROUTED BOTH THROUGH ONE TEST FOR A RUN ADDED BY HAND, which feeds no pace at all
  // (one typed time covers the whole outing). The invariant is unchanged and still pinned: where a pace IS
  // fed, it is runWorkPace(r) — never r.avgPaceSec.
  const fo = lift("flagObservations"), wr = lift("currentWeeklyReview");
  assert.match(fo, /const work = typed \? null : runWorkPace\(r\);/,
    "flagObservations feeds the whole outing's average pace again — warm-up minutes included");
  assert.match(fo, /avgPaceSecPerKm: work,/, "flagObservations no longer feeds the work pace it computed");
  assert.match(wr, /avgPaceSecPerKm: r\.manual \? null : runWorkPace\(r\)/,
    "currentWeeklyReview feeds the whole outing's average pace again — warm-up minutes included");
  for (const body of [fo, wr]) {
    assert.ok(!/avgPaceSecPerKm: r\.avgPaceSec/.test(body), "a consumer still reads r.avgPaceSec directly");
  }
  // And the implied fitness estimate, which is what actually moves the plan.
  assert.match(fo, /implied5kSeconds: work \? impliedRecentFromRun\(r\.type, work\) : null/,
    "the implied 5k is still derived from the whole outing");
});
