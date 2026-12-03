import { test } from "node:test";
import assert from "node:assert/strict";
import { searchRaces, raceFlag, raceNorm, raceId, racePlanName, type RaceEntry } from "../src/plan/races.ts";
import { RACE_DIRECTORY, RACE_DIRECTORY_AS_OF } from "../src/plan/race-directory.ts";

/**
 * FIND YOUR RACE (owner, 2026-12-01). The search a runner types into, and the directory it searches — every row a real
 * race with a date its organiser published.
 */
const fixture: RaceEntry[] = [
  { id: "a", name: "Hartlepool Half Marathon", dist: "half", date: "2027-05-23", city: "Hartlepool", region: "North East", country: "GB" },
  { id: "b", name: "Great North Run", dist: "half", date: "2027-09-12", city: "Newcastle", region: "North East", country: "GB" },
  { id: "c", name: "Hartness Half Marathon", dist: "half", date: "2026-11-20", city: "Greenville", region: "", country: "US" },
  { id: "d", name: "London Marathon", dist: "marathon", date: "2027-04-25", city: "London", region: "London", country: "GB" },
  { id: "e", name: "London 10K", dist: "10k", date: "2027-07-11", city: "London", region: "London", country: "GB" },
  { id: "f", name: "Zürich Marathon", dist: "marathon", date: "2027-04-18", city: "Zürich", region: "", country: "CH" },
  { id: "g", name: "Run Hart 5K", dist: "5k", date: "2027-02-14", city: "Fairfax", region: "", country: "US" },
];
const FROM = "2026-12-01";

test("every typed word must start a word of the race; soonest first; past races are never offered", () => {
  assert.deepEqual(searchRaces(fixture, "hart", { fromIso: FROM }).map((r) => r.id), ["a", "g"],
    "'hart' should find Hartlepool (name starts with it) before Run Hart, and not the Hartness race that has passed");
  assert.deepEqual(searchRaces(fixture, "london", { fromIso: FROM }).map((r) => r.id), ["d", "e"]);
  assert.deepEqual(searchRaces(fixture, "london 10k", { fromIso: FROM }).map((r) => r.id), ["e"], "a distance word narrows it");
  assert.deepEqual(searchRaces(fixture, "half north east", { fromIso: FROM }).map((r) => r.id), ["a", "b"], "region words find races");
  assert.deepEqual(searchRaces(fixture, "zurich", { fromIso: FROM }).map((r) => r.id), ["f"], "accents do not stop a match");
  assert.deepEqual(searchRaces(fixture, "switzerland", { fromIso: FROM }).map((r) => r.id), ["f"], "the country's name finds it");
  assert.deepEqual(searchRaces(fixture, "artlepool", { fromIso: FROM }), [], "a word must START a word, not sit inside one");
});

test("the filters: the runner's allowed distances, one distance chip, and the limit", () => {
  assert.deepEqual(searchRaces(fixture, "", { fromIso: FROM, dists: ["5k", "10k"] }).map((r) => r.id), ["g", "e"],
    "a runner whose level or age stops at 10K is never shown a half or a marathon");
  assert.deepEqual(searchRaces(fixture, "", { fromIso: FROM, dist: "marathon" }).map((r) => r.id), ["f", "d"]);
  assert.equal(searchRaces(fixture, "", { fromIso: FROM, limit: 2 }).length, 2);
});

test("R3 — toIso: the last day a race may be on, inclusive; absent means no end; it narrows every kind of search", () => {
  // The window Manage plan's Add a race lists: a smaller race inside the plan must be before the taper.
  const all = searchRaces(fixture, "", { fromIso: FROM }).map((r) => r.id);
  assert.deepEqual(searchRaces(fixture, "", { fromIso: FROM, toIso: "" }).map((r) => r.id), all, "an empty toIso is not 'no end'");
  assert.deepEqual(searchRaces(fixture, "", { fromIso: FROM, toIso: "2027-04-25" }).map((r) => r.id), ["g", "f", "d"],
    "a race ON the last day is left out, or one after it is let in");
  assert.deepEqual(searchRaces(fixture, "", { fromIso: FROM, toIso: "2027-04-24" }).map((r) => r.id), ["g", "f"], "a race the day after the last day is let in");
  // Both ends together: one day wide finds that day's race and nothing else.
  assert.deepEqual(searchRaces(fixture, "", { fromIso: "2027-07-11", toIso: "2027-07-11" }).map((r) => r.id), ["e"]);
  assert.deepEqual(searchRaces(fixture, "", { fromIso: "2027-07-12", toIso: "2027-07-11" }), [], "an end before the start finds something");
  // A typed search, the distances and a chip are all held to it too.
  assert.deepEqual(searchRaces(fixture, "london", { fromIso: FROM, toIso: "2027-05-01" }).map((r) => r.id), ["d"], "a typed search ignores the end");
  assert.deepEqual(searchRaces(fixture, "", { fromIso: FROM, toIso: "2027-05-01", dists: ["5k", "10k"] }).map((r) => r.id), ["g"]);
  assert.deepEqual(searchRaces(fixture, "", { fromIso: FROM, toIso: "2027-05-01", dist: "half" }), [], "a chip lets in a race after the end");
  // The popular races are still listed first, within the end.
  const pop: RaceEntry[] = fixture.map((r) => (r.id === "b" || r.id === "e" ? { ...r, popular: true } : r));
  assert.deepEqual(searchRaces(pop, "", { fromIso: FROM, toIso: "2027-07-31" }).map((r) => r.id), ["e", "g", "f", "d", "a"],
    "the popular race inside the end is not listed first, or the one after it is listed");
  // The real directory: nothing after the end, ever.
  const end = "2027-06-30";
  const real = searchRaces(RACE_DIRECTORY, "", { fromIso: RACE_DIRECTORY_AS_OF, toIso: end, limit: 1000 });
  assert.ok(real.length > 0, "the real directory has no race before " + end);
  assert.ok(real.every((r) => r.date <= end && r.date >= RACE_DIRECTORY_AS_OF), "a race outside the two days came back");
  assert.equal(real.length, RACE_DIRECTORY.filter((r) => r.date >= RACE_DIRECTORY_AS_OF && r.date <= end).length,
    "a race inside the two days was left out");
});

test("names, flags and ids", () => {
  assert.equal(racePlanName("Hartlepool Half Marathon"), "Hartlepool Half Marathon Plan");
  assert.equal(racePlanName("Couch to 5K Plan"), "Couch to 5K Plan", "a name already ending in Plan is not doubled");
  assert.equal(racePlanName("London Marathon (Sunday)"), "London Marathon Plan", "the directory's note in brackets went into the plan's name");
  assert.equal(racePlanName("Newcastle 10K (January)"), "Newcastle 10K Plan");
  assert.equal(racePlanName("  "), "");
  assert.equal(raceFlag("GB"), "\u{1F1EC}\u{1F1E7}");
  assert.equal(raceFlag("x"), "");
  assert.equal(raceNorm("St. Albans Half"), "st. albans half");
  assert.equal(raceId("Great North Run", "half", "2027-09-12"), "great-north-run-half-2027-09-12");
});

test("THE DIRECTORY: every row is a complete, real-shaped race, with no duplicates", () => {
  assert.ok(RACE_DIRECTORY.length >= 40, "the directory has only " + RACE_DIRECTORY.length + " races");
  const ids = new Set<string>();
  for (const r of RACE_DIRECTORY) {
    const where = r.name + " (" + r.date + ")";
    assert.ok(r.name && r.name.trim() === r.name, where + ": no name, or stray spaces");
    assert.ok(["5k", "10k", "half", "marathon"].includes(r.dist), where + ": distance " + r.dist);
    assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/, where + ": the date is not YYYY-MM-DD");
    assert.ok(!Number.isNaN(Date.parse(r.date + "T00:00:00Z")), where + ": not a calendar date");
    assert.ok(r.date >= RACE_DIRECTORY_AS_OF, where + ": already past when the directory was compiled");
    assert.match(r.country, /^[A-Z]{2}$/, where + ": country is not a two-letter code");
    assert.ok(r.city, where + ": no town or city");
    assert.equal(r.id, raceId(r.name, r.dist, r.date), where + ": id does not match its name, distance and date");
    assert.ok(!ids.has(r.id), where + ": listed twice");
    ids.add(r.id);
  }
});

test("the shipped directory is exactly the checked source list (tools/race-directory.json), every row with its source page", async () => {
  // ⚠️ The JSON keeps the page that states each date; the app ships the generated file. A row added to one and not the
  // other is a race the app offers with no source behind it, or a checked race the app never offers.
  const { readFileSync } = await import("node:fs");
  const rows: any[] = JSON.parse(readFileSync(new URL("../tools/race-directory.json", import.meta.url), "utf8"));
  for (const r of rows) assert.match(String(r.src || ""), /^https?:\/\//, (r.name || "a row") + " has no source page for its date");
  const want = new Set(rows.map((r) => raceId(String(r.name).trim(), r.dist, r.date)));
  const have = new Set(RACE_DIRECTORY.map((r) => r.id));
  for (const id of want) assert.ok(have.has(id), id + " is in the checked list but not in the app — run node tools/build-race-directory.mjs");
  for (const id of have) assert.ok(want.has(id), id + " is in the app but not in the checked list");
});
