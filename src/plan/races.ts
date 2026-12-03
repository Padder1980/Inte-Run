/**
 * FIND YOUR RACE — searching the race directory (owner, 2026-12-01: "when it asks if they're training for a race, I want
 * the app to pull up a list of all the races from a source and for the user to be able to search for their race …
 * This is what the training plan will then be called").
 *
 * ⚠️ THE SOURCE IS OUR OWN CHECKED LIST, AND THAT IS A DECISION, NOT A SHORTCUT. No free public race database exists
 * for UK road races (the race sites keep theirs private), so the directory (`race-directory.ts`) is compiled from each
 * organiser's own page, with that page recorded beside every date, and shipped inside the app: it works offline, sends
 * nothing about the runner anywhere, and reaches the phone with the web layer. A race whose next date is not published
 * is left out rather than guessed — the plan is built to this date, so a wrong one is a wrong plan. "Add it manually"
 * covers everything else.
 *
 * Pure: no clock (the caller passes `fromIso`), no DOM. The search is the only logic here and it is tested.
 */

export type RaceDist = "5k" | "10k" | "half" | "marathon";

export interface RaceEntry {
  /** Stable: the name, distance and date, slugged. */
  id: string;
  /** As the organiser names it. */
  name: string;
  dist: RaceDist;
  /** The next edition, YYYY-MM-DD, as published by the organiser. */
  date: string;
  city: string;
  /** England's region, or Scotland / Wales / Northern Ireland; "" elsewhere. */
  region: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
  /**
   * HAND-PICKED (tools/race-directory.json): one of the UK's biggest races, or one of the North East's main ones. The
   * race page lists these before anything is typed. ⚠️ A FLAG ONLY — there is no popularity figure behind it and none
   * is ever shown (PLAN.md Track R, decision 2). Absent means not flagged.
   */
  popular?: boolean;
}

/** What each distance is called on a race card. */
export const RACE_DIST_LABEL: Record<RaceDist, string> = {
  "5k": "5K", "10k": "10K", half: "Half Marathon", marathon: "Marathon",
};

/** Words a runner types for a distance, so "hartlepool half" and "london 10k" find the right row. */
const DIST_WORDS: Record<RaceDist, string[]> = {
  "5k": ["5k", "5km", "five"],
  "10k": ["10k", "10km", "ten"],
  half: ["half", "halfmarathon", "21k", "21km", "21.1"],
  marathon: ["marathon", "42k", "42km", "42.2", "full"],
};

/** The countries the directory names, so "spain" or "united kingdom" find their races. */
const COUNTRY_NAMES: Record<string, string> = {
  GB: "United Kingdom", IE: "Ireland", FR: "France", DE: "Germany", ES: "Spain", PT: "Portugal", IT: "Italy",
  NL: "Netherlands", BE: "Belgium", DK: "Denmark", SE: "Sweden", NO: "Norway", FI: "Finland", IS: "Iceland",
  CZ: "Czechia", AT: "Austria", HU: "Hungary", PL: "Poland", GR: "Greece", MT: "Malta", CH: "Switzerland",
  US: "United States", CA: "Canada", JP: "Japan", AU: "Australia", NZ: "New Zealand", ZA: "South Africa",
  AE: "United Arab Emirates", HR: "Croatia", SI: "Slovenia", LU: "Luxembourg", EE: "Estonia", LV: "Latvia",
  LT: "Lithuania", RO: "Romania", BG: "Bulgaria", TR: "Turkey", MA: "Morocco", SG: "Singapore", HK: "Hong Kong",
  CN: "China", KR: "South Korea", TW: "Taiwan", TH: "Thailand", MX: "Mexico", BR: "Brazil", AR: "Argentina",
  CL: "Chile", MC: "Monaco", CY: "Cyprus",
};

export function raceCountryName(code: string): string {
  return COUNTRY_NAMES[String(code || "").toUpperCase()] || String(code || "");
}

/** The country's flag as an emoji (two regional-indicator letters); "" for anything that is not a two-letter code. */
export function raceFlag(code: string): string {
  const c = String(code || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return "";
  return String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65, 0x1f1e6 + c.charCodeAt(1) - 65);
}

/** Lower case, accents off, punctuation to spaces: "Zürich" and "zurich" are the same word, "St. Albans" is "st albans". */
export function raceNorm(s: string): string {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(/[^a-z0-9.]+/g, " ").replace(/\s+/g, " ").trim();
}

function words(s: string): string[] {
  return raceNorm(s).split(" ").filter(Boolean);
}

/** Every word a row can be found by: its name, place, region, country and distance. */
function haystack(r: RaceEntry): string[] {
  return [...words(r.name), ...words(r.city), ...words(r.region), ...words(raceCountryName(r.country)),
    r.country.toLowerCase(), ...DIST_WORDS[r.dist]];
}

export interface RaceSearchOptions {
  /** Today (or the plan's start): a race before this is not offered. */
  fromIso: string;
  /**
   * The last day a race may be on, inclusive; absent means no end. R3 (2026-12-03): Manage plan's "Add a race" lists only
   * races that fit the plan, and a smaller race inside the plan has to be before the taper (the app's bRaceWindow).
   */
  toIso?: string;
  /** The distances this runner may train for (their level and age); others are not offered. */
  dists?: readonly string[];
  /** One distance chip, or "" for all. */
  dist?: string;
  limit?: number;
}

/**
 * The races matching what was typed, soonest first. Every typed word must START a word of the race's name, place,
 * region, country or distance ("hart" finds Hartlepool; "half lon" finds the London halves). A race whose name starts
 * with the query is listed before one that only matches it elsewhere. An empty query lists everything ahead within the
 * filters — THE POPULAR RACES FIRST (the hand-picked flag), each group soonest first — so a race page has something
 * useful on it before a letter is typed. A typed search is never reordered by the flag: the runner asked for a name.
 */
export function searchRaces(dir: readonly RaceEntry[], query: string, opts: RaceSearchOptions): RaceEntry[] {
  const q = words(query);
  const qs = q.join(" ");
  const allowed = opts.dists && opts.dists.length ? new Set(opts.dists) : null;
  const limit = opts.limit && opts.limit > 0 ? opts.limit : 30;
  const hits: { r: RaceEntry; rank: number }[] = [];
  for (const r of dir) {
    if (!r || !r.date || r.date < opts.fromIso) continue;
    if (opts.toIso && r.date > opts.toIso) continue;
    if (allowed && !allowed.has(r.dist)) continue;
    if (opts.dist && r.dist !== opts.dist) continue;
    if (q.length) {
      const hay = haystack(r);
      if (!q.every((t) => hay.some((w) => w.startsWith(t)))) continue;
    }
    const name = raceNorm(r.name);
    hits.push({ r, rank: !q.length ? (r.popular === true ? 0 : 1) : name.startsWith(qs) ? 0 : 1 });
  }
  hits.sort((a, b) => a.rank - b.rank || (a.r.date < b.r.date ? -1 : a.r.date > b.r.date ? 1 : 0) ||
    a.r.name.localeCompare(b.r.name));
  return hits.slice(0, limit).map((h) => h.r);
}

/** A race's stable id: its name, distance and date. */
export function raceId(name: string, dist: string, date: string): string {
  return (raceNorm(name).replace(/[ .]+/g, "-") + "-" + dist + "-" + date).replace(/-+/g, "-");
}

/**
 * What the plan is called when it is for this race: "Hartlepool Half Marathon Plan". A trailing note in brackets is the
 * directory telling two rows apart ("London Marathon (Sunday)", "Newcastle 10K (January)"), not part of the race's name,
 * so it is left off the plan's.
 */
export function racePlanName(raceName: string): string {
  const n = String(raceName || "").trim().replace(/\s*\([^()]*\)$/, "").trim();
  if (!n) return "";
  return /\bplan$/i.test(n) ? n : n + " Plan";
}
