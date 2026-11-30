/**
 * Puts the owner's downloaded demonstration clips into the app.
 *
 *   node tools/prepare-clips.ts ~/Downloads/inte-run-videos
 *   node tools/prepare-clips.ts <folder> --check      (say what would happen; change nothing)
 *
 * For each video in the folder (and any folders inside it):
 *  1. Works out which clip it is from its name — the clip's number ("1.mp4") or its full name
 *     ("goblet-squat.mp4") — with `demoClipForDownload`. Anything else is reported and left alone:
 *     a clip filed under the wrong movement would teach the wrong technique.
 *  2. Makes it square, 720 × 720, silent, small and quick to start, and makes its thumbnail still
 *     (tools/clip-convert.swift, Apple's own AVFoundation: nothing to install).
 *  3. Writes both to docs/videos/<folder>/<name>.mp4 / .jpg, where the build finds them.
 * Then it rewrites the owner's video page (docs/make-videos/) so its "In the app" count is right.
 *
 * Afterwards: `node web/app.ts`, look at the clips in the app, `npm run verify`, commit. The clips go
 * live on Pages with the push, and on the iPhone with its next Xcode build (the over-the-air update
 * carries index.html alone; until then the phone shows its old artwork for them — see web/app.ts).
 *
 * ⚠️ THE OWNER CHECKS EVERY CLIP'S TECHNIQUE BEFORE IT SHIPS. This tool checks names, shape and size,
 * never the movement. Say so when reporting what it added.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_CLIPS, DEMO_CLIP_DIR, demoClipForDownload, demoPosterFile, type DemoClip } from "../src/view/demo-clips.ts";
import { buildVideoPromptsPage, hasClipOnDisk, PAGE_PATH } from "./make-video-prompts.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const VIDEO = /\.(mp4|mov|m4v|webm)$/i;

/** Every video file under a folder, nearest first. */
export function findVideos(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      if (name.startsWith(".")) continue;
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (VIDEO.test(name)) out.push(p);
    }
  };
  walk(dir);
  return out;
}

export type Plan = {
  use: Array<{ path: string; clip: DemoClip }>;
  unknown: string[];
  /** Two or more files that name the same clip: none of them is used, so the owner picks. */
  clashes: Array<{ clip: DemoClip; paths: string[] }>;
};

/** Which file becomes which clip. Pure: names in, decisions out. */
export function planClips(paths: string[]): Plan {
  const byClip = new Map<number, string[]>();
  const unknown: string[] = [];
  for (const p of paths) {
    const c = demoClipForDownload(p);
    if (!c) { unknown.push(p); continue; }
    byClip.set(c.n, [...(byClip.get(c.n) || []), p]);
  }
  const use: Plan["use"] = [];
  const clashes: Plan["clashes"] = [];
  for (const [n, ps] of [...byClip].sort((a, b) => a[0] - b[0])) {
    const clip = DEMO_CLIPS[n - 1]!;
    if (ps.length === 1) use.push({ path: ps[0]!, clip });
    else clashes.push({ clip, paths: ps });
  }
  return { use, unknown, clashes };
}

function converter(): string {
  const bin = join(tmpdir(), "interun-clip-convert");
  const src = join(root, "tools", "clip-convert.swift");
  if (!existsSync(bin) || statSync(bin).mtimeMs < statSync(src).mtimeMs) {
    execFileSync("swiftc", ["-O", src, "-o", bin], { stdio: ["ignore", "ignore", "inherit"] });
  }
  return bin;
}

function main() {
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const outArg = args.indexOf("--out");
  const outDir = outArg >= 0 ? args[outArg + 1]! : join(root, "docs", DEMO_CLIP_DIR);
  const dir = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--out");
  if (!dir || !existsSync(dir)) {
    console.error("Give the folder the clips are in, for example: node tools/prepare-clips.ts ~/Downloads/inte-run-videos");
    process.exit(1);
  }
  const plan = planClips(findVideos(dir));
  const rel = (p: string) => relative(dir, p);
  for (const u of plan.unknown) console.log("Left alone: " + rel(u) + " — its name is not a clip number (1 to " + DEMO_CLIPS.length + ") or a clip's name.");
  for (const c of plan.clashes) console.log("Left alone: " + c.paths.map(rel).join(" and ") + " — all say they are clip " + c.clip.n + ". Keep one and run this again.");
  if (!plan.use.length) { console.log("No clips to add."); return; }
  if (check) {
    for (const u of plan.use) console.log("Would add clip " + u.clip.n + " (" + u.clip.file + ") from " + rel(u.path));
    return;
  }
  const bin = converter();
  const added: string[] = [];
  for (const u of plan.use) {
    const out = join(outDir, u.clip.file);
    mkdirSync(dirname(out), { recursive: true });
    let info: { in: { w: number; h: number; seconds: number; audio: boolean }; out: { bytes: number; frames: number } };
    try {
      info = JSON.parse(execFileSync(bin, [u.path, out, join(outDir, demoPosterFile(u.clip.file))], { encoding: "utf8" }).trim());
    } catch (e) {
      console.log("Could not use clip " + u.clip.n + " (" + rel(u.path) + "): " + String((e as Error).message).split("\n")[0]);
      continue;
    }
    // AVAssetWriter's fast-start pass can leave its first draft beside the file (seen under the
    // sandbox as "<name>.mp4.sb-…"). Never let one reach docs/.
    for (const f of [out, join(outDir, demoPosterFile(u.clip.file))]) {
      for (const n of readdirSync(dirname(f))) if (n.startsWith(basename(f) + ".sb-")) rmSync(join(dirname(f), n));
    }
    const notes: string[] = [];
    if (info.in.seconds < 4 || info.in.seconds > 12) notes.push("it is " + info.in.seconds.toFixed(1) + " s long (the brief asks for 6 to 10)");
    if (info.in.w !== info.in.h) notes.push("cropped from " + info.in.w + " × " + info.in.h + " to the middle square — check nothing was cut off");
    if (info.in.audio) notes.push("its sound was removed");
    added.push(u.clip.n + " · " + u.clip.file + " · " + Math.round(info.out.bytes / 1024) + " KB" + (notes.length ? " — " + notes.join("; ") : ""));
  }
  console.log("Added " + added.length + " clip" + (added.length === 1 ? "" : "s") + ":\n  " + added.join("\n  "));
  if (outArg < 0) {
    writeFileSync(PAGE_PATH, buildVideoPromptsPage(readFileSync(join(root, "VIDEOS.md"), "utf8"), hasClipOnDisk), "utf8");
    console.log("Updated docs/make-videos/ (" + DEMO_CLIPS.filter((c) => hasClipOnDisk(c.file)).length + " of " + DEMO_CLIPS.length + " in the app).");
  }
  console.log("Next: node web/app.ts, then WATCH each clip in the app against its cue before it ships.");
}

if (import.meta.url === "file://" + process.argv[1]) main();
