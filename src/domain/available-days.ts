import type { Athlete } from "./types.ts";

/**
 * R9a (2026-12-14) — WHICH WEEKDAYS THE RUNNER CAN RUN ON, AND WHERE THE WEEK'S RUNS GO.
 *
 * `Athlete.availableDays` is the runner's ticks: weekdays they can run, Monday = 0 … Sunday = 6 (the engine's own
 * `dayOfWeek`). ABSENT, EMPTY OR ALL SEVEN MEANS "ANY DAY", and then every reader here hands back exactly the layout the
 * engine always used — the fixed steps from the long-run day below, MOVED here from `generate-plan.ts`, not rewritten.
 * So no plan changes by this module existing (PLAN.md R9a; the one-off comparison is in notes/plan-engine-models.md).
 *
 * With ticks:
 *  - NO RUN EVER GOES ON AN UNTICKED DAY. The goal race and a B-race keep their own dates (the race is the race);
 *    everything else that runs — long, quality, easy, the race-eve shakeout, the jog two days after a B-race — sits on a
 *    ticked day or does not happen. Strength and mobility may still sit on other days (PLAN.md Track R decision 8).
 *  - The week runs on min(the plan's running days, the ticks) days. Fewer ticks than days is built AS TICKED, with a
 *    plain note (`availableDaysVerdict`) — never by quietly dropping the hard session (decision 9).
 *  - The long run goes on the chosen long-run day if it is ticked, else on the ticked day nearest it.
 *  - The hard days (long + quality) are spread as far apart as the ticks allow, and the layout is chosen ONCE for a given
 *    set of ticks, long-run day and number of runs: every full week then runs on the same weekdays, and the week's key
 *    session never jumps between days.
 */

/** Days after the long run, in the order the engine fills them (moved from generate-plan.ts — see the header). */
export const QUALITY_REL = [2, 4]; // days after the long run
export const EASY_REL = [3, 5, 1, 6];
export const MOB_PREF_REL = [3, 5, 1, 6, 4, 2]; // preferred order for the mobility / free day
export const BEG_EASY_REL = [2, 4, 6]; // beginner easy days — a rest day always sits between runs
export const BEG_STRENGTH_REL = [1, 5];
export const dayRel = (longDay: number, rel: number) => (longDay + rel) % 7;
export const longRunDayOf = (a: Pick<Athlete, "longRunDay">) => ((a.longRunDay ?? 6) % 7 + 7) % 7;

/**
 * The runner's ticks as the engine reads them: sorted, unique whole days 0–6 — or null for "any day" (absent, empty, all
 * seven, or not a list). Anything that is not a whole day 0–6 is dropped rather than guessed at.
 */
export function availableDaysOf(a: Pick<Athlete, "availableDays"> | null | undefined): number[] | null {
  const raw = a?.availableDays;
  if (!Array.isArray(raw)) return null;
  const out = [...new Set(raw.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((x, y) => x - y);
  return out.length === 0 || out.length === 7 ? null : out;
}

/**
 * R9c — THE TICKS THAT APPLY TO ONE WEEK. A change of days starts from a Monday: `availableDaysBefore` holds what the
 * ticks were before each change, oldest first, and a week before that Monday is laid out on them. `iso` is any date in
 * the week (a date is before a Monday exactly when its week is). Only well-formed entries count; with none, the
 * athlete is handed back untouched, so a plan with no change of days is the plan it always was.
 */
export function athleteDaysAt<T extends Pick<Athlete, "availableDays" | "availableDaysBefore">>(a: T, iso: string | undefined): T {
  const list = a.availableDaysBefore;
  if (!Array.isArray(list) || !list.length || !iso) return a;
  const ok = list.filter((e) => e && typeof e.beforeIso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.beforeIso))
    .sort((x, y) => (x.beforeIso < y.beforeIso ? -1 : x.beforeIso > y.beforeIso ? 1 : 0));
  const hit = ok.find((e) => iso < e.beforeIso);
  if (!hit) return a;
  const days = availableDaysOf({ availableDays: hit.days ?? undefined });
  const { availableDays: _now, ...rest } = a;
  return (days ? { ...rest, availableDays: days } : rest) as T;
}

/**
 * May a run (other than a race on its own date) go on this weekday? Always yes with no ticks. `iso` is a date in the
 * week asked about (R9c: the ticks that applied to that week); without it, today's ticks.
 */
export function runDayAllowed(a: Pick<Athlete, "availableDays" | "availableDaysBefore">): (dow: number, iso?: string) => boolean {
  return (dow, iso) => {
    const t = availableDaysOf(athleteDaysAt(a, iso));
    return t ? t.includes(dow) : true;
  };
}

/** Circular distance between two weekdays: 0–3. */
const gap = (a: number, b: number) => { const d = Math.abs(a - b) % 7; return Math.min(d, 7 - d); };

/** Where the long run goes: the chosen day if ticked, else the nearest ticked day (the day before wins a tie). */
export function longDayWithin(longDay: number, ticks: number[] | null): number {
  if (!ticks || ticks.includes(longDay)) return longDay;
  for (let k = 1; k <= 3; k++) {
    const before = (longDay - k + 7) % 7, after = (longDay + k) % 7;
    if (ticks.includes(before)) return before;
    if (ticks.includes(after)) return after;
  }
  return ticks[0]!;
}

/**
 * One week's weekdays, chosen once per plan.
 *  - `runs`: how many runs a full week holds (the plan's running days, at most the ticks).
 *  - `long`: the long run's day.
 *  - `quality`: the main track's hard-session days, the first used first (a week with one hard session uses quality[0]).
 *  - `easy`: the main track's easy days, in the order they are filled.
 *  - `begEasy`: the beginner track's other runs, in order — [0] carries the week's one quality session when there is one.
 * `any` is true when there are no ticks: then every list is exactly the engine's fixed steps from the long-run day.
 */
export type DayLayout = {
  any: boolean;
  runs: number;
  long: number;
  quality: number[];
  easy: number[];
  begEasy: number[];
};

const MEMO = new Map<string, DayLayout>();

export function dayLayoutFor(a: Pick<Athlete, "availableDays" | "longRunDay">, runningDays: number): DayLayout {
  const chosenLong = longRunDayOf(a);
  const ticks = availableDaysOf(a);
  if (!ticks) {
    // ⚠️ THE ENGINE'S OWN STEPS, UNCHANGED: these four lines are the ones buildWeek and buildBeginnerWeek always ran.
    return {
      any: true,
      runs: runningDays,
      long: chosenLong,
      quality: QUALITY_REL.map((r) => dayRel(chosenLong, r)),
      easy: EASY_REL.map((r) => dayRel(chosenLong, r)),
      begEasy: BEG_EASY_REL.map((r) => dayRel(chosenLong, r)),
    };
  }
  const key = `${ticks.join("")}|${chosenLong}|${runningDays}`;
  const hit = MEMO.get(key);
  if (hit) return hit;
  const long = longDayWithin(chosenLong, ticks);
  const runs = Math.max(1, Math.min(runningDays, ticks.length));
  const others = ticks.filter((d) => d !== long);
  const rel = (d: number) => (d - long + 7) % 7;
  const out: DayLayout = {
    any: false, runs, long,
    ...mainLayout(long, others, runs - 1, rel),
    begEasy: beginnerLayout(long, others, runs - 1, rel),
  };
  MEMO.set(key, out);
  return out;
}

/** Every k-subset of xs, in a fixed order. */
function subsets(xs: number[], k: number): number[][] {
  if (k <= 0) return [[]];
  if (xs.length < k) return [];
  const [h, ...t] = xs;
  return [...subsets(t, k - 1).map((s) => [h!, ...s]), ...subsets(t, k)];
}

/** How many pairs of runs fall on consecutive days (Sunday–Monday counts). */
const backToBack = (days: number[]) => {
  let n = 0;
  for (let i = 0; i < days.length; i++) for (let j = i + 1; j < days.length; j++) if (gap(days[i]!, days[j]!) === 1) n++;
  return n;
};
/** The smallest gap between any two of these days (7 when there is only one). */
const minGap = (days: number[]) => {
  let m = 7;
  for (let i = 0; i < days.length; i++) for (let j = i + 1; j < days.length; j++) m = Math.min(m, gap(days[i]!, days[j]!));
  return m;
};
/** Lexicographic: the first score that differs decides (bigger wins). */
const better = (a: number[], b: number[]) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
  return false;
};
/** Position of a relative day in a preference list (unlisted days last). */
const prefIdx = (pref: number[], r: number) => { const i = pref.indexOf(r); return i < 0 ? pref.length + r : i; };

/**
 * The main track: choose `n` of the other ticked days, and up to two of them as hard days.
 * Scored, in order: the smallest gap between any two hard days (long included) — biggest wins; then the first hard
 * session's gap from the long run (a week with one hard session uses it); then the fewest back-to-back runs; then the
 * layout nearest the engine's own steps (quality 2 and 4 days after the long run), so the choice is never arbitrary.
 */
function mainLayout(long: number, others: number[], n: number, rel: (d: number) => number): { quality: number[]; easy: number[] } {
  const qMax = Math.max(0, Math.min(QUALITY_REL.length, n));
  let best: { quality: number[]; easy: number[] } | null = null;
  let bestScore: number[] = [];
  for (const used of subsets(others, n)) {
    for (const q of subsets(used, qMax)) {
      // The hard day further from the long run goes first; a tie goes to the engine's own order.
      const quality = [...q].sort((x, y) => gap(y, long) - gap(x, long) || prefIdx(QUALITY_REL, rel(x)) - prefIdx(QUALITY_REL, rel(y)) || rel(x) - rel(y));
      const easy = used.filter((d) => !q.includes(d))
        .sort((x, y) => prefIdx(MOB_PREF_REL, rel(x)) - prefIdx(MOB_PREF_REL, rel(y)));
      const near = quality.reduce((m, d, i) => m + Math.abs(rel(d) - QUALITY_REL[i]!), 0);
      const score = [
        minGap([long, ...quality]),
        quality.length ? gap(quality[0]!, long) : 7,
        -backToBack([long, ...used]),
        -near,
        -easy.reduce((m, d, i) => m + Math.abs(prefIdx(MOB_PREF_REL, rel(d)) - i), 0),
      ];
      if (!best || better(score, bestScore)) { best = { quality, easy }; bestScore = score; }
    }
  }
  return best ?? { quality: [], easy: [] };
}

/**
 * The beginner track: a rest day between runs wherever the ticks allow it (its own rule), and the first of its other runs
 * — the one that carries the week's quality session — as far from the long run as possible. Ties go to the engine's own
 * steps (2, 4, 6 days after the long run).
 */
function beginnerLayout(long: number, others: number[], n: number, rel: (d: number) => number): number[] {
  let best: number[] | null = null;
  let bestScore: number[] = [];
  const pref = [...BEG_EASY_REL, 3, 5, 1];
  for (const used of subsets(others, n)) {
    const sorted = [...used].sort((x, y) => gap(y, long) - gap(x, long) || prefIdx(pref, rel(x)) - prefIdx(pref, rel(y)));
    const first = sorted[0];
    const rest = sorted.slice(1).sort((x, y) => prefIdx(pref, rel(x)) - prefIdx(pref, rel(y)));
    const order = first == null ? [] : [first, ...rest];
    const score = [
      -backToBack([long, ...used]),
      minGap([long, ...used]),
      first == null ? 7 : gap(first, long),
      -order.reduce((m, d, i) => m + Math.abs(prefIdx(pref, rel(d)) - i), 0),
    ];
    if (!best || better(score, bestScore)) { best = order; bestScore = score; }
  }
  return best ?? [];
}

/**
 * What the ticks mean for this runner's plan, in words the app can show (R9b's screen, R9c's preview). Every issue is a
 * fact about the layout the engine builds — the plan is still built as ticked (decision 9), never silently changed.
 *  - `too-few`: fewer ticks than the plan's running days: the plan runs on the ticked days only (`runs` of `want`).
 *  - `long-day-unticked`: the chosen long-run day is not ticked: the long run goes on `longDay` instead.
 *  - `hard-back-to-back`: two hard days sit on consecutive days (the long run counts as hard).
 *  - `no-rest-between`: some runs fall on consecutive days (only when it is not already a hard pair).
 */
export type DaysIssue =
  | { code: "too-few"; runs: number; want: number }
  | { code: "long-day-unticked"; chosen: number; longDay: number }
  | { code: "hard-back-to-back"; days: [number, number] }
  | { code: "no-rest-between"; days: [number, number] };

export function availableDaysVerdict(
  a: Pick<Athlete, "availableDays" | "longRunDay">,
  runningDays: number,
  beginner = false,
): { ok: boolean; layout: DayLayout; issues: DaysIssue[] } {
  const layout = dayLayoutFor(a, runningDays);
  const issues: DaysIssue[] = [];
  if (layout.any) return { ok: true, layout, issues };
  if (layout.runs < runningDays) issues.push({ code: "too-few", runs: layout.runs, want: runningDays });
  const chosen = longRunDayOf(a);
  if (layout.long !== chosen) issues.push({ code: "long-day-unticked", chosen, longDay: layout.long });
  const others = beginner ? layout.begEasy.slice(0, layout.runs - 1) : [...layout.quality, ...layout.easy];
  const hard = beginner ? [layout.long, ...(others.length >= 2 ? [others[0]!] : [])] : [layout.long, ...layout.quality];
  const all = [layout.long, ...others].sort((x, y) => x - y);
  const pair = (x: number, y: number): [number, number] => (x < y ? [x, y] : [y, x]);
  const seen = new Set<string>();
  for (let i = 0; i < hard.length; i++) for (let j = i + 1; j < hard.length; j++) {
    if (gap(hard[i]!, hard[j]!) === 1) { const p = pair(hard[i]!, hard[j]!); seen.add(p.join()); issues.push({ code: "hard-back-to-back", days: p }); }
  }
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const p = pair(all[i]!, all[j]!);
    if (gap(p[0], p[1]) === 1 && !seen.has(p.join())) issues.push({ code: "no-rest-between", days: p });
  }
  return { ok: issues.length === 0, layout, issues };
}
