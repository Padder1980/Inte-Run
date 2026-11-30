# Demonstration videos — making them, and showing them in the app

The owner wants a short looping video for every strength exercise, after-run stretch and warm-up drill
(77 clips). `VIDEOS.md` is the brief (the look, the performer, the room, each clip's Show / App cue /
Avoid lines) and its Appendix A maps each clip to an app id. This file records how the clips are made
and how the app shows them.

## 2026-11-30 — why a per-clip prompt page, and what the app does with a clip

**What happened.** The owner pasted `VIDEOS.md`'s prompt into ChatGPT. It made prompts for the two
reference images and said: "No video generated: connected Canva account does not provide access to the
advanced video feature." Claude cannot generate photographs or video either; that was said up front.
His choice of routes: **A** a prompt pack for a video tool that takes reference images, plus **B** the
app wired so each clip shows itself once its file exists — then **C**, simple drawn animations made in
code, as a stopgap until the clips arrive (not built in this session; Road Map `pc-video-drawn`).

**Which tool (checked 2026-11-30, it changes fast).** Google Flow (labs.google/fx/tools/flow) takes up to
three "ingredients" (reference images) and makes 16:9 or 9:16 clips of 4–10 s. Its help page listed Omni
Flash 1.2 (ingredients, start and end frames, free tier works) and Veo 3.1 Lite/Fast (ingredients at 8 s
only); Veo 3.1 Fast, Veo 3.1 Quality and Omni Flash 1.1 were announced to retire on 5 December 2026. No
square output, and Veo-family models may add sound — both handled by the converter below. Runway Gen-4
References and Kling Elements are the alternatives. Re-check before telling the owner a model name.

### A — the owner's page: `docs/make-videos/index.html`

- **Generated, never hand-edited:** `node tools/make-video-prompts.ts` reads `VIDEOS.md` (each clip's
  block between PROMPT START and PROMPT END, plus Appendix A's "Today" column) and writes the page.
  `test/demo-clips.test.ts` rebuilds it and fails if the committed copy is stale. Change a clip in
  VIDEOS.md → rerun the tool.
- **One self-contained prompt per clip.** A video tool makes one clip per request and remembers nothing,
  so each prompt carries the performer, room, camera (the brief's side-on / front-on / three-quarter
  spelled out), kit, the Show line, the movement speed for its kind, and "starts and ends in the same
  position". Longest is ~2,200 characters.
- ⚠️ **The brief's Avoid line is NOT in the video prompt.** Video models tend to draw what a prompt names
  ("Avoid: heels lifting" can produce lifting heels; Google's own advice is to describe what you want).
  The faults are on each card under "Remake it if you see", with the app's cue, for the owner's check.
- **File names:** each card says "Save it as `N.mp4`" (or the full name). Typing a number is easier than
  a long name, and `demoClipForDownload` accepts both.
- Clips 9 and 10 (high knees, ankling) are marked optional: Appendix A says the engine never shows them.
- Ticks live in the owner's browser (`interun-make-videos-checks`). The page is left out of the iPhone
  bundle (`ios/make-project.py`, `--exclude 'make-videos'`).

### Turning downloads into app clips: `tools/prepare-clips.ts` + `tools/clip-convert.swift`

- `node tools/prepare-clips.ts ~/Downloads/inte-run-videos` (`--check` to only report). It finds every
  .mp4/.mov/.m4v/.webm under the folder, matches each by name with `demoClipForDownload`
  (`src/view/demo-clips.ts`), and converts each with `clip-convert.swift`, compiled once with `swiftc`.
  Then it rewrites the owner's page so its "In the app" count is right.
- ⚠️ **Matching is forgiving but never a guess:** "1.mp4", "01 squat.mov", "Goblet-Squat (2).MOV" all
  match clip 1; "1 plank.mp4" (number and name disagree), "squat.mp4" (an id, not a name) and two files
  for one clip are reported and left alone. A clip filed under the wrong movement teaches wrong technique.
- **The converter uses AVFoundation, not ffmpeg** (ffmpeg is not on the owner's Mac, and installing it is
  a download needing his yes). It keeps the centre square (honouring a phone video's rotation), scales to
  720 × 720, H.264 at ~640 kbit/s with "fast start", drops the audio track, and writes a 360 × 360 JPEG
  still at the **working position** — the frame that differs most from the first (the bottom of a squat),
  the same rule as the old WebP stills. A synthetic 8 s clip came out at ~70 KB; real footage will be
  larger (budget ~640 KB a clip, ~50 MB for 77 — the bundle grows by that).
- ⚠️ Under the sandbox AVAssetWriter's fast-start pass left `<name>.mp4.sb-…` drafts beside the output;
  prepare-clips deletes them, and the test fails on any stray file in `docs/videos/`.
- ⚠️ **It checks names, shape and size — never technique.** The owner watches every clip against its cue
  before it ships.

### B — how the app shows a clip

- **Files, not inlined.** Clips live in `docs/videos/<warm-up|stretches|strength>/<name>.mp4` with
  `<name>.jpg` beside them — a second exception to "no external network assets", like `docs/voices/`.
- **The build lists what exists.** `web/app.ts` checks each `DEMO_CLIPS` file and writes
  `const CLIPS = { "exercise:squat": { v: "videos/strength/goblet-squat.mp4?v=<sha1>", p: "…jpg?v=…" } }`
  into the page (`p` is "" without a still). The `?v=` is the file's own hash, so a remade clip with the
  same name is fetched fresh. With no files, `CLIPS` is `{}` and every screen is exactly as before.
- ⚠️ **"Listed" is not "on the phone".** The over-the-air update carries `index.html` alone, so the native
  app can be told about a clip its bundle does not have yet; the standalone preview has no files at all.
  So every listed clip is a promise the page may break: a still that fails to load (`data-clipfb`, one
  `error` listener on `document`, capture phase, registered once at the top level — never in `wire()`)
  or a video that fails (`error` on the `<video>`) calls `clipRetire(key)`: the key goes into
  `CLIP_DEAD` (declared beside `CLIPS`, above every renderer) and every thumbnail of it on screen is
  replaced by `clipFallbackHtml` — the WebP still, the anatomical hold frame, or nothing for a drill.
- **Where clips appear:**
  - `exVisual(e)` (session sheet, Support › Strength & mobility `libCard`, the strength history card):
    the clip's still as the thumbnail, else the WebP still; a clip with no WebP turns the plain schematic
    figure into a tappable demo. Thumbnails stay still (a list is not a wall of motion).
  - `openExDemo(slug, name, clipKey, pattern)`: the lightbox plays the clip muted, looping, inline;
    Reduce Motion shows the still with controls and never autoplays. On failure: WebP, then the
    anatomical hold frame for a stretch, then the schematic figure; a warm-up drill (no artwork) closes.
    ⚠️ `exLbStopVideo` pauses and drops the source before the node goes (a detached video keeps playing).
  - `stretchVisual(s)`: a stretch row's thumbnail.
  - The stretch player's hero (`strClipShow` from `strPaint`): the clip replaces the four-frame artwork
    and starts/pauses with the routine. ⚠️ **Clips show the RIGHT side, the artwork the LEFT** — so a
    clip is mirrored for the left side (the artwork for the right); child's pose never. `stretchStop`
    calls `strClipStop`. A visibilitychange listener pauses it in the background.
  - **New: the warm-up card** (`warmupHtml` → `wuDemosHtml`): under the Mobilise drills (and Strides), one
    tile per drill that HAS a clip — a 40 px still plus the drill's name (three unlabelled pictures in a
    row did not say which drill was which). No clip, no row. `wuDemoFallbackHtml(key)` returns "" — the
    hook C will fill with a drawn figure.
- **The service worker leaves clips to the network** (`/videos/…\.mp4`): a video is fetched in byte
  ranges, a 206 cannot be cached, and Safari will not play a whole cached file handed back for a range
  request. ⚠️ The SW source is a template literal inside `web/app.ts`: its regex needs DOUBLED
  backslashes (`/\\.mp4(\\?|$)/`). Written with single ones it became `/.mp4(?|$)/`, which does not
  parse — the whole service worker would have failed. The test now compiles `docs/sw.js`.
- **Native:** `BundleSchemeHandler` already serves byte ranges (206), which `<video>` needs; `mp4` now has
  an explicit `video/mp4` type. The embed step ships `docs/videos/` and leaves out `docs/make-videos/`.

### Checked

- Three synthetic clips (16:9 and 9:16, named `1.mov`, `2.mov`, `Calf-Stretch-Against-A-Wall (1).mp4`)
  through prepare-clips into `docs/videos/`, built, served on a spare port, and seen at 375 × 812 in light
  and dark: the squat card's still, the lightbox playing (720 × 720, muted), the warm-up card's "Ankle
  rocks" tile, the stretch hero playing mirrored on the left side and stopping when the sheet closes. A
  missing still and a missing video both put the WebP back and retired the clip. Test clips removed after.
- `test/demo-clips.test.ts` (11 tests). Re-broken: the single-backslash SW regex, `strClipStop` removed
  from `stretchStop`, and the Avoid line put back into the prompt — 4 tests failed, all pass restored.
