import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * THE COACH'S COUNTS BELONG TO A RUN, AND SURVIVE THE APP REOPENING (owner, 2026-12-05).
 *
 * His watch run that morning played only the start, "30 seconds to go" and the finish, in his coach's voice. The
 * coach line he sent from Support › Your data read "played 0 . wrist 0/0": CoachAudioService's counters lived in
 * memory, the app had been opened afresh at 11:00, after the run, and the run's own counts were gone. So nothing on
 * the phone could say which lines the watch sent and which the phone dropped.
 *
 * Now every count is saved with the run it belongs to and restored at launch, and the counts start again only when
 * a NEW run begins. ⚠️ Swift is checked from source here, as the other native guards in this suite are: there is no
 * Swift test runner in `npm run verify`. Comments are stripped first, so prose quoting a call cannot satisfy a guard.
 */
const swift = (f: string) => readFileSync(new URL("../ios/InteRun/" + f, import.meta.url), "utf8")
  .replace(/(^|[^:"\\])\/\/[^\n]*/g, "$1 ");
const COACH = swift("CoachAudioService.swift");
const BRIDGE = swift("WatchBridge.swift");
function body(code: string, anchor: string): string {
  const at = code.indexOf(anchor);
  assert.ok(at >= 0, "not found in the Swift source: " + anchor);
  let d = 0;
  for (let i = code.indexOf("{", at); i < code.length; i++) {
    if (code[i] === "{") d++;
    else if (code[i] === "}") { d--; if (!d) return code.slice(at, i + 1); }
  }
  throw new Error("unbalanced braces after " + anchor);
}
const COUNTERS = ["dScheduled", "dFired", "dStale", "dMissing", "dFailed", "dWatchOK", "dWatchMiss", "dInterrupt"];

test("every coach count is saved with its run, and the last run's counts come back when the app launches", () => {
  const save = body(COACH, "private func save()");
  assert.match(save, /saveRun\(\)/, "save() does not store the run's counts, so a relaunch shows zeros again");
  const saveRun = body(COACH, "private func saveRun()");
  const restore = body(COACH, "private func restoreRun()");
  for (const c of COUNTERS) {
    assert.ok(new RegExp("\\b" + c + "\\b").test(saveRun), c + " is not saved with the run");
    assert.ok(new RegExp("\\b" + c + "\\s*=").test(restore), c + " is not restored at launch");
  }
  assert.match(saveRun, /UserDefaults\.standard\.set\(d, forKey: Self\.runStoreKey\)/, "the run's counts are not written to the phone");
  assert.match(restore, /UserDefaults\.standard\.dictionary\(forKey: Self\.runStoreKey\)/, "the run's counts are not read back");
  const init = body(COACH, "override init()");
  assert.match(init, /super\.init\(\)\s*restoreRun\(\)/, "init does not restore the last run's counts before anything can count");
  assert.match(body(COACH, "private func statusLine()"), /"run \\\(runLabel\)/, "the coach line does not say which run its counts are for");
});

test("the counts start again only for a NEW run, and a run sent to the watch keeps its count-in", () => {
  const begin = body(COACH, "func beginRun(");
  assert.match(begin, /guard !id\.isEmpty, id != runId else \{ return \}/, "the same run starts its counts again on every tick");
  for (const c of COUNTERS) assert.ok(new RegExp("\\b" + c + " = 0").test(begin), c + " is not started again for a new run");
  const adopt = begin.indexOf('runKind == "pending"'), reset = begin.indexOf("dScheduled = 0");
  assert.ok(adopt >= 0 && adopt < reset, "a run sent to the watch is started again when its first tick arrives, losing the count-in");
});

test("the run boundaries are wired: the wrist's live tick, the page's phone run and its run sent to the watch", () => {
  assert.match(body(BRIDGE, "private func forwardLive("), /if !ended, let id = live\["id"\] as\? String \{ CoachAudioService\.shared\.beginRun\(id: id, kind: "watch"\) \}/,
    "a wrist run's live tick never tells the coach a run began");
  assert.match(COACH, /case "runStart":\s*beginRun\(/, "the native coach ignores the page's runStart");
  const page = readFileSync(new URL("../web/app.ts", import.meta.url), "utf8");
  const fn = (name: string) => { const at = page.indexOf("\nfunction " + name + "("); assert.ok(at >= 0, name); return page.slice(at, page.indexOf("\n}\n", at)); };
  assert.match(fn("beginLive"), /coachNativePost\(\{ action: "runStart", id: "phone-" \+ Date\.now\(\), kind: "phone" \}\)/, "a phone run does not start the coach's counts");
  assert.match(fn("startOnWatch"), /coachNativePost\(\{ action: "runStart", id: "pending-" \+ Date\.now\(\), kind: "pending" \}\)/, "a run sent to the watch does not start the coach's counts");
});
