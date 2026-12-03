import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { generatePlan, secondaryRaceWindow } from "../src/plan/generate-plan.ts";
import { racePlanName } from "../src/plan/races.ts";
import {
  parkrunName, parkrunEvent, isParkrunEvent, isSaturday, saturdaysFrom, saturdayOnOrBefore, mentionsParkrun,
  parkrunPlaceTyped, searchParkruns, PARKRUN_PLACE_MAX, type ParkrunEntry,
} from "../src/plan/parkruns.ts";
import { PARKRUN_DIRECTORY, PARKRUN_DIRECTORY_AS_OF } from "../src/plan/parkrun-directory.ts";
import type { Athlete, Goal, PlannedWeek, RaceDistanceKey, Session } from "../src/domain/types.ts";

/**
 * R4 — A PARKRUN AS A RACE (PLAN.md Track R, 2026-12-03). The owner: "a parkrun is one Saturday he picks", and he wants
 * "a built-in UK parkrun list".
 *
 * The engine half and the pure pieces: a 5K main race on a Saturday, a parkrun inside a half plan (a B-race on a
 * Saturday), and that a 5K plan has no room for one — the three engine checks PLAN.md's R4 names — then the parkrun's
 * name from what was typed, the Saturdays, and the built-in list: empty until parkrun says yes, refused by its builder
 * without that permission, and searched like the race list the day it has rows. The app half is test/parkrun-app.test.ts;
 * the whole journey in a real browser is test/parkrun-browser.test.ts.
 */

const ISO = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return ISO(d); };
const weekday = (iso: string) => new Date(iso + "T00:00:00Z").getUTCDay(); // 0 Sunday … 6 Saturday
const mondayOf = (iso: string) => addDays(iso, -((weekday(iso) + 6) % 7));
const byDate = (weeks: PlannedWeek[]) => weeks.flatMap((w) =>
  w.sessions.map((s) => ({ iso: addDays(mondayOf(w.startDateIso), s.dayOfWeek), s, w })));
const RUN = new Set(["easy", "long", "recovery", "threshold", "vo2", "race-specific", "race", "strides", "hills", "fartlek", "progression", "steady"]);
const isRun = (s: Session) => RUN.has(s.type as string);
const isHard = (s: Session) => s.intensity === "hard" || s.type === "threshold" || s.type === "vo2" || s.type === "race-specific";
const athlete = (o: Partial<Athlete> = {}): Athlete => ({ daysPerWeek: 5, recent: { distanceMeters: 5000, timeSeconds: 1500 },
  experience: "recreational", includeStrength: true, returningFromInjury: false, weeklyVolumeKmCurrent: 35, age: 40, ...o } as Athlete);
const goal = (distance: RaceDistanceKey, raceDateIso: string, startDateIso: string, t: number): Goal =>
  ({ distance, targetTimeSeconds: t, raceDateIso, startDateIso } as Goal);

/* ── the engine ───────────────────────────────────────────────────────────────────────────────────────────────────── */

test("ENGINE: a parkrun as the main race — a 5K on the runner's Saturday, at every age from 12, with nothing after it and nothing hard the day before", () => {
  let checked = 0;
  for (const sat of ["2027-03-06", "2027-05-22", "2027-10-02"]) {
    assert.ok(isSaturday(sat), sat + " is not a Saturday — the fixture is wrong");
    const start = addDays(mondayOf(sat), -7 * 13);
    for (const age of [12, 13, 15, 17, 40]) for (const days of [3, 4, 5]) {
      const p = generatePlan(athlete({ age, daysPerWeek: days }), goal("5k", sat, start, 1560));
      const all = byDate(p.weeks);
      const races = all.filter((x) => x.s.type === "race");
      const who = sat + ", age " + age + ", " + days + " days";
      assert.equal(races.length, 1, who + ": not exactly one race session");
      assert.equal(races[0]!.iso, sat, who + ": the race is not on the runner's Saturday");
      assert.equal(races[0]!.s.dayOfWeek, 5, who + ": the race is not on the week's Saturday");
      assert.deepEqual(all.filter((x) => x.iso > sat && isRun(x.s)).map((x) => x.iso + " " + x.s.type), [], who + ": a run after the parkrun");
      assert.deepEqual(all.filter((x) => x.iso === addDays(sat, -1) && isHard(x.s)).map((x) => x.s.type), [], who + ": something hard the day before the parkrun");
      checked++;
    }
  }
  assert.equal(checked, 45);
});

test("ENGINE: a parkrun inside a half marathon plan — a 5K on its Saturday, rest the day after, and the half's own week untouched", () => {
  const RACE = "2027-05-23"; // a Sunday half (Hartlepool's day)
  const g = goal("half", RACE, "2027-01-04", 6600);
  const base = generatePlan(athlete(), g);
  const win = secondaryRaceWindow(base.weeks, g);
  assert.ok(win && win.distances.includes("5k"), "a half plan has no room for a 5K");
  const sats = saturdaysFrom(win!.fromIso, win!.toIso, 99);
  assert.ok(sats.length >= 4, "the window holds fewer than four Saturdays");
  const lastWeek = (weeks: PlannedWeek[]) => JSON.stringify(weeks[weeks.length - 1]);
  for (const sat of [sats[0]!, sats[Math.floor(sats.length / 2)]!, sats[sats.length - 1]!]) {
    const p = generatePlan(athlete(), g, { secondaryRace: { distance: "5k", dateIso: sat } });
    const all = byDate(p.weeks);
    const on = all.filter((x) => x.iso === sat && x.s.type === "race");
    assert.equal(on.length, 1, sat + ": the parkrun is not a race session on its Saturday");
    assert.equal(on[0]!.w.secondaryRace?.role, "race", sat + ": the week is not marked as the B-race's");
    assert.equal(on[0]!.w.secondaryRace?.distance, "5k");
    assert.deepEqual(all.filter((x) => x.iso === addDays(sat, 1) && isRun(x.s)).map((x) => x.s.type), [], sat + ": a run the day after the parkrun (it should be rest)");
    assert.deepEqual(all.filter((x) => x.iso === addDays(sat, -1) && isHard(x.s)).map((x) => x.s.type), [], sat + ": something hard the day before the parkrun");
    const goalRace = all.filter((x) => x.s.type === "race" && x.iso !== sat);
    assert.deepEqual(goalRace.map((x) => x.iso), [RACE], sat + ": the half is not still on its own day");
    assert.equal(lastWeek(p.weeks), lastWeek(base.weeks), sat + ": the half's race week changed");
  }
  // And outside the window (after the taper starts) nothing changes at all: the engine leaves the plan alone.
  const late = saturdaysFrom(addDays(win!.toIso, 1), RACE, 1)[0]!;
  const p = generatePlan(athlete(), g, { secondaryRace: { distance: "5k", dateIso: late } });
  assert.equal(JSON.stringify(p.weeks), JSON.stringify(base.weeks), "a parkrun in the taper changed the plan");
});

test("ENGINE: a 5K plan has no room for a parkrun as a second race — the window takes only races shorter than the goal", () => {
  for (const sat of ["2027-03-06", "2027-05-22"]) {
    const g = goal("5k", sat, addDays(mondayOf(sat), -7 * 13), 1560);
    const p = generatePlan(athlete(), g);
    const win = secondaryRaceWindow(p.weeks, g);
    assert.ok(!win || !win.distances.includes("5k"), sat + ": a 5K plan offers a 5K inside it");
    // and a 5K asked for anyway changes nothing
    const inner = saturdaysFrom(addDays(p.weeks[1]!.startDateIso, 0), addDays(sat, -14), 1)[0]!;
    const with5k = generatePlan(athlete(), g, { secondaryRace: { distance: "5k", dateIso: inner } });
    assert.equal(JSON.stringify(with5k.weeks), JSON.stringify(p.weeks), sat + ": a second 5K inside a 5K plan changed it");
  }
});

/* ── the parkrun's name and its Saturday ──────────────────────────────────────────────────────────────────────────── */

test("the parkrun's name from what was typed: 'parkrun' added in lower case, capitals on a place typed in one case, idempotent", () => {
  const cases: [string, string][] = [
    ["hartlepool", "Hartlepool parkrun"], ["Hartlepool parkrun", "Hartlepool parkrun"], ["HARTLEPOOL PARKRUN", "Hartlepool parkrun"],
    ["parkrun hartlepool", "Hartlepool parkrun"], ["hartlepool park run", "Hartlepool parkrun"], ["  albert   ", "Albert parkrun"],
    ["st. mary's", "St. Mary's parkrun"], ["Bushy Park", "Bushy Park parkrun"], ["newcastle-upon-tyne", "Newcastle-Upon-Tyne parkrun"],
    ["Albert (Middlesbrough)", "Albert (Middlesbrough) parkrun"], ["<b>hart</b>", "B Hart B parkrun"],
    ["parkrun", ""], ["park run", ""], ["", ""], ["   ", ""], ["12345", ""],
  ];
  for (const [typed, want] of cases) {
    assert.equal(parkrunName(typed), want, JSON.stringify(typed));
    assert.equal(parkrunName(parkrunName(typed)), parkrunName(typed), JSON.stringify(typed) + " is not idempotent");
  }
  // Always lower case, wherever "parkrun" is in what was typed and however it was written.
  for (const t of ["ParkRun Hartlepool", "Hartlepool PARKRUN", "Hart Parkruns", "hart Park Run"]) assert.match(parkrunName(t), /^[^]*[^ ] parkrun$/, t);
  for (const t of ["ParkRun Hartlepool", "Hartlepool PARKRUN"]) assert.ok(!/Parkrun|PARKRUN|ParkRun/.test(parkrunName(t)), t);
  // A pasted paragraph is not a parkrun: the place part is held to PARKRUN_PLACE_MAX.
  assert.equal(parkrunName("a".repeat(200)).length, PARKRUN_PLACE_MAX + " parkrun".length);
});

test("Saturdays: from a day (itself if it is one), to a last day inclusive, at most n; a real Saturday only", () => {
  // 2026-12-05 is a Saturday. Checked by the calendar, not by this module: Date's own day of the week.
  for (const iso of ["2026-12-05", "2027-03-06", "2028-02-26"]) assert.equal(weekday(iso), 6, iso);
  assert.deepEqual(saturdaysFrom("2026-12-05", "", 3), ["2026-12-05", "2026-12-12", "2026-12-19"]);
  assert.deepEqual(saturdaysFrom("2026-12-06", "", 2), ["2026-12-12", "2026-12-19"]);
  assert.deepEqual(saturdaysFrom("2026-12-04", "2026-12-19", 99), ["2026-12-05", "2026-12-12", "2026-12-19"]);
  assert.deepEqual(saturdaysFrom("2026-12-06", "2026-12-11", 8), []);
  assert.deepEqual(saturdaysFrom("2026-12-30", "", 2), ["2027-01-02", "2027-01-09"], "across a new year");
  assert.deepEqual(saturdaysFrom("2028-02-27", "", 1), ["2028-03-04"], "across a leap day");
  assert.deepEqual(saturdaysFrom("not a day", "", 8), []);
  for (let i = 0; i < 400; i++) {
    const from = addDays("2026-12-01", i);
    const got = saturdaysFrom(from, "", 8);
    assert.equal(got.length, 8);
    assert.ok(got.every((d, k) => weekday(d) === 6 && d >= from && (k === 0 ? addDays(d, -7) < from : d === addDays(got[k - 1]!, 7))), from);
    const back = saturdayOnOrBefore(from);
    assert.ok(weekday(back) === 6 && back <= from && addDays(back, 7) > from, from + " → " + back);
  }
  assert.equal(isSaturday("2026-12-05"), true);
  assert.equal(isSaturday("2026-12-06"), false);
  assert.equal(isSaturday("2027-02-27"), true);
  for (const bad of ["2027-02-30", "2027-13-06", "6 March", "", "2027-3-6"]) assert.equal(isSaturday(bad), false, bad);
});

test("a parkrun is saved in a listed race's shape — { kind, name, dist: '5k', date } on a Saturday — and names the plan", () => {
  const e = parkrunEvent("hartlepool", "2027-03-06");
  assert.deepEqual(e, { kind: "parkrun", name: "Hartlepool parkrun", dist: "5k", date: "2027-03-06" });
  assert.deepEqual(Object.keys(e!), ["kind", "name", "dist", "date"], "a parkrun carries something more than PLAN.md's shape");
  assert.equal(isParkrunEvent(e), true);
  assert.equal(isParkrunEvent({ name: "Hartlepool Half Marathon", dist: "half", date: "2027-05-23" }), false);
  assert.equal(parkrunEvent("hartlepool", "2027-03-07"), null, "a Sunday was taken");
  assert.equal(parkrunEvent("", "2027-03-06"), null, "a parkrun with no name was taken");
  assert.equal(parkrunEvent("parkrun", "2027-03-06"), null, "a parkrun called only 'parkrun' was taken");
  assert.equal(racePlanName(e!.name), "Hartlepool parkrun Plan", "PLAN.md R4: the plan is called after the parkrun");
});

test("a search that names a parkrun — 'parkrun', 'park run', or its start from five letters — and the place left once it is taken out", () => {
  for (const q of ["parkrun", "hartlepool parkrun", "Hartlepool PARKRUN", "parkr", "hartlepool parkru", "parkruns", "hartlepool park run", "hartlepool park ru"]) assert.equal(mentionsParkrun(q), true, q);
  for (const q of ["park", "hyde park", "hartlepool park", "hart", "", "park r", "parks"]) assert.equal(mentionsParkrun(q), false, q);
  assert.equal(parkrunPlaceTyped("hartlepool parkr"), "hartlepool");
  assert.equal(parkrunPlaceTyped("parkrun Albert"), "Albert");
  assert.equal(parkrunPlaceTyped("hartlepool park run"), "hartlepool");
  assert.equal(parkrunPlaceTyped("Hyde Park"), "Hyde Park");
});

/* ── the built-in UK list ─────────────────────────────────────────────────────────────────────────────────────────── */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const BUILDER = join(ROOT, "tools/build-parkrun-directory.mjs");
function build(doc: unknown): { ok: boolean; out: string; ts: string } {
  const dir = mkdtempSync(join(tmpdir(), "parkrun-dir-"));
  const src = join(dir, "list.json"), out = join(dir, "list.ts");
  writeFileSync(src, JSON.stringify(doc));
  try {
    const o = execFileSync(process.execPath, [BUILDER, "--src", src, "--out", out], { encoding: "utf8", stdio: "pipe" });
    return { ok: true, out: o, ts: readFileSync(out, "utf8") };
  } catch (e) {
    const x = e as { stderr?: string; stdout?: string };
    return { ok: false, out: String(x.stderr || "") + String(x.stdout || ""), ts: "" };
  }
}

test("BLOCKER: the built-in list ships EMPTY until parkrun says yes — and the shipped file is exactly what its builder makes", () => {
  assert.equal(PARKRUN_DIRECTORY.length, 0, "parkrun names are in the app without parkrun's permission (PLAN.md R4: their site blocks automated collection)");
  assert.equal(PARKRUN_DIRECTORY_AS_OF, "");
  const doc = JSON.parse(readFileSync(join(ROOT, "tools/parkrun-directory.json"), "utf8"));
  assert.deepEqual(doc.events, []);
  assert.equal(doc.permission, "", "a permission is recorded but no list came with it — or the other way round");
  execFileSync(process.execPath, [BUILDER, "--check"], { stdio: "pipe" }); // throws if src/plan/parkrun-directory.ts is out of date
});

test("BLOCKER: the builder refuses a list without its permission, a name not ending in lower-case parkrun, a row with no town, and any other key", () => {
  const row = { name: "Hartlepool parkrun", town: "Hartlepool", region: "North East" };
  const cases: [string, unknown, RegExp][] = [
    ["no permission", { asOf: "2027-01-10", permission: "", events: [row] }, /permission is empty/],
    ["no date taken", { asOf: "", permission: "parkrun, email of 10 Jan 2027", events: [row] }, /asOf must be the real day/],
    ["a day that is not real", { asOf: "2027-02-30", permission: "yes", events: [row] }, /asOf must be the real day/],
    ["Parkrun in capitals", { asOf: "2027-01-10", permission: "yes", events: [{ ...row, name: "Hartlepool Parkrun" }] }, /must end in " parkrun", in lower case/],
    ["no parkrun in the name", { asOf: "2027-01-10", permission: "yes", events: [{ ...row, name: "Hartlepool" }] }, /must end in " parkrun"/],
    ["no town", { asOf: "2027-01-10", permission: "yes", events: [{ name: "Hartlepool parkrun", region: "North East" }] }, /no town/],
    ["another key", { asOf: "2027-01-10", permission: "yes", events: [{ ...row, finishers: 312 }] }, /unknown key\(s\) finishers/],
    ["listed twice", { asOf: "2027-01-10", permission: "yes", events: [row, { ...row }] }, /listed twice/],
  ];
  for (const [what, doc, msg] of cases) {
    const r = build(doc);
    assert.equal(r.ok, false, what + ": the builder took it");
    assert.match(r.out, msg, what + ": " + r.out);
  }
  // The day permission arrives, the list goes in with the date it was taken.
  const good = build({ asOf: "2027-01-10", permission: "parkrun UK, email of 10 Jan 2027", events: [row, { name: "Albert parkrun", town: "Middlesbrough", region: "North East" }] });
  assert.equal(good.ok, true, good.out);
  assert.match(good.ts, /export const PARKRUN_DIRECTORY_AS_OF = "2027-01-10";/);
  assert.ok(good.ts.indexOf('"Albert parkrun"') < good.ts.indexOf('"Hartlepool parkrun"'), "the list is not A to Z");
  // And an empty list needs no permission.
  assert.equal(build({ asOf: "", permission: "", events: [] }).ok, true);
});

test("the list, once it has rows, is searched like the race list — every word starts a word of the name, town or region", () => {
  const dir: ParkrunEntry[] = [
    { name: "Hartlepool parkrun", town: "Hartlepool", region: "North East" },
    { name: "Albert parkrun", town: "Middlesbrough", region: "North East" },
    { name: "Bushy parkrun", town: "Teddington", region: "London" },
    { name: "Hart parkrun", town: "Fleet", region: "South East" },
    { name: "Burn Valley parkrun", town: "Hartlepool", region: "North East" },
  ];
  // Names starting with the query first (A to Z), then the rest it matches by town or region — Burn Valley is in Hartlepool,
  // and comes after the two named Hart… although it is first from A to Z.
  assert.deepEqual(searchParkruns(dir, "hart").map((r) => r.name), ["Hart parkrun", "Hartlepool parkrun", "Burn Valley parkrun"], "names starting with the query come first, A to Z");
  assert.deepEqual(searchParkruns(dir, "middlesbrough").map((r) => r.name), ["Albert parkrun"], "found by its town");
  assert.deepEqual(searchParkruns(dir, "north east").map((r) => r.name), ["Albert parkrun", "Burn Valley parkrun", "Hartlepool parkrun"], "found by its region");
  assert.deepEqual(searchParkruns(dir, "hartlepool parkrun").map((r) => r.name), ["Hartlepool parkrun", "Burn Valley parkrun"], "'parkrun' is not a search word");
  assert.deepEqual(searchParkruns(dir, "fleet hart").map((r) => r.name), ["Hart parkrun"], "every word must match");
  assert.deepEqual(searchParkruns(dir, "parkrun"), [], "'parkrun' alone lists every parkrun");
  assert.deepEqual(searchParkruns(dir, ""), []);
  assert.deepEqual(searchParkruns(dir, "zzzz"), []);
  assert.deepEqual(searchParkruns([], "hart"), [], "the empty list finds something");
  assert.equal(searchParkruns(Array.from({ length: 30 }, (_, i) => ({ name: "Hart " + i + " parkrun", town: "Hart", region: "" })), "hart").length, 8, "the default limit");
});
