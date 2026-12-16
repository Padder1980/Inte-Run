import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ALL_PROMPTS, PERSONAL_PROMPT_TEMPLATES, personalPrompts, type PromptDef } from "../src/live/coach-prompts.ts";
import { NAME_TRIGGERS, spokenFirstName, nameBeforePrompt, onDeviceNameVoice } from "../src/live/coach-name.ts";

/**
 * B13 · THE COACH SAYS EACH RUNNER'S OWN NAME (owner, 2026-09-29; design (a), his choice 2026-12-16).
 *
 * The phone's own speech engine says the runner's first name, alone, just before the recorded line at the start,
 * halfway, the last effort and the finish. Nothing leaves the phone. The engine rules are tested directly; the page's
 * real functions are lifted out of the built page and driven; Swift is held to the page's contract by source.
 */

const PAGE = fileURLToPath(new URL("../web/app.html", import.meta.url));
const IOS = fileURLToPath(new URL("../ios/", import.meta.url));

function appScript(): string {
  const html = readFileSync(PAGE, "utf8");
  const marker = html.indexOf("function coachSayName(");
  assert.ok(marker >= 0, "coachSayName is not in the build — run node web/app.ts");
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
const swift = (f: string) => readFileSync(IOS + f, "utf8").replace(/(^|[^:"\\])\/\/[^\n]*/g, "$1 ");

/* ---- 1. The engine's rules ------------------------------------------------------------------- */

test("the first name is what is said — and only something sayable", () => {
  assert.equal(spokenFirstName("Adam Palmer"), "Adam");
  assert.equal(spokenFirstName("  Zoë  "), "Zoë");
  assert.equal(spokenFirstName("Mary-Jane Smith"), "Mary-Jane");
  assert.equal(spokenFirstName("O\u2019Neill"), "O\u2019Neill");
  assert.equal(spokenFirstName("Siobhán"), "Siobhán");
  for (const bad of ["", "   ", "@runner99", "runner99", "\uD83C\uDFC3", "A.", "x".repeat(30)])
    assert.equal(spokenFirstName(bad), "", JSON.stringify(bad) + " would be read out character by character");
});

test("the name goes before the four once-a-run lines only, and never before a line that names someone else", () => {
  assert.deepEqual([...NAME_TRIGGERS], ["session-start", "halfway", "final-effort", "session-complete"]);
  const on = { enabled: true, name: "Adam Palmer" };
  for (const p of ALL_PROMPTS) {
    const want = NAME_TRIGGERS.includes(p.trigger) ? "Adam" : "";
    assert.equal(nameBeforePrompt(p, on), want, p.id + " (" + p.trigger + ")");
  }
  // Switched off, or no name: never.
  const start = ALL_PROMPTS.find((p) => p.trigger === "session-start")!;
  assert.equal(nameBeforePrompt(start, { enabled: false, name: "Adam" }), "");
  assert.equal(nameBeforePrompt(start, { enabled: true, name: "" }), "");
  // A personal pack's "Run this one home for {name}" already names their person: two names in one breath is confusing.
  for (const p of [...PERSONAL_PROMPT_TEMPLATES, ...personalPrompts("Alfie")]) assert.equal(nameBeforePrompt(p, on), "", p.id);
});

test("reachability: every name moment has lines in the catalogue, and each is once a run", () => {
  for (const t of NAME_TRIGGERS) {
    const lines = ALL_PROMPTS.filter((p) => p.trigger === t);
    assert.ok(lines.length > 0, "no line for " + t + ", so the name would never be said there");
    for (const p of lines) assert.ok(p.minRepeatSec >= 3600, p.id + " can repeat, so the name would too");
  }
});

test("BLOCKER: the name is never handed to a network voice — on-device or not at all", () => {
  const google = { name: "Google UK English Female", lang: "en-GB", localService: false };
  const daniel = { name: "Daniel", lang: "en-GB", localService: true };
  const samantha = { name: "Samantha", lang: "en-US", localService: true };
  const thomas = { name: "Thomas", lang: "fr-FR", localService: true };
  assert.equal(onDeviceNameVoice([google]), null);
  assert.equal(onDeviceNameVoice([google, samantha]), samantha);
  assert.equal(onDeviceNameVoice([google, samantha, daniel]), daniel);
  assert.equal(onDeviceNameVoice([thomas]), null, "a French voice would mangle the line's language");
  assert.equal(onDeviceNameVoice([]), null);
});

/* ---- 2. The page: the name, then the line --------------------------------------------------- */

type Utt = { text: string; voice?: unknown; onend?: () => void; onerror?: () => void; volume?: number };
function page(opts: { native?: boolean; flag?: boolean; voices?: unknown[]; sayName?: boolean; name?: string }) {
  const log: string[] = [];
  const spoken: Utt[] = [];
  const posted: Record<string, unknown>[] = [];
  const timers: (() => void)[] = [];
  const COACH: Record<string, unknown> = { cfg: { enabled: true, coach: "guide", volume: 0.9, sayName: opts.sayName }, gen: 0 };
  const audio = { src: "", volume: 1, currentTime: 0, play: () => { log.push("clip " + audio.src); return { catch() {} }; } };
  const bridge = { postMessage: (m: Record<string, unknown>) => { posted.push(m); } };
  const win: Record<string, unknown> = {
    __interunCoachNativeName: opts.flag ? 1 : 0,
    speechSynthesis: { resume() {}, speak(u: Utt) { spoken.push(u); log.push("name " + u.text); } },
  };
  function Utterance(this: Utt, text: string) { this.text = text; }
  const RC = { nameBeforePrompt, onDeviceNameVoice, spokenFirstName, ALL_PROMPTS };
  const names = ["coachPlay", "coachNameOn", "coachNativeNameOk", "coachNameVoice", "coachNameFor", "coachNameForId", "coachSayName", "coachPlayClip"];
  const cst = /\nconst COACH_NAME_WAIT_MS = [^;]+;/.exec(SRC);
  assert.ok(cst, "COACH_NAME_WAIT_MS not in the build");
  const make = new Function("COACH", "RC", "profile", "inNativeApp", "VOICE_AVAILABLE", "VOICES", "loadVoices", "window",
    "SpeechSynthesisUtterance", "coachClip", "coachAudioEl", "coachFail", "coachNativeAudioBridge", "setTimeout", "clearTimeout",
    cst[0] + "\n" + names.map(fnBody).join("\n") + "\nreturn { coachPlay, coachNameForId };");
  const api = make(COACH, RC, { name: opts.name ?? "Adam Palmer" }, () => !!opts.native, true,
    opts.voices ?? [{ name: "Daniel", lang: "en-GB", localService: true }], () => {}, win, Utterance,
    (id: string) => ({ file: "voices/guide/" + id + ".mp3" }), () => audio, () => log.push("fail"),
    () => (opts.native ? bridge : null), (fn: () => void) => { timers.push(fn); return timers.length; }, () => {}) as
    { coachPlay: (p: PromptDef) => void; coachNameForId: (id: string) => string };
  return { api, log, spoken, posted, timers, COACH, win };
}
const START = ALL_PROMPTS.find((p) => p.trigger === "session-start")!;
const PACE = ALL_PROMPTS.find((p) => p.trigger === "pace-behind")!;

test("in a browser: the name in an on-device voice, THEN the recorded line — once the name has finished", () => {
  const t = page({});
  t.api.coachPlay(START);
  assert.deepEqual(t.log, ["name Adam"], "the line must wait for the name");
  assert.equal((t.spoken[0]!.voice as { name: string }).name, "Daniel");
  t.spoken[0]!.onend!();
  assert.deepEqual(t.log, ["name Adam", "clip voices/guide/" + START.id + ".mp3"]);
  // A second end (onerror after onend, or the watchdog) does not play it twice.
  t.timers.forEach((f) => f());
  assert.equal(t.log.length, 2);
});

test("an utterance that never reports its end does not hold the line back for good", () => {
  const t = page({});
  t.api.coachPlay(START);
  t.timers.forEach((f) => f());
  assert.deepEqual(t.log, ["name Adam", "clip voices/guide/" + START.id + ".mp3"]);
});

test("not a name moment, switched off, no name, or only a network voice: straight to the line, no name", () => {
  for (const [label, t, p] of [
    ["a pace line", page({}), PACE],
    ["switched off", page({ sayName: false }), START],
    ["no name", page({ name: "" }), START],
    ["only a network voice", page({ voices: [{ name: "Google UK English Male", lang: "en-GB", localService: false }] }), START],
  ] as const) {
    t.api.coachPlay(p);
    assert.equal(t.spoken.length, 0, label + ": a name was spoken");
    assert.deepEqual(t.log, ["clip voices/guide/" + p.id + ".mp3"], label);
  }
});

test("a newer line during the name wins: the old line is not played afterwards", () => {
  const t = page({});
  t.api.coachPlay(START);
  t.api.coachPlay(PACE);                 // takes over while the name is being said
  t.spoken[0]!.onend!();
  assert.deepEqual(t.log, ["name Adam", "clip voices/guide/" + PACE.id + ".mp3"]);
});

test("BLOCKER: in the iPhone app the page never speaks the name itself — Swift does, and only when it says it can", () => {
  // An app older than the flag: no name at all (its Swift would drop "sayName", and the page's own speech would take the
  // audio session from under the runner's music).
  const old = page({ native: true, flag: false });
  old.api.coachPlay(START);
  assert.equal(old.spoken.length, 0);
  assert.equal(old.posted.length, 0);
  assert.deepEqual(old.log, ["clip voices/guide/" + START.id + ".mp3"]);
  assert.equal(old.api.coachNameForId(START.id), "", "an old app would be sent a name for its schedule");
  // A new one: "sayName" goes to Swift, and the line follows its answer.
  const t = page({ native: true, flag: true });
  t.api.coachPlay(START);
  assert.equal(t.spoken.length, 0, "the web view's own speech was used in the app");
  assert.equal(t.posted[0]!.action, "sayName");
  assert.equal(t.posted[0]!.name, "Adam");
  assert.deepEqual(t.log, []);
  (t.win.__interunCoachNameDone as (k: unknown) => void)(t.posted[0]!.token);
  assert.deepEqual(t.log, ["clip voices/guide/" + START.id + ".mp3"]);
  // And the locked phone's lists carry the name for the name moments only.
  assert.equal(t.api.coachNameForId(START.id), "Adam");
  assert.equal(t.api.coachNameForId(PACE.id), "");
});

test("the locked-phone schedule and the wrist's cue map carry the name to Swift", () => {
  assert.match(fnBody("coachNativeSchedule"), /cues\.forEach\(\(c\) => \{ const n = coachNameForId\(c\.id\); if \(n\) c\.say = n; \}\);\s*COACH\.schedPosted = true;/);
  const map = fnBody("coachPushWatchCueMap");
  assert.match(map, /const n = coachNameForId\(p\.id\);\s*if \(n\) \{ nameFiles\.push\(p\.file\); name = n; \}/);
  assert.match(map, /name: name, nameFiles: nameFiles/);
});

/* ---- 3. Swift keeps the page's contract ------------------------------------------------------ */

test("Swift: the flag, the sayName answer, and the name before a scheduled and a wrist line", () => {
  assert.match(swift("InteRun/WebHost.swift"), /"window\.__interunCoachNativeName = 1;"/);
  const sw = swift("InteRun/CoachAudioService.swift");
  // The page's own line: say it, then answer the token the page is waiting on.
  assert.match(sw, /case "sayName":[\s\S]*?sayName\(name, volume: vol\)[\s\S]*?self\.nameDone\(token\)/);
  assert.match(sw, /window\.__interunCoachNameDone\(\\\(token\)\)/);
  // The schedule: each cue's "say" is read, and play() says it before the file.
  assert.match(sw, /say: \(item\["say"\] as\? String\) \?\? ""/);
  assert.match(swiftBody(sw, "private func play(_ cue: Cue)"), /if !cue\.say\.isEmpty[\s\S]*?sayName\(cue\.say/);
  // The wrist: the cue map's name and files are kept (and persisted, for a run that wakes the app with no page).
  assert.match(sw, /runnerName = \(body\["name"\] as\? String\) \?\? ""/);
  assert.match(sw, /nameFiles = Set\(\(\(body\["nameFiles"\]/);
  assert.match(swiftBody(sw, "func playWatchCue("), /nameFiles\.contains\(files\[i\]\)[\s\S]*?sayName\(runnerName/);
  // One voice at a time: a name being said holds the scheduler and the wrist back.
  assert.match(swiftBody(sw, "private func tick()"), /afterName == nil/);
  assert.match(swiftBody(sw, "func playWatchCue("), /if afterName != nil \{[\s\S]*?return true/);
  // A stop or a newer line drops a name in progress.
  assert.match(swiftBody(sw, "private func stopPagePlayback()"), /cancelName\(\)/);
  assert.match(swiftBody(sw, "private func pagePlay("), /cancelName\(\)/);
  // A watchdog, so a name that never reports its end cannot hold the line.
  assert.match(swiftBody(sw, "private func sayName("), /asyncAfter\(deadline: \.now\(\) \+ 2\.5\)/);
});

function swiftBody(code: string, anchor: string): string {
  const at = code.indexOf(anchor);
  assert.ok(at >= 0, "not found in the Swift source: " + anchor);
  return braceFrom(code, at);
}

/* ---- 4. The switch is on the screen and does something --------------------------------------- */

test("Profile › Voice coaching shows Say my name, says which name, and the switch is wired", () => {
  const q = fnBody("coachNameQHtml");
  assert.match(q, /seg\("coach_name", \[\["1", "On"\], \["0", "Off"\]\]/);
  assert.match(q, /RC\.spokenFirstName\(profile\.name/);
  assert.match(q, /never leaves your phone/i);
  assert.match(fnBody("coachSettingsHtml"), /coachNameQHtml\(\)/);
  assert.match(SRC, /if \(s\.dataset\.set === "coach_name"\) \{ COACH\.cfg\.sayName = b\.dataset\.v === "1"; saveCoachCfg\(\); \}/);
  assert.match(SRC, /voice: \[[^\]]*"coach_name"[^\]]*\]/, "the voice topic hides the switch");
});
