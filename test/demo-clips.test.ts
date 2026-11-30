import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { DEMO_CLIPS, demoClipForDownload, demoPosterFile } from "../src/view/demo-clips.ts";
import { WARMUP_MOVEMENTS } from "../src/science/warmup.ts";
import { buildVideoPromptsPage, clipPrompt, escHtml, hasClipOnDisk, readClipBriefs } from "../tools/make-video-prompts.ts";
import { planClips } from "../tools/prepare-clips.ts";

/**
 * THE DEMONSTRATION CLIPS (2026-11-30). The owner is having a looping video made for every strength
 * exercise, after-run stretch and warm-up drill (VIDEOS.md). They arrive a few at a time, as files in
 * docs/videos/, and each must appear in the app by being added — and NOTHING may appear before it does:
 * no empty frame, no player that plays nothing, no button that "looks live, does nothing". The phone can
 * also run a newer page than the videos it was built with, so a listed clip that will not load must put
 * the old artwork back. This file holds all of that:
 *  - the clip list in code is VIDEOS.md's Appendix A, row for row;
 *  - a downloaded file is matched to a clip by its number or its name, and never guessed;
 *  - the build lists exactly the clips that are on disk, and the page shows a clip only when listed;
 *  - every place that shows a clip has a fallback, and the failure path is wired once, at the top level;
 *  - the offline cache leaves clips to the network (Safari will not play a cached whole file for a range);
 *  - the owner's video page is current with VIDEOS.md, one self-contained prompt per clip;
 *  - the iPhone bundle carries the clips but not the owner's page, and serves .mp4 as video.
 */
const ROOT = new URL("../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, ROOT), "utf8");
const MD = read("VIDEOS.md");
const PAGE = read("web/app.html");
const APP = [...PAGE.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!).find((b) => b.includes("\nfunction exVisual(")) ?? "";
assert.ok(APP, "the app script is not in the build — run node web/app.ts");

function fnOf(name: string): string {
  const at = APP.indexOf("\nfunction " + name + "(");
  assert.ok(at >= 0, "no function " + name + " in the built page");
  let d = 0;
  for (let i = APP.indexOf("{", at); i < APP.length; i++) {
    if (APP[i] === "{") d++;
    else if (APP[i] === "}") { d--; if (!d) return APP.slice(at + 1, i + 1); }
  }
  return assert.fail(name + " has no matching close brace");
}
function lift<T>(names: string[], ret: string, scope: Record<string, unknown>): T {
  const keys = Object.keys(scope);
  // eslint-disable-next-line no-new-func
  return new Function(...keys, names.map(fnOf).join("\n") + "\nreturn " + ret + ";")(...keys.map((k) => scope[k])) as T;
}
const constOf = (name: string): string => {
  const m = new RegExp("\\nconst " + name + " = (.*);\\n").exec(APP);
  assert.ok(m, "no const " + name + " in the built page");
  return m[1]!;
};
const EX_ANIM = JSON.parse(constOf("EX_ANIM")) as Record<string, string>;
const EX_STILL = JSON.parse(constOf("EX_STILL")) as Record<string, string>;
const BUILT_CLIPS = JSON.parse(constOf("CLIPS")) as Record<string, { v: string; p: string }>;
const esc = lift<(s: string) => string>(["esc"], "esc", {});
const SCHEMATIC = "<svg class=\"exfig\"></svg>";
const ICON = { play: "<svg class=\"play\"></svg>" };

/** exVisual and its clip helpers, lifted from the build, over a CLIPS of the test's choosing. */
function visuals(CLIPS: Record<string, { v: string; p: string }>, CLIP_DEAD: Record<string, boolean> = {}) {
  return lift<{ exVisual: (e: object) => string; wuDemosHtml: (m: string[]) => string }>(
    ["clipFor", "clipKeyFor", "exVisual", "wuDrillKey", "wuDrillName", "wuDemoFallbackHtml", "wuDemoHtml", "wuDemosHtml"],
    "{ exVisual, wuDemosHtml }",
    { CLIPS, CLIP_DEAD, EX_ANIM, EX_STILL, ICON, esc, exAnim: () => SCHEMATIC, RC: { WARMUP_MOVEMENTS } },
  );
}
const SQUAT = { id: "squat", name: "Goblet / bodyweight squat", pattern: "squat", anim: "goblet-squat" };
const BOX = { id: "boxSquat", name: "Box squat", pattern: "squat" };
const CLIP = (f: string, poster = true) => ({ v: "videos/" + f + "?v=1", p: poster ? "videos/" + demoPosterFile(f) + "?v=1" : "" });

test("the clip list in code is VIDEOS.md's Appendix A, row for row", () => {
  const appendix = MD.slice(MD.indexOf("PROMPT END"));
  const rows = [...appendix.matchAll(/^\| (\d+) \| `([^`]+)` \| `([^`]+)` \| ([^|]+?) \| [^|]+ \|$/gm)]
    .map((m) => ({ n: Number(m[1]), file: m[2]!, id: m[3]! }));
  assert.ok(rows.length > 0, "Appendix A did not parse");
  assert.deepEqual(DEMO_CLIPS.map((c) => ({ n: c.n, file: c.file, id: c.id })), rows);
  const names = DEMO_CLIPS.map((c) => c.file.split("/")[1]);
  assert.equal(new Set(names).size, names.length, "two clips share a file name, so a download named after one is ambiguous");
  for (const c of DEMO_CLIPS) assert.ok(!/^\d/.test(c.file.split("/")[1]!), c.file + " starts with a digit and would read as a clip number");
});

test("a download is matched by its number or its name, tidied — and never guessed", () => {
  const n = (s: string) => demoClipForDownload(s)?.n ?? null;
  assert.equal(n("1.mp4"), 1);
  assert.equal(n("01.mov"), 1);
  assert.equal(n("clip 77.mp4"), 77);
  assert.equal(n("goblet-squat.mp4"), 1);
  assert.equal(n("Downloads/Goblet-Squat (2).MOV"), 1, "a browser's (2) suffix, capitals and a folder are tidied away");
  assert.equal(n("43 plank.mp4"), 43, "a number with its own clip's name is fine");
  assert.equal(n("2 ankle rocks.mp4"), 2);
  assert.equal(n("1 plank.mp4"), null, "a number and a name that disagree are reported, not guessed");
  assert.equal(n("78.mp4"), null, "no clip 78");
  assert.equal(n("0.mp4"), null);
  assert.equal(n("squat.mp4"), null, "an id is not a file name, and 'squat' alone is not exact");
  assert.equal(n("IMG_4471.mov"), null);
  assert.equal(n("notes.txt"), null);
  const plan = planClips(["/d/1.mp4", "/d/goblet-squat.mov", "/d/2.mp4", "/d/holiday.mp4"]);
  assert.deepEqual(plan.use.map((u) => u.clip.n), [2]);
  assert.deepEqual(plan.clashes.map((c) => c.clip.n), [1], "two files for clip 1: neither is used, the owner picks");
  assert.deepEqual(plan.unknown, ["/d/holiday.mp4"]);
});

test("the build lists exactly the clips on disk, with a still only when one is there", () => {
  const onDisk: Record<string, boolean> = {};
  for (const c of DEMO_CLIPS) if (hasClipOnDisk(c.file)) onDisk[c.kind + ":" + c.id] = true;
  assert.deepEqual(Object.keys(BUILT_CLIPS).sort(), Object.keys(onDisk).sort(),
    "the built page's CLIPS does not match docs/videos/ — run node web/app.ts");
  for (const c of DEMO_CLIPS) {
    const got = BUILT_CLIPS[c.kind + ":" + c.id];
    if (!got) continue;
    assert.match(got.v, new RegExp("^videos/" + c.file.replace(/[.]/g, "\\.") + "\\?v=[0-9a-f]{10}$"));
    assert.equal(!!got.p, existsSync(join(new URL("docs/videos/", ROOT).pathname, demoPosterFile(c.file))));
  }
  // Nothing stray in docs/videos/: every file there is a clip or its still, under its own name.
  const dir = new URL("docs/videos/", ROOT).pathname;
  if (existsSync(dir)) {
    const known = new Set(DEMO_CLIPS.flatMap((c) => [c.file, demoPosterFile(c.file)]));
    for (const folder of readdirSync(dir)) {
      if (!statSync(join(dir, folder)).isDirectory()) { assert.fail("docs/videos/" + folder + " is not a clip folder"); }
      for (const f of readdirSync(join(dir, folder))) assert.ok(known.has(folder + "/" + f), "docs/videos/" + folder + "/" + f + " is not a clip or a clip's still");
    }
  }
});

test("with no clips, every thumbnail is exactly what it was before", () => {
  const { exVisual, wuDemosHtml } = visuals({});
  assert.ok(exVisual(SQUAT).includes('data-exdemo="goblet-squat"'), "a WebP exercise keeps its tappable demo");
  assert.ok(!exVisual(SQUAT).includes("data-exclip"), "and offers no clip");
  assert.equal(exVisual(BOX), SCHEMATIC, "an exercise with no artwork keeps the plain schematic figure, not a button");
  assert.equal(wuDemosHtml(Object.values(WARMUP_MOVEMENTS)), "", "no warm-up clips, no row at all");
  assert.equal(wuDemosHtml(["potentiate"]), "");
});

test("a clip on disk shows its still, plays on a tap, and falls back once it has failed", () => {
  const CLIPS = { "exercise:boxSquat": CLIP("strength/box-squat.mp4"), "exercise:squat": CLIP("strength/goblet-squat.mp4", false) };
  const on = visuals(CLIPS);
  const box = on.exVisual(BOX);
  assert.ok(box.startsWith('<button class="ex-shot"') && box.includes('data-exclip="exercise:boxSquat"'), "the clip is a tappable demo");
  assert.ok(box.includes('src="videos/strength/box-squat.jpg?v=1"') && box.includes('data-clipfb="exercise:boxSquat"'),
    "its still is the thumbnail, marked so a failed load retires the clip");
  assert.ok(box.includes("data-cliphost"), "the button is the host a failure replaces");
  const squat = on.exVisual(SQUAT);
  assert.ok(squat.includes('data-exclip="exercise:squat"') && squat.includes("data:image/webp"),
    "a clip without a still keeps the old WebP still as its thumbnail");
  const dead = visuals(CLIPS, { "exercise:boxSquat": true });
  assert.equal(dead.exVisual(BOX), SCHEMATIC, "a clip that failed is never offered again this session");
});

test("the warm-up card names each drill that has a clip, and only those", () => {
  const { wuDemosHtml } = visuals({ "warmup:ankle_rocks": CLIP("warm-up/ankle-rocks.mp4"), "warmup:potentiate": CLIP("warm-up/strides.mp4", false) });
  const row = wuDemosHtml([WARMUP_MOVEMENTS.ankle_rocks, WARMUP_MOVEMENTS.leg_swings_fb]);
  assert.equal((row.match(/data-exclip=/g) || []).length, 1, "leg swings has no clip, so no tile");
  assert.ok(row.includes('data-exclip="warmup:ankle_rocks"') && row.includes(">Ankle rocks</span>"), "the tile carries the drill's name");
  const strides = wuDemosHtml(["potentiate"]);
  assert.ok(strides.includes('data-exclip="warmup:potentiate"') && strides.includes(">Strides</span>"));
  assert.ok(!strides.includes("<img"), "no still, no broken image");
});

test("every place that shows a movement reaches the clip, and the failure path is wired once", () => {
  const strip = (s: string) => s.replace(/^\s*\/\/.*$/gm, "");
  assert.match(strip(fnOf("warmupHtml")), /wuDemosHtml\(p\.movements\)/, "the mobilise row offers its drills' clips");
  assert.match(strip(fnOf("warmupHtml")), /wuDemosHtml\(\["potentiate"\]\)/, "the strides row offers the strides clip");
  assert.match(strip(fnOf("exerciseBlock")), /e\.anat \? stretchVisual\(e\)/, "a stretch row's thumbnail can be its clip");
  assert.match(strip(fnOf("strPaint")), /strClipShow\(clipKeyFor\("stretch", cur\.stretch\.id\)/, "the stretch player plays the clip");
  assert.match(strip(fnOf("stretchStop")), /strClipStop\(\)/, "closing the stretches stops the clip (a detached video keeps playing)");
  assert.match(strip(fnOf("wireExDemos")), /\[data-exclip\]/, "a clip-only thumbnail (no WebP) is wired too");
  assert.match(strip(fnOf("openExDemo")), /addEventListener\("error"[\s\S]*clipRetire/, "a clip that will not play retires itself");
  assert.match(strip(fnOf("exLbArt")), /!src && !pattern/, "a drill with no artwork closes rather than showing the wrong movement");
  // The still's error listener lives on document, so it must be added once at the top level, never in
  // wire() (which runs after every render and would stack a copy each time).
  assert.ok(/\ntry \{ document\.addEventListener\("error", clipOnError, true\); \} catch \(e\) \{\}\n/.test(APP), "the failure listener is registered at the top level");
  assert.ok(!fnOf("wire").includes("clipOnError"), "and not from wire()");
  // CLIP_DEAD is read by every renderer; a const read before its declaration throws silently.
  assert.ok(APP.indexOf("\nconst CLIP_DEAD = {};") < APP.indexOf("\nfunction exVisual("), "CLIP_DEAD is declared beside CLIPS, above the renderers");
});

test("the offline cache leaves clips to the network, and still parses", () => {
  const sw = read("docs/sw.js");
  assert.doesNotThrow(() => new vm.Script(sw), "docs/sw.js does not parse — a broken service worker breaks the offline app");
  const lit = /\/\\\.mp4\(\\\?\|\$\)\//.exec(sw);
  assert.ok(lit, "the service worker no longer skips .mp4 files");
  const re = new Function("return " + lit[0])() as RegExp;
  assert.ok(re.test("https://x/Inte-Run/videos/strength/goblet-squat.mp4?v=abc"));
  assert.ok(re.test("interun://app/videos/warm-up/a-skip.mp4"));
  assert.ok(!re.test("https://x/videos/strength/goblet-squat.jpg?v=abc"), "stills are cached like any picture");
  assert.ok(!re.test("https://x/videos/x.mp4.jpg"));
});

test("the owner's video page is current with VIDEOS.md", () => {
  const built = buildVideoPromptsPage(MD, hasClipOnDisk);
  assert.equal(read("docs/make-videos/index.html"), built, "docs/make-videos/ is stale — run node tools/make-video-prompts.ts");
});

test("every clip has one self-contained prompt and the check the owner makes before keeping it", () => {
  const briefs = readClipBriefs(MD);
  const page = read("docs/make-videos/index.html");
  assert.equal(briefs.length, DEMO_CLIPS.length);
  assert.equal((page.match(/<div class="clip[ "]/g) || []).length, DEMO_CLIPS.length, "one card per clip");
  for (const b of briefs) {
    const p = clipPrompt(b);
    assert.ok(p.includes(b.show), "clip " + b.clip.n + "'s prompt lost its Show line");
    assert.ok(p.includes("reference pictures"), "clip " + b.clip.n + "'s prompt does not stand on its own");
    assert.ok(!/Avoid:/.test(p), "clip " + b.clip.n + ": a video model draws what a prompt names, so the faults stay out of it");
    assert.ok(/side-on|front-on|three-quarter/.test(p), "clip " + b.clip.n + " names no camera angle");
    assert.ok(page.includes(escHtml(b.cue)), "clip " + b.clip.n + "'s card does not quote the app's words to check against");
    assert.ok(page.includes(escHtml(b.avoid)), "clip " + b.clip.n + "'s card does not list the faults to look for");
    assert.ok(page.includes("Save it as <code>" + b.clip.n + ".mp4</code>"), "clip " + b.clip.n + " does not say what to name the file");
  }
  // The two drills the app never shows are marked, from the appendix's own words.
  assert.deepEqual(briefs.filter((b) => b.unused).map((b) => b.clip.id).sort(), ["ankling", "high_knees"]);
});

test("the iPhone bundle carries the clips, not the owner's page, and serves them as video", () => {
  const mk = read("ios/make-project.py");
  const script = mk.slice(mk.indexOf("EMBED_SCRIPT = r'''"), mk.indexOf("'''", mk.indexOf("EMBED_SCRIPT = r'''") + 20));
  assert.match(script, /--exclude 'make-videos'/, "the video-making page is for the owner, not the app");
  assert.ok(!/--exclude 'videos'/.test(script), "the clips themselves must ship in the bundle");
  assert.match(read("ios/InteRun.xcodeproj/project.pbxproj"), /--exclude 'make-videos'/, "the generated project is behind make-project.py");
  assert.match(read("ios/InteRun/BundleSchemeHandler.swift"), /case "mp4": return "video\/mp4"/);
});
