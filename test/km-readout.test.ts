import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ALL_PROMPTS, COACH_IDS } from "../src/live/coach-prompts.ts";

/**
 * THE KILOMETRE READOUT AND THE THIRTY-SECOND WARNING (owner, 2026-11-24).
 *
 *  1. "On the voice cues, I would like an update on the pace of the last KM and the average KM each time i hit a
 *     new KM." — "Kilometre four. Last kilometre, five minutes forty-three. Average pace, five minutes fifty." in
 *     the coach's recorded voice, on a phone run (checkSplits → coachRouteCue), on a watch run in the hand (the
 *     wrist's numbers → __interunWatchCue) and on a watch run with the phone in a pocket (Swift, from the cue map).
 *  2. "30 seconds before the end of a section/beginning of a new one it should tell me to prepare for the next
 *     section, or if its the last section that i'm 30 seconds from the session ending." — section-ending and
 *     session-ending, from the page (coachPrepTick), the locked phone's schedule and the wrist (prepTick).
 *
 * The real functions are lifted out of the built page and driven; Swift is held to the page's rules by source.
 */

const PAGE = fileURLToPath(new URL("../web/app.html", import.meta.url));
const IOS = fileURLToPath(new URL("../ios/", import.meta.url));

function appScript(): string {
  const html = readFileSync(PAGE, "utf8");
  const marker = html.indexOf("function coachSplitIds(");
  assert.ok(marker >= 0, "coachSplitIds is not in the build — run node web/app.ts");
  return html.slice(html.lastIndexOf("<script>", marker) + 8, html.indexOf("</script>", marker));
}
const SRC = appScript();
function braceFrom(code: string, at: number): string {
  let d = 0;
  for (let i = code.indexOf("{", at); i < code.length; i++) {
    if (code[i] === "{") d++;
    else if (code[i] === "}" && --d === 0) return code.slice(at, i + 1);
  }
  throw new Error("unbalanced braces");
}
function fnBody(name: string): string {
  const at = SRC.indexOf("\nfunction " + name + "(");
  assert.ok(at >= 0, "not a top-level function in the build: " + name);
  return braceFrom(SRC, at + 1);
}
function constStmt(name: string): string {
  const m = new RegExp("\\nconst " + name + " = [^;]+;").exec(SRC);
  assert.ok(m, "const not found in the build: " + name);
  return m[0];
}
const swift = (f: string) => readFileSync(IOS + f, "utf8").replace(/(^|[^:"\\])\/\/[^\n]*/g, "$1 ");
function swiftBody(code: string, anchor: string): string {
  const at = code.indexOf(anchor);
  assert.ok(at >= 0, "not found in the Swift source: " + anchor);
  return braceFrom(code, at);
}

const ids = (() => {
  const make = new Function(["coachSplitIds", "paceFragmentIds", "coachSplitText", "paceWords"].map(fnBody).join("\n") +
    "\nreturn { coachSplitIds, coachSplitText };");
  return make() as { coachSplitIds: (k: number, s: number, a: number) => string[] | null;
    coachSplitText: (k: number, s: number, a: number) => string };
})();

/* ---- 1. The kilometre readout ------------------------------------------------------------------ */

test("the readout says the kilometre, the last kilometre and the average — in that order, from the number bank", () => {
  assert.deepEqual(ids.coachSplitIds(4, 343, 350),
    ["frag_kilometre", "num_4", "frag_last_km", "min_5", "num_43", "frag_average", "min_5", "num_50"]);
  // A round minute is one clip, never "five minutes nought".
  assert.deepEqual(ids.coachSplitIds(2, 300, 330), ["frag_kilometre", "num_2", "frag_last_km", "min_5", "frag_average", "min_5", "num_30"]);
  // The words for the device voice say the same thing.
  assert.equal(ids.coachSplitText(4, 343, 350), "Kilometre 4. Last kilometre, 5 minutes 43. Average pace, 5 minutes 50.");
});

test("no average at the first kilometre, where it IS the split", () => {
  assert.deepEqual(ids.coachSplitIds(1, 362, 362), ["frag_kilometre", "num_1", "frag_last_km", "min_6", "num_2"]);
  assert.doesNotMatch(ids.coachSplitText(1, 362, 362), /Average/);
});

test("BLOCKER: a pace the bank cannot say, or no human could run, is never read out", () => {
  assert.equal(ids.coachSplitIds(3, 140, 300), null, "a 2:20 kilometre was read out");
  assert.equal(ids.coachSplitIds(3, 1259.6, 300), null, "a pace rounding to 21:00 was read out with no clip for it");
  assert.equal(ids.coachSplitIds(3, 0, 300), null);
  // An average the bank cannot say is left out, not the whole readout.
  assert.deepEqual(ids.coachSplitIds(3, 400, 1300), ["frag_kilometre", "num_3", "frag_last_km", "min_6", "num_40"]);
  // Past the number bank's fifty-nine the count is dropped, not mis-spoken.
  assert.deepEqual(ids.coachSplitIds(60, 400, 400)!.slice(0, 1), ["frag_last_km"]);
});

test("BLOCKER: every clip the readout can ask for is recorded, for every coach", () => {
  const can = new Set<string>();
  for (let km = 1; km <= 60; km++) for (let s = 150; s < 1260; s += 1) (ids.coachSplitIds(km, s, s + 7) || []).forEach((x) => can.add(x));
  const manifest = JSON.parse(readFileSync(fileURLToPath(new URL("../docs/voices/manifest.json", import.meta.url)), "utf8"));
  const have = new Set(manifest.clips.map((c: { coach: string; id: string }) => c.coach + "/" + c.id));
  for (const coach of COACH_IDS) for (const id of can) assert.ok(have.has(coach + "/" + id), coach + " has no clip " + id);
  // And they are fragments — recorded flat, never a cue that could be picked by a trigger.
  for (const id of can) assert.equal(ALL_PROMPTS.find((p) => p.id === id)?.trigger, "fragment", id + " is not a fragment");
});

test("BLOCKER: the pocketed phone can find every one of those clips — the cue map carries the whole bank", () => {
  const can = new Set<string>();
  for (let km = 1; km <= 60; km++) for (let s = 150; s < 1260; s += 1) (ids.coachSplitIds(km, s, s) || []).forEach((x) => can.add(x));
  const watchIds = (new Function("RC", fnBody("coachWatchClipIds") + "\nreturn coachWatchClipIds;")({ ALL_PROMPTS }) as () => string[])();
  for (const id of can) assert.ok(watchIds.includes(id), "the cue map does not carry " + id + ", so Swift cannot say it");
  // Filed under "clip:", a key no trigger can be — playWatchCue must never mistake a number for a cue.
  assert.match(fnBody("coachPushWatchCueMap"), /coachWatchClipIds\(\)\.forEach[\s\S]*?map\["clip:" \+ id\] = \[c\.file\]/);
});

test("BLOCKER: Swift builds the same sentence as the page — same bounds, same ids, same order", () => {
  const sw = swift("InteRun/CoachAudioService.swift");
  const body = swiftBody(sw, "static func splitClipIds(").replace(/\s+/g, " ");
  const page = fnBody("coachSplitIds").replace(/\s+/g, " ");
  // The bounds: 2:30 to under 21:00, the count up to fifty-nine, no average at the first kilometre.
  assert.match(body, /s >= 150 && s < 1260/);
  assert.match(page, /r >= 150 && r < 1260/);
  assert.match(body, /km >= 1 && km <= 59/);
  assert.match(page, /km >= 1 && km <= 59/);
  assert.match(body, /km > 1 && ok\(avg\)/);
  assert.match(page, /km > 1 && ok\(avgSec\)/);
  // The ids, in the order each side appends them.
  const order = (s: string) => [...s.matchAll(/"(frag_[a-z_]+)"/g)].map((m) => m[1]);
  assert.deepEqual(order(body), order(page), "the two sides say the parts in a different order");
  assert.deepEqual(order(body), ["frag_kilometre", "frag_last_km", "frag_average"]);
  // A pace is "min_M" then "num_S" unless S is nought — the page's paceFragmentIds, in Swift.
  assert.match(body, /s % 60 == 0 \? \["min_\\\(s \/ 60\)"\] : \["min_\\\(s \/ 60\)", "num_\\\(s % 60\)"\]/);
});

/** coachSplitReadout with its world stubbed, reporting what it did. */
function readout(o: { hidden?: boolean; seqOk?: boolean; current?: boolean; seq?: number; enabled?: boolean }) {
  const did: string[] = [];
  const COACH: Record<string, unknown> = { current: o.current ? { id: "x" } : null, seq: o.seq || 0, pendingNums: null, numT: 0,
    cfg: { volume: 1 } };
  const make = new Function("COACH", "document", "coachEnabled", "coachTrigger", "coachNativeSeqOk", "coachNativeSeq",
    "coachFlushNumbers", "setTimeout", "clearTimeout",
    ["coachSplitReadout", "coachSplitIds", "coachSplitText", "paceFragmentIds", "paceWords"].map(fnBody).join("\n") +
    "\nreturn coachSplitReadout;");
  const fn = make(COACH, { hidden: !!o.hidden }, () => o.enabled !== false,
    (t: string) => did.push("trigger:" + t), () => !!o.seqOk, (x: string[]) => { did.push("native:" + x.length); return true; },
    () => { did.push("flush:" + ((COACH.pendingNums as { ids: string[] } | null)?.ids || []).join(",")); return true; },
    (f: () => void, ms: number) => { did.push("wait:" + ms); return 1; }, () => {}) as (...a: number[]) => boolean;
  return { took: fn(4, 343, 350, 0, 0), did, COACH };
}

test("a measured kilometre is read out at once when nothing else is sounding", () => {
  const r = readout({});
  assert.equal(r.took, true);
  assert.deepEqual(r.did, ["flush:frag_kilometre,num_4,frag_last_km,min_5,num_43,frag_average,min_5,num_50"]);
});

test("it waits for a line already sounding instead of cutting it off", () => {
  const busy = readout({ current: true });
  assert.deepEqual(busy.did, ["wait:6000"], "the readout talked over the coach, or was dropped");
  assert.ok(busy.COACH.pendingNums, "nothing is waiting for coachOnEnded to flush");
  const seq = readout({ seq: 3 });
  assert.deepEqual(seq.did, ["wait:400"], "the readout cut a stitched sentence off mid-word");
});

test("with the page hidden it goes to Swift whole — but only on a build that says it can take it", () => {
  assert.deepEqual(readout({ hidden: true, seqOk: true }).did, ["native:8"]);
  assert.match(readout({ hidden: true, seqOk: false }).did[0]!, /^flush:/, "an older build was handed an action it drops");
  assert.match(fnBody("coachNativeSeqOk"), /window\.__interunCoachNativeSeq/);
  const host = readFileSync(IOS + "InteRun/WebHost.swift", "utf8");
  assert.match(host, /window\.__interunCoachNativeSeq = 1;/, "WebHost never sets the flag, so the page never uses the native sentence");
  assert.match(swift("InteRun/CoachAudioService.swift"), /case "playSeq":[\s\S]*?playSequence\(files, volume: vol\)/,
    "Swift has no playSeq action for the flag to promise");
});

test("the coach off means nothing at all", () => {
  assert.deepEqual(readout({ enabled: false }).did, []);
});

test("a split the app could not time gets the plain line, never a number", () => {
  const did: string[] = [];
  const route = new Function("LIVE", "coachEnabled", "liveNowMs", "coachTrigger", "coachSplitReadout",
    fnBody("coachRouteCue") + "\nreturn coachRouteCue;")(
    { session: { type: "easy" } }, () => true, () => 600000,
    (t: string) => did.push("line:" + t), (km: number, s: number) => did.push("readout:" + km + ":" + s)) as (c: unknown) => void;
  route({ kind: "split", km: 3, splitSec: 0, avgSec: 330 });
  route({ kind: "split", km: 4, splitSec: 342, avgSec: 333 });
  assert.deepEqual(did, ["line:milestone-distance", "readout:4:342"]);
});

test("BLOCKER: the split cue carries the numbers the log prints — and none for a kilometre it could not time", () => {
  const cues: Record<string, number>[] = [];
  const LIVE: Record<string, unknown> = { mode: "gps", dist: 2000, pendM: 0, kmDone: 1, lastKmMs: 330000, splits: [] };
  let now = 660000;
  const check = new Function("LIVE", "liveNowMs", "liveCue", "fmtPace",
    ["checkSplits", "liveDistM"].map(fnBody).join("\n") + "\nreturn checkSplits;")(
    LIVE, () => now, (c: Record<string, number>) => cues.push(c), (s: number) => String(Math.round(s))) as (at?: number) => void;
  check();
  assert.equal(cues[0]!.km, 2);
  assert.equal(cues[0]!.splitSec, 330);
  assert.equal(cues[0]!.avgSec, 330, "the average is not the clock at this kilometre over the kilometres run");
  // One fix crossing two kilometres: both are an estimate, so no number is read out.
  LIVE.dist = 4000; now = 1300000;
  check();
  assert.equal(cues[1]!.km, 4);
  assert.equal(cues[1]!.splitSec, 0, "an estimated split was handed to the coach to read out");
});

test("a watch run's kilometre is read out in the hand, and an older watch still gets its line", () => {
  const at = SRC.indexOf("window.__interunWatchCue = function");
  const body = braceFrom(SRC, at).replace(/^window\.__interunWatchCue = /, "const handler = ");
  const did: string[] = [];
  const make = new Function("coachEnabled", "WATCH_COUNT_CLIPS", "coachLoadManifest", "WATCH_LIVE", "coachTrigger",
    "coachSplitReadout", "coachUnlock", "coachSayId", "speakCountIn", body + ";\nreturn handler;");
  const h = make(() => true, {}, () => ({ then: (f: () => void) => f() }), { type: "long", sec: 900, state: "running" },
    (t: string) => did.push("line:" + t), (k: number, s: number, a: number) => did.push("readout:" + [k, s, a].join(",")),
    () => {}, () => {}, () => {}) as (t: string, x: string, s?: unknown) => void;
  h("milestone-distance", "Kilometre 3…", [3, 341, 352]);
  h("milestone-distance", "");
  h("milestone-distance", "", [3, 0, 352]);
  assert.deepEqual(did, ["readout:3,341,352", "line:milestone-distance", "line:milestone-distance"]);
});

test("BLOCKER: a stitched sentence plays on a watch run, which has no LIVE", () => {
  const live = (L: unknown, W: unknown) =>
    (new Function("LIVE", "WATCH_LIVE", fnBody("coachRunLive") + "\nreturn coachRunLive();")(L, W) as boolean);
  assert.equal(live(null, { state: "running" }), true, "the wrist's readout is stopped before its first word");
  assert.equal(live(null, { state: "paused" }), false);
  assert.equal(live(null, null), false);
  assert.equal(live({ done: false, pauseStart: 0 }, null), true);
  assert.equal(live({ done: false, pauseStart: 5 }, null), false);
  assert.match(fnBody("coachSaySequence"), /if \(!coachRunLive\(\)\) \{ release\(\); return; \}/);
  assert.match(fnBody("coachFlushNumbers"), /if \(!coachRunLive\(\)\)/);
});

test("BLOCKER: the pocketed phone plays the wrist's readout itself, and a step change still beats it", () => {
  const bridge = swift("InteRun/WatchBridge.swift");
  const fwd = swiftBody(bridge, "private func forwardCue(");
  assert.ok(fwd.indexOf("playWatchSplit(") > 0 && fwd.indexOf("playWatchSplit(") < fwd.indexOf("playWatchCue(trigger)"),
    "the plain line is tried before the readout, so the numbers are never said");
  assert.match(fwd, /window\.__interunWatchCue\(\\"\\\(safe\(trigger\)\)\\", \\"\\\(safe\(text\)\)\\", \\\(nums\)\)/,
    "the numbers are not handed to the page when the phone is in the hand");
  // Both of WatchBridge's ways in carry the numbers.
  assert.equal((bridge.match(/let split = Self\.splitNumbers\(message\["split"\]\)/g) || []).length, 2);
  const svc = swift("InteRun/CoachAudioService.swift");
  const cue = swiftBody(svc, "func playWatchCue(");
  assert.match(cue, /player\?\.isPlaying == true, !seqActive,/, "a readout in flight suppresses the next step's announcement");
  // A missing number means the plain line, never half a sentence.
  assert.match(swiftBody(svc, "func playWatchSplit("), /guard let f = cueMap\["clip:" \+ id\]\?\.first else \{[\s\S]*?return false/);
  // And the sentence carries on clip to clip from the player's own end.
  assert.match(swiftBody(svc, "func audioPlayerDidFinishPlaying("), /if seqActive \{[\s\S]*?seqQueue\.removeFirst\(\)[\s\S]*?playFile\(next, volume: seqVolume\)/);
});

test("the wrist's own voice says the numbers when the phone cannot", () => {
  const wm = swift("InteRunWatch/WorkoutManager.swift");
  assert.match(swiftBody(wm, "static func splitWords("), /"Kilometre \\\(km\)\. Last kilometre, \\\(WorkoutVoice\.spokenPace\(split\)\)\."/);
  // WorkoutVoice.fallback says a cue's text first, so the readout's words reach the wrist's voice.
  assert.match(swiftBody(swift("InteRunWatch/WorkoutVoice.swift"), "func fallback("), /if let text, !text\.isEmpty \{ say\(text\); return \}/);
});

/* ---- 2. Thirty seconds before a section ends -------------------------------------------------- */

const PREP_FNS = ["coachPrepTick", "coachPrepLeft", "coachPrepScheduled", "coachPrepTrigger"];
const PREP_CONSTS = ["PREP_LEAD_S", "PREP_MIN_SECTION_S"];
type Snap = { step?: Record<string, unknown>; stepElapsedSeconds?: number; stepProgress?: number;
  lapPaceSecPerKm?: number; currentPaceSecPerKm?: number };
function prep(steps: Record<string, unknown>[]) {
  const said: string[] = [];
  const COACH: Record<string, unknown> = { prepKey: "", seq: 0 };
  const LIVE = { session: { steps } };
  const make = new Function("COACH", "LIVE", "coachTrigger", PREP_FNS.map(fnBody).join("\n") + "\n" +
    PREP_CONSTS.map(constStmt).join("\n") + "\nreturn coachPrepTick;");
  const tick = make(COACH, LIVE, (t: string) => said.push(t)) as (s: Snap, type: string, now: number, quiet: boolean) => boolean;
  return { said, COACH, tick: (s: Snap, quiet = false) => tick(s, "easy", 0, quiet) };
}
const view = (i: number, total: number, st: Record<string, unknown>) => ({ index: i, total, kind: "steady",
  gate: st.durationSeconds ? "time" : "distance", targetSeconds: st.durationSeconds, targetMeters: st.distanceMeters });

test("a section of five minutes is warned once, thirty seconds before it ends", () => {
  const steps = [{ durationSeconds: 600 }, { durationSeconds: 300 }, { durationSeconds: 600 }];
  const p = prep(steps);
  const at = (el: number) => p.tick({ step: view(1, 3, steps[1]!), stepElapsedSeconds: el });
  at(200); at(269);
  assert.deepEqual(p.said, [], "warned more than thirty seconds out");
  at(271);
  assert.deepEqual(p.said, ["section-ending"]);
  at(280); at(290);
  assert.deepEqual(p.said, ["section-ending"], "warned twice for one section");
});

test("the last section says the session is nearly over instead — a one-step run included", () => {
  const steps = [{ durationSeconds: 600 }, { durationSeconds: 1800 }];
  const p = prep(steps);
  p.tick({ step: view(1, 2, steps[1]!), stepElapsedSeconds: 1775 });
  assert.deepEqual(p.said, ["session-ending"]);
  const one = [{ durationSeconds: 1800 }];
  const q = prep(one);
  q.tick({ step: view(0, 1, one[0]!), stepElapsedSeconds: 1771 });
  assert.deepEqual(q.said, ["session-ending"], "his 30-minute long run is not told it is nearly done");
});

test("a short section is never warned, and a warning too late to help is dropped", () => {
  const steps = [{ durationSeconds: 45 }, { durationSeconds: 300 }];
  const p = prep(steps);
  for (let el = 0; el < 45; el++) p.tick({ step: view(0, 2, steps[0]!), stepElapsedSeconds: el });
  assert.deepEqual(p.said, [], "a 45-second section was warned before it had begun");
  // First seen with seven seconds left (a frozen page, a late wake): spent, not said.
  p.tick({ step: view(1, 2, steps[1]!), stepElapsedSeconds: 293 });
  p.tick({ step: view(1, 2, steps[1]!), stepElapsedSeconds: 294 });
  assert.deepEqual(p.said, []);
});

test("a section set in metres is timed at the pace the runner is holding, and silent without one", () => {
  const steps = [{ distanceMeters: 1000 }, { durationSeconds: 120 }, { distanceMeters: 1000 }];
  const p = prep(steps);
  // 1 km at 5:00/km: 100 m left is 30 s.
  p.tick({ step: view(0, 3, steps[0]!), stepProgress: 0.8, lapPaceSecPerKm: 300 });
  assert.deepEqual(p.said, [], "warned with 60 seconds to go");
  p.tick({ step: view(0, 3, steps[0]!), stepProgress: 0.91, lapPaceSecPerKm: 300 });
  assert.deepEqual(p.said, ["section-ending"]);
  const q = prep(steps);
  q.tick({ step: view(0, 3, steps[0]!), stepProgress: 0.95 });
  q.tick({ step: view(0, 3, steps[0]!), stepProgress: 0.95, lapPaceSecPerKm: 90 });
  assert.deepEqual(q.said, [], "a guessed or impossible pace became a spoken \"thirty seconds\"");
});

test("it waits out a sentence in flight — but not so long the moment passes", () => {
  const steps = [{ durationSeconds: 300 }, { durationSeconds: 300 }];
  const p = prep(steps);
  p.COACH.seq = 4;
  p.tick({ step: view(0, 2, steps[0]!), stepElapsedSeconds: 272 });
  assert.deepEqual(p.said, [], "the warning cut a kilometre readout off mid-word");
  p.tick({ step: view(0, 2, steps[0]!), stepElapsedSeconds: 286 });
  assert.deepEqual(p.said, ["section-ending"], "the warning was lost behind a long sentence");
});

test("BLOCKER: on the locked phone a timed section's warning is the schedule's; one in metres is still the page's", () => {
  const steps = [{ durationSeconds: 300 }, { distanceMeters: 1000 }, { durationSeconds: 300 }];
  const p = prep(steps);
  p.tick({ step: view(0, 3, steps[0]!), stepElapsedSeconds: 275 }, true);
  assert.deepEqual(p.said, [], "the page and Swift both said it");
  assert.equal(p.COACH.prepKey, "0", "the page did not spend the slot, so it says it again on unlock");
  p.tick({ step: view(1, 3, steps[1]!), stepProgress: 0.92, lapPaceSecPerKm: 330 }, true);
  assert.deepEqual(p.said, ["section-ending"], "nobody said the warning for a section in metres");
  // After a section in metres, even a timed section's moment is a prediction — the page keeps it.
  p.tick({ step: view(2, 3, steps[2]!), stepElapsedSeconds: 276 }, true);
  assert.deepEqual(p.said, ["section-ending", "session-ending"]);
});

/** The locked-phone schedule for these steps, as [trigger, at seconds]. */
function schedule(steps: Record<string, unknown>[], elapsed: number, prepKey = "") {
  const posts: { action: string; cues?: { id: string; inMs: number }[] }[] = [];
  const COACH = { techSlot: 99, keepSlot: 99, halfwayDone: true, schedPosted: false, prepKey };
  const LIVE = { started: true, done: false, mode: "gps", session: { type: "intervals", steps, estimatedDurationSeconds: 0 },
    rt: { snapshot: () => ({ distanceMeters: 0 }) } };
  const names = ["coachNativeSchedule", "coachNameForId", "coachScheduleReminders", "stepSecs", "coachStepTrigger", "sessionDistanceDriven",
    "coachTechType", "coachTechSlot", "coachTechAt", "coachKeepType", "coachKeepSlot", "coachKeepAt"].concat(PREP_FNS);
  const consts = ["COACH_TECH_FIRST_S", "COACH_TECH_EVERY_S", "COACH_KEEP_FROM", "COACH_KEEP_EVERY_S"].concat(PREP_CONSTS);
  const run = new Function("COACH", "LIVE", "coachNativeAvailable", "coachEnabled", "coachNativePost", "coachSchedulePick",
    "liveNowMs", names.map(fnBody).join("\n") + "\n" + consts.map(constStmt).join("\n") + "\nreturn coachNativeSchedule;")(
    COACH, LIVE, () => true, () => true, (m: (typeof posts)[number]) => posts.push(m),
    (t: string, i: number) => ({ id: t + "#" + i, file: t + ".mp3" }), () => elapsed * 1000) as () => void;
  run();
  const cues = posts.filter((x) => x.action === "schedule").slice(-1)[0]!.cues!;
  return cues.map((c) => [c.id.split("#")[0], elapsed + c.inMs / 1000] as [string, number])
    .filter((c) => c[0] === "section-ending" || c[0] === "session-ending");
}

test("BLOCKER: the locked phone's schedule warns each timed section thirty seconds out, and the session at its end", () => {
  const steps = [{ kind: "warmup", durationSeconds: 600 }, { kind: "rep", durationSeconds: 180 },
    { kind: "recovery", durationSeconds: 90 }, { kind: "rep", durationSeconds: 180 }, { kind: "cooldown", durationSeconds: 300 }];
  assert.deepEqual(schedule(steps, 10), [["section-ending", 570], ["section-ending", 750], ["section-ending", 840],
    ["section-ending", 1020], ["session-ending", 1320]]);
  // A warning the page has already said is not handed over again on the next re-push.
  assert.deepEqual(schedule(steps, 575, "0").map((c) => c[1]), [750, 840, 1020, 1320]);
});

test("BLOCKER: nothing after a section in metres is scheduled — its moment would be a guess", () => {
  const steps = [{ kind: "warmup", durationSeconds: 600 }, { kind: "rep", distanceMeters: 1000 },
    { kind: "recovery", durationSeconds: 120 }, { kind: "cooldown", durationSeconds: 300 }];
  assert.deepEqual(schedule(steps, 10), [["section-ending", 570]]);
  // And a section under a minute is not warned at all.
  assert.deepEqual(schedule([{ kind: "rep", durationSeconds: 45 }, { kind: "recovery", durationSeconds: 300 }], 5), [["session-ending", 315]]);
});

test("the lines say thirty seconds in words, for every coach, and never tell a walker to jog", () => {
  for (const t of ["section-ending", "session-ending"]) {
    const list = ALL_PROMPTS.filter((p) => p.trigger === t);
    assert.ok(list.length > 0, "no lines for " + t);
    for (const p of list) {
      for (const c of COACH_IDS) {
        const txt = (p.variants && p.variants[c]) || p.text;
        assert.match(txt, /thirty seconds/i, p.id + "/" + c + " does not say how long is left");
        assert.doesNotMatch(txt, /\d|\bjog/i);
      }
    }
  }
  const voices = readdirSync(fileURLToPath(new URL("../docs/voices/guide/", import.meta.url)));
  for (const id of ["section_end_1", "section_end_2", "session_end_1"]) assert.ok(voices.includes(id + ".mp3"), "no audio for " + id);
});

test("BLOCKER: the wrist sends the warning on the same rule, and every trigger it sends has clips on the phone", () => {
  const wm = swift("InteRunWatch/WorkoutManager.swift");
  const tick = swiftBody(wm, "private func prepTick()");
  assert.match(tick, /sec\.len >= Self\.prepMinSectionSec, sec\.left <= Self\.prepLeadSec/);
  assert.match(tick, /prepSpokenStep = stepIndex\s+guard sec\.left >= 8 else \{ return \}/, "a late warning is not spent");
  assert.match(tick, /speakOnPhone\(stepIndex \+ 1 >= steps\.count \? "session-ending" : "section-ending"\)/);
  assert.match(wm, /static let prepLeadSec: Double = 30\b/);
  assert.match(constStmt("PREP_LEAD_S"), /= 30;/);
  assert.match(wm, /static let prepMinSectionSec: Double = 60\b/);
  assert.match(constStmt("PREP_MIN_SECTION_S"), /= 60;/);
  assert.match(swiftBody(wm, "    func reset() {"), /prepSpokenStep = -1/, "run two inherits run one's warned sections");
  assert.match(wm, /self\.prepTick\(\)/, "nothing calls prepTick");
  // ⚠️ DERIVED: every literal the wrist hands speakOnPhone — ternaries included — must be in the page's cue map.
  const known = new Function(constStmt("WATCH_COUNT_CLIPS") + "\n" + SRC.slice(SRC.indexOf("const WATCH_CUE_TRIGGERS"),
    SRC.indexOf(";", SRC.indexOf("const WATCH_CUE_TRIGGERS")) + 1) + "\nreturn WATCH_CUE_TRIGGERS;")() as string[];
  const sent = new Set<string>();
  for (const f of ["InteRunWatch/WorkoutManager.swift", "InteRunWatch/WorkoutVoice.swift"]) {
    for (const m of swift(f).matchAll(/speakOnPhone\(([^,)]*(?:\?[^:]*:[^,)]*)?)/g)) {
      for (const lit of m[1]!.matchAll(/"([a-z-]+)"/g)) sent.add(lit[1]!);
    }
  }
  assert.ok(sent.has("section-ending") && sent.has("session-ending") && sent.has("milestone-distance"), "the sweep found nothing");
  for (const t of sent) assert.ok(known.includes(t), "the wrist sends " + t + " but the phone has no clip mapped for it");
  // Out of range, the wrist says a short version itself: it is information, not encouragement.
  const fb = swiftBody(swift("InteRunWatch/WorkoutVoice.swift"), "func fallback(");
  assert.match(fb, /case "section-ending":/);
  assert.match(fb, /case "session-ending":/);
});

test("BLOCKER: hidden, the readout goes to Swift only when nothing is sounding — and the flush goes there itself", () => {
  // Swift taking the player while the page waits on a clip leaves that clip's end unreported for fifteen seconds.
  assert.deepEqual(readout({ hidden: true, seqOk: true, current: true }).did, ["wait:6000"],
    "the native sentence cut off a line the page is still waiting on");
  assert.match(fnBody("coachFlushNumbers"), /if \(hid && coachNativeSeqOk\(\) && coachNativeSeq\(pend\.ids\)\) return true;\s*\/\/[^\n]*\n\s*coachSaySequence/,
    "a readout flushed while the page is hidden is played fragment by fragment by a page that may freeze");
});

test("BLOCKER: a warning Swift said with the phone locked is not said again on unlock", () => {
  const at = SRC.indexOf("window.__interunCoachPlayed = function");
  const body = braceFrom(SRC, at).replace(/^window\.__interunCoachPlayed = /, "const played = ");
  const COACH: Record<string, unknown> = { prepKey: "", history: {} };
  const marked: string[] = [];
  const fn = new Function("RC", "COACH", "LIVE", "liveNowMs", body + ";\nreturn played;")(
    { ALL_PROMPTS, markPlayed: (p: { id: string }) => marked.push(p.id) }, COACH,
    { rt: { snapshot: () => ({ step: { index: 3 } }) } }, () => 500000) as (id: string) => void;
  fn("section_end_1");
  assert.deepEqual(marked, ["section_end_1"]);
  assert.equal(COACH.prepKey, "3", "unlocked inside the thirty seconds, the page says the other wording too");
  COACH.prepKey = "";
  fn("technique_1");
  assert.equal(COACH.prepKey, "", "any line Swift says spends the section's warning");
});
