/**
 * R4 — A PARKRUN AS A RACE (PLAN.md Track R, approved 2026-12-03). The owner, during planning: "a parkrun is one Saturday
 * he picks", and he wants "a built-in UK parkrun list".
 *
 * A parkrun is a 5 km on a Saturday. The runner names their parkrun and picks the Saturday, and it is saved like a race
 * from the race list — `{ kind: "parkrun", name: "Hartlepool parkrun", dist: "5k", date }` — so the plan is called after
 * it ("Hartlepool parkrun Plan", racePlanName) and race day is held exactly as a listed race's is.
 *
 * ⚠️⚠️ THE BUILT-IN UK LIST NEEDS A LAWFUL SOURCE, AND THAT IS A DECISION, NOT A SHORTCUT. parkrun's website blocks
 * automated collection and gives data access by application only, so nothing here was copied from it. TYPING THE
 * PARKRUN'S NAME WORKS FROM DAY ONE (parkrunName); the list (`tools/parkrun-directory.json` → tools/build-parkrun-directory.mjs
 * → `parkrun-directory.ts`, searched by searchParkruns) ships EMPTY and switches itself on the day it has rows — which
 * the builder refuses without the date the list was taken and where the permission came from.
 *
 * Wording (PLAN.md R4 item 4): "parkrun" is always written in lower case, there is no logo, and the app says once,
 * beside the choice, that Inte-Run is not affiliated with parkrun.
 *
 * Pure: no clock (the caller passes the days), no DOM.
 */
import { raceNorm } from "./races.ts";

/** One parkrun in the built-in list. ⚠️ Empty until parkrun gives permission or an official feed (see above). */
export interface ParkrunEntry {
  /** As parkrun names it, ending " parkrun" in lower case: "Hartlepool parkrun". */
  name: string;
  /** The town it is in, so "middlesbrough" finds Albert parkrun. */
  town: string;
  /** England's region, or Scotland / Wales / Northern Ireland. */
  region: string;
}

/** A parkrun the runner has chosen — the shape of a race from the race list, without a place (its name says where). */
export interface ParkrunEvent {
  kind: "parkrun";
  name: string;
  dist: "5k";
  /** The Saturday, YYYY-MM-DD. */
  date: string;
}

/** The longest name the app keeps for the place part ("Hartlepool"), so a pasted paragraph is not a parkrun. */
export const PARKRUN_PLACE_MAX = 40;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
function realDay(iso: string): Date | null {
  if (!ISO.test(String(iso || ""))) return null;
  const d = new Date(iso + "T00:00:00Z");
  return isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? null : d;
}

/** Is this a real day that is a Saturday? */
export function isSaturday(iso: string): boolean {
  const d = realDay(iso);
  return !!d && d.getUTCDay() === 6;
}

/**
 * The Saturdays from `fromIso` (itself, if it is one) up to `toIso` (inclusive; "" = no end), at most `limit` of them —
 * the finder's chips are the next eight.
 */
export function saturdaysFrom(fromIso: string, toIso: string, limit: number): string[] {
  const d = realDay(fromIso);
  if (!d || !(limit > 0)) return [];
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7));
  const out: string[] = [];
  while (out.length < limit) {
    const iso = d.toISOString().slice(0, 10);
    if (toIso && iso > toIso) break;
    out.push(iso);
    d.setUTCDate(d.getUTCDate() + 7);
  }
  return out;
}

/** The last Saturday on or before `iso`, or "" for a day that is not real. */
export function saturdayOnOrBefore(iso: string): string {
  const d = realDay(iso);
  if (!d) return "";
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 1) % 7));
  return d.toISOString().slice(0, 10);
}

/** "parkrun", "parkruns" and "park run" as whole words, anywhere in what was typed. */
const PARKRUN_WORD = /(^|\s)park\s?runs?(?=\s|$)/giu;

/**
 * THE PARKRUN'S NAME FROM WHAT THE RUNNER TYPED: "hartlepool" → "Hartlepool parkrun". The word "parkrun" is added in
 * lower case (and taken out of what was typed, wherever it was and however it was written), a place typed all in lower
 * or all in capitals gets capitals on its words, and anything else is kept as typed. "" when no place is left.
 * Idempotent: the name it returns gives itself back.
 */
export function parkrunName(typed: string): string {
  let s = String(typed || "").normalize("NFC").replace(/[^\p{L}\p{N}\s'’.&()-]/gu, " ");
  s = s.replace(PARKRUN_WORD, " ").replace(/\s+/g, " ").trim();
  if (!/\p{L}/u.test(s)) return "";
  if (s.length > PARKRUN_PLACE_MAX) s = s.slice(0, PARKRUN_PLACE_MAX).trim();
  if (s === s.toLowerCase() || s === s.toUpperCase()) {
    s = s.toLowerCase().replace(/(^|[\s(-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
  }
  return s + " parkrun";
}

/** The parkrun as it is saved, or null unless the name has a place and the day is a real Saturday. */
export function parkrunEvent(name: string, dateIso: string): ParkrunEvent | null {
  const n = parkrunName(name);
  return n && isSaturday(dateIso) ? { kind: "parkrun", name: n, dist: "5k", date: dateIso } : null;
}

/** Is this race a parkrun the runner chose (rather than a race from the race list)? */
export function isParkrunEvent(e: unknown): e is ParkrunEvent {
  return !!e && typeof e === "object" && (e as { kind?: unknown }).kind === "parkrun";
}

/**
 * Does what was typed name a parkrun? "parkrun", "parkruns" or "park run" as a word, or the start of one at least five
 * letters long ("hartlepool parkr"), so the finder can offer the runner's parkrun while they are still typing. "park" alone
 * is not enough: "Hyde Park 10K" is a race.
 */
export function mentionsParkrun(query: string): boolean {
  const w = raceNorm(query).split(" ").filter(Boolean);
  return w.some((t, i) => (t.length >= 5 && "parkruns".startsWith(t)) || (t === "park" && i + 1 < w.length && w[i + 1]!.length >= 2 && "runs".startsWith(w[i + 1]!)));
}

/** What was typed with the parkrun word (or the start of it) taken out: "hartlepool parkr" → "hartlepool". */
export function parkrunPlaceTyped(query: string): string {
  const w = String(query || "").trim().split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < w.length; i++) {
    const t = raceNorm(w[i]!);
    if (t.length >= 5 && "parkruns".startsWith(t)) continue;
    if (t === "park" && i + 1 < w.length && raceNorm(w[i + 1]!).length >= 2 && "runs".startsWith(raceNorm(w[i + 1]!))) { i++; continue; }
    out.push(w[i]!);
  }
  return out.join(" ");
}

/**
 * THE BUILT-IN LIST, SEARCHED LIKE THE RACES (searchRaces): every typed word must START a word of the parkrun's name,
 * town or region ("hart" finds Hartlepool parkrun; "middles" finds the parkruns in Middlesbrough), the word "parkrun"
 * itself is not a search word (every row has it), names that start with the query come first, then A to Z.
 * Nothing typed but "parkrun" — or nothing at all — lists nothing: the list is there to find one parkrun by name.
 */
export function searchParkruns(dir: readonly ParkrunEntry[], query: string, limit = 8): ParkrunEntry[] {
  const q = raceNorm(parkrunPlaceTyped(query)).split(" ").filter(Boolean);
  if (!q.length) return [];
  const qs = q.join(" ");
  const hits: { r: ParkrunEntry; rank: number }[] = [];
  for (const r of dir) {
    if (!r || !r.name) continue;
    const hay = [...raceNorm(r.name).split(" "), ...raceNorm(r.town).split(" "), ...raceNorm(r.region).split(" ")].filter(Boolean);
    if (!q.every((t) => hay.some((w) => w.startsWith(t)))) continue;
    hits.push({ r, rank: raceNorm(r.name).startsWith(qs) ? 0 : 1 });
  }
  hits.sort((a, b) => a.rank - b.rank || a.r.name.localeCompare(b.r.name));
  return hits.slice(0, limit > 0 ? limit : 8).map((h) => h.r);
}
