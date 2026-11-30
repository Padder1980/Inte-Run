/**
 * THE DEMONSTRATION CLIPS — which video file shows which movement (VIDEOS.md, Appendix A).
 *
 * The owner is having a short looping video made for every strength exercise, after-run stretch and
 * warm-up drill. Each finished clip is a file in `docs/videos/<folder>/<name>.mp4`, with a still
 * `<name>.jpg` beside it for the thumbnail. The build (`web/app.ts`) looks for each file below and
 * tells the page which ones are really there; the page shows a clip only then, and falls back to the
 * artwork it had before if the file will not load. So a clip goes live by being added, and nothing
 * shows before it exists — never an empty or broken player.
 *
 * ⚠️ FILE NAMES FOLLOW THE APP'S NAMES, NOT ITS IDS, and not the old WebP slugs: map by id, here.
 * `test/demo-clips.test.ts` holds this list to Appendix A row by row, and `test/videos-brief.test.ts`
 * holds Appendix A to the exercise library, the stretches and the warm-up movements, so a new exercise
 * without a clip fails a test rather than quietly showing nothing for ever.
 */

/** Where a clip is shown: a strength exercise, an after-run stretch or a warm-up drill. */
export type DemoClipKind = "exercise" | "stretch" | "warmup";

export type DemoClip = {
  /** The clip's number in the brief (1 to 77): the order it is made in. */
  n: number;
  /** Its path under `docs/videos/`, for example `strength/goblet-squat.mp4`. */
  file: string;
  /** The app id it demonstrates: an EXERCISES id, a STRETCHES id, or a WARMUP_MOVEMENTS key (or `potentiate`). */
  id: string;
  kind: DemoClipKind;
};

/** The folder a clip lives in, and the kind of movement each folder holds. */
export const DEMO_CLIP_FOLDERS: Record<string, DemoClipKind> = {
  "warm-up": "warmup",
  stretches: "stretch",
  strength: "exercise",
};

/** Where the clips live, relative to the page (`docs/index.html`). */
export const DEMO_CLIP_DIR = "videos";

// [file under docs/videos/, app id] — in the brief's own order, so n is the position plus one.
const TABLE: ReadonlyArray<readonly [string, string]> = [
  ["strength/goblet-squat.mp4", "squat"],
  ["warm-up/ankle-rocks.mp4", "ankle_rocks"],
  ["warm-up/leg-swings-front-to-back.mp4", "leg_swings_fb"],
  ["warm-up/leg-swings-side-to-side.mp4", "leg_swings_lat"],
  ["warm-up/walking-lunge-with-a-reach.mp4", "walking_lunge"],
  ["warm-up/a-march.mp4", "a_march"],
  ["warm-up/a-skip.mp4", "a_skip"],
  ["warm-up/strides.mp4", "potentiate"],
  ["warm-up/high-knees.mp4", "high_knees"],
  ["warm-up/heel-recovery-ankling.mp4", "ankling"],
  ["stretches/standing-quad-stretch.mp4", "standing-quad"],
  ["stretches/standing-hamstring-stretch.mp4", "standing-hamstring"],
  ["stretches/calf-stretch-against-a-wall.mp4", "calf-wall"],
  ["stretches/kneeling-hip-flexor-stretch.mp4", "hip-flexor"],
  ["stretches/figure-four-glute-stretch.mp4", "figure-four"],
  ["stretches/childs-pose.mp4", "childs-pose"],
  ["strength/step-up.mp4", "stepUp"],
  ["strength/box-squat.mp4", "boxSquat"],
  ["strength/front-rack-squat.mp4", "frontRackSquat"],
  ["strength/step-down.mp4", "boxStepDown"],
  ["strength/pistol-squat.mp4", "pistolSquat"],
  ["strength/romanian-deadlift.mp4", "rdl"],
  ["strength/single-leg-rdl.mp4", "singleLegRdl"],
  ["strength/kettlebell-deadlift.mp4", "kettlebellDeadlift"],
  ["strength/barbell-deadlift.mp4", "barbellDeadlift"],
  ["strength/good-morning.mp4", "goodMorning"],
  ["strength/kettlebell-swing.mp4", "kettlebellSwing"],
  ["strength/hip-thrust.mp4", "barbellHipThrust"],
  ["strength/split-squat.mp4", "splitSquat"],
  ["strength/reverse-lunge.mp4", "lunge"],
  ["strength/walking-lunge.mp4", "walkingLunge"],
  ["strength/lateral-lunge.mp4", "lateralLunge"],
  ["strength/deficit-reverse-lunge.mp4", "deficitLunge"],
  ["strength/clamshell.mp4", "clamshell"],
  ["strength/glute-bridge.mp4", "gluteBridge"],
  ["strength/single-leg-glute-bridge.mp4", "singleLegGluteBridge"],
  ["strength/fire-hydrant.mp4", "fireHydrant"],
  ["strength/calf-raise.mp4", "calf"],
  ["strength/bent-knee-calf-raise.mp4", "soleus"],
  ["strength/seated-calf-raise.mp4", "seatedCalfRaise"],
  ["strength/single-leg-calf-raise.mp4", "singleLegCalfRaise"],
  ["strength/loaded-calf-raise.mp4", "loadedCalfRaise"],
  ["strength/plank.mp4", "plank"],
  ["strength/side-plank.mp4", "sidePlank"],
  ["strength/side-plank-leg-raise.mp4", "sidePlankLegRaise"],
  ["strength/swiss-ball-plank.mp4", "swissBallPlank"],
  ["strength/dead-bug.mp4", "deadbug"],
  ["strength/bird-dog.mp4", "birddog"],
  ["strength/plank-shoulder-tap.mp4", "plankShoulderTap"],
  ["strength/mountain-climber.mp4", "mountainClimber"],
  ["strength/hollow-hold.mp4", "hollowHold"],
  ["strength/swiss-ball-stir-the-pot.mp4", "swissBallStirThePot"],
  ["strength/russian-twist.mp4", "russianTwist"],
  ["strength/woodchop.mp4", "woodchop"],
  ["strength/palof-press.mp4", "palofPress"],
  ["strength/push-up.mp4", "pushup"],
  ["strength/incline-push-up.mp4", "inclinePushUp"],
  ["strength/dumbbell-shoulder-press.mp4", "shoulderPressDumbbell"],
  ["strength/kettlebell-shoulder-press.mp4", "shoulderPressKettlebell"],
  ["strength/bench-press.mp4", "benchPress"],
  ["strength/overhead-press.mp4", "overheadPressBarbell"],
  ["strength/bent-over-row.mp4", "bentOverRow"],
  ["strength/single-arm-row.mp4", "singleArmRow"],
  ["strength/banded-row.mp4", "bandedRow"],
  ["strength/face-pull.mp4", "bandedFacePull"],
  ["strength/inverted-row.mp4", "invertedRow"],
  ["strength/pull-up.mp4", "pullUp"],
  ["strength/farmers-carry.mp4", "farmersCarry"],
  ["strength/suitcase-carry.mp4", "suitcaseCarry"],
  ["strength/overhead-carry.mp4", "overheadCarry"],
  ["strength/single-leg-balance.mp4", "balance"],
  ["strength/single-leg-box-touch.mp4", "singleLegBoxTouch"],
  ["strength/pogo-hops.mp4", "pogo"],
  ["strength/box-jump.mp4", "boxjump"],
  ["strength/hurdle-hop.mp4", "hurdleHop"],
  ["strength/lateral-bound.mp4", "lateralBound"],
  ["strength/depth-jump.mp4", "depthJump"],
];

export const DEMO_CLIPS: readonly DemoClip[] = TABLE.map(([file, id], i) => {
  const kind = DEMO_CLIP_FOLDERS[file.split("/")[0]!];
  if (!kind) throw new Error("demo clip " + file + " is not in a known folder");
  return { n: i + 1, file, id, kind };
});

/** The key the page files a clip under: `exercise:squat`, `stretch:calf-wall`, `warmup:a_skip`. */
export function demoClipKey(kind: DemoClipKind, id: string): string {
  return kind + ":" + id;
}

/** The thumbnail still that sits beside a clip: the same name, `.jpg`. */
export function demoPosterFile(file: string): string {
  return file.replace(/\.mp4$/, ".jpg");
}

/**
 * Which clip a downloaded file is, from its name alone — for `tools/prepare-clips.ts`.
 *
 * Two ways to name a file, because video tools give downloads random names and the owner renames them:
 * the clip's own name (`goblet-squat.mp4`) or its number in the brief (`1.mp4`, `01 squat.mov`).
 *
 * ⚠️ FORGIVING ON PURPOSE, BUT NEVER A GUESS. Browsers and tools also rename: "goblet-squat (1).mp4",
 * "Goblet-Squat.MP4", a .mov from a phone, the folder dropped. Those still match exactly one clip. A
 * name and a number that disagree, or anything else, returns null and is reported rather than filed
 * under the nearest-looking movement — a wrong clip under an exercise would teach the wrong technique.
 */
export function demoClipForDownload(name: string): DemoClip | null {
  const base = name.split(/[\\/]/).pop() || "";
  const stem = base
    .replace(/\.(mp4|mov|m4v|webm)$/i, "")
    .replace(/\s*\(\d+\)$/, "")
    .trim()
    .toLowerCase();
  if (!stem) return null;
  const byName = DEMO_CLIPS.find((c) => c.file.split("/")[1]!.replace(/\.mp4$/, "") === stem) || null;
  const num = /^(?:clip[\s_-]*)?0*(\d{1,3})(?!\d)/.exec(stem);
  const byNum = num ? DEMO_CLIPS.find((c) => c.n === Number(num[1])) || null : null;
  if (num && !byNum) return null;
  if (byName && byNum && byName !== byNum) return null;
  if (byNum && !byName) {
    // A number followed by words must not name a DIFFERENT clip: "1 squat" is fine, "1 plank" is not.
    const rest = stem.slice(num![0].length).replace(/^[\s_.-]+/, "");
    if (rest && !byNum.file.split("/")[1]!.replace(/\.mp4$/, "").startsWith(rest.replace(/\s+/g, "-")) &&
        !byNum.id.toLowerCase().startsWith(rest.replace(/[\s-]+/g, ""))) return null;
  }
  return byName || byNum;
}
