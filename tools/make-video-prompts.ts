/**
 * Writes docs/make-videos/index.html — the owner's page for making the demonstration videos, one
 * ready-to-paste prompt per clip.
 *
 *   node tools/make-video-prompts.ts
 *
 * WHY THIS EXISTS. VIDEOS.md was written as ONE long prompt for ChatGPT, which then could not make
 * video at all (2026-11-30: "connected Canva account does not provide access to the advanced video
 * feature"). The tools that can — Google Flow first — make one clip per request and remember nothing
 * between requests, so every clip needs a prompt that stands on its own: the look, the camera, the kit
 * and the movement, all in one paste. This page is that, built FROM VIDEOS.md so the two never drift
 * (test/make-videos-page.test.ts rebuilds it and compares). Change a clip in VIDEOS.md, run this.
 *
 * Each clip also shows "In the app" once its file is in docs/videos/ (tools/prepare-clips.ts reruns
 * this after adding clips). Ticks the owner makes on the page live in his browser only.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_CLIPS, DEMO_CLIP_DIR, type DemoClip } from "../src/view/demo-clips.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export type ClipBrief = {
  clip: DemoClip;
  name: string;
  camera: string;
  kit: string;
  show: string;
  cue: string;
  avoid: string;
  /** VIDEOS.md Appendix A says the app never shows this drill to a runner today. */
  unused: boolean;
};

/** Every clip's entry in the brief, in order, read from VIDEOS.md. Throws on anything it cannot read. */
export function readClipBriefs(md: string): ClipBrief[] {
  const start = md.indexOf("PROMPT START");
  const end = md.indexOf("PROMPT END");
  if (start < 0 || end < start) throw new Error("VIDEOS.md has lost its PROMPT START / PROMPT END lines");
  const prompt = md.slice(start, end);
  const appendix = md.slice(end);
  return DEMO_CLIPS.map((clip) => {
    const head = "**" + clip.n + " · `" + clip.file + "` — ";
    const at = prompt.indexOf(head);
    if (at < 0) throw new Error("clip " + clip.n + " (" + clip.file + ") has no entry in VIDEOS.md");
    const rest = prompt.slice(at + head.length);
    const stop = rest.search(/\n(\*\*\d+ · |#)/);
    const block = stop < 0 ? rest : rest.slice(0, stop);
    const name = block.slice(0, block.indexOf("**")).trim();
    const line = (label: string): string => {
      const m = new RegExp("^- " + label + ": (.+)$", "m").exec(block);
      return m ? m[1]!.trim() : "";
    };
    const camKit = line("Camera");
    const k = camKit.lastIndexOf(" Kit: ");
    if (k < 0) throw new Error("clip " + clip.n + ": its Camera line has no Kit");
    const camera = camKit.slice(0, k).replace(/\.$/, "").trim();
    const kit = camKit.slice(k + 6).replace(/\.$/, "").trim();
    const show = line("Show");
    const avoid = line("Avoid");
    const cue = (line("App cue") || line("App says") || line("App shows")).replace(/^"|"$/g, "");
    if (!show || !avoid || !cue) throw new Error("clip " + clip.n + ": missing Show, Avoid or App cue");
    const row = new RegExp("^\\| " + clip.n + " \\| `[^`]+` \\| `[^`]+` \\| [^|]+ \\| ([^|]+) \\|$", "m").exec(appendix);
    return { clip, name, camera, kit, show, cue, avoid, unused: !!row && /never shown/.test(row[1]!) };
  });
}

/** What the brief's three camera words mean, said in full, because each prompt stands alone. */
function cameraWords(camera: string): string {
  const base = camera.split(/[,—]/)[0]!.trim();
  const meaning: Record<string, string> = {
    "side-on": "an exact side view, with her facing the right of the frame",
    "front-on": "she faces the camera",
    "three-quarter": "halfway between side-on and facing the camera, her body turned 45° toward the right of the frame",
  };
  const m = meaning[base];
  const tracking = /tracking/.test(camera);
  return (m ? camera + " (" + m + ")" : camera) + ". " +
    (tracking
      ? "The camera glides alongside at her speed, at the same height and distance, keeping her in the middle of the frame; travel is left to right"
      : "A fixed camera on a tripod: no zoom, no pan, no shake") +
    ". Camera at the height of her hips in that position (about 1 m standing, lower when kneeling, about 40 cm when lying on the mat), a natural 50 mm lens with no wide-angle distortion";
}

/** How a clip of this kind moves. */
function movementWords(c: DemoClip): string {
  if (c.kind === "stretch") return "Ease into the stretch over about 2 seconds, hold completely still with slow, calm breathing, then ease back out to the start position. Never bounce.";
  if (c.kind === "warmup") return "Real speed: relaxed, light and rhythmic, a warm-up rather than a workout.";
  return "Real-time speed, smooth and controlled like a coach demonstrating: about 2 seconds down, a brief pause, about 1 second up (swings, carries and jumps move at their own natural speed). Light-to-moderate weight, never a heavy or all-out effort.";
}

/** The prompt for one clip: everything a video tool needs, in one paste, for use with the two reference pictures. */
export function clipPrompt(b: ClipBrief): string {
  return [
    "Photorealistic live-action video, one continuous take of about 8 seconds, real-time speed, no slow motion.",
    "",
    "Use my two reference pictures: the same woman from the performer picture (same face, dark brown hair in a low bun, plain teal short-sleeved T-shirt, near-black 7/8 running tights, white ankle socks, plain white running shoes, no watch or jewellery), in the same studio from the room picture (smooth pale grey-green wall, light-grey rubber floor, a slim teal skirting band, soft even daylight from the front, no windows, mirrors or signs).",
    "",
    "Exercise: " + b.name + ".",
    "",
    "Camera: " + cameraWords(b.camera) + ". Her whole body and all the kit stay in frame the whole time, kept within the middle square of the picture with clear space on every side, including raised arms and the top of any jump.",
    "",
    "Kit in shot: " + (/^none$/i.test(b.kit) ? "nothing; the floor is clear" : b.kit + ", exactly as in the room picture; nothing else in the room") + ".",
    "",
    "What she does: " + b.show,
    "",
    movementWords(b.clip) + " The clip starts and ends in the same position so it loops without a jump.",
    "",
    // ⚠️ THE BRIEF'S "Avoid" LINE IS NOT IN THE VIDEO PROMPT, ON PURPOSE. Video models tend to draw what
    // a prompt names, so "Avoid: heels lifting" can put lifting heels INTO the clip; Google's own
    // prompting advice is to describe what you want. The Show line already says the correct form in
    // full, and the faults are on the card under "Remake it if you see", for the owner's check.
    "No text, captions, graphics or logos anywhere, no music or voice, no other people. She does not talk or look at the camera.",
  ].join("\n");
}

export const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const esc = escHtml;

const IMAGE_A = [
  "A photorealistic reference picture for a set of exercise videos: one woman shown twice, side by side, whole body head to toe.",
  "Left: standing relaxed and tall, facing the camera. Right: the same woman in an exact side profile, facing right.",
  "She is about 30, with a lean distance-runner's build (fit, not a bodybuilder) and dark brown hair tied back in a low bun. Calm, neutral face.",
  "Clothes: a fitted, plain, short-sleeved running T-shirt in teal #0c7b70; fitted 7/8-length running tights in near-black green #14201b that end just above the ankle; plain white ankle socks; plain white running shoes. No logos, stripes or brand marks anywhere, no watch, jewellery, headphones or hat.",
  "Setting: a bright, minimal studio with a smooth matte pale grey-green wall (#eef1f1), a light-grey rubber floor (#dbe1e0) and a slim 10 cm teal skirting band where they meet. Soft, even 5,500 K light from the front and slightly above. Camera level at about 1 m with a natural 50 mm lens.",
].join("\n\n");

const IMAGE_B = [
  "A photorealistic reference picture of an empty exercise studio, seen from the side at about 1 m height with a natural 50 mm lens, soft even 5,500 K light.",
  "Room: a long, smooth, matte pale grey-green wall (#eef1f1), a smooth light-grey rubber floor (#dbe1e0) with no markings, and a slim 10 cm teal (#0c7b70) skirting band where they meet. No windows, mirrors, posters, signs, plants or writing.",
  "Lined up neatly along the wall, all plain and matte with no logos or writing: a free-standing wall panel 2 m tall and 1 m wide painted the same pale grey-green; a stone-grey exercise mat; a 15 cm plywood step; a 40 cm plywood box; three 10 cm plywood blocks; a flat bench with near-black green upholstery; two matte black dumbbells; one matte black kettlebell; a barbell on the floor with one matte black full-size plate on each end; a matte black power rack with four uprights, a pull-up bar across the top and long safety arms; a teal resistance band with a plain black handle at each end; a light-grey 65 cm Swiss ball; three teal mini hurdles 15 cm high.",
].join("\n\n");

function copyBox(label: string, text: string): string {
  return '<div class="copy-box"><div class="copy-head"><span>' + esc(label) + '</span><button class="copy-btn" data-copy>Copy</button></div>' +
    '<pre class="copy-text">' + esc(text) + "</pre></div>";
}

function clipCard(b: ClipBrief, inApp: boolean): string {
  const short = b.clip.file.split("/")[1]!;
  return '<div class="clip' + (inApp ? " in-app" : "") + '" data-n="' + b.clip.n + '" id="clip-' + b.clip.n + '">' +
    '<div class="clip-head"><span class="clip-n">' + b.clip.n + "</span>" +
    '<div class="clip-meta"><h3 class="clip-title">' + esc(b.name) + "</h3>" +
    '<div class="clip-file">Save it as <code>' + b.clip.n + ".mp4</code> or <code>" + esc(short) + "</code></div>" +
    (inApp ? '<span class="badge badge-in">In the app</span>' : "") +
    (b.unused ? '<span class="badge badge-later">Optional — the app does not use this drill yet</span>' : "") +
    "</div></div>" +
    copyBox("Prompt for clip " + b.clip.n, clipPrompt(b)) +
    '<div class="check"><strong>Check before you keep it</strong>' +
    "<p><b>The app says:</b> “" + esc(b.cue) + "”</p>" +
    "<p><b>Remake it if you see:</b> " + esc(b.avoid) + "</p></div>" +
    '<ul class="checklist"><li data-id="clip-' + b.clip.n + '"><span class="check-box"></span><span class="check-text">Made, checked and saved as ' + b.clip.n + ".mp4</span></li></ul>" +
    "</div>";
}

export function buildVideoPromptsPage(md: string, hasClip: (file: string) => boolean): string {
  const briefs = readClipBriefs(md);
  const inApp = briefs.filter((b) => hasClip(b.clip.file)).length;
  const group = (kind: DemoClip["kind"], from: number) =>
    briefs.filter((b) => b.clip.kind === kind && b.clip.n >= from).map((b) => clipCard(b, hasClip(b.clip.file))).join("\n");
  const first = briefs[0]!;
  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Make the Videos</title>
<!-- GENERATED by tools/make-video-prompts.ts from VIDEOS.md — never edit by hand; edit VIDEOS.md and rerun.
     test/make-videos-page.test.ts rebuilds it and fails if this copy is stale. Left out of the app bundle
     (ios/make-project.py). Ticks live in this browser only (localStorage). -->
<style>
  :root {
    --bg: #F4F8F7; --surface: #FFFFFF; --surface-2: #EDF4F2; --text: #1A2D2A; --muted: #50706B;
    --border: #CCE0DC; --teal: #0A7A6E; --teal-light: #E3F5F3; --purple: #5B4FCF; --purple-light: #EEEAFF;
    --amber: #8F5807; --amber-light: #FFF4E0; --done-bg: #E3F5F3; --on-accent: #FFFFFF;
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
      --bg: #0D1F1C; --surface: #142620; --surface-2: #1C3530; --text: #E2EFED; --muted: #9DBDB8;
      --border: #2A4440; --teal: #3FC1B0; --teal-light: #0D2E2A; --purple: #A99CFF; --purple-light: #1E1A40;
      --amber: #F2B45C; --amber-light: #2A1E08; --done-bg: #0D2E2A; --on-accent: #0D1F1C;
    }
  }
  :root[data-theme="dark"] {
    --bg: #0D1F1C; --surface: #142620; --surface-2: #1C3530; --text: #E2EFED; --muted: #9DBDB8;
    --border: #2A4440; --teal: #3FC1B0; --teal-light: #0D2E2A; --purple: #A99CFF; --purple-light: #1E1A40;
    --amber: #F2B45C; --amber-light: #2A1E08; --done-bg: #0D2E2A; --on-accent: #0D1F1C;
  }
  :root[data-theme="light"] {
    --bg: #F4F8F7; --surface: #FFFFFF; --surface-2: #EDF4F2; --text: #1A2D2A; --muted: #50706B;
    --border: #CCE0DC; --teal: #0A7A6E; --teal-light: #E3F5F3; --purple: #5B4FCF; --purple-light: #EEEAFF;
    --amber: #8F5807; --amber-light: #FFF4E0; --done-bg: #E3F5F3; --on-accent: #FFFFFF;
  }
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 17px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; padding: 24px 16px 80px; }
  .page { max-width: 680px; margin: 0 auto; }
  a { color: var(--teal); }
  code { font: 15px ui-monospace, SFMono-Regular, Menlo, monospace; background: var(--surface-2); padding: 1px 5px; border-radius: 5px; overflow-wrap: anywhere; }
  .header { text-align: center; padding: 28px 0 24px; }
  .eyebrow { font-size: 13px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--teal); margin-bottom: 10px; }
  h1 { font-size: clamp(30px, 6vw, 40px); line-height: 1.15; margin: 0 0 12px; text-wrap: balance; }
  .header p { color: var(--muted); margin: 0 auto; max-width: 520px; text-wrap: balance; }
  .progress { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 16px 20px; margin: 0 0 16px; display: flex; align-items: center; gap: 14px; }
  .progress-label { font-size: 15px; font-weight: 600; color: var(--muted); white-space: nowrap; }
  .track { flex: 1; height: 8px; background: var(--border); border-radius: 4px; overflow: hidden; }
  .fill { height: 100%; width: 0; background: var(--teal); border-radius: 4px; transition: width 0.3s ease; }
  .count { font-size: 15px; font-weight: 700; color: var(--teal); white-space: nowrap; min-width: 52px; text-align: right; }
  .in-app-line { text-align: center; font-size: 15px; color: var(--muted); margin: 0 0 24px; }
  .step { background: var(--surface); border: 1.5px solid var(--border); border-radius: 16px; padding: 22px 20px; margin-bottom: 16px; }
  .step-header { display: flex; gap: 16px; align-items: flex-start; margin-bottom: 14px; }
  .step-num { font-size: 34px; font-weight: 900; line-height: 1; color: var(--teal); opacity: 0.45; min-width: 36px; font-variant-numeric: tabular-nums; }
  .step-meta { flex: 1; min-width: 0; }
  .badge { display: inline-block; font-size: 12px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; padding: 2px 10px; border-radius: 20px; margin: 0 6px 6px 0; }
  .badge-you { background: var(--teal-light); color: var(--teal); }
  .badge-claude { background: var(--purple-light); color: var(--purple); }
  .badge-in { background: var(--teal); color: var(--on-accent); }
  .badge-later { background: var(--amber-light); color: var(--amber); letter-spacing: 0.04em; text-transform: none; }
  .step-title { font-size: 21px; line-height: 1.25; margin: 0; text-wrap: balance; }
  .step p, .step ol, .step ul { margin: 0 0 12px; }
  .step ol { padding-left: 22px; }
  .step li + li { margin-top: 6px; }
  .info-box { margin-top: 14px; background: var(--amber-light); border-left: 4px solid var(--amber); border-radius: 0 10px 10px 0; padding: 12px 14px; }
  .info-box strong { display: block; color: var(--amber); }
  .copy-box { margin-top: 14px; border: 1.5px solid var(--border); border-radius: 12px; overflow: hidden; background: var(--surface-2); }
  .copy-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 6px 6px 14px; border-bottom: 1px solid var(--border); font-size: 15px; font-weight: 700; color: var(--muted); }
  .copy-btn { min-height: 44px; min-width: 88px; padding: 0 16px; border: 0; border-radius: 10px; background: var(--teal); color: var(--on-accent); font: 700 16px -apple-system, system-ui, sans-serif; cursor: pointer; }
  .copy-text { margin: 0; padding: 12px 14px; white-space: pre-wrap; overflow-wrap: anywhere; font: 15px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--text); max-height: 260px; overflow-y: auto; overflow-x: clip; }
  h2 { font-size: 24px; line-height: 1.2; margin: 32px 0 6px; }
  .group-lead { color: var(--muted); margin: 0 0 16px; }
  .clip { background: var(--surface); border: 1.5px solid var(--border); border-radius: 16px; padding: 18px 18px 8px; margin-bottom: 16px; }
  .clip.done { background: var(--done-bg); border-color: var(--teal); }
  .clip-head { display: flex; gap: 14px; align-items: flex-start; }
  .clip-n { font-size: 28px; font-weight: 900; line-height: 1.1; color: var(--teal); min-width: 40px; font-variant-numeric: tabular-nums; }
  .clip-meta { flex: 1; min-width: 0; }
  .clip-title { font-size: 19px; line-height: 1.3; margin: 0 0 4px; }
  .clip-file { font-size: 15px; color: var(--muted); margin-bottom: 6px; }
  .check { margin-top: 14px; font-size: 15px; }
  .check strong { display: block; margin-bottom: 4px; }
  .check p { margin: 0 0 6px; }
  .checklist { list-style: none; margin: 8px 0 0; padding: 0; }
  .checklist li { display: flex; gap: 12px; align-items: flex-start; cursor: pointer; min-height: 44px; padding: 8px 0; user-select: none; }
  .check-box { width: 24px; height: 24px; flex-shrink: 0; margin-top: 2px; border: 2px solid var(--border); border-radius: 7px; background: var(--surface); display: flex; align-items: center; justify-content: center; }
  .checklist li.checked .check-box { background: var(--teal); border-color: var(--teal); }
  .checklist li.checked .check-box::after { content: ""; width: 6px; height: 11px; border: 2.5px solid var(--on-accent); border-top: 0; border-left: 0; transform: rotate(45deg) translate(-1px, -1px); }
  .check-text { flex: 1; min-width: 0; }
  .checklist li.checked .check-text { color: var(--muted); }
  .say { margin: 12px 0 0; padding: 12px 14px; border-radius: 12px; background: var(--purple-light); color: var(--text); font-weight: 600; }
</style>
</head>
<body>
<div class="page">
  <div class="header">
    <div class="eyebrow">Inte-Run · demonstration videos</div>
    <h1>Make the videos</h1>
    <p>${briefs.length} short clips: one for every strength exercise, after-run stretch and warm-up drill. You make them in a video tool from your two reference pictures, a few at a time. Claude puts them into the app.</p>
  </div>

  <div class="progress"><span class="progress-label">Made</span><div class="track"><div class="fill" id="fill"></div></div><span class="count" id="count">0 / ${briefs.length}</span></div>
  <p class="in-app-line">In the app now: <b>${inApp} of ${briefs.length}</b>. Until a clip is in, the app keeps showing what it shows today.</p>

  <div class="step">
    <div class="step-header"><span class="step-num">1</span><div class="step-meta"><span class="badge badge-you">You · once</span><h2 class="step-title">Have your two reference pictures ready</h2></div></div>
    <p>Picture A is the performer, picture B is the room and kit. Every clip is built from these two, so the same person and room appear in all of them. If ChatGPT already made them, save both and skip to step 2. If not, paste each prompt below into ChatGPT (or any picture maker) and save the results.</p>
    ${copyBox("Picture A — the performer", IMAGE_A)}
    ${copyBox("Picture B — the room and kit", IMAGE_B)}
  </div>

  <div class="step">
    <div class="step-header"><span class="step-num">2</span><div class="step-meta"><span class="badge badge-you">You · once</span><h2 class="step-title">Open Google Flow and add the pictures</h2></div></div>
    <ol>
      <li>Go to <a href="https://labs.google/fx/tools/flow" target="_blank" rel="noopener">labs.google/fx/tools/flow</a> and sign in with a Google account.</li>
      <li>Start a new project. Choose <b>Video</b>, then <b>Ingredients</b> (the option that lets you add pictures).</li>
      <li>Add picture A and picture B as the two ingredients.</li>
      <li>Pick a model that offers Ingredients (in November 2026: <b>Omni Flash 1.2</b>, or Veo 3.1 Lite). Set <b>Landscape</b> and <b>8 seconds</b>.</li>
    </ol>
    <div class="info-box"><strong>Good to know</strong>Flow can't make square videos, and it may add sound. That's fine: Claude crops each clip to a square, removes the sound and makes its thumbnail. Flow's free tier works but has a limit; a paid Google AI plan gives more. Menus change often, so if a name differs, pick the option that lets you add pictures. Runway and Kling can do the same job if you prefer them.</div>
  </div>

  <div class="step">
    <div class="step-header"><span class="step-num">3</span><div class="step-meta"><span class="badge badge-you">You</span><h2 class="step-title">Make the test clip first, then check it</h2></div></div>
    <p>Copy the prompt, paste it into Flow and make it. Then watch it against the coach's words underneath. If the technique is right and she looks like picture A, carry on. If not, make it again.</p>
    <div class="info-box"><strong>Why the checking matters</strong>A demonstration with the wrong technique can injure a runner. Remake any clip where the movement is wrong, the person, room or kit has changed, or a logo or watermark appears.</div>
  </div>
  ${clipCard(first, hasClip(first.clip.file))}

  <div class="step">
    <div class="step-header"><span class="step-num">4</span><div class="step-meta"><span class="badge badge-you">You · a few at a time</span><h2 class="step-title">Make the rest, saving each with its number</h2></div></div>
    <p>Same as the test clip: copy, paste, make, check. When you download one, name it with its number, for example <code>2.mp4</code>. The full name works too. Tick each one off as you go; your ticks stay on this device.</p>
  </div>

  <h2>Warm-up drills</h2>
  <p class="group-lead">Done before a run. Relaxed and rhythmic, not a workout.</p>
  ${group("warmup", 2)}

  <h2>Stretches after a run</h2>
  <p class="group-lead">Ease in, hold still, ease out. One-sided stretches show the right side; the app mirrors them for the left.</p>
  ${group("stretch", 2)}

  <h2>Strength</h2>
  <p class="group-lead">Two or three slow, controlled reps with a light-to-moderate weight.</p>
  ${group("exercise", 2)}

  <div class="step">
    <div class="step-header"><span class="step-num">5</span><div class="step-meta"><span class="badge badge-claude">Claude</span><h2 class="step-title">Hand them to Claude</h2></div></div>
    <p>Put the files in one folder, for example <code>Downloads/inte-run-videos</code>. You don't need to finish them all first; a batch of five is fine. Then tell Claude:</p>
    <p class="say">“My video clips are in Downloads/inte-run-videos. Please add them to the app.”</p>
    <p>Claude checks the names, makes each one square and silent, adds its thumbnail and puts it in. Each clip then shows up in the app on its own: on Pages straight away, and in the iPhone app with its next build.</p>
  </div>
</div>
<script>
  const KEY = "interun-make-videos-checks";
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  const items = Array.from(document.querySelectorAll(".checklist li[data-id]"));
  function paint() {
    const s = load();
    items.forEach((li) => li.classList.toggle("checked", !!s[li.dataset.id]));
    const n = items.filter((li) => li.classList.contains("checked")).length;
    document.getElementById("fill").style.width = (items.length ? Math.round(n / items.length * 100) : 0) + "%";
    document.getElementById("count").textContent = n + " / " + items.length;
    document.querySelectorAll(".clip").forEach((c) => {
      const li = c.querySelector(".checklist li[data-id]");
      c.classList.toggle("done", !!li && li.classList.contains("checked"));
    });
  }
  items.forEach((li) => li.addEventListener("click", () => {
    const s = load(); s[li.dataset.id] = !s[li.dataset.id]; save(s); paint();
  }));
  document.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", () => {
    const text = b.closest(".copy-box").querySelector(".copy-text").textContent;
    const done = () => { b.textContent = "Copied"; setTimeout(() => { b.textContent = "Copy"; }, 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => {});
  }));
  paint();
</script>
</body>
</html>
`;
}

export const PAGE_PATH = join(root, "docs", "make-videos", "index.html");
export const hasClipOnDisk = (file: string) => existsSync(join(root, "docs", DEMO_CLIP_DIR, file));

if (import.meta.url === "file://" + process.argv[1]) {
  const html = buildVideoPromptsPage(readFileSync(join(root, "VIDEOS.md"), "utf8"), hasClipOnDisk);
  mkdirSync(dirname(PAGE_PATH), { recursive: true });
  writeFileSync(PAGE_PATH, html, "utf8");
  console.log("Wrote docs/make-videos/index.html (" + DEMO_CLIPS.length + " clips, " +
    DEMO_CLIPS.filter((c) => hasClipOnDisk(c.file)).length + " in the app)");
}
