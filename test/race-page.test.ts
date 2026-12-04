import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as RC from "../web/entry.ts";
import { searchRaces, raceId, type RaceEntry } from "../src/plan/races.ts";
import { RACE_DIRECTORY, RACE_DIRECTORY_AS_OF } from "../src/plan/race-directory.ts";

/**
 * R2 — FIND YOUR RACE, ITS OWN PAGE (PLAN.md Track R, 2026-12-03). The owner, from Runna's "create a plan" journey: the
 * race question is "its own page: popular races first, then a search bar", with a confirm before the race is used and
 * "Don't see your race? Add it yourself".
 *
 * What is held here: the hand-picked popular flag (a flag, never a figure) from the checked list to the search; that the
 * list is never an empty box for any runner; the steps the goal page became; the page, the confirm sheet and the way
 * out; that a picked race beats the big goal's suggested distance; and that race day is never offered a move.
 *
 * ⚠️ Lifted from the BUILT page over the real engine and the real directory: a probe that supplies its own dependency
 * measures an easier program. The page in a real browser, at phone width, is test/race-page-browser.test.ts.
 */
const PAGE = readFileSync(new URL("../web/app.html", import.meta.url), "utf8");
const SRC = (() => {
  const at = PAGE.indexOf("function raceFinderHtml(");
  assert.ok(at > 0, "raceFinderHtml is not in the build — run node web/app.ts");
  return PAGE.slice(PAGE.lastIndexOf("<script>", at) + 8, PAGE.indexOf("</script>", at));
})();
function fn(name: string): string {
  const at = SRC.indexOf("\nfunction " + name + "(");
  assert.ok(at >= 0, "no function " + name + " in the build");
  let d = 0;
  for (let i = SRC.indexOf("{", at); i < SRC.length; i++) {
    if (SRC[i] === "{") d++;
    else if (SRC[i] === "}" && --d === 0) return SRC.slice(at + 1, i + 1);
  }
  throw new Error("unbalanced " + name);
}
function konst(name: string): string {
  const at = SRC.indexOf("\nconst " + name + " = ");
  assert.ok(at >= 0, "no const " + name + " in the build");
  return SRC.slice(at + 1, SRC.indexOf(";\n", at) + 1);
}
const nocomment = (s: string) => s.replace(/^\s*\/\*[\s\S]*?\*\//gm, " ").replace(/^\s*\/\/[^\n]*$/gm, " ").replace(/(^|[^:'"\\])\/\/[^\n]*/g, "$1 ");
const ICON = { search: "<svg></svg>", chevDown: "<svg></svg>" };
const ALL = ["5k", "10k", "half", "marathon"];
const HARTLEPOOL = RACE_DIRECTORY.find((r) => r.id === "hartlepool-half-marathon-half-2027-05-23")!;
assert.ok(HARTLEPOOL, "the owner's own race is not in the directory");
const dayAfter = (iso: string) => new Date(Date.parse(iso + "T00:00:00Z") + 864e5).toISOString().slice(0, 10);

/** A sandbox holding the named functions and consts, with profile, draft and state as the page has them. */
function box(fns: string[], consts: string[], extra: Record<string, unknown> = {}, today = "2026-12-03") {
  const env: Record<string, unknown> = { RC, ICON, $: () => null, todayIso: () => today, ...extra };
  // In the page's own declaration order: a const that reads a later const throws, as it would in the app.
  const ordered = consts.map((n) => ({ n, at: SRC.indexOf("\nconst " + n + " = ") })).sort((a, b) => a.at - b.at).map((c) => konst(c.n));
  const body = "let profile = { personalized: false, goalDist: 'half', raceDate: '2027-07-01' }, draft = { __f: {} }, state = { screen: 'wizard', wizStep: 0, wizErr: null };\n" +
    ordered.join("\n") + "\n" + fns.map(fn).join("\n") + "\n" +
    "return { " + fns.join(", ") + (consts.includes("RACE_FINDER") ? ", RACE_FINDER" : "") +
    ", get draft() { return draft; }, set draft(v) { draft = v; }, get state() { return state; }, set profile(v) { profile = v; } };";
  const names = Object.keys(env);
  return new Function(...names, body)(...names.map((n) => env[n]));
}
// R4: the list offers a parkrun (its row) — parkrunRowsFor and the two it calls.
const FINDER_FNS = ["esc", "raceEventOf", "raceDateLabel", "racePlaceLabel", "raceRowInner", "raceFromIso", "raceRowsHtml", "raceResultsHtml", "raceFinderHtml",
  "parkrunSats", "parkrunRowsFor", "parkrunRowHtml", "bRaceEasySats"];
const FINDER_CONSTS = ["MONTHS", "RACE_BADGE", "RACE_CHIP", "RACE_POPULAR_FIRST", "RACE_FINDER"];
const picks = (html: string) => [...html.matchAll(/data-rfpick="([^"]+)"/g)].map((m) => m[1]!);
const byId = new Map(RACE_DIRECTORY.map((r) => [r.id, r]));

/* ── the flag, from the checked list to the search ────────────────────────────────────────────────────────────────── */

test("the engine: nothing typed lists the popular races first, soonest first; a typed search is never reordered by the flag", () => {
  const dir: RaceEntry[] = [
    { id: "a", name: "Alpha 10K", dist: "10k", date: "2027-01-10", city: "A", region: "", country: "GB" },
    { id: "b", name: "Bravo Half", dist: "half", date: "2027-06-01", city: "B", region: "", country: "GB", popular: true },
    { id: "c", name: "Charlie Half", dist: "half", date: "2027-03-01", city: "C", region: "", country: "GB", popular: true },
    { id: "d", name: "Delta Half", dist: "half", date: "2027-02-01", city: "D", region: "", country: "GB" },
    { id: "e", name: "Echo Half", dist: "half", date: "2026-11-01", city: "E", region: "", country: "GB", popular: true },
    { id: "f", name: "Foxtrot Half Bravo", dist: "half", date: "2027-01-05", city: "F", region: "", country: "GB" },
  ];
  assert.deepEqual(searchRaces(dir, "", { fromIso: "2026-12-01" }).map((r) => r.id), ["c", "b", "f", "a", "d"],
    "an empty search is not the popular races (soonest first) and then the rest (soonest first), with past races left out");
  assert.deepEqual(searchRaces(dir, "", { fromIso: "2026-12-01", dists: ["10k"] }).map((r) => r.id), ["a"], "the flag let a distance through the filter");
  assert.deepEqual(searchRaces(dir, "half", { fromIso: "2026-12-01" }).map((r) => r.id), ["f", "d", "c", "b"],
    "a typed search was reordered by the popular flag: the runner asked for a name, and gets soonest first");
  // Whatever is typed first, a name that STARTS with it still leads (the old rule, untouched).
  assert.deepEqual(searchRaces(dir, "bravo", { fromIso: "2026-12-01" }).map((r) => r.id), ["b", "f"]);
});

test("THE FLAG IS HAND-PICKED AND ONLY A FLAG: the shipped list carries exactly the checked list's flags, and no figure", async () => {
  const rows: any[] = JSON.parse(readFileSync(new URL("../tools/race-directory.json", import.meta.url), "utf8"));
  const want = new Set(rows.filter((r) => r.popular === true).map((r) => raceId(String(r.name).trim(), r.dist, r.date)));
  const have = new Set(RACE_DIRECTORY.filter((r) => r.popular === true).map((r) => r.id));
  assert.ok(want.size >= 20, "only " + want.size + " races are flagged popular in tools/race-directory.json");
  assert.deepEqual([...have].sort(), [...want].sort(), "the app's popular races are not the checked list's — run node tools/build-race-directory.mjs");
  // ⚠️ NO INVENTED NUMBERS (PLAN.md Track R, decision 2). A row is its name, distance, date, place — and the flag. A new
  // key ("entrants", "rank", "score"…) is a figure nobody sourced, and it fails here by name.
  const ROW = new Set(["id", "name", "dist", "date", "city", "region", "country", "popular"]);
  for (const r of RACE_DIRECTORY) {
    for (const k of Object.keys(r)) assert.ok(ROW.has(k), r.name + " carries " + k + ", which is not a field of a race");
    if ("popular" in r) assert.equal(r.popular, true, r.name + ": popular is a flag, and it is " + JSON.stringify(r.popular));
  }
  const SOURCE = new Set(["name", "dist", "date", "city", "region", "country", "popular", "src"]);
  for (const r of rows) {
    for (const k of Object.keys(r)) assert.ok(SOURCE.has(k), r.name + " carries " + k + " in the checked list");
    if ("popular" in r) assert.equal(r.popular, true, r.name + ": popular must be true, or left off");
  }
  // The owner's own race is one of them, and so is the North East's biggest.
  for (const id of ["hartlepool-half-marathon-half-2027-05-23", "great-north-run-half-2027-09-12"]) assert.ok(have.has(id), id + " is not flagged popular");
  // The builder refuses anything but true (a "popular": 3 would be a figure by the back door).
  const tool = readFileSync(new URL("../tools/build-race-directory.mjs", import.meta.url), "utf8");
  assert.match(tool, /if \("popular" in r && r\.popular !== true\) problems\.push\(/, "the builder no longer refuses a popular value that is not true");
});

/* ── never an empty box ───────────────────────────────────────────────────────────────────────────────────────────── */

/** Every set of distances a goal card can offer: each level's own list (the app's GOAL_BY_STATUS), cut by each age. */
function allowedSets(): string[][] {
  const G = new Function(konst("GOAL_BY_STATUS") + "; return GOAL_BY_STATUS;")() as Record<string, { dists: string[] }>;
  const seen = new Map<string, string[]>();
  for (const st of Object.keys(G)) for (const age of [12, 13, 14, 15, 16, 17, 18, 40]) {
    const set = RC.youthGoalsFrom(G[st]!.dists as never, age) as string[];
    if (set.length) seen.set(set.join(","), set);
  }
  return [...seen.values()];
}

test("BLOCKER: the popular list is never empty — for every level, every age and every distance chip, on the day the list was checked", () => {
  const sets = allowedSets();
  // The sweep must reach the narrowest runner: a 12–14 year old is offered 5K and nothing else.
  assert.deepEqual(RC.youthGoalsFrom(ALL as never, 13), ["5k"], "a 13-year-old's goals are no longer 5K only — restate this guard");
  assert.ok(sets.some((s) => s.join() === "5k"), "the sweep never reached a runner who may only choose 5K");
  assert.ok(sets.some((s) => s.length === 4), "the sweep never reached a runner who may choose every distance");
  for (const page of [true, false]) {
    const F = box(FINDER_FNS, FINDER_CONSTS, {}, RACE_DIRECTORY_AS_OF);
    for (const set of sets) for (const chip of [""].concat(set)) {
      F.RACE_FINDER.page = page; F.RACE_FINDER.more = false;
      const full = F.raceResultsHtml("", chip, set) as string;
      const who = "[" + set.join(",") + "] chip " + (chip || "All") + (page ? " (race page)" : " (goal card)");
      // R4: "A parkrun" heads the list wherever a 5K is on offer and the chip allows it — and nowhere else.
      const prRow = /^<button type="button" class="rf-row rf-pr" data-rfparkrun="">[\s\S]*?<\/button>/;
      assert.equal(prRow.test(full), set.includes("5k") && (!chip || chip === "5k"), who + ": the parkrun row is not first exactly where a 5K is on offer");
      const html = full.replace(prRow, "");
      assert.match(html, /^<div class="rf-h">Popular races<\/div>/, who + ": nothing typed does not open on the popular races");
      const ids = picks(html);
      assert.ok(ids.length >= 1, who + ": the popular list is empty");
      const first = page ? 6 : 3;
      assert.ok(ids.length <= first, who + ": the list opens with " + ids.length + " rows, more than " + first);
      let prev = "";
      for (const id of ids) {
        const r = byId.get(id);
        assert.ok(r, who + ": " + id + " is offered but is not in the directory");
        assert.equal(r!.popular, true, who + ": " + r!.name + " is listed as popular and is not flagged");
        assert.ok(set.includes(r!.dist) && (!chip || r!.dist === chip), who + ": " + r!.name + " is a distance this runner was not offered");
        assert.ok(r!.date > RACE_DIRECTORY_AS_OF, who + ": " + r!.name + " is today or past");
        assert.ok(r!.date >= prev, who + ": the popular races are not soonest first");
        prev = r!.date;
      }
      // "Show more popular races" is there exactly when there are more, and brings every one of them.
      const allPop = RACE_DIRECTORY.filter((r) => r.popular && set.includes(r.dist) && (!chip || r.dist === chip) && r.date > RACE_DIRECTORY_AS_OF);
      assert.equal(/data-rfmore/.test(html), allPop.length > ids.length, who + ": the Show more button is wrong for " + allPop.length + " popular races");
      F.RACE_FINDER.more = true;
      assert.deepEqual(picks(F.raceResultsHtml("", chip, set) as string).sort(), allPop.map((r) => r.id).sort(), who + ": Show more does not bring every popular race");
    }
  }
});

test("BLOCKER: when the popular races have all gone the soonest races stand in, and with none left the list names the way out — never a blank box", () => {
  // Derived from the directory: the day the last popular 5K has been run, and the day the last 5K of any kind has.
  const fives = RACE_DIRECTORY.filter((r) => r.dist === "5k");
  const lastPop = fives.filter((r) => r.popular).map((r) => r.date).sort().pop()!;
  const lastAny = fives.map((r) => r.date).sort().pop()!;
  assert.ok(lastPop && lastAny > lastPop, "the directory has no 5K after its last popular 5K — pick another distance to drive this with");
  const later = box(FINDER_FNS, FINDER_CONSTS, {}, lastPop);
  later.RACE_FINDER.page = true;
  const html = (later.raceResultsHtml("", "", ["5k"]) as string).replace(/^<button type="button" class="rf-row rf-pr" data-rfparkrun="">[\s\S]*?<\/button>/, ""); // R4: the parkrun row first
  assert.match(html, /^<div class="rf-h">Coming up<\/div>/, "with no popular 5K ahead the list is not headed Coming up");
  assert.ok(!/Popular races/.test(html), "races that are not flagged are listed under Popular races");
  const ids = picks(html);
  assert.ok(ids.length >= 1, "with no popular 5K ahead a 13-year-old's list is empty");
  for (const id of ids) assert.ok(byId.get(id)!.dist === "5k" && byId.get(id)!.date > lastPop && !byId.get(id)!.popular, id + " should not be on that list");
  // And when the list has run dry altogether: one sentence, with the way out named where it is on each screen.
  const dry = box(FINDER_FNS, FINDER_CONSTS, {}, lastAny);
  // R4: and "A parkrun" still heads it — a Saturday is always ahead, so a 12–14 year old always has a 5K to pick.
  const PR_ROW = /^<button type="button" class="rf-row rf-pr" data-rfparkrun="">[\s\S]*?<\/button>/;
  dry.RACE_FINDER.page = true;
  const dry1 = dry.raceResultsHtml("", "", ["5k"]) as string;
  assert.match(dry1, PR_ROW, "with the race list dry, a parkrun is not offered");
  assert.equal(dry1.replace(PR_ROW, ""), '<p class="rf-note">Our list has no race at your distances yet. Tap ‘Add it yourself’ below.</p>');
  dry.RACE_FINDER.page = false;
  const dry2 = dry.raceResultsHtml("", "5k", ["5k"]) as string;
  assert.match(dry2, PR_ROW, "with the race list dry, a parkrun is not offered under the 5K chip");
  assert.equal(dry2.replace(PR_ROW, ""), '<p class="rf-note">Our list has no race at this distance yet. Choose your distance and date below instead.</p>');
  // No match says so, and names the same way out.
  const F = box(FINDER_FNS, FINDER_CONSTS);
  F.RACE_FINDER.page = true;
  assert.equal(F.raceResultsHtml("zzzz", "", ALL), '<p class="rf-note">No race in our list matches <b>zzzz</b>. Tap ‘Add it yourself’ below.</p>');
  F.RACE_FINDER.page = false;
  assert.equal(F.raceResultsHtml("zzzz", "", ALL), '<p class="rf-note">No race in our list matches <b>zzzz</b>. Choose your distance and date below instead.</p>');
});

test("a race today is not offered: it cannot be trained for, and the goal's own checks refuse today's date", () => {
  const F = box(FINDER_FNS, FINDER_CONSTS, {}, HARTLEPOOL.date);
  assert.equal(F.raceFromIso(), dayAfter(HARTLEPOOL.date));
  F.RACE_FINDER.page = true;
  assert.ok(!picks(F.raceResultsHtml("hartlepool", "", ALL) as string).includes(HARTLEPOOL.id), "a race being run today is offered as a race to train for");
  const eve = box(FINDER_FNS, FINDER_CONSTS, {}, new Date(Date.parse(HARTLEPOOL.date + "T00:00:00Z") - 864e5).toISOString().slice(0, 10));
  eve.RACE_FINDER.page = true;
  assert.ok(picks(eve.raceResultsHtml("hartlepool", "", ALL) as string).includes(HARTLEPOOL.id), "tomorrow's race is not offered");
  // The goal's check is the one this matches: a date that is today or earlier is refused.
  assert.match(nocomment(fn("wizStepError")), /if \(d <= todayIso\(\)\) return "That date needs to be in the future\.";/);
});

/* ── the steps the goal page became ───────────────────────────────────────────────────────────────────────────────── */

/** The real step list, with the real two questions it asks, for a runner of this age and these answers. */
function stepsFor(age: number, draft: Record<string, unknown>, profile: Record<string, unknown> = {}) {
  const w = box(["wizStepIds", "goalKindAsked", "goalNoRaceNow", "isNoRace", "currentAgeAnswer", "isBeginnerStatus"], []);
  w.profile = { personalized: false, ...profile };
  w.draft = { status: "regular", canrun: "30", __f: { s_age: String(age) }, ...draft };
  return w.wizStepIds() as string[];
}
const between = (ids: string[], a: string, b: string) => ids.slice(ids.indexOf(a), ids.indexOf(b) + 1);

test("BLOCKER: the steps — dream, then what the plan is for, then the race (only for a race), then the goal", () => {
  assert.deepEqual(between(stepsFor(34, { goalkind: "race" }), "dream", "plan"), ["dream", "aim", "race", "goal", "plan"], "an adult training for a race");
  assert.deepEqual(between(stepsFor(34, { goalkind: "norace" }), "dream", "plan"), ["dream", "aim", "goal", "plan"], "an adult with no race is still sent to find one");
  assert.deepEqual(between(stepsFor(34, {}), "dream", "plan"), ["dream", "aim", "race", "goal", "plan"], "an adult who has not answered yet");
  // A second plan whose last plan had no race, before they answer: the page for a race is not shown until they say so.
  assert.deepEqual(between(stepsFor(34, {}, { personalized: true, noRace: true }), "dream", "plan"), ["dream", "aim", "goal", "plan"]);
  // ⚠️ A 12–17 RUNNER IS NEVER ASKED AND NEVER GIVEN A PLAN WITH NO RACE (RC.roadNoRaceFor places none): whatever the
  // draft says, they go from the big goal straight to the race page.
  for (const age of [12, 13, 14, 15, 16, 17]) for (const kind of ["race", "norace", ""]) {
    assert.deepEqual(between(stepsFor(age, kind ? { goalkind: kind } : {}), "dream", "plan"), ["dream", "race", "goal", "plan"], "a " + age + "-year-old, goalkind " + (kind || "unset"));
  }
  // An answer changed on the aim page never moves the page the runner is on: both lists agree up to and including it.
  const a = stepsFor(34, { goalkind: "race" }), b = stepsFor(34, { goalkind: "norace" });
  assert.deepEqual(a.slice(0, a.indexOf("aim") + 1), b.slice(0, b.indexOf("aim") + 1));
  // And both pages have a title and a chapter (the hero and the bar read them).
  const meta = new Function(konst("WIZ_CHAPTERS") + konst("WIZ_STEP_CHAPTER") + "let profile = { personalized: false };" + fn("wizMeta") + "; return wizMeta;")();
  assert.equal(meta("aim", "regular").title, "What is this plan for?");
  assert.equal(meta("race", "regular").title, "Find your race");
  assert.equal(meta("aim", "regular").eyebrow, meta("goal", "regular").eyebrow, "the aim page is not in the goal's chapter");
  assert.equal(meta("race", "regular").eyebrow, meta("goal", "regular").eyebrow, "the race page is not in the goal's chapter");
});

test("each new page waits for the runner's own tap: what the plan is for; a race, or Add it yourself", () => {
  const w = box(["wizStepError", "wizRaceChosen", "raceEventOf", "raceFinderDists", "wizFieldVal", "goalsForAge", "currentAgeAnswer"], ["GOAL_BY_STATUS"],
    { wizSafetyAnswered: () => true });
  const ev = JSON.stringify(HARTLEPOOL);
  w.draft = { status: "regular", __f: { s_age: "34" } };
  assert.equal(w.wizStepError("aim"), "Tap what this plan is for.");
  for (const k of ["race", "norace"]) { w.draft = { status: "regular", goalkind: k, __f: { s_age: "34" } }; assert.equal(w.wizStepError("aim"), null, k); }
  w.draft = { status: "regular", __f: { s_age: "34" } };
  assert.match(w.wizStepError("race"), /^Tap your race to choose it — or ‘Add it yourself’/, "the race page lets a runner past with nothing chosen");
  w.draft = { status: "regular", raceManual: "1", __f: { s_age: "34" } };
  assert.equal(w.wizStepError("race"), null, "Add it yourself does not let the runner on");
  w.draft = { status: "regular", __f: { s_age: "34", s_raceevent: ev, s_dist: "half", s_date: HARTLEPOOL.date } };
  assert.equal(w.wizStepError("race"), null, "a chosen race does not let the runner on");
  // A race that is no longer the goal's distance or date, or no longer a distance this runner may choose, is not chosen.
  w.draft = { status: "regular", __f: { s_age: "34", s_raceevent: ev, s_dist: "10k", s_date: HARTLEPOOL.date } };
  assert.ok(w.wizStepError("race"), "a race at another distance than the goal's counts as chosen");
  w.draft = { status: "regular", __f: { s_age: "34", s_raceevent: ev, s_dist: "half", s_date: "2027-06-06" } };
  assert.ok(w.wizStepError("race"), "a race on another day than the goal's counts as chosen");
  w.draft = { status: "regular", __f: { s_age: "13", s_raceevent: ev, s_dist: "half", s_date: HARTLEPOOL.date } };
  assert.ok(w.wizStepError("race"), "a half marathon counts as chosen for a 13-year-old");
});

/* ── the pages ────────────────────────────────────────────────────────────────────────────────────────────────────── */

const PAGE_FNS = ["wizBody", "wzSec", "wzWhy", "wzOpts", "wzMeans", "wizRaceChosen", "raceFinderDists", "wizFieldVal", "goalsForAge", "currentAgeAnswer"].concat(FINDER_FNS);
function racePage(age: number, f: Record<string, string> = {}, status = "regular") {
  const w = box(PAGE_FNS, FINDER_CONSTS.concat(["GOAL_BY_STATUS"]));
  w.draft = { status, __f: { s_age: String(age), ...f } };
  return w.wizBody("race", {}, status) as string;
}

test("the aim page: two cards, nothing picked for the runner, and what each means", () => {
  const w = box(["wizBody", "wzSec", "wzWhy", "wzOpts", "wzMeans"], []);
  w.draft = { status: "regular" };
  const blank = w.wizBody("aim", {}, "regular") as string;
  assert.match(blank, /^<section class="wz-sec">/, "the aim page is not built from a section");
  assert.match(blank, /data-set="goalkind"/, "the answer is not the goal's own race-or-no-race answer (draft.goalkind)");
  assert.deepEqual([...blank.matchAll(/data-v="([^"]+)"/g)].map((m) => m[1]), ["race", "norace"]);
  assert.ok(!/class="wz-opt on"/.test(blank), "a card is lit before the runner has tapped one");
  assert.match(blank, /class="wz-means"[^>]* hidden>/, "the page says what an answer means before there is one");
  w.draft = { status: "regular", goalkind: "norace" };
  const nr = w.wizBody("aim", {}, "regular") as string;
  assert.match(nr, /data-v="norace" class="wz-opt on" aria-pressed="true"/);
  assert.match(nr, /No race date and no target time\./);
  w.draft = { status: "regular", goalkind: "race" };
  assert.match(w.wizBody("aim", {}, "regular") as string, /data-v="race" class="wz-opt on"[\s\S]*Next you’ll find your race, or add your own\./);
  // And the goal card itself never asks it again, in any of its states.
  const card = nocomment(fn("goalCardInner"));
  assert.ok(!/goalkind/.test(card) && !/Are you training for a race/.test(card), "the goal card still asks whether the plan is for a race");
});

test("BLOCKER: the race page — a search, the distances as chips, the popular races, and Add it yourself", () => {
  const html = racePage(34);
  assert.match(html, /^<section class="wz-sec">/, "the race page is not built from a section");
  assert.match(html, /class="wz-why"><b>Why we ask:<\/b>/);
  assert.match(html, /<div class="q rf-q rf-page" data-rfshape="page"><div class="rf">/, "the finder is not drawn as a page (it carries the goal card's label, or lost its class)");
  assert.match(html, /<div class="sup-search">[\s\S]*<input id="rfQ" type="search"/, "the search field is not the app's own search");
  assert.deepEqual([...html.matchAll(/data-rfdist="([^"]*)"/g)].map((m) => m[1]), ["", "5k", "10k", "half", "marathon"], "the chips are not All and this runner's distances");
  assert.match(html, /<div class="rf-list" id="rfList" aria-live="polite"><button type="button" class="rf-row rf-pr" data-rfparkrun="">[\s\S]*?<\/button><div class="rf-h">Popular races<\/div>/);
  assert.equal(picks(html).length, 6);
  assert.match(html, /<div class="rf-manual-t">Don’t see your race\?<\/div><button type="button" class="ctrl rf-manual-btn" data-rfmanual>Add it yourself<\/button>/);
  assert.ok(html.indexOf("data-rfmanual") > html.lastIndexOf("data-rfpick"), "Add it yourself is not after the list");
  assert.ok(!/Choose the distance and date below/.test(html), "the page points at a distance and date that are on the NEXT page");
  // The search's hint fits its field at 375: the old one ("Search races by name, town or country") was cut off mid-word.
  const hint = /placeholder="([^"]+)"/.exec(html)![1]!;
  assert.ok(hint.length <= 28, "the search hint is " + hint.length + " characters and is cut off at phone width: " + hint);
  // ⚠️ A 13-YEAR-OLD'S PAGE: 5K races only, and no chips (one distance is not a choice).
  const kid = racePage(13, {}, "building");
  assert.ok(!/data-rfdist/.test(kid), "a runner with one distance is shown distance chips");
  const kidIds = picks(kid);
  assert.ok(kidIds.length >= 1, "a 13-year-old's race page lists nothing");
  for (const id of kidIds) assert.equal(byId.get(id)!.dist, "5k", "a 13-year-old is offered " + byId.get(id)!.name);
  assert.match(kid, /data-rfmanual>Add it yourself</, "a 13-year-old has no way to add their own race");
  // A race already chosen (the runner came Back) stands in the list's place, with its plan's name and Change race.
  const chosen = racePage(34, { s_raceevent: JSON.stringify(HARTLEPOOL), s_dist: "half", s_date: HARTLEPOOL.date });
  assert.match(chosen, /class="rf-row rf-chosen"[\s\S]*Your plan will be called <b>Hartlepool Half Marathon Plan<\/b>[\s\S]*data-rfchange>Change race</);
  assert.ok(!/id="rfQ"/.test(chosen) && !/data-rfmanual/.test(chosen), "a chosen race is shown beside a second search");
  // …but not one whose distance the level or age has since taken away: the page asks again.
  assert.match(racePage(13, { s_raceevent: JSON.stringify(HARTLEPOOL), s_dist: "half", s_date: HARTLEPOOL.date }, "building"), /id="rfQ"/);
});

test("the confirm sheet: the race's own name, date, place and distance, the days to go, the plan's name, and one button that takes it", () => {
  const w = box(["raceConfirmHtml", "raceAwayLabel", "raceDateLabel", "racePlaceLabel", "esc"], ["MONTHS", "RACE_BADGE"]);
  const html = w.raceConfirmHtml(HARTLEPOOL) as string;
  assert.match(html, /<h3 class="sheet-h">Hartlepool Half Marathon<\/h3>/);
  const fact = (k: string) => (new RegExp("<dt>" + k + "</dt><dd>([^<]*)</dd>").exec(html) || [])[1];
  assert.equal(fact("Date"), "Sun 23 May 2027");
  assert.equal(fact("Where"), RC.raceFlag("GB") + " Hartlepool, North East");
  assert.equal(fact("Distance"), "Half Marathon");
  // The days to go, worked out here from the two dates and not from the app's own arithmetic.
  const days = Math.round((Date.parse("2027-05-23T00:00:00Z") - Date.parse("2026-12-03T00:00:00Z")) / 864e5);
  assert.equal(days, 171);
  assert.equal(fact("Time to go"), Math.floor(days / 7) + " weeks and " + (days % 7) + " days");
  assert.match(html, /Your plan will be called <b>Hartlepool Half Marathon Plan<\/b>\./);
  assert.match(html, new RegExp('<button type="button" class="primary" data-rfconfirm="' + HARTLEPOOL.id + '">Train for this race</button>'));
  assert.match(html, /<button type="button" class="ctrl" data-rfcancel>Not this one<\/button>/);
  assert.equal((html.match(/class="primary"/g) || []).length, 1, "the sheet has more than one primary button");
  // Nothing about the plan is promised here: no weeks of training, no verdict — the next page says what the engine makes of it.
  assert.ok(!/achievable|ambitious|unrealistic|road|block/i.test(html.replace(/Half Marathon Plan/g, "")), "the sheet says something about the plan that no engine call backs");
  // The label, at its edges.
  const at = (today: string, race: string) => box(["raceAwayLabel"], [], {}, today).raceAwayLabel(race);
  assert.equal(at("2027-05-22", "2027-05-23"), "1 day");
  assert.equal(at("2027-05-10", "2027-05-23"), "13 days");
  assert.equal(at("2027-05-09", "2027-05-23"), "2 weeks");
  assert.equal(at("2027-05-08", "2027-05-23"), "2 weeks and 1 day");
  assert.equal(at("2027-05-23", "2027-05-23"), "", "a race today has a time to go");
  assert.equal(at("2027-06-01", "2027-05-23"), "", "a past race has a time to go");
  // A name in brackets is the directory telling two rows apart, and stays off the plan's name on the sheet too.
  const london = RACE_DIRECTORY.find((r) => /^London Marathon \(/.test(r.name))!;
  assert.match(w.raceConfirmHtml(london) as string, /Your plan will be called <b>London Marathon Plan<\/b>\./);
});

/* ── wired ────────────────────────────────────────────────────────────────────────────────────────────────────────── */

/** The real delegated listeners, on a recording document. click(attr, value) taps a control carrying data-attr. */
function wired(screen: string) {
  const calls: string[] = [];
  const listeners: Record<string, (ev: unknown) => void> = {};
  const list = { innerHTML: "" };
  const rec = (name: string) => (...a: unknown[]) => { calls.push(name + "(" + a.map((x) => JSON.stringify(x)).join(",") + ")"); };
  const env: Record<string, unknown> = {
    document: { addEventListener: (type: string, f: (ev: unknown) => void) => { listeners[type] = f; } },
    state: { screen }, $: (id: string) => (id === "rfList" ? list : null), setTimeout: (f: () => void) => f(), clearTimeout: () => {},
    openRaceConfirm: rec("openRaceConfirm"), racePick: rec("racePick"), raceConfirm: rec("raceConfirm"), closeSheet: rec("closeSheet"),
    raceManualGo: rec("raceManualGo"), raceClear: rec("raceClear"), raceBackToDay: rec("raceBackToDay"), raceFixOpen: rec("raceFixOpen"),
    bRacePick: rec("bRacePick"), bRaceManual: rec("bRaceManual"),
    raceResultsHtml: (q: string, d: string) => "LIST[" + q + "|" + d + "]", raceFinderDists: () => ALL,
  };
  const names = Object.keys(env);
  const R = new Function(...names, "let RACE_FINDER_WIRED = false;\n" + konst("RACE_FINDER") + "\n" + fn("wireRaceFinder") + "\nwireRaceFinder(); wireRaceFinder(); return RACE_FINDER;")(...names.map((n) => env[n]));
  // inSheet: the control sits inside R3's Add a race finder (the finder drawn with data-rfb).
  const click = (attr: string, value = "", inSheet = false) => {
    const hit = { getAttribute: (k: string) => (k === "data-" + attr ? value : null), parentElement: null };
    listeners.click!({ target: { closest: (sel: string) => (sel === "[data-" + attr + "]" ? hit : inSheet && sel === "[data-rfb]" ? {} : null) } });
  };
  return { calls, click, R, list, listeners };
}

test("BLOCKER: every control the finder and its sheet draw is wired — and in plan setup a tapped race is confirmed first", () => {
  // Every data-rf… attribute any state of the finder, its results or its sheet can draw.
  const F = box(FINDER_FNS.concat(["raceConfirmHtml", "raceAwayLabel"]), FINDER_CONSTS);
  const B = box(FINDER_FNS.concat(["bRaceResultsHtml"]), FINDER_CONSTS);
  const ev = JSON.stringify(HARTLEPOOL);
  const drawn = [
    F.raceFinderHtml({ raceEvent: "", page: true }, ALL), F.raceFinderHtml({ raceEvent: "" }, ALL),
    F.raceFinderHtml({ raceEvent: ev, page: true }, ALL), F.raceFinderHtml({ raceEvent: ev, raceOff: { dist: "half", date: "2027-06-06" } }, ALL),
    F.raceConfirmHtml(HARTLEPOOL),
    // R3: the same finder in Manage plan's Add a race sheet.
    B.raceFinderHtml({ bWin: { fromIso: "2026-12-04", toIso: "2027-06-20", distances: ["5k", "10k"] } }, ["5k", "10k"]),
  ].join("\n");
  const attrs = new Set([...drawn.matchAll(/<button[^>]*\sdata-(rf[a-z]+)[=> ]/g)].map((m) => m[1]!));
  for (const a of ["rfpick", "rfdist", "rfmore", "rfmanual", "rfchange", "rfback", "rfconfirm", "rfcancel"]) assert.ok(attrs.has(a), "the sweep never drew a data-" + a + " button");
  const src = nocomment(fn("wireRaceFinder"));
  for (const a of attrs) assert.ok(src.includes('closest("[data-' + a + ']")'), "a data-" + a + " button is drawn and nothing listens for it");
  // Driven. In plan setup a tapped race opens its confirm sheet and is NOT taken; in the goal editor it lands at once.
  const setup = wired("wizard");
  setup.click("rfpick", HARTLEPOOL.id);
  assert.deepEqual(setup.calls, ['openRaceConfirm("' + HARTLEPOOL.id + '")'], "in plan setup a tapped race is used without being confirmed");
  const editor = wired("setup");
  editor.click("rfpick", HARTLEPOOL.id);
  assert.deepEqual(editor.calls, ['racePick("' + HARTLEPOOL.id + '")'], "in the goal editor a tapped race does not land");
  // The sheet's two buttons, the way out, and Change race.
  const w = wired("wizard");
  w.click("rfconfirm", HARTLEPOOL.id); w.click("rfcancel"); w.click("rfmanual"); w.click("rfchange");
  assert.deepEqual(w.calls, ['raceConfirm("' + HARTLEPOOL.id + '")', "closeSheet()", "raceManualGo()", "raceClear()"]);
  // R3: inside Manage plan's Add a race sheet the same finder's race and way out are the SMALLER race's — never racePick
  // (the main race's one writer) and never plan setup's next page — on whichever screen the sheet was opened.
  for (const screen of ["plan", "wizard"]) {
    const b = wired(screen);
    b.click("rfpick", HARTLEPOOL.id, true); b.click("rfmanual", "", true);
    assert.deepEqual(b.calls, ['bRacePick("' + HARTLEPOOL.id + '")', "bRaceManual()"], "in the Add a race sheet (" + screen + ") a race or the way out reached the main race");
  }
  // Show more repaints the LIST only, with the whole popular list asked for.
  const m = wired("wizard");
  m.R.q = ""; m.R.dist = "half";
  m.click("rfmore");
  assert.equal(m.R.more, true);
  assert.equal(m.list.innerHTML, "LIST[|half]", "Show more does not repaint the list");
  assert.deepEqual(m.calls, [], "Show more did something other than repaint the list");
  // A new plan's race page opens on the popular list, not on what was typed for the last plan.
  const sw = box(["startWizard"], ["RACE_FINDER"], { render: () => {} });
  Object.assign(sw.RACE_FINDER, { q: "hart", dist: "half", more: true });
  new Function("w", "var WIZ_MEMO; return w.startWizard();")(sw);
  assert.deepEqual([sw.RACE_FINDER.q, sw.RACE_FINDER.dist, sw.RACE_FINDER.more], ["", "", false], "plan setup opens the race page on the last plan's search");
  // And the listeners are added once however often wire() runs (it ran twice above).
  assert.match(src, /if \(RACE_FINDER_WIRED\) return;/);
  assert.match(nocomment(fn("wire")), /wireRaceFinder\(\)/, "nothing wires the finder");
});

test("BLOCKER: Train for this race takes the race and moves on; closing the sheet changes nothing; Add it yourself drops a race picked earlier", () => {
  const mk = (f: Record<string, string>, extra: Record<string, unknown> = {}) => {
    const calls: string[] = [];
    const w = box(["raceConfirm", "raceManualGo", "racePick", "raceDraftHold", "wizRaceChosen", "raceEventOf", "raceFinderDists", "wizFieldVal", "goalsForAge", "currentAgeAnswer", "openRaceConfirm"],
      ["GOAL_BY_STATUS", "RACE_FINDER", "RACE_DRAFT_KEYS"],
      { closeSheet: () => { calls.push("closeSheet"); }, wizAdvance: () => { calls.push("wizAdvance"); }, raceFinderRedraw: () => { calls.push("redraw"); },
        captureSetupFields: () => { calls.push("capture"); }, ensureSheet: () => { calls.push("ensureSheet"); }, ...extra });
    w.draft = { status: "regular", __f: { s_age: "34", ...f } };
    return { w, calls };
  };
  // Confirmed: the distance, the date and the race are in the draft, "add it yourself" is off, and the wizard moves on.
  const a = mk({ s_dist: "10k", s_target: "50:00" });
  a.w.draft.raceManual = "1";
  a.w.raceConfirm(HARTLEPOOL.id);
  assert.equal(a.w.draft.__f.s_dist, "half");
  assert.equal(a.w.draft.__f.s_date, HARTLEPOOL.date);
  assert.equal(JSON.parse(a.w.draft.__f.s_raceevent).name, "Hartlepool Half Marathon");
  assert.equal(a.w.draft.__f.s_target, "", "a 10K's target time was kept for a half marathon");
  assert.equal(a.w.draft.raceManual, "");
  assert.deepEqual(a.calls, ["closeSheet", "redraw", "wizAdvance"]);
  // A race this runner may not choose is not taken and the wizard stays where it is (a 13-year-old and a half marathon).
  const kid = mk({ s_age: "13", s_dist: "5k" });
  kid.w.draft.status = "building";
  kid.w.raceConfirm(HARTLEPOOL.id);
  assert.equal(kid.w.draft.__f.s_dist, "5k");
  assert.ok(!kid.w.draft.__f.s_raceevent, "a half marathon was taken for a 13-year-old");
  assert.ok(!kid.calls.includes("wizAdvance"), "the wizard moved on with no race taken");
  // The sheet is not opened for a race the runner may not choose, or one that is not in the directory.
  kid.calls.length = 0;
  kid.w.openRaceConfirm(HARTLEPOOL.id); kid.w.openRaceConfirm("no-such-race");
  assert.deepEqual(kid.calls, [], "a confirm sheet opened for a race that cannot be chosen");
  // Opening the sheet writes nothing: the draft is exactly as it was until Train for this race.
  const sheet = { innerHTML: "" }, ov = { classList: { add: () => {} } };
  const o = mk({ s_dist: "10k" }, { $: (id: string) => (id === "sheetBody" ? sheet : id === "sheetOv" ? ov : null), raceConfirmHtml: () => "SHEET" });
  const before = JSON.stringify(o.w.draft);
  new Function("w", "id", "var SHEET_CTX; return w.openRaceConfirm(id);")(o.w, HARTLEPOOL.id);
  assert.equal(JSON.stringify(o.w.draft), before, "opening the confirm sheet changed the runner's answers");
  // Add it yourself: a race picked earlier goes, the search is cleared, and the wizard moves on.
  const m = mk({ s_dist: "half", s_date: HARTLEPOOL.date, s_raceevent: JSON.stringify(HARTLEPOOL) });
  m.w.raceManualGo();
  assert.equal(m.w.draft.__f.s_raceevent, "", "Add it yourself kept the race picked earlier");
  assert.equal(m.w.draft.raceManual, "1");
  assert.deepEqual(m.calls, ["capture", "wizAdvance"]);
});

test("BLOCKER: a race the runner picked beats the big goal's suggested distance", () => {
  const FNS = ["wizApplyDreamSuggestion", "wizSuggestedGoal", "goalsForAge", "currentAgeAnswer", "goalKindAsked", "wizRaceChosen", "raceEventOf", "raceFinderDists", "wizFieldVal"];
  const ev = JSON.stringify(HARTLEPOOL);
  // Picked the Hartlepool Half, then went Back and changed the big goal to a 10K: the half stays the goal.
  const w = box(FNS, ["GOAL_BY_STATUS"]);
  w.draft = { status: "regular", amb: "10k", __f: { s_age: "34", s_dist: "half", s_date: HARTLEPOOL.date, s_raceevent: ev } };
  assert.equal(RC.suggestNextGoal("10k", "", "regular", ALL as never, false)!.dist, "10k", "the suggestion for this runner is no longer a 10K — pick another to drive this with");
  w.wizApplyDreamSuggestion();
  assert.equal(w.draft.__f.s_dist, "half", "the suggestion overwrote the distance of the race the runner picked");
  assert.ok(w.wizRaceChosen(), "the picked race is no longer chosen after the big goal changed");
  // The same runner with no race: the suggestion opens the goal, as it always did.
  const n = box(FNS, ["GOAL_BY_STATUS"]);
  n.draft = { status: "regular", amb: "10k", __f: { s_age: "34", s_dist: "half", s_date: HARTLEPOOL.date } };
  n.wizApplyDreamSuggestion();
  assert.equal(n.draft.__f.s_dist, "10k", "with no race picked the suggestion no longer opens the goal");
  // A race this runner may no longer choose (they went Back and chose walk–run) is not a pick: the suggestion applies.
  const b = box(FNS, ["GOAL_BY_STATUS"]);
  b.draft = { status: "new", amb: "half", __f: { s_age: "34", s_dist: "half", s_date: HARTLEPOOL.date, s_raceevent: ev } };
  b.wizApplyDreamSuggestion();
  assert.equal(b.draft.__f.s_dist, "5k", "a race the level no longer allows held the goal at its distance");
  // And "get fit" still suggests a plan with no race; the race stays in the draft for a runner who taps back to a race.
  const f = box(FNS, ["GOAL_BY_STATUS"]);
  f.draft = { status: "regular", amb: "fit", __f: { s_age: "34", s_dist: "half", s_date: HARTLEPOOL.date, s_raceevent: ev } };
  f.wizApplyDreamSuggestion();
  assert.equal(f.draft.goalkind, "norace");
  assert.ok(f.wizRaceChosen(), "the picked race was thrown away by a suggestion");
});

/* ── the goal page, and the goal editor ───────────────────────────────────────────────────────────────────────────── */

// The time wheel is drawn by a stand-in (its own guard is test/time-wheel.test.ts): what matters here is which fields the card holds.
const CARD_FNS = ["goalCardWithFinder", "goalCardInner", "raceEventFor", "wizFieldVal", "goalsForAge", "currentAgeAnswer"].concat(FINDER_FNS);
function card(cur: Record<string, unknown>, screen = "wizard") {
  const w = box(CARD_FNS, FINDER_CONSTS.concat(["GOAL_BY_STATUS", "RACE_LABEL", "FINISH_LABEL"]),
    { timeWheelHtml: (id: string, v: string) => '<input type="hidden" id="' + id + '" value="' + v + '">', goalWheelStart: () => "1:57:18" });
  w.state.screen = screen;
  w.draft = { status: "regular", __f: { s_age: "34" } };
  return w.goalCardWithFinder("regular", cur) as string;
}

test("BLOCKER: in plan setup the goal page never searches — it carries the race chosen on the race page, or the distance and date", () => {
  const ev = JSON.stringify(HARTLEPOOL);
  // A race chosen on the page before: it stands in for the distance and date (still in the page, for the save), with the target.
  const chosen = card({ dist: "half", date: HARTLEPOOL.date, target: "", setup: true, racePage: true, raceEvent: ev });
  assert.match(chosen, /class="rf-row rf-chosen"[\s\S]*Your plan will be called <b>Hartlepool Half Marathon Plan<\/b>/);
  assert.match(chosen, /id="s_raceevent" value="\{&quot;id&quot;/, "the chosen race is not carried in the form");
  assert.equal((chosen.match(/class="q rf-hide rf-field"/g) || []).length, 2, "the distance and the date are asked again under a chosen race");
  assert.match(chosen, /id="s_dist"[\s\S]*id="s_target"[\s\S]*id="s_date"/, "a field the save reads has left the page");
  assert.ok(!/id="rfQ"/.test(chosen) && !/data-rfpick/.test(chosen), "the goal page has a second search");
  // No race chosen ("Add it yourself"): the distance, the target and the date — and no search, no popular list.
  const manual = card({ dist: "half", date: "2027-06-06", target: "", setup: true, racePage: true, raceEvent: "" });
  assert.ok(!/rf-hide/.test(manual) && /id="s_dist"/.test(manual) && /id="s_date"/.test(manual), "with no race chosen the distance and date are not asked");
  assert.ok(!/id="rfQ"|data-rfpick|rf-list|<!--rf-->/.test(manual), "the goal page has a second search");
  // The step itself draws it that way.
  assert.match(nocomment(fn("wizBody")), /noRace: goalNoRaceNow\(\), setup: true, racePage: true, suggest:/, "plan setup's goal page is drawn with the finder in it");
});

test("the goal editor keeps the search in the card, opening on three popular races with the distance and date still below", () => {
  const html = card({ dist: "half", date: "2027-06-06", target: "1:55:00", raceEvent: "" }, "setup");
  assert.match(html, /<div class="q rf-q" data-rfshape="card"><label for="rfQ">Find your race<\/label>/, "the goal card's finder lost its label");
  assert.match(html, /<div class="rf-h">Popular races<\/div>/, "the goal editor still opens on an empty list");
  assert.equal(picks(html).length, 3, "the goal card does not open on three popular races");
  assert.match(html, /data-rfmore>Show more popular races</);
  assert.match(html, /Don’t see your race\? Choose the distance and date below\./);
  assert.ok(!/data-rfmanual/.test(html), "the goal editor offers a button to a next page it does not have");
  assert.ok(html.indexOf('id="s_dist"') > html.indexOf("rf-list") && !/rf-hide/.test(html), "the distance and date are not below the list");
});

test("BLOCKER: race day is never offered a move in plan setup — a list race's date help says what the road makes of it, and offers nothing", () => {
  const mk = (f: Record<string, string>, earliest: string) => {
    const w = box(["wizEarliestHtml", "wizRaceChosen", "raceEventOf", "raceFinderDists", "wizFieldVal", "goalsForAge", "currentAgeAnswer", "raceDateLabel", "esc"],
      ["GOAL_BY_STATUS", "MONTHS"], { goalNoRaceNow: () => false, wizEarliestRaceIso: () => earliest, wizDateLabel: (iso: string) => "<" + iso + ">" });
    w.draft = { status: "regular", __f: { s_age: "34", ...f } };
    return w.wizEarliestHtml() as string;
  };
  const race = { s_dist: "half", s_date: HARTLEPOOL.date, s_raceevent: JSON.stringify(HARTLEPOOL) };
  // The engine's full road would end after race day: said, in dates — and NO button that would move the plan off race day.
  const close = mk(race, "2027-07-04");
  assert.match(close, /Race day is <b>Sun 23 May 2027<\/b>\. The full road to this goal would run to &lt;2027-07-04&gt;, so you’ll be offered a shorter race block\./);
  assert.ok(!/wizUseDate|<button/.test(close), "plan setup offers to move a list race's day");
  const far = mk(race, "2027-03-21");
  assert.match(far, /Race day is <b>Sun 23 May 2027<\/b>\. That is far enough ahead for the full road to this goal\./);
  assert.ok(!/wizUseDate|<button/.test(far));
  // A date the runner typed themselves is still theirs to move (his answer, 2026-12-03: "No, list races only").
  const typed = mk({ s_dist: "half", s_date: "2027-05-23" }, "2027-07-04");
  assert.match(typed, /id="wizUseDate" data-d="2027-07-04"/, "a date the runner typed lost its suggested date");
  // "Change race" on the goal page goes BACK to the race page; it never leaves the runner on a page with no list.
  const calls: string[] = [];
  const w = box(["raceFinderRedraw"], [], { captureSetupFields: () => { calls.push("capture"); }, render: () => { calls.push("render"); },
    wizStepIds: () => ["safety", "you", "dream", "aim", "race", "goal", "plan"], wizGoalInfoPaint: () => {}, refreshGoalBlock: () => { calls.push("refresh"); } });
  w.state.wizStep = 5; w.state.wizErr = "x";
  w.raceFinderRedraw(true);
  assert.equal(w.state.wizStep, 4, "Change race on the goal page does not go back to the race page");
  assert.equal(w.state.wizErr, null);
  assert.deepEqual(calls, ["capture", "render"]);
  assert.match(nocomment(fn("raceClear")), /raceFinderRedraw\(true\);/, "Change race no longer asks to go back to the race page");
  // A pick (not a change) redraws in place.
  w.state.wizStep = 5;
  w.raceFinderRedraw();
  assert.equal(w.state.wizStep, 5);
});
