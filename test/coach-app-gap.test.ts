import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ALL_PROMPTS, COACH_IDS, DEFAULT_COACH } from "../src/live/coach-prompts.ts";

/**
 * THE iPHONE APP CAN BE OLDER THAN THE PAGE IT RUNS, AND THE COACH WENT QUIET WITHOUT A WORD (owner, 2026-11-29).
 *
 * "I still didn't hear any of the pace notifications at each KM (i thought we had fixed this)" and "It didn't tell me i
 * was close to finishing my session". Both were built on 24 Nov and installed. Read off his phone that night: the app was
 * build 583 (18 Nov) again, swapped in on 26 Nov at 19:45; its cue map held 15 triggers and none of the six clips added
 * since 583 (frag_kilometre, frag_last_km, frag_average, section_end_1, section_end_2, session_end_1). The page arrives
 * over the air and carried the new coach; the voice pack and the Swift that plays it did not, and no screen said so.
 *
 * coachAppGap checks every catalogue line against the pack the app carries and names what is missing in the runner's
 * words, on the coach settings and in Support › Your data. The real functions are lifted out of the built page.
 */

const PAGE = fileURLToPath(new URL("../web/app.html", import.meta.url));
const MANIFEST = fileURLToPath(new URL("../docs/voices/manifest.json", import.meta.url));
const APP_TS = fileURLToPath(new URL("../web/app.ts", import.meta.url));

function appScript(): string {
  const html = readFileSync(PAGE, "utf8");
  const marker = html.indexOf("function coachAppGap(");
  assert.ok(marker >= 0, "coachAppGap is not in the build — run node web/app.ts");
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
const stripComments = (s: string) => s.replace(/^\s*\/\*[\s\S]*?\*\//gm, "").replace(/(^|[^:"'\\])\/\/[^\n]*/g, "$1");

type Clip = { coach: string; id: string; file: string };
const REAL: { clips: Clip[] } = JSON.parse(readFileSync(MANIFEST, "utf8"));

/** Build 583's pack, rebuilt from today's: the clips c1a4f3f added are the readout pieces and the two warnings. */
const NEW_SINCE_583 = new Set(ALL_PROMPTS.filter((p) =>
  p.trigger === "section-ending" || p.trigger === "session-ending" ||
  ["frag_kilometre", "frag_last_km", "frag_average"].includes(p.id)).map((p) => p.id));
const PACK_583 = { clips: REAL.clips.filter((c) => !NEW_SINCE_583.has(c.id)) };

type Gap = { missing: string[]; seqOld: boolean; said: string[] } | null;
function page(opts: { native: boolean; manifest: { clips: Clip[] } | null; coach?: string; nativePlay?: boolean; nativeSeq?: boolean }) {
  const byKey: Record<string, Clip> = {};
  if (opts.manifest) opts.manifest.clips.forEach((c) => { byKey[c.coach + "/" + c.id] = c; });
  const COACH = { manifest: opts.manifest, byKey, cfg: { coach: opts.coach || "storyteller" } };
  const window: Record<string, unknown> = {};
  if (opts.nativePlay) window.__interunCoachNativePlay = 1;
  if (opts.nativeSeq) window.__interunCoachNativeSeq = 1;
  const make = new Function("COACH", "RC", "window", "inNativeApp", "$",
    ["esc", "coachAppGap", "coachGapPhrase", "coachGapHtml", "coachGapLine"].map(fnBody).join("\n") +
    "\nreturn { coachAppGap, coachGapHtml, coachGapLine, coachGapPhrase };");
  return make(COACH, { ALL_PROMPTS, DEFAULT_COACH }, window, () => opts.native, () => null) as {
    coachAppGap: () => Gap; coachGapHtml: () => string; coachGapLine: () => string; coachGapPhrase: (s: string[]) => string;
  };
}

test("his phone on 29 Nov: build 583's voice pack names the kilometre readout and the 30-second warnings", () => {
  const p = page({ native: true, manifest: PACK_583, nativePlay: true });
  const g = p.coachAppGap();
  assert.ok(g, "an app older than the page said nothing");
  // Measured on his phone and in git: exactly six clips for the Storyteller.
  assert.equal(g.missing.length, 6);
  assert.deepEqual([...g.missing].sort(), [...NEW_SINCE_583].sort());
  assert.equal(g.seqOld, true, "583 has no playSeq, so the readout from a pocket cannot play either");
  assert.deepEqual(g.said, ["your pace every kilometre", "the 30-second warnings"]);
  const html = p.coachGapHtml();
  assert.match(html, /need the latest iPhone app/);
  assert.match(html, /you won’t hear your pace every kilometre or the 30-second warnings\./);
  const line = p.coachGapLine();
  assert.match(line, /^coach voices: APP OLDER THAN THIS PAGE/);
  assert.match(line, new RegExp("6 of " + ALL_PROMPTS.length + " missing"));
  assert.match(line, /needs a new iPhone build$/);
});

test("the pack in docs/ is complete for every coach, so a current build says nothing", () => {
  for (const coach of COACH_IDS) {
    const p = page({ native: true, manifest: REAL, coach, nativePlay: true, nativeSeq: true });
    assert.equal(p.coachAppGap(), null, coach + " is missing a line in docs/voices/manifest.json");
    assert.equal(p.coachGapHtml(), "", "a notice shown with nothing missing (" + coach + ")");
    assert.match(p.coachGapLine(), /^coach voices: complete/);
  }
});

test("the web version is never asked: its voices come from the same deploy as the page", () => {
  const p = page({ native: false, manifest: PACK_583 });
  assert.equal(p.coachAppGap(), null);
  assert.equal(p.coachGapHtml(), "");
  assert.equal(p.coachGapLine(), "coach voices: from this web version");
});

test("Swift too old on its own still names the readout (the pocketed phone cannot stitch it)", () => {
  const p = page({ native: true, manifest: REAL, nativePlay: true });
  const g = p.coachAppGap();
  assert.ok(g);
  assert.deepEqual(g.missing, []);
  assert.deepEqual(g.said, ["your pace every kilometre"]);
  assert.match(p.coachGapLine(), /no pocket readout player/);
});

test("a line the runner has no name for is still counted, never hidden", () => {
  const drop = ALL_PROMPTS.find((p) => p.trigger === "technique")!.id;
  const p = page({ native: true, manifest: { clips: REAL.clips.filter((c) => c.id !== drop) }, nativePlay: true, nativeSeq: true });
  const g = p.coachAppGap();
  assert.ok(g);
  assert.deepEqual(g.missing, [drop]);
  assert.deepEqual(g.said, ["one other coach line"]);
  assert.equal(p.coachGapPhrase(["a", "b", "c"]), "a, b or c");
});

test("before the manifest has loaded nothing is claimed either way", () => {
  const p = page({ native: true, manifest: null, nativePlay: true });
  assert.equal(p.coachAppGap(), null);
  assert.equal(p.coachGapHtml(), "");
  assert.equal(p.coachGapLine(), "coach voices: not loaded yet");
});

test("reachable: the coach settings and Support › Your data show it, and neither re-renders to do so", () => {
  const code = stripComments(SRC);
  const body = (n: string) => stripComments(fnBody(n));
  assert.match(body("coachSettingsHtml"), /id="coachGap">' \+ coachGapHtml\(\)/, "the coach settings never draw the notice");
  assert.match(body("wireCoachSettings"), /coachLoadManifest\(\)\.then\(coachGapPaint\)/, "the notice is never filled once the manifest loads");
  assert.match(body("wireCoachSettings"), /coachPreload\(\); coachGapPaint\(\);/, "picking another coach leaves the old coach's notice");
  assert.doesNotMatch(body("coachGapPaint"), /render\(/, "painting the notice re-renders the profile form");
  assert.match(body("dataView"), /id="coachGapDiag"[^\n]*esc\(coachGapLine\(\)\)/, "Support › Your data never shows the line");
  const wd = body("wireDataView");
  assert.match(wd, /!COACH\.manifest && inNativeApp\(\)\) coachLoadManifest\(\)\.then/, "Support asks for the manifest on every render");
  assert.doesNotMatch(wd.slice(wd.indexOf("coachGapDiag"), wd.indexOf("coachGapDiag") + 260), /render\(/);
  // The notice's style is declared, and its colour token exists in all four theme blocks.
  const ts = readFileSync(APP_TS, "utf8");
  assert.ok(/\.coach-gap \{[^}]*border-left: 3px solid var\(--ease\)/.test(ts), ".coach-gap has no style");
  assert.equal((ts.match(/--ease:/g) || []).length, 4);
  assert.ok(code.length > 0);
});
