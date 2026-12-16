import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ALL_PROMPTS, COACH_IDS, promptsFor, personalPrompts } from "../src/live/coach-prompts.ts";

/**
 * THE RUNNER'S OWN REASONS AND "NEARLY THERE" NOW COME THROUGH THE PHONE (owner, 2026-11-29).
 *
 * "There were no voice coaching for my motivation elements i wrote in the app" and "It didn't tell me i was close to
 * finishing my session". Read off his phone after a watch run: every line the wrist handed the phone played (16 of 16);
 * the lines the wrist spoke ITSELF, with its synthesiser from its speaker — the why moment and keep-going — were never
 * heard, on 18 Nov or on 29 Nov. His answer: "Yes, route them through the phone".
 *
 * The wrist (WorkoutManager.whyTick / keepGoingTick) decides when, on the page's own rules; the phone plays the coach's
 * recording from the cue map the page posts (coachPushWatchCueMap, driven for real below). Swift is held by source.
 */

const PAGE = fileURLToPath(new URL("../web/app.html", import.meta.url));
const IOS = fileURLToPath(new URL("../ios/", import.meta.url));
const MANIFEST = fileURLToPath(new URL("../docs/voices/manifest.json", import.meta.url));

function appScript(): string {
  const html = readFileSync(PAGE, "utf8");
  const marker = html.indexOf("function coachPushWatchCueMap(");
  assert.ok(marker >= 0, "coachPushWatchCueMap is not in the build — run node web/app.ts");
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
const WM = swift("InteRunWatch/WorkoutManager.swift");
const VOICE = swift("InteRunWatch/WorkoutVoice.swift");
const watchTriggers = new Function(constStmt("WATCH_COUNT_CLIPS") + "\n" + SRC.slice(SRC.indexOf("const WATCH_CUE_TRIGGERS"),
  SRC.indexOf(";", SRC.indexOf("const WATCH_CUE_TRIGGERS")) + 1) + "\nreturn WATCH_CUE_TRIGGERS;")() as string[];
const wristWhy = (() => {
  const m = /static let whyTriggers: \[String: String\] = \[([^\]]*)\]/.exec(WM);
  assert.ok(m, "WorkoutManager.whyTriggers is not where this test looks");
  return Object.fromEntries([...m[1]!.matchAll(/"([a-z]+)": "([a-z-]+)"/g)].map((x) => [x[1]!, x[2]!]));
})();
const listIn = (code: string) => [...code.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]!).sort();

/* ---- The wrist hands them over ------------------------------------------------------------------ */

test("BLOCKER: the runner's reason goes to the phone first; the wrist says it only if the phone could not", () => {
  const tick = swiftBody(WM, "private func whyTick(");
  assert.match(tick, /if !speakOnPhone\(trigger, text: words\), let w = words \{ voice\?\.say\(w\) \}/,
    "the wrist speaks the reason itself instead of handing it to the phone");
  assert.equal((tick.match(/voice\?\.say\(/g) || []).length, 1, "the wrist has another way to say the reason itself");
  assert.match(WM, /self\.whyTick\(target: target\)/, "nothing calls whyTick");
  // The old path, where the synthesiser decided and spoke, is gone from both files.
  assert.doesNotMatch(WM + VOICE, /whyMoment|func keepGoing\(/, "the wrist still has its own why moment or keep-going");
  // Out of range the reply handler's fallback says the words it was sent: worth a robot, because they are his.
  assert.match(swiftBody(VOICE, "func fallback("), /if let text, !text\.isEmpty \{ say\(text\); return \}/);
});

test("BLOCKER: keep-going goes to the phone with no words, so out of range it is silence, never a robot", () => {
  const tick = swiftBody(WM, "private func keepGoingTick(");
  assert.match(tick, /_ = speakOnPhone\("keep-going"\)/);
  assert.doesNotMatch(tick, /voice\?\./, "the wrist reads encouragement out itself");
  assert.match(swiftBody(VOICE, "func fallback("), /case "milestone-distance", "keep-going", "technique": return/);
  assert.match(WM, /self\.keepGoingTick\(target: target\)/, "nothing calls keepGoingTick");
});

test("every reason the wrist can send has the coach's recording, for every coach, in the phone's cue map list", () => {
  assert.deepEqual(Object.keys(wristWhy).sort(), ["anchor", "goal", "inspire", "reason"],
    "the wrist's four answers are not the phone's four (WHY_QUESTIONS)");
  const pageKeys = [...SRC.matchAll(/\{ k: "([a-z]+)", trigger: "(why-[a-z]+)"/g)].map((m) => [m[1], m[2]]);
  assert.equal(pageKeys.length, 4, "WHY_QUESTIONS is not where this test looks");
  for (const [k, trig] of pageKeys) assert.equal(wristWhy[k!], trig, "the wrist and the page name answer " + k + " differently");
  const manifest: { clips: { coach: string; id: string }[] } = JSON.parse(readFileSync(MANIFEST, "utf8"));
  for (const trig of [...Object.values(wristWhy), "keep-going"]) {
    assert.ok(watchTriggers.includes(trig), trig + " is sent by the wrist but missing from WATCH_CUE_TRIGGERS");
    const ids = ALL_PROMPTS.filter((p) => p.trigger === trig).map((p) => p.id);
    assert.ok(ids.length, "no recorded line for " + trig);
    for (const coach of COACH_IDS) {
      assert.ok(ids.some((id) => manifest.clips.some((c) => c.coach === coach && c.id === id)), coach + " has no clip for " + trig);
    }
  }
});

/* ---- On the page's own rules ------------------------------------------------------------------- */

test("the reason keeps the page's rules: 15 minutes or more, 70% (66% on the hard list), once, on a quiet phone", () => {
  const tick = swiftBody(WM, "private func whyTick(");
  assert.match(tick, /target >= 900/);
  assert.match(tick, /\(isWhyHardSession \? 0\.66 : 0\.70\)/);
  assert.match(tick, /Date\(\)\.timeIntervalSince\(lastPhoneCueAt\) > 20/, "the reason can land on another line and be dropped");
  assert.ok(tick.indexOf("whySpoken = true") < tick.indexOf("speakOnPhone("), "the reason is not spent before it is sent");
  const page = fnBody("coachWhyTick");
  assert.match(page, /target < 900\) return/);
  assert.match(page, /\(hard \? 0\.66 : 0\.7\)/);
  const pageHard = listIn(/const hard = ([^;]+);/.exec(page)![1]!);
  const wristHard = listIn(/var isWhyHardSession: Bool \{\s*\[([^\]]*)\]/.exec(WM)![1]!);
  assert.deepEqual(wristHard, pageHard, "a session reaches the why earlier on one device than the other");
  assert.match(swiftBody(WM, "    func reset() {"), /whySpoken = false/, "run two never hears its reason");
});

test("keep-going keeps the page's grid and list, and never plays while easing off or in the last minute", () => {
  assert.match(WM, /static let keepFrom: Double = 0\.8\b/);
  assert.match(constStmt("COACH_KEEP_FROM"), /= 0\.8;/);
  assert.match(WM, /static let keepEvery: TimeInterval = 300\b/);
  assert.match(constStmt("COACH_KEEP_EVERY_S"), /= 300;/);
  const slot = swiftBody(WM, "static func keepSlot(");
  assert.match(slot, /let from = target \* keepFrom/);
  assert.match(slot, /Int\(\(elapsed - from\) \/ keepEvery\)/);
  assert.match(fnBody("coachKeepSlot"), /Math\.floor\(\(sec - from\) \/ COACH_KEEP_EVERY_S\)/);
  assert.deepEqual(listIn(/var isKeepSession: Bool \{\s*\[([^\]]*)\]/.exec(WM)![1]!), listIn(fnBody("coachKeepType")),
    "a session gets keep-going on one device and not the other");
  const tick = swiftBody(WM, "private func keepGoingTick(");
  assert.match(tick, /slot > keepSlotSpoken/);
  assert.match(tick, /Date\(\)\.timeIntervalSince\(lastPhoneCueAt\) > 20/);
  assert.match(tick, /kind == "cooldown" \|\| kind == "recovery" \{ return \}/, "keep-going plays in a cool-down");
  assert.match(tick, /target - elapsed > 60/, "keep-going can talk over the thirty-second warning");
  // The slot is spent before the easing check, as on the page: a cool-down does not save it for later.
  assert.ok(tick.indexOf("keepSlotSpoken = slot") < tick.indexOf("cooldown"));
  assert.match(swiftBody(WM, "    func reset() {"), /keepSlotSpoken = -1/, "run two inherits run one's keep-going");
});

/* ---- The phone's cue map, built for real ------------------------------------------------------- */

type Clip = { coach: string; id: string; file: string };
function cueMap(opts: { personal?: { name: string; clips: Clip[] }; frequency?: string; type?: string }): Record<string, string[]> {
  const manifest: { clips: Clip[] } = JSON.parse(readFileSync(MANIFEST, "utf8"));
  const byKey: Record<string, Clip> = {};
  manifest.clips.forEach((c) => { byKey[c.coach + "/" + c.id] = c; });
  let personal: unknown = null;
  if (opts.personal) {
    const pk: Record<string, Clip> = {};
    opts.personal.clips.forEach((c) => { pk[c.coach + "/" + c.id] = c; });
    personal = { name: opts.personal.name, byKey: pk, clips: opts.personal.clips };
  }
  const COACH = { manifest, byKey, personal, walkBreaks: false, cfg: { coach: "storyteller", frequency: opts.frequency || "chatty" } };
  const box: { posted: { map: Record<string, string[]> } | null } = { posted: null };
  const make = new Function("COACH", "RC", "WHY", "LIVE", "coachEnabled", "coachNativePost",
    constStmt("WATCH_COUNT_CLIPS") + "\n" + SRC.slice(SRC.indexOf("const WATCH_CUE_TRIGGERS"),
      SRC.indexOf(";", SRC.indexOf("const WATCH_CUE_TRIGGERS")) + 1) + "\n" +
    ["coachClip", "coachPersonalPrompts", "coachFrequencyAllows", "coachScheduledPrompt", "coachSchedulePick",
      "coachWatchClipIds", "coachPushWatchCueMap", "coachNameForId"].map(fnBody).join("\n") + "\nreturn coachPushWatchCueMap;");
  const push = make(COACH, { ALL_PROMPTS, promptsFor, personalPrompts }, { name: opts.personal ? opts.personal.name : "" }, null,
    () => true, (m: { map: Record<string, string[]> }) => { box.posted = m; }) as (t: string) => void;
  push(opts.type || "long");
  assert.ok(box.posted, "no cue map was posted");
  return box.posted.map;
}

test("BLOCKER: the cue map the phone plays from carries the four reasons and keep-going on his long run", () => {
  const map = cueMap({ type: "long" });
  for (const t of ["why-inspire", "why-reason", "why-goal", "why-anchor", "keep-going"]) {
    assert.ok(map[t] && map[t]!.length, t + " has no clip in the cue map: the locked phone would stay silent");
    for (const f of map[t]!) assert.match(f, /^voices\/storyteller\//);
  }
  // Minimal keeps them: they are key moments, not chatter.
  const minimal = cueMap({ type: "long", frequency: "minimal" });
  for (const t of ["why-inspire", "keep-going"]) assert.ok(minimal[t] && minimal[t]!.length, t + " vanished under Minimal");
});

test("a build that carries the runner's pack plays the named line; one without it plays the shared line", () => {
  // The longest real name a pack has been made for is short; a long one checks nothing is cut.
  const name = "Alexandria-Rose";
  const named = personalPrompts(name).find((p) => p.trigger === "why-inspire")!;
  assert.ok(named, "no named why-inspire line in PERSONAL_PROMPT_TEMPLATES");
  const withPack = cueMap({ personal: { name, clips: [{ coach: "storyteller", id: named.id, file: "voices-personal/x/storyteller/" + named.id + ".mp3" }] } });
  assert.deepEqual(withPack["why-inspire"], ["voices-personal/x/storyteller/" + named.id + ".mp3"], "the named line did not win");
  const without = cueMap({});
  assert.ok(without["why-inspire"]!.every((f) => f.indexOf("voices-personal") < 0));
  // A pack with no clip for this coach changes nothing.
  const otherCoach = cueMap({ personal: { name, clips: [{ coach: "guide", id: named.id, file: "voices-personal/x/guide/a.mp3" }] } });
  assert.deepEqual(otherCoach["why-inspire"], without["why-inspire"]);
  // Under Minimal a named line answers to its own priority, looked up where it lives.
  assert.match(fnBody("coachSchedulePick"), /coachPersonalPrompts\(trigger\)\.find\(\(p\) => p\.id === pick\.id\)/);
});
