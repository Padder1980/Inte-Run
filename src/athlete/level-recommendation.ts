// Where a runner should START — the plan-setup wizard's suggestion (owner-approved redesign, 2026-11-29).
//
// ⚠️ A SUGGESTION, NEVER A DECISION. The runner still taps the level card they want, and that tap is what reaches the
// engine (profile.status). Nothing here changes a plan by itself — the standing "always with the runner" rule, and the
// 2026-08-25 ruling that the status card is the runner's own statement (no silent promotion).
//
// ⚠️ IT IS THE LEVEL CARDS' OWN WORDS TURNED INTO QUESTIONS, so the reasons it gives always match what the cards say:
//   Just getting started  "New to running and building up from walking."      → can't yet run 20 minutes non-stop
//   Building the habit    "I can jog 20–30 minutes non-stop. … consistent."   → about 20 minutes, or 30 but rarely
//   Regular runner        "I run 3–5× a week …"                               → 30 minutes, 3+ runs a week
//   Competitive           "High weekly mileage — I race and chase times."     → the engine's own "Highly trained" tier
// One exception, the owner's decision 5: a runner COMING BACK who ran regularly for a year or more before the break is
// suggested Regular runner, because the road's Rebuild block does the gentle start. Measured on the real engine: the
// same returning runner gets 0 harder sessions in 24 weeks as "Building the habit", 20 after Rebuild as "Regular runner".

import { classifyRunner } from "./classification.ts";

export type CanRunAnswer = "no" | "20" | "30";
/** Runs in a normal week over the last two months. */
export type RunsBand = "0" | "1-2" | "3-4" | "5-6" | "7";
/** How long they have run regularly (counting the time before any break). */
export type YearsBand = "lt1" | "1-3" | "3plus";
export type LevelId = "new" | "building" | "regular" | "competitive";

export type LevelAnswers = {
  canRun: CanRunAnswer | "" | undefined;
  runs?: RunsBand | "" | undefined;
  years?: YearsBand | "" | undefined;
  /** Stated weekly distance, km. 0 / absent = not given. */
  weeklyKm?: number;
  returning?: "" | "break" | "injury" | undefined;
  /** 12–17 changes one reason's wording (no road, so no Rebuild block). */
  youth?: boolean;
};

export type LevelRecommendation = { level: LevelId; reasons: string[] };

export const RUNS_BANDS: readonly RunsBand[] = ["0", "1-2", "3-4", "5-6", "7"];
export const YEARS_BANDS: readonly YearsBand[] = ["lt1", "1-3", "3plus"];
const RUNS_LOW: Record<RunsBand, number> = { "0": 0, "1-2": 1, "3-4": 3, "5-6": 5, "7": 7 };
const RUNS_HIGH: Record<RunsBand, number> = { "0": 0, "1-2": 2, "3-4": 4, "5-6": 6, "7": 7 };
const YEARS_VALUE: Record<YearsBand, number> = { lt1: 0.5, "1-3": 2, "3plus": 3 };
const RUNS_TEXT: Record<RunsBand, string> = {
  "0": "you haven’t been running lately", "1-2": "you run 1–2 times a week", "3-4": "you run 3–4 times a week",
  "5-6": "you run 5–6 times a week", "7": "you run 7 or more times a week",
};
const YEARS_TEXT: Record<YearsBand, string> = { lt1: "less than a year", "1-3": "1–3 years", "3plus": "more than 3 years" };

const isRuns = (v: unknown): v is RunsBand => typeof v === "string" && (RUNS_BANDS as readonly string[]).includes(v);
const isYears = (v: unknown): v is YearsBand => typeof v === "string" && (YEARS_BANDS as readonly string[]).includes(v);

/** The suggested starting level and its reasons, or null before the first running question is answered. */
export function recommendLevel(a: LevelAnswers): LevelRecommendation | null {
  if (a.canRun === "no") return { level: "new", reasons: ["You can’t yet run 20 minutes without stopping"] };
  if (a.canRun === "20") return { level: "building", reasons: ["You can run about 20 minutes without stopping"] };
  if (a.canRun !== "30") return null;
  const runs = isRuns(a.runs) ? a.runs : null;
  const years = isYears(a.years) ? a.years : null;
  const km = Number(a.weeklyKm) > 0 ? Number(a.weeklyKm) : 0;
  const reasons = ["You can run 30 minutes without stopping"];
  // Decision 5: coming back, with a year or more of regular running behind them.
  if ((a.returning === "break" || a.returning === "injury") && (years === "1-3" || years === "3plus")) {
    reasons.push(YEARS_TEXT[years] + " of running behind you");
    reasons.push("you’re coming back " + (a.returning === "injury" ? "from an injury" : "after time off") +
      (a.youth ? ", so your plan starts gently" : ", so your plan starts with a Rebuild block"));
    return { level: "regular", reasons };
  }
  // Competitive: the engine's own "Highly trained" tier from what they run (6+ runs, 3+ years, 64+ km a week).
  if (runs && years && km > 0 &&
    classifyRunner({ runsPerWeek: RUNS_HIGH[runs], yearsRunning: YEARS_VALUE[years], weeklyVolumeKm: km }).tier >= 4) {
    return { level: "competitive", reasons: [RUNS_TEXT[runs].replace(/^you/, "You"), "about " + Math.round(km) + " km a week",
      YEARS_TEXT[years] + " of running"] };
  }
  if (runs && RUNS_LOW[runs] >= 3) { reasons.push(RUNS_TEXT[runs]); return { level: "regular", reasons }; }
  reasons.push((runs ? RUNS_TEXT[runs] : "you don’t run every week yet") + ", so making it regular comes first");
  return { level: "building", reasons };
}

/**
 * The runs a week to suggest: no more than one more than they run now, inside the level's own choices, and inside a
 * 12–17 runner's limit. Without an answer, the wizard's old fixed suggestion for the level.
 */
export function suggestedRunDays(level: LevelId, runs: RunsBand | "" | undefined, youthMaxDays?: number | null): number {
  const r = isRuns(runs) ? RUNS_LOW[runs] : null;
  let d: number;
  if (level === "new") d = 3;
  else if (level === "building") d = r == null ? 4 : r >= 3 ? 4 : 3;
  else if (level === "competitive") d = r == null ? 6 : Math.max(5, Math.min(7, r + 1));
  else d = r == null ? 5 : Math.max(3, Math.min(7, r + 1));
  if (youthMaxDays != null && youthMaxDays > 0) d = Math.min(d, youthMaxDays);
  return d;
}

/** The long-term goal: a distance to complete, a distance to get faster at, or fitness with no race. */
export type AmbitionKind = "5k" | "10k" | "half" | "marathon" | "faster" | "fit";
export const DIST_ORDER = ["5k", "10k", "half", "marathon"] as const;

/**
 * The next goal to suggest on the way to a long-term goal: the long-term distance itself when this level and age allow
 * it, otherwise the furthest allowed distance below it; "Just getting started" always starts at 5K. "fit" suggests a
 * plan with no race (never for a 12–17 runner — the engine refuses one). `allowed` is the level's distances after the
 * age ceiling, in DIST_ORDER. Null when there is nothing to suggest.
 */
export function suggestNextGoal(kind: AmbitionKind | "" | undefined, dist: string | undefined, level: LevelId,
  allowed: readonly string[], youth: boolean): { dist: string; noRace: boolean } | null {
  if (!allowed.length || !kind) return null;
  const order = (d: string) => (DIST_ORDER as readonly string[]).indexOf(d);
  if (kind === "fit") {
    if (youth) return null;
    const want = level === "new" ? "5k" : "10k";
    return { dist: allowed.includes(want) ? want : allowed[0]!, noRace: true };
  }
  const target = kind === "faster" ? dist || "" : kind;
  if (order(target) < 0) return null;
  if (level === "new" && allowed.includes("5k")) return { dist: "5k", noRace: false };
  if (allowed.includes(target)) return { dist: target, noRace: false };
  const below = allowed.filter((d) => order(d) >= 0 && order(d) < order(target));
  return { dist: below.length ? below[below.length - 1]! : allowed[0]!, noRace: false };
}
